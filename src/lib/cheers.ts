import { useEffect, useEffectEvent, useRef, useSyncExternalStore } from 'react'
import type { Item } from '../db/db'
import { keepDelivered, readFinishing } from './buddy'
import { featureOn } from './features'
import { calendarEverywhere } from './dayWords'
import { readCalendar, type DailyGoal } from './goal'
import { firstWords, goodMoment, threeWritten } from './review'
import type { Sprint, SprintDone } from './sprint'
import { localDay, startOfDay } from './time'

/**
 * The writing buddy cheering you on (components/Buddy): a line by its corner,
 * at most once a day, when you come back after days away, meet the day's
 * goal, take a piece past a milestone, or finish a sprint. Each is seen
 * happen while Nib is open, not found already done. The day it last spoke is
 * kept on this device.
 */

const SPOKE_KEY = 'nib-buddy-spoke'
const DAY_MS = 86_400_000

/** Days without writing that make a welcome back. */
export const AWAY_DAYS = 3
/** A piece's word counts worth a word. */
export const MILESTONES = [1_000, 5_000, 10_000, 25_000, 50_000, 100_000]

export type Moment = { kind: 'back'; title?: string } | { kind: 'goal' } | { kind: 'milestone'; words: number } | { kind: 'sprint'; minutes: number; written: number } | { kind: 'delivered' }

const count = (n: number) => n.toLocaleString('en-GB')
/** A title short enough for the bubble. */
const short = (title: string) => (title.length > 40 ? `${title.slice(0, 39).trimEnd()}…` : title)

const MILESTONE_LINES: Record<number, string> = {
  1_000: 'A real start.',
  5_000: 'It’s taking shape.',
  10_000: 'That’s a proper body of work.',
  25_000: 'You’re a long way in.',
  50_000: 'That’s a lot of ink.',
  100_000: 'Remarkable.',
}

/** What the buddy says for a moment: one of a few, so it doesn't always say the same. */
export function lineFor(moment: Moment, pick: () => number = Math.random): string {
  const one = (lines: string[]) => lines[Math.floor(pick() * lines.length)]
  switch (moment.kind) {
    case 'back':
      return moment.title
        ? one([`Welcome back. “${short(moment.title)}” is where you left off.`, `Good to see you. “${short(moment.title)}” kept your place.`])
        : one(['Welcome back. Your writing is just where you left it.', 'Good to see you again.'])
    case 'goal':
      return one(['That’s today’s goal met. Nicely done.', 'Goal reached. Anything more is a bonus.', 'Today’s words are in. Well done.'])
    case 'milestone':
      return `${count(moment.words)} words in this one. ${MILESTONE_LINES[moment.words] ?? ''}`.trim()
    case 'sprint':
      return one([`${count(moment.written)} ${moment.written === 1 ? 'word' : 'words'} in ${moment.minutes} minutes. Good sprint.`, `Sprint done: ${count(moment.written)} ${moment.written === 1 ? 'word' : 'words'}. Have a stretch.`])
    case 'delivered':
      // The stamp is kept either way (lib/buddy); with stamps off (lib/features) it isn't spoken of.
      return featureOn('stamps') ? 'Delivered, at last. Nell would be glad: there’s a stamp for it with your keepsakes.' : 'Delivered, at last. Nell would be glad.'
  }
}

/** Whole days since the last day anything was written, before today; null for a writer with none. */
export function daysAway(calendar: Record<string, number>, now: number): number | null {
  const today = localDay(now)
  const last = Object.keys(calendar)
    .filter((day) => day < today && calendar[day] > 0)
    .sort()
    .at(-1)
  if (!last) return null
  const [year, month, day] = last.split('-').map(Number)
  return Math.round((startOfDay(now) - new Date(year, month - 1, day).getTime()) / DAY_MS)
}

/** The largest milestone a piece went past, from one count to the next, if any. */
export function passed(before: number, after: number): number | null {
  return MILESTONES.filter((words) => before < words && after >= words).at(-1) ?? null
}

function spokeOn(): string | null {
  try {
    return localStorage.getItem(SPOKE_KEY)
  } catch {
    return spokeUnstored
  }
}
/** The day it spoke, with storage off, for this session. */
let spokeUnstored: string | null = null

/** The line waiting to be said, until the corner can say it. */
let waiting: string | null = null
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
const tell = () => listeners.forEach((listener) => listener())

/** A moment to cheer: kept for the corner, unless it has spoken today or has a line waiting already. Nell's sentence finished is said whatever else has been: it comes once. */
export function cheer(moment: Moment, now = Date.now()) {
  if (moment.kind !== 'delivered' && (waiting || spokeOn() === localDay(now))) return
  waiting = lineFor(moment)
  tell()
}

/** The line waiting to be said, if any. */
export const useCheer = () => useSyncExternalStore(subscribe, () => waiting)

