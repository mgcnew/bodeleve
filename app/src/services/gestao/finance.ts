import type { Account, FinancialEntry, LedgerTx } from '@/domain/backoffice'
import { daysUntil } from '@/domain/dates'
import { supabase } from '@/lib/supabase'
import { accountsStore, entriesStore, ledgerStore, newId } from './backoffice'
import { remotePay, remoteReceive, remoteRecordManual, remoteUndoPayment } from './financeRemote'

export function accountBalance(account: Account, ledger: LedgerTx[]) {
  return ledger.reduce((n, t) => (t.accountId === account.id ? n + t.amountCents : n), account.openingCents)
}

export function totalBalance(accounts: Account[], ledger: LedgerTx[]) {
  return accounts.reduce((n, a) => n + accountBalance(a, ledger), 0)
}

export const isOpen = (e: FinancialEntry) => !e.paidAt

export function openEntries(entries: FinancialEntry[], direction: FinancialEntry['direction']) {
  return entries.filter((e) => e.direction === direction && isOpen(e)).sort((a, b) => a.dueDate.localeCompare(b.dueDate))
}

/** saldo ainda a pagar ou receber de uma conta */
export const remaining = (e: FinancialEntry) => Math.max(0, e.amountCents - e.paidAmountCents)

export function overdueDays(e: FinancialEntry) {
  return Math.max(0, -daysUntil(e.dueDate))
}

function nextMonth(iso: string) {
  const d = new Date(iso)
  d.setMonth(d.getMonth() + 1)
  return d.toISOString()
}

/** D29 — fiado e vendas a prazo em aberto de um cliente (pelo cliente ligado à conta ou, nos dados de exemplo, pelo nome) */
/** D30 — dinheiro de entrega que ficou com o entregador, até a gestão receber o acerto */
export const COURIER_SETTLEMENT = 'Acerto do entregador'
export const isCourierSettlement = (e: FinancialEntry) => e.kindLabel === COURIER_SETTLEMENT

export function courierSettlements(entries: FinancialEntry[]) {
  const by = new Map<string, { courier: string; cents: number; entries: FinancialEntry[] }>()
  for (const e of openEntries(entries, 'receivable').filter(isCourierSettlement)) {
    const g = by.get(e.counterpart) ?? { courier: e.counterpart, cents: 0, entries: [] }
    g.cents += remaining(e)
    g.entries.push(e)
    by.set(e.counterpart, g)
  }
  return [...by.values()]
}

export type Debtor = { key: string; name: string; customerId: string | null; cents: number; lateCents: number; late: number; nextDue: string; count: number }

/** D31 — quem deve: fiado e vendas a prazo em aberto, somados por cliente; atrasados primeiro */
export function debtors(entries: FinancialEntry[], customers: { id: string; name: string }[]): Debtor[] {
  const by = new Map<string, Debtor>()
  for (const e of openEntries(entries, 'receivable')) {
    if ((e.origin !== 'venda' && e.origin !== 'sale') || e.counterpart === 'Maquininha' || isCourierSettlement(e)) continue
    const key = e.customerId ?? e.counterpart
    const d = by.get(key) ?? { key, name: e.counterpart, customerId: e.customerId ?? customers.find((c) => c.name === e.counterpart)?.id ?? null, cents: 0, lateCents: 0, late: 0, nextDue: e.dueDate, count: 0 }
    d.cents += remaining(e)
    d.count += 1
    if (overdueDays(e) > 0) d.lateCents += remaining(e)
    d.late = Math.max(d.late, overdueDays(e))
    if (e.dueDate < d.nextDue) d.nextDue = e.dueDate
    by.set(key, d)
  }
  return [...by.values()].sort((a, b) => b.late - a.late || b.cents - a.cents)
}

export function customerReceivables(entries: FinancialEntry[], customer: { id: string; name: string }) {
  return openEntries(entries, 'receivable').filter((e) => !isCourierSettlement(e) && (e.customerId ? e.customerId === customer.id : e.counterpart === customer.name))
}

export type Settlement = { entryId: string; previous?: FinancialEntry; ledgerId?: string; nextId?: string | null; remoteTxId?: string; nextRemoteId?: string | null }

/**
 * H-G23 — registra valor, multa e juros, data e origem. Para conta recorrente, a próxima
 * já fica lançada (H-G22). Serve para pagar (sai da conta) e para receber (entra).
 */
