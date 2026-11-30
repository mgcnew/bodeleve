// D31 — comprovante de pagamento para mandar ao cliente pelo WhatsApp. O envio automático depende do provedor
// de mensagens (P8); até lá o botão abre o WhatsApp com o texto pronto e quem atende só toca em enviar.
// Usa a formatação do WhatsApp (*negrito*, _itálico_). Não é nota fiscal.
import { formatCents } from '@/domain/money'
import { payMethodLabels, staffSubtotal, staffTotal, type OrderPayMethod, type StaffOrder } from '@/domain/staffOrder'
import { establishmentStore } from './people'
import { hasWhatsapp, whatsappLink } from './purchases'

export type ReceiptPayment = { method: OrderPayMethod | string; cents: number; receivedCents?: number; dueDate?: string }

const LINE = '────────────────'
const PLACEHOLDER = /^\[.*\]$/
const filled = (v?: string) => !!v && !PLACEHOLDER.test(v.trim()) && v.trim() !== ''
const when = (iso: string) => {
  const d = new Date(iso)
  return `${d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
}
const label = (m: string) => payMethodLabels[m as OrderPayMethod] ?? m

export type House = ReturnType<typeof establishmentStore.get>

function header(title: string, house: House) {
  return [`*${(house.name || 'Bodeleve').toUpperCase()}*`, ...(filled(house.legalName) ? [`_${house.legalName}_`] : []), title, LINE]
}

/** Dados da casa no fim: razão social e CNPJ, endereço, contatos; depois o agradecimento editável em Dados da casa */
function footer(house: House, owing: boolean) {
  const name = house.name || 'Bodeleve'
  const id = [filled(house.legalName) ? house.legalName : null, filled(house.cnpj) ? `CNPJ ${house.cnpj}` : null].filter(Boolean).join(' · ')
  const place = [filled(house.address) ? house.address : null, filled(house.city) ? house.city : null].filter(Boolean).join(' · ')
  const contact = [hasWhatsapp(house.whatsapp) ? `WhatsApp ${house.whatsapp}` : null, filled(house.instagram) ? `Instagram ${house.instagram}` : null, filled(house.email) ? house.email : null].filter(Boolean).join(' · ')
  return [
    ...(owing && filled(house.pixKey) ? ['', `Para pagar o que falta, use o Pix: *${house.pixKey}*`] : []),
    LINE,
    `*${name}*`,
    ...[id, place, contact].filter(Boolean).map((l) => `_${l}_`),
    '_Este comprovante não é nota fiscal._',
    '',
    filled(house.receiptThanks) ? house.receiptThanks! : 'Obrigado pela preferência! Volte sempre.',
  ]
}

function paymentLines(payments: ReceiptPayment[]) {
  return payments.map((p) => {
    if (p.method === 'on_account') return `• Fiado: ${formatCents(p.cents)}${p.dueDate ? ` · vence em ${new Date(p.dueDate).toLocaleDateString('pt-BR')}` : ''}`
    const change = p.method === 'cash' && p.receivedCents && p.receivedCents > p.cents ? ` (recebido ${formatCents(p.receivedCents)} · troco ${formatCents(p.receivedCents - p.cents)})` : ''
    return `• ${label(p.method)}: ${formatCents(p.cents)}${change}`
  })
}

/**
 * Comprovante do pedido. `payments` é o que foi pago agora (ou tudo, ao reenviar); `paidBefore` soma o que já
 * tinha entrado antes, para a situação final sair certa.
 */
export function orderReceiptText(order: StaffOrder, payments: ReceiptPayment[], at = new Date().toISOString(), paidBefore = 0, house: House = establishmentStore.get()) {
  const total = staffTotal(order)
  const paidNow = payments.reduce((n, p) => n + p.cents, 0)
  const fiado = payments.filter((p) => p.method === 'on_account').reduce((n, p) => n + p.cents, 0)
  const left = Math.max(0, total - paidBefore - paidNow)
  const situation = left > 0 ? `*Falta pagar ${formatCents(left)}*` : fiado > 0 ? `*Na conta do cliente (fiado)*` : '*Pago*'
  return [
    ...header('Comprovante de pagamento', house),
    `Pedido *#${order.number}*`,
    `Data: ${when(at)}`,
    `Cliente: ${order.customer.name}`,
    `${order.fulfillment === 'delivery' ? 'Entrega' : 'Retirada na loja'}${order.address ? ` · ${order.address.line1}` : ''}`,
    '',
    '*Itens*',
    ...order.items.map((i) => `• ${i.name} (${i.qtyLabel}): ${formatCents(i.quantity * i.unitPriceCents)}`),
    '',
    `Subtotal: ${formatCents(staffSubtotal(order))}`,
    `${order.fulfillment === 'delivery' ? 'Entrega' : 'Retirada'}: ${order.feeCents ? formatCents(order.feeCents) : 'grátis'}`,
    `*Total: ${formatCents(total)}*`,
    '',
    '*Pagamento*',
    ...(paidBefore > 0 ? [`• Já pago antes: ${formatCents(paidBefore)}`] : []),
    ...paymentLines(payments),
    `Situação: ${situation}`,
    ...footer(house, left > 0 || fiado > 0),
  ].join('\n')
}

/** Comprovante de fiado (ou venda a prazo) recebido depois */
export function creditReceiptText(input: { customer: string; description: string; cents: number; method: string; leftCents: number; at?: string }, house: House = establishmentStore.get()) {
  return [
    ...header('Comprovante de pagamento · fiado', house),
    `Cliente: ${input.customer}`,
    `Data: ${when(input.at ?? new Date().toISOString())}`,
    `Referente a: ${input.description}`,
    '',
    `*Valor pago: ${formatCents(input.cents)}*`,
    `Forma: ${label(input.method)}`,
    `Situação: ${input.leftCents > 0 ? `*Ainda falta ${formatCents(input.leftCents)}*` : '*Quitado*'}`,
    ...footer(house, input.leftCents > 0),
  ].join('\n')
}

/** Link do WhatsApp do cliente com o comprovante; null quando não há celular válido */
export function receiptLink(phone: string, text: string) {
  return hasWhatsapp(phone) ? whatsappLink(phone, text) : null
}
