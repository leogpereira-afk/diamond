import './rede-domain.js';

const D = globalThis.DiamondRedeDomain;
export const ehCorretorIndividual = D.ehCorretorIndividual;
const norm = v => String(v ?? '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').toLowerCase();
const igual = (a,b) => norm(a) === norm(b);
const loginDa = (u,login) => login && (u.usuario === login || (u.loginsAntigos || []).includes(login));
const identificador = s => typeof s === 'string' && /^[A-Za-z0-9:_-]{1,180}$/.test(s);
function falha(status,erro) { throw Object.assign(new Error(erro),{status}); }
function campo(valor,max=100) {
  if (valor == null) return '';
  if (typeof valor !== 'string' || valor.trim().length > max) falha(400,'Confira o tamanho dos campos do cadastro.');
  return valor.trim();
}
function identidade(r) { return {nome:r.nome,empresaUsuario:r.empresaUsuario || '',empresa:r.empresa || ''}; }
function historico(...itens) {
  const vistos = new Map();
  for (const v of itens.filter(v=>v?.nome)) {
    const i=identidade(v); vistos.set(JSON.stringify(i),i);
  }
  return [...vistos.values()];
}
async function fichas(sb,tipo) {
  const out=[];
  let depois='';
  do {
    const {data,error} = await sb.rpc('dmd_comercial_pagina',{p_tipo:tipo,p_depois:depois,p_sem_fotos:true});
    if(error || !Array.isArray(data)) throw Error('Não foi possível consultar os cadastros.');
    out.push(...data.slice(0,50).map(r=>r.registro));
    depois=data.length>50?data[49].chave:'';
  } while(depois);
  return out;
}
function montar(usuarios,registros) {
  const agencias=D.agencias(registros,usuarios), pessoas=D.pessoas(registros,usuarios);
  const contaDa = a => a?.id && usuarios.find(u=>u.papel==='corretor' && !ehCorretorIndividual(u) && (u.imobiliariaId===a.id || loginDa(u,a.empresaUsuario)));
  const agenciaDe = p => p.empresaUsuario && agencias.find(a=>a.empresaUsuario===p.empresaUsuario || loginDa(contaDa(a)||{},p.empresaUsuario));
  const individual = p => usuarios.find(u=>u.papel==='corretor' && ehCorretorIndividual(u) && (u.corretorId===p.id || (!u.corretorId && loginDa(u,p.acessoUsuario))));
  const contaDe = r => r.tipo==='imobiliaria'?contaDa(r):(r.empresaUsuario?contaDa(agenciaDe(r)||{}):individual(r));
  const equipe = a => pessoas.filter(p=>agenciaDe(p)?.id===a.id);
  return {agencias,pessoas,contaDa,agenciaDe,individual,contaDe,equipe};
}
function membro(u,p) {
  if(!u || !p)return;
  const daConta=v=>loginDa(u,v.empresaUsuario);
  const anteriores=(p.vinculos||[]).filter(daConta);
  return (u.corretores||[]).find(c=>c.id===p.id || (!c.id && ((daConta(p) && igual(c.nome,p.nome)) ||
    anteriores.some(v=>igual(v.nome,c.nome)) || (daConta(p) && igual(u.corretorAliases?.[c.nome],p.nome)))));
}
function situacao(r,u,senhaGeral) {
  if (r.ativo===false) return 'Inativo';
  if (u?.ativo===false) return 'Acesso bloqueado';
  if (!u?.hash) return 'Sem acesso';
  if (r.tipo==='corretor' && r.empresaUsuario) {
    const c=membro(u,r);
    if(!c)return 'Sem acesso';
    if(c!==u.corretores[0] && !u.hashCorretores && !senhaGeral)return 'Senha pendente';
  }
  return 'Acesso ativo';
}
function restricao(u,usr) {
  return u?.coordenadorComercial && usr.papel!=='admin' ? 'O administrador gerencia esta coordenação.' : '';
}
function referencias(r,u) {
  const nomesLogin=[u?.usuario,...(u?.loginsAntigos||[])].filter(Boolean);
  const vinculos=historico(r,...(r.vinculos||[]));
  const nomes = [r.nome,...Object.entries(u?.corretorAliases||{}).filter(([,v])=>igual(v,r.nome)).map(([k])=>k)];
  if(r.tipo==='corretor') {
    for(const nome of nomes) for(const login of nomesLogin) vinculos.push({nome,empresaUsuario:login,empresa:u?.nome||''});
    if(!r.empresaUsuario) {
      // Reservas antigas sem ID podem identificar a origem pelo rótulo da época.
      for(const empresa of ['Avulso','Autônomo','Corretor']) vinculos.push({nome:r.nome,empresaUsuario:'rede-'+r.id,empresa});
    }
  }
  return {tipo:r.tipo,id:r.id,logins:[...new Set([r.empresaUsuario,...nomesLogin,...vinculos.map(v=>v.empresaUsuario)].filter(Boolean))],
    nomes:r.tipo==='imobiliaria'?[...new Set([r.nome,u?.nome,...vinculos.map(v=>v.nome)].filter(Boolean))]:[],vinculos};
}
function atualizarAlias(u,de,para) {
  if(!de || de===para) return;
  const aliases={...u.corretorAliases};
  for(const k of Object.keys(aliases)) if(aliases[k]===de) aliases[k]=para;
  aliases[de]=para;delete aliases[para];u.corretorAliases=aliases;
}

