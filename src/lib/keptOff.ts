import { useSyncExternalStore } from 'react'
import { readJson, writeJson } from './jsonStorage'
import { RARITIES } from './stampbook'

/**
 * With stamps off (lib/features), Nib goes on collecting all the same, quietly:
 * the day's pack, the day's coins for coming back and coins for writing (the
 * owner's word, 13 December). What it kept is counted here, on this device, as
 * its switch is, and said under the switch in Settings → Features; turned on,
 * a card says it once (components/KeptWhileOff), and the count starts again.
 */
export type Kept = { stamps: number; rare: number; coins: number }

const KEY = 'nib-kept-off'
const NONE: Kept = { stamps: 0, rare: 0, coins: 0 }
const listeners = new Set<() => void>()
// The last read, and what it was read from: the same object while what's stored is the same (useSyncExternalStore).
let last: { raw: string | null; kept: Kept } | null = null

function stored(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

function read(): Kept {
  const raw = stored()
  if (last && last.raw === raw) return last.kept
  const kept = readJson<Partial<Kept>>(KEY, {})
  const count = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0)
  last = { raw, kept: { stamps: count(kept.stamps), rare: count(kept.rare), coins: count(kept.coins) } }
  return last.kept
}

function write(next: Kept) {
  writeJson(KEY, next)
  listeners.forEach((listener) => listener())
}

/** Rare or better (lib/stampbook RARITIES). */
export const rareOrBetter = (rarity: string | undefined) => RARITIES.indexOf((rarity ?? 'common') as (typeof RARITIES)[number]) >= 1

/** Adds to what's been kept while off. */
export function keepOff(add: Partial<Kept>) {
  const was = read()
  write({ stamps: was.stamps + (add.stamps ?? 0), rare: was.rare + (add.rare ?? 0), coins: was.coins + (add.coins ?? 0) })
}

/** What's been kept while off, and starts the count again. */
export function takeKeptOff(): Kept {
  const was = read()
  write(NONE)
  return was
}

export const somethingKept = (kept: Kept) => kept.stamps > 0 || kept.coins > 0

export const useKeptOff = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    read,
  )

/** "12 stamps, 2 of them rare or better, and 1,340 coins". */
export function keptSaid({ stamps, rare, coins }: Kept): string {
  const coinWords = coins ? `${coins.toLocaleString()} ${coins === 1 ? 'coin' : 'coins'}` : ''
  if (!stamps) return coinWords
  const stampWords = `${stamps.toLocaleString()} ${stamps === 1 ? 'stamp' : 'stamps'}`
  if (!rare) return coinWords ? `${stampWords} and ${coinWords}` : stampWords
  const of = `${stampWords}, ${rare === stamps ? (stamps === 1 ? 'a rare one or better' : 'all of them rare or better') : `${rare.toLocaleString()} of them rare or better`}`
  return coinWords ? `${of}, and ${coinWords}` : of
}

/** For tests: forgets what was read, as a new launch would. */
export function forgetKeptOff() {
  last = null
}
