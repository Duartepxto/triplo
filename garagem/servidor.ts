import { execFileSync } from 'node:child_process'
import { X509Certificate } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { networkInterfaces } from 'node:os'
import type { Plugin } from 'vite'

/*
 * npm run telemovel
 * Opens the app to the phones in the house, on a secure address, because browsers only give the
 * camera to those. The certificate is made here, for this computer, and never leaves it.
 */

/** This computer's addresses in the house. Virtual networks are left out, unless there is nothing else. */
function addresses(): string[] {
  const all = Object.entries(networkInterfaces()).flatMap(([name, list]) => (list ?? []).filter((i) => i.family === 'IPv4' && !i.internal).map((i) => ({ name, ip: i.address })))
  const real = all.filter(({ name, ip }) => !/virtual|vethernet|vmware|tailscale|wsl|docker|vpn/i.test(name) && !/^(192\.168\.56\.|169\.254\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip))
  return (real.length ? real : all).map((i) => i.ip)
}

function openssl(args: string[]) {
  const places = ['openssl', 'C:/Program Files/Git/mingw64/bin/openssl.exe', 'C:/Program Files/Git/usr/bin/openssl.exe', `${process.env.LOCALAPPDATA}/Programs/Git/mingw64/bin/openssl.exe`]
  for (const place of places) {
    try {
      return execFileSync(place, args, { stdio: 'pipe' })
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
    }
  }
  throw new Error('Falta o openssl, que vem com o Git. Instala o Git e tenta outra vez.')
}

export function certificate(): { key: Buffer; cert: Buffer } {
  const key = '.cert/triplo-key.pem'
  const cert = '.cert/triplo.pem'
  const mine = addresses()
  const fits = () => {
    if (!existsSync(key) || !existsSync(cert)) return false
    const c = new X509Certificate(readFileSync(cert))
    return new Date(c.validTo).getTime() > Date.now() + 864e5 && mine.every((ip) => c.checkIP(ip))
  }
  if (!fits()) {
    mkdirSync('.cert', { recursive: true })
    const names = ['DNS:localhost', 'IP:127.0.0.1', ...mine.map((ip) => `IP:${ip}`)].join(',')
    openssl(['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-days', '365', '-subj', '/CN=Triplo', '-addext', `subjectAltName=${names}`, '-addext', 'extendedKeyUsage=serverAuth', '-keyout', key, '-out', cert])
  }
  return { key: readFileSync(key), cert: readFileSync(cert) }
}

/** `garagem/<visit>/<file>`, and nothing that could point anywhere else. */
const PLACE = /^\/([a-z0-9-]{1,40})\/([a-z0-9-]{1,40}\.(?:png|json))$/
const BIGGEST = 12e6

/** Keeps the still pictures of the garage test in `fotografias/`, on this computer. */
export function savePictures(folder = 'fotografias'): Plugin {
  return {
    name: 'triplo-garagem',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/guardar', (req, res) => {
        const end = (code: number) => {
          res.statusCode = code
          res.end()
        }
        const place = PLACE.exec(req.url ?? '')
        // Another web page cannot send this header without being let in first.
        if (req.method !== 'POST' || !place || req.headers['x-triplo'] !== '1') return end(400)
        const parts: Buffer[] = []
        let size = 0
        req.on('data', (d: Buffer) => {
          size += d.length
          if (size <= BIGGEST) parts.push(d)
        })
        req.on('end', () => {
          if (size > BIGGEST) return end(413)
          mkdirSync(`${folder}/${place[1]}`, { recursive: true })
          writeFile(`${folder}/${place[1]}/${place[2]}`, Buffer.concat(parts)).then(() => end(204), () => end(500))
        })
      })
      if (server.config.mode === 'telemovel') server.httpServer?.once('listening', () => {
        const port = server.config.server.port
        server.config.logger.info(`\n  No telemóvel, na mesma rede Wi-Fi, abre um destes:\n${addresses().map((ip) => `    https://${ip}:${port}/#garagem   para testar\n    https://${ip}:${port}/           para jogar`).join('\n')}\n\n  Sem dardos: abre https://localhost:${port}/#ecra neste computador e filma-o com o telemóvel.\n`)
      })
    },
  }
}
