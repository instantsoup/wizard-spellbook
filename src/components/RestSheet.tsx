import { useState } from 'react'
import { startNewDay } from '../data/days'
import type { CharacterRecord } from '../data/db'
import { Sheet } from './Sheet'
import { Button, Field, inputClass } from './ui'

/** Rest: start a new day, optionally keeping today's spells as a starting point. */
export function RestSheet({ character, onClose }: { character: CharacterRecord; onClose: () => void }) {
  const [keepSpells, setKeepSpells] = useState(true)
  const [label, setLabel] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <Sheet title="Rest & prepare" onClose={onClose}>
      <p className="mb-4 text-sm text-ink/70">
        After 8 hours of rest and an hour of study, all your slots refresh and you choose a new set of spells.
      </p>
      <label className="mb-4 flex min-h-11 items-center gap-3 rounded-lg border border-ink/20 px-3">
        <input type="checkbox" className="size-5 accent-[var(--color-leather)]" checked={keepSpells} onChange={(e) => setKeepSpells(e.target.checked)} />
        <span>Keep today's spells as a starting point</span>
      </label>
      <Field label="Name this day (optional)">
        <input className={inputClass} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Day 14, into the barrow" />
      </Field>
      <Button
        className="mt-4 w-full"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          await startNewDay(character, { keepSpells, label })
          onClose()
        }}
      >
        Rest & prepare
      </Button>
    </Sheet>
  )
}
