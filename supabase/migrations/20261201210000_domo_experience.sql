-- O endpoint valida as regras do ciclo; este commit serializa saldo, estoque e extrato.
CREATE OR REPLACE FUNCTION public.dmd_experience_confirmar(
  p_id text, p_revisao integer, p_estado jsonb, p_evento_id text, p_evento jsonb
) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE
  atual jsonb;
BEGIN
  IF p_id IS NULL OR p_id <> p_estado->>'id' OR p_revisao < 0
      OR (p_estado->>'revisao')::integer IS DISTINCT FROM p_revisao+1 THEN
    RAISE EXCEPTION 'EXPERIENCE_INVALIDO';
  END IF;
  -- O bloqueio cobre também a primeira inserção, quando ainda não existe linha.
  PERFORM pg_advisory_xact_lock(hashtextextended('experience_ciclos:' || p_id,0));
  SELECT valor INTO atual FROM public.dmd_kv WHERE store='experience_ciclos' AND key=p_id FOR UPDATE;
  IF COALESCE((atual->>'revisao')::integer,0) <> p_revisao THEN
    RAISE EXCEPTION 'EXPERIENCE_CONFLITO';
  END IF;
  IF p_evento_id IS NOT NULL THEN
    SELECT valor INTO atual FROM public.dmd_kv WHERE store='comercial' AND key=p_evento_id FOR SHARE;
    IF atual IS NULL OR atual IS DISTINCT FROM p_evento THEN RAISE EXCEPTION 'EVENTO_CONFLITO'; END IF;
  END IF;
  INSERT INTO public.dmd_kv(store,key,valor,atualizado_em) VALUES ('experience_ciclos',p_id,p_estado,now())
    ON CONFLICT (store,key) DO UPDATE SET valor=EXCLUDED.valor,atualizado_em=EXCLUDED.atualizado_em;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.dmd_experience_confirmar(text,integer,jsonb,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.dmd_experience_confirmar(text,integer,jsonb,text,jsonb) TO service_role;
