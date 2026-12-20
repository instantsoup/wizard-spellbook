import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { applyDomains, validateDomainFile, type Domain } from './domains'
import type { SpellRecord } from './spell-schema'

const spell = (id: string, domains?: Record<string, number>): SpellRecord => ({
  id,
  name: id,
  school: 'Evocation',
  descriptors: [],
  levels: { Clr: 3 },
  ...(domains ? { domains } : {}),
  components: ['V'],
  description: '',
  source: 'Test',
})
const domain = (name: string, spells: string[][]): Domain => ({ name, source: 'Test', grantedPower: 'Power.', spells })
const nine = (...ids: string[]) => Array.from({ length: 9 }, (_, i) => (ids[i] ? [ids[i]] : []))

describe('applyDomains', () => {
  it('takes a listed domain from its list only, and keeps domains the lists leave out', () => {
    const records = [spell('blindness', { Darkness: 2, Facet: 1 }), spell('darkbolt'), spell('fireball', { Fire: 3 })]
    const out = applyDomains(records, [domain('Darkness', nine('', 'darkbolt'))])
    expect(out.map((s) => [s.id, s.domains])).toEqual([
      ['blindness', { Facet: 1 }],
      ['darkbolt', { Darkness: 2 }],
      ['fireball', { Fire: 3 }],
    ])
    expect(records[0].domains).toEqual({ Darkness: 2, Facet: 1 }) // input unchanged
  })
  it('uses the lowest level when a list names a spell twice, and offers both spells of a choice', () => {
    const lists = [domain('Mysticism', [[], [], [], [], [], [], ['blasphemy', 'holy-word'], ['blasphemy'], []])]
    const out = applyDomains([spell('blasphemy'), spell('holy-word')], lists)
    expect(out.map((s) => s.domains)).toEqual([{ Mysticism: 7 }, { Mysticism: 7 }])
  })
  it('drops an empty domains field', () => {
    expect(applyDomains([spell('x', { Sun: 1 })], [domain('Sun', nine())])[0]).not.toHaveProperty('domains')
  })
})

describe('validateDomainFile', () => {
  it('accepts a good file and reports problems', () => {
    expect(validateDomainFile([domain('Sun', nine('a'))])).toEqual([])
    expect(validateDomainFile({})).toEqual(['file must contain a JSON array of domains'])
    expect(validateDomainFile([{ name: 'Sun', source: 'X', grantedPower: '', spells: [[]], extra: 1 }])).toEqual([
      'Sun: unknown field "extra"',
      'Sun: grantedPower is required',
      'Sun: spells must list levels 1–9',
    ])
  })
})

describe('the bundled domains file', () => {
  const domains: Domain[] = JSON.parse(readFileSync('public/data/domains.json', 'utf8'))
  const files: string[] = JSON.parse(readFileSync('public/data/spells/manifest.json', 'utf8'))
  const ids = new Set(files.flatMap((f) => (JSON.parse(readFileSync(`public/data/spells/${f}`, 'utf8')) as { id: string }[]).map((s) => s.id)))

  it('is valid and names only bundled spells', () => {
    expect(validateDomainFile(domains)).toEqual([])
    for (const d of domains) for (const id of d.spells.flat()) expect(ids.has(id), `${d.name}: ${id}`).toBe(true)
  })
  it('has a spell at every level, except where the app lacks the spell', () => {
    // Spells not in the app: mass sanctuary (SpC) and aspect of the deity (BoED).
    const gaps = domains.flatMap((d) => d.spells.flatMap((lv, i) => (lv.length ? [] : [`${d.name} ${i + 1}`])))
    expect(gaps).toEqual(['Balance 5', 'Herald 7'])
  })
  it('leaves out the Forgotten Realms domains Spell Compendium reprints', () => {
    expect(domains.filter((d) => ['Drow', 'Spider'].includes(d.name))).toEqual([])
  })
  it('includes the Player’s Handbook domains', () => {
    const names = new Set(domains.map((d) => d.name))
    for (const d of ['Air', 'Animal', 'Chaos', 'Death', 'Destruction', 'Earth', 'Evil', 'Fire', 'Good', 'Healing', 'Knowledge', 'Law', 'Luck', 'Magic', 'Plant', 'Protection', 'Strength', 'Sun', 'Travel', 'Trickery', 'War', 'Water'])
      expect(names.has(d), d).toBe(true)
  })
})
