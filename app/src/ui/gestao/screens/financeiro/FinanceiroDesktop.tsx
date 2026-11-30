import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Tag } from '@/components/Badges'
import { Button, ButtonLink } from '@/components/Button'
import { Banner } from '@/components/Feedback'
import { Icon } from '@/components/Icon'
import { daysFromToday, daysUntil, longNow, shortDate } from '@/domain/dates'
import { formatCents } from '@/domain/money'
import { accountsStore, entriesStore, ledgerStore } from '@/services/gestao/backoffice'
import { accountBalance, debtors, forecast, isCourierSettlement, openEntries, overdueDays, remaining, totalBalance } from '@/services/gestao/finance'
import { customersStore } from '@/services/gestao/people'
import i from '../InicioDesktop.module.css'
import { Acertos } from '../relacionamento/Entregas'
import { NovoLancamento } from './NovoLancamento'
import s from './FinanceiroDesktop.module.css'

/** D32 — Financeiro do computador: faixa de números, contas da semana em tabela e, ao lado, quem deve e acertos */
export function FinanceiroDesktop() {
  const accounts = accountsStore.useStore()
  const ledger = ledgerStore.useStore()
  const entries = entriesStore.useStore()
  const customers = customersStore.useStore()
  const [adding, setAdding] = useState(false)
  const [saved, setSaved] = useState<string>()

  const total = totalBalance(accounts, ledger)
  const week = (dir: 'payable' | 'receivable') => openEntries(entries, dir).filter((e) => daysUntil(e.dueDate) <= 7)
  const payWeek = week('payable')
  const recWeek = week('receivable').filter((e) => !isCourierSettlement(e))
  const sum = (l: typeof payWeek) => l.reduce((n, e) => n + remaining(e), 0)
  const late = payWeek.filter((e) => overdueDays(e) > 0)
  const owing = debtors(entries, customers)
  const owingTotal = owing.reduce((n, d) => n + d.cents, 0)
  const owingLate = owing.reduce((n, d) => n + d.lateCents, 0)
  const days = forecast(entries, total)
  const last = days.at(-1)
  // contas da semana: atrasadas primeiro, depois por vencimento
  const rows = [...payWeek, ...recWeek].sort((a, b) => overdueDays(b) - overdueDays(a) || a.dueDate.localeCompare(b.dueDate))

  return (
    <div className={i.page}>
      <header className={i.head}>
        <div>
          <h1 className={i.title}>Financeiro</h1>
          <p className={i.date}>{longNow().split(' · ')[0]}</p>
        </div>
        <div className={i.headActions}>
          <ButtonLink to="/gestao/financeiro/saldo-inicial" variant="quiet" size="s">
            Saldo inicial
          </ButtonLink>
          <ButtonLink to="/gestao/financeiro/contas" variant="secondary" size="s">
            Contas
          </ButtonLink>
          <ButtonLink to="/gestao/financeiro/lancamentos" variant="secondary" size="s">
            Lançamentos
          </ButtonLink>
          <Button size="s" onClick={() => setAdding(true)}>
            <Icon name="adicionar" size={18} />
            Nova entrada ou saída
          </Button>
        </div>
      </header>

      {saved && <Banner tone="success">{saved}</Banner>}

      <section className={`${i.stats} ${s.stats5}`} aria-label="Resumo do financeiro">
        <Link to="/gestao/financeiro/lancamentos" className={i.stat}>
          <span className={i.statLabel}>Saldo agora</span>
          <span className={`${i.statValue} ${total < 0 ? i.down : ''}`}>{formatCents(total)}</span>
          {/* H-G20 — conta no banco e caixa (gaveta) */}
          <span className={i.statSub}>{accounts.map((a) => `${a.name.split(' (')[0]} ${formatCents(accountBalance(a, ledger))}`).join(' · ')}</span>
        </Link>
        <Link to="/gestao/financeiro/contas" className={i.stat}>
          <span className={i.statLabel}>A pagar · 7 dias</span>
          <span className={i.statValue}>{formatCents(sum(payWeek))}</span>
          <span className={`${i.statSub} ${late.length ? i.down : ''}`}>{late.length ? `${late.length} ${late.length === 1 ? 'atrasada' : 'atrasadas'} · ${formatCents(sum(late))}` : `${payWeek.length} ${payWeek.length === 1 ? 'conta' : 'contas'}, nenhuma atrasada`}</span>
        </Link>
        <Link to="/gestao/financeiro/contas" className={i.stat}>
          <span className={i.statLabel}>A receber · 7 dias</span>
          <span className={`${i.statValue} ${i.up}`}>{formatCents(sum(recWeek))}</span>
          <span className={i.statSub}>cartões, prazo e fiado</span>
        </Link>
        <a href="#quem-deve" className={i.stat}>
          <span className={i.statLabel}>Fiado</span>
          <span className={i.statValue}>{formatCents(owingTotal)}</span>
          <span className={`${i.statSub} ${owingLate ? i.down : ''}`}>{owingTotal === 0 ? 'ninguém deve' : owingLate ? `${formatCents(owingLate)} atrasado` : 'tudo no prazo'}</span>
        </a>
        <div className={i.stat}>
          <span className={i.statLabel}>Saldo previsto</span>
          <span className={`${i.statValue} ${last && last.balanceCents < 0 ? i.down : ''}`}>{formatCents(last?.balanceCents ?? total)}</span>
          <span className={i.statSub}>{last ? `em ${last.label || shortDate(daysFromToday(Number(last.day)))}, se tudo for pago e recebido` : 'nada previsto em 7 dias'}</span>
        </div>
      </section>

      <div className={s.grid}>
        <section className={i.panel} aria-labelledby="h-contas">
          <header className={i.panelHead}>
            <h2 id="h-contas">Contas da semana</h2>
            <Link to="/gestao/financeiro/contas">Ver todas</Link>
          </header>
          {rows.length === 0 ? (
            <p className={i.empty}>Nenhuma conta vencida ou vencendo nos próximos 7 dias.</p>
          ) : (
            <>
              <div className={s.head} role="presentation">
                <span>Vencimento</span>
                <span>Conta</span>
                <span>Tipo</span>
                <span className={s.value}>Valor</span>
                <span />
              </div>
              <ul className={i.rows}>
                {rows.map((e) => {
                  const lateDays = overdueDays(e)
                  const pay = e.direction === 'payable'
                  return (
                    <li key={e.id}>
                      <Link to={`/gestao/financeiro/contas/${e.id}`} className={s.row}>
                        <span className={`${s.when} ${lateDays > 0 ? i.down : ''}`}>{lateDays > 0 ? `há ${lateDays} ${lateDays === 1 ? 'dia' : 'dias'}` : daysUntil(e.dueDate) === 0 ? 'hoje' : shortDate(e.dueDate)}</span>
                        <span className={s.what}>
                          <b>{e.description}</b>
                          {e.counterpart && !e.description.includes(e.counterpart) && <span>{e.counterpart}</span>}
                        </span>
                        <span>{lateDays > 0 && pay ? <Tag tone="error">Atrasada</Tag> : pay ? <Tag tone="warning">A pagar</Tag> : <Tag tone="success">A receber</Tag>}</span>
                        <span className={`${s.value} ${pay ? '' : i.up}`}>
                          {pay ? '−' : '+'} {formatCents(remaining(e))}
                        </span>
                        <Icon name="avancar" size={16} />
                      </Link>
                    </li>
                  )
                })}
              </ul>
              <div className={s.foot}>
                <span>
                  Sai <b>{formatCents(sum(payWeek))}</b> · entra <b>{formatCents(sum(recWeek))}</b>
                </span>
                <span>
                  Saldo previsto: <b className={last && last.balanceCents < 0 ? i.down : undefined}>{formatCents(last?.balanceCents ?? total)}</b>
                </span>
              </div>
            </>
          )}
        </section>

        <div className={s.side}>
          <section id="quem-deve" className={i.panel} aria-labelledby="h-fiado">
            <header className={i.panelHead}>
              <h2 id="h-fiado">Quem deve (fiado)</h2>
              <span className={i.count}>{owing.length}</span>
            </header>
            {owing.length === 0 ? (
              <p className={i.empty}>Ninguém deve no fiado agora.</p>
            ) : (
              <ul className={i.rows}>
                {owing.map((d) => (
                  <li key={d.key}>
                    <Link to={d.customerId ? `/gestao/clientes/${d.customerId}` : '/gestao/financeiro/contas'} className={i.dueRow}>
                      <span className={`${i.dueDate} ${d.late > 0 ? i.down : ''}`}>{d.late > 0 ? `${d.late} ${d.late === 1 ? 'dia' : 'dias'}` : shortDate(d.nextDue)}</span>
                      <span className={i.dueText}>
                        <b>{d.name}</b>
                        <span>{d.late > 0 ? 'atrasado' : 'no prazo'}</span>
                      </span>
                      <span className={d.late > 0 ? i.down : undefined}>{formatCents(d.cents)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <Acertos />
        </div>
      </div>

      <NovoLancamento open={adding} onClose={() => setAdding(false)} onSaved={setSaved} />
    </div>
  )
}
