// O router autoriza a equipe antes de chegar aqui. Estado e histórico de cada
// ciclo são confirmados juntos pela transação; nenhuma alteração usa setJSON.
const ESTOQUE = 'experience_ciclos';
const fail = (msg, status=400) => { throw Object.assign(new Error(msg), {status}); };
const str = (v,n) => typeof v==='string' ? v.trim().slice(0,n) : '';
function obrig(v,n) { const t=str(v,n); if(!t)fail('Preencha os campos obrigatórios.'); return t; }
function inteiro(v,min,max) {
  if(!Number.isSafeInteger(v)||v<min||v>max)fail('Confira a quantidade e a pontuação.');
  return v;
}
function data(v) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)fail('Data inválida.');
  return v;
}
function br(d) { return new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(d); }
function lista(v,n) { if(!Array.isArray(v)||v.length>n)fail('Quantidade de itens inválida.');return v; }
function chave(v) {
  if(!/^[a-zA-Z0-9_-]{1,100}$/.test(v||''))fail('Identificador inválido.');
  return v;
}
const participante = (c,id) => c.participantes.find(p=>p.id===id) || fail('Escolha um participante inscrito.');
const saldo = (c,id) => c.lancamentos.filter(l=>l.participanteId===id).reduce((s,l)=>s+l.pontos,0);
const disponivel = (c,b) => b.estoque-c.resgates.filter(r=>r.brindeId===b.id&&r.estado!=='Cancelado').length;
function estadoResgate(r,op) {
  const proximo={aprovar:{Solicitado:'Aprovado'},entregar:{Aprovado:'Entregue'},cancelar:{Solicitado:'Cancelado',Aprovado:'Cancelado'}};
  return proximo[op][r.estado] || fail('Esta etapa do resgate já foi concluída.',409);
}
function regra(r,c) {
  const inicio=data(r.vigencia||c.inicio);
  if(inicio<c.inicio||inicio>c.fim)fail('A regra deve vigorar dentro do ciclo.');
  return {categoria:obrig(r.categoria,80),pontos:inteiro(r.pontos,1,100000),limite:inteiro(r.limite,1,10000),vigencia:inicio};
}
function configurar(d,c) {
  c.titulo=obrig(d.titulo,120);c.objetivo=obrig(d.objetivo,500);c.responsavel=obrig(d.responsavel,140);
  c.inicio=data(d.inicio);c.fim=data(d.fim);if(c.inicio>c.fim)fail('Confira o período do ciclo.');
  c.participantes=lista(d.participantes,1000).map(p=>({id:obrig(p.id,200),nome:obrig(p.nome,150)}));
  if(new Set(c.participantes.map(p=>p.id)).size!==c.participantes.length)fail('Há participantes repetidos.');
  c.regras=lista(d.regras,60).map(r=>regra(r,c));
  if(new Set(c.regras.map(r=>r.categoria+'|'+r.vigencia)).size!==c.regras.length)fail('Há regras repetidas para a mesma atividade e vigência.');
  c.brindes=lista(d.brindes,100).map(b=>{
    const foto=str(b.foto,650);
    if(foto){let u;try{u=new URL(foto);}catch{fail('Informe uma URL de foto válida.');}if(u.protocol!=='https:'||u.username||u.password)fail('Use uma imagem HTTPS.');}
    return {id:chave(b.id),titulo:obrig(b.titulo,120),descricao:str(b.descricao,500),retirada:str(b.retirada,500),foto,custo:inteiro(b.custo,1,1000000),estoque:inteiro(b.estoque,0,10000)};
  });
  if(new Set(c.brindes.map(b=>b.id)).size!==c.brindes.length)fail('Brinde repetido.');
}
function alterar(op,d,anterior,evento,usuario,agora) {
  const hoje=br(agora),em=agora.toISOString(), motivo=str(d.motivo,500);
  const c=structuredClone(anterior||{id:chave(d.id),revisao:0,estado:'Rascunho',lancamentos:[],resgates:[],historico:[]});
  if(op!=='criar'&&!anterior)fail('Ciclo não encontrado.',404);
  const audit={operacao:op,operacaoId:chave(d.operacaoId),em,por:usuario};
  function lancar(participanteId,pontos,origem) {
    c.lancamentos.push({id:audit.operacaoId+'-'+c.lancamentos.length,participanteId,pontos,em,por:usuario,...origem});
  }
  switch(op) {
    case 'criar':
    case 'editar':
      if((op==='criar'&&anterior)||c.estado!=='Rascunho')fail('A configuração inicial só pode ser gravada no rascunho.',409);
      configurar(d,c);break;
    case 'ativar':
      if(c.estado!=='Rascunho'||!c.participantes.length||!c.regras.length||!c.brindes.length||c.fim<hoje)fail('Para ativar, confira o período, participantes, regras e brindes.');
      c.estado='Ativo';break;
    case 'encerrar':
      if(c.estado!=='Ativo')fail('Escolha um ciclo ativo.');
      c.estado='Encerrado';break;
    case 'regra': {
      const r=regra(d,c);
      if(c.estado!=='Ativo'||r.vigencia<=hoje||c.regras.some(x=>x.categoria===r.categoria&&x.vigencia===r.vigencia))fail('Use uma vigência futura e única no ciclo ativo.');
      c.regras.push(r);audit.motivo=obrig(motivo,500);audit.regra=r;break;
    }
    case 'presenca': {
      if(c.estado!=='Ativo'||evento?.tipo!=='evento'||evento.estado!=='Realizado'||evento.cicloId!==c.id)fail('Selecione um evento realizado e vinculado ao ciclo.');
      const quando=data(evento.realizadoEm);
      if(quando<c.inicio||quando>c.fim||quando>hoje)fail('Evento fora do período de pontuação.');
      const r=c.regras.filter(x=>x.categoria===evento.categoria&&x.vigencia<=quando).sort((a,b)=>b.vigencia.localeCompare(a.vigencia))[0];
      if(!r)fail('Nenhuma regra vigente para a categoria na data deste evento.');
      const presentes=new Set(lista(evento.participantes,2000));
      let creditos=0;
      for(const p of c.participantes){
        if(!presentes.has(p.id))continue;
        const anteriores=c.lancamentos.filter(l=>l.tipo==='Presença'&&l.participanteId===p.id);
        if(anteriores.some(l=>l.eventoId===evento.id)||anteriores.filter(l=>l.categoria===r.categoria).length>=r.limite)continue;
        lancar(p.id,r.pontos,{tipo:'Presença',eventoId:evento.id,titulo:evento.titulo,categoria:r.categoria,vigencia:r.vigencia});creditos++;
      }
      if(!creditos)fail('Nenhum novo crédito elegível para este evento.',409);
      audit.eventoId=evento.id;audit.creditos=creditos;break;
    }
    case 'resgatar': {
      if(c.estado!=='Ativo'||hoje<c.inicio||hoje>c.fim)fail('Resgates exigem um ciclo ativo e dentro do período.');
      const p=participante(c,d.participanteId),b=c.brindes.find(x=>x.id===d.brindeId)||fail('Brinde não encontrado.');
      if(disponivel(c,b)<1)fail('O último item já foi reservado.',409);
      if(saldo(c,p.id)<b.custo)fail('Saldo insuficiente para o resgate.',409);
      const r={id:audit.operacaoId,brindeId:b.id,titulo:b.titulo,participanteId:p.id,custo:b.custo,estado:'Solicitado'};
      c.resgates.push(r);lancar(p.id,-r.custo,{tipo:'Resgate',resgateId:r.id,titulo:b.titulo});audit.resgateId=r.id;break;
    }
    case 'cancelar':
    case 'entregar':
    case 'aprovar': {
      const r=c.resgates.find(x=>x.id===d.resgateId)||fail('Resgate não encontrado.');
      r.estado=estadoResgate(r,op);
      if(op==='cancelar'){audit.motivo=obrig(motivo,500);lancar(r.participanteId,r.custo,{tipo:'Estorno de resgate',resgateId:r.id,titulo:r.titulo,motivo:audit.motivo});}
      audit.resgateId=r.id;break;
    }
    case 'ajustar': {
      if(c.estado!=='Ativo')fail('Ajustes exigem um ciclo ativo.');
      const p=participante(c,d.participanteId),q=inteiro(d.pontos,-100000,100000);
      if(!q||saldo(c,p.id)+q<0)fail('Ajuste inválido ou saldo insuficiente.');
      audit.motivo=obrig(motivo,500);lancar(p.id,q,{tipo:'Ajuste',motivo:audit.motivo});break;
    }
    default: fail('Operação desconhecida.');
  }
  c.revisao++;c.atualizadoEm=em;c.historico.push(audit);
  return c;
}
export async function executarExperience(body,usr,{sb,getStore,now=new Date()}) {
  const result=(status,data)=>({status,data});
  try{
    if(!usr?.usuario)fail('Acesso necessário.',403);
    const op=body.operacao,d=body.dados||{},store=getStore(ESTOQUE);
    if(op==='listar'){
      const ciclos=(await store.listJSON()).map(r=>r.valor);
      return result(200,{ok:true,ciclos});
    }
    const id=chave(d.id),opId=chave(d.operacaoId),anterior=await store.get(id,{type:'json'});
    const anteriorOp=anterior?.historico.find(h=>h.operacaoId===opId);
    if(anteriorOp){
      if(anteriorOp.operacao!==op||anteriorOp.por!==usr.usuario)fail('Operação já utilizada.',409);
      return result(200,{ok:true,ciclo:anterior,repetida:true});
    }
    if(d.revisao!==(anterior?.revisao||0))fail('O ciclo mudou. Atualize os dados e confira antes de continuar.',409);
    const evento=op==='presenca'?await getStore('comercial').get(chave(d.eventoId),{type:'json'}):null;
    const ciclo=alterar(op,d,anterior,evento,usr.usuario,now);
    const {error}=await sb.rpc('dmd_experience_confirmar',{p_id:id,p_revisao:d.revisao,p_estado:ciclo,p_evento_id:evento?.id||null,p_evento:evento});
    if(error)fail(/CONFLITO/.test(error.message||'')?'O ciclo ou evento mudou em outro aparelho. Atualize e confira novamente.':'O servidor não confirmou a operação.',/CONFLITO/.test(error.message||'')?409:503);
    return result(200,{ok:true,ciclo});
  }catch(e){return result(e.status||503,{erro:e.status?e.message:'Falha ao consultar o DOMO Experience.'});}
}
