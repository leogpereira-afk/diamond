import test from 'node:test';
import assert from 'node:assert/strict';
import '../rede-domain.js';
import { backend } from './helpers.mjs';

const D=globalThis.DiamondRedeDomain;
const pessoas=[{id:'c1',tipo:'corretor',nome:'Pessoa Exemplo',empresa:'Agência Atual',empresaUsuario:'atual',vinculos:[{nome:'Pessoa Anterior',empresaUsuario:'antiga',empresa:'Agência Antiga'}]},{id:'c2',tipo:'corretor',nome:'Pessoa Exemplo',empresa:'Agência Homônima',empresaUsuario:'outra'}];

test('rede mantém identidades, vínculos anteriores e duas pessoas de mesmo nome',()=>{
  const usuarios=[{usuario:'antiga',nome:'Agência Antiga',papel:'corretor',corretores:[{nome:'Pessoa Anterior'},{nome:'Outra Pessoa'}]}];
  const rede=D.pessoas(pessoas,usuarios);
  assert.equal(rede.length,3);
  const legado=rede.find(p=>p.legado);
  assert.match(legado.id,/^cor-legado-[a-f0-9]+$/);
  assert.equal(D.pessoas([...pessoas,{...legado,legado:false}],usuarios).length,3);
  assert.equal(D.agencias([],usuarios)[0].id,D.agencias([],usuarios)[0].id);
  assert.equal(D.instagram('https://www.instagram.com/exemplo.teste/'),'exemplo.teste');
  assert.throws(()=>D.instagram('https://outro.invalid/teste'));
});

test('ranking separa registro, envio confirmado e venda; não soma downloads e links duplicados',()=>{
  const data='2026-10-10T15:00:00Z';
  const propostas=[{id:'p1',corretor:'Pessoa Anterior',corretorUsuario:'antiga',criadoEm:data},{id:'p2',corretorId:'c2',criadoEm:data}];
  const registros=[{tipo:'envio',propostaId:'p1',enviadoEm:data}];
  const envios=[{propostaId:'p1',firstView:'2026-10-11T14:00:00Z'},{propostaId:'p1',firstView:data},{propostaId:'p2',em:data}];
  const unidades=[{id:'u1',status:'Vendido',vendedorId:'c2',vendidoEm:data},{id:'u2',status:'Vendido',vendedorId:'c1'},{id:'u3',status:'Reservado',vendedorId:'c1'}];
  const q={pessoas,propostas,registros,envios,unidades};
  const result=D.ranking(q);
  assert.deepEqual(result.linhas.map(x=>[x.pessoa.id,x.registradas.length,x.propostas.length,x.vendas.length]),[['c1',1,1,1],['c2',1,0,1]]);
  assert.equal(D.ranking({...q,inicio:'2026-10-01',fim:'2026-10-31',ordem:'vendas'}).linhas[0].pessoa.id,'c2');
  assert.equal(D.enviosConfirmados(registros,envios).size,1);
});
test('API valida autoria do avulso, preserva o perfil da época e recusa atribuição por corretor comum',async()=>{
  const b=backend();
  b.table('comercial').set('c1',{id:'c1',tipo:'corretor',nome:'Autônomo Sintético'});
  b.table('cfg').get('usuarios').push({usuario:'equipe',nome:'Exemplo',hash:'fake',papel:'corretor',ativo:true,corretores:[{nome:'Pessoa'}]});
  const proposta={id:'p-rede',unidade:'1',corretorId:'c1',corretor:'Nome digitado',corretorUsuario:'admin',cliente:'Exemplo'};
  const salvar=(v,login='domo')=>b.request('upsertProposta',{proposta:v},login);
  assert.equal((await salvar({...proposta,id:'p-outra'},'equipe')).status,403);
  assert.equal((await salvar({...proposta,corretorId:'ausente'})).status,400);
  const ok=await salvar(proposta);assert.equal(ok.status,200);
  assert.equal(ok.proposta.corretor,'Autônomo Sintético');assert.equal(ok.proposta.corretorUsuario,'rede-c1');
  b.table('comercial').set('c1',{id:'c1',tipo:'corretor',nome:'Nome Novo',empresaUsuario:'nova'});
  const edit=await salvar({...proposta,corretorId:'outro'});assert.equal(edit.proposta.corretorId,'c1');assert.equal(edit.proposta.corretor,'Autônomo Sintético');
});
test('venda usa o ID cadastrado, preserva a data em revisão e não data venda histórica',async()=>{
  const b=backend();b.table('comercial').set('c1',pessoas[0]);
  const venda={unidade:'1',status:'Vendido',vendedorId:'c1',vendedorNome:'Texto informado'};
  const v=await b.request('setVendedor',venda);
  assert.equal(v.status,200);assert.equal(v.unidade.vendedorNome,pessoas[0].nome);assert.equal(v.unidade.vendedorUsuario,'atual');
  assert.ok(Number.isFinite(Date.parse(v.unidade.vendidoEm)));
  const repet=await b.request('setVendedor',venda);assert.equal(repet.unidade.vendidoEm,v.unidade.vendidoEm);
  const antiga=await b.request('setVendedor',{...venda,unidade:'2'});assert.equal(antiga.unidade.vendidoEm,undefined);
});
