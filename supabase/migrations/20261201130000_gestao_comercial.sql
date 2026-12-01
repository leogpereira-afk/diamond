-- Os clientes acessam os registros pela Edge Function após autenticação Diamond.
alter table public.dmd_kv enable row level security;
drop policy if exists dmd_comercial_privado on public.dmd_kv;
create policy dmd_comercial_privado on public.dmd_kv as restrictive to anon, authenticated
using (store not in ('comercial','experience_ciclos') and (store,key) <> ('cfg','usuarios'))
with check (store not in ('comercial','experience_ciclos') and (store,key) <> ('cfg','usuarios'));

create or replace function public.dmd_usuarios_salvar(p_antes jsonb, p_depois jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare atual jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('diamond:cfg:usuarios',0));
  select valor into atual from public.dmd_kv where store='cfg' and key='usuarios' for update;
  if atual is distinct from p_antes then raise exception 'USUARIOS_CONFLITO'; end if;
  if jsonb_typeof(p_depois) is distinct from 'array' then raise exception 'USUARIOS_INVALIDOS'; end if;
  insert into public.dmd_kv(store,key,valor,atualizado_em) values ('cfg','usuarios',p_depois,now())
  on conflict (store,key) do update set valor=excluded.valor, atualizado_em=excluded.atualizado_em;
end $$;

create or replace function public.dmd_comercial_salvar(p_id text,p_versao integer,p_dados jsonb,p_autor text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  atual jsonb;
  dados jsonb;
  novo jsonb;
  agora timestamptz := clock_timestamp();
  reservados text[] := array['_col','_key','_versao','criadoEm','criadoPor','atualizadoEm','atualizadoPor'];
begin
  if p_autor is null or btrim(p_autor)='' or p_id is null or p_id !~ '^[A-Za-z0-9:_-]{1,180}$'
    or p_versao is null or p_versao<0 or jsonb_typeof(p_dados) is distinct from 'object'
    or p_dados->>'id' is distinct from p_id or nullif(p_dados->>'tipo','') is null
    then raise exception 'COMERCIAL_INVALIDO'; end if;
  dados := p_dados - reservados;
  perform pg_advisory_xact_lock(hashtextextended('diamond:comercial:' || p_id,0));
  select valor into atual from public.dmd_kv where store='comercial' and key=p_id for update;
  if atual is not null and atual->>'tipo' <> dados->>'tipo' then raise exception 'COMERCIAL_CONFLITO'; end if;
  if atual is not null and atual - reservados = dados and atual->>'atualizadoPor'=p_autor
     and (atual->>'_versao')::integer=p_versao+1 then return atual; end if;
  if coalesce((atual->>'_versao')::integer,0) <> p_versao then raise exception 'COMERCIAL_CONFLITO'; end if;
  novo := dados || jsonb_build_object('_versao',p_versao+1,'criadoEm',coalesce(atual->>'criadoEm',to_jsonb(agora)#>>'{}'),
    'criadoPor',coalesce(atual->>'criadoPor',p_autor),'atualizadoEm',agora,'atualizadoPor',p_autor);
  insert into public.dmd_kv(store,key,valor,atualizado_em) values ('comercial',p_id,novo,agora)
    on conflict (store,key) do update set valor=excluded.valor, atualizado_em=excluded.atualizado_em;
  return novo;
end $$;

-- Paginação por chave para listas extensas. Nas consultas para seleção e painel,
-- o Postgres remove a foto antes de transportar a linha para a Edge Function.
create or replace function public.dmd_comercial_pagina(p_depois text,p_tipo text,p_sem_fotos boolean)
returns table(chave text,registro jsonb) language sql stable security invoker set search_path = '' as $$
 select k.key, case when p_sem_fotos and k.valor->>'tipo' in ('corretor','imobiliaria')
   then k.valor - 'foto' else k.valor end
 from public.dmd_kv k
 where k.store='comercial' and k.key > coalesce(p_depois,'') and (p_tipo is null or k.valor->>'tipo'=p_tipo)
 order by k.key limit 51
$$;

revoke all on function public.dmd_comercial_salvar(text,integer,jsonb,text), public.dmd_usuarios_salvar(jsonb,jsonb), public.dmd_comercial_pagina(text,text,boolean) from public,anon,authenticated;
grant execute on function public.dmd_comercial_salvar(text,integer,jsonb,text), public.dmd_usuarios_salvar(jsonb,jsonb), public.dmd_comercial_pagina(text,text,boolean) to service_role;
