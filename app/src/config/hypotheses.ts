/**
 * Hipóteses (H-*) de docs/DECISIONS.md usadas nas telas.
 * Hipótese não é regra: ficam aqui para trocar sem refazer telas.
 * Quando uma for confirmada ou mudar, atualize também DECISIONS.md.
 */
import type { Cents } from '@/domain/money'

export const hypotheses = {
  /**
   * D19 — como o cliente fecha o pedido na loja.
   * 'whatsapp': só retirada na loja; o pedido é salvo e a mensagem sai pronta para o WhatsApp da casa (fase atual, sem entrega).
   * 'complete': checkout completo com entrega, pagamento e código de confirmação (para quando a casa crescer).
   */
  checkoutMode: 'whatsapp' as 'whatsapp' | 'complete',
  /** H-L1 — taxa de entrega fixa de exemplo, mostrada como "estimada" (Q6) */
  deliveryFee: 800 as Cents,
  /** H-L2 — retirada na loja sem custo (Q7) */
  pickupFee: 0 as Cents,
  /** H-L7 — janelas de entrega e retirada de exemplo (Q7) */
  deliveryWindows: [
    { id: 'asap', title: 'O quanto antes', sub: 'Hoje, em 40 a 60 minutos' },
    { id: 'afternoon', title: 'Hoje à tarde', sub: 'Entre 17h e 18h' },
    { id: 'tomorrow', title: 'Amanhã cedo', sub: 'Entre 9h e 10h' },
  ],
  pickupWindows: [
    { id: 'asap', title: 'Assim que estiver pronto', sub: 'Avisamos pelo WhatsApp' },
    { id: 'afternoon', title: 'Hoje à tarde', sub: 'Entre 17h e 18h' },
  ],
  /** H-L8 — Pix agora; cartão ou dinheiro ao receber; sem cartão online (Q8) */
  payNow: ['pix'],
  payOnDelivery: ['card_on_delivery', 'cash'],
  /** H-L4 / H-E5 — código de confirmação de entrega */
  deliveryCodeLength: 4,
  /** H-L10 / H-E1 — código de login por WhatsApp */
  loginCodeLength: 4,
  /** H-G26 — valor pago ao parceiro por entrega; minutos até voltar para a loja (Q11) */
  partnerFeePerDelivery: 900 as Cents,
  partnerAcceptTimeoutMin: 10,
  /** H-E6 — devolução paga metade ao parceiro (Q11) */
  partnerReturnFee: 450 as Cents,
  /** H-P2 — atalhos de peso no PDV, em gramas; ajuste fino (Q2) */
  weightShortcutsG: [250, 500, 1000],
  weightStepG: 50,
  /** H-G30 — categorias da entrada ou saída lançada à mão no financeiro (P6) */
  manualOutCategories: ['Fornecedor e insumos', 'Aluguel', 'Energia, água e gás', 'Salários e diárias', 'Impostos e taxas', 'Manutenção', 'Embalagens', 'Transporte', 'Outras saídas'],
  manualInCategories: ['Venda fora do sistema', 'Dinheiro do dono', 'Reembolso', 'Outras entradas'],
  /** formas de pagamento oferecidas no lançamento manual e na baixa de contas */
  manualMethods: ['Pix', 'Dinheiro', 'Cartão', 'Transferência', 'Boleto'],
} as const

/** Identificador da casa no banco (estabelecimento) usado pelas funções públicas da loja */
export const STORE_SLUG = 'bodeleve'

/**
 * D37 — endereço público da loja, usado no "Compartilhar cardápio" da gestão. Fora do computador de
 * desenvolvimento vale o próprio endereço aberto; troque aqui quando houver domínio próprio.
 */
export const PUBLIC_STORE_URL = 'https://bodeleve.vercel.app'
