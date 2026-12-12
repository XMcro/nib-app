// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { keepStamps, readTrades } from './collection'
import { addDays, writingOf } from './earning'
import { FEEDBACK_GIFT, PLUS_DAYS, pointsOf, SHARE_GIFT, starsOf, STYLE_PRICE, type Trade } from './market'
import { BOOK } from './stampbook'
import { COINS_FROM_KEY, marketOf } from './marketActions'
import { readJson, writeJson } from './jsonStorage'
import type { Received } from './stampbook'

const today = '2026-11-25'
// Legendary 191's spares, sold at 100 coins each.
const book = (copies: number): Received => Array.from({ length: copies }, (_, i): [string, number] => [new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10), 191])
const sale = (spares: number): Trade => ({ id: 'sold', day: today, sold: Array<number>(spares).fill(191) })

function market(received: Received, trades: Trade[], behind = false, plus = false) {
  keepStamps({ book: received, trades })
  return marketOf({ today, plus, received, trades, setTrades: vi.fn(), waiting: false, behind: null, behindNow: () => behind })
}

afterEach(() => localStorage.clear())

describe('keeping a style with coins', () => {
  it('spends 5,000 of the coins that buy Plus, once, and keeps it by name', () => {
    const received = book(51)
    const ready = market(received, [sale(50)])
    expect(ready.buyStyle('notebook')).toBe(true)
    const after = readTrades()
    expect(after.at(-1)).toMatchObject({ id: 'style:notebook', kind: 'style', spent: STYLE_PRICE, style: 'notebook', day: today })
    expect(pointsOf(received, after)).toBe(0)
    expect(market(received, after).styles).toEqual(['notebook'])
    // Kept already: nothing spent again.
    expect(market(received, after).buyStyle('notebook')).toBe(false)
  })

  it('isn’t bought short of the coins, with coins from codes, or with the date behind', () => {
    const received = book(50)
    expect(market(received, [sale(49)]).buyStyle('pixel')).toBe(false)
    const code: Trade = { id: 'code:x', day: '2026-11-05', sold: [], kind: 'code', earned: 1000 }
    expect(market(received, [sale(40), code]).buyStyle('pixel')).toBe(false)
    expect(market(book(51), [sale(50)], true).buyStyle('pixel')).toBe(false)
    expect(readTrades().some((trade) => trade.kind === 'style')).toBe(false)
  })
})

describe('putting a star on a stamp', () => {
  it('takes its repeats, keeps one, and pays their coins, a star at a time up to four', () => {
    const received = book(27)
    const ready = market(received, [])
    expect(ready.addStar(191)).toEqual({ stars: 1, coins: 2 * 100 })
    expect(starsOf(received, readTrades()).get(191)).toBe(1)
    for (const level of [2, 3, 4]) expect(market(received, readTrades()).addStar(191)?.stars).toBe(level)
    expect(market(received, readTrades()).addStar(191)).toBeNull()
    expect(pointsOf(received, readTrades())).toBe(2 * 100 * 26)
  })

  it('isn’t done without the repeats, or with the date behind', () => {
    expect(market(book(1), []).addStar(191)).toBeNull()
    expect(market(book(2), [], true).addStar(191)).toBeNull()
    expect(readTrades().some((trade) => trade.kind === 'star')).toBe(false)
  })
})

describe('the two free weeks of Plus', () => {
  const DAY = 86_400_000
  afterEach(() => vi.useRealTimers())

  it('for a first share of Nib are given once, and say until when', () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 1, 12) })
    expect(market([], []).giftPlus(SHARE_GIFT)).toBe(Date.now() + 14 * DAY)
    expect(readTrades()).toMatchObject([{ id: SHARE_GIFT.id, kind: 'plus', days: 14, at: Date.now(), day: today }])
    expect(market([], readTrades()).giftPlus(SHARE_GIFT)).toBeNull()
    expect(readTrades()).toHaveLength(1)
  })

  it('run on from the feedback gift’s, either way round, and each is given once', () => {
    const at = Date.UTC(2026, 11, 1, 12)
    vi.useFakeTimers({ now: at })
    expect(market([], []).giftPlus(FEEDBACK_GIFT)).toBe(at + 14 * DAY)
    vi.setSystemTime(at + 3 * DAY)
    expect(market([], readTrades()).giftPlus(SHARE_GIFT)).toBe(at + 28 * DAY)
    expect(market([], readTrades()).plusUntil).toBe(at + 28 * DAY)
    expect(market([], readTrades()).giftPlus(FEEDBACK_GIFT)).toBeNull()
    localStorage.clear()
    vi.setSystemTime(at)
    market([], []).giftPlus(SHARE_GIFT)
    vi.setSystemTime(at + 3 * DAY)
    expect(market([], readTrades()).giftPlus(FEEDBACK_GIFT)).toBe(at + 28 * DAY)
  })
})

