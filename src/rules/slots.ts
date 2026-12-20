import { bonusSpellModifier, casterLevel, meetsCastingMinimum, spellDc } from './character'
import { classRules } from './classes'
import { baseSpellsPerDay, bonusSpells, maxSpellLevel } from './tables'
import type { SlotKind, Character } from './types'

export interface LevelSlots {
  spellLevel: number
  base: number
  bonus: number
  specialist: number
  /** Domain slots (clerics): one per spell level 1–9. */
  domain: number
  total: number
  /** The casting score is below 10 + spell level: the slots exist but can't be used. */
  locked: boolean
  /** Save DC for spells of this level. */
  dc: number
}

/** Slots per day for every spell level the character has access to (0 to max). */
export function computeSlots(c: Character): LevelSlots[] {
  const bonusMod = bonusSpellModifier(c)
  const cl = casterLevel(c)
  const r = classRules(c)
  const result: LevelSlots[] = []

  for (let spellLevel = 0; spellLevel <= maxSpellLevel(cl, r.spellsPerDay); spellLevel++) {
    const base = baseSpellsPerDay(cl, spellLevel, r.spellsPerDay) ?? 0
    const bonus = bonusSpells(bonusMod, spellLevel)
    // PHB: one extra spell of the specialty school per spell level, cantrips included.
    const specialist = r.specialty && c.specialty ? 1 : 0
    // PHB: a cleric gets one domain spell per spell level, 1st and up.
    const domain = r.domains && spellLevel >= 1 ? 1 : 0
    result.push({
      spellLevel,
      base,
      bonus,
      specialist,
      domain,
      total: base + bonus + specialist + domain,
      locked: !meetsCastingMinimum(c, spellLevel),
      dc: spellDc(c, spellLevel),
    })
  }
  return result
}

export interface SlotRef {
  slotLevel: number
  kind: SlotKind
}

/** One entry per individual slot, in display order: base, bonus, specialist, domain per level. */
export function listSlots(c: Character): SlotRef[] {
  return computeSlots(c).flatMap((l) => [
    ...Array.from({ length: l.base }, () => ({ slotLevel: l.spellLevel, kind: 'base' as const })),
    ...Array.from({ length: l.bonus }, () => ({ slotLevel: l.spellLevel, kind: 'bonus' as const })),
    ...Array.from({ length: l.specialist }, () => ({ slotLevel: l.spellLevel, kind: 'specialist' as const })),
    ...Array.from({ length: l.domain }, () => ({ slotLevel: l.spellLevel, kind: 'domain' as const })),
  ])
}
