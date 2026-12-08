// Whether a confirmation is admissible, before anything is written. Pure.
import { confirmFieldMessage, validateConfirmFields, type ConfirmFieldError } from '../confirm-validation'
import { DOCUMENT_FIELD_DEFINITIONS } from '@/lib/extraction/field-definitions'
import { isCbamFieldName, parseGoodsLineFieldName } from '@/lib/nucleos/cbam-fields'
import { missingCbamDocumentDate } from '@/lib/review/review-policy'
import type { ConfirmRequest } from './request'
import { PARTY_NAME_FIELDS, sameOrganisation } from '@/lib/extraction/admissibility'

/**
 * Every field that cannot be saved, and why. Empty when all can.
 *
 * Nothing is written until the whole payload is admissible. A confirmation is
 * the point at which a probabilistic extraction becomes a permanent chained
 * record, so a value that cannot be parsed, a period that runs backwards, a
 * field this document type does not have, or a unit that could never be
 * converted are all refusals — not fields to quietly drop.
 */
export function confirmFieldErrors(
  documentType: string,
  cbamDocument: boolean,
  fields: ConfirmRequest['fields'],
): ConfirmFieldError[] {
  const fieldDefs = DOCUMENT_FIELD_DEFINITIONS[documentType] ?? []
  // A CBAM document's field names are generated, one set per goods line, so no
  // fixed definition list can contain them. Checking them against the customs
  // declaration's list rejected every one as a field Arbor does not read — which
  // is why no Nucleos-extracted document could be confirmed at all.
  const knownFieldNames = new Set(fieldDefs.map(f => f.name))

  const fieldErrors = validateConfirmFields(fields, {
    // Empty means "no definition on file", which the validator reads as "do not
    // check names". That is the right behaviour for a CBAM document: its names
    // are checked against the CBAM vocabulary below instead.
    knownFieldNames: cbamDocument ? new Set<string>() : knownFieldNames,
  })
  if (cbamDocument) {
    for (const field of fields) {
      if (!isCbamFieldName(field.fieldName) && !knownFieldNames.has(field.fieldName)) {
        fieldErrors.push({
          fieldName: field.fieldName,
          problem: 'unknown_field',
          message: 'This is not a field Arbor reads from this kind of document.',
        })
      }
    }
  }
  return fieldErrors
}

/**
 * Everything the reviewer confirmed, measurements and identifiers together.
 * The tier and the case are both decided from the effective document, so both
 * need the whole picture rather than the record-producing half of it.
 */
export function confirmedValuesOf(request: ConfirmRequest): Map<string, string> {
  return new Map<string, string>([
    ...(request.context ?? []).map(c => [c.fieldName, c.confirmedValue] as const),
    // Measured values win if a client sends a field in both lists, because
    // these are the ones that were validated and written.
    ...request.fields.map(f => [f.fieldName, f.confirmedValue] as const),
  ])
}

/**
 * The refusal for a CBAM document that does not date itself, or null.
 *
 * A CBAM case is filed for the quarter its period ends in, so a CBAM document
 * must date itself. Without a date the period fell back to the day of review
 * and the case to that quarter, silently. Refused here so the records and the
 * case get the same, right period, rather than the case being corrected later
 * under records that stay wrong.
 */
export function missingDocumentDateError(
  documentType: string,
  cbamDocument: boolean,
  confirmedValues: Map<string, string>,
): ConfirmFieldError | null {
  if (!cbamDocument || !missingCbamDocumentDate(documentType, Object.fromEntries(confirmedValues)))
    return null
  return {
    fieldName: 'import_date',
    problem: 'missing_document_date',
    message: confirmFieldMessage('missing_document_date'),
  }
}

/**
 * Goods lines whose net mass is above their gross mass (refocus 4A.4). That
 * cannot be, so one of the two was misread: refused until a person corrects it.
 */
export function netAboveGrossErrors(values: ReadonlyMap<string, string>): ConfirmFieldError[] {
  const errors: ConfirmFieldError[] = []
  for (const [name, raw] of values) {
    const ref = parseGoodsLineFieldName(name)
    if (!ref || ref.field !== 'net_mass_kg') continue
    const net = Number(raw)
    const gross = Number(values.get(`lines[${ref.lineIndex}].gross_mass_kg`))
    if (Number.isFinite(net) && Number.isFinite(gross) && gross > 0 && net > gross) {
      errors.push({
        fieldName: name,
        problem: 'net_above_gross',
        message: confirmFieldMessage('net_above_gross'),
      })
    }
  }
  return errors
}

/**
 * Whether a document names another organisation as its holder, buyer or
 * importer (refocus 4A.3). Saving it as the organisation's own needs the person
 * to say it is theirs (a trading name, a group company) — the extraction's flag
 * alone let it through on one Save.
 */
export function ownershipQuestion(
  values: ReadonlyMap<string, string>,
  entityName: string,
): { fieldName: string; addressedTo: string } | null {
  if (!entityName) return null
  for (const fieldName of PARTY_NAME_FIELDS) {
    const name = values.get(fieldName)?.trim()
    if (name && !sameOrganisation(name, entityName)) return { fieldName, addressedTo: name }
  }
  return null
}
