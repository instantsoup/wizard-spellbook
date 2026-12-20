// Alignment and the spells it affects.
// - Sanctified spells (Book of Exalted Deeds): "Evil characters cannot cast sanctified spells."
// - Casting a spell with an alignment descriptor is an act of that alignment (BoVD, BoED), so a
//   wizard opposed to it gets a note; nothing stops a wizard casting it. Corrupt spells are evil.
// (Clerics can't cast spells opposed to their own or their deity's alignment; that comes with
// cleric mode.)

import { classRules } from './classes'
import type { Spell } from '../data/spell-schema'
import type { Character } from './types'

export const ALIGNMENTS = ['LG', 'NG', 'CG', 'LN', 'N', 'CN', 'LE', 'NE', 'CE'] as const
export type Alignment = (typeof ALIGNMENTS)[number]

export const ALIGNMENT_NAMES: Record<Alignment, string> = {
  LG: 'Lawful good',
  NG: 'Neutral good',
  CG: 'Chaotic good',
  LN: 'Lawful neutral',
  N: 'True neutral',
  CN: 'Chaotic neutral',
  LE: 'Lawful evil',
  NE: 'Neutral evil',
  CE: 'Chaotic evil',
}

type Axis = 'Good' | 'Evil' | 'Lawful' | 'Chaotic'
const OPPOSITE: Record<Axis, Axis> = { Good: 'Evil', Evil: 'Good', Lawful: 'Chaotic', Chaotic: 'Lawful' }

function axes(a: Alignment): Axis[] {
  const out: Axis[] = []
  if (a[0] === 'L') out.push('Lawful')
  if (a[0] === 'C') out.push('Chaotic')
  if (a.endsWith('G')) out.push('Good')
  if (a.endsWith('E')) out.push('Evil')
  return out
}

export const isEvil = (c: Pick<Character, 'alignment'>) => !!c.alignment && axes(c.alignment).includes('Evil')

/** Why this character can't cast the spell at all, or undefined if it can. */
export function alignmentBar(
  c: Pick<Character, 'alignment' | 'casterClass' | 'deityAlignment'>,
  spell: Pick<Spell, 'special'> & Partial<Pick<Spell, 'descriptors'>>,
): string | undefined {
  if (spell.special === 'Sanctified' && isEvil(c)) return "Evil characters can't cast sanctified spells."
  // PHB: a cleric can't cast spells of an alignment opposed to his own or his deity's.
  if (classRules(c).opposedAlignmentBlocks) {
    for (const [who, a] of [['your', c.alignment], ["your deity's", c.deityAlignment]] as const) {
      if (!a) continue
      const opposed = (spell.descriptors ?? []).find((d) => d in OPPOSITE && axes(a).includes(OPPOSITE[d as Axis]))
      if (opposed) return `Clerics can't cast ${opposed.toLowerCase()} spells: it's opposed to ${who} alignment.`
    }
  }
  return undefined
}

/** Notes for spells whose alignment the character is opposed to (casting one is an act of that alignment). */
export function alignmentNotes(c: Pick<Character, 'alignment' | 'casterClass'>, spell: Pick<Spell, 'descriptors' | 'special'>): string[] {
  // Classes blocked from opposed spells outright (alignmentBar) get no notes.
  if (!c.alignment || classRules(c).opposedAlignmentBlocks) return []
  const own = axes(c.alignment)
  const spellAxes = new Set<Axis>(spell.descriptors.filter((d): d is Axis => d in OPPOSITE))
  if (spell.special === 'Corrupt') spellAxes.add('Evil')
  return [...spellAxes]
    .filter((a) => own.includes(OPPOSITE[a]))
    .map((a) => `Casting a${a === 'Evil' ? 'n' : ''} ${a.toLowerCase()} spell is ${a === 'Evil' ? 'an' : 'a'} ${a.toLowerCase()} act.`)
}
