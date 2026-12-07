import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {backend,store} from './helpers.mjs';
import {postgresRede} from './postgres-rede.mjs';

const hash=s=>createHash('sha256').update(s).digest('hex');
let pg;
before(async()=>{if(process.env.DMD_TEST_PGLITE)pg=await postgresRede();});
after(async()=>{if(pg)await pg.db.close();});
function ambiente(hook){
  const b=backend({confirmarRede:async(table,params,rpc)=>{if(hook)await hook(table,params,rpc);return pg.confirmar(table,params,rpc);}});
  const call=params=>b.request('cadastroRede',params);
  const listar=()=>call({operacao:'listar'});
  const pessoa=async id=>(await listar()).pessoas.find(r=>r.id===id);
  const agencia=async id=>(await listar()).agencias.find(r=>r.id===id);
  const operacao=(operacao,r,dados)=>call({operacao,id:r.id,revisao:r.revisao,dados});
  const novo=(id,tipo,dados)=>call({operacao:'salvar',id,dados:{tipo,...dados}});
  return {b,call,listar,pessoa,agencia,operacao,novo};
}
const sql={skip:!process.env.DMD_TEST_PGLITE && 'Defina DMD_TEST_PGLITE para validar a migração em PostgreSQL.'};
test('passar para individual transfere a carteira, mantém a autoria e libera o novo login',sql,async()=>{
  const {b,call,listar,pessoa}=ambiente();
  const usuarios=b.table('cfg').get('usuarios');
  usuarios.push({usuario:'azul',nome:'Imóveis Azul',papel:'corretor',ativo:true,hash:'fake',loginsAntigos:['azul-antiga'],
    corretores:[{nome:'Tânia'},{nome:'Lívia',telefone:'999'}],corretorAliases:{'Lia':'Lívia'}});
  usuarios.push({usuario:'verde',nome:'Imóveis Verde',papel:'corretor',ativo:true,hash:'fake',corretores:[{nome:'Lívia'}]});
  const alvo=(await listar()).pessoas.find(p=>p.nome==='Lívia'&&p.empresa==='Imóveis Azul');
  const lead={id:'lead-lia',cliente:'Mesmo cliente',empresaUsuario:'azul-antiga',empresaNome:'Imóveis Azul',corretorNome:'Lia',cadastro:{email:'teste@example.invalid'},criadoEm:'2025-01-01',obs:'Ligação de retorno'};
  const proposta={id:'p-lia',cliente:lead.cliente,leadId:lead.id,corretor:'Lia',corretorUsuario:'azul-antiga',corretorEmpresa:'Imóveis Azul',corretorTel:'999',criadoEm:'2025-02-01',neg:750000};
  b.table('leads').set(lead.id,lead);
  b.table('leads').set('lead-sem-nome',{...lead,id:'lead-sem-nome',corretorNome:''});
  b.table('leads').set('lead-colega',{...lead,id:'lead-colega',corretorNome:'Tânia'});
  b.table('leads').set('lead-outra',{...lead,id:'lead-outra',corretorNome:'Lívia',empresaUsuario:'verde'});
  b.table('propostas').set(proposta.id,proposta);
  b.table('propostas').set('p-solta',{...proposta,id:'p-solta',leadId:null,corretor:'Antigo nome',corretorId:alvo.id});
  b.table('propostas').set('p-por-cliente',{id:'p-por-cliente',leadId:lead.id,cliente:lead.cliente});
  b.table('propostas').set('p-colega',{...proposta,id:'p-colega',corretor:'Tânia'});
  b.table('propostas').set('p-outro-id',{...proposta,id:'p-outro-id',corretorId:'outro'});
  b.table('propostas').set('p-outra',{...proposta,id:'p-outra',corretorUsuario:'verde',corretor:'Lívia'});
  const envio={id:'pp-antiga',por:'azul-antiga',corretor:'Lia',propostaId:'p-lia',numero:7,views:4};
  b.table('envios').set(envio.id,envio);
  b.table('propostasPdf').set(envio.id,{base64:'pdf-original'});
  b.table('enviosEv').set('ev1',{envioId:envio.id,tipo:'abertura',em:'2025-02-07'});
  const previa=await call({operacao:'preverTransferencia',id:alvo.id,revisao:alvo.revisao});
  assert.equal(previa.status,200,previa.erro);assert.deepEqual([previa.clientes,previa.propostas],[1,3]);
  assert.equal((await pessoa(alvo.id)).vinculo,'vinculado');
  const dados={login:'livia.individual',senha:'somente-de-teste'};
  const pedido={operacao:'transferirIndividual',id:alvo.id,revisao:alvo.revisao,operacaoId:crypto.randomUUID(),assinatura:previa.assinatura,dados};
  const res=await call(pedido);assert.equal(res.ok,true,JSON.stringify(res));
  const tardio=await pg.db.query("insert into public.dmd_kv(store,key,valor) values('envios','pp-tardio',$1) returning valor",[JSON.stringify({...envio,id:'pp-tardio'})]);
  assert.equal(tardio.rows[0].valor.carteiraUsuario,dados.login);assert.equal(tardio.rows[0].valor.por,envio.por);
  await assert.rejects(pg.db.query("update public.dmd_kv set valor=$1 where store='propostas' and key='p-lia'",[JSON.stringify(proposta)]),/REDE_CARTEIRA_MUDOU/);
  assert.equal((await pessoa(alvo.id)).vinculo,'individual');assert.equal((await pessoa(alvo.id)).login,dados.login);
  assert.equal((await listar()).pessoas.filter(p=>p.id===alvo.id).length,1);
  const entrar=await b.request('login',{usuario:dados.login,senhaHash:hash(dados.senha)},null);
  assert.equal(entrar.corretorId,alvo.id);
  const individual=(action,extra={})=>b.request(action,{...extra,auth:{usuario:dados.login,senhaHash:hash(dados.senha)}},null);
  const clientes=(await individual('listLeads')).leads;
  assert.deepEqual(clientes.map(l=>l.id),[lead.id]);
  assert.equal(clientes[0].obs,lead.obs);assert.deepEqual(clientes[0].cadastro,lead.cadastro);
  assert.deepEqual(clientes[0].origemCarteira.empresaUsuario,lead.empresaUsuario);
  const propostas=(await individual('listPropostas')).propostas;
  assert.deepEqual(propostas.map(p=>p.id).sort(),['p-lia','p-por-cliente','p-solta']);
  const publicada=propostas.find(p=>p.id===proposta.id);
  for(const [k,v] of Object.entries(proposta))assert.deepEqual(publicada[k],v,k);
  const arquivos=(await individual('listEnvios')).envios;
  assert.equal(arquivos[0].por,envio.por);assert.equal(arquivos[0].views,4);assert.equal(arquivos[0].eventos.length,1);
  assert.deepEqual(b.table('propostasPdf').get(envio.id),{base64:'pdf-original'});
  assert.ok(!(await b.request('listPropostas',{},'azul')).propostas.some(p=>p.id===proposta.id));
  assert.ok(!(await b.request('listEnvios',{},'azul')).envios.some(e=>e.id===envio.id));
  assert.equal((await b.request('upsertProposta',{proposta:{id:'p-lia',neg:100}},'azul')).status,403);
  assert.equal((await b.request('upsertProposta',{proposta:{id:'p-nova',corretor:'Lia'}},'azul')).status,409);
  assert.equal((await b.request('upsertLead',{lead:{id:'lead-novo',cliente:'Novo'},comoCorretor:'Lívia'},'azul')).status,409);
  assert.equal((await individual('upsertProposta',{proposta:{id:'p-lia',carteiraUsuario:'verde',carteiraTransferencia:'outra',corretorEmpresa:'Errado',neg:760000}})).ok,true);
  const editada=b.table('propostas').get('p-lia');
  assert.equal(editada.carteiraUsuario,dados.login);assert.equal(editada.corretorEmpresa,proposta.corretorEmpresa);
  assert.equal(editada.carteiraTransferencia,pedido.operacaoId);
  assert.equal((await call(pedido)).repetida,true);assert.equal(b.table('rede_transferencias').size,1);
  assert.equal((await call({...pedido,dados:{...dados,login:'outro'}})).status,409);
});

