// Which of an organisation's own suppliers a name on a document is (refocus
// 4E.3). Pure. In this order:
//   1. an exact identifier (VAT, EORI, company number);
//   2. a confirmed alias, or the supplier's own name, which a person gave;
//   3. a name score, which only proposes: a person decides;
//   4. otherwise nothing, and a person decides.
// Never merged on its own. A match a person refused, or a merge they undid,
// is never proposed again. Only the organisation's own suppliers are compared:
// one organisation never matches against, or learns of, another's.
import { normaliseIdentityName, normaliseRegistration } from '@/lib/entity-resolution/blocking'

export interface KnownParty {
  id: string
  name: string
  identifiers: Record<string, string>
}

export interface KnownAlias {
  partyId: string
  text: string
  /** False: a person said this name is not this supplier, or undid the match. */
  active: boolean
}

export type Proposal =
  | { how: 'identifier' | 'alias'; partyId: string; sure: true }
  | { how: 'name'; partyId: string; score: number; sure: false }
  | { how: 'none' }

/** Words that say what kind of company it is, not which one. */
const LEGAL_WORDS = new Set(['san', 'sanayi', 'tic', 'ticaret', 've', 'inc', 'sarl', 'sas', 'spa', 'ltda'])

/** A name with case, accents, legal forms and anything in brackets taken away. */
export function partyNameKey(name: string): string {
  const folded = name
    .replace(/\([^)]*\)/g, ' ')
    .replace(/ı/g, 'i')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
  return normaliseIdentityName(folded)
    .split(' ')
    .filter(t => t.length > 1 && !LEGAL_WORDS.has(t))
    .join(' ')
}

function oneSlip(a: string, b: string): boolean {
  if (a === b) return true
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false
  let i = 0
  let j = 0
  let slips = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++
      j++
    } else {
      if (++slips > 1) return false
      if (a.length > b.length) i++
      else if (b.length > a.length) j++
      else {
        i++
        j++
      }
    }
  }
  return slips + (a.length - i) + (b.length - j) <= 1
}

/**
 * How alike two names are, 0 to 1: the share of the shorter name's words found
 * in the longer, allowing one slip in a long word. A one-word name must match
 * exactly: "BMB" is not "BMW".
 */
export function nameScore(a: string, b: string): number {
  const A = partyNameKey(a).split(' ').filter(Boolean)
  const B = partyNameKey(b).split(' ').filter(Boolean)
  if (A.length === 0 || B.length === 0) return 0
  const [short, long] = A.length <= B.length ? [A, B] : [B, A]
  if (short.length === 1) return long.includes(short[0]) && long.length === 1 ? 1 : 0
  const found = short.filter(w => long.some(x => oneSlip(w, x))).length
  return found / short.length
}

export const PROPOSE_AT = 0.8

export function proposeParty(
  input: { name: string; identifiers?: Record<string, string> },
  parties: readonly KnownParty[],
  aliases: readonly KnownAlias[],
): Proposal {
  const ids = Object.values(input.identifiers ?? {})
    .map(normaliseRegistration)
    .filter(Boolean)
  if (ids.length) {
    const byId = parties.find(p =>
      Object.values(p.identifiers).some(v => ids.includes(normaliseRegistration(v))),
    )
    if (byId) return { how: 'identifier', partyId: byId.id, sure: true }
  }

  const key = partyNameKey(input.name)
  if (!key) return { how: 'none' }
  const refused = new Set(aliases.filter(a => !a.active && partyNameKey(a.text) === key).map(a => a.partyId))
  const alias =
    aliases.find(a => a.active && partyNameKey(a.text) === key && !refused.has(a.partyId)) ??
    parties.filter(p => partyNameKey(p.name) === key && !refused.has(p.id)).map(p => ({ partyId: p.id }))[0]
  if (alias) return { how: 'alias', partyId: alias.partyId, sure: true }

  const best = parties
    .filter(p => !refused.has(p.id))
    .map(p => ({ partyId: p.id, score: nameScore(input.name, p.name) }))
    .sort((x, y) => y.score - x.score)[0]
  if (best && best.score >= PROPOSE_AT)
    return { how: 'name', partyId: best.partyId, score: best.score, sure: false }
  return { how: 'none' }
}
