import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import crypto from 'node:crypto';
import {backend,store,source} from './helpers.mjs';

function contas() {
  const b = backend();
  b.table('cfg').get('usuarios').push({usuario:'coord-teste',nome:'Coordenação de teste',papel:'corretor',ativo:true,hash:'fake',hashCorretores:'equipe'});
  b.table('cfg').set('cfg', {corretorGeralHash:'geral'});
  b.table('comercial').set('tarefa-1',{id:'tarefa-1',tipo:'demanda',titulo:'Tarefa compartilhada'});
  return b;
}
const perfil=(b,ativo,usuario='admin')=>b.request('perfilCoordenador',{usuario:'coord-teste',ativo},usuario);
const lista=(b,usuario,senhaHash='fake')=>b.request('gestaoComercial',{operacao:'listar',auth:{usuario,senhaHash}},null);

test('administrador pode habilitar a coordenação e revogar uma sessão já aberta',async()=>{
  const b=contas();
  assert.equal((await lista(b,'coord-teste')).status,403);
  for (const quem of ['domo','coord-teste','cliente']) assert.equal((await perfil(b,true,quem)).status,403);
  assert.equal((await perfil(b,true)).status,200);
  for(const quem of ['admin','domo','coord-teste']){
    const r=await lista(b,quem);
    assert.equal(r.status,200);assert.equal(r.registros[0].titulo,'Tarefa compartilhada');
  }
  const login=await b.request('login',{usuario:'coord-teste',senhaHash:'fake'},null);
  assert.equal(login.coordenadorComercial,true);
  for(const senha of ['equipe','geral']) {
    assert.equal((await lista(b,'coord-teste',senha)).status,403);
    assert.equal((await b.request('login',{usuario:'coord-teste',senhaHash:senha},null)).coordenadorComercial,false);
  }
  assert.equal((await lista(b,'domo','geral')).status,403);
  assert.equal((await lista(b,'cliente')).status,403);
  assert.equal((await b.request('experience',{operacao:'listar'},'cliente')).status,403);
  assert.equal((await b.request('setCfg',{cfg:{}},'coord-teste')).status,403);
  assert.equal((await b.request('upsertUsuario',{usuarioDados:{usuario:'nova'}},'coord-teste')).status,403);
  assert.equal((await b.request('upsertUsuario',{usuarioDados:{usuario:'coord-teste',ativo:false}},'domo')).status,403);
  assert.equal((await perfil(b,false)).status,200);
  assert.equal((await lista(b,'coord-teste')).status,403);
  assert.equal((await b.request('getCfg',{},'coord-teste')).coordenadorComercial,false);
});

test('perfil operacional vê os registros de outras equipes e o servidor filtra após revogação',async()=>{
  const b=contas();
  b.table('leads').set('lead-a',{id:'lead-a',empresaUsuario:'outra',cliente:'Pessoa de teste'});
  await perfil(b,true);
  assert.equal((await b.request('listLeads',{},'coord-teste')).leads.length,1);
  assert.equal((await b.request('getCfg',{},'coord-teste')).usuarios.some(u=>Object.hasOwn(u,'hash')||Object.hasOwn(u,'hashCorretores')),false);
  assert.equal((await b.request('gestaoComercial',{operacao:'salvar',registro:{id:'abc',tipo:'experience_ciclos'}},'coord-teste')).status,400);
  await perfil(b,false);
  assert.equal((await b.request('listLeads',{},'coord-teste')).leads.length,0);
});

test('consulta da equipe pagina e projeta as fichas enquanto a edição completa preserva a foto',async()=>{
  const b=contas();await perfil(b,true);
  for(let n=0;n<60;n++){
    const id='p'+String(n).padStart(2,'0');
    b.table('comercial').set(id,{id,tipo:'corretor',nome:'Fictício',foto:'teste',_versao:1});
  }
  const requisitar=async body=>{const resposta=await b.request('gestaoComercial',body,'coord-teste');assert.equal(resposta.status,200);return resposta;};
  const p1=await requisitar({operacao:'listar',tipo:'corretor',semFotos:true});
  const p2=await requisitar({operacao:'listar',tipo:'corretor',semFotos:true,depois:p1.proximo});
  assert.equal(p1.registros.length,50);assert.equal(p2.registros.length,10);assert.equal(p2.proximo,null);
  assert.equal(new Set([...p1.registros,...p2.registros].map(x=>x.id)).size,60);
  assert.equal('foto' in p1.registros[0],false);
  const p3=await requisitar({operacao:'listar',tipo:'corretor'});assert.equal(p3.registros[0].foto,'teste');
});

