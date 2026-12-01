import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const design = fileURLToPath(new URL('../design', import.meta.url))

// Escreve no dist/sw.js a lista de arquivos do build, para o app abrir sem internet
// em qualquer ambiente (D33). A versão muda a cada build e limpa a cópia antiga.
function listaDoServiceWorker(): Plugin {
  return {
    name: 'bodeleve-sw',
    apply: 'build',
    writeBundle(options, bundle) {
      const arquivos = Object.keys(bundle)
        .filter((f) => f.startsWith('assets/'))
        .sort()
        .map((f) => `/${f}`)
      const versao = createHash('sha256').update(arquivos.join('\n')).digest('hex').slice(0, 10)
      const sw = join(options.dir ?? 'dist', 'sw.js')
      const texto = readFileSync(sw, 'utf8')
        .replace("const VERSAO = 'dev'", `const VERSAO = '${versao}'`)
        .replace('const ARQUIVOS = []', `const ARQUIVOS = ${JSON.stringify(arquivos)}`)
      writeFileSync(sw, texto)
    },
  }
}

export default defineConfig({
  plugins: [react(), listaDoServiceWorker()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // tokens.css vive em ../design e é a fonte única (CLAUDE.md)
      '@design': design,
    },
  },
  server: { fs: { allow: ['.', design] } },
})
