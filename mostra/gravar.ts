import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'
import type { Dart, Multiplier } from '../src/game/dart.ts'
import type { Match, Mode } from '../src/game/match.ts'

/*
 * npm run gravar: takes the pictures and GIFs of the README from the app itself, in a browser without a
 * window. The clock of the page is ours, so every frame is exact however slow the computer is. Needs ffmpeg.
 */
const OUT = 'docs/imagens'
const FPS = 20
const PLAYERS = ['Ana', 'Rui']

const dart = (s: string): Dart => (s === '-' ? { n: 0, mult: 1 } : {
  n: Number(s.replace(/^[TD]/, '')),
  mult: (s[0] === 'T' ? 3 : s[0] === 'D' ? 2 : 1) as Multiplier,
})
const game = (mode: Mode, visits: string[], startedAt = 1): Match => ({
  startedAt,
  config: { mode, doubleOut: true, players: PLAYERS },
  visits: visits.map((v) => (v ? v.split(' ').map(dart) : [])),
})

/** The last visit is thrown dart by dart. */
const GIFS: { name: string; mode: Mode; visits: string[]; ms: number }[] = [
  { name: '180', mode: 501, visits: ['20 5 T19', 'T20 1 20', 'T20 T20 T20'], ms: 5300 },
  { name: '100', mode: 501, visits: ['20 5 T19', 'T20 1 20', 'T20 20 20'], ms: 2300 },
  { name: '101-139', mode: 501, visits: ['20 5 T19', 'T20 1 20', 'T20 T20 15'], ms: 2600 },
  { name: '140-159', mode: 501, visits: ['20 5 T19', 'T20 1 20', 'T20 T20 20'], ms: 3100 },
  { name: '160-179', mode: 501, visits: ['20 5 T19', 'T20 1 20', 'T20 T20 T19'], ms: 3500 },
  { name: 'shanghai', mode: 501, visits: ['20 5 T19', 'T20 1 20', '20 D20 T20'], ms: 3500 },
  { name: 'ganhar', mode: 301, visits: ['T20 T20 T20', 'T20 20 5', 'T20 1 D10', 'T19 20 1', 'D20'], ms: 3600 },
]
const HISTORY = [
  game(301, ['T20 T20 T20', 'T20 20 5', 'T20 1 D10', 'T19 20 1', 'D20'], Date.UTC(2026, 11, 30, 21, 40)),
  game(301, ['20 5 1', 'T20 T20 20', '20 20 5', 'T20 T17 5', '19 7 3', '5 D20'], Date.UTC(2026, 11, 30, 21, 15)),
]
const PICTURES: { name: string; match: Match | null; click?: string }[] = [
  { name: 'inicio', match: null },
  { name: 'fechar', match: game(501, ['T20 T20 T20', 'T20 20 20', 'T20 T17 D25', 'T19 T19 20', 'T20']) },
  { name: 'cricket', match: game('cricket', ['T20 20 19', 'T19 19 18', 'T18 17 -', 'T17 16 D16', '25 T15 -', 'T20 D25 17', 'T20']) },
  { name: 'rondas', match: game(501, ['T20 20 20', '20 5 T19', 'T20 T20 15', 'T19 19 7', 'T20 T20 T20', 'T20 T18 3', '19']), click: 'Rondas do jogo' },
]

/** Runs in the page before the app: time only moves when `__tick` says so. */
function ownClock() {
  let now = 1000
  let id = 1
  const waiting = new Map<number, { at: number; run: (now: number) => void }>()
  const born = new Map<Animation, number>()
  const real = window.setTimeout.bind(window)
  performance.now = () => now
  window.requestAnimationFrame = (run) => { waiting.set(++id, { at: now + 1, run }); return id }
  window.cancelAnimationFrame = (i) => void waiting.delete(i)
  window.setTimeout = ((run: () => void, ms = 0, ...rest: unknown[]) => {
    if (ms < 20) return real(run, ms, ...rest)
    waiting.set(++id, { at: now + ms, run })
    return id
  }) as typeof window.setTimeout
  const clear = window.clearTimeout.bind(window)
  window.clearTimeout = (i) => { if (typeof i !== 'number' || !waiting.delete(i)) clear(i) }
  const settle = () => new Promise<void>((done) => real(done, 12))
  const pose = () => {
    for (const a of document.getAnimations()) {
      if (!born.has(a)) { born.set(a, now); a.pause() }
      const end = Number(a.effect?.getComputedTiming().endTime ?? 0)
      const at = now - (born.get(a) ?? now)
      if (at >= end) a.finish()
      else a.currentTime = at
    }
  }
  Object.assign(window, {
    __tick: async (ms: number) => {
      now += ms
      for (const [i, w] of [...waiting]) if (w.at <= now) { waiting.delete(i); w.run(now) }
      await settle()
      pose()
    },
    __show: async (match: unknown) => {
      const newValue = JSON.stringify(match)
      localStorage.setItem('dardos.match', newValue)
      dispatchEvent(new StorageEvent('storage', { key: 'dardos.match', newValue }))
      await settle()
      pose()
    },
  })
}

const chrome = ['ProgramFiles', 'ProgramFiles(x86)', 'LOCALAPPDATA'].flatMap((where) => {
  const root = process.env[where]
  return root ? ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe'].map((exe) => join(root, exe)) : []
}).find((exe) => existsSync(exe))
if (!chrome) throw new Error('Preciso do Chrome ou do Edge.')

