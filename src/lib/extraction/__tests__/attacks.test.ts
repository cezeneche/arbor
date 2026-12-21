// Refocus 5.6: each reader reviewed as an attacker would. A file built to
// exhaust memory or time is refused quickly, before anything is unpacked or
// decoded, and nothing is guessed from it.
import { PNG } from 'pngjs'
import UTIF from 'utif'
import mammoth from 'mammoth'
import { decodePicture, DamagedPicture } from '../picture-clean'
import { readTable } from '../table-reader'
import { readTextDocument } from '../text-documents'

const quick = async <T>(f: () => Promise<T> | T): Promise<{ out: T | Error; ms: number }> => {
  const started = Date.now()
  try {
    return { out: await f(), ms: Date.now() - started }
  } catch (e) {
    return { out: e as Error, ms: Date.now() - started }
  }
}

describe('pictures that claim to be enormous', () => {
  it('a PNG declaring 60,000 × 60,000 pixels is refused before it is decoded', async () => {
    const png = new Uint8Array(33)
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0)
    const v = new DataView(png.buffer)
    v.setUint32(8, 13)
    png.set([0x49, 0x48, 0x44, 0x52], 12) // IHDR
    v.setUint32(16, 60_000)
    v.setUint32(20, 60_000)
    png[24] = 8
    png[25] = 6
    const read = jest.spyOn(PNG.sync, 'read')
    const { out, ms } = await quick(() => decodePicture(png, 'png'))
    expect(out).toBeInstanceOf(DamagedPicture)
    expect(read).not.toHaveBeenCalled()
    expect(ms).toBeLessThan(500)
  })

  it('a TIFF declaring 100,000 × 100,000 pixels is refused before it is decoded', async () => {
    const t = new Uint8Array(8 + 2 + 2 * 12 + 4)
    const v = new DataView(t.buffer)
    t.set([0x49, 0x49, 0x2a, 0x00], 0)
    v.setUint32(4, 8, true)
    v.setUint16(8, 2, true)
    const entry = (i: number, tag: number, value: number) => {
      const at = 10 + i * 12
      v.setUint16(at, tag, true)
      v.setUint16(at + 2, 4, true) // LONG
      v.setUint32(at + 4, 1, true)
      v.setUint32(at + 8, value, true)
    }
    entry(0, 256, 100_000)
    entry(1, 257, 100_000)
    const decodeImage = jest.spyOn(UTIF, 'decodeImage')
    const { out, ms } = await quick(() => decodePicture(t, 'tiff'))
    expect(out).toBeInstanceOf(DamagedPicture)
    expect(decodeImage).not.toHaveBeenCalled()
    expect(ms).toBeLessThan(500)
  })

  it('a HEIC whose picture claims to be enormous is never decoded', async () => {
    const decode = jest.fn()
    const whole = jest.fn()
    let isolated: typeof decodePicture = decodePicture
    jest.isolateModules(() => {
      jest.doMock('heic-decode', () => {
        const all = async () => [{ width: 90_000, height: 90_000, decode }]
        return { __esModule: true, default: Object.assign(whole, { all }) }
      })
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- isolateModules needs a synchronous load
      isolated = require('../picture-clean').decodePicture
    })
    await expect(isolated(new Uint8Array([0, 0, 0, 0x18]), 'heic')).rejects.toThrow()
    expect(decode).not.toHaveBeenCalled()
    expect(whole).not.toHaveBeenCalled()
  })
})

describe('exports that claim more than they hold', () => {
  it('a dBase file declaring four billion empty records is refused at once', async () => {
    const b = new Uint8Array(32 + 32 + 1 + 1)
    const v = new DataView(b.buffer)
    b[0] = 0x03
    v.setUint32(4, 4_000_000_000, true) // records
    v.setUint16(8, 65, true) // header length
    v.setUint16(10, 0, true) // record length: zero
    b.set(new TextEncoder().encode('LITRES'), 32)
    b[32 + 11] = 'N'.charCodeAt(0)
    b[32 + 16] = 10
    b[64] = 0x0d
    const { out, ms } = await quick(() => readTable(b, 'dbf'))
    expect(out).toEqual({ refused: expect.any(String) })
    expect(ms).toBeLessThan(500)
  })
})

describe('a Word document built as a zip bomb', () => {
  it('is refused before it is unpacked', async () => {
    const name = new TextEncoder().encode('word/document.xml')
    const header = new Uint8Array(46)
    const view = new DataView(header.buffer)
    view.setUint32(0, 0x02014b50, true)
    view.setUint32(20, 1000, true)
    view.setUint32(24, 4_000_000_000, true)
    view.setUint16(28, name.length, true)
    const end = new Uint8Array(22)
    const endView = new DataView(end.buffer)
    endView.setUint32(0, 0x06054b50, true)
    endView.setUint16(10, 1, true)
    endView.setUint32(12, header.length + name.length, true)
    endView.setUint32(16, 4, true)
    const bomb = new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...header, ...name, ...end])
    const open = jest.spyOn(mammoth, 'convertToHtml')
    const { out, ms } = await quick(() => readTextDocument(bomb, 'docx'))
    expect(out).toMatchObject({ pages: [], unreadable: 'broken' })
    expect(open).not.toHaveBeenCalled()
    expect(ms).toBeLessThan(500)
  })
})
