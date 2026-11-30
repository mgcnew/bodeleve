import { useEffect, useState, type FormEvent } from 'react'
import { Button, ButtonAnchor } from '@/components/Button'
import { Banner } from '@/components/Feedback'
import { FilterChips, TextField } from '@/components/Field'
import { Sheet } from '@/components/Sheet'
import { daysFromToday, shortDate } from '@/domain/dates'
import { formatCents, parseCents } from '@/domain/money'
import { dueCents, payMethodLabels, receivedCents, staffTotal, type OrderPayMethod, type StaffOrder } from '@/domain/staffOrder'
import { supabase } from '@/lib/supabase'
import { actionErrorMessage, receiveOrder } from '@/services/gestao/orderActions'
import { orderReceiptText, receiptLink } from '@/services/gestao/receipt'
import { customersStore } from '@/services/gestao/people'
import { remoteSetCustomerCredit } from '@/services/gestao/peopleRemote'
import o from '@/styles/ops.module.css'
import { SumRow } from '../../shared/OpsBits'

type Line = { method: OrderPayMethod; amount: string; given: string }

const methods: OrderPayMethod[] = ['pix', 'cash', 'debit', 'credit', 'on_account']
// nos botões, nomes curtos para caber na largura do celular; o campo de valor usa o nome completo
const shortLabels: Record<OrderPayMethod, string> = { pix: 'Pix', cash: 'Dinheiro', debit: 'Débito', credit: 'Crédito', on_account: 'Fiado' }
const brl = (cents: number) => (cents / 100).toFixed(2).replace('.', ',')
const digits = (s: string) => s.replace(/\D/g, '')

/**
 * D29 — recebe o pedido: uma ou mais formas, em partes, com troco no dinheiro e fiado para cliente com prazo.
 * `then` roda depois de receber (ex.: marcar "Cliente retirou" no mesmo toque).
 */
