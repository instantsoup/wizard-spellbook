// Fills in full text for SRD spells that the bundled index files carry as summaries only, and
// moves them into srd.json (the index files hold summaries only; a test checks).
// Those spells come from SRD chapters outside the spell chapters that build-srd.ts reads
// (divine domains, psionic spells), so they arrived from the spell lists without their text.
//
//   git clone --depth 1 https://github.com/olimot/srd-v3.5-md /some/dir
//   node scripts/fill-srd-text.ts /some/dir
//
// The description comes from the SRD, and any stat line the record lacks (target, area, material
// component...). Levels and existing stat lines are left alone: they were checked against the
// books, and this Markdown has conversion slips ("X P", lines split in two). Level differences are
// printed. Records that already have full text are skipped.

import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { slugify, validateSpellFile, type SpellRecord } from '../src/data/spell-schema.ts'
import { levelFields } from './lib/classes.ts'
import { parseFile, type ParsedSpell } from './lib/srd.ts'

const root = process.argv[2]
if (!root) {
  console.error('usage: node scripts/fill-srd-text.ts <srd-v3.5-md dir>')
  process.exit(1)
}

// [file, heading depth of each spell]
const SOURCES: [string, number][] = [
  ['divine/divine-domains-and-spells.md', 2],
  ['psionics/psionic-spells.md', 3],
]
const srd = new Map<string, ParsedSpell>()
for (const [file, depth] of SOURCES) {
  for (const s of parseFile(readFileSync(join(root, file), 'utf8'), depth)) srd.set(s.id, s)
}

// Stat lines added when the record lacks them.
const STATS = ['components', 'castingTime', 'range', 'target', 'targetLabel', 'area', 'effect', 'duration',
  'savingThrow', 'spellResistance', 'materialComponent', 'focus', 'xpCost'] as const

// Where this Markdown split a stat line in two (the rest landed in the description).
// `lead` is that stray first paragraph, dropped from the description.
const FIXES: Record<string, Partial<Record<(typeof STATS)[number] | 'lead', string>>> = {
  'true-creation': { effect: 'Unattended, nonmagical object of nonliving matter, up to 1 cu. ft./level', lead: '1 cu. ft./level' },
}

const dir = 'public/data/spells'
const srdPath = join(dir, 'srd.json')
const srdFile = JSON.parse(readFileSync(srdPath, 'utf8')) as SpellRecord[]
const summaryOnly = (s: SpellRecord) => s.source === 'SRD' && /Summary only\. Full text: SRD\./.test(s.description)
const notes: string[] = []
let moved = 0
for (const file of readdirSync(dir).filter((f) => /^index-.*\.json$/.test(f))) {
  const path = join(dir, file)
  const spells = JSON.parse(readFileSync(path, 'utf8')) as SpellRecord[]
  const keep: SpellRecord[] = []
  for (const s of spells) {
    const from = summaryOnly(s) ? (srd.get(s.id) ?? srd.get(slugify(s.name))) : undefined
    if (!from) {
      if (summaryOnly(s)) notes.push(`${s.name}: not found in the SRD chapters`)
      keep.push(s)
      continue
    }
    const ours = JSON.stringify(levelFields({ levels: s.levels ?? {}, domains: s.domains ?? {} }))
    const theirs = JSON.stringify(levelFields(from.info))
    if (ours !== theirs) notes.push(`${s.name}: app ${ours}, SRD ${theirs}`)
    // Keys keep their order; missing stat lines go at the end.
    const rec = { ...s } as Record<string, unknown>
    const fix = FIXES[s.id] ?? {}
    for (const k of STATS) {
      const v = fix[k] ?? from[k]
      const missing = rec[k] === undefined || (Array.isArray(rec[k]) && !(rec[k] as unknown[]).length)
      if (missing && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)) rec[k] = v
    }
    const lead = fix.lead && from.description.startsWith(fix.lead + '\n\n') ? fix.lead.length + 2 : 0
    rec.description = from.description.slice(lead)
    srdFile.push(rec as unknown as SpellRecord)
    moved++
  }
  if (keep.length < spells.length) writeFileSync(path, JSON.stringify(keep, null, 1) + '\n') // the index files use one-space indents
}
if (moved) {
  // Full text belongs in srd.json (index files are summaries only); it is sorted by name.
  srdFile.sort((a, b) => a.name.localeCompare(b.name))
  const errors = validateSpellFile(srdFile)
  if (errors.length) {
    console.error(errors.join('\n'))
    process.exit(1)
  }
  writeFileSync(srdPath, JSON.stringify(srdFile, null, 2) + '\n')
}
console.log(`Moved ${moved} spell(s) into srd.json with full text.`)
if (notes.length) console.log(`Check these (${notes.length}):\n  ${notes.join('\n  ')}`)
