// Type declarations for the two picture decoders that ship none (refocus 4D.3).

declare module 'utif' {
  interface Ifd {
    width: number
    height: number
    [tag: string]: unknown
  }
  const UTIF: {
    decode(buffer: ArrayBuffer | Uint8Array): Ifd[]
    decodeImage(buffer: ArrayBuffer | Uint8Array, ifd: Ifd): void
    toRGBA8(ifd: Ifd): Uint8Array
  }
  export default UTIF
}

declare module 'heic-decode' {
  interface Decoded {
    width: number
    height: number
    data: Uint8ClampedArray
  }
  interface Decode {
    (input: { buffer: ArrayBuffer | Uint8Array }): Promise<Decoded>
    /** Each image's size, before any is decoded. */
    all(input: {
      buffer: ArrayBuffer | Uint8Array
    }): Promise<{ width: number; height: number; decode(): Promise<Decoded> }[]>
  }
  const decode: Decode
  export default decode
}
