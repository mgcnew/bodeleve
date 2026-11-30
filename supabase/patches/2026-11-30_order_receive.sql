-- Receber o pedido da loja na gestão (D29).
-- order_receive grava um ou mais pagamentos do pedido e põe o dinheiro no lugar, com as regras do balcão:
-- dinheiro entra no caixa, Pix no banco, cartão fica registrado no pedido (como no PDV) e fiado vira conta a
-- receber do cliente, com vencimento = hoje + prazo do cliente. Aceita receber em partes (sinal e resto).
-- order_undo_receive desfaz os pagamentos do pedido (estorna caixa e banco e apaga o fiado ainda não pago).
-- order_complete_pickup deixa de marcar como pago o que não foi recebido.

create or replace function public.order_receive(p_order uuid, p_payments jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  o public.orders; pay record; v_received bigint; v_sum bigint := 0; v_cash bigint := 0; v_pix bigint := 0; v_credit bigint := 0;
  v_name text; v_days int; v_methods text[]; v_remaining bigint;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or o.channel = 'pos' then raise exception 'not_found' using errcode = 'P0001'; end if;
  if not private.can_staff(o.establishment_id, 'orders') then raise exception 'forbidden' using errcode = '42501'; end if;
  if o.status = 'cancelled' then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
  if coalesce(jsonb_typeof(p_payments), '') <> 'array' or jsonb_array_length(p_payments) = 0 then raise exception 'invalid_payment' using errcode = 'P0001'; end if;

  select coalesce(sum(cents), 0) into v_received from public.payments where order_id = o.id;
  for pay in select x ->> 'method' as method, (x ->> 'cents')::bigint as cents, nullif(x ->> 'received_cents', '')::bigint as received from jsonb_array_elements(p_payments) x loop
    if pay.method not in ('cash', 'pix', 'debit', 'credit', 'on_account') or pay.cents is null or pay.cents <= 0 then raise exception 'invalid_payment' using errcode = 'P0001'; end if;
    if pay.received is not null and (pay.method <> 'cash' or pay.received < pay.cents) then raise exception 'invalid_payment' using errcode = 'P0001'; end if;
    v_sum := v_sum + pay.cents;
    if pay.method = 'cash' then v_cash := v_cash + pay.cents; end if;
    if pay.method = 'pix' then v_pix := v_pix + pay.cents; end if;
    if pay.method = 'on_account' then v_credit := v_credit + pay.cents; end if;
  end loop;
  if v_received + v_sum > o.total_cents then raise exception 'over_total' using errcode = 'P0001'; end if;

  if v_credit > 0 then
    select c.name, c.credit_days into v_name, v_days from public.customers c where c.id = o.customer_id;
    if v_days is null then raise exception 'no_credit' using errcode = 'P0001'; end if;
    insert into public.financial_entries (establishment_id, direction, description, title, kind_label, amount_cents, due_at, origin, ref, recurring, customer_id)
    values (o.establishment_id, 'receivable', 'Pedido ' || o.number || ' · fiado', v_name, 'Venda a prazo', v_credit, now() + make_interval(days => v_days), 'sale', o.number, false, o.customer_id);
  end if;

  for pay in select x ->> 'method' as method, (x ->> 'cents')::bigint as cents, nullif(x ->> 'received_cents', '')::bigint as received from jsonb_array_elements(p_payments) x loop
    insert into public.payments (establishment_id, order_id, method, cents, received_cents) values (o.establishment_id, o.id, pay.method::public.payment_method, pay.cents, pay.received);
  end loop;
  if v_cash > 0 then perform private.add_tx(o.establishment_id, 'cash', v_cash, 'sale', 'Pedido ' || o.number || ' · dinheiro', 'Loja', o.id); end if;
  if v_pix > 0 then perform private.add_tx(o.establishment_id, 'bank', v_pix, 'sale', 'Pedido ' || o.number || ' · Pix', 'Loja', o.id); end if;

  v_remaining := o.total_cents - v_received - v_sum;
  select array_agg(distinct method::text) into v_methods from public.payments where order_id = o.id;
  update public.orders
     set payment_paid = (v_remaining = 0 and not ('on_account' = any(v_methods))),
         payment_method = case when array_length(v_methods, 1) = 1 then v_methods[1]::public.payment_method else payment_method end
   where id = o.id
  returning * into o;
  return jsonb_build_object('remaining_cents', v_remaining, 'payment_paid', o.payment_paid);
end;
$$;

create or replace function public.order_undo_receive(p_order uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare o public.orders; t record;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or o.channel = 'pos' then raise exception 'not_found' using errcode = 'P0001'; end if;
  if not private.can_staff(o.establishment_id, 'orders') then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from public.payments where order_id = o.id) then raise exception 'nothing_to_undo' using errcode = 'P0001'; end if;
  -- fiado já recebido (todo ou em parte) não se desfaz por aqui: desfaça antes o recebimento em Financeiro
  if exists (select 1 from public.financial_entries e where e.ref = o.number and e.origin = 'sale' and e.direction = 'receivable' and e.establishment_id = o.establishment_id and e.paid_cents > 0) then
    raise exception 'cannot_reverse' using errcode = 'P0001';
  end if;
  delete from public.financial_entries e where e.ref = o.number and e.origin = 'sale' and e.direction = 'receivable' and e.establishment_id = o.establishment_id and e.paid_cents = 0;
  for t in select * from public.financial_transactions x where x.order_id = o.id and x.kind = 'sale' and x.reversal_of is null
             and not exists (select 1 from public.financial_transactions r where r.reversal_of = x.id) loop
    insert into public.financial_transactions (establishment_id, account_id, amount_cents, kind, title, note, order_id, reversal_of)
    values (t.establishment_id, t.account_id, -t.amount_cents, 'manual', 'Recebimento desfeito · ' || t.title, '', o.id, t.id);
  end loop;
  delete from public.payments where order_id = o.id;
  update public.orders set payment_paid = false, payment_method = case when payment_method in ('cash', 'pix', 'debit', 'credit', 'on_account') then 'on_pickup'::public.payment_method else payment_method end where id = o.id;
end;
$$;

create or replace function public.order_complete_pickup(p_order uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare o public.orders; v_name text; v_days int; v_received bigint; v_credit boolean;
begin
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if not private.can_staff(o.establishment_id, 'orders') then raise exception 'forbidden' using errcode = '42501'; end if;
  if o.channel <> 'online' or o.fulfillment <> 'pickup' or o.status <> 'ready_for_pickup' then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
  select coalesce(sum(cents), 0), coalesce(bool_or(method = 'on_account'), false) into v_received, v_credit from public.payments where order_id = o.id;
  -- pedido a prazo sem recebimento registrado: a conta a receber nasce aqui, como antes
  if o.payment_method = 'on_account' and v_received = 0 then
    select c.name, c.credit_days into v_name, v_days from public.customers c where c.id = o.customer_id;
    if v_days is null then raise exception 'no_credit' using errcode = 'P0001'; end if;
    insert into public.financial_entries (establishment_id, direction, description, title, kind_label, amount_cents, due_at, origin, ref, recurring, customer_id)
    values (o.establishment_id, 'receivable', 'Pedido ' || o.number || ' · a prazo', v_name, 'Venda a prazo', o.total_cents, now() + make_interval(days => v_days), 'sale', o.number, false, o.customer_id);
    insert into public.payments (establishment_id, order_id, method, cents) values (o.establishment_id, o.id, 'on_account', o.total_cents);
    v_received := o.total_cents; v_credit := true;
  end if;
  perform private.order_take_stock(o.id);
  update public.orders set status = 'picked_up', payment_paid = (v_received >= o.total_cents and not v_credit),
         step_times = step_times || jsonb_build_object('picked_up', private.hhmm(now())) where id = o.id
  returning * into o;
  return jsonb_build_object('status', o.status, 'step_times', o.step_times);
end;
$$;

revoke all on function public.order_receive(uuid, jsonb) from public, anon;
revoke all on function public.order_undo_receive(uuid) from public, anon;
grant execute on function public.order_receive(uuid, jsonb) to authenticated;
grant execute on function public.order_undo_receive(uuid) to authenticated;
