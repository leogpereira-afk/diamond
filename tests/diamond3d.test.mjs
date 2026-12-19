import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {source,root} from './helpers.mjs';
import {positions,reconcile,match,daylight,solar,eligible,stock,amount,schedule} from '../diamond3d/domain.js';
import {manifest} from '../diamond3d/architecture.js';
import {levels,plans,facade,tours} from '../diamond3d/catalog.js';
import {planFor} from '../diamond3d/media.js';
import {floorSection,inventory} from '../diamond3d/panels.js';

const seed=JSON.parse(source('supabase/functions/dmd-api/seed-units.json'));
const rows=seed.map(({unidade, andar})=>({id:'key-'+unidade,number:unidade,floor:andar}));
const context=vm.createContext({window:{},Date,Math});
vm.runInContext(source('proposta-domain.js'),context);
vm.runInContext(source('plano.js')+';globalThis.calcular=PLANO',context);
const proposal=context.window.DiamondProposta;
function fixtures(){
  const units=seed.map(({unidade,andar,area})=>({id:'id'+unidade,unidade,andar,area,precoBase:300000,precoVersao:'t',status:'Disponível'}));
  const cfg={dataTabela:'18/12/2026',tabelaId:'t'};
  const store={getUnidades:()=>units,getReservas:()=>[],status:()=>({estado:'ok'}),disponibilidadeConfirmada:()=>true,
    podeVerPainel:()=>false,getCfg:()=>cfg,unidadePorId:id=>units.find(u=>u.id===id)};
  return {store,proposal,full:false,client:false,showPrices:()=>true,base:u=>u.precoBase*(1-(u.desconto||0)),
    date:d=>d,plan:context.calcular,defaults:()=>({dataProposta:'2026-12-18',forma:'perso',entradaPct:20,finalPct:30,nParcelas:24,
      chavesMes:36,balPrimeiro:6,balIntervalo:6,balQtde:0,balValor:0,diaVenc:10})};
}

