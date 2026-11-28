import { useMediaQuery } from '@/lib/useMediaQuery'
import { Pedido as PedidoMobile } from './Pedido'
import { Pedidos as PedidosMobile } from './Pedidos'
import { PedidosDesktop } from './PedidosDesktop'

/** Celular e tablet: lista e, ao tocar, a página do pedido. Computador: lista e pedido lado a lado, na mesma tela. */
export function Pedidos() {
  return useMediaQuery('(min-width: 1024px)') ? <PedidosDesktop /> : <PedidosMobile />
}

export function Pedido() {
  return useMediaQuery('(min-width: 1024px)') ? <PedidosDesktop /> : <PedidoMobile />
}
