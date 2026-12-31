import { limb } from '../../sim/video'
import { makeGarage, project, takePicture, type Garage } from '../../sim/scene'
import { dartAt, R } from '../game/board'
import type { Dart } from '../game/dart'
import type { Picture } from '../vision/picture'

/** Pictures of one simulated board for the gallery of camera screens. */
export interface Still { image: Blob; outline: [number, number][]; spots: { at: [number, number]; dart: Dart }[] }
export type Stills = Record<'empty' | 'good' | 'arm' | 'dark' | 'far', Still>

const g = makeGarage(1011)
const share = ([x, y]: [number, number], of: Garage): [number, number] => [x / of.width, y / of.height]
const draw = (p: Picture) => {
  const out = new OffscreenCanvas(p.width, p.height)
  out.getContext('2d')?.putImageData(new ImageData(p.data as Uint8ClampedArray<ArrayBuffer>, p.width, p.height), 0, 0)
  return out.convertToBlob({ type: 'image/jpeg', quality: 0.9 })
}

async function make() {
  const p = takePicture(g, 3)
  const far = { ...g, camera: { ...g.camera, focal: g.camera.focal * 0.4 } }
  const outline = (of: Garage) => Array.from({ length: 48 }, (_, i) => share(project(of, [R.doubleOut * Math.sin((i * Math.PI) / 24), -R.doubleOut * Math.cos((i * Math.PI) / 24), 0]), of))
  const spots = g.darts.map((d) => ({ at: share(project(g, d.tip), g), dart: dartAt(d.tip[0], d.tip[1]) }))
  const still = async (picture: Picture, of = g): Promise<Still> => ({ image: await draw(picture), spots, outline: outline(of) })
  const arm = { ...p, data: new Uint8ClampedArray(p.data) }
  limb(arm.data, p.width, p.height, [1450, 1000], [900, 640], 62, 44, [40, 44, 60])
  limb(arm.data, p.width, p.height, [900, 640], [690, 500], 32, 26, [224, 172, 140])
  const dark = { ...p, data: p.data.map((v, i) => (i % 4 === 3 ? 255 : v * 0.16)) }
  const all: Stills = { empty: await still(takePicture(g, 0)), good: await still(p), arm: await still(arm), dark: await still(dark), far: await still(takePicture(far, 0), far) }
  postMessage(all)
}
void make()
