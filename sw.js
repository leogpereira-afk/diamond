// sw.js — service worker versionado (padrão blueprint: bump a cada deploy)
const CACHE = 'diamond-pages-v83';
const SHELL = ['assets.js?v=83','rede-domain.js?v=83','rede.js?v=83','rede.css?v=83','comercial-domain.js?v=83','comercial-marketing.js?v=83','comercial-experience.js?v=83','comercial.js?v=83','comercial-store.js?v=83','comercial.css?v=83','comercial-programas.css?v=83','caixa-pdf.js?v=83','caixa-money-domain.js?v=83','previsao-graficos-domain.js?v=83','previsao-pdf.js?v=83','caixa-dashboard-domain.js?v=83','caixa-dashboard.js?v=83','caixa-dashboard.css?v=83','caixa-domain.js?v=83','caixa.js?v=83','caixa.css?v=83','previsao-custo-schema.js?v=83','previsao-custo-domain.js?v=83','previsao-cobertura-domain.js?v=83','previsao-custo-store.js?v=83','previsao-custo.js?v=83','previsao-custo.css?v=83','corretores-domain.js?v=83','vendas-editor.js?v=83','vendas-editor.css?v=83','visual.js?v=83','visual.css?v=83','negociacoes.js?v=83','negociacoes.css?v=83','proposta-domain.js?v=83','precos.js?v=83','precos.css?v=83','clientes-editor.js?v=83','clientes-painel.js?v=83','gestao-domain.js?v=83','gestao.js?v=83','gestao-insights.js?v=83','gestao-painel.js?v=83','gestao-painel.css?v=83','gestao.css?v=83','navegacao.js?v=83','navegacao.css?v=83','vendor/jspdf.umd.min.js?v=83','envios-domain.js?v=83','envios.js?v=83','envios.css?v=83','vagas-disponiveis.js?v=83','./', 'index.html', 'styles.css?v=83', 'config.js?v=83', 'plano.js?v=83', 'disponibilidade-live.js?v=83', 'store.js?v=83', 'app.js?v=83','reservas.js?v=83','reservas.css?v=83',
  'vagas-vinculo.js?v=83','vagas-domain.js?v=83','vagas-pdf.js?v=83','vagas.js?v=83','vagas.css?v=83','logo-diamond.png','selo.png', 'wordmark.png', 'pdf-diamond.jpg', 'pdf-domo.jpg', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest'];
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
