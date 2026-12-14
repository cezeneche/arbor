// Refocus 4E.3: which of an organisation's own suppliers a name on a document
// is, in this order: an exact identifier, a confirmed alias, a name score, and
// otherwise a person. Never merged on its own: a name score only proposes.
import { partyNameKey, nameScore, proposeParty, type KnownParty, type KnownAlias } from '../match'

const SPELLINGS = [
  'Borusan Mannesmann',
  'Borusan Mannesman',
  'Borusan Manesmann (Turkey)',
  'Borusan Mannesmann Boru',
  'BORUSAN MANNESMANN BORU SAN.',
  'Borusan Mannesmann Boru Sanayi ve Ticaret A.Ş.',
]

const borusan: KnownParty = {
  id: 'p-bor',
  name: 'Borusan Mannesmann Boru',
  identifiers: { vat: 'TR1790036524' },
}
const icdas: KnownParty = { id: 'p-icd', name: 'İÇDAŞ Çelik Enerji', identifiers: {} }
const parties = [borusan, icdas]

describe('name keys and scores', () => {
  it('folds case, accents and legal forms away', () => {
    expect(partyNameKey('İÇDAŞ ÇELİK ENERJİ A.Ş.')).toBe('icdas celik enerji')
    expect(partyNameKey('Borusan Manesmann (Turkey)')).toBe('borusan manesmann')
  })

  it('scores spellings of one company high and different companies low', () => {
    expect(nameScore('Borusan Mannesman', 'Borusan Mannesmann Boru')).toBeGreaterThanOrEqual(0.8)
    expect(nameScore('Borusan Mannesmann', 'Icdas Celik')).toBeLessThan(0.5)
  })
})

describe('proposeParty', () => {
  it.each(SPELLINGS)('proposes the one supplier for "%s"', name => {
    const p = proposeParty({ name }, parties, [])
    expect(p).toMatchObject({ partyId: 'p-bor' })
  })

  it('takes an exact identifier first, whatever the name says', () => {
    expect(
      proposeParty({ name: 'BMB Steel Pipes', identifiers: { vat: 'tr 1790036524' } }, parties, []),
    ).toEqual({
      how: 'identifier',
      partyId: 'p-bor',
      sure: true,
    })
  })

  it('takes a confirmed alias next', () => {
    const aliases: KnownAlias[] = [{ partyId: 'p-bor', text: 'BMB', active: true }]
    expect(proposeParty({ name: 'BMB' }, parties, aliases)).toEqual({
      how: 'alias',
      partyId: 'p-bor',
      sure: true,
    })
  })

  it('only proposes on a name score: a person decides', () => {
    expect(proposeParty({ name: 'Borusan Mannesman' }, parties, [])).toMatchObject({
      how: 'name',
      sure: false,
    })
  })

  it('never proposes again a match a person refused, or a merge undone', () => {
    const refused: KnownAlias[] = [{ partyId: 'p-bor', text: 'Borusan Mannesman', active: false }]
    expect(proposeParty({ name: 'Borusan Mannesman' }, parties, refused)).toEqual({ how: 'none' })
  })

  it('leaves a name it cannot place for a person', () => {
    expect(proposeParty({ name: 'Tosyalı Demir Çelik' }, parties, [])).toEqual({ how: 'none' })
  })
})
