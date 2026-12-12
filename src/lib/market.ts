import { BOOK, type Rarity, type Received } from './stampbook'
import { codeCoinsKept } from './codes'
import { earnedAsWritten, WRITING } from './earning'
import { isDay, isTime } from './time'

/**
 * The stamp market: repeats from the stampbook sold for coins, and the day's
 * coins for coming back to Nib, which buy a pack, another go at today's
 * stamp, or days of Nib Plus's features (not sync, which is the
 * subscription's). A stamp is never bought outright, and only the 425 are
 * sold; a holiday's, a door's and the keepsakes are never repeats. Every trade,
 * and every day's coins, is kept, by an id of its own, in a log that syncs
 * with the stamps (lib/collection): two devices' logs merge by keeping every
 * trade either made, so a stamp sold or bought on one is on all, and the
 * coins are worked out from the log wherever it's read, never stored.
 */

/** What a repeat sells for, by rarity. */
export const VALUE: Record<Rarity, number> = { common: 1, rare: 5, unique: 25, legendary: 100, mythic: 500 }
/** The packs to buy, by how many stamps are in them, and what each costs. */
export const PACKS = [
  { size: 1, price: 50 },
  { size: 3, price: 150 },
  { size: 10, price: 500 },
] as const
/**
 * The packs with better odds: a stamp each, at odds of their own out of 100
 * (lib/stampbook drawStamp). Lucky's are twice the day's above common; the
 * other two give nothing below rare, or below unique. Each with what it is in
 * a line, and its wrapper's colours (components/Pack).
 */
export const RARITY_PACKS = [
  { id: 'lucky', name: 'Lucky', price: 150, odds: { mythic: 1, legendary: 3, unique: 10, rare: 46, common: 40 }, about: 'Twice the day’s odds of anything rarer than common.', wrapper: { from: '#1f7a56', to: '#8a6a1c' } },
  { id: 'rare', name: 'Rare or better', price: 400, odds: { mythic: 2, legendary: 5, unique: 18, rare: 75 }, about: 'A rare stamp or better, every time.', wrapper: { from: '#2d6db5', to: '#142d5c' } },
  { id: 'unique', name: 'Unique or better', price: 1500, odds: { mythic: 5, legendary: 17, unique: 78 }, about: 'A unique, legendary or mythic stamp, every time.', wrapper: { from: '#7b42c4', to: '#2a1250' } },
] as const
/** Another go at today's stamp. */
export const REROLL = 50
/** How many packs a day, of any size or kind, and re-rolls; and with Nib Plus, the subscription's or days of it from coins. */
export const DAILY = { packs: 10, rerolls: 10 } as const
export const DAILY_PLUS = { packs: 15, rerolls: 30 } as const
/** Days of Nib Plus's features, and what each length costs. */
export const PLUS_DAYS = [
  { days: 1, label: '1 day', price: 500 },
  { days: 7, label: '1 week', price: 3000 },
  { days: 14, label: '2 weeks', price: 6500 },
  { days: 30, label: '1 month', price: 13000 },
] as const
/** Their prices before 5 November's (Nib 1.10.09 builds 33 to 36), for days bought then. */
const PLUS_DAYS_BEFORE = [
  { days: 1, price: 150 },
  { days: 7, price: 750 },
  { days: 14, price: 1500 },
  { days: 30, price: 5000 },
]
const DAY_MS = 86_400_000
/**
 * A first message of feedback's two weeks of Plus's features (lib/feedback),
 * and a first share of Nib with a friend's. One id each, so two devices' logs
 * hold each once; both can be had, and they run on one after the other
 * (plusUntil), as days bought do.
 */
export const FEEDBACK_GIFT = { id: 'gift:feedback', days: 14 } as const
export const SHARE_GIFT = { id: 'gift:share', days: 14 } as const

/**
 * The day's coins for coming back: 10 the first day, twice the day before's
 * each day after, for a week running (10 to 640); a day missed starts it over,
 * and so does the day after a week's seventh. Two and a half times as many
 * with Nib Plus's subscription.
 */
const LOGIN = 10
export const LOGIN_WEEK = 7
const LOGIN_PLUS = 2.5

