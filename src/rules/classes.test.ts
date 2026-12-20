import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CASTER_CLASSES, CLASS_RULES, classRules } from './classes'

describe('class rules', () => {
  it('treats characters without a class as wizards', () => {
    expect(classRules({})).toBe(CLASS_RULES.wizard)
    expect(classRules({ casterClass: 'cleric' })).toBe(CLASS_RULES.cleric)
  })

  it('gives every class a full spells-per-day table (levels 1–20, spell levels 0–9)', () => {
    for (const cls of CASTER_CLASSES) {
      const table = CLASS_RULES[cls].spellsPerDay
      expect(table).toHaveLength(21)
      for (let lvl = 1; lvl <= 20; lvl++) expect(table[lvl]).toHaveLength(10)
    }
  })

  it('only spellbook casters have specialties (the rest prepare from their whole list)', () => {
    for (const cls of CASTER_CLASSES) {
      const r = CLASS_RULES[cls]
      if (r.specialty) expect(r.spellbook).toBe(true)
    }
  })

  // Class differences belong in CLASS_RULES; screens and rules ask it instead of naming a class.
  it('is the only place that checks a class by name', () => {
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) => {
        const p = join(dir, f)
        return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : []
      })
    const offenders = files('src').filter((p) => !p.endsWith(join('rules', 'classes.ts')) && /casterClass\s*[!=]==|===?\s*'(wizard|cleric)'/.test(readFileSync(p, 'utf8')))
    expect(offenders).toEqual([])
  })
})
