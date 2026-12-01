// blobs-shim.mjs — implementa a interface do Netlify Blobs (get/setJSON/delete/list) em cima do Supabase.
// Stores de REGISTROS → tabela dmd_kv (Postgres, consistência FORTE — some o lag eventual do Blobs).
// Stores de BINÁRIOS (fotos, propostasPdf) → bucket dmd-arquivos (não incha o banco).
import { createClient } from 'npm:@supabase/supabase-js@2';

export const sb = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'));
const BINARIOS = new Set(['fotos', 'propostasPdf']);
const BUCKET = 'dmd-arquivos';

export function connectLambda() { /* no-op — só existia no runtime do Netlify */ }

export function getStore(store) {
  return BINARIOS.has(store) ? storeBucket(store) : storeKv(store);
}

function storeKv(store) {
  let usuariosLidos;
  return {
    async get(key, opts) {
      const { data, error } = await sb.from('dmd_kv').select('valor').eq('store', store).eq('key', key).maybeSingle();
      if (error) throw new Error('kv get ' + store + '/' + key + ': ' + error.message);
      if (store === 'cfg' && key === 'usuarios') usuariosLidos = structuredClone(data?.valor ?? null);
      if (!data) return null;
      return (opts && opts.type === 'json') ? data.valor : JSON.stringify(data.valor);
    },
    async temRegistros() {
      const { data,error } = await sb.from('dmd_kv').select('key').eq('store',store).limit(1);
      if (error) throw new Error('Falha ao conferir os registros iniciais.');
      return !!data?.length;
    },
    async inserirIniciais(registros) {
      const linhas = registros.map(valor => ({store,key:valor.id,valor,atualizado_em:new Date().toISOString()}));
      const {error} = await sb.from('dmd_kv').upsert(linhas,{onConflict:'store,key',ignoreDuplicates:true});
      if (error) throw new Error('Falha ao criar os registros iniciais.');
    },
    async getMany(keys) {
      if (!keys.length) return [];
      const rows = [];
      for (let i = 0; i < keys.length; i += 100) {
        const { data, error } = await sb.from('dmd_kv').select('key,valor').eq('store', store).in('key', keys.slice(i, i + 100));
        if (error) throw new Error('kv getMany ' + store + ': ' + error.message);
        rows.push(...(data || []));
      }
      const byKey = new Map(rows.map(r => [r.key, r.valor]));
      return keys.map(k => byKey.get(k)).filter(v => v != null);
    },
    // Read whole records per page instead of one database request per key.
    async listJSON() {
      const rows = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await sb.from('dmd_kv').select('key,valor').eq('store', store).order('key').range(from, from + 999);
        if (error) throw new Error('kv listJSON ' + store + ': ' + error.message);
        rows.push(...(data || []));
        if (!data || data.length < 1000) break;
      }
      return rows;
    },
    async setJSON(key, val) {
      if (store === 'cfg' && key === 'usuarios') {
        if (usuariosLidos === undefined) throw new Error('USUARIOS_CONFLITO');
        const { error } = await sb.rpc('dmd_usuarios_salvar', { p_antes: usuariosLidos, p_depois: val });
        if (error) throw new Error(error.message.includes('USUARIOS_CONFLITO') ? 'USUARIOS_CONFLITO' : 'Falha ao gravar os acessos.');
        usuariosLidos = structuredClone(val);
        return;
      }
      const { error } = await sb.from('dmd_kv').upsert({ store, key, valor: val, atualizado_em: new Date().toISOString() });
      if (error) throw new Error('kv set ' + store + '/' + key + ': ' + error.message);
    },
    async followupEnvio(id,dados) {
      const {data,error}=await sb.rpc('dmd_envio_acompanhar',{p_id:id,p_dados:dados});
      if(error||!data)throw Error('Não foi possível salvar o acompanhamento.');
      return data;
    },
    async nextEnvioNumber() {
      const {data,error}=await sb.rpc('dmd_envio_numero');
      if(error)throw new Error('Não foi possível numerar o envio. Tente novamente.');
      return data;
    },
    async recordEnvioEvent(id,tipo) {
      const {data,error}=await sb.rpc('dmd_envio_evento',{p_id:id,p_tipo:tipo,p_chave:id+'-'+crypto.randomUUID()});
      if(error)throw new Error('Não foi possível registrar a interação.');
      return data;
    },
    async insertReserva(key,val) {
      const {data,error}=await sb.rpc('dmd_reserva_pedir',{p_id:key,p_valor:val});
      if(error)throw new Error('A unidade mudou. Atualize o espelho antes de pedir a reserva.');
      return data;
    },
    async insertJSON(key, val) {
      const { error } = await sb.from('dmd_kv').insert({ store, key, valor: val, atualizado_em: new Date().toISOString() });
      if (error && error.code === '23505') return false;
      if (error) throw new Error('kv insert ' + store + '/' + key + ': ' + error.message);
      return true;
    },
    async delete(key) {
      const { error } = await sb.from('dmd_kv').delete().eq('store', store).eq('key', key);
      if (error) throw new Error('kv del ' + store + '/' + key + ': ' + error.message);
    },
    async list({ prefix = '' } = {}) {
      const keys = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await sb.from('dmd_kv').select('key').eq('store', store).order('key').range(from, from + 999);
        if (error) throw new Error('kv list ' + store + ': ' + error.message);
        (data || []).forEach((r) => { if (r.key.startsWith(prefix)) keys.push(r.key); });
        if (!data || data.length < 1000) break;
      }
      return { blobs: keys.map((key) => ({ key })) };
    },
  };
}

function storeBucket(store) {
  const path = (key) => store + '/' + key + '.json';
  return {
    async get(key, opts) {
      const { data, error } = await sb.storage.from(BUCKET).download(path(key));
      if (error) {
        const status = Number(error.statusCode || error.status);
        if(status === 404 || error.code === 'NoSuchKey') return null;
        throw new Error('Não foi possível ler o arquivo no armazenamento. Tente novamente.');
      }
      if (!data) throw new Error('O armazenamento retornou uma resposta vazia.');
      const txt = await data.text();
      return (opts && opts.type === 'json') ? JSON.parse(txt) : txt;
    },
    async setJSON(key, val) {
      const body = new Blob([JSON.stringify(val)], { type: 'application/json' });
      const { error } = await sb.storage.from(BUCKET).upload(path(key), body, { upsert: true, contentType: 'application/json' });
      if (error) throw new Error('bucket set ' + path(key) + ': ' + error.message);
    },
    async delete(key) {
      await sb.storage.from(BUCKET).remove([path(key)]); // best-effort, igual ao delFoto
    },
    async list({ prefix = '' } = {}) {
      const keys = [];
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await sb.storage.from(BUCKET).list(store, { limit: 1000, offset });
        if (error) throw new Error('bucket list ' + store + ': ' + error.message);
        (data || []).forEach((f) => { if (f.name.endsWith('.json') && f.name.slice(0, -5).startsWith(prefix)) keys.push(f.name.slice(0, -5)); });
        if (!data || data.length < 1000) break;
      }
      return { blobs: keys.map((key) => ({ key })) };
    },
  };
}