const work = mkdtempSync(join(tmpdir(), 'triplo-gravar-'))
const server = await createServer({ server: { host: 'localhost', port: 5192, hmr: false }, logLevel: 'error' })
await server.listen()
const base = server.resolvedUrls?.local[0] ?? 'http://localhost:5192/'
const browser = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', '--no-first-run', '--lang=pt-PT', `--user-data-dir=${join(work, 'perfil')}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] })
const endpoint = await new Promise<string>((done, fail) => {
  let said = ''
  browser.stderr.on('data', (d: Buffer) => {
    said += d.toString()
    const found = /ws:\/\/\S+/.exec(said)
    if (found) done(found[0])
  })
  browser.on('exit', () => fail(new Error(`O navegador fechou: ${said}`)))
})

const socket = new WebSocket(endpoint)
await new Promise((done) => socket.addEventListener('open', done))
interface Answer { id?: number; error?: { message: string }; result?: Record<string, unknown> }
const pending = new Map<number, (a: Answer) => void>()
let count = 0
socket.addEventListener('message', (e) => {
  const answer = JSON.parse(String(e.data)) as Answer
  if (answer.id) pending.get(answer.id)?.(answer)
})

/** A page of its own, with nothing saved. */
async function newPage(history: Match[], match: Match | null, deviceScaleFactor: number) {
  const raw = (method: string, params: object, sessionId?: string) => new Promise<Record<string, unknown>>((done, fail) => {
    const id = ++count
    pending.set(id, (a) => { pending.delete(id); if (a.error) fail(new Error(`${method}: ${a.error.message}`)); else done(a.result ?? {}) })
    socket.send(JSON.stringify({ id, method, params, sessionId }))
  })
  const { browserContextId } = await raw('Target.createBrowserContext', {})
  const { targetId } = await raw('Target.createTarget', { url: 'about:blank', browserContextId })
  const session = String((await raw('Target.attachToTarget', { targetId, flatten: true })).sessionId)
  const send = (method: string, params: object = {}) => raw(method, params, session)
  const run = async (expression: string) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails))
    return (r.result as { value?: unknown }).value
  }
  const seed = `localStorage.setItem('dardos.history', ${JSON.stringify(JSON.stringify(history))});` +
    (match ? `localStorage.setItem('dardos.match', ${JSON.stringify(JSON.stringify(match))});` : '')
  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor, mobile: true })
  await send('Emulation.setTimezoneOverride', { timezoneId: 'Europe/Lisbon' })
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${ownClock.toString()})();${seed}` })
  await send('Page.navigate', { url: base })
  for (let i = 0; i < 100 && !(await run(`!!document.querySelector('main') && document.fonts.status === 'loaded'`)); i++) await new Promise((r) => setTimeout(r, 100))
  return {
    run,
    tick: (ms: number) => run(`__tick(${ms})`),
    show: (m: Match) => run(`__show(${JSON.stringify(m)})`),
    shoot: async () => Buffer.from(String((await send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true })).data), 'base64'),
  }
}

function ffmpeg(...args: string[]) {
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { encoding: 'utf8' })
  if (r.status !== 0) throw new Error(r.stderr || 'ffmpeg falhou')
}

async function film({ name, mode, visits, ms }: (typeof GIFS)[number]) {
  const folder = join(work, name)
  mkdirSync(folder)
  const full = game(mode, visits)
  const upTo = (n: number): Match => ({ ...full, visits: full.visits.map((v, i, all) => (i === all.length - 1 ? v.slice(0, n) : v)) })
  const darts = full.visits.at(-1)?.length ?? 0
  const page = await newPage([], upTo(0), 1)
  for (let i = 0; i < 20; i++) await page.tick(100)
  let n = 0
  const roll = async (length: number) => {
    for (let t = 0; t < length; t += 1000 / FPS) {
      writeFileSync(join(folder, `${String(n++).padStart(4, '0')}.png`), await page.shoot())
      await page.tick(1000 / FPS)
    }
  }
  await roll(500)
  for (let d = 1; d <= darts; d++) {
    await page.show(upTo(d))
    await roll(d < darts ? 650 : ms)
  }
  const gif = join(OUT, `${name}.gif`)
  ffmpeg('-framerate', String(FPS), '-i', join(folder, '%04d.png'), '-filter_complex',
    'scale=300:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=160:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle', gif)
  console.info(`${gif} ${n} imagens, ${Math.round(statSync(gif).size / 1024)} KB`)
}

async function photograph({ name, match, click }: (typeof PICTURES)[number]) {
  const page = await newPage(match ? [] : HISTORY, match, 2)
  if (click) await page.run(`document.querySelector('[aria-label="${click}"]').click()`)
  await page.tick(100)
  await page.run('document.activeElement?.blur()')
  for (let i = 0; i < 20; i++) await page.tick(100)
  const png = join(work, `${name}.png`)
  writeFileSync(png, await page.shoot())
  ffmpeg('-i', png, '-vf', 'scale=585:-1:flags=lanczos', '-q:v', '2', join(OUT, `${name}.jpg`))
}

try {
  await Promise.all([...PICTURES.map(photograph), ...GIFS.map(film)])
} finally {
  socket.close()
  const closed = new Promise((done) => browser.once('exit', done))
  browser.kill()
  await closed
  await server.close()
  rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
}
