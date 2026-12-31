/*
 * The one loop that takes nearly all the time of the model, written straight in WebAssembly so the
 * processor does four sums at once. The same result as the plain loop in model.ts, which stays for the
 * browsers that cannot do this.
 */

const I32 = 0x7f
const V128 = 0x7b
const VOID = 0x40

/** Unsigned LEB128, and signed for small constants. */
const u = (n: number): number[] => (n < 128 ? [n] : [(n & 127) | 128, ...u(n >> 7)])
const s = (n: number): number[] => (n >= -64 && n < 64 ? [n & 127] : [(n & 127) | 128, ...s(n >> 7)])
const get = (i: number) => [0x20, i]
const set = (i: number) => [0x21, i]
const constant = (n: number) => [0x41, ...s(n)]
const add = [0x6a]
const times = [0x6c]
const bump = (i: number, by: number) => [...get(i), ...constant(by), ...add, ...set(i)]
const loop = (body: number[]) => [0x03, VOID, ...body, 0x0b]
const again = [0x0d, 0]
const vector = (op: number, offset?: number, align = 2) => [0xfd, ...u(op), ...(offset === undefined ? [] : [align, ...u(offset)])]
const LOAD = 0, SPLAT = 9, STORE = 11, ADD = 0xe4, MUL = 0xe6

function build(): Uint8Array<ArrayBuffer> {
  // Given: input, output, weights, side of the output, bytes in a row of the input, bytes in a plane, planes.
  const [input, out, weights, n, row, plane, planes, r, q, end, p0] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const
  const p = [p0, 11, 12]
  const w = (k: number) => 13 + k
  const body = loop([
    ...Array.from({ length: 9 }, (_, k) => [...get(weights), ...vector(SPLAT, k * 4), ...set(w(k))]).flat(),
    ...get(input), ...set(p[0]!),
    ...get(p[0]!), ...get(row), ...add, ...set(p[1]!),
    ...get(p[1]!), ...get(row), ...add, ...set(p[2]!),
    ...get(out), ...set(q),
    ...get(n), ...set(r),
    ...loop([
      ...get(q), ...get(n), ...constant(4), ...times, ...add, ...set(end),
      ...loop([
        ...get(q),
        ...get(q), ...vector(LOAD, 0),
        ...Array.from({ length: 9 }, (_, k) => [...get(p[Math.floor(k / 3)]!), ...vector(LOAD, (k % 3) * 4), ...get(w(k)), ...vector(MUL), ...vector(ADD)]).flat(),
        ...vector(STORE, 0),
        ...p.flatMap((i) => bump(i, 16)),
        ...bump(q, 16),
        ...get(q), ...get(end), 0x49, ...again,
      ]),
      // Over the border, to the next row.
      ...p.flatMap((i) => bump(i, 8)),
      ...get(r), ...constant(-1), ...add, 0x22, r, ...again,
    ]),
    ...bump(weights, 36),
    ...get(input), ...get(plane), ...add, ...set(input),
    ...get(planes), ...constant(-1), ...add, 0x22, planes, ...again,
  ])
  const section = (id: number, content: number[]) => [id, ...u(content.length), ...content]
  const code = [2, 6, I32, 9, V128, ...body, 0x0b]
  const name = (t: string) => [t.length, ...[...t].map((c) => c.charCodeAt(0))]
  return new Uint8Array([
    0, 0x61, 0x73, 0x6d, 1, 0, 0, 0,
    ...section(1, [1, 0x60, 7, ...Array<number>(7).fill(I32), 0]),
    ...section(3, [1, 0]),
    ...section(5, [1, 0, 16]),
    ...section(7, [2, ...name('memory'), 2, 0, ...name('convolve'), 0, 0]),
    ...section(10, [1, ...u(code.length), ...code]),
  ])
}

interface Kernel { memory: WebAssembly.Memory; convolve: (input: number, out: number, weights: number, n: number, row: number, plane: number, planes: number) => void }

let kernel: Kernel | null | undefined
function load(): Kernel | null {
  if (kernel !== undefined) return kernel
  try {
    kernel = new WebAssembly.Instance(new WebAssembly.Module(build())).exports as unknown as Kernel
  } catch {
    kernel = null
  }
  return kernel
}

/**
 * Three by three, one step at a time, over an input that already has its border. Without the bias.
 * Null when this browser, or this size, has to go the slow way.
 */
export function convolveFast(input: Float32Array, weights: Float32Array, inputs: number, outputs: number, n: number): Float32Array | null {
  const k = n % 4 === 0 ? load() : null
  if (!k) return null
  const wide = n + 2
  const plane = n * n
  const total = (input.length + weights.length + outputs * plane) * 4
  if (k.memory.buffer.byteLength < total) k.memory.grow(Math.ceil((total - k.memory.buffer.byteLength) / 65536))
  const all = new Float32Array(k.memory.buffer)
  const w = input.length
  const o = w + weights.length
  all.set(input)
  all.set(weights, w)
  all.fill(0, o, o + outputs * plane)
  for (let i = 0; i < outputs; i++) k.convolve(0, (o + i * plane) * 4, (w + i * inputs * 9) * 4, n, wide * 4, wide * wide * 4, inputs)
  return all.slice(o, o + outputs * plane)
}
