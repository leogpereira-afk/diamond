import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../comercial-marketing.js';
import {executarExperience} from '../supabase/functions/dmd-api/experience-api.mjs';
const M=globalThis.ComercialMarketing;
test('cola os rótulos e formatos da Central por fonte, separando milhares, percentuais e moeda',()=>{
 const resumo='Marketing · Domo\n\nSite — Leitura confirmada\nColeta: 01/06/2026\nPeríodo: 01/05/2026 a 31/05/2026\nVisitantes ativos: 0; Tempo de engajamento por sessão: 9,4 s; Taxa de engajamento: 42,1%\n\nGoogle Ads — Leitura confirmada\nColeta: 01/06/2026\nPeríodo: 01/05/2026 a 31/05/2026\nInvestimento: R$ 1.234,50; Cliques: 1.234; CTR: 2,75%';
 assert.deepEqual(M.colar('ga4',resumo).valores,{usuarios:'0',tempo_engajamento:'9.4',taxa_engajamento:'42.1'});
 const p=M.colar('google_ads',resumo);
 assert.deepEqual(p,{valores:{gasto:'1234.5',cliques:'1234',ctr:'2.75'},periodo:{inicio:'2026-05-01',fim:'2026-05-31'},moeda:'BRL',ignoradas:0});
 assert.deepEqual(M.colar('instagram','Contas alcançadas\t1.800\nSeguidores ao fim do período\n400').valores,{alcance:'1800',seguidores:'400'});
 assert.throws(()=>M.colar('google_ads',resumo.replace('Marketing · Domo','Marketing · Outra')));
 assert.throws(()=>M.colar('ga4','Visitantes ativos\t1.abc'));
 assert.throws(()=>M.colar('google_ads','Investimento\tR$ 1\nCPC\tUSD 3'));
});
test('reimportações conservam medições mais recentes e períodos consolidados; dados antigos têm exibição segura',()=>{
 const base={coletadoEm:'2026-05-10T12:00:00Z',completo:true,metricas:{gasto:1,cliques:2}};
 assert.equal(M.pularImportacao(base,{...base,metricas:{cliques:2,gasto:1}}),true);
 assert.equal(M.pularImportacao(base,{...base,coletadoEm:'2026-05-09T12:00:00Z',metricas:{gasto:5}}),true);
 assert.equal(M.pularImportacao(base,{...base,completo:false}),true);
 assert.equal(M.pularImportacao(base,{...base,coletadoEm:'2026-05-11T12:00:00Z',metricas:{gasto:3}}),false);
 assert.equal(M.mostrarValor('cpc',2,'moeda-antiga'),'2 · moeda pendente');
 assert.equal(M.mostrarValor('usuarios',{}),'Pendente');
 assert.equal(M.mostrarValor('usuarios','0'),'0');
});
test('a projeção Domo lê períodos isolados, taxa como fração, ausentes nulos e zero real',()=>{
 const fonte={id:'google_ads',coletadoEm:'2026-06-01T12:00:00Z',estado:'parcial',moeda:'BRL',periodos:[{inicio:'2026-05-01',fim:'2026-05-31',metricas:{impressoes:100,cliques:10,gasto:20,conversoes:0}}]};
 const raw={empresa:{id:'domo'},detalhe:{fontes:[fonte]}};
 const linhas=M.projetar(raw),p=linhas.find(x=>!x.semPeriodo);
 assert.equal(linhas.find(x=>x.semPeriodo).estado,'parcial');
 assert.deepEqual(M.projetar({...raw,detalhe:{fontes:[{...fonte,estado:'reconectar',periodos:[]}]}}).map(x=>x.estado),['reconectar']);
 assert.equal(p.metricas.ctr,.1);assert.equal(p.metricas.cpc,2);assert.equal(p.metricas.custo_conversao,null);assert.equal(p.metricas.conversoes,0);
 assert.throws(()=>M.projetar({...raw,empresa:{id:'outra'}}));assert.equal(M.limpar('ga4',{usuarios:0}).sessoes,null);
 assert.throws(()=>M.projetar({...raw,detalhe:{fontes:[{...fonte,periodos:[{...fonte.periodos[0],fim:'inválido'}]}]}}));
});
export function ambiente(){
 const db=new Map();
 const getStore=store=>({get:async id=>db.get(store+':'+id),listJSON:async()=>[...db].filter(([k])=>k.startsWith(store+':')).map(([,valor])=>({valor}))});
 const sb={rpc:async(_name,p)=>{
   const k='experience_ciclos:'+p.p_id;
   if((db.get(k)?.revisao||0)!==p.p_revisao)return {error:{message:'EXPERIENCE_CONFLITO'}};
   db.set(k,structuredClone(p.p_estado));return {data:true};
 }};
 const run=(operacao,dados={})=>executarExperience({operacao,dados:{id:'piloto',operacaoId:'teste-'+crypto.randomUUID(),revisao:db.get('experience_ciclos:piloto')?.revisao||0,...dados}},{usuario:'operador-ficticio'},{getStore,sb,now:new Date('2026-05-15T16:00:00Z')});
 return {db,run};
}
export const rascunho={titulo:'Piloto fictício',objetivo:'Testar',responsavel:'Equipe de teste',inicio:'2026-05-01',fim:'2026-06-30',regras:[{categoria:'Café',pontos:10,limite:1}],brindes:[{id:'caneca',titulo:'Caneca fictícia',custo:5,estoque:1}],participantes:[{id:'a',nome:'Participante A'},{id:'b',nome:'Participante B'}]};
test('ciclo fictício pontua presença uma vez, preserva limite e saldo, reserva último item só uma vez e estorna cancelamento',async()=>{
 const {db,run}=ambiente();
 const evento={id:'cafe',tipo:'evento',cicloId:'piloto',titulo:'Café de teste',categoria:'Café',estado:'Realizado',realizadoEm:'2026-05-10',participantes:['a','b']};
 db.set('comercial:cafe',evento);
 assert.equal((await run('criar',rascunho)).status,200);
 assert.equal((await run('ativar')).status,200);
 assert.equal((await run('presenca',{eventoId:'cafe'})).data.ciclo.lancamentos.length,2);
 assert.equal((await run('presenca',{eventoId:'cafe'})).status,409);
 db.set('comercial:outro',{...evento,id:'outro'});assert.equal((await run('presenca',{eventoId:'outro'})).status,409);
 const concorrentes=await Promise.all(['a','b'].map(p=>run('resgatar',{participanteId:p,brindeId:'caneca'})));
 assert.deepEqual(concorrentes.map(x=>x.status).sort(),[200,409]);
 const r=concorrentes.find(x=>x.status===200).data.ciclo.resgates[0];
 assert.equal((await run('aprovar',{resgateId:r.id})).data.ciclo.resgates[0].estado,'Aprovado');
 const cancelado=await run('cancelar',{resgateId:r.id,motivo:'Agenda alterada'});
 assert.equal(cancelado.data.ciclo.lancamentos.filter(l=>l.participanteId===r.participanteId).reduce((s,l)=>s+l.pontos,0),10);
 const repete=await run('resgatar',{participanteId:'b',brindeId:'caneca'});assert.equal(repete.status,200);
 const rid=repete.data.ciclo.resgates.at(-1).id;
 assert.equal((await run('aprovar',{resgateId:rid})).status,200);
 assert.equal((await run('entregar',{resgateId:rid})).status,200);
 assert.equal((await run('cancelar',{resgateId:rid,motivo:'Entregue'})).status,409);
 assert.equal((await run('regra',{categoria:'Café',pontos:5,limite:3,vigencia:'2026-05-13',motivo:'Teste'})).status,400);
 assert.equal((await run('regra',{categoria:'Café',pontos:5,limite:3,vigencia:'2026-06-01',motivo:'Teste'})).status,200);
 assert.equal((await run('encerrar')).data.ciclo.estado,'Encerrado');assert.equal((await run('resgatar',{participanteId:'b',brindeId:'caneca'})).status,400);
});