const KINDS = ['stamp', 'pack', 'reroll', 'plus', 'login', 'code', 'style', 'star', ...WRITING] as const
/** A kind from a later Nib: kept as it's stored (asTrades), and given nothing here (counted). */
const later = ({ kind }: Trade) => kind !== undefined && !KINDS.includes(kind)

/**
 * A star for a stamp, from its repeats (`gave`, a copy each of the one stamp):
 * the first takes 1, the second 3 more, the third 7, the fourth 15, 26 in all,
 * one of the stamp always kept. Each star pays twice what its repeats would
 * have sold for (STAR_PAYS × VALUE), so a star never costs more than a sale.
 */
export const STAR_COST = [1, 3, 7, 15] as const
export const STAR_PAYS = 2
export const starCoins = (no: number, repeats: number) => STAR_PAYS * VALUE[BOOK[no - 1].rarity] * repeats

/** A style (lib/look) kept for good, in place of Nib Plus for that one. */
export const STYLE_PRICE = 5000

/**
 * One trade, on its day. `sold`: repeats traded in, a copy each, by number.
 * `spent`, the coins it took, for `bought`: a stamp chosen ('stamp'), a
 * pack's ('pack'), or for a re-roll ('reroll') today's stamp's new draw, in
 * place of the one it `gave` back; or ('plus') `days` of Plus's features,
 * from the moment it was made (`at`). Or the day's coins ('login', by the
 * id `login:` and the day), `earned` on the week's day `step`, 1 to 7, or
 * 0 for a day after a week, at 10. Or a code's coins ('code', by the id
 * `code:` and its fingerprint, lib/codes), `earned` once. Or ('style', by
 * the id `style:` and its name) a `style` (lib/look) kept for good. Or
 * ('star') a star for a stamp, the repeats it took in `gave`, its coins
 * `earned` (STAR_COST, starCoins). Or coins `earned` by writing (lib/earning):
 * a day's words ('write'), a run of days of them ('streak'), or one of the
 * week's challenges ('challenge').
 */
export type Trade = {
  id: string
  day: string
  sold: number[]
  kind?: (typeof KINDS)[number]
  spent?: number
  bought?: number[]
  gave?: number[]
  days?: number
  at?: number
  earned?: number
  step?: number
  /** A code's: the claim it was asked with, and the server's signature on its coins (lib/codes). */
  claim?: string
  sig?: string
  /** A style's: which (lib/look STYLES). */
  style?: string
}

const stamps = (nos: unknown) => (Array.isArray(nos) ? nos.filter((no): no is number => Number.isInteger(no) && no >= 1 && no <= BOOK.length) : [])
/** A trade's fields as this Nib reads them. Any other, from a later Nib, is kept as it is, so a merge here doesn't strip it. */
/**
 * The first day the market checks the trades it reads (Nib 1.10.09 build 40,
 * Docs/audit-2026-11-05.md): a sale only while it leaves one, a code's coins
 * only as the server signed them, a day's coins only as its day of the week
 * gives. Trades from before are counted as they were then, or the checks took
 * coins already earned, and already spent, from their writers.
 */
export const CHECKED_FROM = '2026-11-07'
/**
 * The first day the market asks more of a trade (security 2 of
 * Docs/audit-2026-11-08.md): coins only from a kind with a rule for them, a
 * day's coins only under that day's own id, an id counted once, and a spend
 * only if the coins were there (`counted`). New Year's Day, weeks past any
 * build these checks could ship in, so nothing written under the old rules is
 * ever read by the new: those trades are counted as they always were.
 */
export const LEDGER_FROM = '2027-01-01'
const KNOWN = new Set(Object.keys({ id: 1, day: 1, sold: 1, kind: 1, spent: 1, bought: 1, gave: 1, days: 1, at: 1, earned: 1, step: 1, claim: 1, sig: 1, style: 1 } satisfies Record<keyof Trade, 1>))

