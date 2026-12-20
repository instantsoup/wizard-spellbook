import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import { S } from '../rules/fixtures'
import type { SpellRecord } from './spell-schema'
import { createSpellStore } from './spells'

const flush = () => new Promise((r) => setTimeout(r, 0))

function setup(fetcher: () => Promise<SpellRecord[]>) {
  let pushStored: (s: SpellRecord[]) => void = () => {}
  const watch = vi.fn((onChange: (s: SpellRecord[]) => void) => {
    pushStored = onChange
  })
  const store = createSpellStore(fetcher, watch)
  return { store, watch, pushStored: (s: SpellRecord[]) => pushStored(s) }
}

describe('spell store', () => {
  it('fetches and watches once, however many screens ask', async () => {
    const fetcher = vi.fn(async () => [S.fireball, S.magicMissile] as SpellRecord[])
    const { store, watch } = setup(fetcher)
    const unsubs = [store.subscribe(() => {}), store.subscribe(() => {}), store.subscribe(() => {})]
    await flush()
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(watch).toHaveBeenCalledTimes(1)
    unsubs.forEach((u) => u())
    store.subscribe(() => {}) // a screen opened later
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('builds each class list once and shares it until the spells change', async () => {
    const { store, pushStored } = setup(async () => [S.fireball, S.magicMissile])
    store.subscribe(() => {})
    expect(store.view(store.getSnapshot(), 'Wiz').loading).toBe(true)
    await flush()
    const snap = store.getSnapshot()
    const wiz = store.view(snap, 'Wiz')
    expect(wiz.loading).toBe(false)
    expect(store.view(snap, 'Wiz')).toBe(wiz)
    expect(wiz.spells.map((s) => s.id)).toEqual(['magic-missile', 'fireball']) // by level
    expect(wiz.alphabetical.map((s) => s.id)).toEqual(['fireball', 'magic-missile'])

    // An imported spell replaces the bundled one with the same id.
    pushStored([{ ...S.fireball, name: 'Fireball (imported)' }])
    const next = store.getSnapshot()
    expect(next).not.toBe(snap)
    expect(store.view(next, 'Wiz').byId.get('fireball')?.name).toBe('Fireball (imported)')
  })

  it('finishes every merge, imported spells included (the domain lists)', async () => {
    let pushStored: (s: SpellRecord[]) => void = () => {}
    const store = createSpellStore(
      async () => [S.fireball],
      (onChange) => (pushStored = onChange),
      (records) => records.map((r) => ({ ...r, domains: { Fire: 3 } })),
    )
    store.subscribe(() => {})
    await flush()
    pushStored([{ ...S.fireball, name: 'Fireball (imported)' }])
    const fireball = store.view(store.getSnapshot(), 'all').byId.get('fireball')
    expect([fireball?.name, fireball?.domains]).toEqual(['Fireball (imported)', { Fire: 3 }])
  })

  it('tells listeners when spells arrive or change', async () => {
    const { store, pushStored } = setup(async () => [S.fireball])
    const listener = vi.fn()
    store.subscribe(listener)
    await flush()
    expect(listener).toHaveBeenCalledTimes(1)
    pushStored([S.haste])
    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('reports a failed load and tries again for the next screen', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue([S.fireball])
    const { store } = setup(fetcher)
    store.subscribe(() => {})
    await flush()
    expect(store.view(store.getSnapshot(), 'Wiz')).toMatchObject({ loading: false, error: 'offline' })
    store.subscribe(() => {})
    await flush()
    expect(store.view(store.getSnapshot(), 'Wiz').spells).toHaveLength(1)
  })
})
