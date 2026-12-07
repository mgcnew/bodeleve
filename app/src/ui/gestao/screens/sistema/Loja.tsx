import { useState } from 'react'
import { Button, ButtonLink } from '@/components/Button'
import { Box } from '@/components/Card'
import { Banner } from '@/components/Feedback'
import { TextField } from '@/components/Field'
import { hypotheses } from '@/config/hypotheses'
import { formatCents, parseCents } from '@/domain/money'
import { supabase } from '@/lib/supabase'
import { hasWhatsapp } from '@/services/gestao/purchases'
import { establishmentStore } from '@/services/gestao/people'
import { remoteSaveEstablishment, teamErrorMessage } from '@/services/gestao/peopleRemote'
import o from '@/styles/ops.module.css'
import { Bar, ListRow } from '../../../shared/OpsBits'
import { CompartilharCardapio } from '../../components/CompartilharCardapio'

/** Como a loja online recebe pedidos (D19, D35) e a taxa de entrega, que o dono ajusta aqui (D36). */
export function Loja() {
  const stored = establishmentStore.useStore()
  const ok = hasWhatsapp(stored.whatsapp)
  const whatsappMode = hypotheses.checkoutMode === 'whatsapp'
  const storedFee = stored.deliveryFeeCents ?? 0
  const [fee, setFee] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const text = fee ?? formatCents(storedFee).replace(/^R\$\s*/, '')
  const cents = parseCents(text)
  const invalid = fee !== null && (cents === null || cents > 100_000)

  const save = async () => {
    if (cents === null || invalid) return
    setBusy(true)
    setProblem(undefined)
    try {
      const next = { ...stored, deliveryFeeCents: cents }
      if (supabase) await remoteSaveEstablishment(next)
      else establishmentStore.set(next)
      setFee(null)
      setSaved(true)
    } catch (e) {
      setProblem(teamErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={o.screen}>
      <Bar title="Loja online" back="/gestao/configuracoes" />
      <main className={`${o.main} ${o.mainTop} ${o.narrow}`}>
        {whatsappMode &&
          (ok ? (
            <Banner tone="success">Pedidos por WhatsApp ligados. Os clientes enviam o pedido para {stored.whatsapp}.</Banner>
          ) : (
            <>
              <Banner tone="warning">O número do WhatsApp ainda não foi cadastrado, então a loja não consegue receber pedidos.</Banner>
              <ButtonLink to="/gestao/configuracoes/casa" variant="secondary" style={{ alignSelf: 'flex-start' }}>
                Cadastrar o WhatsApp
              </ButtonLink>
            </>
          ))}

        <CompartilharCardapio />

        <section className={o.section}>
          <h2 className={o.caps}>Entrega</h2>
          <TextField
            label="Taxa de entrega (R$)"
            inputMode="decimal"
            placeholder="0,00"
            value={text}
            error={invalid ? 'Informe um valor como 8,00. Para entregar sem taxa, use 0.' : undefined}
            help={cents === 0 ? 'Entrega sem taxa: o cliente vê “Sem taxa”.' : 'Somada ao total de todo pedido com entrega. Retirada na loja não paga taxa.'}
            onChange={(e) => {
              setFee(e.target.value)
              setSaved(false)
            }}
          />
        </section>

        <Box>
          <ListRow title="Como o cliente pede" sub={whatsappMode ? 'Escolhe os itens e envia o pedido por escrito para o WhatsApp da casa' : 'Checkout completo, com entrega e pagamento'} />
          <ListRow title="Recebimento" sub="Entrega no endereço do cliente ou retirada na loja" />
          <ListRow title="Pagamento" sub={whatsappMode ? 'Na entrega ou na retirada, ou a prazo para quem tem prazo combinado' : 'Pix, cartão ou dinheiro'} />
          <ListRow title="Nota fiscal" sub="Ainda não configurado" />
        </Box>
        <p className={o.muted}>O pedido fica salvo em Pedidos antes de abrir o WhatsApp. Pagamento online fica guardado para quando a casa crescer.</p>
        {saved && <Banner tone="success">Taxa de entrega salva. A loja passa a cobrar {formatCents(storedFee)} nas entregas.</Banner>}
        {problem && <Banner tone="error">{problem}</Banner>}
      </main>
      <div className={o.footer}>
        <Button size="l" block disabled={busy || fee === null || invalid} onClick={() => void save()}>
          Salvar taxa de entrega
        </Button>
      </div>
    </div>
  )
}
