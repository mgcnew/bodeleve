import { useCallback, useEffect, useRef, useState } from 'react'

type State<T> = { status: 'loading' } | { status: 'error'; error: unknown } | { status: 'ready'; data: T }

// Última resposta de cada tela que pediu cache: voltar para uma página já vista mostra o conteúdo na hora
// (sem esqueleto) e atualiza em silêncio por baixo.
const memory = new Map<string, unknown>()

/**
 * Carrega dados de um serviço com estados de carregando e erro.
 * `retry` recarrega mostrando o esqueleto; `reload` atualiza em silêncio (sem piscar a tela).
 * `cacheKey` guarda a resposta na memória: na volta à tela ela já nasce pronta e é revalidada.
 */
export function useAsync<T>(load: () => Promise<T>, deps: unknown[], cacheKey?: string) {
  const mem = (k: string) => (cacheKey && memory.has(`${cacheKey}:${k}`) ? ({ status: 'ready', data: memory.get(`${cacheKey}:${k}`) as T } as State<T>) : null)
  const depsKey = JSON.stringify(deps)
  const [state, setState] = useState<State<T>>(() => mem(depsKey) ?? { status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [tick, setTick] = useState(0)
  const lastKey = useRef(`0:${depsKey}`)
  const key = `${attempt}:${depsKey}`

  useEffect(() => {
    let alive = true
    // só mostra o esqueleto na primeira carga e em "tentar de novo"; atualização em silêncio não
    if (lastKey.current !== key) setState(attempt === 0 ? (mem(depsKey) ?? { status: 'loading' }) : { status: 'loading' })
    lastKey.current = key
    load().then(
      (data) => {
        if (cacheKey) memory.set(`${cacheKey}:${depsKey}`, data)
        if (alive) setState({ status: 'ready', data })
      },
      (error: unknown) => alive && setState((s) => (s.status === 'ready' ? s : { status: 'error', error })),
    )
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, attempt, tick])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  const reload = useCallback(() => setTick((n) => n + 1), [])
  return { ...state, retry, reload }
}
