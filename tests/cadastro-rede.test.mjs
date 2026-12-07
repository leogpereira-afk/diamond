import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {backend} from './helpers.mjs';
import {postgresRede} from './postgres-rede.mjs';

const hash=s=>createHash('sha256').update(s).digest('hex');
let pg;
before(async()=>{if(process.env.DMD_TEST_PGLITE)pg=await postgresRede();});
after(async()=>{if(pg)await pg.db.close();});
function ambiente(hook){
  const b=backend({confirmarRede:async(table,params)=>{if(hook)await hook(table,params);return pg.confirmar(table,params);}});
  const call=params=>b.request('cadastroRede',params);
  const listar=()=>call({operacao:'listar'});
  const pessoa=async id=>(await listar()).pessoas.find(r=>r.id===id);
  const agencia=async id=>(await listar()).agencias.find(r=>r.id===id);
  const operacao=(operacao,r,dados)=>call({operacao,id:r.id,revisao:r.revisao,dados});
  const novo=(id,tipo,dados)=>call({operacao:'salvar',id,dados:{tipo,...dados}});
  return {b,call,listar,pessoa,agencia,operacao,novo};
}
const sql={skip:!process.env.DMD_TEST_PGLITE && 'Defina DMD_TEST_PGLITE para validar a migração em PostgreSQL.'};
test('a listagem reúne equipe antiga e ficha autônoma sem expor senhas',async()=>{
  const {b,listar}=ambiente();
  b.table('comercial').set('lia',{id:'lia',tipo:'corretor',nome:'Lia',empresaUsuario:'',_versao:1});
  const d=await listar();
  assert.equal(d.status,200);assert.equal(d.agencias.length,1);
  assert.equal(d.pessoas.length,2);assert.equal(d.pessoas.find(p=>p.id==='lia').vinculo,'autonomo');
  assert.doesNotMatch(JSON.stringify(d),/"hash"|"hashCorretores"|fake/);
  assert.equal((await b.request('cadastroRede',{operacao:'excluir',id:'lia'},'cliente')).status,403);
  b.table('cfg').get('usuarios').push({usuario:'sem-permissao',papel:'corretor',ativo:true,hash:'fake',corretores:[]});
  assert.equal((await b.request('cadastroRede',{operacao:'listar'},'sem-permissao')).status,403);
  const domo=b.table('cfg').get('usuarios')[0];
  domo.hashCorretores='equipe';assert.equal((await b.request('cadastroRede',{operacao:'listar',auth:{usuario:'domo',senhaHash:'equipe'}},null)).status,403);
  assert.equal((await b.request('delUsuario',{usuario:'sem-permissao'})).status,409);
});
test('autônomo tem uma identidade, login próprio, edição e exclusão real',sql,async()=>{
  const {b,novo,listar,pessoa,operacao}=ambiente();
  const campos={nome:'Lia',vinculo:'autonomo',login:'lia',senha:'senha-ficticia'};
  assert.equal((await novo('aut-1','corretor',campos)).ok,true);
  const d=await listar(),r=await pessoa('aut-1');
  assert.equal(d.agencias.length,1);assert.equal(d.pessoas.filter(p=>p.nome==='Lia').length,1);assert.equal(r.situacao,'Acesso ativo');
  const login=()=>b.request('login',{usuario:'lia',senhaHash:hash(campos.senha)},null);
  assert.equal((await login()).tipoCadastro,'autonomo');
  b.table('cfg').set('cfg',{corretorGeralHash:'senha-geral-teste'});
  assert.equal((await b.request('login',{usuario:'lia',senhaHash:'senha-geral-teste'},null)).status,403);
  assert.ok(!(await b.request('login',{usuario:'corretor',senhaHash:'senha-geral-teste'},null)).elenco.some(e=>e.empresaLogin==='lia'));
  assert.equal((await operacao('salvar',r,{nome:'Lia Silva',vinculo:'autonomo'})).ok,true);
  assert.equal((await operacao('excluir',r)).status,409);
  const editada=await pessoa('aut-1');
  assert.equal(editada.nome,'Lia Silva');assert.equal((await login()).corretores[0].nome,'Lia Silva');
  assert.equal((await operacao('excluir',editada)).ok,true);
  assert.equal(await pessoa('aut-1'),undefined);assert.equal((await login()).status,403);
});
test('empresa com equipe, transferência, histórico por ID e inativação preservada',sql,async()=>{
  const {b,novo,pessoa,agencia,operacao}=ambiente();
  assert.equal((await novo('ag-1','imobiliaria',{nome:'Imóveis de teste',login:'imoveis',senha:'imoveis-teste'})).ok,true);
  assert.equal((await novo('cor-1','corretor',{nome:'Carla',vinculo:'vinculado',agenciaId:'ag-1'})).ok,true);
  assert.equal((await agencia('ag-1')).total,1);
  assert.equal((await operacao('excluir',await agencia('ag-1'))).motivo,'equipe');
  b.table('propostas').set('p1',{id:'p1',corretorId:'cor-1',corretor:'Carla',corretorEmpresa:'Imóveis de teste',corretorUsuario:'imoveis'});
  assert.equal((await operacao('salvar',await pessoa('cor-1'),{nome:'Carla',vinculo:'autonomo'})).ok,true);
  assert.equal((await agencia('ag-1')).total,0);
  assert.equal((await operacao('excluir',await pessoa('cor-1'))).motivo,'historico');
  assert.equal((await operacao('inativar',await pessoa('cor-1'))).ok,true);
  assert.equal((await pessoa('cor-1')).situacao,'Inativo');assert.equal(b.table('propostas').size,1);
  assert.equal((await operacao('excluir',await agencia('ag-1'))).motivo,'historico');
});
test('equipe legada usa identidade estável ao editar, trocar responsável e excluir',sql,async()=>{
  const {b,listar,pessoa,agencia,operacao}=ambiente();
  b.table('cfg').get('usuarios').push({usuario:'leste',nome:'Leste',papel:'corretor',ativo:true,hash:'fake',corretores:[{nome:'Rui'},{nome:'Eva'}]});
  const lista=await listar(),ag=lista.agencias.find(x=>x.login==='leste'),eva=lista.pessoas.find(p=>p.nome==='Eva'),rui=lista.pessoas.find(p=>p.nome==='Rui');
  assert.equal((await operacao('salvar',eva,{nome:'Eva Silva',vinculo:'vinculado',agenciaId:ag.id})).ok,true);
  assert.equal((await pessoa(eva.id)).nome,'Eva Silva');
  assert.equal((await operacao('acesso',await agencia(ag.id),{login:'leste-novo',ativo:true,titularId:eva.id})).ok,true);
  const depois=await listar();
  assert.deepEqual(depois.pessoas.filter(p=>p.agenciaId===ag.id).map(p=>p.id).sort(),[eva.id,rui.id].sort());
  assert.equal((await pessoa(eva.id)).titular,true);
  const d=await operacao('excluir',await pessoa(rui.id));assert.equal(d.ok,true,d.erro);
  assert.equal(await pessoa(rui.id),undefined);
});
for(const [fonte,registrar] of Object.entries({
  propostas:()=>({corretor:'Ólga',corretorUsuario:'antigo'}),
  reservas:()=>({corretor:'OLGA',empresa:'Imobiliária Oeste'}),
  unidades:()=>({status:'Vendido',vendedorNome:'Olga',vendedorUsuario:'oeste'}),
  reservas_historico:()=>({antes:{pedido:{corretor:'Olga',empresaUsuario:'oeste'}}}),
  leads:()=>({corretorNome:'Olga',empresaUsuario:'oeste'}),
  comercial:()=>({id:'contato',tipo:'evento',participantes:['cor-olga']})
})){
  test('histórico de '+fonte+' bloqueia exclusão do cadastro legado',sql,async()=>{
    const {b,pessoa,operacao}=ambiente();
    b.table('cfg').get('usuarios').push({usuario:'oeste',loginsAntigos:['antigo'],nome:'Imobiliária Oeste',papel:'corretor',ativo:true,hash:'fake',corretores:[{nome:'Olga',id:'cor-olga'}]});
    b.table(fonte).set('exemplo',registrar());
    const r=await pessoa('cor-olga');assert.equal((await operacao('excluir',r)).motivo,'historico');
    assert.ok(await pessoa('cor-olga'));assert.equal((await operacao('inativar',r)).ok,true);
    assert.equal((await pessoa('cor-olga')).situacao,'Inativo');assert.ok(b.table(fonte).has('exemplo'));
  });
}
test('vínculo surgido durante confirmação e conflito concorrente não deixam gravações parciais',sql,async()=>{
  let interferir='';
  const {b,listar,pessoa,operacao}=ambiente((table,p)=>{
    if(interferir==='venda') table('unidades').set('nova-venda',{status:'Vendido',vendedorId:p.p_excluir});
    if(interferir==='mudanca')table('cfg').get('usuarios').push({usuario:'outro',nome:'Outro',ativo:true,papel:'corretor'});
  });
  b.table('comercial').set('c1',{tipo:'corretor',id:'c1',nome:'Eva',_versao:1});
  const r=await pessoa('c1');
  interferir='venda';assert.equal((await operacao('excluir',r)).motivo,'historico');
  interferir='mudanca';assert.equal((await operacao('salvar',r,{vinculo:'autonomo',nome:'Novo nome'})).status,409);
  assert.equal((await pessoa('c1')).nome,'Eva');assert.ok((await listar()).agencias.some(a=>a.login==='outro'));
});
test('remoção e alteração no autoatendimento mantêm a ficha e o vínculo das propostas',sql,async()=>{
  const {b,listar,pessoa,operacao}=ambiente();
  b.table('cfg').get('usuarios').push({usuario:'azul',papel:'corretor',nome:'Azul',ativo:true,hash:'fake',corretores:[{nome:'Marta'},{nome:'Bia'}]});
  const bia=(await listar()).pessoas.find(p=>p.nome==='Bia');
  assert.equal((await b.request('setMeusCorretores',{corretores:[{nome:'Beatriz'}],renomeados:[{de:'Bia',para:'Beatriz'}]},'azul')).ok,true);
  assert.equal((await pessoa(bia.id)).nome,'Beatriz');
  b.table('propostas').set('p-antiga',{corretor:'Bia',corretorUsuario:'azul'});
  assert.equal((await b.request('setMeusCorretores',{corretores:[]},'azul')).ok,true);
  const removida=await pessoa(bia.id);
  assert.equal(removida.situacao,'Inativo');assert.equal((await operacao('excluir',removida)).motivo,'historico');
});
test('autônomo que já foi membro de outra equipe não ressurge após excluir',sql,async()=>{
  const {b,listar,pessoa,operacao}=ambiente();
  b.table('cfg').get('usuarios').push({usuario:'sul',papel:'corretor',nome:'Sul',ativo:true,hash:'fake',corretores:[{nome:'Master'},{nome:'Bia'}]});
  b.table('comercial').set('bia',{id:'bia',tipo:'corretor',nome:'Beatriz',empresaUsuario:'',vinculos:[{nome:'Bia',empresaUsuario:'sul',empresa:'Sul'}]});
  assert.equal((await operacao('excluir',await pessoa('bia'))).ok,true);
  assert.equal((await listar()).pessoas.filter(r=>['Bia','Beatriz'].includes(r.nome)).length,0);
});
test('venda do homônimo de outra equipe não bloqueia uma exclusão válida',sql,async()=>{
  const {b,listar,operacao}=ambiente();
  for(const nome of ['Leste','Oeste']) b.table('cfg').get('usuarios').push({usuario:nome.toLowerCase(),papel:'corretor',nome,ativo:true,hash:'fake',corretores:[{nome:'Rui'}]});
  b.table('unidades').set('res',{status:'Vendido',vendedorNome:'Rui',vendedorUsuario:'oeste',vendedorEmpresa:'Oeste'});
  const r=(await listar()).pessoas.find(p=>p.empresa==='Leste');
  assert.equal((await operacao('excluir',r)).ok,true);
  assert.ok((await listar()).pessoas.some(p=>p.empresa==='Oeste'&&p.nome==='Rui'));
});
test('editar ficha preserva foto e senha; bloquear e reativar login individual revoga e restaura entrada',sql,async()=>{
  const {b,novo,pessoa,operacao}=ambiente();
  assert.equal((await novo('ana','corretor',{nome:'Ana',vinculo:'autonomo',login:'ana',senha:'acesso-teste'})).ok,true);
  b.table('comercial').get('ana').foto='foto-antiga';
  const login=()=>b.request('login',{usuario:'ana',senhaHash:hash('acesso-teste')},null);
  assert.equal((await operacao('acesso',await pessoa('ana'),{login:'ana',ativo:false})).ok,true);assert.equal((await login()).status,403);
  assert.equal((await operacao('salvar',await pessoa('ana'),{nome:'Ana Maria',vinculo:'autonomo'})).ok,true);assert.equal((await login()).status,403);
  assert.equal((await operacao('acesso',await pessoa('ana'),{login:'ana',ativo:true})).ok,true);assert.equal((await login()).status,200);
  assert.equal(b.table('comercial').get('ana').foto,'foto-antiga');
  const proposta=await b.request('upsertProposta',{auth:{usuario:'ana',senhaHash:hash('acesso-teste')},proposta:{id:'p-ana',corretor:'Ana Maria'}},null);
  assert.equal(proposta.proposta.corretorId,'ana');
});
test('coordenação consulta a rede e o servidor protege gestão de acesso e exclusão',async()=>{
  const {b}=ambiente();
  b.table('cfg').get('usuarios').push({usuario:'coord',nome:'Coordenação',papel:'corretor',ativo:true,hash:'fake',coordenadorComercial:true,corretores:[]});
  assert.equal((await b.request('cadastroRede',{operacao:'listar'},'coord')).status,200);
  for(const op of ['salvar','excluir','inativar','acesso'])assert.equal((await b.request('cadastroRede',{operacao:op,id:'exemplo'},'coord')).status,403);
});
test('ficha antiga sem login pode receber acesso sem duplicar a imobiliária nem sua equipe',sql,async()=>{
  const {b,agencia,pessoa,listar,operacao}=ambiente();
  b.table('comercial').set('legado-im',{id:'legado-im',tipo:'imobiliaria',empresaUsuario:'ag-sem-login',nome:'Imóveis do Vale',_versao:1});
  b.table('comercial').set('legado-cor',{id:'legado-cor',tipo:'corretor',nome:'Sônia',empresaUsuario:'ag-sem-login',empresa:'Imóveis do Vale',_versao:1});
  assert.equal((await agencia('legado-im')).situacao,'Sem acesso');
  assert.equal((await operacao('acesso',await agencia('legado-im'),{login:'vale',senha:'vale-ficticio',ativo:true})).ok,true);
  assert.equal((await agencia('legado-im')).total,1);assert.equal((await pessoa('legado-cor')).situacao,'Acesso ativo');
  assert.equal((await listar()).agencias.filter(a=>a.nome==='Imóveis do Vale').length,1);
});
test('a situação de cada membro considera a senha de equipe e a senha geral disponíveis',async()=>{
  const {b,listar}=ambiente();
  const equipe={usuario:'vale',nome:'Vale',papel:'corretor',hash:'fake',ativo:true,corretores:[{nome:'João'},{nome:'Lia'}]};
  b.table('cfg').get('usuarios').push(equipe);
  const status=async()=>(await listar()).pessoas.find(r=>r.nome==='Lia').situacao;
  assert.equal(await status(),'Senha pendente');
  equipe.hashCorretores='teste-equipe';assert.equal(await status(),'Acesso ativo');
  delete equipe.hashCorretores;b.table('cfg').set('cfg',{corretorGeralHash:'teste-geral'});assert.equal(await status(),'Acesso ativo');
});
test('a transação de cadastro é executável somente pelo serviço da aplicação',sql,async()=>{
  const funcao='public.dmd_rede_confirmar(jsonb,jsonb,jsonb,jsonb,text,jsonb,text)';
  for(const [papel,esperado] of [['anon',false],['authenticated',false],['service_role',true]]){
    const {rows}=await pg.db.query("select has_function_privilege($1,$2,'EXECUTE') as permitida",[papel,funcao]);
    assert.equal(rows[0].permitida,esperado);
  }
});
