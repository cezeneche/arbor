import { prisma } from '@/lib/prisma'
import { EMAIL_FROM } from '@/lib/email/config'
import type { NotificationType, Prisma } from '@prisma/client'
import { escapeHtml, getResend } from '@/lib/email/client'
import { logError } from '@/lib/log'

export type { NotificationType }

// Typed payload per notification event — callers get compile-time enforcement.
export interface NotificationPayloads {
  DATA_REQUEST_RECEIVED: {
    requestId: string
    buyerName: string
    domain: string
    periodStart: string
    periodEnd: string
  }
  DATA_REQUEST_RESPONDED: {
    requestId: string
    supplierEntityId: string
  }
  EXTRACTION_COMPLETE: {
    documentId: string
    documentType: string
    tier: string
    flagCount: number
    criticalCount: number
  }
  FLAG_RAISED: {
    fieldName: string
    message: string
  }
  TIER_UPGRADED: {
    recordId: string
    domain: string
  }
  ACCESS_GRANTED: {
    grantId: string
    grantorEntityId: string
  }
  ACCESS_REVOKED: {
    grantId: string
    grantorEntityId: string
  }
  CERTIFICATE_EXPIRING: {
    count: number
    soonest: string // plain English, e.g. "ISO 14001 certificate expires in 25 days"
  }
  CERTIFICATE_EXPIRED: {
    count: number
    detail: string
  }
  RECORD_SUPERSEDED: {
    supplierName: string
    domain: string
    periodStart: string
    periodEnd: string
  }
  REVIEW_DIGEST: {
    fieldCount: number
    estimatedMinutes: number
    documentCount: number
  }
  BUYER_DISPUTE_RAISED: {
    recordId: string
    fieldName: string
    buyerEntityId: string
    suggestedValue: string | null
    note: string | null
  }
  BUYER_DISPUTE_ANSWERED: {
    supplierName: string
    fieldLabel: string
    period: string
    outcome: 'kept' | 'corrected'
    note: string | null
  }
  DEFINITION_PROPOSED: {
    fieldDefinitionId: string
    fieldLabel: string
    domain: string
    proposedByName: string
  }
  DEFINITION_AGREED: {
    fieldDefinitionId: string
    fieldLabel: string
    domain: string
    agreedByName: string
  }
  DEFINITION_SUPERSEDED: {
    fieldLabel: string
    domain: string
    previousVersion: number
    newVersion: number
  }
  FLAG_ASSIGNED: {
    flagCount: number
    domain: string
    severity: string
    dueAt: string | null
  }
  FLAG_OVERDUE: {
    flagCount: number
    stewardName: string
    domain: string
  }
  EMAIL_NOT_ACCEPTED: {
    /** As the email gave it: it can be faked, so it is shown, never replied to. */
    fromEmail: string | null
    subject: string | null
    accepted: number
    leftOut: { name: string; reason: string }[]
  }
}

export type NotificationInput<T extends NotificationType = NotificationType> = {
  entityId: string
  type: T
  payload: NotificationPayloads[T]
}

export async function sendNotification<T extends NotificationType>(
  input: NotificationInput<T>,
): Promise<void> {
  // DB write is non-optional — a failure here is a real error, not swallowed.
  await prisma.notification.create({
    data: {
      entityId: input.entityId,
      type: input.type,
      payload: input.payload as unknown as Prisma.InputJsonValue,
    },
  })

  // Deactivated accounts are deprovisioned people. Their sessions are refused
  // everywhere else, so continuing to email them the organisation's data requests,
  // flags and certificate warnings sends live operational detail to someone who
  // has been removed.
  const users = await prisma.user.findMany({
    where: { entityId: input.entityId, role: { not: 'SYSTEM' }, isActive: true },
    select: { id: true, email: true, name: true },
  })

  if (users.length === 0) return

  // No email provider configured — the DB notification is already written.
  const resend = getResend()
  if (!resend) return

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'
  const subject = notificationSubject(input.type, input.payload as NotificationPayloads[NotificationType])
  const html = notificationHtml(input.type, input.payload as NotificationPayloads[NotificationType], appUrl)

  // Email delivery failures are non-fatal — but they MUST be visible in logs.
  // Resend reports most failures (e.g. sandbox sender restrictions) in the
  // resolved result's `error`, not as a rejection, so check both.
  const results = await Promise.allSettled(
    users.map(u =>
      resend.emails.send({
        from: EMAIL_FROM,
        to: u.email,
        subject,
        html,
      }),
    ),
  )
  results.forEach((r, i) => {
    if (r.status === 'rejected') {
      logError('notifications: send threw', r.reason, { userId: users[i].id, type: input.type })
    } else if (r.value.error) {
      logError('notifications: send failed', r.value.error, { userId: users[i].id, type: input.type })
    }
  })
}

