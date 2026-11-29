import type { Trade } from './market'
import { dateOf, isDay } from './time'

/**
 * Coins for writing (lib/market's 'write', 'streak' and 'challenge' trades).
 * A day's writing earns once it reaches Nib's own minimum of 500 words,
 * whatever anyone's daily goal is (lib/goal): 200 at the 500th word, then 50
 * at each 500 after, to 2,500. Days of 500 words in a row are a streak: every
 * 7th pays 500, and every 30th 3,000 more. And each week, three challenges,
 * the same for everyone that week. None of these coins buy days of Nib Plus
 * (lib/market plusCoinsOf). Each is kept under an id of its own, so a day's
 * or a week's are counted once however many devices keep them.
 */

/** The words a day's writing must reach to earn coins, Nib's own minimum. */
export const WRITE_MIN = 500
/** The day's words that each pay: the 500th, and each 500 after, to 2,500. */
export const WRITE_STEPS = [500, 1000, 1500, 2000, 2500] as const
/** 200 at the 500th word, 50 at each step after it: 400 in a day at most. */
export const writeCoins = (words: number) => (words === WRITE_MIN ? 200 : 50)

/** Every 7th day in a row of 500 words pays 500; every 30th, 3,000 more. */
export const STREAK_WEEK = 7
export const STREAK_MONTH = 30
export const streakCoins = (run: number) => (run > 0 && run % STREAK_WEEK === 0 ? 500 : 0) + (run > 0 && run % STREAK_MONTH === 0 ? 3000 : 0)

/**
 * A week's challenges: so many words in the week, so many days of 500
 * words, and one day of so many, each at one of three sizes, paying 200,
 * 400 or 600. Which is which turns each week.
 */
export const CHALLENGES = { words: [2000, 3500, 5000], days: [3, 4, 5], long: [1000, 1500, 2500] } as const
export type Challenge = keyof typeof CHALLENGES
export const PRIZES = [200, 400, 600] as const
const KINDS: Challenge[] = ['words', 'days', 'long']
/** Each week's sizes for words, days and long, in turn: every order of the three. */
const TURNS = [
  [0, 1, 2],
  [1, 2, 0],
  [2, 0, 1],
  [0, 2, 1],
  [2, 1, 0],
  [1, 0, 2],
] as const

const DAY_MS = 86_400_000
const at = (day: string) => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)))
const dayAt = (time: number) => new Date(time).toISOString().slice(0, 10)
/** The day `days` after `day`, both `YYYY-MM-DD`. */
export const addDays = (day: string, days: number) => dayAt(at(day) + days * DAY_MS)

/** The Monday a day's week starts on. */
export function weekOf(day: string): string {
  return addDays(day, -((new Date(at(day)).getUTCDay() + 6) % 7))
}

/** A week's three challenges, smallest prize first. `week` is its Monday. */
export function challengesOf(week: string): { kind: Challenge; target: number; prize: number }[] {
  // Weeks since a Monday in 1970, so every device turns on the same one.
  const weeks = Math.round((at(week) - at('1970-01-05')) / (7 * DAY_MS))
  const turn = TURNS[((weeks % TURNS.length) + TURNS.length) % TURNS.length]
  return KINDS.map((kind, i) => ({ kind, target: CHALLENGES[kind][turn[i]], prize: PRIZES[turn[i]] })).sort((a, b) => a.prize - b.prize)
}

/** How far a week's challenge has come, given each day's words: the week's words, its days of 500, or its longest day's. */
export function progressOf(kind: Challenge, week: string, wordsOn: (day: string) => number): number {
  const days = Array.from({ length: 7 }, (_, i) => wordsOn(addDays(week, i)))
  if (kind === 'words') return days.reduce((sum, words) => sum + words, 0)
  if (kind === 'days') return days.filter((words) => words >= WRITE_MIN).length
  return Math.max(...days)
}

/** The most a day's writing coins say it reached: the highest step kept for it, on any device. */
export function wordsKept(trades: Trade[], day: string): number {
  return trades.reduce((most, { kind, id }) => (kind === 'write' && id.startsWith(`write:${day}:`) ? Math.max(most, Number(id.slice(`write:${day}:`.length)) || 0) : most), 0)
}

/** The days of 500 words in a row to `day`, as the writing coins kept show them (`day` itself counting if it's one). */
export function streakTo(trades: Trade[], day: string): number {
  const days = new Set(trades.flatMap(({ kind, id, day: on }) => (kind === 'write' && id === `write:${on}:${WRITE_MIN}` ? [on] : [])))
  let run = 0
  while (days.has(addDays(day, -run))) run++
  return run
}

