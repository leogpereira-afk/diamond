import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
const {PGlite}=await import(pathToFileURL(process.argv[2]).href);
const db=new PGlite();
try {
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
    create table public.dmd_kv(store text,key text,valor jsonb,atualizado_em timestamptz default now(),primary key(store,key));
    grant all on public.dmd_kv to service_role,anon,authenticated;
    create policy permissiva_teste on public.dmd_kv for all to public using(true) with check(true);`);
  await db.exec(fs.readFileSync(new URL('../supabase/migrations/20261201130000_gestao_comercial.sql',import.meta.url),'utf8'));
  const persistir=async (v,d,autor='a')=>(await db.query('select public.dmd_comercial_salvar($1,$2,$3,$4) as registro',[d.id,v,JSON.stringify(d),autor])).rows[0].registro;
  const acessos=(a,b)=>db.query('select public.dmd_usuarios_salvar($1,$2)',[a&&JSON.stringify(a),JSON.stringify(b)]);
  const base={id:'atividade-1',tipo:'evento',titulo:'Evento sintético',criadoPor:'indicado pelo formulário'};
  await db.exec('set role service_role;');
  const primeira=await persistir(0,base);
  assert.equal(primeira._versao,1);assert.equal(primeira.criadoPor,'a');
  assert.deepEqual(await persistir(0,base),primeira);
  const segunda=await persistir(1,{...base,titulo:'Revisado'},'b');
  assert.equal(segunda.criadoPor,'a');assert.equal(segunda.atualizadoPor,'b');assert.equal(segunda._versao,2);
  await assert.rejects(persistir(1,{...base,titulo:'Desatualizado'}),/CONFLITO/);
  await assert.rejects(persistir(2,{...base,tipo:'contato'}),/CONFLITO/);
  const inicial=[{usuario:'qa',coordenadorComercial:true}],revogada=[{usuario:'qa',coordenadorComercial:false}];
  await acessos(null,inicial);await acessos(inicial,revogada);await assert.rejects(acessos(inicial,inicial),/USUARIOS_CONFLITO/);
  const corretor={id:'corretor-1',tipo:'corretor',foto:'conteudo sintetico'};
  await persistir(0,corretor);
  const pagina=async(tipo,semFotos)=>(await db.query('select registro from public.dmd_comercial_pagina($1,$2,$3)',['',tipo,semFotos])).rows;
  assert.equal((await pagina('corretor',true))[0].registro.foto,undefined);
  assert.equal((await pagina('corretor',false))[0].registro.foto,corretor.foto);
  assert.equal((await pagina(null,true)).length,2);
  for(const role of ['anon','authenticated']){
    await db.exec('reset role;set role '+role);
    const rows=await db.query('select valor from public.dmd_kv');
    assert.equal(rows.rows.length,0);
    await assert.rejects(persistir(2,base),/permission denied/);
    await assert.rejects(acessos(revogada,inicial),/permission denied/);
    await assert.rejects(pagina('corretor',false),/permission denied/);
  }
  console.log('PASS SQL: leitura e escrita protegidas, revisão, repetição idempotente e revogação preservada em conflito.');
} finally { await db.close(); }
