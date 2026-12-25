import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ORIGENS_PERMITIDAS,
  CORS_ALLOW_HEADERS,
  CORS_ALLOW_METHODS,
  corsHeaders,
  respostaPreflight,
  origemPermitida,
} from '../supabase/functions/_shared/cors.mjs';

const origemOk = 'https://leogpereira-afk.github.io';
const origemBloqueada = 'https://evil.example';

function req(method, origin) {
  const headers = origin == null ? {} : { Origin: origin };
  return new Request('https://example.test/functions/v1/dmd-api', { method, headers });
}

function assertCabecalhosBase(headers) {
  assert.equal(headers['Access-Control-Allow-Headers'], CORS_ALLOW_HEADERS);
  assert.equal(headers['Access-Control-Allow-Methods'], CORS_ALLOW_METHODS);
  assert.equal(headers.Vary, 'Origin');
  assert.equal(headers['Access-Control-Allow-Headers'], 'authorization, content-type, x-token');
  assert.equal(headers['Access-Control-Allow-Methods'], 'GET, POST, OPTIONS');
}

test('allowlist contém exatamente as 7 origens oficiais', () => {
  assert.deepEqual([...ORIGENS_PERMITIDAS], [
    'https://leogpereira-afk.github.io',
    'https://www.minaslab.online',
    'https://minaslab.online',
    'https://domoconstrutora.com.br',
    'https://www.domoconstrutora.com.br',
    'https://impresilk.com.br',
    'https://www.impresilk.com.br',
  ]);
});

test('origem permitida é refletida sozinha, sem concatenar nem usar *', () => {
  for (const origem of ORIGENS_PERMITIDAS) {
    assert.equal(origemPermitida(origem), true);
    const headers = corsHeaders(req('POST', origem));
    assertCabecalhosBase(headers);
    assert.equal(headers['Access-Control-Allow-Origin'], origem);
    assert.notEqual(headers['Access-Control-Allow-Origin'], '*');
    assert.equal(headers['Access-Control-Allow-Origin'].includes(','), false);
    assert.equal(headers['Access-Control-Allow-Origin'].includes(' '), false);
  }
});

test('origem bloqueada não é refletida e mantém Vary: Origin', () => {
  const headers = corsHeaders(req('POST', origemBloqueada));
  assertCabecalhosBase(headers);
  assert.equal(headers['Access-Control-Allow-Origin'], undefined);
  assert.equal(origemPermitida(origemBloqueada), false);
});

test('requisição sem Origin continua válida e não recebe Allow-Origin curinga', () => {
  const headers = corsHeaders(req('GET'));
  assertCabecalhosBase(headers);
  assert.equal(headers['Access-Control-Allow-Origin'], undefined);
});

test('preflight OPTIONS de origem permitida responde ok com a origem refletida', async () => {
  const res = respostaPreflight(req('OPTIONS', origemOk));
  assert.equal(res.status, 200);
  assert.equal(await res.text(), 'ok');
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), origemOk);
  assert.equal(res.headers.get('Access-Control-Allow-Headers'), CORS_ALLOW_HEADERS);
  assert.equal(res.headers.get('Access-Control-Allow-Methods'), CORS_ALLOW_METHODS);
  assert.equal(res.headers.get('Vary'), 'Origin');
});

test('preflight OPTIONS de origem bloqueada é recusado sem refletir a origem', async () => {
  const res = respostaPreflight(req('OPTIONS', origemBloqueada));
  assert.equal(res.status, 403);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), null);
  assert.equal(res.headers.get('Vary'), 'Origin');
  assert.equal(res.headers.get('Access-Control-Allow-Headers'), CORS_ALLOW_HEADERS);
  assert.equal(res.headers.get('Access-Control-Allow-Methods'), CORS_ALLOW_METHODS);
});

test('preflight OPTIONS sem Origin não é bloqueado', async () => {
  const res = respostaPreflight(req('OPTIONS'));
  assert.equal(res.status, 200);
  assert.equal(await res.text(), 'ok');
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), null);
  assert.equal(res.headers.get('Vary'), 'Origin');
  assert.equal(res.headers.get('Access-Control-Allow-Headers'), CORS_ALLOW_HEADERS);
  assert.equal(res.headers.get('Access-Control-Allow-Methods'), CORS_ALLOW_METHODS);
});

test('dmd-p e dmd-api usam o helper compartilhado e não publicam Allow-Origin *', () => {
  for (const arquivo of ['supabase/functions/dmd-p/index.ts', 'supabase/functions/dmd-api/index.ts']) {
    const fonte = readFileSync(new URL('../' + arquivo, import.meta.url), 'utf8');
    assert.match(fonte, /from '\.\.\/_shared\/cors\.mjs'/);
    assert.match(fonte, /corsHeaders\(req\)/);
    assert.match(fonte, /respostaPreflight\(req\)/);
    assert.doesNotMatch(fonte, /Access-Control-Allow-Origin['"]:\s*['"]\*['"]/);
  }
});
