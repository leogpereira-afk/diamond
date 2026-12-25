// dmd-p — adaptador Deno da landing pública da proposta (p-core.mjs).
// CORS pela allowlist das origens oficiais; OPTIONS responde antes do handler.
// GET direto no link público segue sem Origin (navegação) e não é bloqueado.
import { handler } from './p-core.mjs';
import { corsHeaders, respostaPreflight } from '../_shared/cors.mjs';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return respostaPreflight(req);
  const cors = corsHeaders(req);
  const url = new URL(req.url);
  const event = {
    httpMethod: req.method,
    headers: Object.fromEntries(req.headers),
    body: await req.text(),
    path: url.pathname,
    rawUrl: req.url,
    queryStringParameters: Object.fromEntries(url.searchParams),
  };
  let res: { statusCode: number; headers?: Record<string, string>; body: string; isBase64Encoded?: boolean };
  try {
    res = await handler(event);
  } catch (e) {
    res = { statusCode: 500, body: JSON.stringify({ erro: 'erro interno: ' + ((e as Error)?.message || e) }) };
  }
  const headers = { 'Content-Type': 'application/json; charset=utf-8', ...(res.headers || {}), ...cors };
  if (res.isBase64Encoded) {
    const bin = Uint8Array.from(atob(res.body), (c) => c.charCodeAt(0));
    return new Response(bin, { status: res.statusCode, headers });
  }
  return new Response(res.body, { status: res.statusCode, headers });
});