// Packs and re-rolls, by the day now (lib/market DAILY), and the packs with better odds.
describe('the day’s packs', () => {
  // Coins from before the checks, kept as they were: plenty to spend.
  const rich: Trade = { id: 'code:x', day: '2026-11-05', sold: [], kind: 'code', earned: 100_000 }

  it('sells a pack with better odds, a stamp only of its rarities, as one of the day’s 10', () => {
    for (let i = 0; i < 10; i++) {
      const pack = market([], readTrades().length ? readTrades() : [rich]).buyBetter('unique')
      expect(pack?.stamps, `pack ${i + 1}`).toHaveLength(1)
      expect(['unique', 'legendary', 'mythic'], `pack ${i + 1}`).toContain(BOOK[pack!.stamps[0].no! - 1].rarity)
    }
    expect(readTrades().filter((trade) => trade.kind === 'pack').map((trade) => trade.spent)).toEqual(Array(10).fill(1500))
    // The eleventh of the day, of any kind, isn't sold.
    expect(market([], readTrades()).buyBetter('lucky')).toBeNull()
    expect(market([], readTrades()).buyPack(1)).toBeNull()
    expect(market([], readTrades()).daily).toEqual({ packs: 10, rerolls: 10 })
  })

  it('sells 15 a day with Plus, the subscription or days of it from coins', () => {
    keepStamps({ trades: [rich] })
    for (let i = 0; i < 15; i++) expect(market([], readTrades(), false, true).buyPack(1), `pack ${i + 1}`).not.toBeNull()
    expect(market([], readTrades(), false, true).buyPack(1)).toBeNull()
    const days: Trade = { id: 'days', day: '2026-11-05', sold: [], kind: 'plus', spent: PLUS_DAYS[0].price, days: 1, at: Date.now() }
    expect(market([], [rich, days]).daily).toEqual({ packs: 15, rerolls: 30 })
    expect(market([], [rich]).daily).toEqual({ packs: 10, rerolls: 10 })
  })

  it('draws today’s stamp again 10 times a day, 30 with Plus', () => {
    const opened: Received = [[today, 7]]
    keepStamps({ trades: [rich] })
    for (let i = 0; i < 10; i++) expect(market(opened, readTrades()).reroll(), `re-roll ${i + 1}`).not.toBeNull()
    expect(market(opened, readTrades()).reroll()).toBeNull()
    for (let i = 10; i < 30; i++) expect(market(opened, readTrades(), false, true).reroll(), `re-roll ${i + 1}`).not.toBeNull()
    expect(market(opened, readTrades(), false, true).reroll()).toBeNull()
  })

  it('isn’t sold short of the coins, or an id it doesn’t know', () => {
    expect(market([], []).buyBetter('lucky')).toBeNull()
    expect(market([], [rich]).buyBetter('nope' as 'lucky')).toBeNull()
  })
})

describe('coins for writing', () => {
  // Docs/audit-2026-11-25.md M5: a day's coins and streak were paid only on that day, in that session.
  it('pay the days of the last week this device wrote and nothing paid, a 7th day’s streak among them, once each', () => {
    // Six days of 500 paid, Wednesday to Monday; Tuesday's 520, written here, never looked at (Nib quit within the pause).
    const paid = Array.from({ length: 6 }, (_, i) => addDays(today, i - 7)).map((day): Trade => ({ id: `write:${day}:500`, day, sold: [], kind: 'write', earned: 200 }))
    const calendar: Record<string, number> = { '2026-11-24': 520, [today]: 600 }
    const wordsOn = (day: string) => calendar[day] ?? 0
    writeJson(COINS_FROM_KEY, addDays(today, -8)) // coins for writing here since before the week
    const { got } = market([], paid).earn(600, wordsOn)
    expect(got.map(({ id, earned }) => `${id} ${earned}`)).toEqual(expect.arrayContaining(['write:2026-11-24:500 200', 'streak:2026-11-24 500', `write:${today}:500 200`]))
    // Kept as writing pays them, the streak running on through today, and none of them paid again.
    const kept = readTrades()
    expect(pointsOf([], kept)).toBe([...paid, ...got].reduce((sum, { earned = 0 }) => sum + earned, 0))
    expect(writingOf(kept, today, wordsOn).run).toBe(8)
    expect(market([], kept).earn(600, wordsOn).got).toEqual([])
  })

  // Paid late from a device's first look only: before it, the words were written before coins for writing came to it.
  it('pay a device only today on its first look, and the days after it missed from then on', () => {
    // Monday and Tuesday written here before coins for writing came; Wednesday (today) the first look.
    const calendar: Record<string, number> = { [addDays(today, -2)]: 600, [addDays(today, -1)]: 600, [today]: 600 }
    const wordsOn = (day: string) => calendar[day] ?? 0
    expect(market([], []).earn(600, wordsOn).got.map(({ id }) => id)).toEqual([`write:${today}:500`])
    expect(readJson(COINS_FROM_KEY, '')).toBe(today)
    // Thursday, Wednesday's last look never made (Nib quit within the pause): its 1,100 paid then, its long day with it.
    // This week's four days of 500 aren't met: Monday and Tuesday came before the first look.
    const tomorrow = addDays(today, 1)
    calendar[today] = 1100
    calendar[tomorrow] = 600
    const next = marketOf({ today: tomorrow, plus: false, received: [], trades: readTrades(), setTrades: vi.fn(), waiting: false, behind: null, behindNow: () => false })
    expect(next.earn(600, wordsOn).got.map(({ id }) => id)).toEqual([`write:${today}:1000`, 'challenge:2026-11-23:long', `write:${tomorrow}:500`])
  })
})
