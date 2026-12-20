# Wizard's Spellbook (D&D 3.5e)

A phone-first, installable web app (PWA) for 3.5e spellcasters: wizards keep one or more
spellbooks (and see what they cost), clerics pick domains, and both prepare each day's spells
within the rules and track what they've cast.

- Live site: https://majesticfacesweater.com/wizard-spellbook/
- Plan and rules reference: [docs/PLAN.md](docs/PLAN.md)
- Working on it with Claude Code: [CLAUDE.md](CLAUDE.md)

## Development

```bash
npm install
npm run dev      # local dev server
npm test         # unit tests (Vitest)
npm run lint     # oxlint
npm run e2e      # end-to-end tests at phone size (Playwright)
npm run build    # production build to dist/
```

Every push to `main` is tested, built and deployed to GitHub Pages by
`.github/workflows/deploy.yml`.

## Spell data

Spells are flat JSON files in `public/data/spells/`, listed in `manifest.json` (later files
win on the same id). `srd.json` holds the 3.5 SRD spells with full text; the `index-*.json`
files cover other WotC books with stats and a one-line summary only; `kanderra.json` is the
group's homebrew. To add or rebuild spells, see [docs/spell-format.md](docs/spell-format.md),
then run:

```bash
npm run validate:spells
```

Spell content from the System Reference Document is Open Game Content under the
Open Game License v1.0a. See [OGL.md](OGL.md).
