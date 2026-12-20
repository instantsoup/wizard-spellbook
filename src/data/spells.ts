// Loads the bundled spell files (manifest order) and merges spells stored on the
// device (imported / custom). Later entries with the same id replace earlier ones.

import { liveQuery } from 'dexie'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { db } from './db'
import { applyDomains, fetchDomains, type Domain } from './domains'
import { byName, spellsForClass, validateSpellFile, type Spell, type SpellList, type SpellRecord } from './spell-schema'

const base = () => `${import.meta.env.BASE_URL}data/spells/`

export async function fetchBundledSpells(fetcher: typeof fetch = fetch): Promise<SpellRecord[]> {
  const res = await fetcher(`${base()}manifest.json`)
  if (!res.ok) throw new Error(`Could not load spell list (${res.status}).`)
  const files = (await res.json()) as string[]
  const lists = await Promise.all(
    files.map(async (file) => {
      const r = await fetcher(`${base()}${file}`)
      if (!r.ok) throw new Error(`Could not load ${file} (${r.status}).`)
      const data = await r.json()
      const errors = validateSpellFile(data)
      if (errors.length) console.warn(`${file} has problems:`, errors)
      return data as SpellRecord[]
    }),
  )
  return lists.flat()
}

/** Merges spell files by id: later lists replace earlier records with the same id. */
function mergeRecords(lists: SpellRecord[][]): SpellRecord[] {
  const byId = new Map<string, SpellRecord>()
  for (const list of lists) for (const s of list) byId.set(s.id, s)
  return [...byId.values()]
}

/** Merges spell files by id (later lists win) and keeps the spells on one class list. */
export function mergeSpells(cls: SpellList, ...lists: SpellRecord[][]): Spell[] {
  return byLevel(spellsForClass(mergeRecords(lists), cls))
}

const byLevel = (spells: Spell[]) => spells.sort((a, b) => a.level - b.level || byName(a, b))

export interface SpellData {
  /** By level, then name. */
  spells: Spell[]
  /** The same spells by name (the Library's order). */
  alphabetical: Spell[]
  byId: Map<string, Spell>
  loading: boolean
  error?: string
}

interface Snapshot {
  /** Bundled files and device spells merged by id; undefined until the files load. */
  records?: SpellRecord[]
  error?: string
}

/**
 * The app's one copy of the spell data. The bundled files are fetched once and device spells
 * (imported, custom) watched once; each class list is built once per change and shared by every
 * screen, so moving between screens doesn't re-merge, re-sort or re-index ~2,500 spells.
 */
export function createSpellStore(
  fetcher: () => Promise<SpellRecord[]>,
  watchStored: (onChange: (s: SpellRecord[]) => void) => void,
  /** Applied to the merged records, device spells included (the domain lists). */
  finish: (records: SpellRecord[]) => SpellRecord[] = (r) => r,
) {
  let bundled: SpellRecord[] | undefined
  let stored: SpellRecord[] = []
  let snapshot: Snapshot = {}
  let started = false
  let watching = false
  let views = new Map<SpellList, SpellData>()
  const listeners = new Set<() => void>()

  const publish = (next: Snapshot) => {
    snapshot = next
    views = new Map()
    for (const l of listeners) l()
  }
  const remerge = () => bundled && publish({ records: finish(mergeRecords([bundled, stored])) })
  const load = () => {
    fetcher()
      .then((b) => {
        bundled = b
        remerge()
      })
      // A failed load is tried again the next time a screen asks for spells.
      .catch((e: Error) => {
        started = false
        publish({ error: e.message })
      })
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      if (!watching) {
        watching = true
        watchStored((s) => {
          stored = s
          remerge()
        })
      }
      if (!started) {
        started = true
        if (bundled === undefined) load()
      }
      return () => listeners.delete(listener)
    },
    getSnapshot: () => snapshot,
    /** The spells on one class list (or 'all'), built once per change. */
    view(snap: Snapshot, cls: SpellList): SpellData {
      if (snap !== snapshot) return build(snap, cls)
      let v = views.get(cls)
      if (!v) views.set(cls, (v = build(snap, cls)))
      return v
    },
  }
}

function build(snap: Snapshot, cls: SpellList): SpellData {
  const spells = snap.records ? byLevel(spellsForClass(snap.records, cls)) : []
  return {
    spells,
    alphabetical: [...spells].sort(byName),
    byId: new Map(spells.map((s) => [s.id, s])),
    loading: !snap.records && !snap.error,
    error: snap.error,
  }
}

let domainsPromise: Promise<Domain[]> | undefined
/** The cleric domain lists, fetched once. Without them the spells still load, with the domains their own records give. */
const loadDomains = () => (domainsPromise ??= fetchDomains().catch((e: Error) => (console.warn(e.message), [] as Domain[])))
let domains: Domain[] = []

const store = createSpellStore(
  // The domain lists arrive with the spell files, so every merge can apply them.
  () => Promise.all([fetchBundledSpells(), loadDomains()]).then(([records, d]) => ((domains = d), records)),
  (onChange) => {
    liveQuery(() => db.storedSpells.toArray()).subscribe({
      next: (rows) => onChange(rows.map(({ origin: _o, ...s }) => s)),
      error: (e) => console.warn('Could not read your imported spells:', e),
    })
  },
  // Imported full-text records replace bundled ones by id, so they get the domain lists too.
  (records) => applyDomains(records, domains),
)

/** The cleric domains (granted powers and spell lists); empty until loaded. */
export function useDomains(): Domain[] {
  const [list, setList] = useState<Domain[]>([])
  useEffect(() => {
    let live = true
    loadDomains().then((d) => live && setList(d))
    return () => {
      live = false
    }
  }, [])
  return list
}
/** Spells on one class list (the wizard's Sor/Wiz list by default), or 'all'. */
export function useSpells(cls: SpellList = 'Wiz'): SpellData {
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot)
  return store.view(snap, cls)
}
