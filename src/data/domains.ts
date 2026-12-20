// Cleric domains (public/data/domains.json): each domain's granted power and its spell for
// every level 1–9. The lists are applied to the spells when they load, so a domain's spells
// come from its list even when a spell's own record (or an imported full-text record) doesn't
// name the domain.

import type { SpellRecord } from './spell-schema'

export interface Domain {
  name: string
  /** Book the domain comes from, e.g. "Spell Compendium", "SRD". */
  source: string
  page?: number | null
  /** E.g. "Must be chaotic evil." */
  requirement?: string
  grantedPower: string
  /** "Su", "Ex" or "Sp" when the book says. */
  powerType?: string
  /** Spell ids for levels 1–9 (index 0 is 1st level). Two ids where the domain offers a choice. */
  spells: string[][]
  /** Footnotes, e.g. "* Chaotic evil creatures only." */
  notes?: string[]
}

const FIELDS = new Set(['name', 'source', 'page', 'requirement', 'grantedPower', 'powerType', 'spells', 'notes'])

/** Problems with a domains file, as readable strings (empty when it's fine). */
export function validateDomainFile(raw: unknown): string[] {
  if (!Array.isArray(raw)) return ['file must contain a JSON array of domains']
  const errors: string[] = []
  const seen = new Set<string>()
  raw.forEach((d: Record<string, unknown>, i) => {
    const label = typeof d?.name === 'string' ? d.name : `#${i}`
    if (typeof d !== 'object' || d === null) return void errors.push(`${label}: not an object`)
    for (const k of Object.keys(d)) if (!FIELDS.has(k)) errors.push(`${label}: unknown field "${k}"`)
    for (const k of ['name', 'source', 'grantedPower'] as const)
      if (typeof d[k] !== 'string' || !(d[k] as string).trim()) errors.push(`${label}: ${k} is required`)
    if (seen.has(label)) errors.push(`${label}: listed twice`)
    seen.add(label)
    const spells = d.spells
    if (!Array.isArray(spells) || spells.length !== 9) errors.push(`${label}: spells must list levels 1–9`)
    else if (!spells.every((lv) => Array.isArray(lv) && lv.every((id) => typeof id === 'string' && id)))
      errors.push(`${label}: each level must be a list of spell ids`)
  })
  return errors
}

/**
 * Applies the domain lists to spell records: for every domain in `domains`, a spell's level
 * in that domain is taken from the list only (records keep their other domains, such as
 * Kan'Derra's Facets). Returns new records; the input isn't changed.
 */
export function applyDomains(records: SpellRecord[], domains: Domain[]): SpellRecord[] {
  if (!domains.length) return records
  const listed = new Set(domains.map((d) => d.name))
  const add = new Map<string, Record<string, number>>()
  for (const d of domains)
    d.spells.forEach((ids, i) => {
      for (const id of ids) {
        const m = add.get(id) ?? {}
        m[d.name] = Math.min(m[d.name] ?? 9, i + 1)
        add.set(id, m)
      }
    })
  return records.map((r) => {
    const own = Object.entries(r.domains ?? {}).filter(([d]) => !listed.has(d))
    const merged = { ...Object.fromEntries(own), ...add.get(r.id) }
    if (!Object.keys(merged).length) {
      if (!r.domains) return r
      const { domains: _d, ...rest } = r
      return rest
    }
    const sorted = Object.fromEntries(Object.entries(merged).sort(([a], [b]) => a.localeCompare(b)))
    return { ...r, domains: sorted }
  })
}

export async function fetchDomains(fetcher: typeof fetch = fetch): Promise<Domain[]> {
  const res = await fetcher(`${import.meta.env.BASE_URL}data/domains.json`)
  if (!res.ok) throw new Error(`Could not load domains (${res.status}).`)
  const data = await res.json()
  const errors = validateDomainFile(data)
  if (errors.length) console.warn('domains.json has problems:', errors)
  return data as Domain[]
}
