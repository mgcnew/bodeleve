// Ações da fila de pedidos. Com o Supabase, chamam as funções do banco (que confirmam, baixam o
// estoque pelo lote e avisam o cliente); sem ele, mudam o estado local de exemplo.
import { supabase } from '@/lib/supabase'
import { setStatus, staffOrdersStore } from './orders'
import { dueCents, hasFiado, receivedCents, staffTotal, type OrderPayMethod } from '@/domain/staffOrder'
import { daysFromToday } from '@/domain/dates'
import { customersStore } from './people'
import { entriesStore, ledgerStore, newId } from './backoffice'
import { refreshFinance } from './financeRemote'
import { refreshCustomers } from './peopleRemote'
import { remoteAccept, remoteCompletePickup, remoteMarkReady, remoteReceive, remoteSetPayment, remoteUndoReady, remoteUndoReceive } from './ordersRemote'

const find = (id: string) => staffOrdersStore.get().find((o) => o.id === id)

export async function acceptOrder(id: string) {
  if (supabase) return remoteAccept(id)
  const o = find(id)
  if (o?.onAccount && !creditDaysOf(o)) throw new Error('no_credit')
  setStatus(id, 'separating')
}

export async function markOrderReady(id: string) {
  if (supabase) {
    const o = find(id)
    const ids = (o?.itemIds ?? []).filter((_, i) => o?.checked[i])
    return remoteMarkReady(id, ids)
  }
  setStatus(id, 'ready')
}

export async function undoOrderReady(id: string) {
  if (supabase) return remoteUndoReady(id)
  setStatus(id, 'separating')
}

const digits = (s: string) => s.replace(/\D/g, '')

/** Prazo em dias do cliente do pedido (pelo celular), ou null */
export function creditDaysOf(order: { customer: { phone: string } }) {
  return customersStore.get().find((c) => digits(c.phone) === digits(order.customer.phone))?.creditDays ?? null
}

export async function completePickup(id: string) {
  if (supabase) {
    await remoteCompletePickup(id)
    return void Promise.all([refreshFinance(), refreshCustomers()])
  }
  const o = find(id)
  if (!o) return
  // pedido a prazo sem recebimento registrado: a retirada gera a conta a receber do cliente, como antes
  if (o.onAccount && !o.payments?.length) {
    const days = creditDaysOf(o)
    if (!days) throw new Error('no_credit')
    addFiado(o.number, o.customer.name, staffTotal(o), days)
    staffOrdersStore.set((all) => all.map((x) => (x.id === id ? { ...x, payments: [{ method: 'on_account', cents: staffTotal(o) }] } : x)))
  }
  const now = find(id)!
  patchPaid(id, dueCents(now) === 0 && !hasFiado(now))
  setStatus(id, 'delivered')
}

function addFiado(number: string, name: string, cents: number, days: number) {
  entriesStore.set((all) => [
    { id: newId('fe'), direction: 'receivable', description: `Pedido ${number} · fiado`, counterpart: name, categoryId: 'vendas', amountCents: cents, dueDate: daysFromToday(days), paidAt: null, paidAmountCents: 0, accountId: null, origin: 'venda', ref: number, recurring: false },
    ...all,
  ])
}

export type ReceiveLine = { method: OrderPayMethod; cents: number; receivedCents?: number }

/**
 * D29 — recebe o pedido, em uma ou mais formas e em partes. Dinheiro entra no caixa, Pix no banco,
 * cartão fica registrado no pedido (como no balcão) e fiado vira conta a receber do cliente.
 */
