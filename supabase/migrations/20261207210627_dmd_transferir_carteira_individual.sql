-- A titularidade da carteira é independente da autoria original das propostas e dos PDFs.
create function public.dmd_rede_itens_carteira(p_alvo jsonb) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with origem as (
    select k.store, k.key, k.valor,
      nullif(k.valor->>'corretorId','') as pessoa_id,
      case when k.store='leads' then nullif(k.valor->>'empresaUsuario','')
           else coalesce(nullif(k.valor->>'carteiraUsuario',''),nullif(k.valor->>'corretorUsuario','')) end as login,
      public.dmd_rede_nome(case when k.store='leads' then k.valor->>'corretorNome' else k.valor->>'corretor' end) as nome,
      public.dmd_rede_nome(case when k.store='leads' then k.valor->>'empresaNome' else k.valor->>'corretorEmpresa' end) as empresa
    from public.dmd_kv k where k.store in ('leads','propostas')
  ), atribuidos as (
    select o.store,o.key from origem o
    where case
      when o.pessoa_id is not null then o.pessoa_id=p_alvo->>'id' and (o.login is null or (p_alvo->'logins') ? o.login)
      when o.nome='' then false
      when o.login is not null then (p_alvo->'porLogin'->o.login) ? o.nome
      else (p_alvo->'porEmpresa'->o.empresa) ? o.nome
    end
  ), itens as (
    select * from atribuidos
    union all
    -- Uma proposta sem autor pode ter um vínculo explícito com um cliente da carteira.
    select o.store,o.key from origem o join atribuidos a on a.store='leads' and a.key=o.valor->>'leadId'
    where o.store='propostas' and o.pessoa_id is null and o.nome=''
      and (o.login is null or (p_alvo->'logins') ? o.login)
      and (o.empresa='' or (p_alvo->'empresas') ? o.empresa)
  )
  select jsonb_build_object(
    'clientes',coalesce(jsonb_agg(key order by key) filter(where store='leads'),'[]'::jsonb),
    'propostas',coalesce(jsonb_agg(key order by key) filter(where store='propostas'),'[]'::jsonb))
  from itens
$$;

create function public.dmd_rede_prever_transferencia(p_alvo jsonb) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('clientes',jsonb_array_length(itens->'clientes'),
    'propostas',jsonb_array_length(itens->'propostas'),'assinatura',md5(itens::text))
  from public.dmd_rede_itens_carteira(p_alvo) itens
$$;

