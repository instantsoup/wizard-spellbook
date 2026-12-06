import { useMemo, useState } from 'react'
import { SCHOOL_STYLE } from '../../components/schools'
import { Button, Card, Chip, Field, inputClass, Messages, SectionTitle, Stepper } from '../../components/ui'
import type { CharacterInput } from '../../data/characters'
import { useSpells } from '../../data/spells'
import {
  ALIGNMENT_NAMES,
  ALIGNMENTS,
  type Alignment,
  abilityModifier,
  casterLevel,
  bonusSpellModifier,
  CASTER_CLASSES,
  CLASS_LABEL,
  dcModifier,
  effectiveCastingAbility,
  isCleric,
  type CasterClass,
  type IntScore,
  requiredProhibitedCount,
  SPECIALIZABLE_SCHOOLS,
  validateCharacter,
  type School,
} from '../../rules'
import { SlotPreview } from './SlotPreview'

export const NEW_CHARACTER: CharacterInput = {
  name: '',
  casterClass: 'wizard',
  wizardLevel: 1,
  int: { base: 16, enhancement: 0, inherent: 0 },
  intModAtLevel1: 3,
  prohibited: [],
}

const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`)
const DEFAULT_WIS: IntScore = { base: 16, enhancement: 0, inherent: 0 }
/** The PHB's domains, listed first; other books' domains (and Kan'Derra's Facets) follow. */
const CORE_DOMAINS = ['Air', 'Animal', 'Chaos', 'Death', 'Destruction', 'Earth', 'Evil', 'Fire', 'Good', 'Healing', 'Knowledge', 'Law', 'Luck', 'Magic', 'Plant', 'Protection', 'Strength', 'Sun', 'Travel', 'Trickery', 'War', 'Water']

export function CharacterForm({
  initial = NEW_CHARACTER,
  submitLabel,
  onSubmit,
  isNew,
}: {
  initial?: CharacterInput
  submitLabel: string
  onSubmit: (c: CharacterInput) => void | Promise<void>
  isNew?: boolean
}) {
  const [c, setC] = useState<CharacterInput>(initial)
  // Starting Int follows base Int for a new character until edited by hand.
  const [startIntTouched, setStartIntTouched] = useState(!isNew)
  const [startInt, setStartInt] = useState(initial.intAtLevel1 ?? 10 + initial.intModAtLevel1 * 2)
  const [busy, setBusy] = useState(false)

  const set = (patch: Partial<CharacterInput>) => setC((prev) => ({ ...prev, ...patch }))
  const cleric = isCleric(c)
  const className = CLASS_LABEL[c.casterClass ?? 'wizard']
  const { spells: allSpells } = useSpells('all')
  const otherDomains = useMemo(
    () => [...new Set(allSpells.flatMap((sp) => Object.keys(sp.domains ?? {})))].filter((d) => !CORE_DOMAINS.includes(d)).sort(),
    [allSpells],
  )
  const setClass = (casterClass: CasterClass) =>
    set(
      casterClass === 'cleric'
        ? { casterClass, specialty: undefined, prohibited: [], wis: c.wis ?? DEFAULT_WIS, domains: c.domains ?? [] }
        : { casterClass },
    )
  const setWis = (patch: Partial<IntScore>) => set({ wis: { ...(c.wis ?? DEFAULT_WIS), ...patch } })
  const setDomain = (i: number, d: string) => {
    const domains = [...(c.domains ?? [])]
    domains[i] = d
    set({ domains: domains.filter(Boolean) })
  }
  const neutralGoodEvil = !c.alignment || !(c.alignment.endsWith('G') || c.alignment.endsWith('E'))
  const setInt = (patch: Partial<CharacterInput['int']>) => {
    const int = { ...c.int, ...patch }
    const changes: Partial<CharacterInput> = { int }
    if (!startIntTouched && patch.base !== undefined) {
      setStartInt(patch.base)
      changes.intAtLevel1 = patch.base
      changes.intModAtLevel1 = abilityModifier(patch.base)
    }
    set(changes)
  }

  // At 1st level your starting Intelligence is simply your current score.
  const effective: CharacterInput =
    c.wizardLevel === 1 ? { ...c, intAtLevel1: c.int.base, intModAtLevel1: abilityModifier(c.int.base) } : c
  const need = requiredProhibitedCount(c.specialty)
  const result = validateCharacter(effective)
  const errors = [...(c.name.trim() ? [] : ['Give your character a name.']), ...result.errors]
  const totalInt = c.int.base + c.int.enhancement + c.int.inherent
  const totalAbility = effectiveCastingAbility(c)
  const abilityName = cleric ? 'Wisdom' : 'Intelligence'

  const toggleProhibited = (s: School) =>
    set({ prohibited: c.prohibited.includes(s) ? c.prohibited.filter((p) => p !== s) : [...c.prohibited, s] })

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault()
        if (errors.length) return
        setBusy(true)
        try {
          await onSubmit({ ...effective, name: c.name.trim() })
        } finally {
          setBusy(false)
        }
      }}
    >
      <Card className="space-y-4">
        <Field label="Name">
          <input className={inputClass} value={c.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Mialee" autoComplete="off" />
        </Field>
        <Field label="Class">
          <select className={inputClass} value={c.casterClass ?? 'wizard'} onChange={(e) => setClass(e.target.value as CasterClass)}>
            {CASTER_CLASSES.map((k) => (
              <option key={k} value={k}>
                {CLASS_LABEL[k]}
              </option>
            ))}
          </select>
        </Field>
        <Field label={`${className} level`} group>
          <Stepper label={`${className} level`} value={c.wizardLevel} min={1} max={20} onChange={(v) => set({ wizardLevel: v })} />
        </Field>
        <Field
          label="Prestige class caster levels"
          group
          hint={`Levels in a prestige class that add +1 level of ${className.toLowerCase()} spellcasting. Your caster level is ${casterLevel(c)}: it sets spells per day${cleric ? '' : ', and each level after 1st gives two free spells'}.`}
        >
          <Stepper
            label="Prestige class caster levels"
            value={c.extraCasterLevels ?? 0}
            min={0}
            max={19}
            onChange={(v) => set({ extraCasterLevels: v || undefined })}
          />
        </Field>
      </Card>

      <Card className="space-y-4">
        <h2 className="font-display text-lg text-leather">Casting</h2>
        <Field label="Bonus spells and DCs use">
          <select
            className={inputClass}
            value={c.customCasting ? 'custom' : 'int'}
            onChange={(e) =>
              set({ customCasting: e.target.value === 'custom' ? { score: totalAbility, dc: abilityModifier(totalAbility) } : undefined })
            }
          >
            <option value="int">{abilityName}</option>
            <option value="custom">Custom score and DC modifier</option>
          </select>
        </Field>
        {c.customCasting && (
          <>
            <Field
              label="Score for spells per day"
              group
              hint={`Used as if it were your ${abilityName}: bonus spells (${signed(bonusSpellModifier(c))}) and the minimum score of 10 + spell level to cast. Tainted Scholar: 10 + depravity.`}
            >
              <Stepper
                label="Score for spells per day"
                value={c.customCasting.score}
                min={1}
                max={60}
                onChange={(v) => set({ customCasting: { ...c.customCasting!, score: v } })}
              />
            </Field>
            <Field label="Modifier for spell DCs" group hint="Added to 10 + spell level. Tainted Scholar: half your corruption.">
              <Stepper
                label="Modifier for spell DCs"
                value={c.customCasting.dc}
                min={-5}
                max={40}
                onChange={(v) => set({ customCasting: { ...c.customCasting!, dc: v } })}
              />
            </Field>
            {!cleric && <p className="text-xs text-ink/60">Intelligence below then only sets your starting spells.</p>}
          </>
        )}
        <p className="text-sm text-ink/70">Spell DC = 10 + spell level {signed(dcModifier(c))}</p>
      </Card>

{cleric ? (
<>
      <Card className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-lg text-leather">Wisdom</h2>
          <span className="font-display text-xl text-leather">
            {totalAbility} <span className="text-base text-ink/60">({signed(abilityModifier(totalAbility))})</span>
          </span>
        </div>
        <Field group label="Wisdom score" hint="Your current score, including your racial modifier and level-up increases. Item and tome bonuses go below.">
          <Stepper label="Wisdom score" value={(c.wis ?? DEFAULT_WIS).base} min={3} max={50} onChange={(v) => setWis({ base: v })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Item bonus" hint="Periapt of Wisdom">
            <select className={inputClass} value={(c.wis ?? DEFAULT_WIS).enhancement} onChange={(e) => setWis({ enhancement: Number(e.target.value) })}>
              {[0, 2, 4, 6].map((n) => (
                <option key={n} value={n}>
                  {n ? `+${n}` : 'None'}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tome / wish bonus" hint="Inherent bonus">
            <select className={inputClass} value={(c.wis ?? DEFAULT_WIS).inherent} onChange={(e) => setWis({ inherent: Number(e.target.value) })}>
              {[0, 1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n ? `+${n}` : 'None'}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="font-display text-lg text-leather">Domains</h2>
        {[0, 1].map((i) => (
          <Field key={i} label={i === 0 ? 'First domain' : 'Second domain'}>
            <select className={inputClass} value={c.domains?.[i] ?? ''} onChange={(e) => setDomain(i, e.target.value)}>
              <option value="">Choose…</option>
              <optgroup label="Player's Handbook">
                {CORE_DOMAINS.map((d) => (
                  <option key={d} value={d} disabled={c.domains?.[1 - i] === d}>
                    {d}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Other books and Kan'Derra">
                {otherDomains.map((d) => (
                  <option key={d} value={d} disabled={c.domains?.[1 - i] === d}>
                    {d}
                  </option>
                ))}
              </optgroup>
            </select>
          </Field>
        ))}
        <p className="text-xs text-ink/60">You get one domain slot per spell level, for a spell from either domain.</p>
      </Card>
</>
) : (
      <Card className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-lg text-leather">Intelligence</h2>
          <span className="font-display text-xl text-leather">
            {totalInt} <span className="text-base text-ink/60">({signed(abilityModifier(totalInt))})</span>
          </span>
        </div>
        <Field
          group
          label="Intelligence score"
          hint={`Your current score, including your racial modifier and level-up increases. Item and tome bonuses go below.${c.customCasting ? ' With a custom casting score, Intelligence only sets your starting spells.' : ''}`}
        >
          <Stepper label="Intelligence score" value={c.int.base} min={3} max={50} onChange={(v) => setInt({ base: v })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Item bonus" hint="Headband of Intellect">
            <select className={inputClass} value={c.int.enhancement} onChange={(e) => setInt({ enhancement: Number(e.target.value) })}>
              {[0, 2, 4, 6].map((n) => (
                <option key={n} value={n}>
                  {n ? `+${n}` : 'None'}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tome / wish bonus" hint="Inherent bonus">
            <select className={inputClass} value={c.int.inherent} onChange={(e) => setInt({ inherent: Number(e.target.value) })}>
              {[0, 1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n ? `+${n}` : 'None'}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {c.wizardLevel > 1 && (
          <Field
            group
            label="Intelligence when you started"
            hint={`Your score at 1st level, including racial modifier. It sets your starting free 1st-level spells: 3 + modifier = ${Math.max(0, 3 + c.intModAtLevel1)}.`}
          >
            <Stepper
              label="Intelligence when you started"
              value={startInt}
              min={3}
              max={30}
              onChange={(v) => {
                setStartIntTouched(true)
                setStartInt(v)
                set({ intAtLevel1: v, intModAtLevel1: abilityModifier(v) })
              }}
            />
          </Field>
        )}
      </Card>
)}

      <Card className="space-y-3">
        <Field label="Alignment">
          <select
            className={inputClass}
            value={c.alignment ?? ''}
            onChange={(e) => set({ alignment: (e.target.value || undefined) as Alignment | undefined })}
          >
            <option value="">Not set</option>
            {ALIGNMENTS.map((a) => (
              <option key={a} value={a}>
                {ALIGNMENT_NAMES[a]}
              </option>
            ))}
          </select>
        </Field>
        {cleric && (
          <>
            <Field label="Deity's alignment">
              <select
                className={inputClass}
                value={c.deityAlignment ?? ''}
                onChange={(e) => set({ deityAlignment: (e.target.value || undefined) as Alignment | undefined })}
              >
                <option value="">Not set</option>
                {ALIGNMENTS.map((a) => (
                  <option key={a} value={a}>
                    {ALIGNMENT_NAMES[a]}
                  </option>
                ))}
              </select>
            </Field>
            {neutralGoodEvil && (
              <Field label="Spontaneous casting">
                <select className={inputClass} value={c.spontaneous ?? 'cure'} onChange={(e) => set({ spontaneous: e.target.value as 'cure' | 'inflict' })}>
                  <option value="cure">Cure spells</option>
                  <option value="inflict">Inflict spells</option>
                </select>
              </Field>
            )}
          </>
        )}
        <p className="text-xs text-ink/60">
          {cleric
            ? "Clerics can't cast spells of an alignment opposed to their own or their deity's. Good clerics swap prepared spells for cure spells, evil ones for inflict spells; neutral clerics choose."
            : 'Evil characters can\'t cast sanctified spells. Casting a spell of an opposed alignment (good, evil, law, chaos) is noted as an act of that alignment.'}
        </p>
      </Card>

      {!cleric && (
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
      )}

      <Card>
        <SectionTitle>Spells per day</SectionTitle>
        <SlotPreview character={effective} />
      </Card>

      <Messages errors={errors} warnings={result.warnings} />
      <Button type="submit" className="w-full" disabled={errors.length > 0 || busy}>
        {submitLabel}
      </Button>
    </form>
  )
}
