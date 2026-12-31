/** What a camera or a canvas gives: four bytes a pixel. The same shape as ImageData. */
export interface Picture {
  width: number
  height: number
  data: Uint8ClampedArray
}