/** As stored, or as sync brings it: anything that isn't a trade is passed over. */
export const asTrades = (trades: unknown): Trade[] =>
  Array.isArray(trades)
    ? trades
        .filter((trade) => !!trade && typeof trade.id === 'string' && !!trade.id && isDay(trade.day))
        .map((trade): Trade => {
          const one: Trade = { id: trade.id, day: trade.day, sold: stamps(trade.sold) }
          if (KINDS.includes(trade.kind)) one.kind = trade.kind
          // One this Nib doesn't know is kept as it's stored: written back without it, as 1.10.15 does writing's, its
          // coins would count on every device as a kind-less trade's.
          const unknown = typeof trade.kind === 'string' && !KINDS.includes(trade.kind)
          if (Number.isInteger(trade.spent) && trade.spent > 0) one.spent = trade.spent
          if (Array.isArray(trade.bought)) one.bought = stamps(trade.bought)
          if (Array.isArray(trade.gave)) one.gave = stamps(trade.gave)
          // Days of Plus only as they're sold, a length for its price: written in by hand, they open nothing.
          const sold = [...PLUS_DAYS, ...(one.day < CHECKED_FROM ? PLUS_DAYS_BEFORE : [])]
          // A gift's by its id, at its length: one with none is a Nib's from before the gift, written back without the days it didn't know.
          const gift = one.spent === undefined ? [FEEDBACK_GIFT, SHARE_GIFT].find(({ id, days }) => one.id === id && (trade.days === days || trade.days === undefined)) : undefined
          if (one.kind === 'plus' && (gift || sold.some(({ days, price }) => days === trade.days && price === one.spent))) one.days = gift ? gift.days : trade.days
          // A style only as it's sold, for its price under its own id: written in by hand, it keeps nothing.
          if (one.kind === 'style' && one.spent === STYLE_PRICE && typeof trade.style === 'string' && one.id === `style:${trade.style}`) one.style = trade.style
          if (isTime(trade.at)) one.at = trade.at
          if (Number.isInteger(trade.step) && trade.step >= 0 && trade.step <= LOGIN_WEEK) one.step = trade.step
          if (typeof trade.claim === 'string') one.claim = trade.claim
          if (typeof trade.sig === 'string') one.sig = trade.sig
          // The day's coins only as many as its day of the week gives, with Plus or without; a code's only as the server signed them.
          // Any other kind's, from LEDGER_FROM on, are written in by hand: only those two ever earned any.
          // A star's only as its repeats pay, whatever its day: there were none before stars. Writing's only as writing pays (lib/earning), likewise.
          const star = one.kind === 'star' && !!one.gave?.length && one.gave.every((no) => no === one.gave![0]) && (STAR_COST as readonly number[]).includes(one.gave.length)
          const writing = (WRITING as readonly string[]).includes(one.kind ?? '')
          const earned =
            Number.isInteger(trade.earned) &&
            trade.earned > 0 &&
            (one.kind === 'star' ? star && trade.earned === starCoins(one.gave![0], one.gave!.length) : writing ? earnedAsWritten(one, trade.earned) : one.day < CHECKED_FROM ||
              (one.kind === 'login'
                ? one.step !== undefined && [false, true].some((plus) => loginCoins(one.step!, plus) === trade.earned) && (one.day < LEDGER_FROM || one.id === `login:${one.day}`)
                : one.kind === 'code'
                  ? one.id.startsWith('code:') && codeCoinsKept(one.id.slice('code:'.length), trade.earned, one.claim, one.sig)
                  : one.day < LEDGER_FROM))
          // A later Nib's kind's as they're stored, for that Nib: they count for nothing here (counted).
          if (earned || (unknown && Number.isInteger(trade.earned) && trade.earned > 0)) one.earned = trade.earned
          // Never `__proto__`, which JSON.parse leaves as a key: set, it would be the trade's prototype, and every field in it read unchecked.
          for (const [key, value] of Object.entries(trade)) if ((!KNOWN.has(key) || (unknown && key === 'kind')) && key !== '__proto__') (one as Record<string, unknown>)[key] = value
          return one
        })
    : []

/**
 * The day's packs' stamps, by day, each re-roll's draw in place of the stamp
 * it gave back. A re-roll that gave back another's draw goes once that one
 * has, so a day's re-rolls chain whatever order a merge put the log in; one
 * with nothing here to give back (its day's pack not here yet) keeps its draw.
 */