/** How long a cheer stays by the corner before it fades (components/Buddy). */
export const SAY_MS = 6000
/** When the last line was said, this session. */
let saidAt = -Infinity

/** A line waiting to be said, or by the corner still, fading or not: nothing else comes up over it (lib/useUnprompted). Not one said "later", with the clock set back. */
export function saying(now = Date.now()) {
  const since = now - saidAt
  return waiting !== null || (since >= 0 && since < SAY_MS + 500)
}

/** Said: none other today. */
export function spoke(now = Date.now()) {
  saidAt = now
  spokeUnstored = localDay(now)
  try {
    localStorage.setItem(SPOKE_KEY, spokeUnstored)
  } catch {
    // Storage off: once a day for this session.
  }
  waiting = null
  tell()
}

/** Forgets a line not yet said: the buddy was turned off. */
export function hush() {
  waiting = null
  tell()
}

/** The open piece, as the buddy counts it: unlocked, with its words. */
export type Open = { id: string; words: number }

/**
 * Watches for the moments to cheer, while the buddy is on: a welcome back
 * once the library is in (with the title of the piece last written in, if it
 * has one and isn't locked), and the goal, a milestone or a sprint as each
 * happens, never one found already done: the goal and a milestone as this
 * device's words make them, and a sprint seen under way. Those three, and a
 * new document's first words with three written in `documents`, are good
 * moments for a review (lib/review), the buddy on or not.
 */
export function useCheers({
  on,
  ready,
  last,
  goal,
  sprint,
  running,
  open,
  here,
  documents,
}: {
  on: boolean
  ready: boolean
  last: () => string | undefined
  goal: DailyGoal | null
  sprint: SprintDone | null
  /** The sprint under way, if one is (lib/sprint). */
  running: Pick<Sprint, 'endsAt'> | null
  open: Open | null
  /** This device's words today (lib/goal): the goal or a milestone is the writer's when these grew with it, not when another device's words came, a version was restored or the goal lowered. */
  here: number
  /** The library's documents, read only at a new document's first words. */
  documents: () => readonly Item[]
}) {
  const moment = useEffectEvent((seen: Moment) => {
    goodMoment()
    if (on) cheer(seen)
  })
  const third = useEffectEvent(() => threeWritten(documents()))

  const welcomed = useRef(false)
  useEffect(() => {
    if (!on || !ready || welcomed.current) return
    welcomed.current = true
    // Away from every device (lib/dayWords), not this one.
    const away = daysAway(calendarEverywhere(readCalendar()), Date.now())
    if (away !== null && away >= AWAY_DAYS) cheer({ kind: 'back', title: last() })
  }, [on, ready, last])

  // Only once the library is in: before, the day has no words, and a goal met already would look met just now.
  const met = ready && goal ? goal.goal > 0 && goal.written >= goal.goal : null
  const wasMet = useRef(met)
  const hereAtGoal = useRef(here)
  useEffect(() => {
    if (wasMet.current === false && met === true && here > hereAtGoal.current) moment({ kind: 'goal' })
    wasMet.current = met
    hereAtGoal.current = here
  }, [on, met, here])

  // Read from storage each render (lib/sprint), so by what it holds, not which object.
  const minutes = sprint?.minutes ?? null
  const written = sprint?.written ?? null
  const hadEnded = useRef(minutes !== null)
  // Seen under way, its end still to come: one that ended while Nib was closed is found as it opens, not seen happen.
  const endsAt = running?.endsAt ?? null
  const sawRunning = useRef(false)
  useEffect(() => {
    if (endsAt !== null && endsAt > Date.now()) sawRunning.current = true
  }, [endsAt])
  useEffect(() => {
    if (!hadEnded.current && minutes !== null && written && sawRunning.current) moment({ kind: 'sprint', minutes, written })
    hadEnded.current = minutes !== null
  }, [on, minutes, written])

  const before = useRef(open)
  const hereAtOpen = useRef(here)
  useEffect(() => {
    const was = before.current
    const wrote = here > hereAtOpen.current
    before.current = open
    hereAtOpen.current = here
    if (open && open.words > 0 && firstWords(open.id) && third()) goodMoment()
    if (!open || !was || was.id !== open.id || !wrote) return
    const words = passed(was.words, open.words)
    if (words) moment({ kind: 'milestone', words })
  }, [on, open, here])

  // Nell's sentence (lib/buddy keepFinishing), written on past: Inkwell's second keepsake, kept as it happens, and said if it's in its corner.
  useEffect(() => {
    const finishing = readFinishing()
    if (!open || finishing?.id !== open.id || open.words <= finishing.words) return
    if (keepDelivered(localDay(Date.now())) && on) cheer({ kind: 'delivered' })
  }, [on, open])

  useEffect(() => {
    if (!on) hush()
  }, [on])
}
