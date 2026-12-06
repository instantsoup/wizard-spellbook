// The spells a character prepares from: a wizard's spellbooks, or a cleric's whole class list
// plus the spells of its two domains.

import { useMemo } from 'react'
import { domainLevel, isCleric, type WizardCharacter } from '../rules'
import type { CharacterRecord } from './db'
import { useKnownSpells } from './hooks'
import type { Spell } from './spell-schema'
import { useSpells } from './spells'

/** Cleric spells (level = cleric level) and domain spells (level = domain level). */
export function clericPool(c: WizardCharacter, all: Spell[]): Spell[] {
  return all.flatMap((s) => {
    const level = s.levels.Clr ?? domainLevel(c, s)
    return level === undefined ? [] : [{ ...s, level }]
  })
}

export function useCastingSpells(character: CharacterRecord) {
  const cleric = isCleric(character)
  const { spells, byId: listById, loading } = useSpells(cleric ? 'all' : 'Wiz')
  const known = useKnownSpells(cleric ? undefined : character.id)
  return useMemo(() => {
    if (cleric) {
      const pool = clericPool(character, spells)
      const byId = new Map(pool.map((s) => [s.id, s]))
      return { pool, byId, knownIds: new Set(byId.keys()) as ReadonlySet<string>, loading }
    }
    const knownIds: ReadonlySet<string> = new Set((known ?? []).map((k) => k.spellId))
    const pool = [...knownIds].map((id) => listById.get(id)).filter((s): s is Spell => !!s)
    return { pool, byId: listById, knownIds, loading: loading || !known }
  }, [cleric, character, spells, listById, known, loading])
}
