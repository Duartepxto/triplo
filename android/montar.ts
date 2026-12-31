import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

/*
 * npm run apk: puts the finished app of `dist/` inside an Android app, with the tools of the Android SDK
 * and nothing else. Signed with the development key of this computer, which stays out of the repository.
 * An update only installs over the previous one when it is signed with the same key.
 */
const first = (what: string, ...places: (string | undefined)[]) => {
  const found = places.find((p) => p && existsSync(p))
  if (!found) throw new Error(`Falta: ${what}. Instala o Android Studio.`)
  return found
}
const exe = process.platform === 'win32' ? '.exe' : ''
const sdk = first('Android SDK', process.env.ANDROID_HOME, join(process.env.LOCALAPPDATA ?? '', 'Android/Sdk'), join(homedir(), 'Library/Android/sdk'), join(homedir(), 'Android/Sdk'))
const jdk = first('Java', process.env.JAVA_HOME, 'C:/Program Files/Android/Android Studio/jbr', '/Applications/Android Studio.app/Contents/jbr/Contents/Home')
const key = first('chave de desenvolvimento do Android', join(homedir(), '.android/debug.keystore'))
const newest = (folder: string) => {
  const all = readdirSync(join(sdk, folder)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  return join(sdk, folder, all.at(-1) ?? '')
}
const tools = newest('build-tools')
const jar = join(newest('platforms'), 'android.jar')
const out = 'android/saida'
const run = (file: string, ...args: string[]) => execFileSync(file, args, { stdio: ['ignore', 'pipe', 'inherit'] }).toString()
const java = join(jdk, `bin/java${exe}`)
const aapt = join(tools, `aapt2${exe}`)

rmSync(out, { recursive: true, force: true })
mkdirSync(`${out}/classes`, { recursive: true })
cpSync('dist', `${out}/assets/web`, { recursive: true })

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }
const code = run('git', 'rev-list', '--count', 'HEAD').trim()
run(aapt, 'compile', '--dir', 'android/res', '-o', `${out}/res.zip`)
run(aapt, 'link', '-I', jar, '--manifest', 'android/AndroidManifest.xml', '--min-sdk-version', '26', '--target-sdk-version', '34',
  '--version-code', code, '--version-name', version, '-o', `${out}/base.apk`, `${out}/res.zip`)
run(join(jdk, `bin/javac${exe}`), '--release', '11', '-Xlint:-options', '-cp', jar, '-d', `${out}/classes`, 'android/src/app/triplo/Main.java')
run(java, '-cp', join(tools, 'lib/d8.jar'), 'com.android.tools.r8.D8', '--release', '--min-api', '26', '--lib', jar, '--output', out,
  ...readdirSync(`${out}/classes/app/triplo`).map((f) => `${out}/classes/app/triplo/${f}`))
// Not with aapt2, which cannot open files deep inside folders on Windows.
run(join(jdk, `bin/jar${exe}`), 'ufM', `${out}/base.apk`, '-C', out, 'classes.dex', '-C', out, 'assets')
run(join(tools, `zipalign${exe}`), '-f', '4', `${out}/base.apk`, `${out}/triplo.apk`)
run(java, '-jar', join(tools, 'lib/apksigner.jar'), 'sign', '--ks', key, '--ks-pass', 'pass:android', `${out}/triplo.apk`)
console.info(`Pronto: ${out}/triplo.apk (versão ${version}, ${code})`)
