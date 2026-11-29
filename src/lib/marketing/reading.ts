// What the public site says about how documents are read, which depends on
// whether AI is switched on (src/lib/ai/switch.ts). Both versions are kept so the
// site is true either way. Legal pages are not driven from here.
import { aiEnabled } from '@/lib/ai/switch'

export interface ReadingCopy {
  /** Completes "Arbor reads the figures…". */
  reads: string
  method: string
  upload: string
  review: string
  reviewDetail: string
}

const WITH_AI: ReadingCopy = {
  reads: 'Arbor reads the figures',
  method:
    'AI reads the documents and helps answer questions about your records; answering a question never changes a record.',
  upload:
    'Choose what kind of document it is and upload a PDF, JPEG or PNG of up to 50 MB. Add the reporting period if the document does not make it clear.',
  review:
    'Arbor finds the figures, keeps the words each was read from, and marks anything it is unsure of, or any page that was hard to read, for you to check.',
  reviewDetail:
    'Each field shows the text it was read from and how clearly it was read. Anything uncertain is flagged for you to check.',
}

const WITHOUT_AI: ReadingCopy = {
  reads: 'Arbor reads the figures in your PDFs',
  method:
    'No AI reads your documents: Arbor finds each figure by the label printed beside it, and leaves a figure it cannot find for you to fill in. Figures from a photo or a scan you type in yourself.',
  upload:
    'Choose what kind of document it is and upload it, up to 50 MB. Arbor reads a PDF that carries its own text. From a photo or a scan you type in the figures; customs declarations and supplier invoices need the PDF.',
  review:
    'Arbor finds the figures, keeps the words each was read from, and marks anything it is unsure of, or any page it could not read, for you to check.',
  reviewDetail:
    'Each field shows the text it was read from. A figure Arbor could not find is left empty, and a figure you type in is saved as Declared.',
}

export const readingCopy = (ai: boolean = aiEnabled()): ReadingCopy => (ai ? WITH_AI : WITHOUT_AI)
