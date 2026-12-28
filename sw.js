// sw.js — service worker versionado (padrão blueprint: bump a cada deploy)
const CACHE = 'diamond-pages-v101';
const SHELL = ['assets.js?v=101','rede-domain.js?v=101','rede.js?v=101','cadastro-rede.js?v=101','cadastro-rede.css?v=101','rede.css?v=101','comercial-domain.js?v=101','comercial-marketing.js?v=101','comercial-experience.js?v=101','comercial.js?v=101','comercial-store.js?v=101','comercial.css?v=101','comercial-programas.css?v=101','caixa-pdf.js?v=101','caixa-money-domain.js?v=101','previsao-graficos-domain.js?v=101','previsao-pdf.js?v=101','caixa-dashboard-domain.js?v=101','caixa-dashboard.js?v=101','caixa-dashboard.css?v=101','caixa-domain.js?v=101','caixa.js?v=101','caixa.css?v=101','previsao-custo-schema.js?v=101','previsao-custo-domain.js?v=101','previsao-cobertura-domain.js?v=101','previsao-custo-store.js?v=101','previsao-custo.js?v=101','previsao-custo.css?v=101','corretores-domain.js?v=101','vendas-editor.js?v=101','vendas-editor.css?v=101','visual.js?v=101','visual.css?v=101','negociacoes.js?v=101','negociacoes.css?v=101','proposta-domain.js?v=101','precos.js?v=101','precos.css?v=101','clientes-editor.js?v=101','clientes-painel.js?v=101','gestao-domain.js?v=101','gestao.js?v=101','gestao-insights.js?v=101','gestao-painel.js?v=101','gestao-painel.css?v=101','gestao.css?v=101','navegacao.js?v=101','navegacao.css?v=101','vendor/jspdf.umd.min.js?v=101','envios-domain.js?v=101','envios.js?v=101','envios.css?v=101','vagas-disponiveis.js?v=101','./', 'index.html', 'styles.css?v=101', 'config.js?v=101', 'plano.js?v=101', 'disponibilidade-live.js?v=101', 'store.js?v=101', 'app.js?v=101','reservas.js?v=101','reservas.css?v=101',
  'vagas-vinculo.js?v=101','vagas-domain.js?v=101','vagas-pdf.js?v=101','vagas.js?v=101','vagas.css?v=101','logo-diamond.png','selo.png', 'wordmark.png', 'pdf-diamond.jpg', 'pdf-domo.jpg', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest'];
const CDN = [];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // `cache: 'reload'` também AQUI: sem isto, addAll aceitava o arquivo velho que o
    // cache HTTP do navegador ainda guardava para a MESMA URL e o assava dentro do
    // cache novo — foi assim que a tela nova rodou com as regras antigas (21/09).
    await c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))); // falha ⇒ aborta ⇒ cache antigo íntegro permanece
    await Promise.allSettled(CDN.map((u) => c.add(u))); // CDN não bloqueia
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('diamond-pages-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.hostname.endsWith('supabase.co')) return; // NUNCA cachear API/Supabase
  if (e.request.method !== 'GET') return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    // O shell foi instalado por inteiro com esta versão. Arquivos da versão
    // atual não precisam atravessar a rede em toda abertura do sistema.
    const instalado = url.origin === self.location.origin && SHELL.some(u => u !== './' && u !== 'index.html' && new URL(u, self.location.href).href === url.href);
    if (instalado) { const hit = await c.match(e.request); if (hit) return hit; }
    try {
      // HTML e URLs de outras versões consultam a rede para receber publicações.
      const net = await fetch(e.request, { cache: 'reload' });
      if (net.ok) await c.put(e.request, net.clone()).catch(() => {});
      return net;
    } catch (err) {
      const hit = await c.match(e.request);
      return hit || Response.error();
    }
  })());
});
