import { useState, type FormEvent } from 'react'
import { Button } from '@/components/Button'
import { Banner } from '@/components/Feedback'
import { RadioGroup, Segmented, SelectField, TextAreaField, TextField } from '@/components/Field'
import { Sheet } from '@/components/Sheet'
import { hypotheses } from '@/config/hypotheses'
import type { EntryDirection } from '@/domain/backoffice'
import { daysFromToday } from '@/domain/dates'
import { formatCents, parseCents } from '@/domain/money'
import { accountsStore, ledgerStore } from '@/services/gestao/backoffice'
import { accountBalance, recordManualEntry } from '@/services/gestao/finance'
import { financeErrorMessage } from '@/services/gestao/financeRemote'

type Status = 'done' | 'open'

/** D28 — entrada ou saída lançada à mão: já paga/recebida (mexe no saldo agora) ou a pagar/receber (vira conta com vencimento) */
export function NovoLancamento({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (text: string) => void }) {
  const accounts = accountsStore.useStore()
  const ledger = ledgerStore.useStore()
  const [direction, setDirection] = useState<EntryDirection>('payable')
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState<string>(hypotheses.manualOutCategories[0])
  const [status, setStatus] = useState<Status>('done')
  const [date, setDate] = useState(daysFromToday(0).slice(0, 10))
  const [accountId, setAccountId] = useState('caixa')
  const [method, setMethod] = useState('Dinheiro')
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<{ description?: string; amount?: string; form?: string }>({})
  const [busy, setBusy] = useState(false)

  const out = direction === 'payable'
  const categories = out ? hypotheses.manualOutCategories : hypotheses.manualInCategories

  const reset = () => {
    setDescription('')
    setAmount('')
    setNote('')
    setErrors({})
    setStatus('done')
    setDate(daysFromToday(0).slice(0, 10))
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const cents = parseCents(amount)
    const next: typeof errors = {}
    if (!description.trim()) next.description = out ? 'Diga com o que foi o gasto. Exemplo: conserto da geladeira.' : 'Diga de onde veio o dinheiro.'
    if (!cents || cents <= 0) next.amount = 'Digite o valor. Exemplo: 150,00.'
    if (status === 'done' && date > daysFromToday(0).slice(0, 10)) next.form = 'O que já foi pago ou recebido não pode ter data futura. Para uma data futura, escolha “A pagar” ou “A receber”.'
    setErrors(next)
    if (next.description || next.amount || next.form) return
    setBusy(true)
    try {
      await recordManualEntry({ direction, description, category, amountCents: cents!, at: new Date(`${date}T12:00:00`).toISOString(), paid: status === 'done', accountId, method, note })
      const account = accounts.find((a) => a.id === accountId)?.name ?? ''
      onSaved(
        status === 'done'
          ? `${out ? 'Saída' : 'Entrada'} de ${formatCents(cents!)} lançada ${out ? 'em' : 'no'} ${account.toLowerCase()}.`
          : `${out ? 'Conta a pagar' : 'Conta a receber'} de ${formatCents(cents!)} criada. Ela aparece em Contas.`,
      )
      reset()
      onClose()
    } catch (err) {
      const msg = String((err as { message?: string })?.message ?? '')
      setErrors({ form: msg.includes('insufficient_balance') ? `${accounts.find((a) => a.id === accountId)?.name ?? 'A conta'} não tem saldo para esta saída. Escolha a outra conta ou lance como “A pagar”.` : financeErrorMessage(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Nova entrada ou saída" variant="modal">
      <form onSubmit={(e) => void submit(e)} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <Segmented<EntryDirection>
          label="Tipo de lançamento"
          value={direction}
          onChange={(d) => {
            setDirection(d)
            setCategory((d === 'payable' ? hypotheses.manualOutCategories : hypotheses.manualInCategories)[0])
            setMethod(d === 'payable' ? 'Dinheiro' : 'Pix')
            setErrors({})
          }}
          options={[
            { value: 'payable', label: 'Saída' },
            { value: 'receivable', label: 'Entrada' },
          ]}
        />
        <TextField label="Descrição" autoComplete="off" placeholder={out ? 'Ex.: conserto da geladeira' : 'Ex.: venda de doces na feira'} value={description} error={errors.description} onChange={(e) => { setDescription(e.target.value); setErrors({}) }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10, alignItems: 'start' }}>
          <TextField label="Valor (R$)" inputMode="decimal" placeholder="0,00" value={amount} error={errors.amount} onChange={(e) => { setAmount(e.target.value); setErrors({}) }} />
          <SelectField label="Categoria" value={category} onChange={(e) => setCategory(e.target.value)} options={categories.map((c) => ({ value: c, label: c }))} />
        </div>
        <RadioGroup<Status>
          legend="Situação"
          name="situacao"
          value={status}
          onChange={(v) => { setStatus(v); setErrors({}) }}
          options={[
            { value: 'done', title: out ? 'Já foi pago' : 'Já foi recebido', sub: out ? 'Sai do saldo agora' : 'Entra no saldo agora' },
            { value: 'open', title: out ? 'A pagar' : 'A receber', sub: 'Vira uma conta com vencimento' },
          ]}
        />
        {status === 'done' && (
          /* H-G20 — conta no banco e caixa (gaveta) */
          <SelectField label={out ? 'Saiu de' : 'Entrou em'} value={accountId} onChange={(e) => setAccountId(e.target.value)} options={accounts.map((a) => ({ value: a.id, label: `${a.name} · saldo ${formatCents(accountBalance(a, ledger))}` }))} />
        )}
        <div style={{ display: 'grid', gridTemplateColumns: status === 'done' ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)', gap: 10, alignItems: 'start' }}>
          <TextField label={status === 'done' ? (out ? 'Pago em' : 'Recebido em') : 'Vencimento'} type="date" value={date} onChange={(e) => { setDate(e.target.value); setErrors({}) }} />
          {status === 'done' && <SelectField label="Forma" value={method} onChange={(e) => setMethod(e.target.value)} options={hypotheses.manualMethods.map((m) => ({ value: m, label: m }))} />}
        </div>
        <TextAreaField label="Observação (opcional)" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        {errors.form && <Banner tone="error">{errors.form}</Banner>}
        <Button type="submit" size="l" block disabled={busy}>
          {status === 'done' ? (out ? 'Lançar saída' : 'Lançar entrada') : out ? 'Criar conta a pagar' : 'Criar conta a receber'}
        </Button>
      </form>
    </Sheet>
  )
}
