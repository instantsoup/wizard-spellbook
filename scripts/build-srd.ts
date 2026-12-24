// One-time converter: 3.5 SRD spell Markdown -> public/data/spells/srd.json
//
// Source: https://github.com/olimot/srd-v3.5-md (Open Game Content, OGL v1.0a)
//
//   git clone --depth 1 https://github.com/olimot/srd-v3.5-md /some/dir
//   node scripts/build-srd.ts /some/dir/spells
//
// Every spell on a core class list (bard, cleric, druid, paladin, ranger, sorcerer, wizard) or
// a cleric domain is kept, with its levels for each.

import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { validateSpellFile, type ClassCode, type SpellRecord } from '../src/data/spell-schema.ts'
import { addLevel, isEmpty, levelFields, type LevelInfo } from './lib/classes.ts'
import { parseFile, unescape, type ParsedSpell } from './lib/srd.ts'

type Spell = SpellRecord

const srcDir = process.argv[2]
const outFile = process.argv[3] ?? 'public/data/spells/srd.json'
if (!srcDir) {
  console.error('usage: node scripts/build-srd.ts <srd-v3.5-md/spells dir> [out.json]')
  process.exit(1)
}

const files = readdirSync(srcDir).filter((f) => /^spells-.*\.md$/.test(f)).sort()
const parsed = files.flatMap((f) => parseFile(readFileSync(join(srcDir, f), 'utf8')))

// SRD "derived" spells ("This spell functions like _bull's strength_, except...") only list
// the stat lines that change. Fill the rest in from the base spell, following chains.
const INHERITED = ['components', 'materialComponent', 'focus', 'xpCost', 'castingTime', 'range',
  'target', 'targetLabel', 'area', 'effect', 'duration', 'savingThrow', 'spellResistance'] as const
