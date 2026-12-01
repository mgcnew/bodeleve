// Service worker da Bodeleve: deixa o app instalável e abrindo mesmo com internet ruim.
// - Páginas: rede primeiro; sem rede, usa a última cópia do app (é uma página só, as rotas rodam no navegador).
// - Arquivos de /assets (nome com hash, nunca mudam): cópia guardada primeiro, rede se não tiver. A busca ignora
//   o cabeçalho Vary (o servidor manda Vary: Origin e a cópia da instalação foi pedida sem Origin).
// - Dados (Supabase, outros domínios) e tudo que não é GET passam direto: nada de dado de venda ou pedido fica guardado aqui.
// - Na instalação guarda o app inteiro (os 4 ambientes), para abrir sem internet até o que nunca foi aberto no aparelho.
// O build (vite.config.ts) troca VERSAO e ARQUIVOS pela lista real de /assets; em desenvolvimento o service worker não liga.
const VERSAO = 'dev'
const ARQUIVOS = []
const CACHE = `bodeleve-${VERSAO}`

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(['/', ...ARQUIVOS]))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin || url.pathname === '/sw.js') return

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put('/', copy))
          }
          return res
        })
        .catch(() => caches.match('/', { ignoreVary: true }).then((r) => r ?? Response.error())),
    )
    return
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(req, { ignoreVary: true }).then(
        (hit) =>
          hit ??
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone()
              caches.open(CACHE).then((c) => c.put(req, copy))
            }
            return res
          }),
      ),
    )
  }
})
