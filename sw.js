// sw.js — service worker versionado (padrão blueprint: bump a cada deploy)
const CACHE = 'diamond-pages-v84';
const SHELL = ['assets.js?v=84','rede-domain.js?v=84','rede.js?v=84','rede.css?v=84','comercial-domain.js?v=84','comercial-marketing.js?v=84','comercial-experience.js?v=84','comercial.js?v=84','comercial-store.js?v=84','comercial.css?v=84','comercial-programas.css?v=84','caixa-pdf.js?v=84','caixa-money-domain.js?v=84','previsao-graficos-domain.js?v=84','previsao-pdf.js?v=84','caixa-dashboard-domain.js?v=84','caixa-dashboard.js?v=84','caixa-dashboard.css?v=84','caixa-domain.js?v=84','caixa.js?v=84','caixa.css?v=84','previsao-custo-schema.js?v=84','previsao-custo-domain.js?v=84','previsao-cobertura-domain.js?v=84','previsao-custo-store.js?v=84','previsao-custo.js?v=84','previsao-custo.css?v=84','corretores-domain.js?v=84','vendas-editor.js?v=84','vendas-editor.css?v=84','visual.js?v=84','visual.css?v=84','negociacoes.js?v=84','negociacoes.css?v=84','proposta-domain.js?v=84','precos.js?v=84','precos.css?v=84','clientes-editor.js?v=84','clientes-painel.js?v=84','gestao-domain.js?v=84','gestao.js?v=84','gestao-insights.js?v=84','gestao-painel.js?v=84','gestao-painel.css?v=84','gestao.css?v=84','navegacao.js?v=84','navegacao.css?v=84','vendor/jspdf.umd.min.js?v=84','envios-domain.js?v=84','envios.js?v=84','envios.css?v=84','vagas-disponiveis.js?v=84','./', 'index.html', 'styles.css?v=84', 'config.js?v=84', 'plano.js?v=84', 'disponibilidade-live.js?v=84', 'store.js?v=84', 'app.js?v=84','reservas.js?v=84','reservas.css?v=84',
  'vagas-vinculo.js?v=84','vagas-domain.js?v=84','vagas-pdf.js?v=84','vagas.js?v=84','vagas.css?v=84','logo-diamond.png','selo.png', 'wordmark.png', 'pdf-diamond.jpg', 'pdf-domo.jpg', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest'];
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
