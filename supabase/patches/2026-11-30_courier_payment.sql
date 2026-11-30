-- Pagamento na entrega e acerto do entregador (D30). Depende de 2026-11-30_order_receive.sql.
-- A regra de gravar pagamentos sai de order_receive para private.apply_order_payments e passa a valer também
-- para o entregador: na confirmação da entrega ele diz como a cliente pagou. Pix entra no banco; cartão fica
-- registrado; fiado vira conta a receber da cliente (com prazo); dinheiro fica com o entregador e vira
-- "acerto do entregador", uma conta a receber dele que a gestão baixa no caixa quando ele entrega o dinheiro.

create or replace function private.apply_order_payments(p_order uuid, p_payments jsonb, p_courier text default null)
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
  if v_cash > 0 then
    if p_courier is null then
      perform private.add_tx(o.establishment_id, 'cash', v_cash, 'sale', 'Pedido ' || o.number || ' · dinheiro', 'Loja', o.id);
    else
      -- o dinheiro está com o entregador: a casa recebe no acerto
      insert into public.financial_entries (establishment_id, direction, description, title, kind_label, amount_cents, due_at, origin, ref, recurring)
      values (o.establishment_id, 'receivable', 'Pedido ' || o.number || ' · dinheiro com ' || p_courier, p_courier, 'Acerto do entregador', v_cash, now(), 'sale', o.number, false);
    end if;
  end if;
  if v_pix > 0 then perform private.add_tx(o.establishment_id, 'bank', v_pix, 'sale', 'Pedido ' || o.number || ' · Pix', coalesce('Entrega · ' || p_courier, 'Loja'), o.id); end if;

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

revoke all on function private.apply_order_payments(uuid, jsonb, text) from public, anon, authenticated;

create or replace function public.order_receive(p_order uuid, p_payments jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order for update;
  if not found or o.channel = 'pos' then raise exception 'not_found' using errcode = 'P0001'; end if;
  if not private.can_staff(o.establishment_id, 'orders') then raise exception 'forbidden' using errcode = '42501'; end if;
  if o.status = 'cancelled' then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
  return private.apply_order_payments(p_order, p_payments, null);
end;
$$;

-- o que falta receber do pedido (pedido marcado como pago antes de D29, sem pagamento registrado, conta como quitado)
create or replace function private.order_due(p_order public.orders)
returns bigint
language sql
stable
security definer
set search_path to ''
as $$
  select case when p_order.payment_paid and not exists (select 1 from public.payments p where p.order_id = p_order.id) then 0
              else greatest(0, p_order.total_cents - coalesce((select sum(p.cents) from public.payments p where p.order_id = p_order.id), 0)) end;
$$;

create or replace function private.courier_card(p_order public.orders, p_delivery public.deliveries, p_full boolean)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
  select jsonb_build_object(
    'order_id', p_order.id, 'number', p_order.number,
    'state', coalesce(p_delivery.status::text, 'free'),
    'district', coalesce(p_order.address ->> 'district', ''),
    'street', coalesce(nullif(btrim(coalesce(p_order.address ->> 'street', '') || ' ' || coalesce(p_order.address ->> 'number', '')), ''), ''),
    -- o endereço aparece desde antes de aceitar (para quem decide se pega a entrega); nome e celular de quem comprou, só para quem pegou
    'address', jsonb_build_object('street', coalesce(p_order.address ->> 'street', ''), 'number', coalesce(p_order.address ->> 'number', ''),
                                  'complement', coalesce(p_order.address ->> 'complement', ''), 'district', coalesce(p_order.address ->> 'district', ''),
                                  'reference', coalesce(p_order.address ->> 'reference', '')),
    'items', coalesce((select sum(qty)::int from public.order_items where order_id = p_order.id), 0),
    'total_cents', p_order.total_cents, 'payment_method', p_order.payment_method, 'payment_paid', p_order.payment_paid,
    'due_cents', private.order_due(p_order),
    'change_for_cents', p_order.change_for_cents, 'ready_at', p_order.step_times ->> 'ready_for_delivery',
    'fee_cents', p_delivery.fee_cents, 'at', p_delivery.at, 'expected_at', p_delivery.expected_at, 'return_at', p_delivery.return_at,
    'problem_reason', p_delivery.problem_reason)
  || case when p_full then jsonb_build_object('customer', p_order.contact_name, 'phone', p_order.contact_phone,
                                              'can_fiado', coalesce((select c.credit_days is not null from public.customers c where c.id = p_order.customer_id), false))
     else '{}'::jsonb end;
$$;

drop function if exists public.courier_confirm(uuid, text);

-- p_payments: como a cliente pagou o que faltava. Sem ele (ou vazio), o pedido fica entregue com o saldo em aberto para a loja cobrar
create or replace function public.courier_confirm(p_order uuid, p_code text, p_payments jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare c public.couriers := private.me_courier(); d public.deliveries := private.my_open_delivery(p_order, (private.me_courier()).id); o public.orders; v_due bigint; v_result jsonb;
begin
  if d.status <> 'en_route' then raise exception 'wrong_state' using errcode = 'P0001'; end if;
  select * into o from public.orders where id = p_order for update;
  if btrim(coalesce(p_code, '')) is distinct from o.delivery_code then raise exception 'wrong_code' using errcode = 'P0001'; end if;
  v_due := private.order_due(o);
  if v_due > 0 and coalesce(jsonb_typeof(p_payments), '') = 'array' and jsonb_array_length(p_payments) > 0 then
    v_result := private.apply_order_payments(o.id, p_payments, c.name);
  end if;
  update public.deliveries set status = 'delivered', at = now() where id = d.id;
  update public.orders
     set status = 'delivered', step_times = step_times || jsonb_build_object('delivered', private.hhmm(now())), eta_label = null,
         payment_paid = (private.order_due(o) = 0 and (v_result is null or (v_result ->> 'payment_paid')::boolean) and not exists (select 1 from public.payments p where p.order_id = o.id and p.method = 'on_account'))
   where id = o.id;
  return jsonb_build_object('due_cents', v_due, 'payment', v_result);
end;
$$;

revoke all on function public.courier_confirm(uuid, text, jsonb) from public, anon;
grant execute on function public.courier_confirm(uuid, text, jsonb) to authenticated;
