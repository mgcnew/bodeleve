import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Tag } from '@/components/Badges'
import { Button, ButtonLink } from '@/components/Button'
import { Banner } from '@/components/Feedback'
import { Icon, type IconName } from '@/components/Icon'
import { daysUntil, greeting, hourMinute, longNow, minutesAgo, shortDate } from '@/domain/dates'
import { formatCents } from '@/domain/money'
import { staffStatusLabels, staffTotal, type StaffOrder } from '@/domain/staffOrder'
import { entriesStore } from '@/services/gestao/backoffice'
import { debtors, openEntries, overdueDays, remaining } from '@/services/gestao/finance'
import { staffOrdersStore } from '@/services/gestao/orders'
import { acceptOrder, actionErrorMessage, completePickup, creditDaysOf } from '@/services/gestao/orderActions'
import { customersStore } from '@/services/gestao/people'
import { productionStore } from '@/services/gestao/backoffice'
import { useSalesReport } from '@/services/gestao/reports'
import { sessionStore } from '@/services/gestao/session'
import { useStockRows } from './estoque/Estoque'
import { orderTag } from './Pedidos'
import { toneColors } from '../../shared/OpsBits'
import { WeekChart } from '../components/WeekChart'
import s from './InicioDesktop.module.css'

type Todo = { id: string; icon: IconName; tone: 'info' | 'success' | 'warning' | 'error'; title: string; sub: string; to: string; weight: number }

const names = (l: string[], n: number) => (l.length > n ? `${l.slice(0, n).join(', ')} e mais ${l.length - n}` : l.join(', '))

/**
 * Início no computador: uma faixa de números no topo e três colunas de trabalho —
 * pedidos para andar (com botão na própria linha), pendências do dia e vendas dos últimos 7 dias.
 */
