import { leftAlone, quiet, watchTyping } from './quiet'

/**
 * When Nib offers Plus of its own accord (components/UpgradeDialog): only once
 * free days of Plus (from coins, feedback or sharing Nib) have ended, once for
 * each run of them, and told of the day before. Otherwise Plus comes up only
 * when something of it is asked for (App askPlus). Until 1.10.19 it was also
 * offered after three days, then weekly, then monthly; that was retired
 * (copy draft §40).
 *
 * Only at a pause: a moment after Nib opens or comes back to the front, or on
 * an hourly look while it stays open, so long as nothing has been typed for a
 * minute and no other dialog is up, and once Nib has been touched and left
 * alone a moment. Whoever has Plus is never asked: App only
 * watches without it.
 */

const KEY = 'nib-upsell'
const DAY = 24 * 60 * 60 * 1000
/** Someone's first days with Nib, from the first look on this device: Plus isn't named in them (pastFirstDays). */
export const SETTLE_DAYS = 3
/** Waited after Nib opens or comes back, so it isn't the first thing drawn. */
export const PAUSE_MS = 2000
export const LOOK_MS = 60 * 60 * 1000
/** Free days of Plus that ended longer ago than this aren't brought up. */
export const ENDED_WITHIN = 7 * DAY
/** What the offer says once free days of Plus have ended. */
export const DAYS_ENDED = 'Your days of Nib Plus have ended. Keep everything they opened with Nib Plus.'

/**
 * `endedFor` and `warnedFor`: the end of the run of free days last offered on,
 * and last told of. `last` and `times` were the timed offer's, kept so a record
 * from before reads as it did.
 */
export type UpsellState = { first: number; last?: number; times: number; endedFor?: number; warnedFor?: number }

/** Past someone's first days with Nib, when Plus may be named of Nib's own accord: the day's coins named it on day one (the audit of 2026-11-29). Not with storage off, where every launch would be a first. */
export function pastFirstDays(now = Date.now()): boolean {
  const state = read(now)
  return state !== null && now - state.first >= SETTLE_DAYS * DAY
}

/** Whether free days of Plus that ran till `until` (0 for none) have ended lately, and not yet been offered on. */
export function endedOffer(until: number, state: UpsellState, now: number): boolean {
  return until > 0 && until <= now && now - until < ENDED_WITHIN && state.endedFor !== until
}

/**
 * The day before free days of Plus end at `until`: what to tell, once for
 * each run of days, or null. Without storage, nothing: it would come up on
 * every launch.
 */
export function endingNotice(until: number, now: number): string | null {
  const state = read(now)
  if (!state || until <= now || until - now > DAY || state.warnedFor === until) return null
  write({ ...state, warnedFor: until })
  const day = new Date(until).toDateString() === new Date(now).toDateString() ? 'today' : 'tomorrow'
  return `Your days of Nib Plus end ${day} at ${new Date(until).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}.`
}

/** This device's record, started at `now` the first time it's read. Null when storage is off: without it Nib would ask on every launch. */
function read(now: number): UpsellState | null {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<UpsellState> | null
    if (stored && typeof stored.first === 'number' && typeof stored.times === 'number') {
      const { last, endedFor, warnedFor } = stored
      return {
        first: stored.first,
        times: stored.times,
        ...(typeof last === 'number' && { last }),
        ...(typeof endedFor === 'number' && { endedFor }),
        ...(typeof warnedFor === 'number' && { warnedFor }),
      }
    }
    const fresh = { first: now, times: 0 }
    localStorage.setItem(KEY, JSON.stringify(fresh))
    return fresh
  } catch {
    return null
  }
}

function write(state: UpsellState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    // Storage off: read() already says never.
  }
}

/**
 * Looks at each pause and calls `show` once free days of Plus, which
 * `endedUntil` gives the end of (0 for none), have ended, with `shown` to call
 * as the offer's own buttons answer it: that's them offered on. One dropped on
 * the way, or closed unanswered, isn't, and is looked for again. Returns the
 * way to stop looking.
 */
export function watchUpsell(show: (shown: () => void) => void, endedUntil: () => number = () => 0): () => void {
  const stopWatching = watchTyping()
  const look = () => {
    if (!quiet()) return
    const now = Date.now()
    const state = read(now)
    if (!state) return
    const until = endedUntil()
    if (!endedOffer(until, state, now)) return
    // Not till Nib has been touched this launch and left alone a moment (lib/quiet leftAlone), as what it asks once: looked for again shortly.
    if (!leftAlone()) {
      clearTimeout(pause)
      pause = setTimeout(look, PAUSE_MS)
      return
    }
    // As it is when answered, which may be long after: the day before's notice may have been told of meanwhile.
    show(() => write({ ...(read(Date.now()) ?? state), endedFor: until }))
  }

  let pause = setTimeout(look, PAUSE_MS)
  const onVisible = () => {
    clearTimeout(pause)
    if (document.visibilityState === 'visible') pause = setTimeout(look, PAUSE_MS)
  }
  const hourly = setInterval(look, LOOK_MS)
  document.addEventListener('visibilitychange', onVisible)
  return () => {
    clearTimeout(pause)
    clearInterval(hourly)
    stopWatching()
    document.removeEventListener('visibilitychange', onVisible)
  }
}
