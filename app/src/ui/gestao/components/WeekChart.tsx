import { formatCents } from '@/domain/money'

/** R$ 1,3 mil / R$ 980: cabe em cima de uma barra estreita */
function compactCents(cents: number) {
  const v = cents / 100
  return v >= 1000 ? `R$ ${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : `R$ ${Math.round(v).toLocaleString('pt-BR')}`
}
import s from './WeekChart.module.css'

const week = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

/** Barras dos últimos 7 dias (do mais antigo ao de hoje); hoje em destaque, valor em cada barra ao passar o mouse */
export function WeekChart({ days }: { days: number[] }) {
  const max = Math.max(...days, 1)
  const today = new Date()
  const total = days.reduce((n, v) => n + v, 0)
  return (
    <figure className={s.fig}>
      <figcaption className={s.cap}>
        <b>{formatCents(total)}</b>
        <span>nos últimos 7 dias</span>
      </figcaption>
      <ol className={s.bars}>
        {days.map((v, i) => {
          const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days.length - 1 - i))
          const isToday = i === days.length - 1
          return (
            <li key={i} className={`${s.col} ${isToday ? s.today : ''}`} title={`${d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })}: ${formatCents(v)}`}>
              <span className={s.value}>{compactCents(v)}</span>
              <span className={s.track}>
                <span className={s.bar} style={{ height: `${Math.max(v / max, v > 0 ? 0.04 : 0.015) * 100}%` }} />
              </span>
              <span className={s.label}>{isToday ? 'hoje' : week[d.getDay()]}</span>
            </li>
          )
        })}
      </ol>
    </figure>
  )
}
