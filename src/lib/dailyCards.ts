import { useSyncExternalStore } from 'react'

/**
 * Whether today's coins and today's pack come up by themselves, as Nib opens
 * and on a new day (lib/useUnprompted), or wait to be asked for beside the way
 * back to the library (Settings → Goals). On unless turned off, and kept on
 * this device, as the daily reminder is: it neither syncs nor goes in a
 * backup. Off, the coins and the pack are the same, asked for; but a day's coins
 * not asked for are a day missed, and the week starts over (lib/market
 * `loginFor`), which the switch's line says.
 */

const KEY = 'nib-daily-cards'
const listeners = new Set<() => void>()

/** Kept here too, for when storage is off: the choice then lasts the session. */
let memory = true

export function dailyCardsOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return memory
  }
}

export function setDailyCards(on: boolean) {
  memory = on
  try {
    if (on) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, 'off')
  } catch {
    // Storage off: kept in memory.
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const useDailyCards = () => useSyncExternalStore(subscribe, dailyCardsOn, () => true)
