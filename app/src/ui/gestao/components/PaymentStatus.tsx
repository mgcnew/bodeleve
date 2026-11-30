import { Tag } from '@/components/Badges'
import { Button, ButtonAnchor } from '@/components/Button'
import { formatCents } from '@/domain/money'
import { dueCents, hasFiado, paymentsLine, type StaffOrder } from '@/domain/staffOrder'
import { orderReceiptText, receiptLink } from '@/services/gestao/receipt'
import o from '@/styles/ops.module.css'

/** D29 — situação do pagamento do pedido: o que entrou, o que falta e as ações Receber e Desfazer */
export function PaymentStatus({ order, busy, onReceive, onUndo }: { order: StaffOrder; busy?: boolean; onReceive: () => void; onUndo: () => void }) {
  const due = dueCents(order)
  const paidSome = (order.payments?.length ?? 0) > 0
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 4 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {due > 0 ? (
          <Tag tone="warning">{paidSome ? `Falta receber ${formatCents(due)}` : `A receber · ${order.paymentLabel}`}</Tag>
        ) : hasFiado(order) ? (
          <Tag tone="info">Fiado · na conta do cliente</Tag>
        ) : (
          <Tag tone="success">Pago{paidSome ? '' : ` · ${order.paymentLabel}`}</Tag>
        )}
        {paidSome && <span className={`${o.small} ${o.num}`}>{paymentsLine(order, formatCents)}</span>}
      </div>
      {(due > 0 || paidSome) && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {due > 0 && (
            <Button size="s" variant="secondary" disabled={busy} onClick={onReceive}>
              Receber
            </Button>
          )}
          {paidSome && receiptLink(order.customer.phone, '') && (
            <ButtonAnchor size="s" variant="secondary" href={receiptLink(order.customer.phone, orderReceiptText(order, order.payments ?? []))!}>
              Enviar comprovante
            </ButtonAnchor>
          )}
          {paidSome && (
            <Button size="s" variant="quiet" disabled={busy} onClick={onUndo}>
              Desfazer recebimento
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