/**
 * What `today`'s writing has earned and isn't kept yet: each step its
 * `words` reached; then, once today is a day of 500, the streak's coins if
 * today is a 7th or 30th day in a row; then each of the week's challenges
 * done, by `wordsOn` (the words of each day, today's as written so far).
 */
export function earnedBy(trades: Trade[], today: string, words: number, wordsOn: (day: string) => number): Trade[] {
  const has = new Set(trades.map(({ id }) => id))
  const due: Trade[] = WRITE_STEPS.filter((step) => words >= step && !has.has(`write:${today}:${step}`)).map((step) => ({
    id: `write:${today}:${step}`,
    day: today,
    sold: [],
    kind: 'write',
    earned: writeCoins(step),
  }))
  const run = streakTo([...trades, ...due], today)
  if (streakCoins(run) && !has.has(`streak:${today}`)) due.push({ id: `streak:${today}`, day: today, sold: [], kind: 'streak', earned: streakCoins(run) })
  const week = weekOf(today)
  for (const { kind, target, prize } of challengesOf(week)) {
    const id = `challenge:${week}:${kind}`
    if (!has.has(id) && progressOf(kind, week, (day) => (day > today ? 0 : wordsOn(day))) >= target) due.push({ id, day: today, sold: [], kind: 'challenge', earned: prize })
  }
  return due
}

/**
 * How many days a look at the coins pays (lib/useWritingCoins): today and the
 * six before it. Paid only on the day, in that session, a day's coins and the
 * streak with them were lost to a Nib quit within the pause after a step, to
 * writing with the date behind, and to a 7th day written before the six
 * before it had come by sync (Docs/audit-2026-11-25.md M5).
 */
export const LOOKS_BACK = 7

/**
 * What writing has earned and isn't kept yet on each of the last LOOKS_BACK
 * days to `today`, oldest first, as on the day (earnedBy): today's by its
 * `words` so far, each day before by its words by `wordsOn`. Under the same
 * ids as on the day, so nothing is paid twice. Nothing for words before
 * `from`, if given: the first day the device looked (lib/marketActions
 * coinsFrom), before which they were written without coins for writing.
 */
export function earnedTo(trades: Trade[], today: string, words: number, wordsOn: (day: string) => number, from = ''): Trade[] {
  // Nor do its words count towards a week's challenge.
  const since = (day: string) => (day < from ? 0 : wordsOn(day))
  const due: Trade[] = []
  for (let back = LOOKS_BACK - 1; back >= 0; back--) {
    const day = addDays(today, -back)
    if (day < from) continue
    due.push(...earnedBy([...trades, ...due], day, back ? since(day) : words, since))
  }
  return due
}

/**
 * Whether a writing trade's coins are as writing gives them: a day's step
 * under that day's id, at its coins; a streak's under its day's id, at what
 * a 7th or a 30th day pays; a challenge's under its week's id, on a day in
 * that week, at what that challenge pays that week. Written in by hand any
 * other way, they're none.
 */
export function earnedAsWritten(trade: Trade, earned: number): boolean {
  const [name, first, second, ...more] = trade.id.split(':')
  if (more.length) return false
  if (trade.kind === 'write') {
    const step = Number(second)
    return name === 'write' && first === trade.day && String(step) === second && (WRITE_STEPS as readonly number[]).includes(step) && earned === writeCoins(step)
  }
  if (trade.kind === 'streak') return trade.id === `streak:${trade.day}` && [500, 3000, 3500].includes(earned)
  if (trade.kind === 'challenge') {
    if (name !== 'challenge' || !isDay(first) || weekOf(first) !== first || trade.day < first || trade.day > addDays(first, 6)) return false
    return challengesOf(first).some(({ kind, prize }) => kind === second && prize === earned)
  }
  return false
}

/** The kinds of trade whose coins come from writing. */
export const WRITING = ['write', 'streak', 'challenge'] as const

/** Where today's writing has got to, for the market (components/Market): from `trades` kept, and each day's words by `wordsOn`. */
export type Writing = {
  /** Today's words so far. */
  words: number
  /** The next step today's words pay at, and its coins; null once all of today's are earned. */
  next: { at: number; coins: number } | null
  /** Each of today's steps, and whether it's paid. */
  steps: { at: number; coins: number; paid: boolean }[]
  /** Coins from writing today: its steps, a streak's and challenges'. */
  today: number
  /** Days of 500 words in a row, today among them once it's one. */
  run: number
  /** Whether today is one of them yet. */
  ranToday: boolean
  /** The week's challenges, smallest prize first: how far each has come, and whether it's paid. */
  challenges: { kind: Challenge; target: number; prize: number; progress: number; paid: boolean }[]
  /** The week's Monday. */
  week: string
}

