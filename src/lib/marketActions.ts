import { newClaim, normalCode } from '../../worker/wire.mjs'
import { askForCoins, fingerprintOf } from './codes'
import { earnedTo, wordsKept } from './earning'
import { keepStamps, readBook, readTrades } from './collection'
import { readJson, writeJson } from './jsonStorage'
import { isDay } from './time'
import { copiesOf, counted, DAILY, DAILY_PLUS, dailyOf, FEEDBACK_GIFT, lastOne, loginFor, PACKS, PLUS_DAYS, plusCoinsOf, plusUntil, pointsOf, RARITY_PACKS, REROLL, SHARE_GIFT, STAR_COST, starCoins, starsOf, styleCoinsOf, STYLE_PRICE, stylesOf, thisDay, type Trade } from './market'
import { bookStamp, type Pack, type Redeemed } from './rewards'
import { BOOK, drawStamp, RARITIES, type Received } from './stampbook'

/** Codes for coins being asked for (lib/codes), by fingerprint: each attempt's claim, till its coins are kept. On this device only. */
const CLAIMS_KEY = 'nib-coin-claims'

/** The market as its screens take it (components/Stampbook and Market), made once from the stamps as they stand (lib/useStamps). */
export type StampMarket = {
  /** The stampbook's stamps received. */
  received: Received
  /** The market's trades (lib/market). */
  trades: Trade[]
  /** Today's pack is open, so there's a stamp to draw again. */
  canReroll: boolean
  /** Nib Plus from the App Store: nothing for points to add. */
  subscribed: boolean
  /** The day it is (lib/useStamps), kept up to date past midnight. */
  today: string
  /** The latest day the stamps and coins have seen, with the device's date before it (lib/useStamps): nothing to spend on till then. */
  behind: string | null
  /** Sells these repeats, a copy each, by number, for coins. */
  sell: (nos: number[]) => void
  /** The coins there are (lib/market). */
  points: number
  /** Today's coins for coming back, still to collect (lib/market's loginFor); null once they are. */
  login: { step: number; coins: number } | null
  /** Collects them, once: the coins kept, worked out afresh, or null if there were none to collect. */
  collect: () => number | null
  /** Takes a code's coins from Nib's server (lib/codes): how many; or that it's no code, has ended, is used up, was used on this Apple Account or with sync, or the server couldn't be reached. */
  redeem: (code: string) => Promise<Redeemed>
  /** Buys a pack of `size` stamps, each at the odds, and opens it; null if the points or today's packs have run out. */
  buyPack: (size: number) => Pack | null
  /** Buys a pack with better odds (lib/market RARITY_PACKS), a stamp at its own odds, as one of today's packs; null as for buyPack. */
  buyBetter: (id: (typeof RARITY_PACKS)[number]['id']) => Pack | null
  /** Draws today's stamp again, in place of the one there was; null without today's pack opened, the points, or today's re-rolls. */
  reroll: () => Pack | null
  /** How many packs and re-rolls a day, more with Nib Plus (lib/market DAILY, DAILY_PLUS). */
  daily: { packs: number; rerolls: number }
  /** Until when Nib Plus's features are open by points (lib/market): 0 for never. */
  plusUntil: number
  /** Buys so many days of Plus's features, if the points are there: whether it did. */
  buyPlus: (days: number) => boolean
  /** Two weeks of Plus's features, for a first message of feedback or a first share of Nib with a friend: until when they're open, on from any already running, or null if that one's been given before. */
  giftPlus: (gift: typeof FEEDBACK_GIFT | typeof SHARE_GIFT) => number | null
  /** The styles kept for good with coins (lib/look), by name. */
  styles: string[]
  /** Keeps a style for good, if the coins that keep one are there (not codes': lib/market styleCoinsOf) and it isn't kept already: whether it did. */
  buyStyle: (style: string) => boolean
  /** Puts the next star on stamp `no`, from its repeats, for their coins (starCoins): the stars it has now and the coins, or null without the repeats, at four, or with the date behind. */
  addStar: (no: number) => { stars: number; coins: number } | null
  /**
   * Keeps what writing has earned and isn't kept yet (lib/earning), today's
   * and the week's days before it (earnedTo): today's `words` so far, and
   * each other day's by `wordsOn` (this device's), or by the coins another
   * kept for it. What it kept, and the trades with it; none with the date
   * behind.
   */
  earn: (words: number, wordsOn: (day: string) => number) => { got: Trade[]; trades: Trade[] }
}

/**
 * What the market shows that's worked out from the whole log: the coins, the
 * styles kept, and the trades that count (lib/market counted), for until when
 * Plus's features are open by coins. Each reads every trade there's been, so
 * lib/useStamps works them out once a change of the stamps or trades, not at
 * every render.
 */
