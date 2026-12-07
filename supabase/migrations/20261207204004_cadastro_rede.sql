-- Uma alteração de cadastro engloba a ficha comercial e a credencial correspondente.
create or replace function public.dmd_rede_nome(s text) returns text
language sql immutable parallel safe set search_path = '' as $$
 select regexp_replace(translate(lower(btrim(coalesce(s,''))), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'), '[[:space:]]+', ' ', 'g')
$$;

create or replace function public.dmd_rede_vinculado(alvo jsonb, r jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
 id text := alvo->>'id';
 pessoa text := coalesce(nullif(r->>'corretor',''),nullif(r->>'vendedorNome',''),r->>'corretorNome');
 login text := coalesce(nullif(r->>'corretorUsuario',''),nullif(r->>'vendedorUsuario',''),nullif(r->>'empresaUsuario',''),nullif(r->>'usuario',''),r->>'por');
 empresa text := coalesce(nullif(r->>'corretorEmpresa',''),nullif(r->>'vendedorEmpresa',''),nullif(r->>'empresaNome',''),r->>'empresa');
 pessoa_id text := coalesce(nullif(r->>'corretorId',''),nullif(r->>'vendedorId',''),r->>'participanteId');
begin
 if r is null or jsonb_typeof(r)<>'object' then return false; end if;
 if alvo->>'tipo'='imobiliaria' then
   return coalesce(r->>'imobiliariaId'=id,false) or coalesce((alvo->'logins') ? login,false)
     or exists(select 1 from jsonb_array_elements_text(alvo->'nomes') n where public.dmd_rede_nome(n)=public.dmd_rede_nome(empresa));
 end if;
 if pessoa_id is not null then return pessoa_id=id; end if;
 if (r->'participantes') ? id or (r->'participantes') @> jsonb_build_array(jsonb_build_object('id',id)) then return true; end if;
 if nullif(pessoa,'') is null then return false; end if;
 return exists(select 1 from jsonb_array_elements(alvo->'vinculos') v
   where public.dmd_rede_nome(v->>'nome')=public.dmd_rede_nome(pessoa)
   and (case when nullif(login,'') is not null then v->>'empresaUsuario'=login
             when nullif(empresa,'') is not null then public.dmd_rede_nome(v->>'empresa')=public.dmd_rede_nome(empresa)
             else true end));
end $$;

create or replace function public.dmd_rede_confirmar(p_antes jsonb,p_depois jsonb,p_versoes jsonb,
 p_fichas jsonb,p_excluir text,p_alvo jsonb,p_autor text) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
 atual jsonb; versoes jsonb; ficha jsonb; anterior jsonb; novo jsonb; fonte text; atualizado timestamptz:=clock_timestamp();
begin
 if jsonb_typeof(p_depois) is distinct from 'array' or jsonb_typeof(p_fichas) is distinct from 'array'
    or nullif(p_autor,'') is null then raise exception 'REDE_INVALIDA'; end if;
 -- Serializa somente o trecho de confirmação. Inclui inscrições legadas e histórico
 -- de reservas que podem surgir entre a abertura do diálogo e o clique em Excluir.
 lock table public.dmd_kv in share row exclusive mode;
 select valor into atual from public.dmd_kv where store='cfg' and key='usuarios';
 select coalesce(jsonb_object_agg(key,coalesce(valor->'_versao','0'::jsonb)),'{}'::jsonb) into versoes
 from public.dmd_kv where store='comercial' and valor->>'tipo' in ('imobiliaria','corretor');
 if atual is distinct from p_antes or versoes is distinct from p_versoes then raise exception 'REDE_CONFLITO'; end if;
 if p_excluir is not null then
   if p_alvo->>'id' is distinct from p_excluir then raise exception 'REDE_INVALIDA'; end if;
   select k.store into fonte from public.dmd_kv k
     cross join lateral (values(k.valor),(k.valor->'reserva'),(k.valor->'antes'),(k.valor->'depois'),
       (k.valor#>'{antes,reserva}'),(k.valor#>'{antes,pedido}'),(k.valor#>'{depois,reserva}'),(k.valor#>'{depois,pedido}')) as t(obj)
     where (k.store in ('propostas','reservas','reservas_historico','unidades','leads','envios','experience_ciclos')
       or (k.store='comercial' and k.valor->>'tipo' not in ('imobiliaria','corretor')))
       and public.dmd_rede_vinculado(p_alvo,t.obj) limit 1;
   if found then return jsonb_build_object('ok',false,'motivo','historico','fonte',fonte,
     'mensagem','Este cadastro possui histórico comercial. Você pode inativá-lo para preservar os registros.'); end if;
   delete from public.dmd_kv where store='comercial' and key=p_excluir and valor->>'tipo' in ('imobiliaria','corretor');
 end if;
 for ficha in select value from jsonb_array_elements(p_fichas) loop
   select valor into anterior from public.dmd_kv where store='comercial' and key=ficha->>'id';
   if anterior is not null and anterior->>'tipo' is distinct from ficha->>'tipo' then raise exception 'REDE_CONFLITO'; end if;
   novo:= coalesce(anterior,'{}'::jsonb) || ficha || jsonb_build_object('cadastroGerenciado',true,'_versao',coalesce((anterior->>'_versao')::integer,0)+1,
     'criadoEm',coalesce(anterior->>'criadoEm',atualizado::text),'criadoPor',coalesce(anterior->>'criadoPor',p_autor),
     'atualizadoEm',atualizado,'atualizadoPor',p_autor);
   insert into public.dmd_kv(store,key,valor,atualizado_em) values('comercial',ficha->>'id',novo,atualizado)
     on conflict(store,key) do update set valor=excluded.valor,atualizado_em=excluded.atualizado_em;
 end loop;
 if p_antes is distinct from p_depois then
   update public.dmd_kv set valor=p_depois,atualizado_em=atualizado where store='cfg' and key='usuarios';
 end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.dmd_rede_confirmar(jsonb,jsonb,jsonb,jsonb,text,jsonb,text), public.dmd_rede_vinculado(jsonb,jsonb), public.dmd_rede_nome(text) from public,anon,authenticated;
grant execute on function public.dmd_rede_confirmar(jsonb,jsonb,jsonb,jsonb,text,jsonb,text), public.dmd_rede_vinculado(jsonb,jsonb), public.dmd_rede_nome(text) to service_role;
