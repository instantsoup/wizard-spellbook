// On-device storage (IndexedDB via Dexie). Every schema change is a new version with an
// upgrade; backup restore (backup.ts) must repair older backups the same way.

import Dexie, { type EntityTable, type Transaction } from 'dexie'
import { MIGRATIONS } from './migrate'
import type { KnownSpell, PreparedSlot, Character } from '../rules'
import type { SpellRecord } from './spell-schema'

export interface CharacterRecord extends Character {
  id: string
  name: string
  createdAt: number
  updatedAt: number
  /**
   * Ids of the 0-level spells already given to this character as starting cantrips. A cantrip
   * that appears later (a new book) is added once; one the player removed is not added back.
   */
  cantripsOffered?: string[]
  /** Spells this character has hidden from the Library (the Hidden filter shows them again). */
  hiddenSpells?: string[]
  /** Older flag: every cantrip except Kan'Derra's had been added. Read only, for upgrades. */
  allCantrips?: boolean
}

export interface KnownSpellRecord extends KnownSpell {
  id: string
  characterId: string
  addedAt: number
}

/** One of a character's spellbooks. Every character has at least one. */
export interface BookRecord {
  id: string
  characterId: string
  /** "Starting spellbook" for the first; the player names the rest. */
  name: string
  /** A Boccob's blessed book: 1000 pages, and writing spells in it costs nothing (DMG). */
  boccobs?: boolean
  createdAt: number
}

export const STARTING_BOOK_NAME = 'Starting spellbook'

export interface PreparedDayRecord {
  id: string
  characterId: string
  label?: string
  startedAt: number
  /** 1 = the character's current day (number so it can be indexed). */
  current: 0 | 1
  slots: PreparedSlot[]
}

export interface PrepTemplateRecord {
  id: string
  characterId: string
  name: string
  picks: Pick<PreparedSlot, 'slotLevel' | 'kind' | 'spellId'>[]
}

/** Spells imported from a JSON file or entered with the custom spell form. */
export interface StoredSpellRecord extends SpellRecord {
  origin: 'imported' | 'custom'
}

export interface SettingRecord {
  key: string
  value: unknown
}

export class SpellbookDB extends Dexie {
  characters!: EntityTable<CharacterRecord, 'id'>
  knownSpells!: EntityTable<KnownSpellRecord, 'id'>
  days!: EntityTable<PreparedDayRecord, 'id'>
  templates!: EntityTable<PrepTemplateRecord, 'id'>
  storedSpells!: EntityTable<StoredSpellRecord, 'id'>
  settings!: EntityTable<SettingRecord, 'key'>
  books!: EntityTable<BookRecord, 'id'>

  // The app's old name; renaming the database would hide everyone's saved data.
  constructor(name = 'wizard-spellbook') {
    super(name)
    this.version(1).stores({
      characters: 'id, name',
      knownSpells: 'id, characterId, spellId, [characterId+spellId]',
      days: 'id, characterId, [characterId+current]',
      templates: 'id, characterId',
      ledger: 'id, characterId',
      storedSpells: 'id, origin',
      settings: 'key',
    })
    // Each upgrade below runs the table's migration from migrate.ts (the same one backup
    // restore uses), so old phones and old backups are repaired the same way.
    // v2: table-rule settings were removed from saved wizards.
    this.version(2).stores({}).upgrade((tx) => migrateTable(tx, 'characters'))
    // v3: the app tracks only spellbook costs; drop extra costs (the ledger table goes in v6).
    this.version(3).stores({}).upgrade((tx) => migrateTable(tx, 'knownSpells'))
    // v4: custom casting stores a score for spells per day instead of a modifier.
    this.version(4).stores({}).upgrade((tx) => migrateTable(tx, 'characters'))
    // v5: characters can have several spellbooks. Each gets a starting book holding the
    // spells it already knows.
    this.version(5)
      .stores({ books: 'id, characterId', knownSpells: 'id, characterId, spellId, bookId, [characterId+spellId]' })
      .upgrade(async (tx) => {
        for (const c of await tx.table('characters').toArray()) await repairBooks(tx.table('books'), tx.table('knownSpells'), c.id, c.createdAt)
      })
    // v6: the ledger table (manual expenses, emptied in v3) is gone; the Ledger page is built
    // from the book entries.
    this.version(6).stores({ ledger: null })
    // v7: the class level is stored as classLevel (was wizardLevel).
    this.version(7).stores({}).upgrade((tx) => migrateTable(tx, 'characters'))
  }
}

export const newId = () => crypto.randomUUID()

/** Runs a table's migration (migrate.ts) over every saved row. */
function migrateTable(tx: Transaction, table: string) {
  const migrate = MIGRATIONS[table]
  if (!migrate) return
  return tx
    .table(table)
    .toCollection()
    .modify((row: Record<string, unknown>, ref: { value: unknown }) => {
      ref.value = migrate(row)
    })
}

/** A character's books, oldest (the starting book) first. */
export const sortBooks = (books: BookRecord[]) => books.sort((a, b) => a.createdAt - b.createdAt || a.name.localeCompare(b.name))

/**
 * Makes sure a character has a book and every entry is in one of its books: adds a "Starting
 * spellbook" if there is none, and moves entries without a (surviving) book into the first.
 * Used by the v5 upgrade, by backup restore and before writing spells.
 */
export async function repairBooks(
  books: EntityTable<BookRecord, 'id'>,
  knownSpells: EntityTable<KnownSpellRecord, 'id'>,
  characterId: string,
  createdAt = Date.now(),
): Promise<BookRecord[]> {
  let list = sortBooks(await books.where('characterId').equals(characterId).toArray())
  if (!list.length) {
    const book: BookRecord = { id: newId(), characterId, name: STARTING_BOOK_NAME, createdAt }
    await books.add(book)
    list = [book]
  }
  const ids = new Set(list.map((b) => b.id))
  await knownSpells
    .where('characterId')
    .equals(characterId)
    .filter((k) => !k.bookId || !ids.has(k.bookId))
    .modify({ bookId: list[0].id })
  return list
}

export const db = new SpellbookDB()

/** Ask the browser not to clear our data under storage pressure. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true
    return (await navigator.storage?.persist?.()) ?? false
  } catch {
    return false
  }
}
