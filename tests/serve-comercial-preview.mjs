// Prévia exclusivamente em loopback. Cada início recria os exemplos em memória.
import {criarServidorVendas} from './serve-vendas-preview.mjs';
import '../comercial-domain.js';

const port=Number(process.env.PORT)||8895;
const {server,base,b}=criarServidorVendas(port);
const D=globalThis.DiamondComercialDomain;
const data=D.dia(new Date()), responsavel='Equipe de demonstração';
const registros=[
  {id:'cor-exemplo',tipo:'corretor',nome:'Corretora de demonstração',empresa:'',empresaUsuario:''},
  {id:'outro-exemplo',tipo:'corretor',nome:'Corretor parceiro de exemplo',empresa:'',empresaUsuario:''},
  {id:'parceria-exemplo',tipo:'parceiro',titulo:'Parceiro de demonstração',organizacao:'Imobiliária de exemplo'},
  {id:'contato-exemplo',tipo:'contato',titulo:'Apresentar as unidades disponíveis',estado:'Contatado',corretorId:'cor-exemplo',proximo:D.andar(data,2)},
  {id:'contatar-exemplo',tipo:'contato',titulo:'Convidar corretor para visita',estado:'A contatar',corretorId:'outro-exemplo'},
  {id:'evento-exemplo',tipo:'evento',titulo:'Café com a rede parceira',estado:'Realizado',categoria:'Café',realizadoEm:data,participantes:['cor-exemplo','parceria-exemplo']},
  {id:'visita-exemplo',tipo:'evento',titulo:'Visita ao empreendimento',estado:'Agendado',categoria:'Visita',hora:'15:00',fimHora:'16:00',participantes:['cor-exemplo']},
  {id:'demanda-exemplo',tipo:'demanda',titulo:'Preparar material para a visita',estado:'Aberta',prioridade:'Normal'},
  {id:'meta-exemplo',tipo:'meta',titulo:'Realizar ações com parceiros',inicio:data,data:D.andar(data,29),alvo:4,indicador:'Ações realizadas'}
];
for(const r of registros){
  const result=await b.request('gestaoComercial',{operacao:'salvar',registro:{data,responsavel,...r}});
  if(result.status!==200)throw Error('Falha ao preparar a prévia local: '+result.status);
}
server.listen(port,'127.0.0.1',()=>console.log('Prévia local: '+base+'/#/comercial'));
