// dmd-api — adaptador Deno para o handler portado do Netlify (api-core.mjs).
// CORS pela allowlist das origens oficiais; OPTIONS responde antes do gate.
// Chamadas sem Origin (servidor-servidor / Edge-to-Edge) seguem normalmente.
import { handler } from './api-core.mjs';
import { sb } from '../_shared/blobs-shim.mjs';
import { disponibilidadeStream } from './disponibilidade-stream.mjs';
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
  if (res.statusCode === 200 && JSON.parse(event.body || '{}').action === 'disponibilidadeAoVivo') {
    return new Response(disponibilidadeStream(sb, req.signal), {headers: {...cors, 'Content-Type':'application/x-ndjson', 'Cache-Control':'no-store', 'X-Accel-Buffering':'no'}});
  }
  const headers = { 'Content-Type': 'application/json; charset=utf-8', ...(res.headers || {}), ...cors };
  if (res.isBase64Encoded) {
    const bin = Uint8Array.from(atob(res.body), (c) => c.charCodeAt(0));
    return new Response(bin, { status: res.statusCode, headers });
  }
  return new Response(res.body, { status: res.statusCode, headers });
});
