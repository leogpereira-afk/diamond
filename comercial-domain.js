(function (root) {
  'use strict';
  const formato = new Intl.DateTimeFormat('sv-SE', {timeZone:'America/Sao_Paulo', year:'numeric', month:'2-digit', day:'2-digit'});
  function dia(valor) {
    if (!valor) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) return valor;
    const data = new Date(valor);
    return Number.isNaN(data.getTime()) ? '' : formato.format(data);
  }
  function andar(data, dias) {
    const d = new Date(data + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + dias);
    return d.toISOString().slice(0,10);
  }
  function periodo(base, modo) {
    if (modo === 'dia') return [base, base];
    const d = new Date(base + 'T12:00:00Z');
    if (modo === 'mes') {
      d.setUTCMonth(d.getUTCMonth()+1,0);
      return [base.slice(0,8)+'01', d.toISOString().slice(0,10)];
    }
    const inicio = andar(base, -((d.getUTCDay()+6)%7));
    return [inicio, andar(inicio,6)];
  }
  const entre = (d,a,b) => !!d && d>=a && d<=b;
  function indicadores(registros,inicio,fim,hoje,corretores) {
    const dentro = r => entre(r.data,inicio,fim);
    const contatos = registros.filter(r=>r.tipo==='contato' && r.estado==='Contatado' && dentro(r));
    const rede = new Map(corretores.map(p=>[p.id,p]));
    const contatados = new Map();
    for(const r of contatos) if(r.corretorId)contatados.set(r.corretorId,rede.get(r.corretorId)||{id:r.corretorId,nome:r.corretorNome||'Corretor de cadastro anterior'});
    const eventos = registros.filter(r=>r.tipo==='evento');
    return {
      contatados: [...contatados.values()],
      aContatar: registros.filter(r=>r.tipo==='contato' && r.estado==='A contatar' && dentro(r)),
      agendadas: eventos.filter(r=>r.estado==='Agendado' && dentro(r)),
      realizadas: eventos.filter(r=>r.estado==='Realizado' && entre(r.realizadoEm||r.data,inicio,fim)),
      parceiros: registros.filter(r=>r.tipo==='parceiro' && dentro(r)),
      atrasadas: registros.filter(r=>r.tipo==='demanda' && !['Concluída','Cancelada'].includes(r.estado) && r.data<hoje)
    };
  }
  function retornos(registros, leads, envios) {
    const fila=[];
    for(const r of registros) {
      if(r.tipo!=='contato' || r.estado==='Cancelado') continue;
      if(r.estado==='A contatar' || (r.proximo && !r.retornoFeito))
        fila.push({id:r.id,titulo:r.titulo,data:r.estado==='A contatar'?r.data:r.proximo,responsavel:r.responsavel,tipo:'Relacionamento'});
    }
    for (const l of leads) if (!['fechado','ganho','perdido'].includes(l.estagio) && l.proximoContato)
      fila.push({id:l.id,titulo:l.cliente,data:l.proximoContato,responsavel:l.corretorNome,tipo:'Cliente',url:'#/cliente/'+encodeURIComponent(l.id)});
    for (const e of envios) if (['pendente','contato'].includes(e.acompanhamento?.etapa))
      fila.push({id:e.id,titulo:e.cliente,data:e.acompanhamento.data||'',responsavel:e.corretor,tipo:'Proposta',url:'#/admin/envios?envio='+encodeURIComponent(e.id)});
    return fila.sort((a,b)=>(a.data||'9999').localeCompare(b.data||'9999'));
  }
  function origens(leads,propostas,unidades,registros,confirmados) {
    const porLead = new Map(registros.filter(r=>r.tipo==='origem').map(r=>[r.leadId,r]));
    const canais=new Map(), origem=new Map();
    function linha(k) {
      if (!canais.has(k)) canais.set(k,{canal:k,leads:0,propostas:0,vendas:0});
      return canais.get(k);
    }
    for (const l of leads) {
      const k=porLead.get(l.id)?.canal||l.origemComercial||'Não informada';
      origem.set(l.id,k); linha(k).leads++;
    }
    for(const p of propostas) if(confirmados.has(p.id)) linha(origem.get(p.leadId)||'Não informada').propostas++;
    for(const u of unidades) if(u.status==='Vendido') linha(origem.get(u.clienteId)||'Não informada').vendas++;
    return [...canais.values()].sort((a,b)=>b.leads-a.leads || a.canal.localeCompare(b.canal));
  }
  function conflito(registros,novo) {
    if(novo.tipo!=='evento'||novo.estado!=='Agendado'||!novo.hora)return false;
    return registros.some(r=>r.tipo==='evento' && r.estado==='Agendado' && r.id!==novo.id && r.data===novo.data &&
      String(r.responsavel||'').trim().toLocaleLowerCase()===String(novo.responsavel||'').trim().toLocaleLowerCase() && r.hora &&
      r.hora <= (novo.fimHora || novo.hora) && novo.hora <= (r.fimHora || r.hora) &&
      (r.hora===novo.hora || (r.hora!==novo.fimHora && novo.hora!==r.fimHora)));
  }
  root.DiamondComercialDomain={dia,andar,periodo,entre,indicadores,retornos,origens,conflito};
})(typeof window==='undefined'?globalThis:window);