function notificationSubject(
  type: NotificationType,
  payload: NotificationPayloads[NotificationType],
): string {
  switch (type) {
    case 'DATA_REQUEST_RECEIVED':
      return `Data request from ${(payload as NotificationPayloads['DATA_REQUEST_RECEIVED']).buyerName}`
    case 'DATA_REQUEST_RESPONDED':
      return `Supplier responded to your data request`
    case 'EXTRACTION_COMPLETE':
      return `Extraction complete — ${(payload as NotificationPayloads['EXTRACTION_COMPLETE']).documentType}`
    case 'FLAG_RAISED':
      return `Validation flag raised on your data`
    case 'TIER_UPGRADED':
      return `Data record upgraded to Verified`
    case 'ACCESS_GRANTED':
      return `Data access granted`
    case 'ACCESS_REVOKED':
      return `Data access revoked`
    case 'CERTIFICATE_EXPIRING':
      return `Some of your records are expiring soon`
    case 'CERTIFICATE_EXPIRED':
      return `Some of your records have expired`
    case 'RECORD_SUPERSEDED':
      return `A supplier record has been updated`
    case 'REVIEW_DIGEST': {
      const p = payload as NotificationPayloads['REVIEW_DIGEST']
      return `${p.fieldCount} value${p.fieldCount === 1 ? '' : 's'} to check — about ${p.estimatedMinutes} min`
    }
    case 'DEFINITION_PROPOSED': {
      const p = payload as NotificationPayloads['DEFINITION_PROPOSED']
      return `${p.proposedByName} suggested what "${p.fieldLabel}" should mean`
    }
    case 'DEFINITION_AGREED': {
      const p = payload as NotificationPayloads['DEFINITION_AGREED']
      return `${p.agreedByName} agreed what "${p.fieldLabel}" means`
    }
    case 'DEFINITION_SUPERSEDED': {
      const p = payload as NotificationPayloads['DEFINITION_SUPERSEDED']
      return `The wording of "${p.fieldLabel}" has changed`
    }
    case 'FLAG_ASSIGNED': {
      const p = payload as NotificationPayloads['FLAG_ASSIGNED']
      return `${p.flagCount} thing${p.flagCount === 1 ? '' : 's'} to check on your ${p.domain.toLowerCase()} data`
    }
    case 'FLAG_OVERDUE': {
      const p = payload as NotificationPayloads['FLAG_OVERDUE']
      return `${p.flagCount} item${p.flagCount === 1 ? '' : 's'} past the date they were due`
    }
    case 'BUYER_DISPUTE_ANSWERED': {
      const p = payload as NotificationPayloads['BUYER_DISPUTE_ANSWERED']
      return `${p.supplierName} ${p.outcome === 'kept' ? 'stands by' : 'corrected'} the ${p.fieldLabel.toLowerCase()} you disputed`
    }
    case 'EMAIL_NOT_ACCEPTED': {
      const p = payload as NotificationPayloads['EMAIL_NOT_ACCEPTED']
      return `${p.leftOut.length} thing${p.leftOut.length === 1 ? '' : 's'} from an email ${p.leftOut.length === 1 ? 'was' : 'were'} not taken in`
    }
    default:
      return `arbor notification`
  }
}