export const dailyOf = (received: Received, trades: Trade[]): Received => swapped(received, counted(received, trades))

function swapped(received: Received, trades: Trade[]): Received {
  const daily = [...received]
  let left = trades.flatMap(({ kind, day, gave = [], bought = [] }) => (kind === 'reroll' ? gave.flatMap((no, i) => (bought[i] ? [{ day, gave: no, got: bought[i] }] : [])) : []))
  for (let going = true; going; ) {
    going = false
    left = left.filter(({ day, gave, got }) => {
      const at = daily.findIndex(([on, had]) => on === day && had === gave)
      if (at < 0) return true
      daily[at] = [day, got]
      going = true
      return false
    })
  }
  for (const { day, got } of left) daily.push([day, got])
  return daily
}

/** Every stamp got, by day: the day's packs' (re-rolls and all), and the market's. */
export const gotOf = (received: Received, trades: Trade[]): Received => gotIn(received, counted(received, trades))

function gotIn(received: Received, trades: Trade[]): Received {
  const got = swapped(received, trades)
  for (const { kind, day, bought = [] } of trades) if (kind === 'stamp' || kind === 'pack') for (const no of bought) got.push([day, no])
  return got
}

/**
 * The stars stamps have, and what they took: each star in turn, only as it's
 * earned, the next star's repeats for the stamp it says, all copies of it, and
 * those copies there, one kept, after any sold on an earlier day. A star made
 * on two devices before they caught up with each other comes once, and one
 * made the same day another device sold its repeats comes before the sale;
 * one with too few, too many or mixed repeats never.
 */
function starsIn(received: Received, trades: Trade[]): { stars: Map<number, number>; used: Map<number, number>; made: Set<Trade> } {
  const got = new Map<number, number>()
  for (const [, no] of gotIn(received, trades)) got.set(no, (got.get(no) ?? 0) + 1)
  const then = new Map<number, number>()
  for (const { day, sold } of trades) if (day < CHECKED_FROM) for (const no of sold) then.set(no, (then.get(no) ?? 0) + 1)
  // Sales since, by stamp and day: a spare sold on an earlier day is gone before a star can take it.
  // Kept by stamp, so each star looks through its own stamp's sales, not every sale in the log.
  const sales = new Map<number, string[]>()
  for (const { day, sold } of trades) {
    if (day < CHECKED_FROM) continue
    for (const no of sold) {
      const days = sales.get(no)
      if (days) days.push(day)
      else sales.set(no, [day])
    }
  }
  const soldBefore = (no: number, day: string) => (sales.get(no) ?? []).filter((on) => on < day).length
  const stars = new Map<number, number>()
  const used = new Map<number, number>()
  const made = new Set<Trade>()
  // In the order they must come: each level takes its own number of repeats (STAR_COST), so by that, then oldest first.
  const asked = trades.filter((trade) => trade.kind === 'star' && trade.gave?.length).sort((a, b) => a.gave!.length - b.gave!.length || a.day.localeCompare(b.day) || (a.at ?? 0) - (b.at ?? 0) || a.id.localeCompare(b.id))
  for (const trade of asked) {
    const no = trade.gave![0]
    const level = stars.get(no) ?? 0
    const need = STAR_COST[level]
    const spare = (got.get(no) ?? 0) - (then.get(no) ?? 0) - soldBefore(no, trade.day) - (used.get(no) ?? 0) - 1
    if (level >= STAR_COST.length || trade.gave!.length !== need || trade.gave!.some((one) => one !== no) || spare < need) continue
    stars.set(no, level + 1)
    used.set(no, (used.get(no) ?? 0) + need)
    made.add(trade)
  }
  return { stars, used, made }
}

/** The stars each stamp has (STAR_COST), by number: 1 to 4. */
export const starsOf = (received: Received, trades: Trade[]): Map<number, number> => starsIn(received, counted(received, trades)).stars

/**
 * How many of each stamp were got, how many of those sold, and how many went
 * to stars: a sale counts only while it leaves one, after the stars, so the
 * same spare sold on two devices before they caught up with each other, or
 * sold on one and made a star on the other, goes once, and one never got
 * isn't sold at all.
 */
