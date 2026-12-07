import {ehCorretorIndividual,executarCadastroRede,sincronizarElenco} from '../supabase/functions/dmd-api/cadastro-rede-api.mjs';
import {executarExperience} from '../supabase/functions/dmd-api/experience-api.mjs';
import {executarNegociacoes} from '../supabase/functions/dmd-api/negociacoes-api.mjs';
import {executarCondicoes} from '../supabase/functions/dmd-api/condicoes-api.mjs';
import {executarRecebimentos} from '../supabase/functions/dmd-api/recebimentos-api.mjs';
import {executarPrevisaoCusto} from '../supabase/functions/dmd-api/previsao-custo-api.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
export const root=new URL('../',import.meta.url);
export const source=p=>fs.readFileSync(new URL(p,root),'utf8');
export const copy=v=>v==null?null:JSON.parse(JSON.stringify(v));
export function backend({confirmarRede=null,secrets={},beforeWrite=null,failEvent=false,beforePrecoCommit=null,failPrecoCommit=false,beforeCfgCommit=null,beforeReservaCommit=null,beforeCondicoesCommit=null,beforePrevisaoCommit=null,failPrevisaoCommit=false,losePrevisaoResponse=false,beforeRecebimentoCommit=null,failRecebimentoCommit=false,loseRecebimentoResponse=false}={}){
 const reads=[];const tables=new Map();const table=n=>{if(!tables.has(n))tables.set(n,new Map());return tables.get(n);};
 table('cfg').set('usuarios',[{usuario:'domo',nome:'Domo',hash:'fake',papel:'corretor',ativo:true,corretores:[{nome:'Teste'}]},{usuario:'admin',hash:'fake',papel:'admin',ativo:true},{usuario:'cliente',hash:'fake',papel:'cliente',ativo:true}]);table('cfg').set('cfg',{});
 table('unidades').set('u-1',{id:'u-1',unidade:'1',status:'Disponível',precoBase:300000,obs:'interno'});
 table('unidades').set('u-2',{id:'u-2',unidade:'2',status:'Vendido',precoBase:350000});
 const getStore=n=>({temRegistros:async()=>{reads.push(n+':exists');return !!table(n).size;},inserirIniciais:async values=>{for(const row of values)if(!table(n).has(row.id))table(n).set(row.id,copy(row));},followupEnvio:async(id,dados)=>{const e=table('envios').get(id);if(!e)throw Error('ausente');e.acompanhamento=copy(dados);return true;},nextEnvioNumber:async()=>{const n=Math.max(Number(table('cfg').get('seqEnvio'))||0,...[...table('envios').values()].map(e=>Number(e.numero)||0))+1;table('cfg').set('seqEnvio',n);return n;},recordEnvioEvent:async(id,tipo)=>{if(failEvent)throw Error('storage offline');const e=table('envios').get(id);if(!e)return{status:404};if(tipo==='abertura'){e.views=(e.views||0)+1;e.lastView=new Date().toISOString();e.firstView||=e.lastView;}else{if(['interesse','duvida'].includes(tipo)&&[...table('enviosEv').values()].filter(x=>x.envioId===id&&['interesse','duvida'].includes(x.tipo)).length>=50)return{status:429};table('enviosEv').set(id+'-'+crypto.randomUUID(),{envioId:id,tipo,em:new Date().toISOString()});}return{status:200};},getMany:async keys=>keys.map(k=>copy(table(n).get(k))).filter(Boolean),get:async k=>{reads.push(n);return copy(table(n).get(k));},listJSON:async()=>[...table(n)].map(([key,valor])=>({key,valor:copy(valor)})),setJSON:async(k,v)=>{if(beforeWrite)await beforeWrite(n,k,v);if(n==='enviosEv'&&failEvent)throw Error('storage offline');table(n).set(k,copy(v));},insertReserva:async(k,v)=>{if(table(n).has(k))return false;table(n).set(k,copy(v));return true;},insertJSON:async(k,v)=>{if(beforeWrite)await beforeWrite(n,k,v);if(table(n).has(k))return false;table(n).set(k,copy(v));return true;},delete:async k=>table(n).delete(k),list:async({prefix=''}={})=>({blobs:[...table(n).keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))})});
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const canonical=v=>v&&typeof v==='object'?(Array.isArray(v)?'['+v.map(canonical).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}'):JSON.stringify(v);
 let previsaoLock=Promise.resolve(),previsaoResponseLost=false;
 const sb={from:n=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:copy(table(n).get('diamond'))})})})}),rpc:async(name,p)=>{
 if(['dmd_rede_confirmar','dmd_rede_prever_transferencia','dmd_rede_transferir_individual'].includes(name))return confirmarRede?confirmarRede(table,p,name):{error:{message:'Configure DMD_TEST_PGLITE para testar a transação de cadastro.'}};
 if (name==='dmd_comercial_pagina') {
  const rows=[...table('comercial')].filter(([k,v])=>k>p.p_depois&&(!p.p_tipo||v.tipo===p.p_tipo)).sort(([a],[b])=>a<b?-1:a>b?1:0).slice(0,51);
  return {data:rows.map(([chave,v])=>{const registro=copy(v);if(p.p_sem_fotos&&['corretor','imobiliaria'].includes(v.tipo))delete registro.foto;return {chave,registro};})};
 }
 if (name==='dmd_comercial_salvar') {
  const anterior=table('comercial').get(p.p_id),dados=copy(p.p_dados);
  if((anterior?._versao||0)!==p.p_versao || (anterior&&anterior.tipo!==dados.tipo))return {error:{message:'COMERCIAL_CONFLITO'}};
  const em=new Date().toISOString(),data={...dados,criadoPor:anterior?.criadoPor||p.p_autor,criadoEm:anterior?.criadoEm||em,atualizadoPor:p.p_autor,atualizadoEm:em,_versao:p.p_versao+1};
  table('comercial').set(p.p_id,data);return {data:copy(data)};
 }
 if (name==='dmd_experience_confirmar') {
  const anterior=table('experience_ciclos').get(p.p_id);
  if ((anterior?.revisao||0)!==p.p_revisao || (p.p_evento_id&&!same(table('comercial').get(p.p_evento_id),p.p_evento))) return {error:{message:'EXPERIENCE_CONFLITO'}};
  table('experience_ciclos').set(p.p_id,copy(p.p_estado));return {data:copy(p.p_estado)};
 }
 if(name==='dmd_caixa_recebimento_salvar'){
  if(beforeRecebimentoCommit)await beforeRecebimentoCommit({table,p});
  if(failRecebimentoCommit)return{error:{message:'storage offline'}};
  const antigo=copy(table('vendas_recebimentos').get(p.p_id))||null,nova=p.p_depois,eventos=antigo?.eventos||[],evento=nova.eventos.at(-1);
  const repetido=eventos.find(e=>e.operacaoId===evento.operacaoId);
  if(repetido)return repetido.solicitacao===evento.solicitacao?{data:{registro:antigo,repetida:true}}:{error:{message:'OPERACAO_CONFLITO'}};
  if(!same(antigo,p.p_antes)||nova.revisao!==(antigo?.revisao||0)+1||!same(nova.eventos.slice(0,-1),eventos)||eventos.some(e=>e.id===evento.id)||nova.eventos.length>10000)return{error:{message:'RECEBIMENTO_CONFLITO'}};
  if(evento.tipo==='receber'){
   const unidade=table('unidades').get(p.p_id)||null,cliente=table('leads').get(p.p_unidade_antes.clienteId)||null,condicoes=table('vendas_condicoes').get(p.p_id)||null;
   if(!cliente||!same(cliente,p.p_cliente_antes))return{error:{message:'CLIENTE_CONFLITO'}};
   if(!unidade||!same(unidade,p.p_unidade_antes))return{error:{message:'UNIDADE_CONFLITO'}};
   if(!condicoes||!same(condicoes,p.p_condicoes_antes))return{error:{message:'CONDICOES_CONFLITO'}};
   if(unidade.status!=='Vendido'||condicoes.unidadeId!==p.p_id||condicoes.clienteId!==unidade.clienteId||evento.fonte.clienteId!==unidade.clienteId)return{error:{message:'VENDA_CONFLITO'}};
  }else{
   const original=eventos.find(e=>e.tipo==='receber'&&e.id===evento.eventoId);
   if(!original||eventos.some(e=>e.tipo==='estornar'&&e.eventoId===evento.eventoId)||evento.valor!==original.valor||evento.parcelaId!==original.parcelaId||evento.cronogramaChave!==original.cronogramaChave||!same(evento.fonte,original.fonte)||!evento.motivo)return{error:{message:'ESTORNO_CONFLITO'}};
  }
  table('vendas_recebimentos').set(p.p_id,copy(nova));
  if(loseRecebimentoResponse)return{error:{message:'response connection lost'}};
  return{data:{registro:copy(nova),repetida:false}};
 }
 if(name==='dmd_previsao_custo_salvar'){
  const previous=previsaoLock;let release;previsaoLock=new Promise(resolve=>{release=resolve;});await previous;
  try{
   if(beforePrevisaoCommit)await beforePrevisaoCommit({table,p});
   const operationId=p.p_operacao_id.toLowerCase(),old=table('previsao_custo').get('diamond')||null,operation=table('previsao_custo_operacoes').get(operationId);
   const requestHash=crypto.createHash('sha256').update(canonical({revisao:p.p_revisao,dados:p.p_dados})).digest('hex');
   if(operation){
    if(operation.requestHash!==requestHash||operation.actor!==p.p_usuario)return{error:{message:'PREVISAO_OPERACAO_CONFLITO'}};
    if(!old)return{error:{message:'PREVISAO_ESTADO_INVALIDO'}};
    return{data:{registro:copy(old),repetida:true}};
   }
   if((old?.revision||0)!==p.p_revisao)return{error:{message:'PREVISAO_CONFLITO'}};
   if(failPrevisaoCommit)return{error:{message:'storage offline'}};
   const updatedAt=new Date().toISOString(),registro={schema:1,revision:p.p_revisao+1,updatedAt,updatedBy:p.p_usuario,status:'Salvo no sistema',data:copy(p.p_dados)};
   table('previsao_custo').set('diamond',registro);
   table('previsao_custo_operacoes').set(operationId,{schema:1,operationId,requestHash,actor:p.p_usuario,revision:registro.revision,createdAt:updatedAt});
   if(losePrevisaoResponse&&!previsaoResponseLost){previsaoResponseLost=true;return{error:{message:'response lost after commit'}};}
   return{data:{registro:copy(registro),repetida:false}};
  }finally{release();}
 }
 if(name==='dmd_venda_condicoes_salvar'){
  if(beforeCondicoesCommit)await beforeCondicoesCommit({table,p});
  if(p.p_fonte_store&&!same(table(p.p_fonte_store).get(p.p_fonte_key)||null,p.p_fonte_antes))return{error:{message:'TABELA_CONFLITO'}};
  const cliente=table('leads').get(p.p_unidade_antes.clienteId)||null,unidade=table('unidades').get(p.p_id)||null,antigo=table('vendas_condicoes').get(p.p_id)||null;
  if(!cliente||!same(cliente,p.p_cliente_antes))return{error:{message:'CLIENTE_CONFLITO'}};
  if(!unidade||!same(unidade,p.p_unidade_antes))return{error:{message:'UNIDADE_CONFLITO'}};
  if(!same(antigo,p.p_antes)||p.p_depois.revisao!==(antigo?.revisao||0)+1)return{error:{message:'CONDICOES_CONFLITO'}};
  if(unidade.status!=='Vendido'||p.p_depois.unidadeId!==p.p_id||p.p_depois.clienteId!==unidade.clienteId||p.p_depois.unidadeRevisao!==unidade.atualizadoEm)return{error:{message:'VENDA_INVALIDA'}};
  table('vendas_condicoes').set(p.p_id,copy(p.p_depois));return{data:copy(p.p_depois)};
 }
 if(name==='domo_vagas_salvar'){
  const old=table('domo_vagas_estado').get('diamond');if(!old||old.revisao!==p.p_revisao)return{error:{message:'VAGAS_CONFLITO'}};
  old.estado=copy(p.p_estado);old.revisao++;return{data:old.revisao};
 }
 if(name==='dmd_unidade_criar'){
  if(table('unidades').has(p.p_id))return{error:{message:'UNIDADE_CONFLITO'}};
  const nova=copy(p.p_unidade);delete nova.precoVersao;
  const tabelaId=table('cfg').get('cfg')?.tabelaId;if(tabelaId)nova.precoVersao=tabelaId;
  table('unidades').set(p.p_id,nova);return{data:copy(nova)};
 }
 if(name==='dmd_cfg_salvar'){
  if(beforeCfgCommit)await beforeCfgCommit({table,p});
  if(!same(table('cfg').get('cfg'),p.p_antes))return{error:{message:'CFG_CONFLITO'}};
  table('cfg').set('cfg',copy(p.p_depois));return{data:copy(p.p_depois)};
 }
 if(name==='dmd_precos_aplicar'){
  if(beforePrecoCommit)await beforePrecoCommit({table,p});
  const old=table('precos_historico').get(p.p_operacao_id);
  if(old){if(old.solicitacaoHash!==p.p_evento.solicitacaoHash)return{error:{message:'OPERACAO_CONFLITO'}};return{data:{repetida:true,cfg:copy(table('cfg').get('cfg')),unidades:copy([...table('unidades').values()]),historico:copy(old)}};}
  if(!same(table('cfg').get('cfg'),p.p_cfg_antes))return{error:{message:'CFG_CONFLITO'}};
  if(table('unidades').size!==Object.keys(p.p_unidades_antes).length||[...table('unidades')].some(([id,u])=>!same(u,p.p_unidades_antes[id])))return{error:{message:'UNIDADES_CONFLITO'}};
  if(failPrecoCommit)return{error:{message:'storage offline'}};
  for(const [id,u]of Object.entries(p.p_unidades_depois))table('unidades').set(id,copy(u));
  table('cfg').set('cfg',copy(p.p_cfg_depois));table('precos_historico').set(p.p_operacao_id,copy(p.p_evento));
  return{data:{repetida:false,cfg:copy(p.p_cfg_depois),unidades:copy([...table('unidades').values()]),historico:copy(p.p_evento)}};
 }
 if(name==='dmd_cliente_salvar'){
  const old=table('leads').get(p.p_id)||null,unit=p.p_unidade_id?table('unidades').get(p.p_unidade_id):null;
  if(JSON.stringify(old)!==JSON.stringify(p.p_antes)||(p.p_unidade_id&&JSON.stringify(unit)!==JSON.stringify(p.p_unidade_antes)))return {error:{message:'CLIENTE_CONFLITO'}};
  table('leads').set(p.p_id,copy(p.p_depois));if(p.p_unidade_id)table('unidades').set(p.p_unidade_id,copy(p.p_unidade_depois));table('clientes_historico').set(p.p_evento.id,copy(p.p_evento));return {data:copy(p.p_depois)};
 }
 if(beforeReservaCommit)await beforeReservaCommit({table,p});
 if(p.p_cfg_antes&&!same(table('cfg').get('cfg'),p.p_cfg_antes))return{error:{message:'CFG_CONFLITO'}};
 const old=table('unidades').get(p.p_id);if(JSON.stringify(old)!==JSON.stringify(p.p_antes))return{error:{message:'RESERVA_CONFLITO'}};
 if(p.p_vagas_estado){const vaga=table('domo_vagas_estado').get('diamond');if(!vaga||vaga.revisao!==p.p_vagas_revisao)return{error:{message:'VAGAS_CONFLITO'}};vaga.estado=copy(p.p_vagas_estado);vaga.revisao++;}
 table('unidades').set(p.p_id,copy(p.p_depois));table('reservas_historico').set(p.p_evento.id,copy(p.p_evento));if(p.p_resolver_pedido!==false)table('reservas').delete(p.p_id);return{data:copy(p.p_depois)};}};
 const rc=vm.createContext({sb,getStore,crypto,Date,structuredClone});vm.runInContext(source('supabase/functions/dmd-api/vagas-domain.js'),rc);vm.runInContext(source('supabase/functions/dmd-api/proposta-domain.js'),rc);vm.runInContext(source('supabase/functions/dmd-api/reservas-api.mjs').replace(/^import .*;\n/gm,'').replaceAll('export function','function').replaceAll('export async function','async function')+';globalThis.executar=executarReservas;',rc);
 const vc=vm.createContext({sb,getStore,crypto,Date,structuredClone});vm.runInContext(source('supabase/functions/dmd-api/vagas-domain.js'),vc);vm.runInContext(source('supabase/functions/dmd-api/vagas-api.mjs').replace(/^import .*;\n/gm,'').replaceAll('export async function','async function')+';globalThis.executar=executarVagas;',vc);
 const cc=vm.createContext({sb,getStore,crypto,Date});vm.runInContext(source('supabase/functions/dmd-api/clientes-api.mjs').replace(/^import .*;\n/gm,'').replaceAll('export async function','async function')+';globalThis.executar=executarClienteCadastro;',cc);
 const pc=vm.createContext({sb,getStore,crypto,Date});vm.runInContext(source('supabase/functions/dmd-api/precos-api.mjs').replace(/^import .*;\n/gm,'').replaceAll('export async function','async function')+';globalThis.executar=executarPrecos;',pc);
 const context=vm.createContext({ehCorretorIndividual,executarCadastroRede,sincronizarElenco,structuredClone,crypto,Buffer,Date,Math,SEED:[],sb,executarExperience,executarNegociacoes,executarRecebimentos:(body,usr)=>executarRecebimentos(body,usr,{getStore,sb}),executarCondicoes:(body,usr)=>executarCondicoes(body,usr,{getStore,sb}),executarPrevisaoCusto:(body,usr)=>executarPrevisaoCusto(body,usr,{getStore,sb}),executarClienteCadastro:cc.executar,executarReservas:rc.executar,executarPrecos:pc.executar,executarVagas:vc.executar,connectLambda:()=>{},getStore,Deno:{env:{get:k=>k==='DMD_TOKEN'?'fake-gate':k==='DMD_ROTINA_TOKEN'?'fake-backup':secrets[k]}}});
 const load=p=>{const code=source(p).replace(/^import .+;\n/gm,'').replace('export const handler','const handler');const c=vm.createContext({...context});vm.runInContext(code+';globalThis.testHandler=handler;',c);return c.testHandler;};
 const api=load('supabase/functions/dmd-api/api-core.mjs'),pub=load('supabase/functions/dmd-p/p-core.mjs');
 return {table,reads,publicGet:async(query={})=>pub({httpMethod:'GET',path:'/pp-aaaaaaaaaaaaaaaa',headers:{},queryStringParameters:query}),request:async(action,body={},user='domo',token='fake-gate')=>{const r=await api({httpMethod:'POST',headers:{'x-token':token},body:JSON.stringify({action,...body,...(user?{auth:{usuario:user,senhaHash:'fake'}}:{})})});return {status:r.statusCode,...JSON.parse(r.body)};},pub:async(body={},query={})=>{const r=await pub({httpMethod:'POST',path:'/pp-aaaaaaaaaaaaaaaa',headers:{},queryStringParameters:query,body:JSON.stringify(body)});return {status:r.statusCode,...JSON.parse(r.body)};}};
}
export function store(fetchImpl){const mem=new Map();const storage={getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)};
 const ctx=vm.createContext({window:{API_BASE:'https://fake.invalid',APP_TOKEN:'fake'},localStorage:storage,sessionStorage:storage,navigator:{onLine:true},Date,Math,fetch:fetchImpl,AbortController,setTimeout,clearTimeout});vm.runInContext(source('store.js'),ctx);const s=ctx.window.STORE;s.setUser({usuario:'domo',senhaHash:'fake',papel:'corretor',corretorAtivo:{nome:'Teste'}},true);return{s,mem,ctx};}
export function appTools(code=source('app.js')){const c=vm.createContext({window:{},Date,Math,STORE:{ymdLocal:d=>d.toLocaleDateString('en-CA')}});vm.runInContext(source('proposta-domain.js'),c);vm.runInContext(code.slice(0,code.lastIndexOf("  window.addEventListener('hashchange'"))+";globalThis.testApp={fmtData,scpCalcular"+(code.includes('function scpProposta')?',scpProposta':'')+"};})();",c);return c.testApp;}
