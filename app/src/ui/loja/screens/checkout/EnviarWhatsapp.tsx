import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/Button'
import { Panel, SummaryRow, SummaryTotal } from '@/components/Card'
import { Banner } from '@/components/Feedback'
import { RadioGroup, TextAreaField, TextField } from '@/components/Field'
import { Icon, type IconName } from '@/components/Icon'
import { formatCents } from '@/domain/money'
import { formatCep, formatPhone, type Address, type Fulfillment } from '@/domain/order'
import { lookupCep } from '@/services/cep'
import { orderMessage, saveWhatsappText } from '@/lib/whatsappOrder'
import { MessagePreview } from '../../components/MessagePreview'
import { createOrder } from '@/services/orders'
import { orderErrorMessage } from '@/services/ordersRemote'
import { hasWhatsapp, whatsappLink } from '@/services/gestao/purchases'
import { TopBar } from '../../components/LojaShell'
import { Place } from '../../components/Checkout'
import { useCart } from '../../state/cart'
import { useCheckout } from '../../state/checkout'
import { useEstablishment, useStoreInfo } from '../../state/storeInfo'
import l from '../../loja.module.css'
import s from './EnviarWhatsapp.module.css'

const emptyAddress: Address = { cep: '', street: '', number: '', complement: '', district: '', reference: '' }
type Errors = { name?: string; phone?: string; street?: string; number?: string; district?: string }

