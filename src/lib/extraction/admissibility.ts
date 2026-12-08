import { DOCUMENT_FIELD_DEFINITIONS } from './field-definitions'
import type { ExtractedFieldResult } from './types'
import { confidenceThreshold } from '@/lib/design-system'
import { normaliseIdentityName } from '@/lib/entity-resolution/blocking'
import { parseDocumentDate } from '@/lib/normalise/date'
import { parseNumericValue } from '@/lib/parse-numeric'
import { NON_NEGATIVE_FIELDS } from '@/lib/review/review-policy'

export type TrustTierResult = 'A' | 'B' | 'C'
export type FlagTypeResult =
  | 'ENTITY_MISMATCH'
  | 'COMPLETENESS_GAP'
  | 'MISSING_CONDITIONAL_FIELD'
  | 'LOW_CONFIDENCE'
  | 'CODE_INSUFFICIENT'
  | 'GENERIC_VALUE'
  | 'EXPIRED_CERTIFICATE'
  | 'INTERNAL_INCONSISTENCY'
export type SeverityResult = 'INFO' | 'WARNING' | 'CRITICAL'

export interface AdmissibilityFlag {
  fieldName: string
  flagType: FlagTypeResult
  message: string
  severity: SeverityResult
}

export interface AdmissibilityResult {
  tier: TrustTierResult
  flags: AdmissibilityFlag[]
  criticalCount: number
}

// Layer 1 calibration inputs. Claude reports systematically higher
// confidence on English, clean documents than its true accuracy warrants on
// foreign-language or degraded scans. We subtract a small penalty before the
// threshold comparison so borderline fields are routed to human review. The
// penalty affects the comparison ONLY — stored confidenceScore stays raw.
export interface CalibrationInput {
  detectedLanguage?: string | null
  imageQualityScore?: number | null
}

const NON_ENGLISH_CONFIDENCE_PENALTY = 0.05
const LOW_QUALITY_CONFIDENCE_PENALTY = 0.05
const LOW_QUALITY_THRESHOLD = 4

function confidencePenalty(calibration?: CalibrationInput): number {
  if (!calibration) return 0
  let penalty = 0
  const lang = calibration.detectedLanguage
  if (lang && lang !== 'en' && lang !== 'unknown') penalty += NON_ENGLISH_CONFIDENCE_PENALTY
  const quality = calibration.imageQualityScore
  if (typeof quality === 'number' && quality < LOW_QUALITY_THRESHOLD) {
    penalty += LOW_QUALITY_CONFIDENCE_PENALTY
  }
  return penalty
}

const ESTIMATED_READ = /estimat|calculated|\bE\b/i

function isActualRead(read: string): boolean {
  if (ESTIMATED_READ.test(read)) return false
  return /actual|smart|customer read|meter read|\bA\b/i.test(read)
}

/** The fields that name whose document this is: the holder, buyer or importer. */
export const PARTY_NAME_FIELDS = [
  'entity_name',
  'account_holder_name',
  'certificate_holder_name',
  'declarant_name',
  'importer_name',
  'purchaser_name',
  'receiving_entity',
  'buyer_name',
] as const

/** Whether a printed name is the organisation's, allowing for how names are cut short. */
export function sameOrganisation(printed: string, registered: string): boolean {
  const a = normaliseIdentityName(printed).split(' ').filter(Boolean)
  const b = normaliseIdentityName(registered).split(' ').filter(Boolean)
  if (a.length === 0 || b.length === 0) return false
  // Each word of the shorter name in order, whole or abbreviated ("Eng" for
  // "Engineering"), starting from the first: a name that merely shares a word
  // is another company.
  const [short, long] = a.length <= b.length ? [a, b] : [b, a]
  return short.every((word, i) => {
    const other = long[i] ?? ''
    return (
      word === other ||
      (Math.min(word.length, other.length) >= 3 && (word.startsWith(other) || other.startsWith(word)))
    )
  })
}