const norm = (n: string) =>
  n.toLowerCase().replace(/[’']/g, "'").replace(/\s+'/g, "'").replace(/\s+/g, ' ').trim()
const byName = new Map<string, ParsedSpell>()
for (const s of parsed) {
  byName.set(norm(s.name), s)
  // "Teleport, Greater" is referred to in text as "greater teleport"
  const m = s.name.match(/^(.+), (Greater|Lesser|Mass)$/)
  if (m) byName.set(norm(`${m[2]} ${m[1]}`), s)
}
const baseName = (s: ParsedSpell) => {
  const m = s.description.match(/(?:functions (?:like|similarly to)|works like)\s+(?:an?\s+|the\s+)?_?([^_,.]+)/i)
  return m ? norm(m[1]) : undefined
}
const resolved = new Set<ParsedSpell>()
function resolve(s: ParsedSpell, depth = 0): void {
  if (resolved.has(s) || depth > 5) return
  resolved.add(s)
  const name = baseName(s)
  const base = name && byName.get(name)
  if (!base || base === s) return
  resolve(base, depth + 1)
  const hasTargeting = s.target || s.area || s.effect
  for (const key of INHERITED) {
    if (['target', 'targetLabel', 'area', 'effect'].includes(key) && hasTargeting) continue
    const empty = key === 'components' ? s.components.length === 0 : !s[key]
    if (empty && (key === 'components' ? base.components.length : base[key])) {
      ;(s as Record<string, unknown>)[key] = base[key]
    }
  }
}
parsed.forEach((s) => resolve(s))

const all = parsed.filter((s) => !isEmpty(s.info))

// One-line summaries from the SRD's class spell lists (the Sor/Wiz list first, so wizard
// summaries stay as they were); also cross-checks every level against the lists.
const LISTS: [file: string, heading: string, cls: ClassCode][] = [
  ['spell-list-ii.md', 'Sorcerer/Wizard Spells', 'Wiz'],
  ['spell-list-i.md', 'Cleric Spells', 'Clr'],
  ['spell-list-ii.md', 'Druid Spells', 'Drd'],
  ['spell-list-i.md', 'Bard Spells', 'Brd'],
  ['spell-list-ii.md', 'Paladin Spells', 'Pal'],
  ['spell-list-ii.md', 'Ranger Spells', 'Rgr'],
]
const problems: string[] = []
const listed = new Map<ParsedSpell, LevelInfo>()
const listName = (raw: string) => unescape(raw).replace(/<sup>.*?<\/sup>/g, '').replace(/[*_]/g, '').trim()
function onList(name: string, apply: (s: ParsedSpell) => void) {
  // "Protection from Chaos/Evil/Good/Law" covers four spells
  const grouped = name.match(/^(.* )((?:Chaos|Evil|Good|Law)(?:\/(?:Chaos|Evil|Good|Law))+)$/)
  for (const n of grouped ? grouped[2].split('/').map((a) => grouped[1] + a) : [name]) {
    const spell = byName.get(norm(n))
    if (!spell) problems.push(`list entry not found: ${n}`)
    else apply(spell)
  }
}
const seen = (s: ParsedSpell) => listed.get(s) ?? (listed.set(s, { levels: {}, domains: {} }), listed.get(s)!)
for (const [file, heading, cls] of LISTS) {
  const md = readFileSync(join(srcDir, file), 'utf8')
  const start = md.indexOf(`## ${heading}`)
  const end = md.indexOf('\n## ', start + 3)
  const section = md.slice(start, end < 0 ? undefined : end)
  let listLevel = -1
  for (const line of section.split('\n')) {
    const lh = line.match(/^### (\d)/)
    if (lh) listLevel = Number(lh[1])
    const entry = line.match(/^\*\*(.+?):\*\*\s*(.*)$/)
    if (!entry || listLevel < 0) continue
    onList(listName(entry[1]), (spell) => {
      addLevel(seen(spell), cls === 'Wiz' ? 'Sor/Wiz' : cls, listLevel)
      spell.summary ??= unescape(entry[2])
    })
  }
}
{
  // Cleric domain tables: "### Air Domain" then <td>1</td><td><strong>Name:</strong> summary</td>
  const md = readFileSync(join(srcDir, 'spell-list-i.md'), 'utf8')
  let domain = ''
  for (const line of md.slice(md.indexOf('## Cleric Domains')).split('\n')) {
    const dh = line.match(/^### (.+) Domain\s*$/)
    if (dh) domain = dh[1]
    for (const m of line.matchAll(/<td>(\d)<\/td><td><strong>(.+?):?<\/strong>:?\s*(.*?)<\/td>/g)) {
      onList(listName(m[2]), (spell) => {
        addLevel(seen(spell), domain, Number(m[1]))
        spell.summary ??= unescape(m[3])
      })
    }
  }
}
for (const s of all) {
  const fromLists = JSON.stringify(levelFields(listed.get(s) ?? { levels: {}, domains: {} }))
  const fromSpell = JSON.stringify(levelFields(s.info))
  if (fromLists !== fromSpell) problems.push(`${s.name}: Level line ${fromSpell} but lists say ${fromLists}`)
}
if (problems.length) console.warn(`Spell list cross-check (${problems.length}):\n  ` + problems.join('\n  '))
all.sort((a, b) => a.name.localeCompare(b.name))

// Field order as before, with levels where "level" used to be.
const out: Spell[] = all.map(({ info, ...s }) => {
  const { id, name, school, subschool, descriptors, ...rest } = s
  return { id, name, school, ...(subschool ? { subschool } : {}), descriptors, ...levelFields(info), ...rest }
})
const errors = validateSpellFile(out)
if (errors.length) {
  console.error(errors.join('\n'))
  process.exit(1)
}
writeFileSync(outFile, JSON.stringify(out, null, 2) + '\n')

const count = (c: ClassCode) => out.filter((s) => s.levels?.[c] !== undefined).length
console.log(`Wrote ${out.length} spells to ${outFile}`)
console.log('By class:', JSON.stringify(Object.fromEntries((['Brd', 'Clr', 'Drd', 'Pal', 'Rgr', 'Sor', 'Wiz'] as const).map((c) => [c, count(c)]))))