function heldOf(received: Received, trades: Trade[]): { got: Map<number, number>; sold: Map<number, number>; starred: Map<number, number> } {
  const got = new Map<number, number>()
  for (const [, no] of gotIn(received, trades)) got.set(no, (got.get(no) ?? 0) + 1)
  const starred = starsIn(received, trades).used
  // Sales from before the checks (CHECKED_FROM) count as they did then; later ones only while one is left.
  const before = new Map<number, number>()
  const asked = new Map<number, number>()
  for (const { day, sold } of trades) for (const no of sold) (day < CHECKED_FROM ? before : asked).set(no, ((day < CHECKED_FROM ? before : asked).get(no) ?? 0) + 1)
  const sold = new Map(
    [...new Set([...before.keys(), ...asked.keys()])].map((no): [number, number] => {
      const then = before.get(no) ?? 0
      return [no, then + Math.min(asked.get(no) ?? 0, Math.max(0, (got.get(no) ?? 0) - then - (starred.get(no) ?? 0) - 1))]
    }),
  )
  return { got, sold, starred }
}

/** The coins all the stamps sold have brought. */
const salesOf = (sold: Map<number, number>) => [...sold].reduce((sum, [no, n]) => sum + n * VALUE[BOOK[no - 1].rarity], 0)

/**
 * The same coins can be spent on each of a writer's devices before they catch
 * up with each other, and every one of those trades is real: an iPhone, an
 * iPad and a Mac.
 */
const DEVICES = 3

/**
 * The trades that count, as the log is read; the log itself keeps them all,
 * for a later Nib or a device with more to go on. Before LEDGER_FROM, every
 * one. From then, an id once, and a spend only if the coins were there: what
 * the whole log has earned, once for each device, whenever it was earned, so
 * no spend made on a device that hadn't heard of another's is ever lost. Oldest
 * first and, on a day, the smallest, so what's left out is the last and the
 * largest; and round again, as a pack's stamps, sold, can pay for the next.
 */
export function counted(received: Received, trades: Trade[]): Trade[] {
  // A later Nib's kind earns nothing here, whatever its coins: they're that Nib's to check. What it spent still counts, so the coins aren't spent again here.
  if (trades.some(later)) trades = trades.map((trade) => (later(trade) && trade.earned ? { ...trade, earned: undefined } : trade))
  if (!trades.some(({ day }) => day >= LEDGER_FROM)) return madeIn(received, trades)
  const ids = new Set<string>()
  const once = trades.filter((trade) => trade.day < LEDGER_FROM || (priced(trade) && !ids.has(trade.id) && !!ids.add(trade.id)))
  const unpaid = new Set(once.filter(({ day, spent }) => day >= LEDGER_FROM && spent).sort((a, b) => a.day.localeCompare(b.day) || a.spent! - b.spent! || a.id.localeCompare(b.id)))
  for (let going = true; going; ) {
    going = false
    // Stars settled in the log as it stands, so a star earns only from repeats this log has, paid for.
    const log = madeIn(received, once.filter((trade) => !unpaid.has(trade)))
    let left = DEVICES * log.reduce((sum, { earned = 0 }) => sum + earned, salesOf(heldOf(received, log).sold)) - log.reduce((sum, { day, spent = 0 }) => sum + (day >= LEDGER_FROM ? spent : 0), 0)
    for (const trade of unpaid) {
      if (trade.spent! > left) continue
      left -= trade.spent!
      unpaid.delete(trade)
      going = true
    }
  }
  return madeIn(received, unpaid.size ? once.filter((trade) => !unpaid.has(trade)) : once)
}

/**
 * Stamps only as the market sells them: a pack, no more than its price's
 * size, one with better odds a stamp at its price (RARITY_PACKS), or a
 * re-roll, one for one, for its own. Fewer is a pack or a re-roll
 * an older Nib wrote back without the stamps it doesn't know (1.10.15 knows
 * 300). Written in by hand any other way, with no price or the wrong one, or
 * as a stamp chosen (sold only on 5 November), it gives none.
 */