export function ReceberPedido({ order, open, onClose, then, thenLabel }: { order: StaffOrder; open: boolean; onClose: () => void; then?: () => Promise<void>; thenLabel?: string }) {
  const customers = customersStore.useStore()
  const customer = customers.find((c) => digits(c.phone) === digits(order.customer.phone))
  const due = dueCents(order)
  const [lines, setLines] = useState<Line[]>([{ method: 'pix', amount: brl(due), given: '' }])
  const [days, setDays] = useState('')
  const [problem, setProblem] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<{ text: string; link: string | null } | null>(null)

  useEffect(() => {
    if (open) {
      setLines([{ method: order.onAccount && customer?.creditDays ? 'on_account' : 'pix', amount: brl(dueCents(order)), given: '' }])
      setProblem(undefined)
      setDays('')
      setDone(null)
    }
  }, [open, order.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const cents = lines.map((l) => parseCents(l.amount) ?? 0)
  const sum = cents.reduce((n, c) => n + c, 0)
  const left = due - sum
  const wantsFiado = lines.some((l) => l.method === 'on_account')
  const credit = customer?.creditDays ?? null
  const allFiado = lines.every((l) => l.method === 'on_account')
  const set = (i: number, patch: Partial<Line>) => {
    setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)))
    setProblem(undefined)
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (cents.some((c) => c <= 0)) return setProblem('Digite o valor de cada forma de pagamento.')
    if (sum > due) return setProblem(`O total passa do que falta receber (${formatCents(due)}).`)
    const change = lines.map((l, i) => (l.method === 'cash' && l.given ? (parseCents(l.given) ?? 0) - cents[i] : 0))
    if (change.some((c) => c < 0)) return setProblem('No dinheiro, o valor que o cliente deu é menor que o valor cobrado.')
    let creditDays = credit
    if (wantsFiado && !creditDays) {
      if (!customer) return setProblem('Para vender fiado, o cliente precisa estar cadastrado. Cadastre em Clientes com este celular.')
      const d = Number(days)
      if (!Number.isInteger(d) || d < 1 || d > 365) return setProblem('Diga em quantos dias o cliente vai pagar o fiado (de 1 a 365).')
      creditDays = d
    }
    setBusy(true)
    setProblem(undefined)
    try {
      if (wantsFiado && !credit && customer && creditDays) {
        if (supabase) await remoteSetCustomerCredit(customer.id, creditDays)
        else customersStore.set((all) => all.map((x) => (x.id === customer.id ? { ...x, creditDays } : x)))
      }
      await receiveOrder(
        order.id,
        lines.map((l, i) => ({ method: l.method, cents: cents[i], ...(l.method === 'cash' && l.given ? { receivedCents: parseCents(l.given) ?? undefined } : {}) })),
      )
      const paidBefore = order.payments?.length ? receivedCents(order) : 0
      const receipt = orderReceiptText(
        order,
        lines.map((l, i) => ({ method: l.method, cents: cents[i], receivedCents: l.method === 'cash' && l.given ? (parseCents(l.given) ?? undefined) : undefined, dueDate: l.method === 'on_account' && creditDays ? daysFromToday(creditDays) : undefined })),
        new Date().toISOString(),
        paidBefore,
      )
      if (then) await then()
      setDone({ text: `${allFiado ? 'Lançado no fiado' : 'Pagamento registrado'}: ${formatCents(sum)}.${left > 0 ? ` Ficam faltando ${formatCents(left)}.` : ''}`, link: receiptLink(order.customer.phone, receipt) })
    } catch (err) {
      setProblem(actionErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const verb = allFiado ? `Lançar ${formatCents(sum)} no fiado` : `Receber ${formatCents(sum)}`
  const label = then ? `${verb} e ${thenLabel ?? 'concluir'}` : verb

  return (
    <Sheet open={open} onClose={onClose} title={`Receber pedido #${order.number}`}>
      {done ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Banner tone="success">{done.text}</Banner>
          {done.link ? (
            <>
              <p className={o.muted}>Mande o comprovante para {order.customer.name.split(' ')[0]}: o WhatsApp abre com a mensagem pronta, com os itens, a forma de pagamento e a situação do pedido.</p>
              <ButtonAnchor href={done.link} size="l" block onClick={onClose}>
                Enviar comprovante no WhatsApp
              </ButtonAnchor>
            </>
          ) : (
            <p className={o.muted}>O pedido não tem um celular válido, então não dá para mandar o comprovante pelo WhatsApp.</p>
          )}
          <Button variant="secondary" block onClick={onClose}>
            {done.link ? 'Agora não' : 'Fechar'}
          </Button>
        </div>
      ) : (
        <form onSubmit={(e) => void submit(e)} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className={o.card}>
            <SumRow label="Total do pedido" value={formatCents(staffTotal(order))} />
            {receivedCents(order) > 0 && <SumRow label="Já recebido" value={formatCents(receivedCents(order))} />}
            <div className={`${o.sumTotal} ${o.num}`}>
              <span>Falta receber</span>
              <span>{formatCents(due)}</span>
            </div>
          </div>

          {lines.map((l, i) => {
            const given = l.method === 'cash' && l.given ? (parseCents(l.given) ?? 0) - cents[i] : null
            return (
              <fieldset key={i} style={{ margin: 0, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10, ...(lines.length > 1 ? { padding: 12, border: '1px solid var(--linha)', borderRadius: 'var(--raio-cartao)' } : { padding: 0, border: 0 }) }}>
                <legend className="sr-only">Forma de pagamento {i + 1}</legend>
                {lines.length > 1 && (
                  <div className={o.cardHead}>
                    <span className={o.bold}>{i + 1}ª forma</span>
                    <Button type="button" size="s" variant="quiet" onClick={() => setLines(lines.filter((_, j) => j !== i))}>
                      Tirar
                    </Button>
                  </div>
                )}
                <FilterChips<OrderPayMethod> label={`Forma de pagamento ${i + 1}`} value={l.method} onChange={(m) => set(i, { method: m, given: '' })} options={methods.map((m) => ({ value: m, label: shortLabels[m] }))} wrap />
                <div style={{ display: 'grid', gridTemplateColumns: l.method === 'cash' ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)', gap: 10, alignItems: 'start' }}>
                  <TextField label={`Valor em ${payMethodLabels[l.method].toLowerCase()}`} inputMode="decimal" value={l.amount} onChange={(e) => set(i, { amount: e.target.value })} />
                  {l.method === 'cash' && (
                    <TextField
                      label="Cliente deu (opcional)"
                      inputMode="decimal"
                      placeholder="Para calcular o troco"
                      value={l.given}
                      help={given !== null && given >= 0 ? `Troco: ${formatCents(given)}` : undefined}
                      onChange={(e) => set(i, { given: e.target.value })}
                    />
                  )}
                </div>
              </fieldset>
            )
          })}

          {left > 0 && (
            <Button type="button" variant="secondary" onClick={() => setLines([...lines, { method: lines.some((l) => l.method === 'cash') ? 'pix' : 'cash', amount: brl(left), given: '' }])}>
              Dividir: receber {formatCents(left)} em outra forma
            </Button>
          )}

          {wantsFiado &&
            (credit ? (
              <Banner tone="info">
                O fiado vira conta a receber de {order.customer.name}, com vencimento em {credit} dias ({shortDate(daysFromToday(credit))}). Aparece na ficha do cliente e em Financeiro.
              </Banner>
            ) : customer ? (
              <TextField
                label="Prazo para pagar o fiado (dias)"
                inputMode="numeric"
                placeholder="Ex.: 15 ou 30"
                help={`${order.customer.name} ainda não tem prazo. O prazo fica salvo no cadastro do cliente.`}
                value={days}
                onChange={(e) => {
                  setDays(e.target.value.replace(/\D/g, ''))
                  setProblem(undefined)
                }}
              />
            ) : (
              <Banner tone="warning">Para vender fiado, cadastre o cliente em Clientes com o celular {order.customer.phone}.</Banner>
            ))}

          {sum > 0 && left > 0 && <p className={`${o.muted} ${o.num}`}>Ficam faltando {formatCents(left)}. Você pode receber o resto depois, no próprio pedido.</p>}
          {lines.some((l) => l.method === 'debit' || l.method === 'credit') && <p className={o.muted}>Cartão fica registrado no pedido, como no balcão.</p>}
          {problem && <Banner tone="error">{problem}</Banner>}
          <Button type="submit" size="l" block disabled={busy || sum <= 0}>
            {label}
          </Button>
        </form>
      )}
    </Sheet>
  )
}
