import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button, Card, Field, inputClass, Messages, Page, SectionTitle } from '../../components/ui'
import { downloadBackup, parseBackup, restoreBackup } from '../../data/backup'
import { deleteCharacter, setActiveCharacter } from '../../data/characters'
import type { CharacterRecord } from '../../data/db'
import { useCharacters, useSetting } from '../../data/hooks'
import { CLASS_LABEL } from '../../rules'
import { getTheme, setTheme, type ThemeChoice } from '../../theme'
import { FEEDBACK_KINDS, feedbackUrl, type FeedbackKind } from './feedback'

export function MorePage({ character }: { character?: CharacterRecord }) {
  const navigate = useNavigate()
  const characters = useCharacters() ?? []
  const lastBackupAt = useSetting<number>('lastBackupAt')
  const fileRef = useRef<HTMLInputElement>(null)
  const [theme, setThemeState] = useState<ThemeChoice>(getTheme)
  const [msg, setMsg] = useState<{ errors?: string[]; warnings?: string[] }>({})
  const [fbKind, setFbKind] = useState<FeedbackKind>('bug')
  const [fbTitle, setFbTitle] = useState('')
  const [fbDetails, setFbDetails] = useState('')

  const sendFeedback = () => {
    const url = feedbackUrl(fbKind, fbTitle, fbDetails, {
      Version: __BUILD_ID__,
      Page: location.hash || '#/',
      Character: character
        ? `${CLASS_LABEL[character.casterClass ?? 'wizard']} ${character.wizardLevel}${character.specialty ? `, ${character.specialty}` : ''}${character.domains?.length ? `, ${character.domains.join('/')}` : ''}`
        : 'none',
      Device: navigator.userAgent,
    })
    window.open(url, '_blank', 'noopener')
  }

  const onRestore = async (file: File) => {
    try {
      const backup = parseBackup(await file.text())
      const n = backup.data.characters?.length ?? 0
      if (!confirm(`Replace ALL data on this device with this backup (${n} character${n === 1 ? '' : 's'}, from ${backup.exportedAt.slice(0, 10)})?`)) return
      await restoreBackup(backup)
      setMsg({ warnings: ['Backup restored.'] })
    } catch (e) {
      setMsg({ errors: [(e as Error).message] })
    }
  }

  return (
    <Page title="More">
      <SectionTitle>Characters</SectionTitle>
      <Card className="space-y-2">
        {characters.length === 0 && <p className="text-sm text-ink/70">No characters yet. You can browse the Library without one.</p>}
        {characters.map((c) => (
          <div key={c.id} className="flex items-center justify-between gap-2">
            <button type="button" className="min-h-11 flex-1 text-left" onClick={() => setActiveCharacter(c.id)}>
              <span className={c.id === character?.id ? 'font-semibold text-rubric' : ''}>{c.name}</span>
              <span className="ml-2 text-sm text-ink/60">
                {CLASS_LABEL[c.casterClass ?? 'wizard']} {c.wizardLevel}
                {c.specialty ? ` · ${c.specialty}` : ''}
                {c.domains?.length ? ` · ${c.domains.join(', ')}` : ''}
              </span>
            </button>
            {c.id === character?.id && (
              <Link to="/character">
                <Button variant="secondary">Edit</Button>
              </Link>
            )}
          </div>
        ))}
        <div className="flex gap-2 pt-2">
          <Link to="/setup" className="flex-1">
            <Button variant="secondary" className="w-full">
              New character
            </Button>
          </Link>
          {character && (
            <Button
              variant="ghost"
              className="text-rubric"
              onClick={async () => {
                if (!confirm(`Delete ${character.name} and their whole spellbook? This can't be undone.`)) return
                await deleteCharacter(character.id)
                navigate('/')
              }}
            >
              Delete {character.name}
            </Button>
          )}
        </div>
      </Card>

      <SectionTitle>Appearance</SectionTitle>
      <Card>
        <Field label="Theme" hint="Candlelight is easier on the eyes at a dim table.">
          <select
            className={inputClass}
            value={theme}
            onChange={(e) => {
              const t = e.target.value as ThemeChoice
              setThemeState(t)
              setTheme(t)
            }}
          >
            <option value="system">Match my phone</option>
            <option value="light">Parchment (light)</option>
            <option value="dark">Candlelight (dark)</option>
          </select>
        </Field>
      </Card>

      {character && character.casterClass !== 'cleric' && (
        <>
          <SectionTitle>Gold</SectionTitle>
          <Card className="flex items-center justify-between gap-3">
            <p className="text-sm text-ink/70">Everything spent on {character.name}'s spellbook.</p>
            <Link to="/ledger">
              <Button variant="secondary">Ledger</Button>
            </Link>
          </Card>
        </>
      )}

      <SectionTitle>Spells</SectionTitle>
      <Card className="flex items-center justify-between gap-3">
        <p className="text-sm text-ink/70">Add your own spells, or import spell files.</p>
        <Link to="/spells">
          <Button variant="secondary">My spells</Button>
        </Link>
      </Card>

      <SectionTitle>Backup</SectionTitle>
      <Card className="space-y-3">
        <p className="text-sm text-ink/70">
          Your spellbook lives only on this device. Save a backup file now and then.
          {lastBackupAt ? ` Last backup: ${new Date(lastBackupAt).toLocaleDateString()}.` : ' No backup yet.'}
        </p>
        <div className="flex gap-2">
          <Button className="flex-1" onClick={() => downloadBackup()}>
            Save backup
          </Button>
          <Button variant="secondary" className="flex-1" onClick={() => fileRef.current?.click()}>
            Restore…
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void onRestore(f)
            }}
          />
        </div>
        <Messages {...msg} />
      </Card>

      <SectionTitle>Feedback</SectionTitle>
      <Card className="space-y-3">
        <p className="text-sm text-ink/70">Report a problem or suggest something. This opens a new issue on GitHub (you need to be signed in there) with your text filled in.</p>
        <Field label="Kind">
          <select className={inputClass} value={fbKind} onChange={(e) => setFbKind(e.target.value as FeedbackKind)}>
            {FEEDBACK_KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Title">
          <input className={inputClass} value={fbTitle} onChange={(e) => setFbTitle(e.target.value)} placeholder="Short summary" />
        </Field>
        <Field label="Details" hint="App version, your character's class and level, and device are added automatically.">
          <textarea className={`${inputClass} min-h-24`} value={fbDetails} onChange={(e) => setFbDetails(e.target.value)} />
        </Field>
        <Button className="w-full" disabled={!fbTitle.trim()} onClick={sendFeedback}>
          Open GitHub issue
        </Button>
      </Card>

      <SectionTitle>About</SectionTitle>
      <Card className="text-sm text-ink/70">
        <p>Wizard's Spellbook for 3.5e (version {__BUILD_ID__}). Spell text is Open Game Content from the System Reference Document, used under the Open Game License v1.0a.</p>
        <p className="mt-2">
          <a className="text-leather underline" href="https://github.com/instantsoup/wizard-spellbook/blob/main/OGL.md" target="_blank" rel="noreferrer">
            Open Game License
          </a>
        </p>
      </Card>
    </Page>
  )
}
