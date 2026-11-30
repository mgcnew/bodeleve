-- Entrada ou saída lançada à mão na gestão (D28).
-- Cria a conta a pagar/receber com origem 'manual' e, se já foi paga ou recebida, dá a baixa na mesma
-- transação (pay_entry valida o saldo; receive_entry lança a entrada). Roda com o papel de quem chama:
-- o insert passa pelas regras de acesso de financial_entries e as baixas conferem o módulo financeiro.
create or replace function public.record_manual_entry(
  p_establishment uuid,
  p_direction public.entry_direction,
  p_description text,
  p_category text,
  p_amount_cents bigint,
  p_due_at timestamptz,
  p_paid boolean,
  p_account text default null,
  p_method text default null,
  p_note text default null
)
returns jsonb
language plpgsql
security invoker
set search_path to ''
as $$
declare v_entry uuid; v_result jsonb;
begin
  if coalesce(trim(p_description), '') = '' then raise exception 'invalid_description' using errcode = 'P0001'; end if;
  if p_amount_cents is null or p_amount_cents <= 0 then raise exception 'invalid_amount' using errcode = 'P0001'; end if;

  insert into public.financial_entries (establishment_id, direction, description, title, kind_label, amount_cents, due_at, origin, note)
  values (p_establishment, p_direction, trim(p_description), trim(p_description), nullif(trim(coalesce(p_category, '')), ''), p_amount_cents,
          coalesce(p_due_at, now()), 'manual', nullif(trim(coalesce(p_note, '')), ''))
  returning id into v_entry;

  if p_paid then
    if p_direction = 'payable' then
      v_result := public.pay_entry(v_entry, p_amount_cents, 0, p_account, p_method, coalesce(p_due_at, now()));
    else
      v_result := public.receive_entry(v_entry, p_amount_cents, p_account, p_method, coalesce(p_due_at, now()));
    end if;
  end if;

  return jsonb_build_object('entry_id', v_entry, 'transaction_id', v_result ->> 'transaction_id');
end;
$$;

revoke all on function public.record_manual_entry(uuid, public.entry_direction, text, text, bigint, timestamptz, boolean, text, text, text) from public, anon;
grant execute on function public.record_manual_entry(uuid, public.entry_direction, text, text, bigint, timestamptz, boolean, text, text, text) to authenticated;
