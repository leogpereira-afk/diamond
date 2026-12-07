/* A identidade comercial é independente da credencial de acesso. */
(function(root) {
  'use strict';
  const norm = v => String(v || '').trim().replace(/\s+/g,' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const chave = (login,nome) => JSON.stringify([norm(login),norm(nome)]);
  function idLegado(tipo,login,nome=''){
    let hash=14695981039346656037n;
    for(const ch of chave(login,nome)) {
      hash=BigInt.asUintN(64,(hash^BigInt(ch.codePointAt(0)))*1099511628211n);
    }
    return tipo+'-legado-'+hash.toString(16);
  }
  const porNome = (a,b) => a.nome.localeCompare(b.nome,'pt-BR');
  function instagram(valor) {
    let s = String(valor || '').trim();
    if (!s) return '';
    if (/^https?:/i.test(s)) {
      let u; try { u = new URL(s); } catch { throw Error('Confira o endereço do Instagram.'); }
      if (!['instagram.com','www.instagram.com'].includes(u.hostname)) throw Error('Use um perfil do Instagram.');
      s = u.pathname.replace(/^\/|\/$/g,'');
    }
    s = s.replace(/^@/,'');
    if (!/^[a-z0-9._]{1,30}$/i.test(s)) throw Error('Informe o @ do perfil do Instagram.');
    return s.toLowerCase();
  }
  // Reconhece as credenciais individuais criadas antes da migração do perfil.
  const ehCorretorIndividual = u => u?.tipoCadastro==='corretor' || u?.tipoCadastro==='autonomo';
  const equipes = usuarios => usuarios.filter(u => u && !['admin','cliente'].includes(u.papel) && u.usuario && !ehCorretorIndividual(u));
  function agencias(registros=[],usuarios=[]) {
    const cad = registros.filter(r => r.tipo==='imobiliaria').map(r=>{
      const conta=equipes(usuarios).find(u=>u.imobiliariaId===r.id || (u.loginsAntigos||[]).includes(r.empresaUsuario));
      if(!conta || conta.usuario===r.empresaUsuario)return r;
      return {...r,empresaUsuario:conta.usuario,vinculos:[...(r.vinculos||[]),{nome:r.nome,empresaUsuario:r.empresaUsuario}]};
    });
    const ids = new Set(cad.map(r=>r.empresaUsuario));
    return [...cad, ...equipes(usuarios).filter(u=>!ids.has(u.usuario)).map(u=>({id:u.imobiliariaId||idLegado('ag',u.usuario),tipo:'imobiliaria',nome:u.nome||u.usuario,empresaUsuario:u.usuario}))].sort(porNome);
  }
  function pessoas(registros=[],usuarios=[]) {
    const cad = registros.filter(r=>r.tipo==='corretor');
    const hist = new Set(cad.flatMap(r=>[r,...(r.vinculos||[])].map(v=>chave(v.empresaUsuario,v.nome))));
    const out = [...cad];
    for (const u of equipes(usuarios)) for (const c of u.corretores || []) {
      if (!norm(c.nome)) continue;
      const nomes = [c.nome,...Object.entries(u.corretorAliases||{}).filter(([,n])=>norm(n)===norm(c.nome)).map(([n])=>n)];
      const vinculos = [...new Set([u.usuario,...(u.loginsAntigos||[])])].flatMap(login=>nomes.map(nome=>({nome,empresaUsuario:login,empresa:u.nome})));
      if (c.id ? cad.some(r=>r.id===c.id) : vinculos.some(v=>hist.has(chave(v.empresaUsuario,v.nome)))) continue;
      out.push({id:c.id||idLegado('cor',u.usuario,c.nome),tipo:'corretor',legado:true,nome:c.nome,empresaUsuario:u.usuario,empresa:u.nome,telefone:c.telefone||'',vinculos});
    }
    for (const u of usuarios.filter(u=>ehCorretorIndividual(u) && u.usuario)) {
      const temFicha=out.some(p=>p.id===u.corretorId || (!u.corretorId && !p.empresaUsuario && p.acessoUsuario===u.usuario));
      if (!temFicha) out.push({id:u.corretorId||idLegado('cor',u.usuario),tipo:'corretor',nome:u.nome||u.usuario,telefone:u.telefone||'',empresaUsuario:'',acessoUsuario:u.usuario});
    }
    return out.sort(porNome);
  }
  function enviosConfirmados(registros=[],envios=[]) {
    const out = new Map();
    function incluir(id,quando) {
      if (!id || !Number.isFinite(Date.parse(quando))) return;
      const iso = new Date(quando).toISOString();
      if (!out.has(id) || iso<out.get(id)) out.set(id,iso);
    }
    for (const r of registros) if (r.tipo==='envio') incluir(r.propostaId,r.enviadoEm);
    for (const e of envios) incluir(e.propostaId,e.firstView);
    return out;
  }
  function ranking({pessoas:lista=[],propostas=[],unidades=[],registros=[],envios=[],inicio='',fim='',ordem='propostas'}={}) {
    const confirmados=enviosConfirmados(registros,envios), porId=new Map(), porLogin=new Map(), porEmpresa=new Map();
    const linhas=lista.map(pessoa=>({pessoa,propostas:[],registradas:[],vendas:[]}));
    function indexar(map,key,row) { if (!map.has(key)) map.set(key,new Set()); map.get(key).add(row); }
    for (const row of linhas) {
      const p=row.pessoa; porId.set(p.id,row);
      for (const v of [p,...(p.vinculos||[])]) {
        if (v.empresaUsuario) indexar(porLogin,chave(v.empresaUsuario,v.nome),row);
        if (v.acessoUsuario) indexar(porLogin,chave(v.acessoUsuario,v.nome),row);
        if (v.empresa) indexar(porEmpresa,chave(v.empresa,v.nome),row);
      }
    }
    function resolver(id,nome,login,empresa) {
      if (id) return porId.get(id);
      const candidatos=login ? porLogin.get(chave(login,nome)) : porEmpresa.get(chave(empresa,nome));
      return candidatos?.size===1 ? [...candidatos][0] : null;
    }
    const noPeriodo = data => {
      if (!inicio && !fim) return true;
      if (!Number.isFinite(Date.parse(data))) return false;
      const d=new Date(data);
      const dia=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
      return (!inicio||dia>=inicio)&&(!fim||dia<=fim);
    };
    let semAtribuicao=0;
    const vistos=new Set();
    for (const p of propostas) {
      const data=confirmados.get(p.id);
      if (!p.id || vistos.has(p.id)) continue;
      vistos.add(p.id);
      const row=resolver(p.corretorId,p.corretor,p.corretorUsuario,p.corretorEmpresa);
      if(row && noPeriodo(p.criadoEm))row.registradas.push({id:p.id,unidade:p.unidade,data:p.criadoEm});
      if (!data || !noPeriodo(data)) continue;
      if (row) row.propostas.push({id:p.id,unidade:p.unidade,data}); else semAtribuicao++;
    }
    for (const u of unidades) {
      if (u.status!=='Vendido' || !noPeriodo(u.vendidoEm)) continue;
      const row=resolver(u.vendedorId,u.vendedorNome,u.vendedorUsuario,u.vendedorEmpresa);
      if (row) row.vendas.push({id:u.id,unidade:u.unidade,data:u.vendidoEm||''}); else semAtribuicao++;
    }
    const secundaria=ordem==='vendas'?'propostas':'vendas';
    linhas.sort((a,b)=>b[ordem].length-a[ordem].length||b[secundaria].length-a[secundaria].length||porNome(a.pessoa,b.pessoa));
    return {linhas,semAtribuicao};
  }
  root.DiamondRedeDomain={ehCorretorIndividual,instagram,agencias,pessoas,enviosConfirmados,ranking,chave};
})(typeof window!=='undefined'?window:globalThis);
