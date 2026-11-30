import { useState, type ReactNode } from 'react'
import { formatPhone } from '@/domain/order'
import { formatCnpj, isValidCnpj } from '@/domain/cnpj'
import { hasWhatsapp } from '@/services/gestao/purchases'
import { Button } from '@/components/Button'
import { Banner } from '@/components/Feedback'
import { TextAreaField, TextField } from '@/components/Field'
import { supabase } from '@/lib/supabase'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { establishmentStore } from '@/services/gestao/people'
import { remoteSaveEstablishment, teamErrorMessage } from '@/services/gestao/peopleRemote'
import { creditReceiptText } from '@/services/gestao/receipt'
import o from '@/styles/ops.module.css'
import { Bar, DeskSplit } from '../../../shared/OpsBits'
import { ProductPhoto } from '@/ui/loja/components/ProductCard'

const PLACEHOLDER = /^\[.*\]$/

/** Texto do WhatsApp com *negrito* e _itálico_, como aparece no celular do cliente */
function WhatsappText({ text }: { text: string }) {
  const parts: ReactNode[] = []
  text.split(/(\*[^*\n]+\*|_[^_\n]+_)/g).forEach((p, i) => {
    if (/^\*[^*]+\*$/.test(p)) parts.push(<b key={i}>{p.slice(1, -1)}</b>)
    else if (/^_[^_]+_$/.test(p)) parts.push(<i key={i}>{p.slice(1, -1)}</i>)
    else parts.push(p)
  })
  return (
    <div style={{ whiteSpace: 'pre-wrap', font: '400 13px/19px var(--fonte-texto)', padding: 12, borderRadius: 12, background: 'var(--fundo-suave)', border: '1px solid var(--linha)', fontVariantNumeric: 'tabular-nums' }}>
      {parts}
    </div>
  )
}

