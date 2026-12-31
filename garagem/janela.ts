import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'

/*
 * npm run visao: opens the camera and what the model recognises in a window of its own, without tabs or
 * address bar. Closing the window ends everything. Only this computer can reach it.
 */
const BROWSERS = ['ProgramFiles(x86)', 'ProgramFiles', 'LOCALAPPDATA'].flatMap((where) => {
  const root = process.env[where]
  return root ? ['Microsoft/Edge/Application/msedge.exe', 'Google/Chrome/Application/chrome.exe'].map((exe) => join(root, exe)) : []
})

const server = await createServer({ server: { host: 'localhost', port: 5191 } })
await server.listen()
const url = `${server.resolvedUrls?.local[0] ?? 'http://localhost:5191/'}#visao`
const browser = BROWSERS.find((exe) => existsSync(exe))

if (browser) {
  // A profile of its own keeps the permission for the camera, and lets us know when the window is closed.
  const window = spawn(browser, [`--app=${url}`, '--window-size=1280,800', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${join(tmpdir(), 'triplo-visao')}`], { stdio: 'ignore' })
  console.info('A janela da visão está aberta. Fecha-a para terminar.')
  window.on('error', () => console.info(`Não consegui abrir a janela. Abre ${url} no navegador.`))
  window.on('exit', () => void server.close().then(() => process.exit()))
} else {
  console.info(`Abre ${url} no navegador. Ctrl+C para terminar.`)
}
