// Bringing saved rows up to date. The database upgrades (db.ts) and backup restore (backup.ts)
// both use these, so an old phone and an old backup file end up with the same data. When a
// stored field changes, change it here and add a database version that runs it.

/**
 * A saved character.
 * - `houseRules` (table rules) were removed.
 * - Custom casting first stored a bonus-spell modifier; it now stores the score (10 + 2 x modifier).
 * - The class level was stored as `wizardLevel` (from before clerics); it is now `classLevel`.
 */
export function migrateCharacter(c: Record<string, unknown>): Record<string, unknown> {
  const { houseRules: _h, wizardLevel, ...out } = c
  if (out.classLevel === undefined && wizardLevel !== undefined) out.classLevel = wizardLevel
  const cc = out.customCasting as { bonusSpells?: number; score?: number; dc: number } | undefined
  if (cc && cc.score === undefined && typeof cc.bonusSpells === 'number') {
    out.customCasting = { score: 10 + 2 * cc.bonusSpells, dc: cc.dc }
  }
  return out
}

/** A spellbook entry: `extraCostGp` (costs beyond scribing) was removed. */
export function migrateKnownSpell(k: Record<string, unknown>): Record<string, unknown> {
  const { extraCostGp: _x, ...out } = k
  return out
}

type Row = Record<string, unknown>

/** Per-table migrations; tables not listed need none. */
export const MIGRATIONS: Partial<Record<string, (row: Row) => Row>> = {
  characters: migrateCharacter,
  knownSpells: migrateKnownSpell,
}

/** Brings a table's saved rows up to date. */
export function migrateRows(table: string, rows: Row[]): Row[] {
  const migrate = MIGRATIONS[table]
  return migrate ? rows.map(migrate) : rows
}
