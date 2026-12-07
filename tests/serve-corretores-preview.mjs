import {postgresRede} from './postgres-rede.mjs';
// Preview local com registros fictícios e transporte restrito ao próprio servidor.
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {backend,source} from './helpers.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));const pg=process.env.DMD_TEST_PGLITE?await postgresRede():null;const b=backend({confirmarRede:pg?.confirmar});
b.table('unidades').set('u-1',{id:'u-1',unidade:'1',status:'Disponível',precoBase:300000,area:40,andar:4,desconto:0,atualizadoEm:'2026-09-09T20:00:00Z'});
b.table('unidades').set('u-2',{id:'u-2',unidade:'2',status:'Vendido',compradorNome:'Cliente de teste',vendedorNome:'Teste',vendedorEmpresa:'Domo',precoBase:350000,area:45,andar:4,desconto:0,atualizadoEm:'2026-09-09T20:00:00Z'});
for(const [id,unidade,prazo,cliente] of [['u-3','3','','Cliente sem prazo'],['u-4','4','2026-01-01T10:00:00Z','Cliente vencido'],['u-5','5','2027-12-31T20:00:00Z','Cliente ativo']])b.table('unidades').set(id,{id,unidade,status:'Reservado',precoBase:320000,area:42,andar:4,desconto:0,reserva:{prazo,cliente,corretor:'Teste',empresa:'Domo'},atualizadoEm:'2026-09-09T20:00:00Z'});
const cfg={dataTabela:'09/09/2026',versao:'Prévia local',atualizadoEm:'2026-09-09T20:00:00Z',correcaoMensal:.006,correcaoDesde:13,balQtde:0,balValor:10000,balPrimeiro:6,balIntervalo:6,chavesMes:36,diaVenc:10};b.table('cfg').set('cfg',cfg);
b.table('leads').set('lead-teste',{id:'lead-teste',cliente:'Cliente de teste',clienteTel:'',unidade:'1',primeiroContato:'2026-08-07',proximoContato:'2026-09-11',empresaUsuario:'domo',empresaNome:'Domo',corretorNome:'Teste',estagio:'proposta',temp:'morno',criadoEm:'2026-08-07T15:00:00Z',atualizadoEm:'2026-09-09T20:00:00Z'});
for(const [id,cliente] of [['lead-ana','Ana de teste'],['lead-zelia','Zélia de teste']])b.table('leads').set(id,{id,cliente,clienteTel:'',empresaUsuario:'domo',empresaNome:'Domo',corretorNome:'Teste',estagio:'novo',criadoEm:'2026-09-09T20:00:00Z',atualizadoEm:'2026-09-09T20:00:00Z'});
b.table('cfg').set('usuarios', [
 {usuario:'domo',nome:'Domo · demonstração',hash:'fake',papel:'corretor',ativo:true,hashCorretores:'fake',temSenhaEquipe:true,corretores:[{nome:'Teste'},{nome:'Sofia de teste'}]},
 {usuario:'horizonte',nome:'Horizonte Imóveis · demonstração',hash:'fake',papel:'corretor',ativo:true,corretores:[{nome:'João de teste'},{nome:'Maria de teste'},{nome:'Pedro de teste'}]},
 {usuario:'parque',nome:'Parque Negócios · demonstração',hash:'fake',papel:'corretor',ativo:false,corretores:[{nome:'Rafael de teste'}]},
 {usuario:'admin',nome:'Admin de teste',hash:'fake',papel:'admin',ativo:true}
]);
b.table('cfg').get('usuarios').push({usuario:'ninademo',nome:'Nina de teste',hash:'fake',papel:'corretor',tipoCadastro:'autonomo',corretorId:'cor-nina',ativo:true,corretores:[{id:'cor-nina',nome:'Nina de teste'}]});
b.table('comercial').set('cor-nina',{id:'cor-nina',tipo:'corretor',nome:'Nina de teste',empresaUsuario:'',acessoUsuario:'ninademo',_versao:1});
b.table('comercial').set('cor-lia',{id:'cor-lia',tipo:'corretor',nome:'Lia de teste',telefone:'',empresaUsuario:'',_versao:1});
b.table('propostas').set('p-lia',{id:'p-lia',corretorId:'cor-lia',corretor:'Lia de teste',criadoEm:'2026-09-09T12:00:00Z'});
if(process.env.DMD_PREVIA_CARTEIRA==='1'){
 const cliente='Cliente da carteira de Maria';
 b.table('leads').set('lead-carteira-maria',{id:'lead-carteira-maria',cliente,unidade:'1',corretorNome:'Maria de teste',empresaNome:'Horizonte Imóveis · demonstração',empresaUsuario:'horizonte',criadoEm:'2025-12-01T12:00:00Z',estagio:'proposta',obs:'Retorno combinado com Maria.'});
 b.table('propostas').set('p-carteira-maria',{id:'p-carteira-maria',cliente,unidade:'1',unidadeId:'u-1',leadId:'lead-carteira-maria',corretor:'Maria de teste',corretorEmpresa:'Horizonte Imóveis · demonstração',corretorUsuario:'horizonte',criadoEm:'2025-12-02T12:00:00Z',neg:345000,forma:'perso',formaLabel:'Personalizado'});
}
// Retoma a rede fictícia da prévia anterior. As credenciais de demonstração
// continuam no fixture e não são exportadas no arquivo de retomada.
if(process.env.DMD_PREVIA_REDE){
 const {fichas,usuarios}=JSON.parse(fs.readFileSync(process.env.DMD_PREVIA_REDE,'utf8'));
 const credenciais=b.table('cfg').get('usuarios');
 b.table('cfg').set('usuarios',usuarios.map(({temSenhaEquipe,...dados})=>{
   const conta=credenciais.find(c=>c.usuario===dados.usuario);
   if(!conta)throw Error('Esta rede não corresponde às credenciais fictícias da prévia.');
   return {...dados,hash:conta.hash,...(conta.hashCorretores?{hashCorretores:conta.hashCorretores}:{})};
 }));
 for(const [id,r] of b.table('comercial'))if(['imobiliaria','corretor'].includes(r.tipo))b.table('comercial').delete(id);
 for(const ficha of fichas)b.table('comercial').set(ficha.id,ficha);
}
if(pg){
 await pg.db.query("insert into public.dmd_kv(store,key,valor) values('cfg','usuarios',$1)",[JSON.stringify(b.table('cfg').get('usuarios'))]);
 await pg.migrarPerfis();
 const {rows}=await pg.db.query("select valor from public.dmd_kv where store='cfg' and key='usuarios'");
 b.table('cfg').set('usuarios',rows[0].valor);
}
const session={usuario:'domo',senhaHash:'fake',nome:'Domo',papel:'corretor',ehMaster:true,temSenhaEquipe:true,corretores:[{nome:'Teste'}],corretorAtivo:{nome:'Teste'},empresa:'Domo'};
b.table('propostas').set('p-teste-scp',{id:'p-teste-scp',unidadeId:'u-2',unidade:'2',cliente:'Cliente de teste',clienteTel:'',corretor:'Corretor original',corretorUsuario:'domo',corretorEmpresa:'Domo',neg:270000.45,forma:'scp',formaLabel:'SCP',leadId:'lead-teste',criadoEm:'2026-07-20T15:00:00Z',inp:{desc10:true,p12:true,corr:2}});
b.table('propostas').set('p-teste-comum',{id:'p-teste-comum',unidadeId:'u-1',unidade:'1',cliente:'Cliente de teste',corretor:'Teste',corretorUsuario:'domo',neg:300000,forma:'perso',formaLabel:'Personalizado',leadId:'lead-teste',criadoEm:'2026-09-09T15:00:00Z',inp:{entradaPct:20,finalPct:30,nParcelas:24,chavesMes:36,dataProposta:'2026-09-09',diaVenc:10}});
b.table('envios').set('pp-aaaaaaaaaaaaaaaa',{id:'pp-aaaaaaaaaaaaaaaa',propostaId:'p-teste-scp',leadId:'lead-teste',numero:7,unidade:'2',cliente:'Cliente de teste',corretor:'Corretor original',por:'domo',em:'2026-07-20T15:00:00Z',eventos:[],views:2});
b.table('envios').set('pp-bbbbbbbbbbbbbbbb',{id:'pp-bbbbbbbbbbbbbbbb',propostaId:'p-ausente',numero:7,unidade:'2',cliente:'Sem vínculo de teste',corretor:'Teste',por:'domo',em:'2026-07-20T15:30:00Z',eventos:[],views:0});
const estadoVagas={fonte:{lidoEm:'2026-10-01T12:00:00Z',abaUnica:true},unidades:[{apartamento:'Apto 2'}],ajustes:{},historico:[],vagas:Array.from({length:82},(_,i)=>({numero:i+1,codigo:'V'+String(i+1).padStart(2,'0'),piso:i<25?0:i<51?1:2,apartamento:i===17?'Apto 2':'',cliente:i===17?'Cliente de teste':'',situacao:i===17?'vendida':'disponivel',area:'45 m²',contrato:'',reserva:'',expiracao:'',observacoes:'',alertas:[],avisos:[],origem:{vinculos:[],gestao:{}},assinatura:'teste'}))};
const port=Number(process.env.PORT)||8769;const base='http://127.0.0.1:'+port;const events=[];
http.createServer(async(req,res)=>{try{const u=new URL(req.url,base);let text='',type='application/json';
 if(u.pathname==='/api/dmd-api'){let body='';for await(const chunk of req)body+=chunk;const data=JSON.parse(body||'{}');if(!['list','getCfg','listLeads','listReservas','listPropostas','listEnvios','getFoto'].includes(data.action))events.push({action:data.action,body:data});const r=data.action==='vagas'&&data.operacao==='carregar'?{status:200,ok:true,estado:estadoVagas,revisao:1}:data.action==='vagas'&&data.operacao==='paraProposta'?{status:200,ok:true,vagas:[{codigo:'V01',pavimento:'Térreo'},{codigo:'V26',pavimento:'2º pavimento'}]}:await b.request(data.action,data,null);res.statusCode=r.status;text=JSON.stringify(r);}
 else if(u.pathname.startsWith('/api/dmd-p/')){text=JSON.stringify({cliente:'Cliente de teste',corretor:'Corretor de teste',valor:300000,unidade:'1',area:40,andar:4,em:'2026-09-09T20:00:00Z',whats:'5511999999999',ok:true,resumo:{modalidade:'Personalizado',validade:'2026-10-08',vaga:'V01 · Térreo',itens:[{rotulo:'Entrada',valor:'R$ 30.000,00'},{rotulo:'Parcelas mensais',valor:'36 × R$ 3.333,33 (valores nominais)'},{rotulo:'Parcela final',valor:'R$ 150.000,00 · mês 36'},{rotulo:'Correção',valor:'INCC'}]}});}
 else if(u.pathname==='/audit-state'){text=JSON.stringify({events,propostas:[...b.table('propostas').values()],reservas:[...b.table('reservas').values()]});}
 else if(u.pathname==='/fixture.js'){type='application/javascript';text=`localStorage.setItem('dv_user',${JSON.stringify(JSON.stringify(session))});localStorage.setItem('dv_owner','domo');localStorage.setItem('dv_fila','[]');`;}
 else if(u.pathname==='/config.js'){type='application/javascript';text=`window.API_BASE=${JSON.stringify(base+'/api')};window.APP_TOKEN='fake';window.P_URL=${JSON.stringify(base+'/api/dmd-p')};`;}
 else{const name=u.pathname==='/'?'index.html':decodeURIComponent(u.pathname).slice(1);const filename=path.resolve(root,name);if(!filename.startsWith(root)||!fs.existsSync(filename)||!fs.statSync(filename).isFile()){res.statusCode=404;text='Not found';}else{const ext=path.extname(filename);type={'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.webmanifest':'application/manifest+json'}[ext]||'application/octet-stream';let data=fs.readFileSync(filename);if(name==='index.html')data=Buffer.from(data.toString().replace(/<script src="config.js\?v=\d+">/,tag=>'<script src="fixture.js"></script>'+tag).replace('<body>', '<body><div style="padding:8px;background:#fff3cd;text-align:center;font-size:12px">PRÉVIA LOCAL · Dados fictícios · Nenhuma alteração no sistema real</div>'));if(name==='p.html')data=Buffer.from(data.toString().replace('https://reoghclxripktzpdwhiy.supabase.co/functions/v1/dmd-p/',base+'/api/dmd-p/'));text=data;}}
 res.setHeader('Content-Type',type);res.setHeader('Cache-Control','no-store');res.setHeader('Content-Security-Policy',"connect-src 'self' data:; object-src 'none'");res.end(text);
 }catch(e){res.statusCode=500;res.end(JSON.stringify({erro:e.message}));}}).listen(port,'127.0.0.1',()=>console.log('Prévia isolada em '+base));