function alvoDaCarteira(pessoa,rede) {
  const vinculos = p => referencias(p,rede.contaDe(p)).vinculos;
  const chaves = (v,porEmpresa) => [porEmpresa?norm(v.empresa):v.empresaUsuario,norm(v.nome)];
  const meus=vinculos(pessoa), outros=rede.pessoas.filter(p=>p.id!==pessoa.id).flatMap(vinculos);
  function paresExclusivos(porEmpresa) {
    const disputados=new Set(outros.map(v=>JSON.stringify(chaves(v,porEmpresa))));
    const mapa=Object.create(null);
    for(const v of meus){
      const [origem,nome]=chaves(v,porEmpresa);
      if(!origem||!nome||disputados.has(JSON.stringify([origem,nome])))continue;
      const nomes=mapa[origem]||=[];
      if(!nomes.includes(nome))nomes.push(nome);
    }
    return mapa;
  }
  return {id:pessoa.id,origem:pessoa.empresaUsuario,imobiliaria:rede.agenciaDe(pessoa)?.nome||pessoa.empresa,
    logins:[...new Set([...meus.map(v=>v.empresaUsuario).filter(Boolean),'rede-'+pessoa.id])],
    empresas:[...new Set(meus.map(v=>norm(v.empresa)).filter(Boolean))],
    porLogin:paresExclusivos(false),porEmpresa:paresExclusivos(true)};
}

