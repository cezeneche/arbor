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
  function decode(input: { buffer: ArrayBuffer | Uint8Array }): Promise<{
    width: number
    height: number
    data: Uint8ClampedArray
  }>
  export default decode
}
