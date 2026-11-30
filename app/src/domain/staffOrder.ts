import type { Cents } from './money'

// H-G4 — pedido online: Novo → Separando (conferência item a item, com lote) → Pronto → Em rota
export type StaffOrderStatus = 'new' | 'separating' | 'ready' | 'en_route' | 'delivered'

export type StaffOrderItem = {
  productId: string
  name: string
  /** "1 un · 500 g" */
  qtyLabel: string
  quantity: number
  unitPriceCents: Cents
  lot: string | null
  lotExpiry: string | null
}

export type StaffOrder = {
  id: string
  number: string
  createdAt: string
  status: StaffOrderStatus
  customer: { id: string; name: string; phone: string; since: string; orderCount: number }
  fulfillment: 'delivery' | 'pickup'
  address: { line1: string; line2: string } | null
  windowLabel: string
  items: StaffOrderItem[]
  /** conferência na separação, na ordem dos itens */
  checked: boolean[]
  feeCents: Cents
  paymentLabel: string
  paid: boolean
  /** pedido que pediu pagamento a prazo (o dono confere se o cliente tem prazo) */
  onAccount?: boolean
  courierName: string | null
  distanceKm?: number
  /** H-E5 — código de 4 números que a cliente informa ao entregador */
  deliveryCode: string
  courierStage?: 'accepted' | 'collected'
  /** ids dos produtos no banco, na mesma ordem de `items` (só com o Supabase ligado) */
  itemIds?: string[]
  /** entrega reservada ou publicada, ainda sem entregador em rota */
  deliveryNote?: string
  /** D29 — pagamentos registrados no pedido (pode ser dividido e em partes) */
  payments?: OrderPayment[]
  /** app do entregador: o que falta cobrar e se a cliente pode ficar no fiado (vem pronto do banco) */
  dueOverride?: Cents
  canFiado?: boolean
}

export type OrderPayMethod = 'cash' | 'pix' | 'debit' | 'credit' | 'on_account'
export type OrderPayment = { method: OrderPayMethod; cents: Cents }

export const payMethodLabels: Record<OrderPayMethod, string> = { cash: 'Dinheiro', pix: 'Pix', debit: 'Cartão de débito', credit: 'Cartão de crédito', on_account: 'Fiado' }

export function receivedCents(o: StaffOrder): Cents {
  return (o.payments ?? []).reduce((n, p) => n + p.cents, 0)
}

/** O que falta receber. Pedido marcado como pago antes do D29, sem pagamento registrado, conta como quitado */
export function dueCents(o: StaffOrder): Cents {
  if (o.dueOverride !== undefined) return o.dueOverride
  if (!o.payments?.length && o.paid) return 0
  return Math.max(0, staffTotal(o) - receivedCents(o))
}

export const hasFiado = (o: StaffOrder) => (o.payments ?? []).some((p) => p.method === 'on_account')

/** "Pix R$ 10,00 + Dinheiro R$ 22,90" */
export function paymentsLine(o: StaffOrder, format: (c: Cents) => string) {
  return (o.payments ?? []).map((p) => `${payMethodLabels[p.method]} ${format(p.cents)}`).join(' + ')
}

export const staffStatusLabels: Record<StaffOrderStatus, string> = {
  new: 'Novo',
  separating: 'Separando',
  ready: 'Pronto',
  en_route: 'Em rota',
  delivered: 'Entregue',
}

export function staffSubtotal(o: StaffOrder): Cents {
  return o.items.reduce((n, i) => n + i.quantity * i.unitPriceCents, 0)
}

export function staffTotal(o: StaffOrder): Cents {
  return staffSubtotal(o) + o.feeCents
}
