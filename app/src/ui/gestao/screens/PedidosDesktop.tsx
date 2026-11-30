import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Tag } from '@/components/Badges'
import { Button, ButtonLink } from '@/components/Button'
import { Banner } from '@/components/Feedback'
import { Icon } from '@/components/Icon'
import { fullDate, hourMinute, minutesAgo, shortDate } from '@/domain/dates'
import { formatCents } from '@/domain/money'
import { normalize } from '@/domain/catalog'
import { dueCents, staffStatusLabels, staffSubtotal, staffTotal, type StaffOrder, type StaffOrderStatus } from '@/domain/staffOrder'
import { staffOrdersStore, toggleChecked } from '@/services/gestao/orders'
import { acceptOrder, actionErrorMessage, completePickup, creditDaysOf, markOrderReady, setOrderPayment, undoOrderReady, undoReceive } from '@/services/gestao/orderActions'
import { customersStore } from '@/services/gestao/people'
import { whatsappDigits } from '@/services/gestao/purchases'
import { orderTag } from './Pedidos'
import s from './PedidosDesktop.module.css'
import { PaymentStatus } from '../components/PaymentStatus'
import { ReceberPedido } from '../components/ReceberPedido'

type Tab = StaffOrderStatus

const tabs: { value: Tab; label: string }[] = [
  { value: 'new', label: 'Novos' },
  { value: 'separating', label: 'Em preparo' },
  { value: 'ready', label: 'Prontos' },
  { value: 'en_route', label: 'Em rota' },
  { value: 'delivered', label: 'Concluídos' },
]

const steps: { status: StaffOrderStatus; label: string }[] = [
  { status: 'new', label: 'Novo' },
  { status: 'separating', label: 'Em preparo' },
  { status: 'ready', label: 'Pronto' },
  { status: 'delivered', label: 'Concluído' },
]

const digits = (v: string) => v.replace(/\D/g, '')

/**
 * Pedidos no computador: lista à esquerda, o pedido aberto à direita, ações no topo do pedido.
 * Setas ↑ ↓ trocam de pedido e A aceita o novo selecionado. O endereço muda com a seleção (/gestao/pedidos/:id).
 */