export type Figures = { points: number; styles: string[]; counted: Trade[] }
export const figuresOf = (received: Received, trades: Trade[]): Figures => ({
  points: pointsOf(received, trades),
  styles: stylesOf(received, trades),
  counted: counted(received, trades),
})

/** What the stamps' hook holds, for the market to read and to keep its trades in; and its figures, worked out here if not given. */
type Holding = {
  today: string
  plus: boolean
  received: Received
  trades: Trade[]
  setTrades: (trades: Trade[]) => void
  waiting: boolean
  behind: string | null
  behindNow: () => boolean
  figures?: Figures
}

/** Where the first day this device looked at the coins for writing is kept (`coinsFrom`). */
export const COINS_FROM_KEY = 'nib-writing-coins-from'

/**
 * The first day this device looked at the coins for writing, kept from the
 * first look on: days before it are paid late by no look here (earnedTo), as
 * their words were written before coins for writing came to this device.
 */
function coinsFrom(today: string): string {
  const kept = readJson<string>(COINS_FROM_KEY, '')
  if (isDay(kept) && kept <= today) return kept
  writeJson(COINS_FROM_KEY, today)
  return today
}

export function marketOf({ today, plus, received, trades, setTrades, waiting, behind, behindNow, figures = figuresOf(received, trades) }: Holding): StampMarket {
  /** The day's packs and re-rolls, more with Plus: the subscription's, or days of it from coins open now. */
  const dailyIn = (book: Received, all: Trade[]) => (plus || plusUntil(counted(book, all), Date.now()) > Date.now() ? DAILY_PLUS : DAILY)
  // Against the clock at each render, so days of Plus from coins that run out take the day's extra packs with them, and
  // days bought with the clock set ahead open when their moment comes.
  const until = plusUntil(figures.counted, Date.now())

  /** A trade kept, here and for sync. */
  function record(all: Trade[], trade: Trade): Trade[] {
    const next = [...all, trade]
    keepStamps({ trades: next })
    setTrades(next)
    return next
  }

  /** A pack bought or a re-roll, kept, and what it held, as a pack opens: new to the book or not, and how many there are now. `given`: what it gave back first. */
  function bought(all: Trade[], trade: Trade, nos: number[], given: Map<number, number>): Pack {
    const book = readBook()
    const before = copiesOf(book, all)
    for (const [no, change] of given) before.set(no, (before.get(no) ?? 0) + change)
    const after = copiesOf(book, record(all, trade))
    const seen = new Set<number>()
    return {
      day: today,
      dayStamp: null,
      caughtUp: null,
      stamps: nos.map((no) => {
        const fresh = !before.get(no) && !seen.has(no)
        seen.add(no)
        return { ...bookStamp(no, today), fresh, copies: after.get(no) ?? 1 }
      }),
      prompt: '',
    }
  }

  return {
    received,
    trades,
    canReroll: !waiting,
    subscribed: plus,
    today,
    behind,
    sell: (nos) => {
      // Never the last of any: what's spare now, read afresh, as another window may have sold some.
      const all = readTrades()
      const copies = copiesOf(readBook(), all)
      const sold = nos.filter((no) => {
        const left = copies.get(no) ?? 0
        if (left < 2) return false
        copies.set(no, left - 1)
        return true
      })
      if (sold.length) record(all, { id: crypto.randomUUID(), day: today, sold })
    },
    points: figures.points,
    login: behind || trades.some((trade) => trade.kind === 'login' && trade.day === today) ? null : loginFor(trades, today, plus),
    collect: () => {
      if (behindNow()) return null
      // Read afresh: collected already in another window, or on another device, is collected.
      const all = readTrades()
      if (all.some((trade) => trade.kind === 'login' && trade.day === today)) {
        setTrades(all)
        return null
      }
      const { step, coins } = loginFor(all, today, plus)
      record(all, { id: `login:${today}`, day: today, sold: [], kind: 'login', earned: coins, step })
      return coins
    },
    redeem: async (code) => {
      if (!normalCode(code)) return 'unknown'
      const fingerprint = fingerprintOf(code)
      const id = `code:${fingerprint}`
      if (readTrades().some((trade) => trade.id === id)) return 'used'
      // This attempt's claim, kept till its coins are: asked again after an answer lost on the way, the server counts it once.
      const claims = readJson<Record<string, string>>(CLAIMS_KEY, {})
      const claim = claims[fingerprint] ?? newClaim()
      writeJson(CLAIMS_KEY, { ...claims, [fingerprint]: claim })
      const answer = await askForCoins(fingerprint, claim)
      if (answer === 'offline') return answer
      // Read afresh: collected meanwhile in another window, or brought from another device, is used.
      const all = readTrades()
      let result: Redeemed
      if (typeof answer === 'string') result = answer
      else if (all.some((trade) => trade.id === id)) result = 'used'
      else {
        record(all, { id, day: today, sold: [], kind: 'code', earned: answer.coins, claim, sig: answer.sig })
        result = answer.coins
      }
      // Only then is the claim done with: its coins kept, or the code no use.
      const left = readJson<Record<string, string>>(CLAIMS_KEY, {})
      delete left[fingerprint]
      writeJson(CLAIMS_KEY, left)
      return result
    },
    buyPack: (size) => {
      const all = readTrades()
      const pack = PACKS.find((one) => one.size === size)
      const book = readBook()
      if (!pack || behindNow() || pointsOf(book, all) < pack.price || thisDay(all, 'pack', today) >= dailyIn(book, all).packs) return null
      const id = crypto.randomUUID()
      // The rarest last, to come out face down.
      const rank = (no: number) => RARITIES.indexOf(BOOK[no - 1].rarity)
      const nos = Array.from({ length: size }, (_, i) => drawStamp(`${id}:${i}`)).sort((a, b) => rank(a) - rank(b) || a - b)
      return bought(all, { id, day: today, sold: [], kind: 'pack', spent: pack.price, bought: nos }, nos, new Map())
    },
    buyBetter: (which) => {
      const all = readTrades()
      const pack = RARITY_PACKS.find((one) => one.id === which)
      const book = readBook()
      if (!pack || behindNow() || pointsOf(book, all) < pack.price || thisDay(all, 'pack', today) >= dailyIn(book, all).packs) return null
      const id = crypto.randomUUID()
      const nos = [drawStamp(`${id}:0`, pack.odds)]
      return bought(all, { id, day: today, sold: [], kind: 'pack', spent: pack.price, bought: nos }, nos, new Map())
    },
    daily: plus || until > Date.now() ? DAILY_PLUS : DAILY,
    plusUntil: until,
    styles: figures.styles,
    addStar: (no) => {
      const all = readTrades()
      const book = readBook()
      const level = starsOf(book, all).get(no) ?? 0
      if (behindNow() || level >= STAR_COST.length || !BOOK[no - 1]) return null
      const need = STAR_COST[level]
      if ((copiesOf(book, all).get(no) ?? 0) - 1 < need) return null
      const coins = starCoins(no, need)
      record(all, { id: crypto.randomUUID(), day: today, sold: [], kind: 'star', gave: Array<number>(need).fill(no), earned: coins, at: Date.now() })
      return { stars: level + 1, coins }
    },
    buyStyle: (style) => {
      const all = readTrades()
      const book = readBook()
      if (behindNow() || stylesOf(book, all).includes(style) || styleCoinsOf(book, all) < STYLE_PRICE) return false
      record(all, { id: `style:${style}`, day: today, sold: [], kind: 'style', spent: STYLE_PRICE, style, at: Date.now() })
      return true
    },
    buyPlus: (days) => {
      const all = readTrades()
      const length = PLUS_DAYS.find((one) => one.days === days)
      if (!length || behindNow() || plusCoinsOf(readBook(), all) < length.price) return false
      record(all, { id: crypto.randomUUID(), day: today, sold: [], kind: 'plus', spent: length.price, days, at: Date.now() })
      return true
    },
    giftPlus: (gift) => {
      const all = readTrades()
      if (all.some((trade) => trade.id === gift.id)) return null
      const at = Date.now()
      return plusUntil(counted(readBook(), record(all, { id: gift.id, day: today, sold: [], kind: 'plus', days: gift.days, at })), at)
    },
    earn: (words, wordsOn) => {
      // Read afresh: kept already in another window, or on another device, is kept.
      const all = readTrades()
      if (behindNow()) return { got: [], trades: all }
      const from = coinsFrom(today)
      const got = earnedTo(all, today, words, (day) => Math.max(wordsOn(day), wordsKept(all, day), day === today ? words : 0), from)
      if (!got.length) return { got, trades: all }
      const next = [...all, ...got]
      keepStamps({ trades: next })
      setTrades(next)
      return { got, trades: next }
    },
    reroll: () => {
      const all = readTrades()
      const book = readBook()
      const daily = dailyOf(book, all)
      const old = daily.filter(([day]) => day === today).at(-1)?.[1]
      // Never the one of a stamp had before today that's always kept: its spares sold, today's is it.
      if (!old || behindNow() || lastOne(book, all, old, today) || pointsOf(book, all) < REROLL || thisDay(all, 'reroll', today) >= dailyIn(book, all).rerolls) return null
      const id = crypto.randomUUID()
      // At the day's odds, as the pack it stands in for.
      const no = drawStamp(`${today}:${id}`)
      return bought(all, { id, day: today, sold: [], kind: 'reroll', spent: REROLL, gave: [old], bought: [no] }, [no], new Map([[old, -1]]))
    },
  }
}
