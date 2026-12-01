// Ensaio local com PostgreSQL embarcado. Uso: node tests/comercial-experience-sql.mjs /caminho/pglite/dist/index.js
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {PGlite}=await import(pathToFileURL(process.argv[2]).href);
const db=new PGlite();
try{
 await db.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE TABLE public.dmd_kv (store text,key text,valor jsonb,atualizado_em timestamptz,primary key(store,key));');
 await db.exec(await readFile(new URL('../supabase/migrations/20261201210000_domo_experience.sql',import.meta.url),'utf8'));
 const salvar=(rev,dados,idEvento=null,evento=null)=>db.query('SELECT public.dmd_experience_confirmar($1,$2,$3::jsonb,$4,$5::jsonb)',['teste',rev,JSON.stringify({id:'teste',revisao:rev+1,...dados}),idEvento,evento&&JSON.stringify(evento)]);
 await salvar(0,{estado:'Rascunho'});await salvar(1,{estado:'Ativo'});
 const resultados=await Promise.allSettled([salvar(2,{saldo:1}),salvar(2,{saldo:1})]);
 assert.deepEqual(resultados.map(x=>x.status).sort(),['fulfilled','rejected']);
 assert.match(resultados.find(x=>x.status==='rejected').reason.message,/CONFLITO/);
 await db.query("INSERT INTO public.dmd_kv(store,key,valor) VALUES ('comercial','cafe',$1::jsonb)",[JSON.stringify({id:'cafe',estado:'Cancelado'})]);
 await assert.rejects(salvar(3,{},'cafe',{id:'cafe',estado:'Realizado'}),/EVENTO_CONFLITO/);
 await salvar(3,{},'cafe',{id:'cafe',estado:'Cancelado'});
 for(const role of ['anon','authenticated','service_role'])assert.equal((await db.query("SELECT has_function_privilege($1,'public.dmd_experience_confirmar(text,integer,jsonb,text,jsonb)','EXECUTE') AS ok",[role])).rows[0].ok,role==='service_role');
 console.log('PASS: compare-and-swap atômico, disputa pela última reserva, conferência do evento e escopo da RPC.');
}finally{await db.close();}
