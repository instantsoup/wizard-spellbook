// What each spellcasting class does differently. The rest of the app asks these questions
// (does it keep a spellbook? does it have domains?) instead of checking the class by name, so a
// new class is a new entry here plus whatever rules are new to it.

import type { ClassCode } from '../data/spell-schema'
import { CLERIC_SPELLS_PER_DAY, WIZARD_SPELLS_PER_DAY, type SpellsPerDayTable } from './tables'

/** Spellcasting classes the app knows. */
export type CasterClass = 'wizard' | 'cleric'

export interface ClassRules {
  /** "Wizard" */
  label: string
  /** The class's spell list in spell files ("Wiz" is the sorcerer/wizard list). */
  list: ClassCode
  /** The casting ability: the character field that holds it, and its names. */
  ability: { key: 'int' | 'wis'; short: 'Int' | 'Wis'; name: 'Intelligence' | 'Wisdom' }
  /** Base spells per day by class level. */
  spellsPerDay: SpellsPerDayTable
  /**
   * Learns spells into spellbooks: gold and page costs, free picks on leveling, starting
   * cantrips, the Book and Ledger screens. Without one the class prepares from its whole list.
   */
  spellbook: boolean
  /** May specialize in a school (an extra slot per level) and give up others. */
  specialty: boolean
  /** Two domains, and one domain slot per spell level 1–9 for a spell from either. */
  domains: boolean
  /** May swap a prepared spell (not a domain spell) for a cure or inflict spell of its level. */
  spontaneousCure: boolean
  /**
   * Can't cast spells of an alignment opposed to its own or its deity's (PHB p. 32). Otherwise
   * casting one is only noted as an act of that alignment.
   */
  opposedAlignmentBlocks: boolean
}

export const CLASS_RULES: Record<CasterClass, ClassRules> = {
  wizard: {
    label: 'Wizard',
    list: 'Wiz',
    ability: { key: 'int', short: 'Int', name: 'Intelligence' },
    spellsPerDay: WIZARD_SPELLS_PER_DAY,
    spellbook: true,
    specialty: true,
    domains: false,
    spontaneousCure: false,
    opposedAlignmentBlocks: false,
  },
  cleric: {
    label: 'Cleric',
    list: 'Clr',
    ability: { key: 'wis', short: 'Wis', name: 'Wisdom' },
    spellsPerDay: CLERIC_SPELLS_PER_DAY,
    spellbook: false,
    specialty: false,
    domains: true,
    spontaneousCure: true,
    opposedAlignmentBlocks: true,
  },
}

export const CASTER_CLASSES = Object.keys(CLASS_RULES) as CasterClass[]

/** The rules for a character's class. Characters made before classes existed are wizards. */
export function classRules(c: { casterClass?: CasterClass }): ClassRules {
  return CLASS_RULES[c.casterClass ?? 'wizard']
}
