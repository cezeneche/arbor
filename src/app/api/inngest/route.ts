import { serve } from 'inngest/next'
import { inngest } from '@/inngest/client'
import { extractDocumentFunction } from '@/inngest/functions/extract-document'
import { checkCertificateExpiryFunction } from '@/inngest/functions/check-certificate-expiry'
import { deliverWebhookFunction } from '@/inngest/functions/deliver-webhook'
import { processInboundEmailFunction } from '@/inngest/functions/process-inbound-email'
import { syncIntegrationFunction, syncCdsDailyFunction } from '@/inngest/functions/sync-integrations'
import { weeklyReviewDigestFunction } from '@/inngest/functions/weekly-review-digest'
import { parseInboundRequestFunction } from '@/inngest/functions/parse-inbound-request'
import { recoverStalledDocumentsFunction } from '@/inngest/functions/recover-stalled-documents'
import { fillContentHashesFunction } from '@/inngest/functions/fill-content-hashes'
import { reportFailuresFunction } from '@/inngest/functions/report-failures'
import { saveSheetFunction } from '@/inngest/functions/save-sheet'
import { servedFunctions } from '@/lib/switches'

export const runtime = 'nodejs'

export const { GET, POST, PUT } = serve({
  client: inngest,
  // A parked feature's jobs are not served, so they stop (refocus to-do 2.1).
  functions: servedFunctions([
    extractDocumentFunction,
    checkCertificateExpiryFunction,
    deliverWebhookFunction,
    processInboundEmailFunction,
    syncIntegrationFunction,
    syncCdsDailyFunction,
    weeklyReviewDigestFunction,
    parseInboundRequestFunction,
    recoverStalledDocumentsFunction,
    fillContentHashesFunction,
    reportFailuresFunction,
    saveSheetFunction,
  ]),
})
