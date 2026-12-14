'use client'

import { useState, useRef, DragEvent } from 'react'
import { useRouter } from 'next/navigation'
import { colours, typography, spacing, textStyles } from '@/lib/design-system'
import { uploadDocument, type EarlierUpload } from '@/lib/upload/client'

const DOCUMENT_TYPES = [
  { value: 'ELECTRICITY_BILL', label: 'Electricity Bill' },
  { value: 'GAS_BILL', label: 'Gas Bill' },
  { value: 'FUEL_RECEIPT', label: 'Fuel Purchase Receipt' },
  { value: 'RENEWABLE_CERTIFICATE', label: 'Renewable Energy Certificate (REGO/REC/GO)' },
  { value: 'PRODUCTION_LOG', label: 'Production Log / Batch Record' },
  { value: 'MATERIAL_INTAKE', label: 'Material Intake Record' },
  { value: 'BILL_OF_MATERIALS', label: 'Bill of Materials' },
  { value: 'PROCESS_DATA_SHEET', label: 'Process Data Sheet' },
  { value: 'FREIGHT_INVOICE', label: 'Freight Invoice' },
  { value: 'DELIVERY_NOTE', label: 'Delivery Note' },
  { value: 'CUSTOMS_DECLARATION', label: 'Customs Declaration' },
  { value: 'BILL_OF_LADING', label: 'Bill of Lading' },
  { value: 'SUPPLIER_INVOICE', label: 'Supplier Invoice' },
  { value: 'PURCHASE_ORDER', label: 'Purchase Order' },
  { value: 'CBAM_DECLARATION', label: 'CBAM Declaration' },
  { value: 'PRODUCT_CERTIFICATE', label: 'Product Certificate' },
  { value: 'ENVIRONMENTAL_CERTIFICATE', label: 'Environmental Management Certificate' },
  { value: 'CARBON_FOOTPRINT_REPORT', label: 'Carbon Footprint Report / LCA' },
  { value: 'WASTE_RECORD', label: 'Waste Disposal Record' },
  { value: 'WATER_RECORD', label: 'Water Use Record' },
  { value: 'CROP_YIELD_RECORD', label: 'Crop Yield Record' },
  { value: 'FERTILISER_RECORD', label: 'Fertiliser Application Record' },
  { value: 'LIVESTOCK_RECORD', label: 'Livestock Record' },
  { value: 'LAND_USE_CERTIFICATE', label: 'Land Use Certificate' },
  { value: 'CHAIN_OF_CUSTODY', label: 'Chain of Custody' },
  { value: 'OTHER', label: 'Other' },
]

// per-file status while a batch uploads. 'saved' means the file arrived, not
// that it has been read: reading takes a minute or more after that.
interface QueueItem {
  file: File
  status: 'queued' | 'uploading' | 'saved' | 'error' | 'repeat'
  documentId?: string
  /** For 'repeat': the organisation already has this file (refocus 4E.9). */
  repeatOf?: EarlierUpload
  /** For 'saved': the file arrived but reading could not be started. */
  note?: string
  error?: string
}

// Hidden from view but still in the page, so the Choose files button can open it
// and assistive technology can name it (display: none does neither).
const visuallyHidden = {
  position: 'absolute' as const,
  width: '1px',
  height: '1px',
  margin: '-1px',
  padding: 0,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap' as const,
  border: 0,
}

const MAX_BATCH = 20

const onDay = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })

/** The kinds of file Arbor reads, by name: a folder's other files are left out, and said so. */
const ACCEPT =
  '.pdf,.jpg,.jpeg,.png,.heic,.heif,.tif,.tiff,.xlsx,.xls,.ods,.csv,.xml,.json,.edi,.x12,.dbf,.docx,.txt,.eml'
const READABLE = new Set(ACCEPT.split(',').map(e => e.slice(1)))

