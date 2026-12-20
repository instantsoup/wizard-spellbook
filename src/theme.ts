// Appearance: follow the system, or force parchment (light) / candlelight (dark).
// Stored per device; index.html applies it before first paint to avoid a flash.

import { readLocal, writeLocal } from './data/local'

export type ThemeChoice = 'system' | 'light' | 'dark'
const KEY = 'theme'

export function getTheme(): ThemeChoice {
  const t = readLocal(KEY)
  return t === 'light' || t === 'dark' ? t : 'system'
}

export function applyTheme(choice: ThemeChoice = getTheme()) {
  const root = document.documentElement
  if (choice === 'system') delete root.dataset.theme
  else root.dataset.theme = choice
  // Match the phone's status bar to the page.
  const bar = getComputedStyle(root).getPropertyValue('--color-parchment-dark').trim()
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bar || '#3b2a1a')
}

export function setTheme(choice: ThemeChoice) {
  writeLocal(KEY, choice === 'system' ? undefined : choice)
  applyTheme(choice)
}

/** Re-apply when the system theme flips (only matters for "system"). */
export function watchSystemTheme() {
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => applyTheme())
}