test('mudança de perfil descarta espelhos privilegiados, preserva a fila e invalida a tela comercial',async()=>{
  const {s,mem,ctx}=store();
  ctx.Event=Event;
  let eventos=0;ctx.window.dispatchEvent=e=>{if(e.type==='diamond:acesso-comercial')eventos++;};
  s.setUser({usuario:'coord-teste',papel:'corretor',ehMaster:true,coordenadorComercial:true},true);
  vm.runInContext(source('comercial-store.js'),ctx);
  assert.equal(ctx.window.ComercialStore.podeAcessar(),true);
  for(const chave of ['dv_unidades','dv_propostas','dv_leads','dv_usuarios','dv_reservas'])mem.set(chave,'[{"id":"sintetico"}]');
  mem.set('dv_fila','[]');
  s.aplicarPerfilComercial({autenticado:true,coordenadorComercial:false});
  assert.equal(s.ehCoordenador(),false);assert.equal(eventos,1);
  assert.equal(ctx.window.ComercialStore.podeAcessar(),false);
  for(const chave of ['dv_unidades','dv_propostas','dv_leads','dv_usuarios','dv_reservas'])assert.equal(mem.has(chave),false);
  assert.equal(mem.get('dv_fila'),'[]');
  await assert.rejects(ctx.window.ComercialStore.listar(),/Acesso restrito/);
  s.setUser({usuario:'domo',papel:'corretor'},true);
  s.aplicarPerfilComercial({autenticado:false,coordenadorComercial:false});
  assert.equal(s.getUser(),null);
  assert.equal(ctx.window.ComercialStore.podeAcessar(),false);
});

test('bootstrap simultâneo compartilha consultas e a credencial continua revalidada em cada operação',async()=>{
  const b=contas();
  await Promise.all(Array.from({length:8},()=>b.request('getCfg',{},'coord-teste')));
  assert.equal(b.reads.filter(k=>k==='unidades:exists').length,1);
  await perfil(b,true);
  assert.equal((await lista(b,'coord-teste')).status,200);
  await perfil(b,false);
  assert.equal((await lista(b,'coord-teste')).status,403);
  await b.request('del',{id:'u-2'},'admin');
  await b.request('getCfg',{},'coord-teste');
  assert.equal(b.reads.filter(k=>k==='unidades:exists').length,2);
});

test('falha do bootstrap permite retentativa na mesma instância',async()=>{
  let falhar=true;
  const b=backend({beforeWrite:async(store,key)=>{if(falhar&&store==='cfg'&&key==='cfg')throw Error('indisponível');}});
  b.table('cfg').delete('cfg');
  assert.equal((await b.request('getCfg',{},'admin')).status,500);
  falhar=false;
  assert.equal((await b.request('getCfg',{},'admin')).status,200);
  assert.equal(b.reads.filter(k=>k==='unidades:exists').length,2);
});

function credencialSintetica() {
  const clientHash = crypto.randomBytes(32).toString('hex');
  const sal = crypto.randomBytes(16);
  const derivado = crypto.scryptSync(clientHash,sal,32,{N:8192,r:8,p:1});
  return {clientHash, hash:'s2$'+sal.toString('hex')+'$'+derivado.toString('hex')};
}

test('banco vazio só recebe administrador com login e hash salgado válidos nos secrets',async()=>{
  const {clientHash,hash}=credencialSintetica();
  const login='qa-inicial';
  for(const secrets of [{},{DMD_BOOTSTRAP_ADMIN_LOGIN:login},{DMD_BOOTSTRAP_ADMIN_HASH:hash},
    {DMD_BOOTSTRAP_ADMIN_LOGIN:login,DMD_BOOTSTRAP_ADMIN_HASH:clientHash},
    {DMD_BOOTSTRAP_ADMIN_LOGIN:'corretor',DMD_BOOTSTRAP_ADMIN_HASH:hash}]) {
    const b=backend({secrets});
    b.table('cfg').clear();
    b.table('unidades').clear();
    const resultado=await b.request('login',{usuario:login,senhaHash:clientHash},null);
    assert.equal(resultado.status,503);
    assert.equal(b.table('cfg').size,0);
  }
  for(const contasVazias of [null,[]]) {
    const b=backend({secrets:{DMD_BOOTSTRAP_ADMIN_LOGIN:' QA-INICIAL ',DMD_BOOTSTRAP_ADMIN_HASH:hash}});
    b.table('cfg').clear();
    b.table('unidades').clear();
    if(contasVazias) b.table('cfg').set('usuarios',contasVazias);
    const entrar=()=>b.request('login',{usuario:login,senhaHash:clientHash},null);
    const respostas=await Promise.all([entrar(),entrar()]);
    assert.ok(respostas.every(r=>r.status===200 && r.papel==='admin' && r.ehMaster && !Object.hasOwn(r,'hash')));
    const contas=b.table('cfg').get('usuarios');
    assert.equal(contas.length,1);
    assert.equal(contas[0].usuario,login);
    assert.equal(contas[0].nome,'Administrador');
    assert.equal(contas[0].hash===hash,true);
  }
});

test('secrets de inicialização nunca substituem uma conta cadastrada, inclusive inativa',async()=>{
  const {clientHash,hash}=credencialSintetica();
  for(const ativo of [true,false]){
    const b=backend({secrets:{DMD_BOOTSTRAP_ADMIN_LOGIN:'qa-inicial',DMD_BOOTSTRAP_ADMIN_HASH:hash}});
    const contas=[{usuario:'qa-existente',hash:'sintetico',papel:'corretor',ativo}];
    b.table('cfg').set('usuarios',structuredClone(contas));
    assert.equal((await b.request('login',{usuario:'qa-inicial',senhaHash:clientHash},null)).status,403);
    assert.deepEqual(b.table('cfg').get('usuarios'),contas);
  }
});
