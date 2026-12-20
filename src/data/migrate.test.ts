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