export async function settleEntry(input: { entryId: string; amountCents: number; extraCents: number; at: string; accountId: string; method: string }): Promise<Settlement> {
  if (supabase) {
    const open = entriesStore.get().find((x) => x.id === input.entryId)
    if (open?.direction === 'receivable') {
      const r = await remoteReceive(input)
      return { entryId: input.entryId, remoteTxId: r.transaction_id, nextRemoteId: null }
    }
    const r = await remotePay(input)
    return { entryId: input.entryId, remoteTxId: r.transaction_id, nextRemoteId: r.next_entry_id }
  }
  const e = entriesStore.get().find((x) => x.id === input.entryId)
  if (!e) throw new Error('conta não encontrada')
  const total = input.amountCents + input.extraCents
  const pay = e.direction === 'payable'
  const tx: LedgerTx = {
    id: newId('lx'),
    at: input.at,
    title: pay ? `${e.description}${e.counterpart && e.description !== e.counterpart ? ` · ${e.counterpart}` : ''}` : e.description,
    sub: `${accountsStore.get().find((a) => a.id === input.accountId)?.name ?? ''} · ${input.method.toLowerCase()}`,
    accountId: input.accountId,
    amountCents: pay ? -total : total,
    kind: pay ? 'out' : 'in',
    entryId: e.id,
  }
  const next: FinancialEntry | null = e.recurring ? { ...e, id: newId('fe'), dueDate: nextMonth(e.dueDate), paidAt: null, paidAmountCents: 0, accountId: null } : null
  ledgerStore.set((l) => [tx, ...l])
  entriesStore.set((all) => [
    ...(next ? [next] : []),
    ...all.map((x) => (x.id === e.id ? { ...x, paidAt: input.at, paidAmountCents: total, accountId: input.accountId } : x)),
  ])
  return { entryId: e.id, previous: e, ledgerId: tx.id, nextId: next?.id ?? null }
}

export async function undoSettlement(s: Settlement) {
  if (s.remoteTxId) return remoteUndoPayment(s.remoteTxId)
  ledgerStore.set((l) => l.filter((t) => t.id !== s.ledgerId))
  entriesStore.set((all) => all.filter((x) => x.id !== s.nextId).map((x) => (x.id === s.entryId ? s.previous! : x)))
}

export type ManualEntryInput = {
  direction: FinancialEntry['direction']
  description: string
  category: string
  amountCents: number
  /** já pago/recebido: data da baixa; a pagar/receber: vencimento */
  at: string
  paid: boolean
  accountId: string
  method: string
  note: string
}

/** Entrada ou saída lançada à mão (D28): vira conta de origem manual; se já foi paga ou recebida, sai ou entra no saldo agora */
export async function recordManualEntry(input: ManualEntryInput) {
  if (supabase) return remoteRecordManual(input)
  const entry: FinancialEntry = {
    id: newId('fe'),
    direction: input.direction,
    description: input.description.trim(),
    counterpart: input.category,
    categoryId: 'manual',
    amountCents: input.amountCents,
    dueDate: input.at,
    paidAt: null,
    paidAmountCents: 0,
    accountId: null,
    origin: 'manual',
    ref: null,
    recurring: false,
  }
  if (input.paid && input.direction === 'payable') {
    const account = accountsStore.get().find((a) => a.id === input.accountId)
    if (account && accountBalance(account, ledgerStore.get()) < input.amountCents) throw new Error('insufficient_balance')
  }
  entriesStore.set((all) => [...all, entry])
  if (input.paid) await settleEntry({ entryId: entry.id, amountCents: input.amountCents, extraCents: 0, at: input.at, accountId: input.accountId, method: input.method })
}

export type ForecastDay = { day: string; label: string; netCents: number; balanceCents: number; text: string }

/** H-G21 — saldo previsto dia a dia (7 dias) a partir das contas a pagar e a receber */
export function forecast(entries: FinancialEntry[], startBalance: number, days = 7): ForecastDay[] {
  const open = entries.filter(isOpen)
  const buckets = new Map<string, FinancialEntry[]>()
  for (const e of open) {
    const d = Math.max(0, daysUntil(e.dueDate)) // atrasadas contam em "hoje"
    if (d > days) continue
    const key = String(d)
    buckets.set(key, [...(buckets.get(key) ?? []), e])
  }
  let balance = startBalance
  return [...buckets.entries()]
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .map(([d, list]) => {
      const net = list.reduce((n, e) => n + (e.direction === 'receivable' ? remaining(e) : -remaining(e)), 0)
      balance += net
      return {
        day: d,
        label: d === '0' ? 'Hoje' : '',
        netCents: net,
        balanceCents: balance,
        text: list.map((e) => `${e.description}${e.direction === 'payable' && overdueDays(e) > 0 ? ' (atrasado)' : ''}`).join(', '),
      }
    })
}