test('as posições são as do cadastro e cada fachada mantém seu ID',()=>{
  const geometry=manifest();
  assert.equal(positions.length,83);assert.equal(geometry.size,83);
  assert.deepEqual(reconcile(rows).issues,[]);
  for(const row of rows){
    const cell=geometry.get(row.number);
    assert.equal(cell.floor,row.floor);
    if(row.floor)assert.equal(Math.sign(cell.anchor[0]),Number(row.number)%2?-1:1);
    assert.ok(cell.volumes.length);
  }
  for(let n=4;n<14;n++){
    const z=i=>geometry.get(String(n*100+i)).anchor[2];
    for(const i of [1,2])assert.ok(z(i)>z(i+2)&&z(i+2)>z(i+4)&&z(i+4)>z(i+6));
  }
});
test('órfãs, duplicidades de número, ID repetido e divergência de andar não entram no mapa',()=>{
  const conflict=[...rows.map(r=>({...r}))];
  conflict[0].id=conflict[1].id;conflict[2].floor=99;conflict[3].number='9999';
  conflict.push({...rows[4],id:'extra'});
  const res=reconcile(conflict);
  assert.equal(res.units.length,78);
  for(const issue of ['Número repetido','ID ausente ou repetido','Andar divergente','Sem posição na arquitetura','Sem vínculo inequívoco'])
    assert.ok(res.issues.some(x=>x.error===issue),issue);
});
test('plantas, perspectivas e mapas têm ativos WebP e pontos dentro da imagem',()=>{
  const media=new Set([facade]);
  assert.equal(Object.keys(plans).length,15);
  assert.equal(levels.length,4);
  let count=0;
  for(const item of [...Object.values(plans),...levels]){
    media.add(item.src);
    for(const p of item.points){
      assert.ok(p.name&&p.caption&&p.x>0&&p.x<1&&p.y>0&&p.y<1);media.add(p.src);count++;
    }
  }
  for(const path of media)assert.equal(readFileSync(new URL(path,root)).subarray(8,12).toString(),'WEBP');
  assert.equal(count,87);assert.equal(tours.length,2);
});
test('14º independente, final 02 sem 2Q e acervo registrado tem prioridade',()=>{
  const a=fixtures(),cfg=a.store.getCfg(), find=n=>stock(a).units.find(x=>x.number===n);
  cfg.fotosTipo={'01':'foto-tipo','03':'prioridade'};
  for(const n of ['1401','1402']){
    for(const q of [1,2])assert.equal(planFor(a,find(n),q),null);
  }
  cfg.fotosTipo['1401']='excecao';
  assert.equal(planFor(a,find('1401'),1).fileId,'excecao');
  assert.equal(planFor(a,find('402'),2),undefined);
  assert.equal(planFor(a,find('403'),1).fileId,'prioridade');
  assert.deepEqual(planFor(a,find('403'),1).points,[]);
  assert.ok(planFor(a,find('403'),2).points.find(p=>p.name==='Segundo quarto'));
  assert.equal(proposal.quartos({unidade:'LOJA'},2),0);
});
test('mesmo motor de proposta, com desconto antes do adicional e cronograma conciliado',()=>{
  const a=fixtures(),u=a.store.unidadePorId('id403');
  u.desconto=.1;
  const selected=stock(a).units.find(x=>x.id===u.id);
  assert.deepEqual([1,2,1].map(q=>amount(a,selected,q)),[270000,285000,270000]);
  for(const full of [false,true]){
    const p=schedule({...a,full},selected,2);
    assert.equal(p.totalNominal,285000);assert.equal(p.fecha,true);
    assert.ok(Math.abs(p.cronograma.reduce((n,r)=>n+r.total,0)-285000)<.01);
  }
});
test('cliente, reserva, pedido de reserva, versão e perda de conexão',()=>{
  const a=fixtures(),u=a.store.unidadePorId('id403'),get=()=>stock(a).units.find(x=>x.id===u.id);
  assert.equal(eligible(a,get()),true);
  a.store.getReservas=()=>[{unidadeId:u.id}];
  assert.equal(get().pending,true);assert.equal(eligible(a,get()),false);
  assert.equal(match(get(),{andar:'4',status:'Disponível',busca:'403'}),true);
  a.store.getReservas=()=>[];u.status='Reservado';assert.equal(get().base,null);
  u.status='Disponível';a.client=true;a.showPrices=()=>false;assert.equal(get().base,null);
  a.showPrices=()=>true;assert.equal(eligible(a,get()),false);assert.equal(schedule(a,get(),1),null);
  a.client=false;u.precoVersao='versao-antiga';assert.equal(get().ready,false);assert.equal(get().base,null);
  u.precoVersao='t';a.store.disponibilidadeConfirmada=()=>false;assert.equal(eligible(a,get()),false);
});
test('posição solar confere com a amostra Astral 3.2 em solstícios, sem refração',()=>{
  for(const [date,readings] of [['2026-06-21',[[19.528,56.8283],[49.8424,359.0136],[18.4125,302.5247]]],['2026-12-21',[[35.1265,107.2482],[83.1063,192.4916],[32.1628,252.4367]]]]){
    const [start,end]=daylight(date);assert.ok(start<480&&end>960);
    readings.forEach(([height,az],i)=>{
      const actual=solar(date,480+i*240);
      assert.ok(Math.abs(actual.altitude-height)<.06&&Math.abs(actual.azimuth-az)<.06);
    });
  }
});
test('módulo 3D não integra o carregamento ou cache obrigatório da lista',()=>{
  for(const file of ['index.html','sw.js'])assert.doesNotMatch(source(file),/diamond3d\//);
  assert.match(source('app.js'),/import\('\.\/diamond3d\/main.js/);
});

test('o corte identifica as vendas visíveis e ocultas e mantém as visíveis sem ação de ficha ou planta',()=>{
  const units=[
    {id:'a',number:'803',floor:8,status:'Vendido',match:false},
    {id:'b',number:'804',floor:8,status:'Vendido',match:true},
    {id:'c',number:'805',floor:8,status:'Em atualização',match:true},
    {id:'d',number:'806',floor:8,status:'Disponível',pending:true,match:true}
  ];
  const html=floorSection({esc:String},{sectionFloor:8},units,[8]);
  assert.match(html,/2 vendas informadas/);
  assert.match(floorSection({esc:String},{sectionFloor:8},units.filter(u=>u.id!=='c'),[8]),/2 vendidas no andar/);
  assert.match(html,/Vendida oculta pelos filtros · 803/);
  assert.match(html,/1 unidade em atualização/);
  assert.doesNotMatch(html,/data-id="a"/);
  assert.match(html,/data-status="sold"/);
  const sold = html.match(/<article[^>]*data-status="sold"[^>]*>([\s\S]*?)<\/article>/)[1];
  assert.match(sold,/804/);
  assert.ok((sold.match(/<button\b[^>]*>/g)||[]).every(tag=>/\bdisabled\b/.test(tag)));
  assert.match(html,/<button[^>]*data-act="section-plan"[^>]*data-id="d"/);
});

test('grade e lista mantêm o número da vendida para consulta e a reservada e a disponível selecionáveis',()=>{
  const units=['Vendido','Reservado','Disponível'].map((status,i)=>({
    id:'u'+i,number:String(403+i),floor:4,status,match:true
  }));
  const api={esc:String,filters:{busca:'',andar:'',status:'Vendido',verVendidas:true}};
  for(const list of [false,true]){
    const html=inventory(api,{list},units,[]);
    assert.match(html,/403/);
    const picks=(html.match(/<button\b[^>]*>/g)||[]).filter(tag=>tag.includes('data-act="pick"')&&!/\bdisabled\b/.test(tag));
    assert.equal(picks.length,2);
    assert.ok(!picks.some(tag=>tag.includes('data-id="u0"')));
    assert.ok(picks.some(tag=>tag.includes('data-id="u1"')));
    assert.ok(picks.some(tag=>tag.includes('data-id="u2"')));
  }
});