export function evaluateAdmissibility(
  documentType: string,
  extractedFields: ExtractedFieldResult[],
  entityName: string,
  reportingPeriodEnd?: Date,
  calibration?: CalibrationInput,
): AdmissibilityResult {
  const fieldDefs = DOCUMENT_FIELD_DEFINITIONS[documentType] ?? []
  const flags: AdmissibilityFlag[] = []

  const fieldValues: Record<string, string | null> = {}
  for (const def of fieldDefs) {
    fieldValues[def.name] = null
  }
  for (const f of extractedFields) {
    fieldValues[f.fieldName] = f.rawValue ?? null
  }

  // Compulsory and conditional fields
  for (const def of fieldDefs) {
    const extracted = extractedFields.find(f => f.fieldName === def.name)

    if (def.admissibility === 'compulsory') {
      if (!extracted || extracted.rawValue === null || extracted.rawValue === '') {
        flags.push({
          fieldName: def.name,
          flagType: 'COMPLETENESS_GAP',
          message: `Compulsory field '${def.name}' is absent. Document cannot achieve Tier A.`,
          severity: 'CRITICAL',
        })
      }
    }

    if (def.admissibility === 'conditional' && def.conditionFn) {
      if (def.conditionFn(fieldValues)) {
        if (!extracted || extracted.rawValue === null || extracted.rawValue === '') {
          flags.push({
            fieldName: def.name,
            flagType: 'MISSING_CONDITIONAL_FIELD',
            message: `Conditional field '${def.name}' required when: ${def.condition}. Field absent.`,
            severity: 'WARNING',
          })
        }
      }
    }
  }

  // Low confidence — with the calibration penalty applied to the comparison only.
  const penalty = confidencePenalty(calibration)
  for (const f of extractedFields) {
    const adjusted = f.confidenceScore - penalty
    if (adjusted < confidenceThreshold && f.rawValue !== null) {
      const penaltyNote =
        penalty > 0
          ? ` (raw ${f.confidenceScore.toFixed(2)}, adjusted ${adjusted.toFixed(2)} for document quality)`
          : ''
      flags.push({
        fieldName: f.fieldName,
        flagType: 'LOW_CONFIDENCE',
        message: `Confidence ${adjusted.toFixed(2)} below ${confidenceThreshold} threshold for '${f.fieldName}'${penaltyNote}.`,
        severity: 'WARNING',
      })
    }
  }

  // Estimated meter read → Tier B
  if (documentType === 'ELECTRICITY_BILL' || documentType === 'GAS_BILL') {
    // Bills say "E", "Estimated" or a sentence, never the enum's own word, and
    // only an actual read can be Verified. One nobody recognises is not actual.
    const read = fieldValues['read_type'] ?? ''
    if (read && !isActualRead(read)) {
      flags.push({
        fieldName: 'read_type',
        flagType: 'COMPLETENESS_GAP',
        message: `Meter read is ${ESTIMATED_READ.test(read) ? 'ESTIMATED' : 'not stated to be an actual read'}. Record is Tier B. Submit an ACTUAL read for the same period to upgrade.`,
        severity: 'CRITICAL',
      })
    }
  }

  // A quantity below nothing is a misread or a mistake, not a measurement.
  for (const field of NON_NEGATIVE_FIELDS) {
    const value = parseNumericValue(fieldValues[field])
    if (value !== null && value < 0) {
      flags.push({
        fieldName: field,
        flagType: 'INTERNAL_INCONSISTENCY',
        message: `'${field}' is ${fieldValues[field]}. A quantity cannot be negative.`,
        severity: 'CRITICAL',
      })
    }
  }

  // 8-digit commodity code required (CBAM / customs)
  if (documentType === 'CUSTOMS_DECLARATION' || documentType === 'CBAM_DECLARATION') {
    const code = fieldValues['commodity_code']
    if (code && code.replace(/\s/g, '').length < 8) {
      flags.push({
        fieldName: 'commodity_code',
        flagType: 'CODE_INSUFFICIENT',
        message: `Commodity code '${code}' has ${code.replace(/\s/g, '').length} digits. 8-digit CN code required for CBAM.`,
        severity: 'CRITICAL',
      })
    }
  }

  // Generic fuel type without description
  if (documentType === 'FUEL_RECEIPT') {
    if (fieldValues['fuel_type'] === 'OTHER' && !fieldValues['fuel_type_description']) {
      flags.push({
        fieldName: 'fuel_type',
        flagType: 'GENERIC_VALUE',
        message:
          "fuel_type is OTHER but no description provided. Generic 'fuel' is not admissible at Tier A.",
        severity: 'CRITICAL',
      })
    }
  }

  // Certificate expiry must fall within reporting period
  if (
    [
      'PRODUCT_CERTIFICATE',
      'ENVIRONMENTAL_CERTIFICATE',
      'RENEWABLE_CERTIFICATE',
      'LAND_USE_CERTIFICATE',
    ].includes(documentType)
  ) {
    const expiryStr = fieldValues['expiry_date']
    if (expiryStr && reportingPeriodEnd) {
      const expiry = parseDocumentDate(expiryStr)
      if (expiry && expiry < reportingPeriodEnd) {
        flags.push({
          fieldName: 'expiry_date',
          flagType: 'EXPIRED_CERTIFICATE',
          message: `Certificate expired ${expiryStr}, before reporting period end. Invalid for this period.`,
          severity: 'CRITICAL',
        })
      }
    }
  }

  // Chain of Custody: custody_stages must contain at least 2 entries (spec §8.3)
  if (documentType === 'CHAIN_OF_CUSTODY') {
    const stages = fieldValues['custody_stages']
    if (stages !== null && stages !== '') {
      try {
        const parsed = JSON.parse(stages)
        if (Array.isArray(parsed) && parsed.length < 2) {
          flags.push({
            fieldName: 'custody_stages',
            flagType: 'COMPLETENESS_GAP',
            message: `Chain of Custody contains ${parsed.length} stage(s). At least 2 stages (origin + destination) are required to establish chain of custody.`,
            severity: 'CRITICAL',
          })
        }
      } catch {
        // non-JSON string  -  treated as non-empty, no flag
      }
    }
  }

  // BOM: empty line_items array is not admissible (spec §2.3)
  if (documentType === 'BILL_OF_MATERIALS') {
    const lineItems = fieldValues['line_items']
    if (lineItems !== null && lineItems !== '') {
      try {
        const parsed = JSON.parse(lineItems)
        if (Array.isArray(parsed) && parsed.length === 0) {
          flags.push({
            fieldName: 'line_items',
            flagType: 'COMPLETENESS_GAP',
            message: 'Bill of Materials contains zero line items. At least one material line is required.',
            severity: 'CRITICAL',
          })
        }
      } catch {
        // non-JSON string  -  treated as a non-empty value, no flag
      }
    }
  }

  // Delivery Note: line_items must contain at least one entry (spec §3.2)
  if (documentType === 'DELIVERY_NOTE') {
    const lineItems = fieldValues['line_items']
    if (lineItems !== null && lineItems !== '') {
      try {
        const parsed = JSON.parse(lineItems)
        if (Array.isArray(parsed) && parsed.length === 0) {
          flags.push({
            fieldName: 'line_items',
            flagType: 'COMPLETENESS_GAP',
            message: 'Delivery Note contains zero line items. At least one item is required.',
            severity: 'CRITICAL',
          })
        }
      } catch {
        // non-JSON string  -  treated as non-empty, no flag
      }
    }
  }

  // Supplier Invoice: line_items must contain at least one entry (spec §4.1)
  if (documentType === 'SUPPLIER_INVOICE') {
    const lineItems = fieldValues['line_items']
    if (lineItems !== null && lineItems !== '') {
      try {
        const parsed = JSON.parse(lineItems)
        if (Array.isArray(parsed) && parsed.length === 0) {
          flags.push({
            fieldName: 'line_items',
            flagType: 'COMPLETENESS_GAP',
            message: 'Supplier Invoice contains zero line items. At least one line is required.',
            severity: 'CRITICAL',
          })
        }
      } catch {
        // non-JSON string  -  treated as non-empty, no flag
      }
    }
  }

  // Process Data Sheet: inputs and outputs must each contain at least one entry (spec §2.4)
  if (documentType === 'PROCESS_DATA_SHEET') {
    for (const arrayField of ['inputs', 'outputs'] as const) {
      const val = fieldValues[arrayField]
      if (val !== null && val !== '') {
        try {
          const parsed = JSON.parse(val)
          if (Array.isArray(parsed) && parsed.length === 0) {
            flags.push({
              fieldName: arrayField,
              flagType: 'COMPLETENESS_GAP',
              message: `Process Data Sheet '${arrayField}' contains zero entries. At least one ${arrayField === 'inputs' ? 'input' : 'output'} is required.`,
              severity: 'CRITICAL',
            })
          }
        } catch {
          // non-JSON string  -  treated as a non-empty value, no flag
        }
      }
    }
  }

  // Entity name match
  const nameFields = PARTY_NAME_FIELDS
  for (const nameField of nameFields) {
    const val = fieldValues[nameField]
    if (val && entityName) {
      if (!sameOrganisation(val, entityName)) {
        flags.push({
          fieldName: nameField,
          flagType: 'ENTITY_MISMATCH',
          message: `'${nameField}' value '${val}' does not match registered entity '${entityName}'.`,
          // Entity match is one of the quality checks Verified requires.
          severity: 'CRITICAL',
        })
      }
    }
  }

  // EMISSIONS_FACTOR_DOC: source=OTHER requires full citation (spec §5.1)
  if (documentType === 'EMISSIONS_FACTOR_DOC') {
    if (fieldValues['source'] === 'OTHER') {
      const missingCitation = ['citation_author', 'citation_publisher', 'citation_url_or_doi'].filter(
        f => !fieldValues[f] || fieldValues[f] === '',
      )
      for (const f of missingCitation) {
        flags.push({
          fieldName: f,
          flagType: 'COMPLETENESS_GAP',
          message: `source is OTHER  -  full citation required. '${f}' is absent. Factor is unverifiable without it.`,
          severity: 'CRITICAL',
        })
      }
    }
  }

  // ESG_DISCLOSURE: assurance_level != NONE requires assurance_body
  if (documentType === 'ESG_DISCLOSURE') {
    const level = fieldValues['assurance_level']
    if (
      level !== null &&
      level !== 'NONE' &&
      (!fieldValues['assurance_body'] || fieldValues['assurance_body'] === '')
    ) {
      flags.push({
        fieldName: 'assurance_body',
        flagType: 'MISSING_CONDITIONAL_FIELD',
        message: `assurance_level is ${level}  -  assurance_body is required. The verifying organisation must be named for the assurance claim to be admissible.`,
        severity: 'WARNING',
      })
    }
    // At least one emissions or resource figure is expected (not CRITICAL  -  report may exist without quantitative data)
    const quantFields = [
      'scope_1_co2e',
      'scope_2_co2e',
      'scope_3_co2e',
      'total_energy_gwh',
      'water_withdrawal_m3',
      'waste_generated_tonnes',
    ]
    const hasAny = quantFields.some(f => fieldValues[f] && fieldValues[f] !== '')
    if (!hasAny) {
      flags.push({
        fieldName: 'scope_1_co2e',
        flagType: 'COMPLETENESS_GAP',
        message:
          'No quantitative data fields (emissions, energy, water, waste) extracted from this ESG disclosure. The record adds no operational data to the database.',
        severity: 'WARNING',
      })
    }
  }

  // THIRD_PARTY_AUDIT_REPORT: QUALIFIED or ADVERSE conclusion is noted as a warning
  if (documentType === 'THIRD_PARTY_AUDIT_REPORT') {
    const conclusion = fieldValues['audit_conclusion']
    if (conclusion === 'QUALIFIED' || conclusion === 'ADVERSE' || conclusion === 'DISCLAIMER') {
      flags.push({
        fieldName: 'audit_conclusion',
        flagType: 'COMPLETENESS_GAP',
        message: `Audit conclusion is ${conclusion}. Records from this period may not represent the entity's actual operations without qualification. Review limitations_noted field.`,
        severity: 'WARNING',
      })
    }
  }

  // CBAM Tier 1/2 must have supporting_data_reference
  if (documentType === 'CBAM_DECLARATION') {
    const tier = fieldValues['calculation_tier']
    const ref = fieldValues['supporting_data_reference']
    if ((tier === 'TIER_1' || tier === 'TIER_2') && (!ref || ref === '')) {
      flags.push({
        fieldName: 'supporting_data_reference',
        flagType: 'COMPLETENESS_GAP',
        message: `CBAM ${tier} declaration requires supporting_data_reference. Embedded figure unverifiable without it.`,
        severity: 'CRITICAL',
      })
    }
  }

  const criticalCount = flags.filter(f => f.severity === 'CRITICAL').length
  // documents with no admissibility spec (OTHER / unknown / generic) and
  // supplier questionnaires default to Tier B: there is no spec to verify against.
  const isGeneric = fieldDefs.length === 0
  const tier: TrustTierResult =
    documentType === 'SUPPLIER_QUESTIONNAIRE' || isGeneric || criticalCount > 0 ? 'B' : 'A'

  return { tier, flags, criticalCount }
}