export function PedidosDesktop() {
  const { id } = useParams()
  const navigate = useNavigate()
  const orders = staffOrdersStore.useStore()
  const customers = customersStore.useStore()
  const [tab, setTab] = useState<Tab>(() => orders.find((x) => x.id === id)?.status ?? 'new')
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()

  const counts = useMemo(() => Object.fromEntries(tabs.map((t) => [t.value, orders.filter((x) => x.status === t.value).length])) as Record<Tab, number>, [orders])
  const term = normalize(q.trim())
  const list = useMemo(
    () =>
      orders
        .filter((x) => x.status === tab)
        .filter((x) => !term || normalize(`${x.number} ${x.customer.name}`).includes(term) || digits(x.customer.phone).includes(digits(term)))
        .sort((a, b) => (tab === 'delivered' ? b.createdAt.localeCompare(a.createdAt) : a.createdAt.localeCompare(b.createdAt))),
    [orders, tab, term],
  )
  // o pedido aberto: o do endereço; sem endereço, o primeiro da lista
  const selected = orders.find((x) => x.id === id) ?? list[0]

  // ao abrir um pedido de outra aba (link direto), a aba acompanha
  useEffect(() => {
    const o = orders.find((x) => x.id === id)
    if (o) setTab(o.status)
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  const open = (orderId: string | undefined) => navigate(orderId ? `/gestao/pedidos/${orderId}` : '/gestao/pedidos', { replace: true })

  const run = async (action: () => Promise<void>, after?: () => void) => {
    setBusy(true)
    setProblem(undefined)
    try {
      await action()
      after?.()
    } catch (e) {
      setProblem(actionErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const credit = (x: StaffOrder) => customers.find((c) => digits(c.phone) === digits(x.customer.phone))?.creditDays ?? creditDaysOf(x)

  // depois de aceitar, segue para o próximo pedido novo (fila de trabalho)
  const acceptAndNext = (x: StaffOrder) =>
    run(
      () => acceptOrder(x.id),
      () => open(list.find((n) => n.id !== x.id)?.id),
    )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return
      const i = list.findIndex((x) => x.id === selected?.id)
      if (e.key === 'ArrowDown' && i < list.length - 1) {
        e.preventDefault()
        open(list[i + 1].id)
      } else if (e.key === 'ArrowUp' && i > 0) {
        e.preventDefault()
        open(list[i - 1].id)
      } else if (e.key.toLowerCase() === 'a' && selected?.status === 'new' && !busy && !(selected.onAccount && !credit(selected))) {
        e.preventDefault()
        void acceptAndNext(selected)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }) // sem lista de dependências: sempre com a lista e a seleção atuais

  return (
    <div className={s.page}>
      <aside className={s.list} aria-label="Lista de pedidos">
        <header className={s.listHead}>
          <h1>Pedidos</h1>
          <span className={s.sub}>Loja e balcão, do dia</span>
        </header>
        <div className={s.search} role="search">
          <Icon name="buscar" size={16} />
          <input type="search" aria-label="Buscar pedido por número, nome ou celular" placeholder="Número, nome ou celular" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className={s.tabs} role="tablist" aria-label="Situação do pedido">
          {tabs.map((t) => (
            <button key={t.value} type="button" role="tab" aria-selected={tab === t.value} className={s.tab} onClick={() => { setTab(t.value); setQ('') }}>
              {t.label}
              <span className={s.tabCount}>{counts[t.value]}</span>
            </button>
          ))}
        </div>
        {list.length === 0 ? (
          <p className={s.empty}>{q ? `Nada encontrado para “${q}”.` : tab === 'new' ? 'Nenhum pedido novo. Quando chegar um da loja, ele aparece aqui na hora.' : 'Nenhum pedido nesta situação.'}</p>
        ) : (
          <ul className={s.rows}>
            {list.map((x) => (
              <li key={x.id}>
                <Link to={`/gestao/pedidos/${x.id}`} replace className={s.row} aria-current={selected?.id === x.id ? 'true' : undefined}>
                  <span className={s.rowTop}>
                    <b>#{x.number}</b>
                    <span className={s.rowName}>{x.customer.name}</span>
                    <span className={s.rowTotal}>{formatCents(staffTotal(x))}</span>
                  </span>
                  <span className={s.rowMeta}>
                    {x.fulfillment === 'delivery' ? 'Entrega' : 'Retirada'} · {x.items.length} {x.items.length === 1 ? 'item' : 'itens'} · {tab === 'new' ? `há ${minutesAgo(x.createdAt)} min` : hourMinute(x.createdAt)}
                    {x.onAccount && <Tag tone="info">A prazo</Tag>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <p className={s.hint}>
          <kbd>↑</kbd> <kbd>↓</kbd> trocam de pedido · <kbd>A</kbd> aceita o novo
        </p>
      </aside>

      <section className={s.detail} aria-label="Pedido aberto">
        {!selected ? (
          <div className={s.none}>
            <Icon name="pedidos" size={28} />
            <b>Nenhum pedido aberto</b>
            <span>Escolha um pedido da lista para ver os itens e agir.</span>
          </div>
        ) : (
          <Detail
            key={selected.id}
            order={selected}
            credit={credit(selected)}
            registeredId={customers.find((c) => digits(c.phone) === digits(selected.customer.phone))?.id}
            busy={busy}
            problem={problem}
            run={run}
            onAccept={() => void acceptAndNext(selected)}
          />
        )}
      </section>
    </div>
  )
}

function Detail({
  order,
  credit,
  registeredId,
  busy,
  problem,
  run,
  onAccept,
}: {
  order: StaffOrder
  credit: number | null
  registeredId: string | undefined
  busy: boolean
  problem: string | undefined
  run: (action: () => Promise<void>, after?: () => void) => Promise<void>
  onAccept: () => void
}) {
  const tag = orderTag[order.status]
  const checked = order.checked.filter(Boolean).length
  const allChecked = checked === order.items.length
  const open = order.status === 'new' || order.status === 'separating' || order.status === 'ready'
  const needsCredit = !!order.onAccount && !credit
  const delivery = order.fulfillment === 'delivery'
  const stepAt = order.status === 'en_route' ? 2 : steps.findIndex((x) => x.status === order.status)
  const [receiving, setReceiving] = useState<'only' | 'pickup' | null>(null)
  const due = dueCents(order)

  return (
    <div className={s.pane}>
      <header className={s.paneHead}>
        <div className={s.paneTitle}>
          <h2>Pedido #{order.number}</h2>
          <Tag tone={tag.tone}>{staffStatusLabels[order.status]}</Tag>
          {order.onAccount && <Tag tone="info">A prazo</Tag>}
          <span className={s.when}>
            Recebido às {hourMinute(order.createdAt)} · {delivery ? 'Entrega' : 'Retirada'}
          </span>
        </div>
        <div className={s.actions}>
          {order.status === 'new' && (
            <Button loading={busy} disabled={busy || needsCredit} onClick={onAccept}>
              Aceitar e separar <kbd className={s.key}>A</kbd>
            </Button>
          )}
          {order.status === 'separating' &&
            (allChecked ? (
              <Button loading={busy} disabled={busy} onClick={() => run(() => markOrderReady(order.id))}>
                Marcar como pronto
              </Button>
            ) : (
              <Button disabled>
                Confira os itens · {checked}/{order.items.length}
              </Button>
            ))}
          {order.status === 'ready' && (
            <>
              <Button variant="secondary" disabled={busy} onClick={() => run(() => undoOrderReady(order.id))}>
                Desfazer
              </Button>
              {delivery ? (
                <ButtonLink to={`/gestao/entregas/atribuir/${order.id}`}>Atribuir entregador</ButtonLink>
              ) : due > 0 ? (
                <>
                  <Button variant="quiet" disabled={busy} onClick={() => run(() => completePickup(order.id))}>
                    Retirou e paga depois
                  </Button>
                  <Button disabled={busy} onClick={() => setReceiving('pickup')}>
                    Receber e entregar
                  </Button>
                </>
              ) : (
                <Button loading={busy} disabled={busy} onClick={() => run(() => completePickup(order.id))}>
                  Cliente retirou
                </Button>
              )}
            </>
          )}
        </div>
      </header>

      <ol className={s.steps} aria-label="Andamento do pedido">
        {steps.map((st, i) => (
          <li key={st.status} className={i < stepAt ? s.done : i === stepAt ? s.now : ''} aria-current={i === stepAt ? 'step' : undefined}>
            <span className={s.stepDot}>{i < stepAt ? <Icon name="confirmar" size={12} /> : i + 1}</span>
            {st.label}
          </li>
        ))}
      </ol>

      {problem && <Banner tone="error">{problem}</Banner>}
      {order.onAccount && open && (
        <div className={s.notice}>
          {credit ? (
            <Banner tone="info">Pedido a prazo. O cliente tem prazo de {credit} dias: a conta a receber nasce quando você marcar “Cliente retirou” e vence {credit} dias depois.</Banner>
          ) : (
            <Banner tone="warning">O cliente pediu a prazo, mas não tem prazo cadastrado. Combine pelo WhatsApp: cadastre o prazo ou mude o pagamento para “na retirada”.</Banner>
          )}
          <div className={s.noticeActions}>
            <Button size="s" variant="secondary" disabled={busy} onClick={() => run(() => setOrderPayment(order.id, 'on_pickup'))}>
              Mudar para pagar na retirada
            </Button>
            {registeredId && !credit && (
              <ButtonLink size="s" variant="secondary" to={`/gestao/clientes/${registeredId}`}>
                Cadastrar prazo do cliente
              </ButtonLink>
            )}
          </div>
        </div>
      )}
      {!order.onAccount && credit && open && !delivery && (
        <div className={s.notice}>
          <Banner tone="info">Este cliente tem prazo de {credit} dias. Se combinaram pagar a prazo, mude aqui.</Banner>
          <div className={s.noticeActions}>
            <Button size="s" variant="secondary" disabled={busy} onClick={() => run(() => setOrderPayment(order.id, 'on_account'))}>
              Marcar como a prazo
            </Button>
          </div>
        </div>
      )}

      <div className={s.body}>
        <section className={s.card} aria-labelledby="h-itens">
          <header className={s.cardHead}>
            <h3 id="h-itens">Itens</h3>
            {order.status === 'separating' && <span className={s.progress}>{checked} de {order.items.length} conferidos</span>}
          </header>
          <table className={s.table}>
            <thead>
              <tr>
                {order.status === 'separating' && <th className={s.colCheck}><span className="sr-only">Conferido</span></th>}
                <th>Item</th>
                <th>Quantidade</th>
                <th>Lote</th>
                <th className={s.num}>Valor</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((it, i) => (
                <tr key={`${it.productId}-${i}`}>
                  {order.status === 'separating' && (
                    <td className={s.colCheck}>
                      <input type="checkbox" aria-label={`Conferir ${it.name}`} checked={order.checked[i]} onChange={() => toggleChecked(order.id, i)} />
                    </td>
                  )}
                  <td className={s.itemName}>{it.name}</td>
                  <td>{it.qtyLabel}</td>
                  <td className={s.lot}>{it.lot ? `${it.lot}${it.lotExpiry ? ` · vence ${shortDate(it.lotExpiry)}` : ''}` : '—'}</td>
                  <td className={s.num}>{formatCents(it.quantity * it.unitPriceCents)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={order.status === 'separating' ? 4 : 3} className={s.sumLabel}>Subtotal</td>
                <td className={s.num}>{formatCents(staffSubtotal(order))}</td>
              </tr>
              <tr>
                <td colSpan={order.status === 'separating' ? 4 : 3} className={s.sumLabel}>{delivery ? 'Entrega' : 'Retirada na loja'}</td>
                <td className={s.num}>{order.feeCents ? formatCents(order.feeCents) : 'Grátis'}</td>
              </tr>
              <tr className={s.total}>
                <td colSpan={order.status === 'separating' ? 4 : 3} className={s.sumLabel}>Total</td>
                <td className={s.num}>{formatCents(staffTotal(order))}</td>
              </tr>
            </tfoot>
          </table>
        </section>

        <div className={s.side}>
          <section className={s.card} aria-labelledby="h-cliente">
            <header className={s.cardHead}>
              <h3 id="h-cliente">Cliente</h3>
            </header>
            <b>{order.customer.name}</b>
            <span className={s.muted}>{order.customer.phone}</span>
            <span className={s.muted}>
              Cliente desde {fullDate(order.customer.since).slice(3)} · {order.customer.orderCount} {order.customer.orderCount === 1 ? 'pedido' : 'pedidos'}
            </span>
            <a className={s.wa} href={`https://wa.me/${whatsappDigits(order.customer.phone)}`} target="_blank" rel="noopener noreferrer">
              Abrir conversa no WhatsApp
            </a>
          </section>

          <section className={s.card} aria-labelledby="h-entrega">
            <header className={s.cardHead}>
              <h3 id="h-entrega">{delivery ? 'Entrega' : 'Retirada'}</h3>
            </header>
            <b>{order.address ? order.address.line1 : 'Retirada na loja'}</b>
            <span className={s.muted}>
              {order.address ? `${order.address.line2} · ` : ''}
              {order.windowLabel}
            </span>
            {order.courierName && <span className={s.muted}>Entregador: {order.courierName}</span>}
          </section>

          <section className={s.card} aria-labelledby="h-pag">
            <header className={s.cardHead}>
              <h3 id="h-pag">Pagamento</h3>
            </header>
            <PaymentStatus order={order} busy={busy} onReceive={() => setReceiving('only')} onUndo={() => run(() => undoReceive(order.id))} />
          </section>
        </div>
      </div>
      <ReceberPedido order={order} open={receiving !== null} onClose={() => setReceiving(null)} then={receiving === 'pickup' ? () => completePickup(order.id) : undefined} thenLabel="entregar" />
    </div>
  )
}
