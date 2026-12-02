import { defineConfig } from '@playwright/test'
import { readFileSync } from 'node:fs'

// Config de `pnpm demo` (scripts/demo.ts): sin navegador ni servidor, solo
// para lanzar el script con TypeScript.
function cargarEnv(archivo: string) {
  let contenido: string
  try {
    contenido = readFileSync(archivo, 'utf-8')
  } catch {
    return
  }
  for (const linea of contenido.split('\n')) {
    const match = linea.match(/^([A-Z][A-Z0-9_]*)=(.*)$/)
    if (match) process.env[match[1]!] ??= match[2]
  }
}
cargarEnv('.env')
cargarEnv('.env.test.local')
cargarEnv('.env.demo.local')

export default defineConfig({
  testDir: '.',
  testMatch: 'demo.ts',
  reporter: 'list',
  workers: 1,
  retries: 0
})