const priced = ({ kind, spent, bought = [], gave = [] }: Trade) =>
  !bought.length ||
  (kind === 'pack' ? [...PACKS, ...RARITY_PACKS.map(({ price }) => ({ size: 1, price }))].some(({ size, price }) => size >= bought.length && price === spent) : kind === 'reroll' ? spent === REROLL && bought.length === 1 && gave.length <= 1 : kind !== 'stamp')

/** A log without the stars it doesn't make (starsIn): one that never was earns nothing and takes nothing. */
function madeIn(received: Received, log: Trade[]): Trade[] {
  if (!log.some((trade) => trade.kind === 'star')) return log
  const { made } = starsIn(received, log)
  return log.some((trade) => trade.kind === 'star' && !made.has(trade)) ? log.filter((trade) => trade.kind !== 'star' || made.has(trade)) : log
}

/** How many of each stamp there are: every one got, less those sold and those gone into stars. */
export function copiesOf(received: Received, trades: Trade[]): Map<number, number> {
  const { got, sold, starred } = heldOf(received, counted(received, trades))
  return new Map([...got].map(([no, n]): [number, number] => [no, n - (sold.get(no) ?? 0) - (starred.get(no) ?? 0)]))
}

/** The coins to spend: all that's been sold or earned, less all that's been spent. Below nothing only when two devices spent the same coins before they caught up with each other. */
export function pointsOf(received: Received, trades: Trade[]): number {
  const log = counted(received, trades)
  return log.reduce((sum, { spent = 0, earned = 0 }) => sum - spent + earned, salesOf(heldOf(received, log).sold))
}

/**
 * The coins that can keep a style: not those from codes, which packs and
 * re-rolls spend first. Styles are Plus's, Plus is sold in the App Store, and
 * App Review's rule 3.1.1 keeps a code from unlocking what's sold there.
 */
export function styleCoinsOf(received: Received, trades: Trade[]): number {
  const log = counted(received, trades)
  return pointsOf(received, log) - Math.max(0, earnedBy(log, 'code') - spentOn(log, 'pack', 'reroll'))
}

/**
 * The coins that can buy days of Plus: not those from codes, nor those from
 * writing (lib/earning), which stand in for the subscription only so far.
 * Packs and re-rolls spend codes' first, then writing's; styles spend
 * writing's first.
 */
export function plusCoinsOf(received: Received, trades: Trade[]): number {
  const log = counted(received, trades)
  const stamps = spentOn(log, 'pack', 'reroll')
  const writing = earnedBy(log, ...WRITING)
  const writingLeft = Math.max(0, writing - Math.max(0, stamps - earnedBy(log, 'code')) - spentOn(log, 'style'))
  return styleCoinsOf(received, log) - writingLeft
}

const earnedBy = (log: Trade[], ...kinds: Trade['kind'][]) => log.reduce((sum, { kind, earned = 0 }) => sum + (kinds.includes(kind) ? earned : 0), 0)
const spentOn = (log: Trade[], ...kinds: Trade['kind'][]) => log.reduce((sum, { kind, spent = 0 }) => sum + (kinds.includes(kind) ? spent : 0), 0)

/** The styles kept for good with coins, by name. */
export const stylesOf = (received: Received, trades: Trade[]): string[] => [...new Set(counted(received, trades).flatMap(({ style }) => (style ? [style] : [])))]

/** Whether giving back `no` today, a re-roll's, would leave none of a stamp had before today: the one of each that's always kept. */
export function lastOne(received: Received, trades: Trade[], no: number, today: string): boolean {
  return (copiesOf(received, trades).get(no) ?? 0) <= 1 && gotOf(received, trades).some(([day, had]) => had === no && day < today)
}

/**
 * Each stamp a star could go on (components/ForgeArea), by number: the stars
 * it has, its spares, and the repeats its next star takes (STAR_COST). Only
 * those with a spare or a star already, below four.
 */