export async function receiveOrder(id: string, lines: ReceiveLine[]) {
  if (supabase) {
    await remoteReceive(id, lines.map((l) => ({ method: l.method, cents: l.cents, ...(l.receivedCents ? { received_cents: l.receivedCents } : {}) })))
    return void Promise.all([refreshFinance(), refreshCustomers()])
  }
  const o = find(id)
  if (!o) throw new Error('not_found')
  const sum = lines.reduce((n, l) => n + l.cents, 0)
  if (receivedCents(o) + sum > staffTotal(o)) throw new Error('over_total')
  const fiado = lines.filter((l) => l.method === 'on_account').reduce((n, l) => n + l.cents, 0)
  if (fiado > 0) {
    const days = creditDaysOf(o)
    if (!days) throw new Error('no_credit')
    addFiado(o.number, o.customer.name, fiado, days)
  }
  const into = (method: OrderPayMethod, accountId: string, label: string) => {
    const cents = lines.filter((l) => l.method === method).reduce((n, l) => n + l.cents, 0)
    if (cents > 0) ledgerStore.set((l) => [{ id: newId('lx'), at: new Date().toISOString(), title: `Pedido ${o.number} · ${label}`, sub: 'Loja', accountId, amountCents: cents, kind: 'in', entryId: null }, ...l])
  }
  into('cash', 'caixa', 'dinheiro')
  into('pix', 'banco', 'Pix')
  const payments = [...(o.payments ?? []), ...lines.map((l) => ({ method: l.method, cents: l.cents }))]
  const next = { ...o, payments }
  staffOrdersStore.set((all) => all.map((x) => (x.id === id ? { ...next, paid: dueCents(next) === 0 && !hasFiado(next) } : x)))
}

/** Desfaz os recebimentos do pedido: estorna caixa e banco e apaga o fiado ainda não recebido */
export async function undoReceive(id: string) {
  if (supabase) {
    await remoteUndoReceive(id)
    return void Promise.all([refreshFinance(), refreshCustomers()])
  }
  const o = find(id)
  if (!o?.payments?.length) throw new Error('nothing_to_undo')
  const fiado = entriesStore.get().filter((e) => e.ref === o.number && e.direction === 'receivable')
  if (fiado.some((e) => e.paidAmountCents > 0)) throw new Error('cannot_reverse')
  entriesStore.set((all) => all.filter((e) => !fiado.includes(e)))
  ledgerStore.set((l) => l.filter((t) => !t.title.startsWith(`Pedido ${o.number} · `)))
  staffOrdersStore.set((all) => all.map((x) => (x.id === id ? { ...x, payments: [], paid: false } : x)))
}

function patchPaid(id: string, paid: boolean) {
  staffOrdersStore.set((all) => all.map((x) => (x.id === id ? { ...x, paid } : x)))
}

/** O dono muda o pagamento do pedido: "a prazo" (só se o cliente tem prazo) ou "na retirada" */
export async function setOrderPayment(id: string, method: 'on_pickup' | 'on_account') {
  if (supabase) return remoteSetPayment(id, method)
  const o = find(id)
  if (method === 'on_account' && o && !creditDaysOf(o)) throw new Error('no_credit')
  staffOrdersStore.set((all) => all.map((x) => (x.id === id ? { ...x, onAccount: method === 'on_account', paymentLabel: method === 'on_account' ? 'A prazo' : 'Pagar na retirada' } : x)))
}

/** Mensagem para o que o banco recusa (`raise exception`) */
export function actionErrorMessage(e: unknown) {
  const msg = String((e as { message?: string })?.message ?? '')
  if (msg.includes('no_credit')) return 'Este cliente não tem prazo cadastrado. Cadastre o prazo na tela do cliente ou mude o pagamento para "na retirada".'
  if (msg.includes('over_total')) return 'O valor passa do que falta receber. Confira os valores.'
  if (msg.includes('cannot_reverse')) return 'Parte do fiado deste pedido já foi recebida. Desfaça esse recebimento em Financeiro > Contas antes.'
  if (msg.includes('nothing_to_undo')) return 'Este pedido não tem recebimento para desfazer.'
  if (msg.includes('invalid_payment')) return 'Confira as formas e os valores do pagamento.'
  if (msg.includes('items_not_checked')) return 'Confira todos os itens antes de marcar como pronto.'
  if (msg.includes('invalid_transition')) return 'Este pedido já mudou de situação. A tela foi atualizada.'
  if (msg.includes('out_of_stock') || msg.includes('insufficient')) return 'Falta estoque para separar este pedido. Confira o estoque e tente de novo.'
  if (msg.includes('forbidden') || msg.includes('not_allowed') || msg.includes('permission')) return 'Seu papel não permite esta ação.'
  return 'Não foi possível concluir. Nada foi alterado. Tente de novo.'
}
