/**
 * Where each document was left on this device: its caret, or what was
 * selected, and how far down it was scrolled, so it opens there again
 * (editor/useKeptEditor). Kept here and not with the document, as its folds
 * are (lib/folds): another device was left somewhere else. None for a locked
 * document (editor/Editor), and a document's goes when it's deleted for good
 * (db/items purge).
 */

const KEY = 'nib-places'

/** The documents whose places are kept: past this, the ones longest left alone go. */
const MOST = 300

/** The two ends of what's selected, as the editor counts, the same for a caret; and how far down it was, in pixels. */
export type Place = { anchor: number; head: number; scroll: number }

type Kept = Record<string, Place>

const counted = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0
const isPlace = (place: unknown): place is Place => {
  const { anchor, head, scroll } = (place ?? {}) as Partial<Place>
  return [anchor, head, scroll].every(counted)
}

function read(): Kept {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {}
    return Object.fromEntries(Object.entries(stored).filter(([, place]) => isPlace(place))) as Kept
  } catch {
    return {}
  }
}

/** Where the document `id` was left, or null: none kept, or no id yet. */
export function placeOf(id: string | null): Place | null {
  return id ? (read()[id] ?? null) : null
}

/** Keeps `place` as where the document was left; with none, nothing is kept of it. */
export function keepPlace(id: string, place: Place | null) {
  const kept = read()
  // Taken out first, so the one just touched is the last to go.
  delete kept[id]
  if (place) kept[id] = place
  const ids = Object.keys(kept)
  for (const old of ids.slice(0, Math.max(0, ids.length - MOST))) delete kept[old]
  try {
    localStorage.setItem(KEY, JSON.stringify(kept))
  } catch {
    // Storage off or full: it opens as any document did before this.
  }
}

/** For a document deleted for good. */
export const forgetPlace = (id: string) => keepPlace(id, null)
