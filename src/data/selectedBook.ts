// The book the player is looking at, remembered per character so the Library adds to it.

import type { BookRecord } from './db'
import { readLocal, writeLocal } from './local'

const key = (characterId: string) => `selectedBook:${characterId}`

export const loadSelectedBook = (characterId: string) => readLocal(key(characterId))

export const saveSelectedBook = (characterId: string, bookId: string | undefined) => writeLocal(key(characterId), bookId)

/** The remembered book if it still exists, else the starting book. */
export function pickBook(books: BookRecord[], remembered: string | undefined): BookRecord | undefined {
  return books.find((b) => b.id === remembered) ?? books[0]
}
