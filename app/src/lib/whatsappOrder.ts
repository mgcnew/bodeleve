// Pedido da loja pelo WhatsApp (D19): a mensagem sai pronta, por escrito, para o WhatsApp da casa.
import { plural } from '@/domain/catalog'
import { formatCents } from '@/domain/money'
import type { Order } from '@/domain/order'
import { readJSON, writeJSON } from './storage'

const KEY = 'bodeleve.whatsapp'

/**
 * Texto do pedido para o WhatsApp. Usa o que o WhatsApp entende: *negrito*, linhas em branco entre
 * os blocos e um item por linha, com o produto em destaque. D35: entrega (com o endereço) ou retirada.
 */
export type MessageOrder = Pick<Order, 'number' | 'contact' | 'items' | 'feeCents' | 'fulfillment' | 'address'>

export function orderMessage(order: MessageOrder, note: string, storeName: string, payment: 'on_pickup' | 'on_account' = 'on_pickup') {
  const delivery = order.fulfillment === 'delivery'
  const items = order.items.flatMap((i) => {
    const line = formatCents(i.quantity * i.unitPriceCents)
    return [
      `• *${i.quantity} × ${i.name}*`,
      i.quantity > 1 ? `   ${formatCents(i.unitPriceCents)} cada · ${line}` : `   ${line}`,
    ]
  })
  const count = order.items.reduce((n, i) => n + i.quantity, 0)
  const subtotal = order.items.reduce((n, i) => n + i.quantity * i.unitPriceCents, 0)
  const paid = payment === 'on_account' ? 'pagamento a prazo (prazo combinado com a casa)' : delivery ? 'pagamento na entrega' : 'pagamento na retirada'
  const a = order.address
  const where = delivery
    ? [
        '*Entregar no endereço*',
        a ? `${a.street}, ${a.number}${a.complement ? ` · ${a.complement}` : ''}` : '[endereço]',
        a ? `${a.district}${a.cep ? ` · CEP ${a.cep}` : ''}` : '',
        ...(a?.reference ? [`Referência: ${a.reference}`] : []),
      ].filter(Boolean)
    : ['*Retirada na loja*', 'Me avisem quando estiver pronto.']
  const blocks = [
    [`Olá, *${storeName}*! Gostaria de fazer um pedido para ${delivery ? '*entrega*' : '*retirar na loja*'}.`],
    [`*PEDIDO ${/^\d/.test(order.number) ? `#${order.number}` : order.number}*`],
    ['*Itens*', ...items],
    [
      ...(delivery && order.feeCents > 0 ? [`Produtos: ${formatCents(subtotal)}`, `Entrega: ${formatCents(order.feeCents)}`] : []),
      `*Total: ${formatCents(subtotal + order.feeCents)}*`,
      `${plural(count, 'item', 'itens')} · ${paid}`,
    ],
    where,
    ['*Meus dados*', `Nome: ${order.contact.name}`, `Celular: ${order.contact.phone}`],
    ...(note.trim() ? [['*Observação*', note.trim()]] : []),
    ['Obrigado!'],
  ]
  return blocks.map((b) => b.join('\n')).join('\n\n')
}

/** Guarda o texto para o botão "Abrir WhatsApp" da confirmação funcionar mesmo depois de recarregar */
export function saveWhatsappText(orderId: string, text: string) {
  writeJSON(KEY, { ...readJSON<Record<string, string>>(KEY, {}), [orderId]: text })
}

export function getWhatsappText(order: Order, storeName: string) {
  return readJSON<Record<string, string>>(KEY, {})[order.id] ?? orderMessage(order, '', storeName)
}
