import { Pagination, usePagination } from '@/components/Pagination'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Tag } from '@/components/Badges'
import { Button, ButtonLink } from '@/components/Button'
import { Box } from '@/components/Card'
import { Banner, EmptyState } from '@/components/Feedback'
import { formatCents } from '@/domain/money'
import { entriesStore } from '@/services/gestao/backoffice'
import { courierSettlements, settleEntry } from '@/services/gestao/finance'
import { financeErrorMessage } from '@/services/gestao/financeRemote'
import { FilterChips } from '@/components/Field'
import { hourMinute, minutesAgo } from '@/domain/dates'
import type { StaffOrder } from '@/domain/staffOrder'
import { staffOrdersStore } from '@/services/gestao/orders'
import { couriersStore } from '@/services/gestao/people'
import o from '@/styles/ops.module.css'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { Bar, ListRow } from '../../../shared/OpsBits'

type Tab = 'out' | 'route' | 'done'

const deliveries = (orders: StaffOrder[]) => orders.filter((x) => x.fulfillment === 'delivery')

function DeliveryCard({ x }: { x: StaffOrder }) {
  const place = [x.address?.line2, x.distanceKm ? `${x.distanceKm.toLocaleString('pt-BR')} km` : null].filter(Boolean).join(' · ')
  const line =
    x.status === 'ready'
      ? `Pronto há ${minutesAgo(x.createdAt)} min · ${place}${x.deliveryNote ? ` · ${x.deliveryNote}` : ''}`
      : x.status === 'en_route'
        ? `${x.courierName ?? 'Entregador'} (próprio) · saiu ${hourMinute(x.createdAt)}`
        : x.status === 'delivered'
          ? `${x.courierName ?? 'Parceiro'} · entregue ${hourMinute(x.createdAt)}`
          : `${x.status === 'new' ? 'Novo' : 'Em separação'} · ${place}`
  const tag = x.status === 'ready' ? <Tag tone="success">Pronto</Tag> : x.status === 'en_route' ? <Tag tone="info">Em rota</Tag> : x.status === 'delivered' ? <Tag tone="success">Entregue</Tag> : <Tag tone="warning">Em preparo</Tag>
  const inner = (
    <>
      <span className={o.cardHead}>
        <b>
          #{x.number} · {x.customer.name}
        </b>
        {tag}
      </span>
      <span className={`${o.muted} ${o.num}`}>{line}</span>
    </>
  )
  return x.status === 'ready' ? (
    <Link to={`/gestao/entregas/atribuir/${x.id}`} className={o.card} style={{ gap: 4 }}>
      {inner}
    </Link>
  ) : (
    <Link to={`/gestao/pedidos/${x.id}`} className={o.card} style={{ gap: 4 }}>
      {inner}
    </Link>
  )
}

/** D30 — dinheiro de entrega que está com cada entregador; ao receber, entra no caixa */
export function Acertos() {
  const groups = courierSettlements(entriesStore.useStore())
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string }>()
  if (groups.length === 0 && !msg) return null
  const receive = async (g: (typeof groups)[number]) => {
    setBusy(g.courier)
    setMsg(undefined)
    try {
      for (const e of g.entries) await settleEntry({ entryId: e.id, amountCents: e.amountCents - e.paidAmountCents, extraCents: 0, at: new Date().toISOString(), accountId: 'caixa', method: 'Dinheiro' })
      setMsg({ tone: 'success', text: `Acerto de ${g.courier} recebido: ${formatCents(g.cents)} entraram no caixa.` })
    } catch (e) {
      setMsg({ tone: 'error', text: financeErrorMessage(e) })
    } finally {
      setBusy(null)
    }
  }
  return (
    <section className={o.section}>
      <h2 className={o.h2}>Acerto dos entregadores</h2>
      {msg && <Banner tone={msg.tone}>{msg.text}</Banner>}
      {groups.map((g) => (
        <div key={g.courier} className={o.card} style={{ gap: 8 }}>
          <div className={o.cardHead}>
            <b>{g.courier}</b>
            <b className={o.num}>{formatCents(g.cents)}</b>
          </div>
          <span className={`${o.small} ${o.num}`}>
            Dinheiro de {g.entries.length} {g.entries.length === 1 ? 'entrega' : 'entregas'}: {g.entries.map((e) => `#${e.ref}`).join(', ')}
          </span>
          <Button variant="secondary" disabled={busy !== null} onClick={() => void receive(g)}>
            Receber {formatCents(g.cents)} no caixa
          </Button>
        </div>
      ))}
    </section>
  )
}