export function forgeOf(received: Received, trades: Trade[]): { no: number; stars: number; spare: number; need: number }[] {
  const stars = starsOf(received, trades)
  return [...copiesOf(received, trades)]
    .map(([no, copies]) => ({ no, stars: stars.get(no) ?? 0, spare: copies - 1 }))
    .filter(({ stars, spare }) => stars < STAR_COST.length && (spare > 0 || stars > 0))
    .map((one) => ({ ...one, need: STAR_COST[one.stars] }))
    .sort((a, b) => a.no - b.no)
}

/** Each stamp with more than one copy, by number, and how many can go: all but one. */
export function repeatsOf(received: Received, trades: Trade[]): { no: number; spare: number }[] {
  return [...copiesOf(received, trades)]
    .filter(([, copies]) => copies > 1)
    .map(([no, copies]) => ({ no, spare: copies - 1 }))
    .sort((a, b) => a.no - b.no)
}

/**
 * The coins that came in on each of the `days` days to `today`, oldest first
 * (components/Market's week): the day's coins for coming back, codes' and
 * stars', and repeats sold. Coins spent aren't coming in.
 */
export function coinsByDay(received: Received, trades: Trade[], today: string, days = 7): number[] {
  const at = Date.parse(`${today}T00:00:00Z`)
  const dayOf = (back: number) => new Date(at - back * DAY_MS).toISOString().slice(0, 10)
  const window = Array.from({ length: days }, (_, i) => dayOf(days - 1 - i))
  const came = new Map(window.map((day) => [day, 0]))
  for (const { day, earned = 0, sold } of counted(received, trades)) if (came.has(day)) came.set(day, came.get(day)! + earned + sold.reduce((sum, no) => sum + VALUE[BOOK[no - 1].rarity], 0))
  return window.map((day) => came.get(day)!)
}

/** The pack with better odds the market shows first on `day` (RARITY_PACKS), each in turn, the same on every device. */
export const pickOf = (day: string) => RARITY_PACKS[Math.round(Date.parse(`${day}T00:00:00Z`) / DAY_MS) % RARITY_PACKS.length]

/** How many of a kind of trade there have been `today`. */
export function thisDay(trades: Trade[], kind: Trade['kind'], today: string): number {
  return trades.filter((trade) => trade.kind === kind && trade.day === today).length
}

/**
 * Until when Plus's features are open by coins: each length bought runs on
 * from the last, or from when it was bought. 0 for none. One bought with the
 * clock set ahead of `now` opens nothing till then, so setting it back
 * after doesn't keep it open for years.
 */
export function plusUntil(trades: Trade[], now: number): number {
  return trades
    .filter((trade) => trade.kind === 'plus' && trade.days && trade.at !== undefined && trade.at <= now)
    .sort((a, b) => a.at! - b.at!)
    .reduce((until, { days, at }) => Math.max(until, at!) + days! * DAY_MS, 0)
}

/** Days from `from` to `to`, both `YYYY-MM-DD`. */
function daysFrom(from: string, to: string): number {
  const at = (day: string) => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)))
  return Math.round((at(to) - at(from)) / DAY_MS)
}

/** What a day of the week's coins is: 10, doubling each day; 0, a day after a week, is 10 too. */
export const loginCoins = (step: number, plus: boolean) => LOGIN * 2 ** Math.max(0, step - 1) * (plus ? LOGIN_PLUS : 1)

/**
 * Today's coins for coming back, by the days before: the week's next day if
 * yesterday's were collected, or its first, and the first again after a
 * week's seventh. (Before 1.10.16 a week was followed by 31 days of 10, step 0.)
 */
export function loginFor(trades: Trade[], today: string, plus: boolean): { step: number; coins: number } {
  // Worked out again from the days collected, not the day of the week each was kept as: one collected
  // on a device that hadn't yet heard of the days before was kept as a week's first, and froze the week.
  const days = [...new Set(trades.filter((trade) => trade.kind === 'login' && trade.day < today).map((trade) => trade.day))].sort()
  let last: { day: string; step: number } | null = null
  const on = (day: string) => (last && daysFrom(last.day, day) === 1 && last.step < LOGIN_WEEK ? last.step + 1 : 1)
  for (const day of days) last = { day, step: on(day) }
  const step = on(today)
  return { step, coins: loginCoins(step, plus) }
}
