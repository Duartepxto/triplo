import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { makeGarage, random, takePicture } from '../../sim/scene.ts'
import { spoil, type Trouble } from '../../sim/video.ts'
import { dartAt } from '../game/board.ts'
import { readModel, type ModelInfo } from './model.ts'
import type { Picture } from './picture.ts'
import { makeWatcher, type Happening } from './watcher.ts'

describe('watching a video', () => {
  it('sees the dart once, ignores an arm in front, and notices when the dart is taken out', () => {
    const g = makeGarage(1000)
    const info = JSON.parse(readFileSync('public/modelo/modelo.json', 'utf8')) as ModelInfo
    const look = makeWatcher(readModel(info, new Uint8Array(readFileSync('public/modelo/modelo.bin')).buffer))
    const empty = takePicture(g, 0)
    const dart = takePicture(g, 1)
    const arm: Picture = { ...dart, data: new Uint8ClampedArray(dart.data) }
    for (let y = 300; y < arm.height; y++) for (let x = 500; x < 640; x++) arm.data.set([200, 150, 120, 255], (y * arm.width + x) * 4)

    let time = 0
    const play = (p: Picture): Happening[] => Array.from({ length: 12 }, () => look(p, (time += 125))).flat()
    const kinds = (list: Happening[]) => list.map((h) => (h.kind === 'state' ? h.state : h.kind))

    expect(kinds(play(empty))).toEqual(['board', 'ready'])
    const thrown = play(dart)
    expect(kinds(thrown)).toEqual(['dart'])
    const [x, y] = g.darts[0]!.tip
    expect(thrown[0]).toMatchObject({ dart: dartAt(x, y) })
    expect(kinds(play(arm))).toEqual(['blocked'])
    expect(kinds(play(dart))).toEqual(['ready'])
    expect(kinds(play(empty))).toEqual(['cleared'])
  }, 60_000)
  const g = makeGarage(1000)
  const empty = takePicture(g, 0)
  const dart = takePicture(g, 1)
  it.each<Trouble>(['treme', 'pisca', 'escuro', 'empurrado'])('still sees the dart, and nothing else, when the video is %s', (trouble) => {
    const info = JSON.parse(readFileSync('public/modelo/modelo.json', 'utf8')) as ModelInfo
    const look = makeWatcher(readModel(info, new Uint8Array(readFileSync('public/modelo/modelo.bin')).buffer))
    const rnd = random(1)
    // It ends after the twelfth second, when the knock comes.
    let time = 9000
    const play = (p: Picture) => Array.from({ length: 16 }, () => look(spoil({ ...p, data: new Uint8ClampedArray(p.data) }, trouble, (time += 125), rnd), time)).flat().filter((h) => h.kind === 'dart' || h.kind === 'cleared')
    expect(play(empty)).toEqual([])
    const [x, y] = g.darts[0]!.tip
    expect(play(dart)).toMatchObject([{ kind: 'dart', dart: dartAt(x, y) }])
    expect(play(empty)).toMatchObject([{ kind: 'cleared' }])
  }, 60_000)
})