test('transferência exige prévia atual, login disponível e substituto para o responsável',sql,async()=>{
  const {b,call,listar,pessoa}=ambiente();
  b.table('cfg').get('usuarios').push({usuario:'sul',nome:'Sul',papel:'corretor',ativo:true,hash:'fake',corretores:[{nome:'Mara'},{nome:'Beto'}]});
  const rede=await listar(),mara=rede.pessoas.find(p=>p.nome==='Mara'),beto=rede.pessoas.find(p=>p.nome==='Beto');
  const dados={login:'mara',senha:'teste-mara'};
  const consultar=()=>call({operacao:'preverTransferencia',id:mara.id,revisao:mara.revisao});
  const previa=await consultar();assert.deepEqual(previa.substitutos,[{id:beto.id,nome:'Beto'}]);
  const pedido={operacao:'transferirIndividual',id:mara.id,revisao:mara.revisao,operacaoId:crypto.randomUUID(),assinatura:previa.assinatura,dados};
  assert.equal((await call(pedido)).status,400);
  dados.substitutoId=beto.id;
  assert.equal((await call({...pedido,dados:{...dados,login:'sul'}})).status,409);
  b.table('leads').set('lead-ultima',{id:'lead-ultima',empresaUsuario:'sul',corretorNome:'Mara'});
  assert.match((await call(pedido)).erro,/carteira mudou/);
  assert.equal((await pessoa(mara.id)).vinculo,'vinculado');assert.equal(b.table('rede_transferencias').size,0);
  assert.ok(!b.table('cfg').get('usuarios').some(u=>u.usuario==='mara'));assert.equal(b.table('leads').get('lead-ultima').empresaUsuario,'sul');
  pedido.assinatura=(await consultar()).assinatura;
  assert.equal((await b.request('cadastroRede',pedido,'sul')).status,403);
  assert.equal((await call(pedido)).ok,true);assert.equal((await pessoa(beto.id)).titular,true);
  assert.equal(b.table('leads').get('lead-ultima').empresaUsuario,'mara');
});