function notificationHtml(
  type: NotificationType,
  payload: NotificationPayloads[NotificationType],
  appUrl: string,
): string {
  switch (type) {
    case 'DATA_REQUEST_RECEIVED': {
      const p = payload as NotificationPayloads['DATA_REQUEST_RECEIVED']
      return `<p>Data request from <strong>${escapeHtml(p.buyerName)}</strong>.<br>Domain: ${escapeHtml(p.domain)} | Period: ${escapeHtml(p.periodStart)} – ${escapeHtml(p.periodEnd)}<br><a href="${appUrl}/upload">Log in to view and respond to this request</a></p>`
    }
    case 'DATA_REQUEST_RESPONDED': {
      return `<p>Your supplier has responded to the data request.<br><a href="${appUrl}/supply-chain">View supply chain data</a></p>`
    }
    case 'EXTRACTION_COMPLETE': {
      const p = payload as NotificationPayloads['EXTRACTION_COMPLETE']
      return `<p>Extraction complete for <strong>${escapeHtml(p.documentType)}</strong>.<br>Trust tier: <strong>${escapeHtml(p.tier)}</strong> | Flags: ${escapeHtml(p.flagCount)} (${escapeHtml(p.criticalCount)} critical)<br><a href="${appUrl}/upload/${escapeHtml(p.documentId)}/review">Review extracted data</a></p>`
    }
    case 'TIER_UPGRADED':
      return `<p>A data record has been upgraded to <strong>Verified</strong>.<br><a href="${appUrl}/records">View records</a></p>`
    case 'FLAG_RAISED':
      return `<p>A validation flag has been raised on your data.<br><a href="${appUrl}/records">Review records</a></p>`
    case 'CERTIFICATE_EXPIRING': {
      const p = payload as NotificationPayloads['CERTIFICATE_EXPIRING']
      return `<p>${escapeHtml(p.soonest)}. Upload a renewal to keep ${p.count > 1 ? 'these records' : 'this record'} Verified.<br><a href="${appUrl}/dashboard">View what needs attention</a></p>`
    }
    case 'CERTIFICATE_EXPIRED': {
      const p = payload as NotificationPayloads['CERTIFICATE_EXPIRED']
      return `<p>${escapeHtml(p.detail)} Upload a renewal to restore Verified status.<br><a href="${appUrl}/dashboard">View what needs attention</a></p>`
    }
    case 'RECORD_SUPERSEDED': {
      const p = payload as NotificationPayloads['RECORD_SUPERSEDED']
      return `<p>A record from <strong>${escapeHtml(p.supplierName)}</strong> for ${escapeHtml(p.domain)}, ${escapeHtml(p.periodStart)} – ${escapeHtml(p.periodEnd)} has been updated. The original is preserved.<br><a href="${appUrl}/supply-chain">Review the updated record</a></p>`
    }
    case 'REVIEW_DIGEST': {
      const p = payload as NotificationPayloads['REVIEW_DIGEST']
      return `<p>You have <strong>${escapeHtml(p.fieldCount)}</strong> value${p.fieldCount === 1 ? '' : 's'} across ${escapeHtml(p.documentCount)} document${p.documentCount === 1 ? '' : 's'} waiting to be checked — about ${escapeHtml(p.estimatedMinutes)} minutes of work. Nothing else needs your attention.<br><a href="${appUrl}/review">Open your review list</a></p>`
    }
    case 'DEFINITION_PROPOSED': {
      const p = payload as NotificationPayloads['DEFINITION_PROPOSED']
      return `<p><strong>${escapeHtml(p.proposedByName)}</strong> has suggested exactly what <strong>${escapeHtml(p.fieldLabel)}</strong> should mean, so you both count it the same way. Have a read and agree it if it matches how you record it.<br><a href="${appUrl}/definitions">Read the wording</a></p>`
    }
    case 'DEFINITION_AGREED': {
      const p = payload as NotificationPayloads['DEFINITION_AGREED']
      return `<p><strong>${escapeHtml(p.agreedByName)}</strong> has agreed what <strong>${escapeHtml(p.fieldLabel)}</strong> means. From now on this figure travels with that wording attached.<br><a href="${appUrl}/definitions">View agreed wording</a></p>`
    }
    case 'DEFINITION_SUPERSEDED': {
      const p = payload as NotificationPayloads['DEFINITION_SUPERSEDED']
      return `<p>The wording of <strong>${escapeHtml(p.fieldLabel)}</strong> has changed. Data you already shared keeps the wording it was agreed under — nothing you sent before has changed. New figures use the new wording, so it is worth agreeing it.<br><a href="${appUrl}/definitions">Read what changed</a></p>`
    }
    case 'FLAG_ASSIGNED': {
      const p = payload as NotificationPayloads['FLAG_ASSIGNED']
      const by = p.dueAt
        ? ` We have suggested getting to ${p.flagCount === 1 ? 'it' : 'them'} by ${escapeHtml(p.dueAt)}.`
        : ''
      return `<p>There ${p.flagCount === 1 ? 'is' : 'are'} <strong>${escapeHtml(p.flagCount)}</strong> thing${p.flagCount === 1 ? '' : 's'} to check on your ${escapeHtml(p.domain.toLowerCase())} data, and you are the person who looks after it.${by}<br><a href="${appUrl}/records">See what needs checking</a></p>`
    }
    case 'FLAG_OVERDUE': {
      const p = payload as NotificationPayloads['FLAG_OVERDUE']
      return `<p><strong>${escapeHtml(p.flagCount)}</strong> item${p.flagCount === 1 ? '' : 's'} on your ${escapeHtml(p.domain.toLowerCase())} data ${p.flagCount === 1 ? 'has' : 'have'} gone past the date ${p.flagCount === 1 ? 'it was' : 'they were'} due, so we are letting you know as well as ${escapeHtml(p.stewardName)}.<br><a href="${appUrl}/records">See what is outstanding</a></p>`
    }
    case 'BUYER_DISPUTE_ANSWERED': {
      const p = payload as NotificationPayloads['BUYER_DISPUTE_ANSWERED']
      const answer =
        p.outcome === 'kept'
          ? `checked the value and says it is right${p.note ? `: &ldquo;${escapeHtml(p.note)}&rdquo;` : '.'}`
          : 'has corrected it. The original is preserved.'
      return `<p>You disputed <strong>${escapeHtml(p.fieldLabel)}</strong> for ${escapeHtml(p.period)}. <strong>${escapeHtml(p.supplierName)}</strong> ${answer}<br><a href="${appUrl}/supply-chain">View the record</a></p>`
    }
    case 'EMAIL_NOT_ACCEPTED': {
      const p = payload as NotificationPayloads['EMAIL_NOT_ACCEPTED']
      const from = p.fromEmail ? ` from ${escapeHtml(p.fromEmail)}` : ''
      const about = p.subject ? ` (&ldquo;${escapeHtml(p.subject)}&rdquo;)` : ''
      const items = p.leftOut
        .map(l => `<li><strong>${escapeHtml(l.name)}</strong>: ${escapeHtml(l.reason)}</li>`)
        .join('')
      const kept = p.accepted
        ? `${escapeHtml(p.accepted)} file${p.accepted === 1 ? ' was' : 's were'} taken in and ${p.accepted === 1 ? 'is' : 'are'} being read. `
        : ''
      return `<p>An email${from}${about} reached your upload address. ${kept}These were not taken in:</p><ul>${items}</ul><p>Nothing was sent back to the sender.<br><a href="${appUrl}/upload">Upload them yourself</a></p>`
    }
    default:
      return `<p><a href="${appUrl}">Log in to arbor</a></p>`
  }
}
