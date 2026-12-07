// Para executar os testes SQL ou a prévia editável, forneça o módulo PGlite em DMD_TEST_PGLITE.
import fs from 'node:fs/promises';

export async function postgresRede(){
  const {PGlite}=await import(process.env.DMD_TEST_PGLITE || '@electric-sql/pglite');
  const db=new PGlite();
  await db.exec("create role anon; create role authenticated; create role service_role; create table public.dmd_kv(store text not null,key text not null,valor jsonb,atualizado_em timestamptz,primary key(store,key));");
  const sql=await fs.readFile(new URL('../supabase/migrations/20261207204004_cadastro_rede.sql',import.meta.url),'utf8');
  await db.exec(sql);
  const conversao=await fs.readFile(new URL('../supabase/migrations/20261207204054_perfil_corretor_individual.sql',import.meta.url),'utf8');
  const migrarPerfis=()=>db.exec(conversao);
  await db.exec(await fs.readFile(new URL('../supabase/migrations/20261207210627_dmd_transferir_carteira_individual.sql',import.meta.url),'utf8'));
  // As demais rotas do backend de teste usam os mapas de helpers.mjs. Espelhamos
  // seus dados fictícios antes da transação e devolvemos as coleções gravadas.
  async function confirmar(table,p,rpc='dmd_rede_confirmar'){
    try{return await db.transaction(async tx=>{
      await tx.exec('truncate public.dmd_kv');
      const nomes=['cfg','comercial','unidades','reservas','reservas_historico','propostas','leads','envios','experience_ciclos','rede_transferencias'];
      for(const nome of nomes)for(const [key,val] of table(nome))await tx.query('insert into public.dmd_kv(store,key,valor) values($1,$2,$3::jsonb)',[nome,key,JSON.stringify(val)]);
      const params=[p.p_antes,p.p_depois,p.p_versoes].map(v=>JSON.stringify(v));
      let consulta;
      if(rpc==='dmd_rede_prever_transferencia'){
        consulta=await tx.query('select public.dmd_rede_prever_transferencia($1) as resposta',[JSON.stringify(p.p_alvo)]);
      }else if(rpc==='dmd_rede_transferir_individual'){
        consulta=await tx.query('select public.dmd_rede_transferir_individual($1,$2,$3,$4,$5,$6,$7,$8) as resposta',
          [...params,JSON.stringify(p.p_ficha),JSON.stringify(p.p_alvo),p.p_operacao,p.p_assinatura,p.p_autor]);
      }else{
        consulta=await tx.query('select public.dmd_rede_confirmar($1,$2,$3,$4,$5,$6,$7) as resposta',
          [...params,JSON.stringify(p.p_fichas),p.p_excluir,JSON.stringify(p.p_alvo),p.p_autor]);
      }
      const {rows}=consulta;
      const data=rows[0].resposta;
      if(data.ok){
        const depois=await tx.query("select store,key,valor from public.dmd_kv where store in ('comercial','leads','propostas','envios','rede_transferencias') or (store='cfg' and key='usuarios')");
        table('comercial').clear();
        for(const r of depois.rows)table(r.store).set(r.key,r.valor);
      }
      return {data};
    });}catch(e){return {error:{message:e.message}};}
  }
  return {db,confirmar,migrarPerfis};
}