test('homônimos e vínculos ambíguos ficam fora da transferência por nome',sql,async()=>{
  const {b,call,listar}=ambiente();
  b.table('cfg').get('usuarios').push({usuario:'vale',nome:'Vale',papel:'corretor',ativo:true,hash:'fake',corretores:[{id:'resp',nome:'Rui'},{id:'alvo',nome:'Iara'}]});
  b.table('comercial').set('antiga',{id:'antiga',tipo:'corretor',nome:'Outra Iara',empresaUsuario:'',vinculos:[{nome:'Iara',empresaUsuario:'vale',empresa:'Vale'}]});
  b.table('propostas').set('p-incerta',{id:'p-incerta',corretor:'Iara',corretorUsuario:'vale'});
  b.table('propostas').set('p-certa',{id:'p-certa',corretor:'Iara',corretorUsuario:'vale',corretorId:'alvo'});
  const alvo=(await listar()).pessoas.find(p=>p.id==='alvo');
  const v=await call({operacao:'preverTransferencia',id:alvo.id,revisao:alvo.revisao});
  assert.equal(v.propostas,1);
});
test('uma falha ao mover a proposta desfaz o novo login, a mudança de equipe e a transferência do cliente',sql,async()=>{
  const {b,call,listar,pessoa}=ambiente();
  b.table('cfg').get('usuarios').push({usuario:'vale',nome:'Vale',papel:'corretor',ativo:true,hash:'fake',corretores:[{id:'ana',nome:'Ana'}]});
  b.table('leads').set('lead-falha',{id:'lead-falha',empresaUsuario:'vale',corretorNome:'Ana'});
  b.table('propostas').set('p-falha',{id:'p-falha',corretorUsuario:'vale',corretor:'Ana'});
  const ana=(await listar()).pessoas.find(p=>p.id==='ana');
  const previa=await call({operacao:'preverTransferencia',id:ana.id,revisao:ana.revisao});
  await pg.db.exec(`create function teste_falha_proposta() returns trigger language plpgsql as $$ begin raise exception 'falha simulada'; end $$;
    create trigger teste_falha before update on public.dmd_kv for each row when (old.store='propostas' and old.key='p-falha') execute function teste_falha_proposta();`);
  try{
    const res=await call({operacao:'transferirIndividual',id:ana.id,revisao:ana.revisao,operacaoId:crypto.randomUUID(),assinatura:previa.assinatura,dados:{login:'ana.individual',senha:'senha-apenas-teste'}});
    assert.equal(res.status,500);
    const linhas=await pg.db.query("select store,key,valor from public.dmd_kv where store in ('cfg','comercial','leads','propostas','rede_transferencias')");
    assert.equal(linhas.rows.find(r=>r.key==='lead-falha').valor.empresaUsuario,'vale');
    assert.equal(linhas.rows.find(r=>r.key==='p-falha').valor.carteiraUsuario,undefined);
    const contas=linhas.rows.find(r=>r.key==='usuarios').valor;
    assert.ok(!contas.some(u=>u.usuario==='ana.individual'));assert.equal(contas.find(u=>u.usuario==='vale').corretores[0].id,'ana');
    assert.ok(!linhas.rows.some(r=>r.store==='rede_transferencias'));
    assert.equal((await pessoa('ana')).vinculo,'vinculado');
  }finally{await pg.db.exec('drop trigger teste_falha on public.dmd_kv; drop function teste_falha_proposta()');}
});
test('a listagem reúne equipe antiga e corretor individual sem expor senhas',async()=>{
  const {b,listar}=ambiente();
  b.table('comercial').set('lia',{id:'lia',tipo:'corretor',nome:'Lia',empresaUsuario:'',_versao:1});
  const d=await listar();
  assert.equal(d.status,200);assert.equal(d.agencias.length,1);
  assert.equal(d.pessoas.length,2);assert.equal(d.pessoas.find(p=>p.id==='lia').vinculo,'individual');
  assert.doesNotMatch(JSON.stringify(d),/"hash"|"hashCorretores"|fake/);
  assert.equal((await b.request('cadastroRede',{operacao:'excluir',id:'lia'},'cliente')).status,403);
  b.table('cfg').get('usuarios').push({usuario:'sem-permissao',papel:'corretor',ativo:true,hash:'fake',corretores:[]});
  assert.equal((await b.request('cadastroRede',{operacao:'listar'},'sem-permissao')).status,403);
  const domo=b.table('cfg').get('usuarios')[0];
  domo.hashCorretores='equipe';assert.equal((await b.request('cadastroRede',{operacao:'listar',auth:{usuario:'domo',senhaHash:'equipe'}},null)).status,403);
  assert.equal((await b.request('delUsuario',{usuario:'sem-permissao'})).status,409);
});
test('corretor individual tem uma identidade, login próprio, edição e exclusão real',sql,async()=>{
  const {b,novo,listar,pessoa,operacao}=ambiente();
  const campos={nome:'Lia',vinculo:'individual',login:'lia',senha:'senha-ficticia'};
  assert.equal((await novo('aut-1','corretor',campos)).ok,true);
  const d=await listar(),r=await pessoa('aut-1');
  assert.equal(d.agencias.length,1);assert.equal(d.pessoas.filter(p=>p.nome==='Lia').length,1);assert.equal(r.situacao,'Acesso ativo');
  const login=()=>b.request('login',{usuario:'lia',senhaHash:hash(campos.senha)},null);
  assert.equal((await login()).tipoCadastro,'corretor');
  b.table('cfg').set('cfg',{corretorGeralHash:'senha-geral-teste'});
  assert.equal((await b.request('login',{usuario:'lia',senhaHash:'senha-geral-teste'},null)).status,403);
  assert.ok(!(await b.request('login',{usuario:'corretor',senhaHash:'senha-geral-teste'},null)).elenco.some(e=>e.empresaLogin==='lia'));
  assert.equal((await operacao('salvar',r,{nome:'Lia Silva',vinculo:'individual'})).ok,true);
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
  assert.equal((await operacao('salvar',await pessoa('cor-1'),{nome:'Carla',vinculo:'individual'})).ok,true);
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
  interferir='mudanca';assert.equal((await operacao('salvar',r,{vinculo:'individual',nome:'Novo nome'})).status,409);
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
test('corretor individual que já foi membro de outra equipe não ressurge após excluir',sql,async()=>{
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
  assert.equal((await novo('ana','corretor',{nome:'Ana',vinculo:'individual',login:'ana',senha:'acesso-teste'})).ok,true);
  b.table('comercial').get('ana').foto='foto-antiga';
  const login=()=>b.request('login',{usuario:'ana',senhaHash:hash('acesso-teste')},null);
  assert.equal((await operacao('acesso',await pessoa('ana'),{login:'ana',ativo:false})).ok,true);assert.equal((await login()).status,403);
  assert.equal((await operacao('salvar',await pessoa('ana'),{nome:'Ana Maria',vinculo:'individual'})).ok,true);assert.equal((await login()).status,403);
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
test('as transações de cadastro e a prévia da carteira são executáveis somente pelo serviço da aplicação',sql,async()=>{
  for(const funcao of ['dmd_rede_confirmar(jsonb,jsonb,jsonb,jsonb,text,jsonb,text)','dmd_rede_itens_carteira(jsonb)','dmd_rede_prever_transferencia(jsonb)','dmd_rede_transferir_individual(jsonb,jsonb,jsonb,jsonb,jsonb,uuid,text,text)']){
    for(const [papel,esperado] of [['anon',false],['authenticated',false],['service_role',true]]){
      const {rows}=await pg.db.query("select has_function_privilege($1,$2,'EXECUTE') as permitida",[papel,'public.'+funcao]);
      assert.equal(rows[0].permitida,esperado);
    }
  }
});
test('a migração converte somente o perfil individual e é idempotente',sql,async()=>{
  const contas=[
    {usuario:'equipe',papel:'corretor',tipoCadastro:'imobiliaria',ativo:true,corretores:[{id:'c3',nome:'Nina'}]},
    {usuario:'nina',papel:'corretor',tipoCadastro:'autonomo',corretorId:'c1',ativo:true,hash:hash('senha-antiga'),loginsAntigos:['ninav1'],corretores:[{id:'c1',nome:'Nina'}]},
    {usuario:'lia',papel:'corretor',tipoCadastro:'autonomo',corretorId:'c2',ativo:false,hash:'hash-preservado'},
    {usuario:'novo',papel:'corretor',tipoCadastro:'corretor',corretorId:'c4',ativo:true},
    {usuario:'cliente',papel:'cliente',ativo:true}
  ];
  const ficha={id:'c1',tipo:'corretor',nome:'Nina',acessoUsuario:'nina',_versao:7,vinculos:[{nome:'Nina anterior',empresaUsuario:'rede-antiga'}]};
  const proposta={id:'p-c1',corretorId:'c1',corretor:'Nina anterior',corretorEmpresa:'Autônomo'};
  const sqlInsert="insert into public.dmd_kv(store,key,valor) values($1,$2,$3) on conflict (store,key) do update set valor=excluded.valor";
  for(const [colecao,id,v] of [['cfg','usuarios',contas],['comercial','c1',ficha],['propostas','p-c1',proposta]])await pg.db.query(sqlInsert,[colecao,id,JSON.stringify(v)]);
  const obter=async(colecao,id)=>(await pg.db.query('select valor,atualizado_em::text as atualizado from public.dmd_kv where store=$1 and key=$2',[colecao,id])).rows[0];
  await pg.migrarPerfis();
  const depois=await obter('cfg','usuarios');
  assert.deepEqual(depois.valor,contas.map(u=>u.tipoCadastro==='autonomo'?{...u,tipoCadastro:'corretor'}:u));
  assert.deepEqual((await obter('comercial','c1')).valor,ficha);
  assert.deepEqual((await obter('propostas','p-c1')).valor,proposta);
  await pg.migrarPerfis();
  assert.deepEqual(await obter('cfg','usuarios'),depois);
});
test('credencial antiga e ficha individual aparecem uma vez, mantêm login próprio e históricos',sql,async()=>{
  const {b,listar,pessoa,operacao}=ambiente();
  const contas=b.table('cfg').get('usuarios');
  contas.push({usuario:'nina',papel:'corretor',tipoCadastro:'autonomo',corretorId:'c-nina',nome:'Nina',hash:hash('senha-legada'),ativo:true,corretores:[{id:'c-nina',nome:'Nina'}]});
  contas.push({usuario:'legado-sem-id',papel:'corretor',tipoCadastro:'autonomo',nome:'Outra pessoa',hash:'orig',ativo:true,corretores:[]});
  b.table('cfg').set('cfg',{corretorGeralHash:'geral'});
  b.table('comercial').set('c-nina',{id:'c-nina',tipo:'corretor',nome:'Nina',empresaUsuario:'',acessoUsuario:'nina',_versao:1});
  b.table('comercial').set('c-outro',{id:'c-outro',tipo:'corretor',nome:'Outra pessoa',empresaUsuario:'',acessoUsuario:'legado-sem-id',_versao:1});
  b.table('propostas').set('p-nina',{id:'p-nina',corretorId:'c-nina',corretorEmpresa:'Autônomo'});
  const d=await listar();
  assert.equal(d.agencias.length,1);
  assert.deepEqual(d.pessoas.filter(p=>p.vinculo==='individual').map(p=>p.id).sort(),['c-nina','c-outro']);
  assert.equal((await pessoa('c-outro')).login,'legado-sem-id');
  const login=ch=>b.request('login',{usuario:'nina',senhaHash:ch},null);
  assert.equal((await login(hash('senha-legada'))).tipoCadastro,'corretor');assert.equal((await login('geral')).status,403);
  assert.equal((await operacao('excluir',await pessoa('c-nina'))).motivo,'historico');
  // Um formulário aberto antes da atualização continua salvando no perfil canônico.
  assert.equal((await operacao('salvar',await pessoa('c-nina'),{nome:'Nina',vinculo:'autonomo'})).ok,true);
  const conta=b.table('cfg').get('usuarios').find(u=>u.usuario==='nina');
  assert.equal(conta.tipoCadastro,'corretor');assert.equal(conta.hash,hash('senha-legada'));
  assert.equal((await pessoa('c-nina')).revisao.length>0,true);
  assert.equal(b.table('propostas').get('p-nina').corretorId,'c-nina');
});

test('uma sessão antiga continua individual no mesmo armazenamento e preserva a identidade',()=>{
  const {s,mem,ctx}=store(()=>{throw Error('Leitura local');});
  const daAba=new Map();
  ctx.sessionStorage={getItem:k=>daAba.get(k)||null,setItem:(k,v)=>daAba.set(k,v),removeItem:k=>daAba.delete(k)};
  const antiga={usuario:'nina',papel:'corretor',nome:'Nina',tipoCadastro:'autonomo',corretorId:'c-nina',senhaHash:'teste',ehMaster:true};
  for(const destino of [mem,daAba]){
    mem.clear();daAba.clear();destino.set('dv_user',JSON.stringify(antiga));
    assert.deepEqual(JSON.parse(JSON.stringify(s.getUser())),{...antiga,tipoCadastro:'corretor'});
    assert.deepEqual(JSON.parse(destino.get('dv_user')),{...antiga,tipoCadastro:'corretor'});
    assert.equal((destino===mem?daAba:mem).has('dv_user'),false);
  }
});
