import { abilityModifier, MAX_CLASS_LEVEL, MIN_CLASS_LEVEL, minIntForSpellLevel } from './tables'
import { classRules } from './classes'
import { check, SPECIALIZABLE_SCHOOLS, type RuleCheck, type School, type Character } from './types'

/** Int used for bonus spells, casting and minimum-Int checks (score + item + inherent bonuses). */
export function effectiveInt(c: Character): number {
  return c.int.base + c.int.enhancement + c.int.inherent
}

const NO_SCORE = { base: 10, enhancement: 0, inherent: 0 }

/** The class's casting ability score (Int, Wis) as entered, before bonuses. */
export function castingAbility(c: Character) {
  return (classRules(c).ability.key === 'wis' ? c.wis : c.int) ?? NO_SCORE
}

/** The casting ability score with bonuses (Int for wizards, Wis for clerics). */
export function effectiveCastingAbility(c: Character): number {
  const a = castingAbility(c)
  return a.base + a.enhancement + a.inherent
}

/** Caster level for spells per day: wizard levels plus prestige class levels that add spellcasting (max 20). */
export function casterLevel(c: Character): number {
  return Math.min(MAX_CLASS_LEVEL, c.classLevel + (c.extraCasterLevels ?? 0))
}

/** Score for bonus spells per day and the minimum to cast: the custom one if set, otherwise Int. */
export function castingScore(c: Character): number {
  return c.customCasting?.score ?? effectiveCastingAbility(c)
}

/** Modifier for bonus spells per day (from the casting score). */
export function bonusSpellModifier(c: Character): number {
  return abilityModifier(castingScore(c))
}

/** Modifier added to spell DCs: the custom one if set, otherwise Int's. */
export function dcModifier(c: Character): number {
  return c.customCasting?.dc ?? abilityModifier(effectiveCastingAbility(c))
}

/** What the casting score is called in messages: "Int", "Wis" or "casting score". */
export const castingScoreName = (c: Character): string => (c.customCasting ? 'casting score' : classRules(c).ability.short)

/** Is the casting score at least 10 + spell level? */
export function meetsCastingMinimum(c: Character, spellLevel: number): boolean {
  return castingScore(c) >= minIntForSpellLevel(spellLevel)
}

/** Save DC for a spell of this level: 10 + spell level + DC modifier. */
export function spellDc(c: Character, spellLevel: number): number {
  return 10 + spellLevel + dcModifier(c)
}

export function isProhibited(c: Character, school: School): boolean {
  return c.prohibited.includes(school)
}

/** How many prohibited schools a specialty requires (PHB: two; Divination: one). */
export function requiredProhibitedCount(specialty: School | undefined): number {
  if (!specialty) return 0
  return specialty === 'Divination' ? 1 : 2
}

/** Validates level, the casting ability, and the class's choices (specialty or domains). */
export function validateCharacter(c: Character): RuleCheck {
  const r = classRules(c)
  const errors: string[] = []
  const warnings: string[] = []

  if (!Number.isInteger(c.classLevel) || c.classLevel < MIN_CLASS_LEVEL || c.classLevel > MAX_CLASS_LEVEL) {
    errors.push(`${r.label} level must be between 1 and 20.`)
  }
  const extra = c.extraCasterLevels ?? 0
  if (!Number.isInteger(extra) || extra < 0) errors.push('Prestige class caster levels must be 0 or more.')
  else if (c.classLevel + extra > MAX_CLASS_LEVEL) warnings.push('Caster level is capped at 20 for spells per day.')
  if (c.customCasting && ![c.customCasting.score, c.customCasting.dc].every(Number.isInteger)) {
    errors.push('Casting score and DC modifier must be whole numbers.')
  }
  const ability = castingAbility(c)
  for (const [k, v] of Object.entries(ability)) {
    if (!Number.isInteger(v)) errors.push(`${r.ability.short} ${k} must be a whole number.`)
  }
  if (ability.base < 1) errors.push(`${r.ability.name} score must be at least 1.`)
  if (!meetsCastingMinimum(c, 1)) warnings.push(`With ${castingScoreName(c)} below 11 a ${r.label.toLowerCase()} cannot cast 1st-level spells.`)
  // The starting Int modifier fixes how many free spells a spellbook starts with.
  if (r.spellbook && abilityModifier(c.int.base) !== c.intModAtLevel1 && c.classLevel === 1) {
    warnings.push('Starting Int modifier does not match base Int.')
  }

  if (r.specialty) validateSpecialty(c, errors)
  else if (c.specialty || c.prohibited.length) errors.push(`${r.label}s have no specialty or prohibited schools.`)
  if (r.domains) {
    const domains = c.domains ?? []
    if (domains.length !== 2 || new Set(domains).size !== 2) errors.push('Choose two different domains.')
  }
  return check(errors, warnings)
}

/** A specialist gives up two schools (Divination one); a generalist none. */
function validateSpecialty(c: Character, errors: string[]) {
  const { specialty, prohibited } = c
  if (new Set(prohibited).size !== prohibited.length) errors.push('A school is prohibited twice.')
  if (specialty) {
    if (!(SPECIALIZABLE_SCHOOLS as readonly School[]).includes(specialty)) {
      errors.push(`${specialty} cannot be a specialty school.`)
    }
    if (prohibited.includes(specialty)) errors.push('You cannot prohibit your own specialty school.')
    const need = requiredProhibitedCount(specialty)
    if (prohibited.length !== need) {
      errors.push(
        specialty === 'Divination'
          ? 'A Divination specialist gives up exactly one other school.'
          : `A specialist gives up exactly two other schools (${prohibited.length} chosen).`,
      )
    }
  } else if (prohibited.length > 0) {
    errors.push('A generalist wizard has no prohibited schools.')
  }
  if (prohibited.includes('Divination')) errors.push('Divination cannot be a prohibited school.')
  if (prohibited.includes('Universal')) errors.push('Universal cannot be a prohibited school.')
}