// O autoatendimento da imobiliária também altera o elenco. Uma retirada nessa
// tela encerra a participação na equipe e conserva a ficha para a gestão.
export async function sincronizarElenco({sb,antes,depois,login,novoLogin,autor,renomeados=[]}) {
  const anterior=antes.find(u=>u.usuario===login);
  const conta=depois.find(u=>u.usuario===(novoLogin||login));
  if(!anterior || !conta || ehCorretorIndividual(conta))falha(400,'Confira a imobiliária deste elenco.');
  const registros=(await Promise.all([fichas(sb,'imobiliaria'),fichas(sb,'corretor')])).flat();
  const rede=montar(antes,registros),agencia=rede.agencias.find(a=>rede.contaDa(a)===anterior);
  if(!agencia)falha(409,'Atualize a imobiliária na aba Corretores.');
  const mudancas=new Map(),nomes=new Set();
  const guardar=p=>{const v={...p};delete v.legado;mudancas.set(v.id,v);};
  const elenco=(conta.corretores||[]).map(c=>({nome:campo(c.nome,60),telefone:campo(c.telefone,32)})).filter(c=>c.nome);
  for(const c of elenco){
    if(nomes.has(norm(c.nome)))falha(409,'Cada corretor precisa de um nome distinto na equipe.');
    nomes.add(norm(c.nome));
  }
  const troca=Array.isArray(renomeados)?renomeados:[];
  conta.imobiliariaId=agencia.id;conta.corretores=elenco;
  const mudouEmpresa=conta.usuario!==agencia.empresaUsuario || conta.nome!==agencia.nome;
  if(mudouEmpresa)guardar({...agencia,nome:conta.nome,empresaUsuario:conta.usuario,vinculos:historico(...(agencia.vinculos||[]),agencia)});
  for(const p of rede.equipe(agencia)){
    const antigo=membro(anterior,p),para=antigo && troca.find(t=>t?.de===antigo.nome)?.para;
    const novo=elenco.find(c=>igual(c.nome,para||antigo?.nome||p.nome));
    if(novo && p.ativo===false)falha(409,'Reative o cadastro de '+p.nome+' na aba Corretores antes de adicioná-lo.');
    if(novo)novo.id=p.id;
    if(antigo && !novo){
      conta.nomesBloqueados=[...new Set([...(conta.nomesBloqueados||[]),antigo.nome,...Object.keys(anterior.corretorAliases||{}).filter(k=>anterior.corretorAliases[k]===antigo.nome)])];
      guardar({...p,ativo:false,empresaUsuario:conta.usuario,empresa:conta.nome,vinculos:historico(...(p.vinculos||[]),p)});
    }else if(mudouEmpresa || (novo && (novo.nome!==p.nome || novo.telefone!==(p.telefone||'')))){
      guardar({...p,nome:novo?.nome||p.nome,telefone:novo?.telefone??p.telefone,empresaUsuario:conta.usuario,empresa:conta.nome,vinculos:historico(...(p.vinculos||[]),p)});
    }
  }
  const versoes=Object.fromEntries(registros.map(r=>[r.id,r._versao||0]));
  const {data,error}=await sb.rpc('dmd_rede_confirmar',{p_antes:antes,p_depois:depois,p_versoes:versoes,p_fichas:[...mudancas.values()],p_excluir:null,p_alvo:null,p_autor:autor});
  if(error?.message?.includes('REDE_CONFLITO'))falha(409,'A equipe mudou. Atualize e tente novamente.');
  if(error||!data?.ok)falha(500,'A alteração da equipe não foi confirmada.');
  return elenco;
}

