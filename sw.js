// sw.js — service worker versionado (padrão blueprint: bump a cada deploy)
const CACHE = 'diamond-pages-v85';
const SHELL = ['assets.js?v=85','rede-domain.js?v=85','rede.js?v=85','rede.css?v=85','comercial-domain.js?v=85','comercial-marketing.js?v=85','comercial-experience.js?v=85','comercial.js?v=85','comercial-store.js?v=85','comercial.css?v=85','comercial-programas.css?v=85','caixa-pdf.js?v=85','caixa-money-domain.js?v=85','previsao-graficos-domain.js?v=85','previsao-pdf.js?v=85','caixa-dashboard-domain.js?v=85','caixa-dashboard.js?v=85','caixa-dashboard.css?v=85','caixa-domain.js?v=85','caixa.js?v=85','caixa.css?v=85','previsao-custo-schema.js?v=85','previsao-custo-domain.js?v=85','previsao-cobertura-domain.js?v=85','previsao-custo-store.js?v=85','previsao-custo.js?v=85','previsao-custo.css?v=85','corretores-domain.js?v=85','vendas-editor.js?v=85','vendas-editor.css?v=85','visual.js?v=85','visual.css?v=85','negociacoes.js?v=85','negociacoes.css?v=85','proposta-domain.js?v=85','precos.js?v=85','precos.css?v=85','clientes-editor.js?v=85','clientes-painel.js?v=85','gestao-domain.js?v=85','gestao.js?v=85','gestao-insights.js?v=85','gestao-painel.js?v=85','gestao-painel.css?v=85','gestao.css?v=85','navegacao.js?v=85','navegacao.css?v=85','vendor/jspdf.umd.min.js?v=85','envios-domain.js?v=85','envios.js?v=85','envios.css?v=85','vagas-disponiveis.js?v=85','./', 'index.html', 'styles.css?v=85', 'config.js?v=85', 'plano.js?v=85', 'disponibilidade-live.js?v=85', 'store.js?v=85', 'app.js?v=85','reservas.js?v=85','reservas.css?v=85',
  'vagas-vinculo.js?v=85','vagas-domain.js?v=85','vagas-pdf.js?v=85','vagas.js?v=85','vagas.css?v=85','logo-diamond.png','selo.png', 'wordmark.png', 'pdf-diamond.jpg', 'pdf-domo.jpg', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest'];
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