export function writingOf(trades: Trade[], today: string, wordsOn: (day: string) => number): Writing {
  const has = new Set(trades.map(({ id }) => id))
  const on = (day: string) => (day > today ? 0 : Math.max(wordsOn(day), wordsKept(trades, day)))
  const words = on(today)
  const steps = WRITE_STEPS.map((at) => ({ at, coins: writeCoins(at), paid: has.has(`write:${today}:${at}`) }))
  const next = steps.find(({ paid }) => !paid) ?? null
  const ranToday = has.has(`write:${today}:${WRITE_MIN}`)
  const week = weekOf(today)
  return {
    words,
    next: next && { at: next.at, coins: next.coins },
    steps,
    today: trades.reduce((sum, { kind, day, earned = 0 }) => sum + (day === today && (WRITING as readonly (string | undefined)[]).includes(kind) ? earned : 0), 0),
    run: ranToday ? streakTo(trades, today) : streakTo(trades, addDays(today, -1)),
    ranToday,
    challenges: challengesOf(week).map((one) => ({ ...one, progress: progressOf(one.kind, week, on), paid: has.has(`challenge:${week}:${one.kind}`) })),
    week,
  }
}

/** A challenge as it's said: "3,500 words this week", "4 days of 500 words", "a day of 1,500 words". */
export function challengeName(kind: Challenge, target: number): string {
  if (kind === 'words') return `${target.toLocaleString()} words this week`
  if (kind === 'days') return `${target} days of ${WRITE_MIN} words`
  return `a day of ${target.toLocaleString()} words`
}

/** Things in a list, as said: "a", "a and b", "a, b and c". */
const listed = (parts: string[]) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`)

/**
 * What coins `got` from writing are said as, once kept with the rest of
 * `trades`: "250 coins for 1,000 words today", "700 coins for 500 words
 * today and a 7-day streak", "400 coins for the challenge of 3,500 words
 * this week". A day before `today`'s, paid late (earnedTo), is said by its
 * day: "500 words yesterday", "500 words on Sunday".
 */
export function earnedSaid(got: Trade[], trades: Trade[], today: string): string {
  const total = got.reduce((sum, { earned = 0 }) => sum + earned, 0)
  const parts: string[] = []
  const days = [...new Set(got.filter(({ kind }) => kind === 'write').map(({ day }) => day))].sort()
  for (const day of days) {
    const steps = got.filter((one) => one.kind === 'write' && one.day === day).map(({ id }) => Number(id.split(':')[2]))
    const when = day === today ? 'today' : day === addDays(today, -1) ? 'yesterday' : `on ${dateOf(day).toLocaleDateString(undefined, { weekday: 'long' })}`
    parts.push(`${Math.max(...steps).toLocaleString()} words ${when}`)
  }
  for (const { kind, id, day } of got) {
    if (kind === 'streak') parts.push(`a ${streakTo(trades, day)}-day streak`)
    if (kind !== 'challenge') continue
    const [, week, which] = id.split(':')
    const challenge = challengesOf(week).find((one) => one.kind === which)
    if (challenge) parts.push(`the challenge of ${challengeName(challenge.kind, challenge.target)}`)
  }
  return `${total.toLocaleString()} coins for ${listed(parts)}.`
}

/** How far from `from` to `to` something has got, as a bar's share, 0 to 1. */
export const share = (at: number, from: number, to: number) => Math.min(1, Math.max(0, (at - from) / (to - from)))

/** What the streak's next days pay, the nearer first: "3 more days for 500 coins, and 26 more for 3,000." */
export function streakNext(toWeek: number, toMonth: number): string {
  const days = (n: number) => `${n} more ${n === 1 ? 'day' : 'days'}`
  if (toWeek === toMonth) return `${days(toWeek)} for ${streakCoins(STREAK_MONTH * STREAK_WEEK).toLocaleString()} coins.`
  const [near, far] = [
    { n: toWeek, coins: streakCoins(STREAK_WEEK) },
    { n: toMonth, coins: streakCoins(STREAK_MONTH) },
  ].sort((a, b) => a.n - b.n)
  return `${days(near.n)} for ${near.coins.toLocaleString()} coins, and ${far.n} more for ${far.coins.toLocaleString()}.`
}

/** Today's words to the next coins, as the market's tile says them: "180 words to 200 coins". */
export function nextSaid({ words, next }: Writing): string {
  if (!next) return `Today’s ${WRITE_STEPS.reduce((sum, at) => sum + writeCoins(at), 0)} coins, all earned`
  if (words >= next.at) return `${next.coins} coins on the way`
  return `${(next.at - words).toLocaleString()} words to ${next.at === WRITE_MIN ? `${next.coins} coins` : `${next.coins} more`}`
}

/** The tile's bar: today's words from the last step to the next. */
export const nextFill = ({ words, next }: Writing) => (next ? share(words, next.at - WRITE_MIN, next.at) : 1)