export function Casa() {
  // com o Supabase os dados chegam depois de abrir a tela: o rascunho só existe depois da primeira edição
  const stored = establishmentStore.useStore()
  const [draft, setDraft] = useState<typeof stored | null>(null)
  const form = draft ?? stored
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const desk = useMediaQuery('(min-width: 1024px)')
  const set = (patch: Partial<typeof form>) => {
    setDraft({ ...form, ...patch })
    setSaved(false)
    setProblem(undefined)
  }
  const cnpj = PLACEHOLDER.test(form.cnpj) ? '' : form.cnpj
  const cnpjError = cnpj && cnpj.replace(/\D/g, '').length === 14 && !isValidCnpj(cnpj) ? 'Este CNPJ não confere. Revise os números.' : undefined

  const save = async () => {
    if (!form.name.trim()) return setProblem('Digite o nome da casa.')
    if (cnpj && !isValidCnpj(cnpj)) return setProblem('O CNPJ não confere. Revise os 14 números ou deixe em branco.')
    if (form.email && !/^\S+@\S+\.\S+$/.test(form.email.trim())) return setProblem('Confira o e-mail.')
    setBusy(true)
    setProblem(undefined)
    try {
      if (supabase) await remoteSaveEstablishment(form)
      else establishmentStore.set(form)
      setDraft(null)
      setSaved(true)
    } catch (e) {
      setProblem(teamErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const identity = (
    <section className={o.section}>
      <h2 className={o.h2}>Identificação</h2>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <div role="img" aria-label="Espaço para o logotipo" style={{ flex: 'none', width: 72, height: 72, borderRadius: 16, background: 'var(--fundo-suave)', border: '1px dashed var(--texto-secundario)', display: 'flex', alignItems: 'center', justifyContent: 'center', font: '600 12px var(--fonte-texto)', color: 'var(--texto-secundario)' }}>
          [LOGO]
        </div>
        <p className={o.muted}>Logotipo oficial ainda não aprovado. Até lá, a marca aparece só como texto.</p>
      </div>
      <TextField label="Nome da casa (como o cliente conhece)" value={form.name} onChange={(e) => set({ name: e.target.value })} />
      <TextField label="Razão social" placeholder="Como está no CNPJ" value={form.legalName ?? ''} onChange={(e) => set({ legalName: e.target.value })} />
      <TextField label="CNPJ" inputMode="numeric" placeholder="00.000.000/0000-00" value={cnpj} error={cnpjError} onChange={(e) => set({ cnpj: formatCnpj(e.target.value) })} />
    </section>
  )
  const place = (
    <section className={o.section}>
      <h2 className={o.h2}>Endereço e contato</h2>
      <TextField label="Endereço" placeholder="Rua, número e bairro" value={PLACEHOLDER.test(form.address) ? '' : form.address} onChange={(e) => set({ address: e.target.value })} />
      <TextField label="Cidade e estado" placeholder="Ex.: Fortaleza · CE" value={form.city ?? ''} onChange={(e) => set({ city: e.target.value })} />
      <TextField
        label="WhatsApp de atendimento"
        type="tel"
        inputMode="tel"
        placeholder="(00) 90000-0000"
        value={form.whatsapp}
        help="É para este número que a loja envia os pedidos dos clientes. Use DDD e número."
        onChange={(e) => set({ whatsapp: formatPhone(e.target.value) })}
      />
      {!hasWhatsapp(form.whatsapp) && <Banner tone="warning">Sem este número a loja não consegue receber pedidos por WhatsApp.</Banner>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10, alignItems: 'start' }}>
        <TextField label="Instagram" placeholder="@bodeleve" value={form.instagram ?? ''} onChange={(e) => set({ instagram: e.target.value })} />
        <TextField label="E-mail" type="email" inputMode="email" value={form.email ?? ''} onChange={(e) => set({ email: e.target.value })} />
      </div>
    </section>
  )
  const receipt = (
    <section className={o.section}>
      <h2 className={o.h2}>Comprovante de pagamento</h2>
      <TextField label="Chave Pix da casa" placeholder="CNPJ, celular, e-mail ou chave aleatória" help="Vai no comprovante quando falta pagar algo ou é fiado." value={form.pixKey ?? ''} onChange={(e) => set({ pixKey: e.target.value })} />
      <TextAreaField label="Mensagem de agradecimento" rows={2} value={form.receiptThanks ?? ''} onChange={(e) => set({ receiptThanks: e.target.value })} />
    </section>
  )
  const preview = (
    <section className={o.section}>
      <h2 className={o.h2}>Como o cliente recebe</h2>
      <WhatsappText text={creditReceiptText({ customer: 'Maria Lima', description: 'Pedido 1043 · fiado', cents: 3000, method: 'pix', leftCents: 3370 }, form)} />
      <p className={o.small}>Exemplo com dados fictícios. O comprovante do pedido também lista os itens e o total.</p>
    </section>
  )
  const feedback = (
    <>
      {saved && <Banner tone="success">Dados da casa salvos.</Banner>}
      {problem && <Banner tone="error">{problem}</Banner>}
    </>
  )
  const saveButton = (
    <Button size="l" block disabled={busy} onClick={() => void save()}>
      Salvar
    </Button>
  )

  return (
    <div className={o.screen}>
      <Bar title="Dados da casa" back="/gestao/configuracoes" />
      {desk ? (
        <DeskSplit
          main={
            <>
              {identity}
              {place}
              {receipt}
            </>
          }
          side={
            <>
              {preview}
              {feedback}
              {saveButton}
            </>
          }
        />
      ) : (
        <main className={`${o.main} ${o.mainTop} ${o.narrow}`}>
          {identity}
          {place}
          {receipt}
          {preview}
          {feedback}
        </main>
      )}
      <div className="sr-only">
        <ProductPhoto label="[FOTO DA CASA]" />
      </div>
      {!desk && <div className={o.footer}>{saveButton}</div>}
    </div>
  )
}