export function InicioDesktop() {
  const session = sessionStore.useStore()
  const orders = staffOrdersStore.useStore()
  const entries = entriesStore.useStore()
  const customers = customersStore.useStore()
  const rows = useStockRows()
  const producing = productionStore.useStore().filter((p) => p.status === 'in_progress')
  const report = useSalesReport()
  const [busy, setBusy] = useState<string>()
  const [problem, setProblem] = useState<string>()

  const queue = orders
    .filter((x) => x.status === 'new' || x.status === 'separating' || x.status === 'ready')
    .sort((a, b) => ({ new: 0, separating: 1, ready: 2 })[a.status as 'new'] - ({ new: 0, separating: 1, ready: 2 })[b.status as 'new'] || a.createdAt.localeCompare(b.createdAt))
  const fresh = queue.filter((x) => x.status === 'new')
  const preparing = queue.filter((x) => x.status === 'separating')

  const payables = openEntries(entries, 'payable')
  const overdue = payables.filter((e) => overdueDays(e) > 0)
  const dueToday = payables.filter((e) => daysUntil(e.dueDate) === 0)
  const sum = (l: typeof payables) => l.reduce((n, e) => n + remaining(e), 0)
  const receivableWeek = openEntries(entries, 'receivable').filter((e) => daysUntil(e.dueDate) <= 7)
  const owing = debtors(entries, customers)
  const owingTotal = owing.reduce((n, d) => n + d.cents, 0)
  const owingLate = owing.reduce((n, d) => n + d.lateCents, 0)
  const low = rows.filter((r) => r.low)
  const expiring = rows.filter((r) => r.expiring.length > 0)

  // pendências em uma lista só, da mais urgente para a menos
  const todos: Todo[] = [
    ...overdue.map((e) => ({
      id: e.id,
      icon: 'alerta' as const,
      tone: 'error' as const,
      title: `${e.description} atrasado`,
      sub: `Venceu há ${overdueDays(e)} ${overdueDays(e) === 1 ? 'dia' : 'dias'} · ${formatCents(remaining(e))}`,
      to: `/gestao/financeiro/contas/${e.id}`,
      weight: 0,
    })),
    ...(dueToday.length > 0
      ? [{ id: 'hoje', icon: 'financeiro' as const, tone: 'warning' as const, title: dueToday.length === 1 ? '1 conta vence hoje' : `${dueToday.length} contas vencem hoje`, sub: `${formatCents(sum(dueToday))} · ${dueToday.map((e) => e.counterpart).join(' e ')}`, to: '/gestao/financeiro/contas', weight: 1 }]
      : []),
    ...(expiring.length > 0
      ? [{ id: 'lotes', icon: 'validade' as const, tone: 'warning' as const, title: (() => { const n = expiring.reduce((a, r) => a + r.expiring.length, 0); return n === 1 ? '1 lote vence em até 7 dias' : `${n} lotes vencem em até 7 dias` })(), sub: names(expiring.map((r) => r.item.name.replace(/ \d+ ?(g|ml)$/, '')), 3), to: '/gestao/estoque', weight: 2 }]
      : []),
    ...(low.length > 0
      ? [{ id: 'baixo', icon: 'estoque' as const, tone: 'warning' as const, title: `${low.length} ${low.length === 1 ? 'item com' : 'itens com'} estoque baixo`, sub: names(low.map((r) => r.item.name.replace(/ \d+ ?(g|ml)$/, '')), 3), to: '/gestao/estoque', weight: 3 }]
      : []),
  ].sort((a, b) => a.weight - b.weight)

  // próximos vencimentos (a pagar e a receber) dos próximos 7 dias, do mais perto para o mais longe
  const upcoming = [...openEntries(entries, 'payable'), ...openEntries(entries, 'receivable')]
    .filter((e) => daysUntil(e.dueDate) <= 7)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 6)

  const t = report.today
  const yesterday = report.yesterdaySameTime
  const delta = yesterday > 0 ? Math.round(((t.total - yesterday) / yesterday) * 100) : null

  const run = async (id: string, action: () => Promise<void>) => {
    setBusy(id)
    setProblem(undefined)
    try {
      await action()
    } catch (e) {
      setProblem(actionErrorMessage(e))
    } finally {
      setBusy(undefined)
    }
  }

  const creditOf = (x: StaffOrder) => customers.find((c) => c.phone.replace(/\D/g, '') === x.customer.phone.replace(/\D/g, ''))?.creditDays ?? creditDaysOf(x)

  const action = (x: StaffOrder) => {
    if (x.status === 'new') {
      const blocked = !!x.onAccount && !creditOf(x)
      return (
        <Button size="s" loading={busy === x.id} disabled={!!busy || blocked} onClick={() => run(x.id, () => acceptOrder(x.id))} title={blocked ? 'Pediu a prazo, mas o cliente não tem prazo cadastrado' : undefined}>
          Aceitar
        </Button>
      )
    }
    if (x.status === 'ready' && x.fulfillment === 'pickup') {
      return (
        <Button size="s" variant="secondary" loading={busy === x.id} disabled={!!busy} onClick={() => run(x.id, () => completePickup(x.id))}>
          Cliente retirou
        </Button>
      )
    }
    return (
      <ButtonLink to={x.status === 'ready' ? `/gestao/entregas/atribuir/${x.id}` : `/gestao/pedidos/${x.id}`} size="s" variant="secondary">
        {x.status === 'separating' ? 'Conferir' : 'Atribuir'}
      </ButtonLink>
    )
  }

  return (
    <div className={s.page}>
      <header className={s.head}>
        <div>
          <h1 className={s.title}>
            {greeting()}
            {session?.name ? `, ${session.name.split(' ')[0]}` : ''}
          </h1>
          <p className={s.date}>{longNow()}</p>
        </div>
        <div className={s.headActions}>
          <ButtonLink to="/pdv" variant="secondary" size="s">
            <Icon name="caixa" size={18} />
            Abrir o PDV
          </ButtonLink>
          <ButtonLink to="/gestao/compras/nova" size="s">
            <Icon name="adicionar" size={18} />
            Nova compra
          </ButtonLink>
        </div>
      </header>

      {/* faixa de números: o que mudou desde ontem, em uma linha */}
      <section className={s.stats} aria-label="Resumo do dia">
        <Link to="/gestao/relatorios" className={s.stat}>
          <span className={s.statLabel}>Vendas de hoje</span>
          <span className={s.statValue}>{formatCents(t.total)}</span>
          <span className={s.statSub}>
            {t.count} {t.count === 1 ? 'venda' : 'vendas'}
            {delta !== null && (
              <b className={delta >= 0 ? s.up : s.down}>
                {' '}
                {delta >= 0 ? '↑' : '↓'} {Math.abs(delta)}% vs ontem
              </b>
            )}
          </span>
        </Link>
        <Link to="/gestao/pedidos" className={s.stat}>
          <span className={s.statLabel}>Pedidos em aberto</span>
          <span className={s.statValue}>{fresh.length + preparing.length}</span>
          <span className={s.statSub}>
            {fresh.length} novos · {preparing.length} em preparo
            {producing.length > 0 ? ` · ${producing.length} em produção` : ''}
          </span>
        </Link>
        <Link to="/gestao/financeiro/contas" className={s.stat}>
          <span className={s.statLabel}>A pagar hoje</span>
          <span className={`${s.statValue} ${dueToday.length + overdue.length > 0 ? s.alert : ''}`}>{formatCents(sum(dueToday))}</span>
          <span className={s.statSub}>
            {dueToday.length} {dueToday.length === 1 ? 'conta' : 'contas'}
            {overdue.length > 0 ? ` · ${overdue.length} atrasada${overdue.length > 1 ? 's' : ''}` : ''}
          </span>
        </Link>
        <Link to="/gestao/financeiro/contas" className={s.stat}>
          <span className={s.statLabel}>A receber na semana</span>
          <span className={`${s.statValue} ${s.good}`}>{formatCents(sum(receivableWeek))}</span>
          <span className={s.statSub}>cartões e prazo</span>
        </Link>
      </section>

      <div className={s.grid}>
        <section className={`${s.panel} ${s.queue}`} aria-labelledby="h-fila">
          <header className={s.panelHead}>
            <h2 id="h-fila">Pedidos</h2>
            <Link to="/gestao/pedidos">Ver todos</Link>
          </header>
          {problem && <Banner tone="error">{problem}</Banner>}
          {queue.length === 0 ? (
            <p className={s.empty}>Nenhum pedido esperando. Quando chegar um da loja, ele aparece aqui na hora.</p>
          ) : (
            <ul className={s.rows}>
              {queue.map((x) => {
                const tag = orderTag[x.status]
                return (
                  <li key={x.id} className={s.order}>
                    <Link to={`/gestao/pedidos/${x.id}`} className={s.orderMain}>
                      <span className={s.orderTop}>
                        <b>#{x.number}</b>
                        <span className={s.orderName}>{x.customer.name}</span>
                        {x.onAccount && <Tag tone="info">A prazo</Tag>}
                      </span>
                      <span className={s.orderMeta}>
                        {x.fulfillment === 'delivery' ? 'Entrega' : 'Retirada'} · {x.items.length} {x.items.length === 1 ? 'item' : 'itens'} ·{' '}
                        {x.status === 'new' ? `há ${minutesAgo(x.createdAt)} min` : hourMinute(x.createdAt)}
                        {x.status !== 'new' && <Tag tone={tag.tone}>{staffStatusLabels[x.status]}</Tag>}
                      </span>
                    </Link>
                    <span className={s.orderTotal}>{formatCents(staffTotal(x))}</span>
                    <span className={s.orderAction}>{action(x)}</span>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className={`${s.panel} ${s.todos}`} aria-labelledby="h-acao">
          <header className={s.panelHead}>
            <h2 id="h-acao">Pede ação hoje</h2>
            <span className={s.count}>{todos.length}</span>
          </header>
          {todos.length === 0 ? (
            <p className={s.empty}>Nada pede ação agora.</p>
          ) : (
            <ul className={s.rows}>
              {todos.map((x) => (
                <li key={x.id}>
                  <Link to={x.to} className={s.todo}>
                    <span aria-hidden="true" className={s.todoIcon} style={{ background: toneColors[x.tone].bg, color: toneColors[x.tone].fg }}>
                      <Icon name={x.icon} size={18} />
                    </span>
                    <span className={s.todoText}>
                      <b>{x.title}</b>
                      <span>{x.sub}</span>
                    </span>
                    <Icon name="avancar" size={16} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={`${s.panel} ${s.due}`} aria-labelledby="h-venc">
          <header className={s.panelHead}>
            <h2 id="h-venc">Próximos vencimentos</h2>
            <Link to="/gestao/financeiro/contas">Ver contas</Link>
          </header>
          {upcoming.length === 0 ? (
            <p className={s.empty}>Nenhuma conta vence nos próximos 7 dias.</p>
          ) : (
            <ul className={s.rows}>
              {upcoming.map((e) => {
                const late = overdueDays(e) > 0
                const today = daysUntil(e.dueDate) === 0
                return (
                  <li key={e.id}>
                    <Link to={`/gestao/financeiro/contas/${e.id}`} className={s.dueRow}>
                      <span className={`${s.dueDate} ${late ? s.down : ''}`}>{late ? 'atrasada' : today ? 'hoje' : shortDate(e.dueDate)}</span>
                      <span className={s.dueText}>
                        <b>{e.description}</b>
                        {e.counterpart && !e.description.includes(e.counterpart) && <span>{e.counterpart}</span>}
                      </span>
                      <span className={e.direction === 'receivable' ? s.up : s.down}>
                        {e.direction === 'receivable' ? '+' : '−'} {formatCents(remaining(e))}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        {/* D31 — fiado: quem deve, quanto e se está no prazo */}
        <section className={`${s.panel} ${s.fiado}`} aria-labelledby="h-fiado">
          <header className={s.panelHead}>
            <h2 id="h-fiado">Fiado</h2>
            <Link to="/gestao/financeiro">Quem deve</Link>
          </header>
          {owing.length === 0 ? (
            <p className={s.empty}>Ninguém deve no fiado agora.</p>
          ) : (
            <>
              <p className={s.fiadoSum}>
                <b>{formatCents(owingTotal)}</b> a receber · <span className={s.up}>{formatCents(owingTotal - owingLate)} no prazo</span>
                {owingLate > 0 && (
                  <>
                    {' · '}
                    <span className={s.down}>{formatCents(owingLate)} atrasado</span>
                  </>
                )}
              </p>
              <ul className={s.rows}>
                {owing.slice(0, 6).map((d) => (
                  <li key={d.key}>
                    <Link to={d.customerId ? `/gestao/clientes/${d.customerId}` : '/gestao/financeiro/contas'} className={s.dueRow}>
                      <span className={`${s.dueDate} ${d.late > 0 ? s.down : ''}`}>{d.late > 0 ? `${d.late} ${d.late === 1 ? 'dia' : 'dias'}` : shortDate(d.nextDue)}</span>
                      <span className={s.dueText}>
                        <b>{d.name}</b>
                        <span>{d.late > 0 ? 'atrasado' : 'no prazo'} · {d.count} {d.count === 1 ? 'conta' : 'contas'}</span>
                      </span>
                      <span className={d.late > 0 ? s.down : undefined}>{formatCents(d.cents)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              {owing.length > 6 && <Link to="/gestao/financeiro" className={s.more}>e mais {owing.length - 6}</Link>}
            </>
          )}
        </section>

        <section className={`${s.panel} ${s.sales}`} aria-labelledby="h-vendas">
          <header className={s.panelHead}>
            <h2 id="h-vendas">Vendas · 7 dias</h2>
            <Link to="/gestao/relatorios/vendas">Relatório</Link>
          </header>
          <WeekChart days={report.days} />
          <div className={s.split} role="group" aria-label="Vendas de hoje por canal">
            <div className={s.splitBar} aria-hidden="true">
              <span style={{ flexGrow: Math.max(t.counter.total, 1) }} className={s.splitA} />
              <span style={{ flexGrow: Math.max(t.online.total, 1) }} className={s.splitB} />
            </div>
            <div className={s.splitLegend}>
              <span>
                <i className={s.dotA} /> Balcão <b>{formatCents(t.counter.total)}</b>
              </span>
              <span>
                <i className={s.dotB} /> Internet <b>{formatCents(t.online.total)}</b>
              </span>
            </div>
          </div>
          <div className={s.quick}>
            <ButtonLink to="/gestao/produtos/novo" variant="secondary" size="s">
              <Icon name="adicionar" size={16} />
              Novo produto
            </ButtonLink>
            <ButtonLink to="/gestao/producao/fichas" variant="secondary" size="s">
              <Icon name="producao" size={16} />
              Nova produção
            </ButtonLink>
            <ButtonLink to="/gestao/estoque/inventario" variant="secondary" size="s">
              <Icon name="confirmar" size={16} />
              Contar estoque
            </ButtonLink>
          </div>
        </section>
      </div>
    </div>
  )
}
