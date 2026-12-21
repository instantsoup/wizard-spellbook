import MiniSearch from 'minisearch'
import { allLevels, byName, type School, type Spell } from '../../data/spell-schema'
import { alignmentBar, casterLevel, isProhibited, maxSpellLevel, meetsCastingMinimum, type Character } from '../../rules'

export type ExcludableComponent = 'V' | 'S' | 'M' | 'F' | 'XP'

export interface LibraryFilters {
  query: string
  levels: number[]
  schools: School[]
  notInBook: boolean
  castableNow: boolean
  /** Show only the spells the character has hidden (otherwise they never appear). */
  hidden: boolean
  /** Hide spells that need any of these components. */
  without: ExcludableComponent[]
  sources: string[]
  subschool?: string
  descriptor?: string
}

export const EMPTY_FILTERS: LibraryFilters = {
  query: '',
  levels: [],
  schools: [],
  notInBook: false,
  castableNow: false,
  hidden: false,
  without: [],
  sources: [],
}

export function activeFilterCount(f: LibraryFilters): number {
  return (
    (f.levels.length ? 1 : 0) +
    (f.schools.length ? 1 : 0) +
    (f.notInBook ? 1 : 0) +
    (f.castableNow ? 1 : 0) +
    (f.hidden ? 1 : 0) +
    (f.without.length ? 1 : 0) +
    (f.sources.length ? 1 : 0) +
    (f.subschool ? 1 : 0) +
    (f.descriptor ? 1 : 0)
  )
}

function buildSearchIndex(spells: Spell[]) {
  const index = new MiniSearch<Spell>({
    fields: ['name', 'summary', 'descriptorText', 'description'],
    storeFields: [],
    extractField: (doc, field) =>
      field === 'descriptorText' ? [doc.subschool, ...doc.descriptors].filter(Boolean).join(' ') : (doc as unknown as Record<string, string>)[field],
    searchOptions: { boost: { name: 5, summary: 2, descriptorText: 2 }, prefix: true, fuzzy: 0.2, combineWith: 'AND' },
  })
  index.addAll(spells)
  return index
}

// One index per spell list, built the first time someone searches it: the lists come from the
// shared spell store, so the index survives leaving and reopening the Library.
const indexes = new WeakMap<Spell[], MiniSearch<Spell>>()
export function searchIndexFor(spells: Spell[]): MiniSearch<Spell> {
  let index = indexes.get(spells)
  if (!index) indexes.set(spells, (index = buildSearchIndex(spells)))
  return index
}

const isSortedByName = (spells: Spell[]) => spells.every((s, i) => i === 0 || byName(spells[i - 1], s) <= 0)

/**
 * Applies filters (prohibited schools never appear). Results are alphabetical (use the level
 * filters to narrow by level); with a search query they are ordered by relevance instead. Without a character (browsing), the book and castable filters do nothing;
 * with `anyLevel` (every class list shown), a level filter matches a spell's level on any list.
 */
/** A spell the character can never cast (prohibited school, or barred by alignment): the Library hides it. */
export function neverCastable(character: Character | undefined, s: Spell): boolean {
  return !!character && (isProhibited(character, s.school) || !!alignmentBar(character, s))
}

export function filterSpells(
  spells: Spell[],
  f: LibraryFilters,
  ctx: { character?: Character; knownIds?: ReadonlySet<string>; hiddenIds?: ReadonlySet<string>; anyLevel?: boolean },
): Spell[] {
  const { character, knownIds = new Set<string>(), hiddenIds = new Set<string>() } = ctx
  const castable = character ? maxSpellLevel(casterLevel(character)) : 9
  const prohibited = (s: School) => !!character && isProhibited(character, s)
  // A remembered school filter may name a school that is now prohibited: ignore it.
  const schools = f.schools.filter((s) => !prohibited(s))
  const levelMatch = (s: Spell) => (ctx.anyLevel ? allLevels(s).some((l) => f.levels.includes(l)) : f.levels.includes(s.level))

  // Lists from the spell store come alphabetical already; sorting again costs a phone ~2,500 comparisons a tap.
  let ordered = isSortedByName(spells) ? spells : [...spells].sort(byName)
  const q = f.query.trim()
  if (q) {
    const index = searchIndexFor(spells)
    const rank = new Map(index.search(q).map((r, i) => [r.id as string, i]))
    // Names starting with the query come first, then by search relevance.
    const lower = q.toLowerCase()
    const starts = (s: Spell) => (s.name.toLowerCase().startsWith(lower) ? 0 : 1)
    ordered = spells
      .filter((s) => rank.has(s.id))
      .sort((a, b) => starts(a) - starts(b) || rank.get(a.id)! - rank.get(b.id)!)
  }

  return ordered.filter(
    (s) =>
      (!f.levels.length || levelMatch(s)) &&
      (!schools.length || schools.includes(s.school)) &&
      (!character || !f.notInBook || !knownIds.has(s.id)) &&
      (!character || !f.castableNow || (s.level <= castable && meetsCastingMinimum(character, s.level))) &&
      !neverCastable(character, s) &&
      hiddenIds.has(s.id) === f.hidden &&
      !f.without.some((c) => s.components.includes(c)) &&
      (!f.sources.length || f.sources.includes(s.source)) &&
      (!f.subschool || s.subschool === f.subschool) &&
      (!f.descriptor || s.descriptors.includes(f.descriptor)),
  )
}

/** Distinct values for the "more filters" pickers. */
export function filterOptions(spells: Spell[]) {
  const uniq = (xs: (string | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x))].sort()
  return {
    sources: uniq(spells.map((s) => s.source)),
    subschools: uniq(spells.flatMap((s) => (s.subschool ? s.subschool.split(/,\s*|\s+or\s+/) : []))),
    descriptors: uniq(spells.flatMap((s) => s.descriptors)).filter((d) => !/see text|\bor\b/i.test(d)),
  }
}