export function UploadZone({
  initialType = '',
  cbamOn = false,
}: {
  initialType?: string
  /** CBAM is switched off (refocus 2.3): its declaration type is not offered. */
  cbamOn?: boolean
}) {
  const documentTypes = DOCUMENT_TYPES.filter(dt => cbamOn || dt.value !== 'CBAM_DECLARATION')
  const router = useRouter()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<File[]>([])
  // "Let Arbor decide" (refocus 4E.8): the kind is recognised from the document.
  const [documentType, setDocumentType] = useState(initialType || 'OTHER')
  const folderInputRef = useRef<HTMLInputElement>(null)
  const [note, setNote] = useState<string | null>(null)
  const [reportingPeriodEnd, setReportingPeriodEnd] = useState('')
  const [dragging, setDragging] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [queue, setQueue] = useState<QueueItem[]>([])

  function addFiles(list: FileList | null) {
    if (!list) return
    const all = Array.from(list)
    // A folder holds other files too: only the kinds Arbor reads are added.
    const incoming = all.filter(f => READABLE.has(f.name.toLowerCase().split('.').pop() ?? ''))
    const skipped = all.length - incoming.length
    const room = Math.max(0, MAX_BATCH - files.length)
    const notes: string[] = []
    if (skipped > 0)
      notes.push(
        `${skipped} file${skipped === 1 ? ' is' : 's are'} not a kind Arbor reads and ${skipped === 1 ? 'was' : 'were'} left out.`,
      )
    if (incoming.length > room)
      notes.push(`Only ${room} more can be added now (${MAX_BATCH} at a time). Upload the rest next.`)
    setNote(notes.length ? notes.join(' ') : null)
    setFiles(prev => [...prev, ...incoming].slice(0, MAX_BATCH))
  }

  function removeFile(index: number) {
    setFiles(prev => prev.filter((_, i) => i !== index))
  }

  function openPicker() {
    fileInputRef.current?.click()
  }

  function handleDragOver(e: DragEvent) {
    e.preventDefault()
    setDragging(true)
  }

  function handleDragLeave() {
    setDragging(false)
  }

  function handleDrop(e: DragEvent) {
    e.preventDefault()
    setDragging(false)
    addFiles(e.dataTransfer.files)
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    addFiles(e.target.files)
  }

  async function uploadOne(file: File, allowRepeat = false): Promise<QueueItem> {
    const result = await uploadDocument(file, {
      documentType,
      reportingPeriodEnd: reportingPeriodEnd || undefined,
      ...(allowRepeat ? { allowRepeat: true } : {}),
    })
    if (!result.ok && result.repeatOf) return { file, status: 'repeat', repeatOf: result.repeatOf }
    if (!result.ok) return { file, status: 'error', error: result.error }
    return { file, status: 'saved', documentId: result.documentId, note: result.note }
  }

  // The person has seen that this file repeats an earlier one and keeps it anyway.
  async function keepAnyway(index: number) {
    const item = queue[index]
    if (!item) return
    setQueue(prev => prev.map((q, idx) => (idx === index ? { ...q, status: 'uploading' } : q)))
    const result = await uploadOne(item.file, true)
    setQueue(prev => prev.map((q, idx) => (idx === index ? result : q)))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (files.length === 0 || !documentType) return

    setError(null)
    setUploading(true)
    setQueue(files.map(file => ({ file, status: 'queued' })))

    const results: QueueItem[] = []
    for (let i = 0; i < files.length; i++) {
      setQueue(prev => prev.map((q, idx) => (idx === i ? { ...q, status: 'uploading' } : q)))
      const result = await uploadOne(files[i])
      results.push(result)
      setQueue(prev => prev.map((q, idx) => (idx === i ? result : q)))
    }

    setUploading(false)

    // Keep only what failed, so pressing Upload again retries those and never
    // sends a file that already arrived (a duplicate document, and allowance spent).
    setFiles(results.filter(r => r.status === 'error').map(r => r.file))

    // Single successful file: jump straight to its review (unchanged behaviour).
    const successes = results.filter(r => r.status === 'saved')
    if (results.length === 1 && successes.length === 1 && !successes[0].note) {
      router.push(`/upload/${successes[0].documentId}/review`)
    }
  }

  const labelStyle = {
    display: 'block',
    fontSize: typography.sizes.xs,
    fontWeight: typography.weights.medium,
    color: colours.textSecondary,
    letterSpacing: typography.tracking.wider,
    textTransform: 'uppercase' as const,
    marginBottom: '6px',
  }

  const inputStyle = {
    width: '100%',
    padding: '10px 12px',
    fontSize: typography.sizes.base,
    fontWeight: typography.weights.light,
    color: colours.textPrimary,
    backgroundColor: colours.surface,
    border: `1px solid ${colours.border}`,
    borderRadius: '4px',
    outline: 'none',
    boxSizing: 'border-box' as const,
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: spacing[3] }}>
      {/* Two-column area */}
      <div
        style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: spacing[3], alignItems: 'stretch' }}
      >
        {/* Left: drop zone */}
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={openPicker}
          style={{
            border: `2px dashed ${dragging ? colours.navy : colours.border}`,
            borderRadius: '8px',
            padding: spacing[4],
            textAlign: 'center',
            cursor: 'pointer',
            backgroundColor: dragging ? colours.background : colours.surface,
            transition: 'border-color 0.15s, background-color 0.15s',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPT}
            multiple
            onChange={handleFileChange}
            aria-label="Files to upload"
            tabIndex={-1}
            style={visuallyHidden}
          />
          <input
            ref={folderInputRef}
            type="file"
            multiple
            onChange={handleFileChange}
            aria-label="A folder to upload"
            tabIndex={-1}
            style={visuallyHidden}
            {...({ webkitdirectory: '' } as Record<string, string>)}
          />

          {files.length > 0 ? (
            <div>
              <p style={textStyles.sectionTitle}>
                {files.length === 1 ? '1 file selected' : `${files.length} files selected`}
              </p>
              <p style={{ ...textStyles.sectionSubtitle, margin: `${spacing[1]} 0 ${spacing[2]}` }}>
                Drop or choose more · up to {MAX_BATCH}
              </p>
              <ChooseButton onClick={openPicker} />
            </div>
          ) : (
            <div>
              <p
                style={{
                  fontSize: typography.sizes.base,
                  fontWeight: typography.weights.medium,
                  color: colours.textSecondary,
                  margin: 0,
                }}
              >
                Drop files here
              </p>
              <p
                style={{
                  fontSize: typography.sizes.sm,
                  fontWeight: typography.weights.light,
                  color: colours.textTertiary,
                  margin: `${spacing[1]} 0 0`,
                }}
              >
                PDF, photo, spreadsheet, CSV or other export, Word, text or saved email, up to 50 MB each · up
                to {MAX_BATCH} at a time
              </p>
              <div
                style={{
                  marginTop: spacing[2],
                  display: 'flex',
                  gap: spacing[1],
                  justifyContent: 'center',
                  alignItems: 'center',
                }}
              >
                <ChooseButton onClick={openPicker} />
                <button
                  type="button"
                  onClick={() => folderInputRef.current?.click()}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    color: colours.navy,
                    fontSize: typography.sizes.sm,
                    fontWeight: typography.weights.light,
                    cursor: 'pointer',
                  }}
                >
                  or a whole folder
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: document type + period + button */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing[3] }}>
          <div>
            <label htmlFor="documentType" style={labelStyle}>
              Document type
            </label>
            <select
              id="documentType"
              value={documentType}
              onChange={e => setDocumentType(e.target.value)}
              required
              style={inputStyle}
            >
              <option value="OTHER">Let Arbor decide (recommended)</option>
              {documentTypes
                .filter(dt => dt.value !== 'OTHER')
                .map(dt => (
                  <option key={dt.value} value={dt.value}>
                    {dt.label}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label htmlFor="reportingPeriodEnd" style={labelStyle}>
              Reporting period end
              <span
                style={{
                  fontSize: typography.sizes.xs,
                  fontWeight: typography.weights.light,
                  color: colours.textTertiary,
                  marginLeft: '6px',
                  textTransform: 'none',
                  letterSpacing: 0,
                }}
              >
                (optional)
              </span>
            </label>
            <input
              id="reportingPeriodEnd"
              type="date"
              value={reportingPeriodEnd}
              onChange={e => setReportingPeriodEnd(e.target.value)}
              style={inputStyle}
            />
            <p
              style={{
                fontSize: typography.sizes.xs,
                fontWeight: typography.weights.light,
                color: colours.textTertiary,
                margin: '6px 0 0',
              }}
            >
              Used for certificate expiry checks.
            </p>
          </div>

          {/* Error */}
          {note && (
            <p
              style={{
                fontSize: typography.sizes.sm,
                fontWeight: typography.weights.light,
                color: colours.textSecondary,
                margin: 0,
              }}
            >
              {note}
            </p>
          )}
          {error && (
            <p
              style={{
                fontSize: typography.sizes.sm,
                fontWeight: typography.weights.light,
                color: colours.red,
                backgroundColor: colours.redBg,
                padding: '10px 12px',
                borderRadius: '4px',
                margin: 0,
              }}
            >
              {error}
            </p>
          )}

          {/* Submit - centred in right column */}
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 'auto' }}>
            <button
              type="submit"
              disabled={files.length === 0 || !documentType || uploading}
              style={{
                padding: '12px 28px',
                backgroundColor:
                  files.length === 0 || !documentType || uploading ? colours.textTertiary : colours.navy,
                color: colours.surface,
                fontSize: typography.sizes.sm,
                fontWeight: typography.weights.medium,
                border: 'none',
                borderRadius: '4px',
                cursor: files.length === 0 || !documentType || uploading ? 'not-allowed' : 'pointer',
                letterSpacing: typography.tracking.wide,
              }}
            >
              {uploading
                ? 'Uploading…'
                : files.length > 1
                  ? `Upload ${files.length} and extract`
                  : 'Upload and extract'}
            </button>
          </div>
        </div>
      </div>

      {/* files chosen but not yet sent, each removable */}
      {files.length > 0 && !uploading && (
        <ul
          aria-label="Selected files"
          style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            border: `1px solid ${colours.border}`,
            borderRadius: '8px',
          }}
        >
          {files.map((f, i) => (
            <li
              key={`${f.name}-${i}`}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: `${spacing[1]} ${spacing[2]}`,
                borderBottom: i < files.length - 1 ? `1px solid ${colours.border}` : 'none',
              }}
            >
              <span
                style={{
                  fontSize: typography.sizes.sm,
                  fontWeight: typography.weights.light,
                  color: colours.textPrimary,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap' as const,
                }}
              >
                {f.name}
              </span>
              <button
                type="button"
                onClick={() => removeFile(i)}
                aria-label={`Remove ${f.name}`}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  fontSize: typography.sizes.xs,
                  fontWeight: typography.weights.medium,
                  color: colours.textSecondary,
                }}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* upload queue with per-file status */}
      {queue.length > 0 && (
        <div style={{ border: `1px solid ${colours.border}`, borderRadius: '8px', overflow: 'hidden' }}>
          {queue.map((item, i) => {
            const statusLabel =
              item.status === 'queued'
                ? 'Waiting'
                : item.status === 'uploading'
                  ? 'Uploading…'
                  : item.status === 'saved'
                    ? (item.note ?? 'Uploaded, reading now')
                    : item.status === 'repeat' && item.repeatOf
                      ? `Already uploaded on ${onDay(item.repeatOf.submittedAt)} as ${item.repeatOf.fileName}`
                      : (item.error ?? 'Not uploaded')
            const statusColour =
              item.status === 'saved'
                ? item.note
                  ? colours.amber
                  : colours.green
                : item.status === 'repeat'
                  ? colours.amber
                  : item.status === 'error'
                    ? colours.red
                    : item.status === 'uploading'
                      ? colours.navy
                      : colours.textTertiary
            return (
              <div
                key={i}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 14px',
                  borderBottom: i < queue.length - 1 ? `1px solid ${colours.border}` : 'none',
                }}
              >
                <span
                  style={{
                    fontSize: typography.sizes.sm,
                    fontWeight: typography.weights.light,
                    color: colours.textPrimary,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap' as const,
                    maxWidth: '60%',
                  }}
                >
                  {item.file.name}
                </span>
                <span style={{ display: 'flex', gap: spacing[2], alignItems: 'center' }}>
                  {item.status === 'repeat' && item.repeatOf && (
                    <>
                      <a
                        href={`/upload/${item.repeatOf.id}/review`}
                        style={{
                          fontSize: typography.sizes.xs,
                          fontWeight: typography.weights.medium,
                          color: colours.navy,
                          textDecoration: 'none',
                        }}
                      >
                        Open the earlier one
                      </a>
                      <button
                        type="button"
                        onClick={() => keepAnyway(i)}
                        aria-label={`Upload ${item.file.name} anyway`}
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          cursor: 'pointer',
                          fontSize: typography.sizes.xs,
                          fontWeight: typography.weights.medium,
                          color: colours.navy,
                        }}
                      >
                        Upload anyway
                      </button>
                    </>
                  )}
                  {item.status === 'saved' && item.documentId && (
                    <a
                      href={`/upload/${item.documentId}/review`}
                      style={{
                        fontSize: typography.sizes.xs,
                        fontWeight: typography.weights.medium,
                        color: colours.navy,
                        textDecoration: 'none',
                      }}
                    >
                      Open
                    </a>
                  )}
                  <span
                    style={{
                      fontSize: typography.sizes.xs,
                      fontWeight: typography.weights.medium,
                      color: statusColour,
                      letterSpacing: typography.tracking.wide,
                    }}
                  >
                    {statusLabel}
                  </span>
                </span>
              </div>
            )
          })}
        </div>
      )}
    </form>
  )
}

function ChooseButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={e => {
        // The drop area opens the picker on click too; do it once.
        e.stopPropagation()
        onClick()
      }}
      style={{
        padding: `${spacing[1]} ${spacing[3]}`,
        backgroundColor: colours.surface,
        color: colours.navy,
        border: `1px solid ${colours.navy}`,
        borderRadius: '4px',
        cursor: 'pointer',
        fontSize: typography.sizes.sm,
        fontWeight: typography.weights.medium,
      }}
    >
      Choose files
    </button>
  )
}