export async function executarCadastroRede(body,usr,{sb,cfg,transferencias,sha,guardaSenha,confereSenha}) {
  const gestor=usr?.papel==='admin' || usr?.usuario==='domo';
  const consultaCoord=body.operacao==='listar' && usr?.coordenadorComercial===true;
  if (!usr?._ehMaster || usr._viaUniversal || !(gestor||consultaCoord)) return {status:403,data:{erro:'Acesso restrito à gestão da rede.'}};
  try {
    const [antes,ag,cor,config]=await Promise.all([cfg.get('usuarios',{type:'json'}),fichas(sb,'imobiliaria'),fichas(sb,'corretor'),
      body.operacao==='listar'?cfg.get('cfg',{type:'json'}):null]);
    if(!Array.isArray(antes)) throw Error('Não foi possível consultar os acessos.');
    const autor=antes.find(u=>u.usuario===usr.usuario);
    if(!autor?.ativo || autor.hash!==usr.hash || autor.papel!==usr.papel || (!gestor && !autor.coordenadorComercial)) falha(403,'A sessão mudou. Entre novamente.');
    const usuarios=structuredClone(antes), registros=[...ag,...cor], rede=montar(usuarios,registros);
    const versoes=Object.fromEntries(registros.map(r=>[r.id,r._versao||0]));
    const revisao=r=>sha(JSON.stringify([r,rede.contaDe(r)||null]));
    function resumo(r) {
      const u=rede.contaDe(r),a=r.tipo==='corretor'?rede.agenciaDe(r):null;
      const proprio=r.tipo==='imobiliaria'||!r.empresaUsuario;
      const protecao=restricao(u,usr);
      const t=r.ultimaTransferenciaCarteira;
      return {id:r.id,tipo:r.tipo,nome:r.nome,telefone:r.telefone|| (proprio?u?.telefone:'') || '',instagram:r.instagram||'',endereco:r.endereco||'',responsavel:r.responsavel||'',
        agenciaId:a?.id||'',empresa:a?.nome||r.empresa||'',vinculo:r.tipo==='corretor'?(r.empresaUsuario?'vinculado':'individual'):'',
        login:proprio?u?.usuario||'':'',logoId:proprio?u?.logoId||'':'',temSenhaEquipe:!!(proprio&&u?.hashCorretores),
        acessoProtegido:protecao||(r.tipo==='imobiliaria'&&u?.usuario==='domo'&&usr.papel!=='admin'?'O administrador gerencia o login principal da Domo.':''),
        exclusaoProtegida:protecao||(r.tipo==='imobiliaria'&&u?.usuario==='domo'?'O login principal da Domo é protegido.':''),
        ativo:r.ativo!==false,
        situacao:situacao(r,u,!!config?.corretorGeralHash),acessoAtivo:u?.ativo!==false,possuiConta:!!(proprio&&u),revisao:revisao(r),protecao,
        titular:r.tipo==='corretor' && !!r.empresaUsuario && !!membro(u,r) && membro(u,r)===u?.corretores?.[0],
        ultimaTransferencia:t?{imobiliaria:t.imobiliaria,em:t.em,clientes:t.resultado?.clientes,propostas:t.resultado?.propostas}:null,
        total:r.tipo==='imobiliaria'?rede.equipe(r).length:0};
    }
    const op=body.operacao;
    if(op==='listar') return {status:200,data:{agencias:rede.agencias.map(resumo),pessoas:rede.pessoas.map(resumo)}};
    if(!['salvar','excluir','inativar','acesso','preverTransferencia','transferirIndividual'].includes(op)) falha(400,'Operação de cadastro inválida.');
    const d=body.dados||{},id=body.id;
    if(!identificador(id)) falha(400,'Identificador de cadastro inválido.');
    const original=[...rede.agencias,...rede.pessoas].find(v=>v.id===id);
    if(op==='transferirIndividual'){
      if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.operacaoId||'') || !/^[0-9a-f]{32}$/.test(body.assinatura||'')) falha(400,'Abra a prévia da transferência antes de confirmar.');
      const recibo=await transferencias.get(body.operacaoId,{type:'json'});
      if(recibo){
        if(recibo.corretorId!==id||recibo.por!==autor.usuario||recibo.destino!==campo(d.login,80).toLowerCase()||recibo.assinatura!==body.assinatura) falha(409,'Esta confirmação já foi utilizada.');
        return {status:200,data:{...recibo.resultado,repetida:true}};
      }
    }
    if(!original && (op!=='salvar'||body.revisao)) falha(404,'O cadastro já foi removido. Atualize a lista.');
    if(original && body.revisao!==revisao(original)) falha(409,'O cadastro mudou. Atualize a lista antes de continuar.');
    const tipo=original?.tipo||d.tipo;
    if(!['corretor','imobiliaria'].includes(tipo)) falha(400,'Escolha o tipo de cadastro.');
    const u=original && rede.contaDe(original), protegido=restricao(u,usr);
    if(protegido) falha(403,protegido);
    if(u?.usuario==='domo' && (tipo==='imobiliaria' && (op==='excluir'||op==='inativar'||(op==='acesso' && (d.ativo===false || (d.login && d.login!=='domo') || usr.papel!=='admin'))))) falha(403,'O acesso principal da Domo é protegido.');
    const registrosSalvar=new Map();
    const gravar = r => { const item={...r};delete item.legado;registrosSalvar.set(item.id,item); };
    const bloquear = (motivo,mensagem,agenciaId='')=>({status:200,data:{ok:false,motivo,mensagem,agenciaId}});
    let alvo=original?{...original}:{id,tipo};
    let checagem=null;
    const possuiConta = !!u && (tipo==='imobiliaria'||!original.empresaUsuario);
    const m=original && tipo==='corretor'?membro(u,original):null;
    // Algumas fichas antigas mudaram de imobiliária sem atualizar o elenco do login anterior.
    function retirarVinculos(exceto) {
      for(const conta of usuarios.filter(x=>x.papel==='corretor' && !ehCorretorIndividual(x) && x!==exceto)){
        const c=membro(conta,original);
        if(!c)continue;
        if(rede.pessoas.some(p=>p.id!==original.id && membro(conta,p)===c)) falha(409,'Há mais de uma ficha ligada ao mesmo nome nesta equipe. Confira os vínculos antes de retirar o corretor.');
        if(restricao(conta,usr))falha(403,restricao(conta,usr));
        if(conta.corretores[0]===c && conta.corretores.length>1) falha(409,'Escolha outro responsável em Gerenciar acesso da imobiliária '+conta.nome+' antes de retirar este corretor.');
        conta.corretores=conta.corretores.filter(v=>v!==c);
        conta.nomesBloqueados=[...new Set([...(conta.nomesBloqueados||[]),c.nome,...Object.keys(conta.corretorAliases||{}).filter(k=>conta.corretorAliases[k]===c.nome)])];
      }
    }
    function removerConta(conta) { if(conta) usuarios.splice(usuarios.indexOf(conta),1); }
    function dadosDeAcesso(conta,individual) {
      const login=campo(d.login||conta?.usuario,80).toLowerCase();
      if(!/^[a-z0-9._-]+$/.test(login) || login==='corretor' || (login==='domo' && conta?.usuario!=='domo')) falha(400,'Informe um login disponível com letras, números, ponto, hífen ou sublinhado.');
      if(usuarios.some(v=>v!==conta && loginDa(v,login))) falha(409,'Esse login já pertence a outro cadastro.');
      const senha=campo(d.senha,160), equipe=individual?'':campo(d.senhaEquipe,160);
      if((!conta && !senha) || (senha && senha.length<6) || (equipe && equipe.length<6)) falha(400,'Use uma senha de pelo menos 6 caracteres.');
      if(!conta) {conta={usuario:login,papel:'corretor',ativo:true,corretores:[],criadoEm:new Date().toISOString()};usuarios.push(conta);}
      if(conta.usuario!==login){conta.loginsAntigos=[...new Set([...(conta.loginsAntigos||[]),conta.usuario])].filter(l=>l!==login);conta.usuario=login;}
      if(senha) conta.hash=guardaSenha(sha(senha));
      if(equipe) conta.hashCorretores=guardaSenha(sha(equipe));
      if((senha && conta.hashCorretores && confereSenha(sha(senha),conta.hashCorretores).ok) || (equipe && confereSenha(sha(equipe),conta.hash).ok)) falha(400,'Escolha senhas diferentes para o responsável e a equipe.');
      conta.nome=alvo.nome;conta.telefone=alvo.telefone||'';conta.ativo=d.ativo!==false;
      if(individual){conta.tipoCadastro='corretor';conta.corretorId=id;conta.corretores=[{id,nome:alvo.nome,telefone:alvo.telefone||''}];}
      else {conta.imobiliariaId=id;conta.tipoCadastro='imobiliaria';}
      return conta;
    }
    function vincularEquipe(p,conta) {
      if(!conta || p.ativo===false)return;
      const c=membro(conta,p);
      if(conta.nomesBloqueados) conta.nomesBloqueados=conta.nomesBloqueados.filter(n=>!igual(n,p.nome));
      if(c){c.id=p.id;c.nome=p.nome;c.telefone=p.telefone||'';}
      else {conta.corretores||=[];conta.corretores.push({id:p.id,nome:p.nome,telefone:p.telefone||''});}
    }
    function atualizarAgencia(orig,conta) {
      const destino=conta?.usuario||orig?.empresaUsuario||'ag-'+id;
      alvo.empresaUsuario=destino;
      if(!orig) return;
      alvo.vinculos=historico(...(orig.vinculos||[]),orig);
      for(const p of rede.equipe(orig)){
        const c=membro(conta,p);
        if(c) c.id=p.id;
        if(orig.nome!==alvo.nome || orig.empresaUsuario!==destino || (!u && conta)) {
          const ajustado={...p,empresaUsuario:destino,empresa:alvo.nome,vinculos:historico(...(p.vinculos||[]),p)};
          gravar(ajustado);if(!u && conta)vincularEquipe(ajustado,conta);
        }
      }
    }
    if(op==='preverTransferencia'||op==='transferirIndividual') {
      const agencia=tipo==='corretor'&&rede.agenciaDe(original);
      if(!agencia||original.ativo===false)falha(409,'Selecione um corretor ativo vinculado a uma imobiliária.');
      const origem=alvoDaCarteira(original,rede);
      const precisaResponsavel=!!m&&m===u.corretores[0]&&u.corretores.length>1;
      const substitutos=precisaResponsavel?rede.equipe(agencia).filter(p=>p.id!==id && p.ativo!==false && membro(u,p)):[];
      if(precisaResponsavel&&!substitutos.length)falha(409,'Defina outro responsável ativo na imobiliária antes de transferir.');
      const existente=rede.individual(original);
      if(op==='preverTransferencia'){
        const {data,error}=await sb.rpc('dmd_rede_prever_transferencia',{p_alvo:origem});
        if(error||!data)throw Error('Não foi possível consultar a carteira. Tente novamente.');
        return {status:200,data:{...data,loginExistente:existente?.usuario||'',substitutos:substitutos.map(p=>({id:p.id,nome:p.nome}))}};
      }
      if(precisaResponsavel){
        const substituto=substitutos.find(p=>p.id===d.substitutoId);
        if(!substituto)falha(400,'Escolha quem será o responsável da imobiliária.');
        const titular=membro(u,substituto);
        u.corretores=[titular,...u.corretores.filter(c=>c!==titular)];
      }
      if(!campo(d.login,80)||d.ativo===false)falha(400,'Informe o login individual que receberá a carteira.');
      retirarVinculos();
      alvo.vinculos=historico(...(original.vinculos||[]),...referencias(original,rede.contaDe(original)).vinculos,original);
      alvo.empresaUsuario='';alvo.empresa='';delete alvo.legado;
      alvo.acessoUsuario=dadosDeAcesso(existente,true).usuario;
      const {data,error}=await sb.rpc('dmd_rede_transferir_individual',{p_antes:antes,p_depois:usuarios,p_versoes:versoes,p_ficha:alvo,
        p_alvo:origem,p_operacao:body.operacaoId,p_assinatura:body.assinatura,p_autor:autor.usuario});
      if(error?.message?.includes('REDE_CARTEIRA_MUDOU')) falha(409,'A carteira mudou. Atualize a lista e confira os novos totais.');
      if(error?.message?.includes('REDE_CONFLITO')) falha(409,'O cadastro mudou. Atualize a lista antes de transferir.');
      if(error?.message?.includes('REDE_OPERACAO_CONFLITO')) falha(409,'Esta confirmação já foi utilizada.');
      if(error||!data?.ok)throw Error('A confirmação da transferência não chegou. Tente novamente para consultar o resultado.');
      return {status:200,data};
    } else if(op==='excluir') {
      if(tipo==='imobiliaria' && rede.equipe(original).length) return bloquear('equipe','Transfira ou desvincule os corretores antes de excluir esta imobiliária.',id);
      if(tipo==='corretor') retirarVinculos();
      if(possuiConta) removerConta(u);
      checagem=referencias(original,u);
    } else if(op==='inativar') {
      if(possuiConta) u.ativo=false;
      if(tipo==='corretor') retirarVinculos();
      alvo.ativo=false;alvo.vinculos=historico(...(original.vinculos||[]),original);gravar(alvo);
    } else if(op==='acesso') {
      if(tipo==='corretor' && original.empresaUsuario) falha(400,'Gerencie o acesso pela imobiliária do corretor.');
      if(alvo.ativo===false && d.ativo===true) alvo.ativo=true;
      const conta=dadosDeAcesso(u,tipo==='corretor');
      if(tipo==='imobiliaria'){
        atualizarAgencia(original,conta);
        if(d.titularId){
          const p=rede.pessoas.find(p=>p.id===d.titularId && rede.agenciaDe(p)?.id===id && p.ativo!==false);
          const c=p && membro(conta,p);
          if(!c)falha(400,'Escolha um responsável ativo da equipe.');
          conta.corretores=[c,...conta.corretores.filter(v=>v!==c)];
        }
      }else {
        alvo.vinculos=historico(...(original.vinculos||[]),...(u?[{nome:original.nome,empresaUsuario:original.acessoUsuario||u.usuario,empresa:original.nome}]:[]));
        alvo.acessoUsuario=conta.usuario;
      }
      gravar(alvo);
    } else {
      if(original?.ativo===false && d.reativar===true)alvo.ativo=true;
      alvo.nome=campo(d.nome,tipo==='corretor'?60:100);
      if(!alvo.nome) falha(400,'Informe o nome do cadastro.');
      alvo.telefone=campo(d.telefone,32);alvo.instagram=D.instagram(campo(d.instagram,120));
      if(d.foto!==undefined){
        if(d.foto!=='' && (typeof d.foto!=='string' || d.foto.length>43500 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(d.foto))) falha(400,'Foto de perfil inválida.');
        alvo.foto=d.foto;
      }
      if(tipo==='imobiliaria'){
        alvo.endereco=campo(d.endereco,220);alvo.responsavel=campo(d.responsavel,100);
        if(rede.agencias.some(a=>a.id!==id && igual(a.nome,alvo.nome))) falha(409,'Já existe uma imobiliária com este nome.');
        const conta=!u && d.login?dadosDeAcesso(null,false):u;
        atualizarAgencia(original,conta);
        if(conta){conta.nome=alvo.nome;conta.telefone=alvo.telefone;}
      }else{
        // Versões em cache podem enviar o nome anterior do vínculo.
        const vinculo=d.vinculo==='autonomo'?'individual':d.vinculo;
        if(!['individual','vinculado'].includes(vinculo)) falha(400,'Escolha o vínculo do corretor.');
        const agencia=vinculo==='vinculado'?rede.agencias.find(a=>a.id===d.agenciaId):null;
        if(vinculo==='vinculado' && !agencia) falha(400,'Selecione uma imobiliária cadastrada.');
        const destino=agencia&&rede.contaDa(agencia);
        if(agencia && agencia.ativo===false && rede.agenciaDe(original||{})?.id!==agencia.id) falha(409,'Esta imobiliária está inativa. Escolha uma imobiliária ativa.');
        if(restricao(destino,usr)) falha(403,restricao(destino,usr));
        if(agencia && rede.pessoas.some(p=>p.id!==id && rede.agenciaDe(p)?.id===agencia.id && igual(p.nome,alvo.nome))) falha(409,'Já existe um corretor com este nome na equipe.');
        if(original) retirarVinculos(destino);
        if(original && (!original.empresaUsuario && agencia) && u){
          if(u.ativo!==false) falha(409,'Bloqueie o login individual em Gerenciar acesso antes de vincular o corretor à equipe.');
          removerConta(u);delete alvo.acessoUsuario;
        }
        alvo.vinculos=historico(...(original?.vinculos||[]),original, ...(original && !original.empresaUsuario && u?[{nome:original.nome,empresaUsuario:u.usuario,empresa:u.nome}]:[]));
        alvo.empresaUsuario=agencia?.empresaUsuario||'';alvo.empresa=agencia?.nome||'';
        if(destino && (alvo.ativo!==false || d.reativar===true)){
          if(destino===u && m){atualizarAlias(u,m.nome,alvo.nome);m.id=id;m.nome=alvo.nome;m.telefone=alvo.telefone;}
          vincularEquipe(alvo,destino);
        }else if(!agencia){
          const individual=original && !original.empresaUsuario?u:null;
          if(individual||d.login){const ativo=individual?.ativo;const conta=dadosDeAcesso(individual,true);if(individual && !Object.hasOwn(d,'ativo'))conta.ativo=ativo;alvo.acessoUsuario=conta.usuario;}
        }
      }
      gravar(alvo);
    }
    const {data,error}=await sb.rpc('dmd_rede_confirmar',{p_antes:antes,p_depois:usuarios,p_versoes:versoes,p_fichas:[...registrosSalvar.values()],p_excluir:op==='excluir'?id:null,p_alvo:checagem,p_autor:usr.usuario});
    if(error?.message?.includes('REDE_CONFLITO')) falha(409,'A rede mudou durante a operação. Atualize e tente novamente.');
    if(error||!data)throw Error('Não foi possível confirmar a alteração na rede.');
    return {status:200,data};
  }catch(e){return {status:e.status||(/Instagram/.test(e.message)?400:500),data:{erro:e.message||'Não foi possível atualizar o cadastro.'}};}
}
