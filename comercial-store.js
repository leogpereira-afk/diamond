// Registros comerciais são lidos do servidor sob a credencial da sessão atual.
(() => {
  const sessao = () => window.STORE.getUser();
  function podeAcessar() {
    const u = sessao();
    return !!u && !u._universal && !u.viaUniversal &&
      (u.papel === 'admin' || u.usuario === 'domo' || window.STORE.ehCoordenador());
  }
  async function solicitar(action, body) {
    if (!podeAcessar()) throw new Error('Acesso restrito à gestão comercial.');
    const antes = sessao();
    try {
      const resposta = await window.STORE.api(action, body);
      const atual = sessao();
      if (!podeAcessar() || antes.usuario !== atual.usuario || antes.senhaHash !== atual.senhaHash) throw new Error('A sessão mudou. Abra a gestão novamente.');
      return resposta;
    } catch (e) {
      if (e.status === 403) {
        try {
          const rc = await window.STORE.api('getCfg');
          if (sessao()?.usuario === antes.usuario && sessao()?.senhaHash === antes.senhaHash) window.STORE.aplicarPerfilComercial(rc);
        } catch { /* O próximo pull também revalida a conta. */ }
      }
      throw e;
    }
  }
  async function listar(opcoes = {}) {
    const filtro = typeof opcoes === 'string' ? { tipo: opcoes, semFotos: true } : { semFotos: opcoes.semFotos === true };
    const registros = [];
    let depois = '';
    do {
      const r = await solicitar('gestaoComercial', { operacao: 'listar', ...filtro, depois });
      if (!Array.isArray(r.registros) || (r.proximo != null && (typeof r.proximo !== 'string' || r.proximo === depois))) throw new Error('A consulta comercial retornou dados incompletos.');
      registros.push(...r.registros);
      depois = r.proximo;
    } while (depois);
    return registros;
  }
  async function salvar(obj) {
    const registro = { ...obj, id: obj.id || crypto.randomUUID() };
    const r = await solicitar('gestaoComercial', { operacao: 'salvar', registro });
    if (!r.registro || r.registro.id !== registro.id) throw new Error('O servidor não confirmou o registro.');
    return r.registro;
  }
  const experience = (operacao, dados = {}) => solicitar('experience', { operacao, dados });
  window.ComercialStore = { podeAcessar, listar, salvar, experience };
})();
