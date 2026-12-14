// The events a webhook subscription can ask for. Pure, so the settings page
// can list them without loading anything server-side.

export type WebhookEvent =
  | 'record.certified'
  | 'record.superseded'
  | 'access.granted'
  | 'access.revoked'
  // A document's journey (refocus 4G.3): read, waiting for a person, saved, or failed.
  | 'document.read'
  | 'document.needs_review'
  | 'document.saved'
  | 'document.failed'

/** What a subscription can ask for: the stored name, and how the settings page says it. */
export const WEBHOOK_EVENTS = [
  { value: 'RECORD_CERTIFIED', event: 'record.certified', label: 'Record certified' },
  { value: 'RECORD_SUPERSEDED', event: 'record.superseded', label: 'Record superseded' },
  { value: 'ACCESS_GRANTED', event: 'access.granted', label: 'Access granted' },
  { value: 'ACCESS_REVOKED', event: 'access.revoked', label: 'Access revoked' },
  { value: 'DOCUMENT_READ', event: 'document.read', label: 'Document read' },
  { value: 'DOCUMENT_NEEDS_REVIEW', event: 'document.needs_review', label: 'Document needs checking' },
  { value: 'DOCUMENT_SAVED', event: 'document.saved', label: 'Document saved' },
  { value: 'DOCUMENT_FAILED', event: 'document.failed', label: 'Document could not be read' },
] as const satisfies readonly { value: string; event: WebhookEvent; label: string }[]

export type WebhookEventValue = (typeof WEBHOOK_EVENTS)[number]['value']
