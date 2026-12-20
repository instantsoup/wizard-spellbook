import { useState } from 'react'
import { signed } from '../../components/labels'
import { Button, Card, Field, inputClass, Messages, SectionTitle, Stepper } from '../../components/ui'
import type { CharacterInput } from '../../data/characters'
import {
  abilityModifier,
  bonusSpellModifier,
  casterLevel,
  CASTER_CLASSES,
  CLASS_RULES,
  classRules,
  dcModifier,
  effectiveCastingAbility,
  type CasterClass,
  type IntScore,
  validateCharacter,
} from '../../rules'
import { AbilityCard, AlignmentCard, DomainsCard, SchoolCard } from './CharacterSections'
import { SlotPreview } from './SlotPreview'

const NEW_CHARACTER: CharacterInput = {
  name: '',
  casterClass: 'wizard',
  classLevel: 1,
  int: { base: 16, enhancement: 0, inherent: 0 },
  intModAtLevel1: 3,
  prohibited: [],
}
const DEFAULT_SCORE: IntScore = { base: 16, enhancement: 0, inherent: 0 }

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
  const rules = classRules(c)
  const className = rules.label
  // Switching class drops the choices the new class doesn't have and starts the ones it does.
  const setClass = (casterClass: CasterClass) => {
    const r = CLASS_RULES[casterClass]
    set({
      casterClass,
      ...(r.specialty ? {} : { specialty: undefined, prohibited: [] }),
      ...(r.ability.key === 'wis' ? { wis: c.wis ?? DEFAULT_SCORE } : {}),
      ...(r.domains ? { domains: c.domains ?? [] } : {}),
    })
  }
  const setInt = (patch: Partial<IntScore>) => {
    const int = { ...c.int, ...patch }
    const changes: Partial<CharacterInput> = { int }
    if (!startIntTouched && patch.base !== undefined) {
      setStartInt(patch.base)
      changes.intAtLevel1 = patch.base
      changes.intModAtLevel1 = abilityModifier(patch.base)
    }
    set(changes)
  }
  const setWis = (patch: Partial<IntScore>) => set({ wis: { ...(c.wis ?? DEFAULT_SCORE), ...patch } })

  // At 1st level your starting Intelligence is simply your current score.
  const effective: CharacterInput =
    c.classLevel === 1 ? { ...c, intAtLevel1: c.int.base, intModAtLevel1: abilityModifier(c.int.base) } : c
  const result = validateCharacter(effective)
  const errors = [...(c.name.trim() ? [] : ['Give your character a name.']), ...result.errors]
  const totalAbility = effectiveCastingAbility(c)
  const abilityName = rules.ability.name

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
                {CLASS_RULES[k].label}
              </option>
            ))}
          </select>
        </Field>
        <Field label={`${className} level`} group>
          <Stepper label={`${className} level`} value={c.classLevel} min={1} max={20} onChange={(v) => set({ classLevel: v })} />
        </Field>
        <Field
          label="Prestige class caster levels"
          group
          hint={`Levels in a prestige class that add +1 level of ${className.toLowerCase()} spellcasting. Your caster level is ${casterLevel(c)}: it sets spells per day${rules.spellbook ? ', and each level after 1st gives two free spells' : ''}.`}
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
            {rules.spellbook && <p className="text-xs text-ink/60">Intelligence below then only sets your starting spells.</p>}
          </>
        )}
        <p className="text-sm text-ink/70">Spell DC = 10 + spell level {signed(dcModifier(c))}</p>
      </Card>

      {rules.ability.key === 'wis' ? (
        <AbilityCard ability={rules.ability} score={c.wis ?? DEFAULT_SCORE} onChange={setWis} />
      ) : (
        <AbilityCard
          ability={rules.ability}
          score={c.int}
          onChange={setInt}
          hint={c.customCasting ? ' With a custom casting score, Intelligence only sets your starting spells.' : ''}
        >
          {/* A spellbook's free starting spells depend on Int at 1st level. */}
          {rules.spellbook && c.classLevel > 1 && (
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
        </AbilityCard>
      )}

      {rules.domains && <DomainsCard domains={c.domains} onChange={(domains) => set({ domains })} />}
      <AlignmentCard c={c} rules={rules} set={set} />
      {rules.specialty && <SchoolCard c={c} set={set} />}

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
