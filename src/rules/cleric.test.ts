import { describe, expect, it } from 'vitest'
import type { Spell } from '../data/spell-schema'
import { alignmentBar, canFillSlot, computeSlots, domainLevel, listSlots, spellDc, spontaneousKind, spontaneousSpell, swapOne, swappableSlot, validateCharacter, type WizardCharacter } from '.'

const cleric5: WizardCharacter = {
  casterClass: 'cleric',
  wizardLevel: 5,
  int: { base: 10, enhancement: 0, inherent: 0 },
  intModAtLevel1: 0,
  prohibited: [],
  wis: { base: 16, enhancement: 0, inherent: 0 },
  domains: ['Fire', 'Sun'],
  alignment: 'LG',
}

const spell = (id: string, levels: Spell['levels'], extra: Partial<Spell> = {}): Spell => ({
  id,
  name: id,
  school: 'Evocation',
  level: levels.Clr ?? 0,
  levels,
  descriptors: [],
  components: ['V', 'S'],
  description: '-',
  source: 'SRD',
  ...extra,
})

describe('cleric', () => {
  it('uses the cleric table, Wisdom bonus spells and one domain slot per level 1+', () => {
    // Cleric 5: 5/3/2/1; Wis 16 (+3): +1 at levels 1–3; domain +1 at levels 1–3
    expect(computeSlots(cleric5).map((l) => [l.spellLevel, l.base, l.bonus, l.domain, l.total])).toEqual([
      [0, 5, 0, 0, 5],
      [1, 3, 1, 1, 5],
      [2, 2, 1, 1, 4],
      [3, 1, 1, 1, 3],
    ])
    expect(listSlots(cleric5).filter((s) => s.kind === 'domain').map((s) => s.slotLevel)).toEqual([1, 2, 3])
    expect(computeSlots(cleric5).every((l) => l.specialist === 0)).toBe(true)
    expect(spellDc(cleric5, 2)).toBe(15) // 10 + 2 + Wis 3
  })

  it('prepares any cleric spell in normal slots, and only domain spells in domain slots', () => {
    const bless = spell('bless', { Clr: 1, Pal: 1 })
    const burningHands = spell('burning-hands', { Sor: 1, Wiz: 1 }, { domains: { Fire: 1 } })
    const fireball = spell('fireball', { Sor: 3, Wiz: 3 }, { domains: { Fire: 4 } })
    const none = new Set<string>()
    expect(canFillSlot(cleric5, { slotLevel: 1, kind: 'base' }, bless, none).ok).toBe(true)
    expect(canFillSlot(cleric5, { slotLevel: 1, kind: 'base' }, burningHands, none).errors[0]).toMatch(/isn't on the cleric list/)
    expect(canFillSlot(cleric5, { slotLevel: 1, kind: 'domain' }, burningHands, none).ok).toBe(true)
    expect(canFillSlot(cleric5, { slotLevel: 1, kind: 'domain' }, bless, none).errors[0]).toMatch(/only hold spells from your domains \(Fire, Sun\)/)
    expect(canFillSlot(cleric5, { slotLevel: 3, kind: 'domain' }, fireball, none).errors[0]).toMatch(/level 4 domain spell/)
    expect(domainLevel(cleric5, { domains: { Sun: 2, Fire: 3 } })).toBe(2)
  })

  it("can't cast spells opposed to its own or its deity's alignment", () => {
    const evil = spell('desecrate', { Clr: 2 }, { descriptors: ['Evil'] })
    const lawful = spell('order', { Clr: 2 }, { descriptors: ['Lawful'] })
    expect(alignmentBar(cleric5, evil)).toMatch(/can't cast evil spells: it's opposed to your alignment/)
    expect(alignmentBar(cleric5, lawful)).toBeUndefined()
    expect(alignmentBar({ ...cleric5, alignment: 'NG', deityAlignment: 'CG' }, lawful)).toMatch(/opposed to your deity's alignment/)
    expect(alignmentBar({ ...cleric5, casterClass: 'wizard' }, evil)).toBeUndefined() // wizards get a note instead
  })

  it('swaps prepared spells for cure (good) or inflict (evil) spells; never domain slots', () => {
    expect(spontaneousSpell(cleric5, { slotLevel: 0, kind: 'base' })).toBe('cure-minor-wounds')
    expect(spontaneousSpell(cleric5, { slotLevel: 2, kind: 'bonus' })).toBe('cure-moderate-wounds')
    expect(spontaneousSpell(cleric5, { slotLevel: 9, kind: 'base' })).toBe('cure-critical-wounds-mass')
    expect(spontaneousSpell(cleric5, { slotLevel: 2, kind: 'domain' })).toBeUndefined()
    expect(spontaneousSpell({ ...cleric5, alignment: 'NE' }, { slotLevel: 1, kind: 'base' })).toBe('inflict-light-wounds')
    expect(spontaneousSpell({ ...cleric5, alignment: 'N', spontaneous: 'inflict' }, { slotLevel: 1, kind: 'base' })).toBe('inflict-light-wounds')
    expect(spontaneousSpell({ ...cleric5, casterClass: 'wizard' }, { slotLevel: 1, kind: 'base' })).toBeUndefined()
  })

  it('spends the first unexpended slot that is not a domain slot', () => {
    const slots = [
      { slotLevel: 1, kind: 'domain' as const, spellId: 'bless', expended: false },
      { slotLevel: 1, kind: 'base' as const, spellId: 'bless', expended: true },
      { slotLevel: 1, kind: 'base' as const, spellId: 'bless', expended: false },
    ]
    const group = { slotIndexes: [0, 1, 2] }
    expect(swappableSlot(slots, group)).toBe(2)
    const r = swapOne(slots, group)
    expect(r.index).toBe(2)
    expect(r.slots[2].expended).toBe(true)
    expect(swappableSlot(r.slots, group)).toBe(-1) // only the domain slot is left
    expect(swapOne(r.slots, group).index).toBe(-1)
    expect(spontaneousKind({ ...cleric5, alignment: 'N' })).toBe('cure')
    expect(spontaneousKind({ ...cleric5, alignment: 'CE' })).toBe('inflict')
  })

  it('needs two different domains and no specialty', () => {
    expect(validateCharacter(cleric5).ok).toBe(true)
    expect(validateCharacter({ ...cleric5, domains: ['Fire'] }).errors).toContain('Choose two different domains.')
    expect(validateCharacter({ ...cleric5, domains: ['Fire', 'Fire'] }).errors).toContain('Choose two different domains.')
    expect(validateCharacter({ ...cleric5, specialty: 'Evocation' }).errors).toContain('Clerics have no specialty or prohibited schools.')
  })
})
