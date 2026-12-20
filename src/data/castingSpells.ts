// The spells a character prepares from: a spellbook caster's books, or the whole class list
// (plus, for clerics, the spells of their two domains).

import { useMemo } from 'react'
import { classRules, domainLevel, type Character } from '../rules'
import type { CharacterRecord } from './db'
import { useKnownSpells } from './hooks'
import type { Spell } from './spell-schema'
import { useSpells } from './spells'

/** The class list (level = class level) plus domain spells (level = domain level). */
export function classListPool(c: Character, all: Spell[]): Spell[] {
  const r = classRules(c)
  return all.flatMap((s) => {
    const level = s.levels[r.list] ?? (r.domains ? domainLevel(c, s) : undefined)
    return level === undefined ? [] : [{ ...s, level }]
  })
}

export function useCastingSpells(character: CharacterRecord) {
  const r = classRules(character)
  const { spells, byId: listById, loading } = useSpells(r.spellbook ? r.list : 'all')
  const known = useKnownSpells(r.spellbook ? character.id : undefined)
  return useMemo(() => {
    if (!r.spellbook) {
      const pool = classListPool(character, spells)
      const byId = new Map(pool.map((s) => [s.id, s]))
      return { pool, byId, knownIds: new Set(byId.keys()) as ReadonlySet<string>, loading }
    }
    const knownIds: ReadonlySet<string> = new Set((known ?? []).map((k) => k.spellId))
    const pool = [...knownIds].map((id) => listById.get(id)).filter((s): s is Spell => !!s)
    return { pool, byId: listById, knownIds, loading: loading || !known }
  }, [r, character, spells, listById, known, loading])
}