create function public.dmd_rede_transferir_individual(p_antes jsonb,p_depois jsonb,p_versoes jsonb,
  p_ficha jsonb,p_alvo jsonb,p_operacao uuid,p_assinatura text,p_autor text) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  itens jsonb; registro jsonb; resultado jsonb; retorno jsonb;
  login text := p_ficha->>'acessoUsuario'; id text := p_ficha->>'id';
  instante timestamptz := clock_timestamp(); data_iso text := to_char(instante at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  if p_operacao is null or nullif(p_autor,'') is null or nullif(login,'') is null or id is distinct from p_alvo->>'id'
     or p_ficha->>'tipo' is distinct from 'corretor' or p_ficha->>'empresaUsuario' is distinct from ''
     or not exists(select 1 from jsonb_array_elements(p_depois) u where u->>'usuario'=login and u->>'corretorId'=id and u->>'tipoCadastro'='corretor')
     then raise exception 'REDE_INVALIDA'; end if;
  lock table public.dmd_kv in share row exclusive mode;
  select valor into registro from public.dmd_kv where store='rede_transferencias' and key=p_operacao::text;
  if found then
    if registro->>'corretorId'=id and registro->>'destino'=login and registro->>'por'=p_autor and registro->>'assinatura'=p_assinatura then
      return registro->'resultado' || '{"repetida":true}'::jsonb;
    end if;
    raise exception 'REDE_OPERACAO_CONFLITO';
  end if;
  itens:=public.dmd_rede_itens_carteira(p_alvo);
  if p_assinatura is distinct from md5(itens::text) then raise exception 'REDE_CARTEIRA_MUDOU'; end if;
  resultado:=jsonb_build_object('ok',true,'clientes',jsonb_array_length(itens->'clientes'),'propostas',jsonb_array_length(itens->'propostas'));
  registro:=jsonb_build_object('operacao',p_operacao,'corretorId',id,'origem',p_alvo->>'origem','imobiliaria',p_alvo->>'imobiliaria',
    'destino',login,'por',p_autor,'em',data_iso,'assinatura',p_assinatura,'resultado',resultado);
  retorno:=public.dmd_rede_confirmar(p_antes,p_depois,p_versoes,
    jsonb_build_array(p_ficha || jsonb_build_object('ultimaTransferenciaCarteira',registro-'assinatura')),null,null,p_autor);
  if (retorno->>'ok') is distinct from 'true' then raise exception 'REDE_CONFLITO'; end if;

  perform set_config('dmd.transferencia_carteira',p_operacao::text,true);
  update public.dmd_kv set valor=valor || jsonb_build_object('empresaUsuario',login,'empresaNome','',
    'corretorNome',p_ficha->>'nome','corretorTel',coalesce(p_ficha->>'telefone',''),'corretorId',id,
    'origemCarteira',coalesce(valor->'origemCarteira',jsonb_build_object('empresaUsuario',valor->>'empresaUsuario',
       'empresaNome',valor->>'empresaNome','corretorNome',valor->>'corretorNome','corretorId',valor->>'corretorId')),
    'carteiraTransferencia',p_operacao,'atualizadoEm',data_iso), atualizado_em=instante
    where store='leads' and (itens->'clientes') ? key;
  update public.dmd_kv set valor=valor || jsonb_build_object('carteiraUsuario',login,'carteiraTransferencia',p_operacao,
    'corretorId',id,'atualizadoEm',data_iso), atualizado_em=instante
    where store='propostas' and (itens->'propostas') ? key;
  update public.dmd_kv set valor=valor || jsonb_build_object('carteiraUsuario',login,'carteiraTransferencia',p_operacao), atualizado_em=instante
    where store='envios' and (itens->'propostas') ? (valor->>'propostaId');
  insert into public.dmd_kv(store,key,valor,atualizado_em) values('rede_transferencias',p_operacao::text,registro || itens,instante);
  return resultado;
end $$;

-- Uma edição iniciada antes da transferência não pode devolver os registros à carteira anterior.
create function public.dmd_rede_proteger_transferencia() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if current_setting('dmd.transferencia_carteira',true) is distinct from new.valor->>'carteiraTransferencia'
     or new.valor->>'carteiraTransferencia' is null then raise exception 'REDE_CARTEIRA_MUDOU'; end if;
  return new;
end $$;
create trigger dmd_carteira_preservar_transferencia before update on public.dmd_kv for each row
  when (old.store in ('leads','propostas','envios') and old.valor ? 'carteiraTransferencia'
    and (new.valor->>'carteiraTransferencia' is distinct from old.valor->>'carteiraTransferencia'))
  execute function public.dmd_rede_proteger_transferencia();

-- Um compartilhamento iniciado na antiga equipe pode terminar depois da transferência.
create function public.dmd_envio_herdar_carteira() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare proposta jsonb;
begin
  select valor into proposta from public.dmd_kv where store='propostas' and key=new.valor->>'propostaId';
  if proposta ? 'carteiraTransferencia' then
    new.valor:=new.valor || jsonb_build_object('carteiraTransferencia',proposta->'carteiraTransferencia','carteiraUsuario',proposta->'carteiraUsuario');
  end if;
  return new;
end $$;
create trigger dmd_envio_carteira_atual before insert on public.dmd_kv for each row
  when (new.store='envios' and new.valor ? 'propostaId') execute function public.dmd_envio_herdar_carteira();

revoke all on function public.dmd_rede_itens_carteira(jsonb),public.dmd_rede_prever_transferencia(jsonb),
  public.dmd_rede_transferir_individual(jsonb,jsonb,jsonb,jsonb,jsonb,uuid,text,text),public.dmd_rede_proteger_transferencia(),
  public.dmd_envio_herdar_carteira() from public,anon,authenticated;
grant execute on function public.dmd_rede_itens_carteira(jsonb),public.dmd_rede_prever_transferencia(jsonb),
  public.dmd_rede_transferir_individual(jsonb,jsonb,jsonb,jsonb,jsonb,uuid,text,text) to service_role;
