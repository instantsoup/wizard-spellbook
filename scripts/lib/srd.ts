// Parsing spells out of the 3.5 SRD Markdown (https://github.com/olimot/srd-v3.5-md, Open Game
// Content). Used by build-srd.ts (the spell chapters) and fill-srd-text.ts (other SRD chapters).

import { SCHOOLS, slugify, type School, type SpellRecord } from '../../src/data/spell-schema.ts'
import { parseLevelText, type LevelInfo } from './classes.ts'

export const unescape = (s: string) => s.replace(/\\([[\]()*_#\\-])/g, '$1').trim()

// "**Label:** value" lines in the stat block
const FIELD_MAP: Record<string, keyof SpellRecord> = {
  'Components': 'components',
  'Component': 'components',
  'Casting Time': 'castingTime',
  'Range': 'range',
  'Target': 'target',
  'Targets': 'target',
  'Area': 'area',
  'Effect': 'effect',
  'Duration': 'duration',
  'Saving Throw': 'savingThrow',
  'Spell Resistance': 'spellResistance',
}
// Combined labels are stored in `target` with the original label kept.
const COMBINED_TARGET_LABELS = new Set([
  'Target or Targets',
  'Target, Effect, or Area',
  'Target or Area',
  'Area or Target',
  'Target/Effect',
])

// "_Label:_ text" paragraphs pulled out of the description
const COMPONENT_PARAGRAPHS: Record<string, 'materialComponent' | 'focus' | 'xpCost'> = {
  'Material Component': 'materialComponent',
  'Arcane Material Component': 'materialComponent',
  'Focus': 'focus',
  'Arcane Focus': 'focus',
  'Wizard, Sorcerer, or Bard Focus': 'focus',
  'Focus (Trigger Object Only)': 'focus',
  'XP Cost': 'xpCost',
}

function parseSchoolLine(line: string) {
  // e.g. "Conjuration (Creation) \[Acid\]", "Illusion (Glamer)", "Evocation \[Fire, see text\]"
  const text = unescape(line)
  const m = text.match(/^([A-Za-z]+)\s*(?:\(([^)]+)\))?\s*(?:\[([^\]]+)\])?/)
  if (!m) throw new Error(`cannot parse school line: ${line}`)
  const school = m[1] as School
  if (!SCHOOLS.includes(school)) throw new Error(`unknown school "${m[1]}" in: ${line}`)
  return {
    school,
    subschool: m[2]?.trim(),
    descriptors: m[3] ? m[3].split(',').map((d) => d.trim()).filter(Boolean) : [],
  }
}


function parseComponents(text: string): string[] {
  return text
    .split(',')
    .map((c) => c.trim().replace(/\/.*$/, '')) // "M/DF" -> "M"
    .map((c) => c.replace(/\s.*$/, ''))
    .filter((c) => ['V', 'S', 'M', 'F', 'DF', 'XP'].includes(c))
    .filter((c, i, all) => all.indexOf(c) === i)
}

export type ParsedSpell = SpellRecord & { info: LevelInfo }

export function parseSpellBlock(name: string, lines: string[]): ParsedSpell | undefined {
  const paragraphs = lines
    .join('\n')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)

  const levelPara = paragraphs.find((p) => p.startsWith('**Level:**'))
  if (!levelPara) return undefined
  // Some spells are wizard-only ("Wiz 6"); spells off every core list are kept for lookups.
  const info = parseLevelText(unescape(levelPara.replace('**Level:**', '')))

  const { school, subschool, descriptors } = parseSchoolLine(paragraphs[0])
  const spell: ParsedSpell = {
    id: slugify(name),
    name,
    school,
    ...(subschool ? { subschool } : {}),
    descriptors: descriptors.map((d) => d.replace(/_/g, '')),
    info,
    components: [],
    description: '',
    source: 'SRD',
  }

  const description: string[] = []
  for (const p of paragraphs.slice(1)) {
    const field = p.match(/^\*\*([^*]+):\*\*\s*([\s\S]*)$/)
    if (field) {
      const [, label, value] = field
      const v = unescape(value)
      if (label === 'Level') continue
      if (FIELD_MAP[label] === 'components') spell.components = parseComponents(v)
      else if (FIELD_MAP[label]) (spell as unknown as Record<string, string>)[FIELD_MAP[label]] = v
      else if (COMBINED_TARGET_LABELS.has(label)) {
        spell.target = v
        spell.targetLabel = label
      } else description.push(p) // unusual labels stay in the text
      continue
    }
    const comp = p.match(/^_([^_]+):_\s*([\s\S]*)$/)
    if (comp && COMPONENT_PARAGRAPHS[comp[1]]) {
      const key = COMPONENT_PARAGRAPHS[comp[1]]
      const text = comp[2].trim()
      spell[key] = spell[key] ? `${spell[key]}\n\n${text}` : text
      continue
    }
    description.push(p)
  }
  spell.description = description.join('\n\n')
  return spell
}

/** Spells in an SRD Markdown file; each starts at a heading of `depth` #s (## in the spell chapters). */
export function parseFile(md: string, depth = 2): ParsedSpell[] {
  const spells: ParsedSpell[] = []
  let name: string | undefined
  let buf: string[] = []
  const flush = () => {
    if (name) {
      const s = parseSpellBlock(name, buf)
      if (s) spells.push(s)
    }
  }
  for (const line of md.split('\n')) {
    const h = line.match(/^(#+) (.+)$/)
    if (h && h[1].length === depth) {
      flush()
      name = unescape(h[2])
      buf = []
    } else if (h && h[1].length < depth) {
      flush()
      name = undefined
      buf = []
    } else if (name) {
      buf.push(line)
    }
  }
  flush()
  return spells
}
