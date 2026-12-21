// Writes the sample files that prove the formats with no committed real file
// yet (refocus 5.1): old Excel, OpenDocument, JSON, EDI and dBase, each written
// to its own standard. The PNG is the faded receipt photo, converted. Run once;
// the files are committed. Real files from O2 join them under "real files".
//
//   node scripts/formats/make-samples.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import * as XLSX from 'xlsx'

const OUT = 'src/lib/extraction/__tests__/fixtures/samples'
mkdirSync(OUT, { recursive: true })

// Case 19's delivery workbook, saved again as .xls and .ods.
const book = XLSX.read(readFileSync('eval/arbor_messy/inputs/19_deliveries.xlsx'), { type: 'buffer' })
writeFileSync(`${OUT}/deliveries.xls`, XLSX.write(book, { type: 'buffer', bookType: 'biff8' }))
writeFileSync(`${OUT}/deliveries.ods`, XLSX.write(book, { type: 'buffer', bookType: 'ods' }))

// The XML goods receipts, as a JSON export.
writeFileSync(
  `${OUT}/goods-receipts.json`,
  JSON.stringify(
    {
      exportedBy: 'ERP',
      receipts: [
        {
          id: 'GR-2026-0412',
          deliveryNote: 'DN-1101',
          deliveryDate: '2026-04-14',
          supplier: 'Borusan Mannesmann',
          material: 'Welded tube 48.3 x 3.2',
          quantity: 4120,
          unit: 'kg',
        },
        {
          id: 'GR-2026-0413',
          deliveryNote: 'DN-1102',
          deliveryDate: '2026-04-15',
          supplier: 'Icdas Celik & Co',
          material: 'Rebar B500C',
          quantity: 18.64,
          unit: 't',
        },
      ],
    },
    null,
    2,
  ) + '\n',
)

// An X12 856 despatch advice.
writeFileSync(
  `${OUT}/despatch.edi`,
  'ISA*00*          *00*          *ZZ*SUPPLIER       *ZZ*BUYER          *260414*0930*U*00401*000000001*0*P*>~' +
    'GS*SH*SUPPLIER*BUYER*20260414*0930*1*X*004010~ST*856*0001~BSN*00*DN-1101*20260414*0930~' +
    'LIN**HS*73063077~SN1**4120*KG~PID*F****Welded tube 48.3~' +
    'LIN**HS*72142000~SN1**18640*KG~PID*F****Rebar B500C~' +
    'CTT*2~SE*10*0001~GE*1*1~IEA*1*000000001~\n',
)

// A dBase III fuel log.
function dbf(fields, records) {
  const headerLength = 32 + fields.length * 32 + 1
  const recordLength = 1 + fields.reduce((n, f) => n + f[2], 0)
  const b = new Uint8Array(headerLength + records.length * recordLength + 1)
  b[0] = 0x03
  b[1] = 126
  b[2] = 4
  b[3] = 14
  new DataView(b.buffer).setUint32(4, records.length, true)
  new DataView(b.buffer).setUint16(8, headerLength, true)
  new DataView(b.buffer).setUint16(10, recordLength, true)
  fields.forEach(([name, type, length, decimals], i) => {
    const at = 32 + i * 32
    b.set(new TextEncoder().encode(name), at)
    b[at + 11] = type.charCodeAt(0)
    b[at + 16] = length
    b[at + 17] = decimals
  })
  b[32 + fields.length * 32] = 0x0d
  records.forEach((values, r) => {
    let at = headerLength + r * recordLength
    b[at++] = 0x20
    values.forEach((v, i) => {
      const width = fields[i][2]
      const text = fields[i][1] === 'N' ? v.padStart(width) : v.padEnd(width)
      b.set(new TextEncoder().encode(text.slice(0, width)), at)
      at += width
    })
  })
  b[b.length - 1] = 0x1a
  return b
}
writeFileSync(
  `${OUT}/fuel-log.dbf`,
  dbf(
    [
      ['DATE', 'D', 8, 0],
      ['SUPPLIER', 'C', 24, 0],
      ['FUEL', 'C', 10, 0],
      ['LITRES', 'N', 10, 2],
    ],
    [
      ['20260405', 'GULF HILLTOP', 'DIESEL', '61.42'],
      ['20260409', 'GULF HILLTOP', 'DIESEL', '58.00'],
    ],
  ),
)
console.log('samples written to', OUT)