// D19 — o pedido é salvo e a mensagem vai pronta para o WhatsApp da casa.
// D35 — só dois modos, escolhidos primeiro: entrega (o endereço vai na mensagem) ou retirada na loja.
// O horário a casa combina pela conversa, então não há escolha de janela aqui.
export function EnviarWhatsapp() {
  const { lines, subtotalCents } = useCart()
  const { draft, update, windowsFor, windowLabel, windowId, feeCents } = useCheckout()
  const establishment = useEstablishment()
  const deliveryFee = useStoreInfo().feeCents
  const navigate = useNavigate()
  const [note, setNote] = useState('')
  const [payment, setPayment] = useState<'on_pickup' | 'on_account'>('on_pickup')
  const [errors, setErrors] = useState<Errors>({})
  const [sending, setSending] = useState(false)
  const [failMessage, setFailMessage] = useState<string>()
  const configured = hasWhatsapp(establishment.whatsapp)
  const delivery = draft.fulfillment === 'delivery'
  const address = draft.address ?? emptyAddress
  const setAddress = (patch: Partial<Address>) => update({ address: { ...address, ...patch } })
  const choose = (f: Fulfillment) => update({ fulfillment: f, windowId: windowsFor(f)[0].id })

  // ViaCEP: com os 8 números preenche rua e bairro (o CEP é a fonte; a pessoa ainda pode corrigir)
  const [cepState, setCepState] = useState<'idle' | 'looking' | 'found' | 'missing'>('idle')
  const cepDigits = address.cep.replace(/\D/g, '')
  useEffect(() => {
    if (cepDigits.length !== 8) {
      setCepState('idle')
      return
    }
    let alive = true
    setCepState('looking')
    void lookupCep(cepDigits).then((found) => {
      if (!alive) return
      setCepState(found ? 'found' : 'missing')
      if (!found) return
      const current = draft.address ?? emptyAddress
      update({ address: { ...current, street: found.street || current.street, district: found.district || current.district } })
      if (found.street) document.getElementById('endereco-numero')?.focus()
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cepDigits])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (sending || !configured) return
    const next: Errors = {}
    if (draft.name.trim().length < 2) next.name = 'Informe seu nome para a casa saber de quem é o pedido.'
    if (draft.phone.replace(/\D/g, '').length < 10) next.phone = 'Informe o celular com DDD, por exemplo (00) 90000-0000.'
    if (delivery) {
      if (address.street.trim().length < 2) next.street = 'Informe a rua.'
      if (!address.number.trim()) next.number = 'Informe o número, ou "s/n".'
      if (address.district.trim().length < 2) next.district = 'Informe o bairro.'
    }
    setErrors(next)
    if (Object.keys(next).length > 0) {
      document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      return
    }
    setSending(true)
    setFailMessage(undefined)
    // abre a aba agora, no toque, para o navegador não bloquear; o endereço do WhatsApp entra quando o pedido estiver salvo
    const tab = window.open('about:blank', '_blank')
    try {
      const order = await createOrder(
        {
          contact: { name: draft.name.trim(), phone: draft.phone },
          fulfillment: draft.fulfillment,
          address: delivery ? address : null,
          windowLabel,
          payment,
          changeForCents: null,
          items: lines.map((li) => ({ productId: li.productId, name: li.name, quantity: li.quantity, unitPriceCents: li.unitPriceCents })),
          feeCents,
        },
        windowId,
      )
      const text = orderMessage(order, note, establishment.name, payment)
      saveWhatsappText(order.id, text)
      if (tab) tab.location.href = whatsappLink(establishment.whatsapp, text)
      // a sacola é esvaziada na confirmação; esvaziar aqui faria o guarda voltar para a sacola
      navigate(`/pedidos/${order.id}/confirmado`, { replace: true, state: { placed: true } })
    } catch (err) {
      tab?.close()
      setFailMessage(orderErrorMessage(err))
      setSending(false)
    }
  }

  return (
    <form className={`${l.screen} ${l.narrow}`} onSubmit={(e) => void submit(e)} noValidate>
      <TopBar title="Enviar pedido" back="/sacola" cart={false} />
      <main className={`${l.main} ${l.mainForm}`}>
        <h1 className={l.h1}>Enviar pedido pelo WhatsApp</h1>
        <p className={l.muted}>Você manda o pedido por escrito para a {establishment.name} e a casa confirma por lá. Nada é cobrado agora.</p>

        <fieldset className={s.choice}>
          <legend className={s.choiceLegend}>Como você quer receber?</legend>
          <div className={s.tiles}>
            <Tile icon="entregas" title="Entrega" sub="Levamos até você" aside={deliveryFee ? `Taxa ${formatCents(deliveryFee)}` : 'Sem taxa'} checked={delivery} onChange={() => choose('delivery')} />
            <Tile icon="local" title="Retirada" sub="Você busca na loja" aside="Sem taxa" checked={!delivery} onChange={() => choose('pickup')} />
          </div>
        </fieldset>

        {delivery ? (
          <section className={s.block} aria-labelledby="endereco-titulo">
            <h2 id="endereco-titulo" className={l.h2}>
              Endereço de entrega
            </h2>
            <TextField
              label="CEP"
              inputMode="numeric"
              autoComplete="postal-code"
              placeholder="00000-000"
              value={address.cep}
              help={
                cepState === 'looking'
                  ? 'Buscando o endereço…'
                  : cepState === 'found'
                    ? 'Endereço encontrado. Confira e informe o número.'
                    : cepState === 'missing'
                      ? 'Não achamos esse CEP. Confira os números ou preencha a rua e o bairro.'
                      : 'Digite o CEP e preenchemos rua e bairro. Não sabe? Preencha abaixo.'
              }
              onChange={(e) => setAddress({ cep: formatCep(e.target.value) })}
            />
            <TextField label="Rua" autoComplete="address-line1" value={address.street} error={errors.street} onChange={(e) => setAddress({ street: e.target.value })} />
            <div className={s.pair}>
              <TextField id="endereco-numero" label="Número" inputMode="numeric" value={address.number} error={errors.number} onChange={(e) => setAddress({ number: e.target.value })} />
              <TextField label="Complemento" placeholder="Apto, bloco" autoComplete="address-line2" value={address.complement} onChange={(e) => setAddress({ complement: e.target.value })} />
            </div>
            <TextField label="Bairro" value={address.district} error={errors.district} onChange={(e) => setAddress({ district: e.target.value })} />
            <TextField label="Ponto de referência (opcional)" placeholder="Ex.: portão azul" value={address.reference} onChange={(e) => setAddress({ reference: e.target.value })} />
            <p className={l.muted}>A casa combina o horário da entrega com você pelo WhatsApp.</p>
          </section>
        ) : (
          <Place>
            <div style={{ fontWeight: 600 }}>Retirar na {establishment.name}</div>
            <div className={l.muted}>
              {establishment.address}
              <br />
              {establishment.hours}
            </div>
            <div className={l.muted}>A casa avisa pelo WhatsApp quando o pedido estiver pronto.</div>
          </Place>
        )}

        <section className={s.block} aria-labelledby="dados-titulo">
          <h2 id="dados-titulo" className={l.h2}>
            Seus dados
          </h2>
          <TextField label="Nome" autoComplete="name" value={draft.name} error={errors.name} onChange={(e) => update({ name: e.target.value })} />
          <TextField
            label="Celular com WhatsApp"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            placeholder="(00) 90000-0000"
            value={draft.phone}
            error={errors.phone}
            onChange={(e) => update({ phone: formatPhone(e.target.value) })}
          />
        </section>

        <RadioGroup<'on_pickup' | 'on_account'>
          legend="Como vai pagar?"
          name="pagamento"
          value={payment}
          onChange={setPayment}
          options={[
            { value: 'on_pickup', title: delivery ? 'Na entrega' : 'Na retirada', sub: delivery ? 'Dinheiro, Pix ou cartão quando o pedido chegar' : 'Dinheiro, Pix ou cartão quando você buscar' },
            { value: 'on_account', title: 'A prazo', sub: 'Só para clientes que já combinaram prazo com a casa' },
          ]}
        />

        <TextAreaField label="Observação (opcional)" value={note} maxLength={300} placeholder="Algum recado para a casa?" onChange={(e) => setNote(e.target.value)} />

        <Panel title="Seu pedido">
          {lines.map((li) => (
            <SummaryRow key={li.productId} label={`${li.quantity} × ${li.name}`} value={formatCents(li.quantity * li.unitPriceCents)} />
          ))}
          {delivery && <SummaryRow label="Entrega" value={feeCents ? formatCents(feeCents) : 'Sem taxa'} />}
          <SummaryTotal value={formatCents(subtotalCents + feeCents)} />
        </Panel>

        <MessagePreview
          text={orderMessage(
            {
              number: 'número gerado ao enviar',
              fulfillment: draft.fulfillment,
              address: delivery ? address : null,
              contact: { name: draft.name.trim() || '[seu nome]', phone: draft.phone || '[seu celular]' },
              items: lines.map((li) => ({ productId: li.productId, name: li.name, quantity: li.quantity, unitPriceCents: li.unitPriceCents })),
              feeCents,
            },
            note,
            establishment.name,
            payment,
          )}
        />

        {!configured && <Banner tone="warning">O atendimento por WhatsApp da loja ainda não foi configurado. Volte mais tarde.</Banner>}
        {failMessage && <Banner tone="error">{failMessage}</Banner>}
      </main>
      <div className={l.footer}>
        {sending ? (
          <Button size="l" block loading>
            Salvando pedido…
          </Button>
        ) : (
          <Button type="submit" size="l" block spread disabled={!configured}>
            <span>Enviar pelo WhatsApp</span>
            <span className={l.num}>{formatCents(subtotalCents + feeCents)}</span>
          </Button>
        )}
      </div>
    </form>
  )
}

function Tile({ icon, title, sub, aside, checked, onChange }: { icon: IconName; title: string; sub: string; aside: string; checked: boolean; onChange: () => void }) {
  return (
    <label className={s.tile}>
      <input type="radio" name="receber" className={s.tileRadio} checked={checked} onChange={onChange} />
      <span className={s.tileIcon} aria-hidden="true">
        <Icon name={icon} size={26} />
      </span>
      <span className={s.tileTitle}>{title}</span>
      <span className={s.tileSub}>{sub}</span>
      <span className={s.tileAside}>{aside}</span>
      <span className={s.tileCheck} aria-hidden="true">
        <Icon name="confirmar" size={16} />
      </span>
    </label>
  )
}
