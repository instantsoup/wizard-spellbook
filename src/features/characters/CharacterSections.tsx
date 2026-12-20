// The class-specific parts of the character form. The form shows each one when the class's
// rules call for it (see rules/classes.ts).

import { useMemo, type ReactNode } from 'react'
import { signed } from '../../components/labels'
import { SCHOOL_STYLE } from '../../components/schools'
import { Card, Chip, Field, inputClass, Stepper } from '../../components/ui'
import type { CharacterInput } from '../../data/characters'
import type { Domain } from '../../data/domains'
import { useDomains, useSpells } from '../../data/spells'
import {
  ALIGNMENT_NAMES,
  ALIGNMENTS,
  abilityModifier,
  requiredProhibitedCount,
  SPECIALIZABLE_SCHOOLS,
  type Alignment,
  type ClassRules,
  type IntScore,
  type School,
} from '../../rules'

/** The magic item that raises each casting ability. */
const ITEM_HINT: Record<ClassRules['ability']['key'], string> = { int: 'Headband of Intellect', wis: 'Periapt of Wisdom' }

/** The casting ability (Intelligence, Wisdom): score plus item and inherent bonuses. */
export function AbilityCard({
  ability,
  score,
  onChange,
  hint = '',
  children,
}: {
  ability: ClassRules['ability']
  score: IntScore
  onChange: (patch: Partial<IntScore>) => void
  hint?: string
  children?: ReactNode
}) {
  const total = score.base + score.enhancement + score.inherent
  return (
    <Card className="space-y-4">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display text-lg text-leather">{ability.name}</h2>
        <span className="font-display text-xl text-leather">
          {total} <span className="text-base text-ink/60">({signed(abilityModifier(total))})</span>
        </span>
      </div>
      <Field
        group
        label={`${ability.name} score`}
        hint={`Your current score, including your racial modifier and level-up increases. Item and tome bonuses go below.${hint}`}
      >
        <Stepper label={`${ability.name} score`} value={score.base} min={3} max={50} onChange={(v) => onChange({ base: v })} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Item bonus" hint={ITEM_HINT[ability.key]}>
          <select className={inputClass} value={score.enhancement} onChange={(e) => onChange({ enhancement: Number(e.target.value) })}>
            {[0, 2, 4, 6].map((n) => (
              <option key={n} value={n}>
                {n ? `+${n}` : 'None'}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Tome / wish bonus" hint="Inherent bonus">
          <select className={inputClass} value={score.inherent} onChange={(e) => onChange({ inherent: Number(e.target.value) })}>
            {[0, 1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n ? `+${n}` : 'None'}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {children}
    </Card>
  )
}

/** The PHB's domains, listed first; other books' domains (and Kan'Derra's Facets) follow. */
const CORE_DOMAINS = ['Air', 'Animal', 'Chaos', 'Death', 'Destruction', 'Earth', 'Evil', 'Fire', 'Good', 'Healing', 'Knowledge', 'Law', 'Luck', 'Magic', 'Plant', 'Protection', 'Strength', 'Sun', 'Travel', 'Trickery', 'War', 'Water']

export function DomainsCard({ domains = [], onChange }: { domains?: string[]; onChange: (domains: string[]) => void }) {
  const { spells } = useSpells('all')
  const domainList = useDomains()
  const domainInfo = useMemo(() => new Map(domainList.map((d) => [d.name, d])), [domainList])
  const otherDomains = useMemo(
    () =>
      [...new Set([...domainList.map((d) => d.name), ...spells.flatMap((sp) => Object.keys(sp.domains ?? {}))])]
        .filter((d) => !CORE_DOMAINS.includes(d))
        .sort(),
    [spells, domainList],
  )
  const setDomain = (i: number, d: string) => {
    const next = [...domains]
    next[i] = d
    onChange(next.filter(Boolean))
  }
  return (
    <Card className="space-y-3">
      <h2 className="font-display text-lg text-leather">Domains</h2>
      {[0, 1].map((i) => (
        <div key={i} className="space-y-1.5">
          <Field label={i === 0 ? 'First domain' : 'Second domain'}>
            <select className={inputClass} value={domains[i] ?? ''} onChange={(e) => setDomain(i, e.target.value)}>
              <option value="">Choose…</option>
              <optgroup label="Player's Handbook">
                {CORE_DOMAINS.map((d) => (
                  <option key={d} value={d} disabled={domains[1 - i] === d}>
                    {d}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Other books and Kan'Derra">
                {otherDomains.map((d) => (
                  <option key={d} value={d} disabled={domains[1 - i] === d}>
                    {d}
                  </option>
                ))}
              </optgroup>
            </select>
          </Field>
          <DomainPower domain={domainInfo.get(domains[i] ?? '')} />
        </div>
      ))}
      <p className="text-xs text-ink/60">You get one domain slot per spell level, for a spell from either domain.</p>
    </Card>
  )
}

/** A chosen domain's requirement and granted power, under its picker. */
function DomainPower({ domain }: { domain?: Domain }) {
  if (!domain) return null
  return (
    <div className="rounded-lg bg-ink/5 px-3 py-2 text-sm text-ink/80">
      {domain.requirement && <p className="font-semibold">{domain.requirement}</p>}
      <p>
        <span className="font-semibold">Granted power{domain.powerType ? ` (${domain.powerType})` : ''}:</span> {domain.grantedPower}
      </p>
      <p className="mt-1 text-xs text-ink/60">
        {domain.source}
        {domain.page ? `, p. ${domain.page}` : ''}
      </p>
    </div>
  )
}

function AlignmentSelect({ label, value, onChange }: { label: string; value?: Alignment; onChange: (a: Alignment | undefined) => void }) {
  return (
    <Field label={label}>
      <select className={inputClass} value={value ?? ''} onChange={(e) => onChange((e.target.value || undefined) as Alignment | undefined)}>
        <option value="">Not set</option>
        {ALIGNMENTS.map((a) => (
          <option key={a} value={a}>
            {ALIGNMENT_NAMES[a]}
          </option>
        ))}
      </select>
    </Field>
  )
}

/** Alignment, plus the deity's and the cure/inflict choice for classes whose rules use them. */
export function AlignmentCard({ c, rules, set }: { c: CharacterInput; rules: ClassRules; set: (patch: Partial<CharacterInput>) => void }) {
  // Neutral on the good/evil axis (or unset): the character chooses cure or inflict.
  const neutralGoodEvil = !c.alignment || !(c.alignment.endsWith('G') || c.alignment.endsWith('E'))
  const plural = `${rules.label}s`
  return (
    <Card className="space-y-3">
      <AlignmentSelect label="Alignment" value={c.alignment} onChange={(alignment) => set({ alignment })} />
      {rules.opposedAlignmentBlocks && (
        <AlignmentSelect label="Deity's alignment" value={c.deityAlignment} onChange={(deityAlignment) => set({ deityAlignment })} />
      )}
      {rules.spontaneousCure && neutralGoodEvil && (
        <Field label="Spontaneous casting">
          <select className={inputClass} value={c.spontaneous ?? 'cure'} onChange={(e) => set({ spontaneous: e.target.value as 'cure' | 'inflict' })}>
            <option value="cure">Cure spells</option>
            <option value="inflict">Inflict spells</option>
          </select>
        </Field>
      )}
      <p className="text-xs text-ink/60">
        {rules.opposedAlignmentBlocks
          ? `${plural} can't cast spells of an alignment opposed to their own or their deity's.`
          : "Evil characters can't cast sanctified spells. Casting a spell of an opposed alignment (good, evil, law, chaos) is noted as an act of that alignment."}
        {rules.spontaneousCure && ' Good clerics swap prepared spells for cure spells, evil ones for inflict spells; neutral clerics choose.'}
      </p>
    </Card>
  )
}

/** Specialty school and the schools given up for it. */
export function SchoolCard({ c, set }: { c: CharacterInput; set: (patch: Partial<CharacterInput>) => void }) {
  const need = requiredProhibitedCount(c.specialty)
  const toggleProhibited = (s: School) =>
    set({ prohibited: c.prohibited.includes(s) ? c.prohibited.filter((p) => p !== s) : [...c.prohibited, s] })
  return (
    <Card className="space-y-3">
      <h2 className="font-display text-lg text-leather">School</h2>
      <Field label="Specialty">
        <select
          className={inputClass}
          value={c.specialty ?? ''}
          onChange={(e) => {
            const specialty = (e.target.value || undefined) as School | undefined
            set({ specialty, prohibited: specialty ? c.prohibited.filter((p) => p !== specialty) : [] })
          }}
        >
          <option value="">Generalist (no specialty)</option>
          {SPECIALIZABLE_SCHOOLS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </Field>
      {c.specialty && (
        <div>
          <p className="mb-2 text-sm font-semibold text-ink/80">
            Prohibited schools{' '}
            <span className="font-normal text-ink/60">
              choose {need} ({c.prohibited.length}/{need})
            </span>
          </p>
          <div className="flex flex-wrap gap-2">
            {SPECIALIZABLE_SCHOOLS.filter((s) => s !== c.specialty).map((s) => {
              const selected = c.prohibited.includes(s)
              return (
                <Chip
                  key={s}
                  selected={selected}
                  color={SCHOOL_STYLE[s].color}
                  disabled={s === 'Divination' || (!selected && c.prohibited.length >= need)}
                  onClick={() => toggleProhibited(s)}
                >
                  {s}
                </Chip>
              )
            })}
          </div>
          <p className="mt-2 text-xs text-ink/60">Divination can't be prohibited. Specialists get one extra slot per spell level for {c.specialty} spells.</p>
        </div>
      )}
    </Card>
  )
}
