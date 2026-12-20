import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { expect, it } from 'vitest'
import { SpellbookDB } from './db'

it('upgrades a saved custom-casting modifier to a score', async () => {
  const name = 'migrate-test'
  const old = new Dexie(name)
  old.version(3).stores({
    characters: 'id, name',
    knownSpells: 'id, characterId, spellId, [characterId+spellId]',
    days: 'id, characterId, [characterId+current]',
    templates: 'id, characterId',
    ledger: 'id, characterId',
    storedSpells: 'id, origin',
    settings: 'key',
  })
  await old.table('characters').add({ id: 'c1', name: 'Scholar', customCasting: { bonusSpells: 10, dc: 12 } })
  old.close()

  const db = new SpellbookDB(name)
  expect(await db.characters.get('c1')).toMatchObject({ customCasting: { score: 30, dc: 12 } })
  db.close()
})

it('renames the stored wizardLevel to classLevel', async () => {
  const name = 'migrate-class-level'
  const old = new Dexie(name)
  old.version(6).stores({
    characters: 'id, name',
    knownSpells: 'id, characterId, spellId, bookId, [characterId+spellId]',
    days: 'id, characterId, [characterId+current]',
    templates: 'id, characterId',
    storedSpells: 'id, origin',
    settings: 'key',
    books: 'id, characterId',
  })
  await old.table('characters').add({ id: 'c1', name: 'Old', wizardLevel: 7 })
  old.close()

  const db = new SpellbookDB(name)
  const c = await db.characters.get('c1')
  expect(c).toMatchObject({ classLevel: 7 })
  expect(c).not.toHaveProperty('wizardLevel')
  db.close()
})

it('migrateCharacter keeps a classLevel that is already set', async () => {
  const { migrateCharacter } = await import('./migrate')
  expect(migrateCharacter({ classLevel: 3 })).toEqual({ classLevel: 3 })
  expect(migrateCharacter({ wizardLevel: 4 })).toEqual({ classLevel: 4 })
})

it('repairs old data the same way whether it is upgraded on the phone or restored from a backup', async () => {
  const { evoker5 } = await import('../rules/fixtures')
  const { parseBackup, restoreBackup } = await import('./backup')
  const { classLevel: _c, ...wizard } = evoker5
  const character = { ...wizard, id: 'c1', name: 'Old', wizardLevel: 5, createdAt: 1, updatedAt: 1, houseRules: { gpPerSpellLevel: 50 }, customCasting: { bonusSpells: 2, dc: 3 } }
  const entry = { id: 'k1', characterId: 'c1', spellId: 'haste', spellLevel: 3, method: 'scroll', costGp: 300, extraCostGp: 375, addedAt: 1 }

  // A phone that last ran version 1 of the app.
  const name = 'migrate-parity'
  const old = new Dexie(name)
  old.version(1).stores({ characters: 'id, name', knownSpells: 'id, characterId, spellId, [characterId+spellId]', days: 'id, characterId, [characterId+current]', templates: 'id, characterId', ledger: 'id, characterId', storedSpells: 'id, origin', settings: 'key' })
  await old.table('characters').add(character)
  await old.table('knownSpells').add(entry)
  old.close()
  const upgraded = new SpellbookDB(name)

  // A backup file from the same time.
  const restored = new SpellbookDB('migrate-parity-restored')
  await restoreBackup(parseBackup(JSON.stringify({ app: 'wizard-spellbook', version: 1, exportedAt: '', data: { characters: [character], knownSpells: [entry] } })), restored)

  const snapshot = async (d: SpellbookDB) => {
    const books = await d.books.toArray()
    return {
      characters: await d.characters.toArray(),
      knownSpells: (await d.knownSpells.toArray()).map((k) => ({ ...k, bookId: k.bookId === books[0]?.id ? 'starting' : k.bookId })),
      books: books.map((b) => b.name),
    }
  }
  const a = await snapshot(upgraded)
  expect(a).toEqual(await snapshot(restored))
  expect(a.characters[0]).toMatchObject({ classLevel: 5, customCasting: { score: 14, dc: 3 } })
  expect(a.characters[0]).not.toHaveProperty('houseRules')
  expect(a.knownSpells[0]).toMatchObject({ bookId: 'starting' })
  expect(a.knownSpells[0]).not.toHaveProperty('extraCostGp')
  expect(a.books).toEqual(['Starting spellbook'])
  upgraded.close()
  restored.close()
})
