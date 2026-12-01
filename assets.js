/* Busca os arquivos de um módulo em paralelo e só executa dependências em ordem. */
(function (root) {
  const carregados = new Set();
  const grupos = new Map();
  function baixar(src) {
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'script';
    link.href = src;
    document.head.appendChild(link);
    return link;
  }
  function executar(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.onload = () => { carregados.add(src); resolve(); };
      script.onerror = () => {
        script.remove();
        reject(new Error('Não foi possível carregar este recurso. Tente novamente.'));
      };
      script.src = src;
      document.head.appendChild(script);
    });
  }
  async function carregar(nome) {
    const template = document.getElementById('recursos-' + nome);
    if (!template) throw Error('Grupo de recursos ausente.');
    const arquivos = Array.from(template.content.querySelectorAll('script[src]'), item=>item.src)
      .filter(src=>!carregados.has(src));
    const pendentes = arquivos.slice(1).map(baixar);
    try { for (const src of arquivos) await executar(src); }
    finally { for (const link of pendentes) link.remove(); }
  }
  function grupo(nome) {
    if (!grupos.has(nome)) grupos.set(nome,carregar(nome).catch(err=>{grupos.delete(nome);throw err;}));
    return grupos.get(nome);
  }
  root.DiamondAssets = {grupo, pdf: () => grupo('pdf')};
})(window);
