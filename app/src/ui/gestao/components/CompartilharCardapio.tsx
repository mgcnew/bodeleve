import { useState } from 'react'
import { Button } from '@/components/Button'
import { Icon } from '@/components/Icon'
import { PUBLIC_STORE_URL } from '@/config/hypotheses'
import { establishmentStore } from '@/services/gestao/people'
import s from './CompartilharCardapio.module.css'

/** Endereço da loja para mandar ao cliente: no computador local usa o endereço público, nunca o localhost */
function storeLink() {
  const { origin, hostname } = window.location
  const local = hostname === 'localhost' || hostname === '127.0.0.1' || hostname.endsWith('.localhost')
  return local ? PUBLIC_STORE_URL : origin
}

/** D37 — link do cardápio para enviar aos clientes: WhatsApp, compartilhar do celular ou copiar */
export function CompartilharCardapio() {
  const { name } = establishmentStore.useStore()
  const [copied, setCopied] = useState(false)
  const url = storeLink()
  const text = `Olá! Veja o cardápio da ${name || 'Bodeleve'} e faça seu pedido: ${url}`
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  const [manual, setManual] = useState(false)
  const copy = async () => {
    let ok = false
    try {
      await navigator.clipboard.writeText(url)
      ok = true
    } catch {
      // sem permissão para a área de transferência (alguns navegadores e apps): jeito antigo, com o texto inteiro
      const area = document.createElement('textarea')
      area.value = url
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      ok = document.execCommand('copy')
      area.remove()
    }
    setManual(!ok)
    if (!ok) return
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2500)
  }

  return (
    <div className={s.card}>
      <div className={s.head}>
        <span className={s.icon} aria-hidden="true">
          <Icon name="sacola" size={22} />
        </span>
        <div>
          <div className={s.title}>Link do cardápio</div>
          <div className={s.sub}>Mande para os clientes: eles escolhem os produtos e enviam o pedido pelo WhatsApp.</div>
        </div>
      </div>
      <div id="link-cardapio" className={s.url}>
        {url}
      </div>
      {manual && <div className={s.sub}>Não deu para copiar sozinho. Toque e segure no endereço acima para copiar.</div>}
      <div className={s.actions}>
        <Button size="l" block onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener')}>
          <Icon name="compartilhar" size={20} />
          Enviar no WhatsApp
        </Button>
        <div className={s.row}>
          {canShare && (
            <Button variant="secondary" onClick={() => void navigator.share({ title: name || 'Bodeleve', text, url }).catch(() => undefined)}>
              <Icon name="compartilhar" size={18} />
              Compartilhar
            </Button>
          )}
          <Button variant="secondary" onClick={() => void copy()}>
            <Icon name={copied ? 'confirmar' : 'copiar'} size={18} />
            {copied ? 'Link copiado' : 'Copiar link'}
          </Button>
        </div>
      </div>
      <span className="sr-only" role="status">
        {copied ? 'Link do cardápio copiado' : ''}
      </span>
    </div>
  )
}
