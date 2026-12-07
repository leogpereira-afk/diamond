-- A função de acesso reconhece os dois valores durante a atualização.
-- As fichas individuais já são do tipo corretor. Só a credencial tinha subtipo próprio.
update public.dmd_kv as k
set valor = (
  select jsonb_agg(
    case when conta->>'papel'='corretor' and conta->>'tipoCadastro'='autonomo'
      then jsonb_set(conta,'{tipoCadastro}','"corretor"'::jsonb)
      else conta end order by posicao)
  from jsonb_array_elements(k.valor) with ordinality as contas(conta,posicao)
), atualizado_em=now()
where k.store='cfg' and k.key='usuarios'
  and k.valor @> '[{"papel":"corretor","tipoCadastro":"autonomo"}]'::jsonb;
