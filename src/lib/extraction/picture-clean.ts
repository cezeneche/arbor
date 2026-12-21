// Layer 1. A picture made easier to read (refocus 4D.3). Pure: bytes in, PNG
// bytes out. The original is always the stored source; what this produces is
// only what is read, and is never stored.
//
// The clean-up that measured best on a faded receipt (0 of 6 figures read
// without it, 6 of 6 with it): grey, a light blur to calm the grain, then the
// contrast stretched from the 1st to the 99th percentile. Flattening the
// background as well made it worse, so it is not done.
//
// iPhone HEIC and TIFF pictures are turned into PNG for the engine. A picture
// that cannot be decoded is damaged, and is refused politely.
import jpeg from 'jpeg-js'
import { PNG } from 'pngjs'
import UTIF from 'utif'
import heicDecode from 'heic-decode'

export type PictureKind = 'jpeg' | 'png' | 'heic' | 'tiff'

export const PICTURE_KINDS: Record<string, PictureKind> = {
  'image/jpeg': 'jpeg',
  'image/png': 'png',
  'image/heic': 'heic',
  'image/tiff': 'tiff',
}

/** Largest picture decoded, in pixels: a phone photo is about 12 million. */
const MAX_PIXELS = 50_000_000

export class DamagedPicture extends Error {
  constructor() {
    super('The picture could not be opened.')
    this.name = 'DamagedPicture'
  }
}

export interface Pixels {
  width: number
  height: number
  /** RGBA, four bytes a pixel. */
  data: Uint8Array
}

/**
 * The size a picture declares, read before it is decoded (refocus 5.6), or
 * null when it cannot be told without decoding (JPEG, checked by its decoder).
 * A small file can declare an enormous picture: decoding it first would try to
 * take gigabytes of memory.
 */
function declaredPixels(bytes: Uint8Array, kind: PictureKind): number | null {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (kind === 'png') {
    if (bytes.length < 24 || String.fromCharCode(...bytes.subarray(12, 16)) !== 'IHDR') return Infinity
    return v.getUint32(16) * v.getUint32(20)
  }
  if (kind === 'tiff') {
    const ifd = UTIF.decode(bytes)[0] as { t256?: number[]; t257?: number[] } | undefined
    const w = ifd?.t256?.[0]
    const h = ifd?.t257?.[0]
    return w && h ? w * h : Infinity
  }
  return null
}

export async function decodePicture(bytes: Uint8Array, kind: PictureKind): Promise<Pixels> {
  try {
    const declared = declaredPixels(bytes, kind)
    if (declared !== null && declared > MAX_PIXELS) throw new DamagedPicture()
    let out: Pixels
    if (kind === 'jpeg') {
      const d = jpeg.decode(bytes, {
        useTArray: true,
        maxMemoryUsageInMB: 1024,
        maxResolutionInMP: MAX_PIXELS / 1e6,
      })
      out = { width: d.width, height: d.height, data: d.data }
    } else if (kind === 'png') {
      const d = PNG.sync.read(Buffer.from(bytes))
      out = { width: d.width, height: d.height, data: new Uint8Array(d.data) }
    } else if (kind === 'tiff') {
      const ifds = UTIF.decode(bytes)
      if (!ifds[0]) throw new DamagedPicture()
      UTIF.decodeImage(bytes, ifds[0])
      out = { width: ifds[0].width, height: ifds[0].height, data: UTIF.toRGBA8(ifds[0]) }
    } else {
      // The size first, from libheif's list of images; decoded only if it fits.
      const [image] = await heicDecode.all({ buffer: bytes })
      if (!image || image.width * image.height > MAX_PIXELS) throw new DamagedPicture()
      const d = await image.decode()
      out = {
        width: d.width,
        height: d.height,
        data: new Uint8Array(d.data.buffer, d.data.byteOffset, d.data.byteLength),
      }
    }
    if (
      !out.width ||
      !out.height ||
      out.width * out.height > MAX_PIXELS ||
      out.data.length < out.width * out.height * 4
    ) {
      throw new DamagedPicture()
    }
    return out
  } catch {
    throw new DamagedPicture()
  }
}

export function encodePng(p: Pixels): Uint8Array {
  const png = new PNG({ width: p.width, height: p.height })
  png.data = Buffer.from(p.data.buffer, p.data.byteOffset, p.width * p.height * 4)
  return new Uint8Array(PNG.sync.write(png))
}

function grey(p: Pixels): Float32Array {
  const g = new Float32Array(p.width * p.height)
  for (let i = 0; i < g.length; i++) {
    g[i] = 0.299 * p.data[i * 4] + 0.587 * p.data[i * 4 + 1] + 0.114 * p.data[i * 4 + 2]
  }
  return g
}

/** A separable box blur of the given radius, edges held. */
function blur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(w * h)
  const out = new Float32Array(w * h)
  const at = (v: number, max: number) => Math.min(max - 1, Math.max(0, v))
  for (let y = 0; y < h; y++) {
    let s = 0
    for (let x = -r; x <= r; x++) s += src[y * w + at(x, w)]
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = s / (2 * r + 1)
      s += src[y * w + at(x + r + 1, w)] - src[y * w + at(x - r, w)]
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0
    for (let y = -r; y <= r; y++) s += tmp[at(y, h) * w + x]
    for (let y = 0; y < h; y++) {
      out[y * w + x] = s / (2 * r + 1)
      s += tmp[at(y + r + 1, h) * w + x] - tmp[at(y - r, h) * w + x]
    }
  }
  return out
}

/** From the 1st to the 99th percentile, spread over the whole range. */
function stretch(src: Float32Array): Float32Array {
  const sorted = Float32Array.from(src).sort()
  const lo = sorted[Math.floor(sorted.length * 0.01)]
  const hi = sorted[Math.floor(sorted.length * 0.99)]
  const span = Math.max(1, hi - lo)
  return src.map(v => Math.max(0, Math.min(255, ((v - lo) * 255) / span)))
}

function fromGrey(g: Float32Array, w: number, h: number): Pixels {
  const data = new Uint8Array(w * h * 4)
  for (let i = 0; i < w * h; i++) {
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = g[i]
    data[i * 4 + 3] = 255
  }
  return { width: w, height: h, data }
}

/** The cleaned picture: grey, lightly blurred, contrast stretched. */
export function cleanPixels(p: Pixels): Pixels {
  return fromGrey(stretch(blur(grey(p), p.width, p.height, 2)), p.width, p.height)
}

/** The picture turned a quarter, half or three quarters clockwise. */
export function rotatePixels(p: Pixels, quarters: 1 | 2 | 3): Pixels {
  const { width: w, height: h, data } = p
  const nw = quarters === 2 ? w : h
  const nh = quarters === 2 ? h : w
  const out = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [nx, ny] =
        quarters === 1 ? [h - 1 - y, x] : quarters === 2 ? [w - 1 - x, h - 1 - y] : [y, w - 1 - x]
      out.set(data.subarray((y * w + x) * 4, (y * w + x) * 4 + 4), (ny * nw + nx) * 4)
    }
  }
  return { width: nw, height: nh, data: out }
}
