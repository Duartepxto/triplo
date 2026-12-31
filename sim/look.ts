import { mkdirSync, writeFileSync } from 'node:fs'
import { dartAt } from '../src/game/board.ts'
import { label } from '../src/game/dart.ts'
import { calibrate, toPicture } from '../src/vision/calibrate.ts'
import { findDart } from '../src/vision/detect.ts'
import { png } from './png.ts'
import { makeGarage, takePicture } from './scene.ts'

/** `npm run sim:ver -- 7` draws garage number 7 and marks in blue where the program saw each point. */
const seed = Number(process.argv[2] ?? 1)
const g = makeGarage(seed)
let before = takePicture(g, 0)
let c = calibrate(before)
const marks: [number, number][] = []
g.darts.forEach((d, i) => {
  const after = takePicture(g, i + 1)
  const f = c && findDart(before, after, c)
  console.log(`${i + 1}.º dardo: era ${label(dartAt(d.tip[0], d.tip[1]))}, o programa disse ${f ? label(f.dart) : 'nada'}`)
  if (f) {
    c = f.calibration
    marks.push(toPicture(c, f.x, f.y))
  }
  before = after
})
for (const [u, v] of marks) for (let i = 0; i < 720; i++) for (const r of [11, 11.7, 12.4, 13]) {
  const x = Math.round(u + r * Math.cos((i * Math.PI) / 360))
  const y = Math.round(v + r * Math.sin((i * Math.PI) / 360))
  if (x >= 0 && y >= 0 && x < before.width && y < before.height) before.data.set([0, 150, 255, 255], (y * before.width + x) * 4)
}
mkdirSync('sim/out', { recursive: true })
writeFileSync(`sim/out/${seed}.png`, png(before))
console.log(`Imagem em sim/out/${seed}.png, câmara a ${g.angle} graus de frente`)
