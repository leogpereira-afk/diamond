// CORS dinâmico das Edge Functions dmd-p e dmd-api.
// Reflete só a origem da requisição quando ela está na allowlist; nunca usa '*' nem concatena origens.

export const ORIGENS_PERMITIDAS = Object.freeze([
  'https://leogpereira-afk.github.io',
  'https://www.minaslab.online',
  'https://minaslab.online',
  'https://domoconstrutora.com.br',
  'https://www.domoconstrutora.com.br',
  'https://impresilk.com.br',
  'https://www.impresilk.com.br',
]);

const ALLOWLIST = new Set(ORIGENS_PERMITIDAS);

export const CORS_ALLOW_HEADERS = 'authorization, content-type, x-token';
export const CORS_ALLOW_METHODS = 'GET, POST, OPTIONS';

export function origemDaRequisicao(req) {
  const origin = req?.headers?.get?.('Origin');
  return origin ? String(origin) : '';
}

export function origemPermitida(origin) {
  return ALLOWLIST.has(origin);
}

export function corsHeaders(req) {
  const headers = {
    'Access-Control-Allow-Headers': CORS_ALLOW_HEADERS,
    'Access-Control-Allow-Methods': CORS_ALLOW_METHODS,
    Vary: 'Origin',
  };
  const origin = origemDaRequisicao(req);
  if (origin && origemPermitida(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

export function respostaPreflight(req) {
  const origin = origemDaRequisicao(req);
  const headers = corsHeaders(req);
  if (origin && !origemPermitida(origin)) {
    return new Response(null, { status: 403, headers });
  }
  return new Response('ok', { headers });
}