export function Entregas() {
  const orders = deliveries(staffOrdersStore.useStore())
  const couriers = couriersStore.useStore()
  const [tab, setTab] = useState<Tab>('out')
  const groups: Record<Tab, StaffOrder[]> = {
    out: orders.filter((x) => ['new', 'separating', 'ready'].includes(x.status)),
    route: orders.filter((x) => x.status === 'en_route'),
    done: orders.filter((x) => x.status === 'delivered'),
  }
  const visible = groups[tab]

  const pg = usePagination(visible, tab)
  const desk = useMediaQuery('(min-width: 1024px)')
  const couriersSection = (
    <>
      <Acertos />
      <section className={o.section}>
        <h2 className={o.h2}>Entregadores</h2>
        <Box>
          {couriers.map((c) => (
            <ListRow
              key={c.id}
              title={c.name}
              sub={`${c.kind === 'own' ? 'Próprio' : 'Avulsos'} · ${c.note}`}
              end={
                c.status === 'en_route' ? (
                  <Tag tone="info">Em rota</Tag>
                ) : c.status === 'available' ? (
                  <Tag tone="success">Disponível</Tag>
                ) : c.status === 'offline' ? (
                  <Tag tone="warning">Indisponível</Tag>
                ) : (
                  <span
                    style={{
                      padding: '4px 10px',
                      borderRadius: 8,
                      background: 'var(--fundo-suave)',
                      border: '1px solid var(--linha)',
                      font: '600 13px/18px var(--fonte-texto)',
                    }}
                  >
                    {c.note.split(' com')[0]} online
                  </span>
                )
              }
            />
          ))}
        </Box>
      </section>
    </>
  )
  const columns: { key: Tab; title: string }[] = [
    { key: 'out', title: 'Para sair' },
    { key: 'route', title: 'Em rota' },
    { key: 'done', title: 'Entregues' },
  ]
  return (
    <div className={o.screen}>
      <Bar
        title="Entregas"
        back="/gestao/mais"
        action={
          <ButtonLink to="/gestao/entregas/entregadores" variant="secondary">
            Cadastro de entregadores
          </ButtonLink>
        }
      />
      {desk ? (
        <main className={`${o.main} ${o.mainTop}`}>
          <div className={o.split}>
            <div className={o.board}>
              {columns.map((c) => (
                <section key={c.key} className={o.boardCol} aria-label={c.title}>
                  <h2 className={o.boardHead}>
                    {c.title}
                    <span className={o.secondary}>{groups[c.key].length}</span>
                  </h2>
                  {groups[c.key].length === 0 ? <p className={o.boardEmpty}>Nenhuma entrega aqui.</p> : groups[c.key].map((x) => <DeliveryCard key={x.id} x={x} />)}
                </section>
              ))}
            </div>
            <div className={o.splitSide}>{couriersSection}</div>
          </div>
        </main>
      ) : (
        <main className={`${o.main} ${o.mainTop} ${o.narrow}`}>
          <FilterChips
            label="Filtrar entregas"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'out', label: `Para sair · ${groups.out.length}` },
              { value: 'route', label: `Em rota · ${groups.route.length}` },
              { value: 'done', label: `Entregues · ${groups.done.length}` },
            ]}
          />
          <ButtonLink to="/gestao/entregas/entregadores" variant="secondary" block className={o.hideDesk}>
            Cadastro de entregadores
          </ButtonLink>
          {visible.length === 0 ? (
            <EmptyState icon="entregas" title="Nenhuma entrega aqui" text="Pedidos com entrega aparecem nesta lista conforme avançam." />
          ) : (
            <div className={o.list}>
              {pg.items.map((x) => (
                <DeliveryCard key={x.id} x={x} />
              ))}
            </div>
          )}
          <Pagination {...pg} />
          {couriersSection}
        </main>
      )}
    </div>
  )
}
