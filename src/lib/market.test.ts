import { describe, expect, it } from 'vitest'
import { asCollection, merge, type Collection } from './collection'
import { asTrades, CHECKED_FROM, counted, FEEDBACK_GIFT, SHARE_GIFT, copiesOf, dailyOf, forgeOf, gotOf, lastOne, LEDGER_FROM, loginFor, PLUS_DAYS, plusCoinsOf, plusUntil, pointsOf, repeatsOf, STAR_COST, starCoins, starsOf, STYLE_PRICE, stylesOf, thisDay, VALUE, DAILY, DAILY_PLUS, RARITY_PACKS, coinsByDay, pickOf, type Trade } from './market'
import { BOOK } from './stampbook'

const received: [string, number][] = [
  ['2026-11-01', 7],
  ['2026-11-02', 7],
  ['2026-11-03', 7],
  ['2026-11-03', 150],
  ['2026-11-04', 150],
  ['2026-11-04', 191],
]

describe('the market', () => {
  it('prices repeats as asked: common 1, rare 5, unique 25, legendary 100, mythic 500', () => {
    expect(VALUE).toEqual({ common: 1, rare: 5, unique: 25, legendary: 100, mythic: 500 })
    expect([7, 150, 191].map((no) => BOOK[no - 1].rarity)).toEqual(['common', 'rare', 'legendary'])
  })

  it('counts copies less those traded in, and points from every trade', () => {
    const trades: Trade[] = [
      { id: 'a', day: '2026-11-04', sold: [7] },
      { id: 'b', day: '2026-11-04', sold: [150] },
    ]
    expect(copiesOf(received, trades)).toEqual(new Map([[7, 2], [150, 1], [191, 1]]))
    expect(pointsOf(received, trades)).toBe(1 + 5)
    expect(pointsOf(received, [])).toBe(0)
  })

  // Two devices, before they caught up with each other, each sold the one spare: it was counted twice, a copy below none.
  it('counts a sale only while it leaves one, and none of a stamp never got', () => {
    const twice: Trade[] = [
      { id: 'a', day: '2026-11-10', sold: [150] },
      { id: 'b', day: '2026-11-10', sold: [150] },
      { id: 'c', day: '2026-11-10', sold: [300] },
    ]
    expect(copiesOf(received, twice).get(150)).toBe(1)
    expect(copiesOf(received, twice).has(300)).toBe(false)
    expect(pointsOf(received, twice)).toBe(5)
  })

  // The checks took coins already earned and spent: 1.10.09 build 40 showed -1,768 for a log from builds 33 to 39.
  it('counts a log from before its checks as it was counted then', () => {
    const before: Trade[] = [
      // The one spare sold twice, on two devices before they caught up, and a stamp never got.
      { id: 'a', day: '2026-11-04', sold: [150] },
      { id: 'b', day: '2026-11-05', sold: [150, 300] },
      // A code taken before the server signed; a day's coins off its day of the week; days of Plus at their old price.
      { id: 'code:x', day: '2026-11-05', sold: [], kind: 'code', earned: 500 },
      { id: 'login:2026-11-06', day: '2026-11-06', sold: [], kind: 'login', earned: 30, step: 1 },
      { id: 'p', day: '2026-11-05', sold: [], kind: 'plus', spent: 750, days: 7, at: 1 },
    ]
    const read = asTrades(before)
    expect(read.map((trade) => trade.earned ?? trade.days)).toEqual([undefined, undefined, 500, 30, 7])
    expect(pointsOf(received, read)).toBe(5 + 5 + VALUE[BOOK[299].rarity] + 500 + 30 - 750)
    // A sale since is checked, after them: no spare is left of 150.
    expect(pointsOf(received, [...read, { id: 'c', day: '2026-11-10', sold: [150] }])).toBe(pointsOf(received, read))
  })

  it('keeps today’s stamp from a re-roll when it’s the one kept of a stamp had before', () => {
    // 150, had on the 3rd and today, its spare sold: today's is the one kept. 191, first had today, can go.
    const sold: Trade[] = [{ id: 'a', day: '2026-11-04', sold: [150] }]
    expect(lastOne(received, sold, 150, '2026-11-04')).toBe(true)
    expect(lastOne(received, [], 150, '2026-11-04')).toBe(false)
    expect(lastOne(received, sold, 191, '2026-11-04')).toBe(false)
  })

  it('offers all but one of each as spare', () => {
    expect(repeatsOf(received, [])).toEqual([
      { no: 7, spare: 2 },
      { no: 150, spare: 1 },
    ])
    expect(repeatsOf(received, [{ id: 'a', day: '2026-11-04', sold: [150] }])).toEqual([{ no: 7, spare: 2 }])
  })

  it('prices days of Plus as asked: a day 500, a week 3,000, two weeks 6,500, a month 13,000', () => {
    expect(PLUS_DAYS.map(({ days, price }) => [days, price])).toEqual([
      [1, 500],
      [7, 3000],
      [14, 6500],
      [30, 13000],
    ])
  })

  it('counts what the market brought, and spent, and a re-roll in place of the stamp it gave back', () => {
    const trades: Trade[] = [
      { id: 'a', day: '2026-11-04', sold: [7, 7], spent: 0 },
      { id: 'b', day: '2026-11-04', sold: [], kind: 'stamp', spent: 2, bought: [8] },
      { id: 'c', day: '2026-11-04', sold: [], kind: 'pack', spent: 50, bought: [9] },
      { id: 'd', day: '2026-11-04', sold: [], kind: 'reroll', spent: 50, gave: [191], bought: [10] },
    ]
    expect(dailyOf(received, trades).filter(([day]) => day === '2026-11-04')).toEqual([
      ['2026-11-04', 150],
      ['2026-11-04', 10],
    ])
    expect(gotOf(received, trades).filter(([day]) => day === '2026-11-04').map(([, no]) => no)).toEqual([150, 10, 8, 9])
    expect(copiesOf(received, trades)).toEqual(new Map([[7, 1], [150, 2], [10, 1], [8, 1], [9, 1]]))
    expect(pointsOf(received, trades)).toBe(2 - 2 - 50 - 50)
  })

  // Merged, trades are put in order by day and then by id, which is random: X for Y, then Y for Z, came back as Y.
  it('chains a day’s re-rolls whatever order the log has them in, and keeps one with nothing to give back', () => {
    const first: Trade = { id: 'f', day: '2026-11-04', sold: [], kind: 'reroll', spent: 50, gave: [191], bought: [10] }
    const second: Trade = { id: 'e', day: '2026-11-04', sold: [], kind: 'reroll', spent: 50, gave: [10], bought: [11] }
    const third: Trade = { id: 'd', day: '2026-11-04', sold: [], kind: 'reroll', spent: 50, gave: [11], bought: [191] }
    const today = (trades: Trade[]) => dailyOf(received, trades).filter(([day]) => day === '2026-11-04')
    expect(today([first, second])).toEqual([['2026-11-04', 150], ['2026-11-04', 11]])
    expect(today([second, first])).toEqual([['2026-11-04', 150], ['2026-11-04', 11]])
    expect(today([third, second, first])).toEqual([['2026-11-04', 150], ['2026-11-04', 191]])
    // Its day's pack not here yet, as when the market's log comes before the stampbook: its draw is kept.
    expect(dailyOf([], [second])).toEqual([['2026-11-04', 11]])
  })

  it('counts a kind of trade by the day: 10 packs and 10 re-rolls a day, 15 and 30 with Plus', () => {
    expect(DAILY).toEqual({ packs: 10, rerolls: 10 })
    expect(DAILY_PLUS).toEqual({ packs: 15, rerolls: 30 })
    const packs: Trade[] = ['2026-11-03', '2026-11-04', '2026-11-04', '2026-11-05'].map((day, i) => ({ id: String(i), day, sold: [], kind: 'pack' }))
    expect(thisDay(packs, 'pack', '2026-11-04')).toBe(2)
    expect(thisDay(packs, 'reroll', '2026-11-04')).toBe(0)
  })

  // The market's coins tile (components/Market): the week's line.
  it('counts the coins that came in on each of the last seven days, oldest first', () => {
    const trades: Trade[] = [
      { id: 'login:2026-11-02', day: '2026-11-02', sold: [], kind: 'login', earned: 10, step: 1 },
      { id: 'login:2026-11-04', day: '2026-11-04', sold: [], kind: 'login', earned: 20, step: 2 },
      { id: 's', day: '2026-11-04', sold: [150] },
      { id: 'p', day: '2026-11-04', sold: [], kind: 'pack', spent: 50, bought: [7] },
      { id: 'old', day: '2026-10-20', sold: [7] },
    ]
    // 150's repeat sold for 5 on the 4th; spending isn't coming in; the 20th of October is past the week.
    expect(coinsByDay(received, trades, '2026-11-04')).toEqual([0, 0, 0, 0, 10, 0, 25])
    expect(coinsByDay(received, [], '2026-11-04')).toEqual([0, 0, 0, 0, 0, 0, 0])
  })

  // The market's pick of the day: one of the packs with better odds, in turn, the same on every device.
  it('picks a pack with better odds for each day, each in turn', () => {
    const three = ['2026-11-24', '2026-11-25', '2026-11-26'].map((day) => pickOf(day).id)
    expect(new Set(three).size).toBe(3)
    expect(pickOf('2026-11-27').id).toBe(three[0])
    expect(pickOf('2026-11-24')).toBe(pickOf('2026-11-24'))
  })

  it('sells three packs with better odds, a stamp each: Lucky, Rare or better, and Unique or better', () => {
    expect(RARITY_PACKS.map(({ name, price }) => [name, price])).toEqual([['Lucky', 150], ['Rare or better', 400], ['Unique or better', 1500]])
    // Out of 100 each; Lucky's twice the day's above common.
    for (const { name, odds } of RARITY_PACKS) expect(Object.values(odds).reduce((sum, n) => sum + n, 0), name).toBe(100)
    expect(RARITY_PACKS[0].odds).toEqual({ mythic: 1, legendary: 3, unique: 10, rare: 46, common: 40 })
    expect(RARITY_PACKS[1].odds).toEqual({ mythic: 2, legendary: 5, unique: 18, rare: 75 })
    expect(RARITY_PACKS[2].odds).toEqual({ mythic: 5, legendary: 17, unique: 78 })
  })

  // App Review's 3.1.1: what's sold in the App Store isn't to be had from a code.
  it('keeps coins from codes from buying Plus, packs and re-rolls spending them first', () => {
    const code = (earned: number): Trade => ({ id: 'code:x', day: '2026-11-04', sold: [], kind: 'code', earned })
    const login: Trade = { id: 'login:2026-11-04', day: '2026-11-04', sold: [], kind: 'login', earned: 640, step: 7 }
    expect(plusCoinsOf([], [code(1000), login])).toBe(640)
    expect(plusCoinsOf([], [code(1000), login, { id: 'p', day: '2026-11-04', sold: [], kind: 'pack', spent: 500, bought: [1] }])).toBe(640)
    expect(plusCoinsOf([], [code(300), login, { id: 'p', day: '2026-11-04', sold: [], kind: 'pack', spent: 500, bought: [1] }])).toBe(440)
  })

  it('runs days of Plus on from the last, or from when they were bought', () => {
    const DAY = 86_400_000
    const at = Date.UTC(2026, 10, 4, 10)
    const plus = (id: string, days: number, when: number): Trade => ({ id, day: '2026-11-04', sold: [], kind: 'plus', spent: 1, days, at: when })
    const now = at + 6 * DAY
    expect(plusUntil([], now)).toBe(0)
    expect(plusUntil([plus('a', 1, at)], now)).toBe(at + DAY)
    // A week bought an hour in runs on from the day's end.
    expect(plusUntil([plus('b', 7, at + 3_600_000), plus('a', 1, at)], now)).toBe(at + 8 * DAY)
    // One bought after the last ran out starts afresh.
    expect(plusUntil([plus('a', 1, at), plus('c', 14, at + 5 * DAY)], now)).toBe(at + 19 * DAY)
    // A day bought with the clock set to 2099, and the clock set back: nothing open till then.
    const ahead = Date.UTC(2099, 0, 1)
    expect(plusUntil([plus('d', 1, ahead)], now)).toBe(0)
    expect(plusUntil([plus('a', 1, at), plus('d', 1, ahead)], now)).toBe(at + DAY)
    expect(plusUntil([plus('d', 1, ahead)], ahead + 1)).toBe(ahead + DAY)
  })

  it('takes days of Plus, the day’s coins and a code’s, only as the market gives them', () => {
    const read = asTrades([
      { id: 'plus-a', day: '2026-11-14', sold: [], kind: 'plus', spent: 500, days: 1, at: 1 },
      { id: 'plus-b', day: '2026-11-14', sold: [], kind: 'plus', spent: 500, days: 100000, at: 1 },
      { id: 'plus-c', day: '2026-11-14', sold: [], kind: 'plus', days: 30, at: 1 },
      { id: 'login:2026-11-11', day: '2026-11-11', sold: [], kind: 'login', earned: 80, step: 4 },
      { id: 'login:2026-11-12', day: '2026-11-12', sold: [], kind: 'login', earned: 200, step: 4 },
      { id: 'login:2026-11-13', day: '2026-11-13', sold: [], kind: 'login', earned: 1_000_000, step: 1 },
      { id: 'login:2026-11-14', day: '2026-11-14', sold: [], kind: 'login', earned: 10 },
      { id: 'code:x', day: '2026-11-14', sold: [], kind: 'code', earned: 300 },
    ])
    expect(read.map((trade) => trade.days)).toEqual([1, undefined, undefined, undefined, undefined, undefined, undefined, undefined])
    // A code's coins unsigned by the server are written in by hand (lib/codes has the signed ones).
    expect(read.map((trade) => trade.earned)).toEqual([undefined, undefined, undefined, 80, 200, undefined, undefined, undefined])
  })

  // Kept, a trade on day 'x' threw as the market counted the week, on every device it reached.
  it('passes over a trade on a day that isn’t one, and a time that isn’t one', () => {
    const read = asTrades([
      { id: 'a', day: 'x', sold: [] },
      { id: 'b', day: '2026-99-99', sold: [] },
      { id: 'c', day: '2026-11-04', sold: [], kind: 'plus', spent: 500, days: 1, at: -1e16 },
    ])
    expect(read).toEqual([{ id: 'c', day: '2026-11-04', sold: [], kind: 'plus', spent: 500, days: 1 }])
    expect(() => thisDay(read, 'pack', '2026-11-04')).not.toThrow()
  })

  describe('the day’s coins for coming back', () => {
    /** Days on from the 1st of November, collected one after another as `loginFor` says, and what each was. */
    function comeBack(days: number[], plus = false) {
      const trades: Trade[] = []
      for (const on of days) {
        const day = new Date(Date.UTC(2026, 10, on)).toISOString().slice(0, 10)
        const { step, coins } = loginFor(trades, day, plus)
        trades.push({ id: `login:${day}`, day, sold: [], kind: 'login', earned: coins, step })
      }
      return trades
    }
    const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)

    // Collected on a Mac that hadn't yet heard of the six days before: kept as a week's first.
    it('go on from the days collected, not the day of the week each was kept as', () => {
      const days = ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06']
      const trades: Trade[] = days.map((day, i) => ({ id: `login:${day}`, day, sold: [], kind: 'login', earned: 10 * 2 ** i, step: i + 1 }))
      trades.push({ id: 'login:2026-11-07', day: '2026-11-07', sold: [], kind: 'login', earned: 10, step: 1 })
      // The day after a week's seventh: a new week.
      expect(loginFor(trades, '2026-11-08', false)).toEqual({ step: 1, coins: 10 })
    })

    it('doubles from 10 for a week running, to 640 on the seventh day, and counts to the coins there are', () => {
      const week = comeBack(range(1, 7))
      expect(week.map((trade) => trade.earned)).toEqual([10, 20, 40, 80, 160, 320, 640])
      expect(pointsOf([], week)).toBe(1270)
    })

    it('starts over at 10 after a day missed', () => {
      expect(comeBack([1, 2, 3, 5, 6]).map((trade) => trade.earned)).toEqual([10, 20, 40, 10, 20])
    })

    it('starts a new week the day after a week’s seventh', () => {
      const weeks = comeBack(range(1, 15))
      expect(weeks.map((trade) => trade.earned)).toEqual([10, 20, 40, 80, 160, 320, 640, 10, 20, 40, 80, 160, 320, 640, 10])
      expect(weeks.map((trade) => trade.step)).toEqual([1, 2, 3, 4, 5, 6, 7, 1, 2, 3, 4, 5, 6, 7, 1])
      // As does a week collected before 1.10.16, with its 31 days of 10 at step 0, once a day's missed or they're over.
      const before: Trade[] = [...comeBack(range(1, 7)), { id: 'login:2026-11-08', day: '2026-11-08', sold: [], kind: 'login', earned: 10, step: 0 }]
      expect(loginFor(before, '2026-11-09', false)).toEqual({ step: 2, coins: 20 })
    })

    it('is two and a half times as many with Nib Plus', () => {
      expect(comeBack(range(1, 8), true).map((trade) => trade.earned)).toEqual([25, 50, 100, 200, 400, 800, 1600, 25])
    })
  })
})

describe('the two weeks of Plus a first message of feedback earns', () => {
  const at = Date.UTC(2026, 10, 10, 12)
  const gift = { id: FEEDBACK_GIFT.id, day: '2026-11-10', sold: [], kind: 'plus', days: FEEDBACK_GIFT.days, at }
  const DAY = 86_400_000

  it('are read back as fourteen days from the moment they were given', () => {
    expect(FEEDBACK_GIFT.days).toBe(14)
    expect(plusUntil(asTrades([gift]), at + DAY)).toBe(at + 14 * DAY)
  })

  it('cost no coins', () => {
    expect(pointsOf(received, asTrades([gift]))).toBe(pointsOf(received, []))
  })

  it('are held once however many devices’ logs bring them', () => {
    expect(new Set(asTrades([gift, gift]).map((trade) => trade.id)).size).toBe(1)
  })

  it('open nothing under another id, for another length, or with coins spent', () => {
    for (const forged of [{ ...gift, id: 'someone' }, { ...gift, days: 30 }, { ...gift, spent: 1 }]) {
      expect(plusUntil(asTrades([forged]), at + DAY)).toBe(0)
    }
  })
})

describe('the two weeks of Plus a first share of Nib with a friend earns', () => {
  const at = Date.UTC(2026, 11, 1, 12)
  const DAY = 86_400_000
  const share: Trade = { id: SHARE_GIFT.id, day: '2026-12-01', sold: [], kind: 'plus', days: SHARE_GIFT.days, at }
  const feedback: Trade = { id: FEEDBACK_GIFT.id, day: '2026-12-01', sold: [], kind: 'plus', days: FEEDBACK_GIFT.days, at }
  const empty: Collection = { stamps: [], book: [], late: {}, christmas: [], birthday: [], trades: [], words: {} }

  it('are read back as fourteen days from the moment they were given, and cost no coins', () => {
    expect(SHARE_GIFT.days).toBe(14)
    expect(SHARE_GIFT.id).not.toBe(FEEDBACK_GIFT.id)
    expect(plusUntil(asTrades([share]), at + DAY)).toBe(at + 14 * DAY)
    expect(pointsOf(received, asTrades([share]))).toBe(pointsOf(received, []))
  })

  it('add up with the feedback gift’s, whichever came first, rather than overlap', () => {
    const later = { ...share, at: at + 3 * DAY }
    expect(plusUntil(asTrades([feedback, later]), at + 4 * DAY)).toBe(at + 28 * DAY)
    expect(plusUntil(asTrades([{ ...feedback, at: at + 3 * DAY }, share]), at + 4 * DAY)).toBe(at + 28 * DAY)
    // Given after the feedback gift's ended, they run from then.
    expect(plusUntil(asTrades([feedback, { ...share, at: at + 20 * DAY }]), at + 21 * DAY)).toBe(at + 34 * DAY)
  })

  it('add up with days bought with coins too', () => {
    const week: Trade = { id: 'bought', day: '2026-12-02', sold: [], kind: 'plus', spent: 3000, days: 7, at: at + DAY }
    expect(plusUntil(asTrades([feedback, week, { ...share, at: at + 2 * DAY }]), at + 3 * DAY)).toBe(at + 35 * DAY)
  })

  it('are held once however many devices’ logs bring them', () => {
    const device = (trades: Trade[]): Collection => ({ ...empty, trades })
    const all = merge(merge(device([share, feedback]), device([{ ...share, at: at + DAY }])), device([share])).trades
    expect(all.filter(({ id }) => id === SHARE_GIFT.id)).toHaveLength(1)
    expect(plusUntil(all, at + DAY)).toBe(at + 28 * DAY)
    // An older Nib on another device, which doesn't know this gift, writes it back without its days: they aren't lost here.
    const { days: _, ...older } = share
    for (const both of [merge(device([share]), device([older])), merge(device([older]), device([share]))]) expect(plusUntil(both.trades, at + DAY)).toBe(at + 14 * DAY)
    // Nor on a device that has only that copy: Nib downloaded again, or a new phone.
    expect(plusUntil(merge(empty, device([older])).trades, at + DAY)).toBe(at + 14 * DAY)
  })

  it('open nothing under another id, for another length, or with coins spent', () => {
    for (const forged of [{ ...share, id: 'gift:shared' }, { ...share, days: 30 }, { ...share, spent: 1 }]) {
      expect(plusUntil(asTrades([forged]), at + DAY)).toBe(0)
    }
  })
})

describe('a style kept for good with coins', () => {
  const kept = { id: 'style:notebook', day: '2026-11-25', sold: [], kind: 'style', spent: STYLE_PRICE, style: 'notebook', at: 1 }

  it('costs 5,000 coins and is kept by name', () => {
    expect(STYLE_PRICE).toBe(5000)
    const read = asTrades([kept])
    expect(stylesOf(received, read)).toEqual(['notebook'])
    expect(pointsOf(received, read)).toBe(pointsOf(received, []) - 5000)
  })

  it('keeps nothing under another id, at another price, or without its kind', () => {
    for (const forged of [{ ...kept, id: 'style:pixel' }, { ...kept, spent: 1 }, { ...kept, kind: undefined }]) {
      expect(stylesOf(received, asTrades([forged]))).toEqual([])
    }
  })

  // An older Nib doesn't know the kind and drops it, but keeps the coins spent: the same coins can't be spent there again.
  it('costs its coins in a log read without its kind, as an older Nib reads it', () => {
    const older = asTrades([{ ...kept, kind: undefined }])
    expect(pointsOf(received, older)).toBe(pointsOf(received, []) - 5000)
  })

  it('is kept once, however many devices’ logs bring it', () => {
    expect(stylesOf(received, asTrades([kept, kept]))).toEqual(['notebook'])
  })
})

// Nib 1.10.15 knows no writing kinds, and writes writing's coins back without theirs: there they count as a kind-less trade's, whose coins buy days of Plus till LEDGER_FROM.
describe('a kind from a later Nib', () => {
  const empty: Collection = { stamps: [], book: [], late: {}, christmas: [], birthday: [], trades: [], words: {} }
  const later = { id: 'quest:2026-12-01', day: '2026-12-01', sold: [], kind: 'quest', earned: 400 }

  it('is kept as stored, and written back with it, through a merge with a copy an older Nib stripped too', () => {
    expect(asTrades([later])).toEqual([later])
    const both = merge(asCollection({ ...empty, trades: [later] })!, asCollection({ ...empty, trades: [{ ...later, kind: undefined }] })!)
    expect(JSON.parse(JSON.stringify(both.trades))).toEqual([later])
  })

  it('earns nothing here, and buys nothing, but what it spent stays spent', () => {
    const read = asTrades([later])
    expect(pointsOf(received, read)).toBe(pointsOf(received, []))
    expect(plusCoinsOf(received, read)).toBe(plusCoinsOf(received, []))
    expect(coinsByDay(received, read, later.day, 1)).toEqual([0])
    const mythic = BOOK.findIndex(({ rarity }) => rarity === 'mythic') + 1
    const spent = asTrades([{ id: 'style:notebook', day: later.day, sold: [], kind: 'quest', spent: STYLE_PRICE, style: 'notebook', days: 30, at: 1, bought: [mythic] }])
    expect(stylesOf(received, spent)).toEqual([])
    expect(plusUntil(counted(received, spent), 2)).toBe(0)
    expect(copiesOf(received, spent).has(mythic)).toBe(false)
    expect(pointsOf(received, spent)).toBe(pointsOf(received, []) - STYLE_PRICE)
  })

  it('leaves a trade of no kind counted as it was', () => {
    expect(pointsOf(received, asTrades([{ ...later, kind: undefined }]))).toBe(pointsOf(received, []) + 400)
  })
})

describe('stars from repeats', () => {
  // 7 is common, three copies; 150 rare, two; 191 legendary, one.
  const star = (no: number, n: number, id: string, day = '2026-11-25', at = 1): Trade => ({ id, day, sold: [], kind: 'star', gave: Array<number>(n).fill(no), earned: starCoins(no, n), at })
  const read = (trades: Trade[]) => asTrades(trades)

  it('cost 1, then 3, 7 and 15 repeats, 26 in all, and pay twice what the repeats would sell for', () => {
    expect(STAR_COST.reduce((sum, n) => sum + n, 0)).toBe(26)
    expect(starCoins(7, 1)).toBe(2 * VALUE.common)
    expect(starCoins(150, 3)).toBe(2 * 3 * VALUE.rare)
  })

  it('take their repeats, keep one, and pay their coins', () => {
    const log = read([star(7, 1, 'a')])
    expect(starsOf(received, log).get(7)).toBe(1)
    expect(copiesOf(received, log).get(7)).toBe(2)
    expect(pointsOf(received, log)).toBe(2)
    expect(repeatsOf(received, log).find(({ no }) => no === 7)?.spare).toBe(1)
  })

  it('aren’t made without the repeats, with the wrong number, or from mixed stamps, and earn nothing then', () => {
    for (const forged of [
      [star(7, 1, 'a'), star(7, 3, 'b', '2026-11-26')],
      [star(7, 2, 'a')],
      [star(191, 1, 'a')],
      [{ id: 'a', day: '2026-11-25', sold: [], kind: 'star', gave: [7, 150], earned: 12, at: 1 } as Trade],
    ]) {
      const log = read(forged)
      const first = forged[0].gave![0] === 7 && forged[0].gave!.length === 1 ? 1 : 0
      expect(starsOf(received, log).get(7) ?? 0).toBe(first)
      expect(starsOf(received, log).get(191)).toBeUndefined()
      expect(pointsOf(received, log)).toBe(first * 2)
    }
  })

  it('earn only what their repeats pay, whatever a hand wrote in', () => {
    const log = read([{ ...star(7, 1, 'a'), earned: 999 }, { ...star(150, 1, 'b'), day: '2026-10-01', earned: 5000 }])
    expect(pointsOf(received, log)).toBe(0)
  })

  // Two devices before they caught up: one sold 150's spare, the other made a star of it.
  it('win the spare from a sale of it, made the same day on another device', () => {
    const log = read([{ id: 's', day: '2026-11-25', sold: [150] }, star(150, 1, 'a')])
    expect(starsOf(received, log).get(150)).toBe(1)
    expect(copiesOf(received, log).get(150)).toBe(1)
    expect(pointsOf(received, log)).toBe(starCoins(150, 1))
  })

  // The same review: a star written in by hand for a spare already sold on an earlier day.
  it('can’t take a spare sold on an earlier day', () => {
    const threes: [string, number][] = [['2026-10-01', 150], ['2026-10-02', 150], ['2026-10-03', 150]]
    const log = read([{ id: 'z', day: '2026-11-24', sold: [150, 150] }, star(150, 1, 'a', '2026-11-25')])
    expect(starsOf(threes, log).get(150)).toBeUndefined()
    expect(pointsOf(threes, log)).toBe(2 * VALUE.rare)
  })

  it('are made once when two devices made the same star', () => {
    const log = read([star(7, 1, 'a', '2026-11-25', 1), star(7, 1, 'b', '2026-11-25', 2)])
    expect(starsOf(received, log).get(7)).toBe(1)
    expect(pointsOf(received, log)).toBe(2)
  })

  // Two stars made in the same moment, or a log merged out of order: each level is known by its repeats.
  it('come in their order, whatever order the log has them in', () => {
    const many: [string, number][] = Array.from({ length: 10 }, (_, i) => [new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10), 7])
    const log = read([star(7, 3, 'z', '2026-11-25', 1), star(7, 1, 'y', '2026-11-25', 1)])
    expect(starsOf(many, log).get(7)).toBe(2)
    expect(pointsOf(many, log)).toBe(2 * 4)
  })

  // An independent review (2026-11-24) found these: the stars were settled before the ledger's rules from LEDGER_FROM on.
  describe('from LEDGER_FROM on, settled with the rest of the ledger', () => {
    const day = '2027-02-01'
    const same = (got: [string, number][], log: Trade[]) => expect(counted(got, counted(got, log))).toEqual(counted(got, log))

    it('pay nothing for a star from the repeats of a pack its coins would have paid for', () => {
      const log = read([{ id: 'p', day, sold: [], kind: 'pack', spent: 150, bought: [197, 197, 7] }, star(197, 1, 's', day)])
      expect(pointsOf([], log)).toBe(0)
      expect(starsOf([], log).get(197)).toBeUndefined()
      same([], log)
    })

    it('pay nothing for a star from a pack never paid for', () => {
      const log = read([{ id: 'p', day, sold: [], kind: 'pack', spent: 150, bought: [7, 7, 8] }, star(7, 1, 's', day)])
      expect(pointsOf([], log)).toBe(0)
      expect(starsOf([], log).get(7)).toBeUndefined()
      same([], log)
    })

    it('pay only for the stars there are, when one id is written twice', () => {
      const fives: [string, number][] = Array.from({ length: 5 }, (_, i) => [`2026-09-0${i + 1}`, 197])
      const log = read([star(197, 3, 'x', day, 1), star(197, 1, 'x', day, 2)])
      const stars = starsOf(fives, log).get(197) ?? 0
      expect(pointsOf(fives, log)).toBe(stars ? starCoins(197, 1) : 0)
      expect(plusCoinsOf(fives, log)).toBe(pointsOf(fives, log))
      same(fives, log)
    })

    it('keep a real star when a re-roll that would give the stamp back was never paid for', () => {
      const got: [string, number][] = [['2026-10-01', 150], [day, 150]]
      const log = read([star(150, 1, 's', day), { id: 'r', day, sold: [], kind: 'reroll', spent: 50, gave: [150], bought: [7] }])
      expect(starsOf(got, log).get(150)).toBe(1)
      expect(pointsOf(got, log)).toBe(starCoins(150, 1))
      same(got, log)
    })
  })

  // The market's Forge (components/ForgeArea): what's ready, and how near the rest are.
  it('are offered for each stamp with a spare or a star, below four: its stars, its spares and what the next takes', () => {
    const got: [string, number][] = [
      ...Array.from({ length: 5 }, (_, i): [string, number] => [`2026-09-0${i + 1}`, 7]),
      ['2026-09-10', 150],
      ['2026-09-11', 150],
      ['2026-09-12', 191],
      ['2026-09-13', 8],
    ]
    const log = read([star(7, 1, 'a', '2026-11-25', 1)])
    // 7: five copies, one gone into its star, so three spare of the 3 the next takes; 150: one spare, ready for its first; 191 and 8: one copy each, nothing to offer.
    expect(forgeOf(got, log)).toEqual([
      { no: 7, stars: 1, spare: 3, need: 3 },
      { no: 150, stars: 0, spare: 1, need: 1 },
    ])
    const four = [...Array.from({ length: 27 }, (_, i): [string, number] => [new Date(Date.UTC(2026, 6, 1 + i)).toISOString().slice(0, 10), 9]), ['2026-09-20', 9] as [string, number]]
    const done = read([star(9, 1, 'p', '2026-11-25', 1), star(9, 3, 'q', '2026-11-25', 2), star(9, 7, 'r', '2026-11-25', 3), star(9, 15, 's', '2026-11-25', 4)])
    // At four stars: nothing more to forge, whatever's spare.
    expect(forgeOf(four, done)).toEqual([])
  })

  it('stop at four', () => {
    const many: [string, number][] = Array.from({ length: 30 }, (_, i) => [new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10), 7])
    const log = read([star(7, 1, 'a', '2026-11-25', 1), star(7, 3, 'b', '2026-11-25', 2), star(7, 7, 'c', '2026-11-25', 3), star(7, 15, 'd', '2026-11-25', 4), star(7, 1, 'e', '2026-11-25', 5)])
    expect(starsOf(many, log).get(7)).toBe(4)
    expect(copiesOf(many, log).get(7)).toBe(30 - 26)
    expect(pointsOf(many, log)).toBe(2 * 26)
  })
})

// Security finding 2 of the 8 November audit: hand-written trades gave a million coins and 150 days of Plus.
describe('trades from LEDGER_FROM on', () => {
  const DAY = '2027-02-01'
  const AT = Date.UTC(2027, 1, 1)
  const NOW = AT + 86_400_000
  const empty: Collection = { stamps: [], book: [], late: {}, christmas: [], birthday: [], trades: [], words: {} }
  /** Coins as a real log comes by them, a week's first day. */
  const login = (day = DAY, earned = 10): Trade => ({ id: `login:${day}`, day, sold: [], kind: 'login', earned, step: 1 })
  /** A week's coins in one go: 10 doubling to 640, on seven days running. */
  const week = (start = 1) => Array.from({ length: 7 }, (_, i): Trade => {
    const day = `2027-02-${String(start + i).padStart(2, '0')}`
    return { id: `login:${day}`, day, sold: [], kind: 'login', earned: 10 * 2 ** i, step: i + 1 }
  })
  const COINS = 1270
  const plus = (id: string, days: number, price: number, at = AT, day = DAY): Trade => ({ id, day, sold: [], kind: 'plus', spent: price, days, at })
  const pack = (id: string, price: number, bought: number[], day = DAY): Trade => ({ id, day, sold: [], kind: 'pack', spent: price, bought })

  it('is later than the next release can reach anyone', () => {
    expect(LEDGER_FROM > '2026-12-15').toBe(true)
    expect(LEDGER_FROM > CHECKED_FROM).toBe(true)
  })

  it('gives coins only to the kinds with a rule for them', () => {
    const read = asTrades([
      { id: 'x', day: DAY, sold: [], earned: 1_000_000 },
      { id: 'y', day: DAY, sold: [], kind: 'pack', spent: 50, bought: [], earned: 1_000_000 },
      { id: 'z', day: DAY, sold: [], kind: 'plus', spent: 500, days: 1, at: AT, earned: 1_000_000 },
    ])
    expect(read.map((trade) => trade.earned)).toEqual([undefined, undefined, undefined])
    expect(pointsOf([], read)).toBe(0)
  })

  it('gives a day’s coins only under that day’s own id, however many are made up', () => {
    const made = (i: number) => ({ id: `made-up-${i}`, day: DAY, sold: [], kind: 'login', earned: 640, step: 7 })
    expect(pointsOf([], asTrades([made(1), made(2), made(3)]))).toBe(0)
    expect(pointsOf([], asTrades([{ ...login(DAY), id: 'login:2027-02-02' }]))).toBe(0)
    expect(pointsOf([], asTrades([login()]))).toBe(10)
  })

  it('counts an id once, a signed code’s and a day’s coins too, in whatever log holds it twice', () => {
    expect(pointsOf([], [login(), login()])).toBe(10)
  })

  it('leaves a spend out if the coins were never there: nothing opens, nothing comes, and no debt', () => {
    const forged = asTrades([plus('a', 30, 13000), plus('b', 30, 13000), pack('c', 500, Array<number>(10).fill(BOOK.length))])
    expect(plusUntil(counted([], forged), NOW)).toBe(0)
    expect(pointsOf([], forged)).toBe(0)
    expect(copiesOf([], forged).size).toBe(0)
    expect(gotOf([], forged)).toEqual([])
    // Every trade is still in the log: only the reading leaves it out.
    expect(forged).toHaveLength(3)
  })

  it('counts the coins that are there, and leaves out only what’s past them', () => {
    const trades = [...week(), plus('a', 1, 500), plus('b', 1, 500), plus('c', 7, 3000)]
    const until = plusUntil(counted([], trades), NOW)
    expect(until).toBe(AT + 2 * 86_400_000)
    expect(pointsOf([], trades)).toBe(COINS - 1000)
  })

  // A forged pack's stamps, sold, paying for the pack that made them.
  it('doesn’t take a spend’s own stamps as what paid for it', () => {
    const mythic = BOOK.findIndex(({ rarity }) => rarity === 'mythic') + 1
    const circular = [pack('a', 150, [mythic, mythic, mythic]), { id: 's', day: DAY, sold: [mythic, mythic] } as Trade]
    expect(pointsOf([], circular)).toBe(0)
    expect(copiesOf([], circular).size).toBe(0)
  })

  it('takes what a pack’s spares sold for as paying for the next, whichever the log has first', () => {
    const mythic = BOOK.findIndex(({ rarity }) => rarity === 'mythic') + 1
    const coins = [login(DAY, 10), ...Array.from({ length: 4 }, (_, i) => login(`2027-01-${String(10 + i).padStart(2, '0')}`, [20, 40, 80, 50][i]))]
    expect(pointsOf([], coins)).toBe(200)
    const first = pack('z', 150, [mythic, mythic, 7])
    const sold: Trade = { id: 's', day: DAY, sold: [mythic] }
    const second = pack('a', 500, [7, 8, 9, 10, 11, 12, 13, 14, 15, 16])
    expect(pointsOf([], [...coins, first, sold, second])).toBe(200 - 150 + 500 - 500)
    expect(copiesOf([], [...coins, first, sold, second]).get(7)).toBe(2)
  })

  // In released code, found 2026-11-24: a pack with no price, or the wrong one, gave its stamps, and they sold for coins.
  it('gives stamps only as the market sells them: a pack of a size for its price, a re-roll one for one at its own', () => {
    const mythic = BOOK.findIndex(({ rarity }) => rarity === 'mythic') + 1
    const sale: Trade = { id: 's', day: '2027-02-08', sold: [mythic] }
    const forged: Trade[] = [
      { id: 'free', day: DAY, sold: [], kind: 'pack', bought: [mythic, mythic] },
      { id: 'cheap', day: DAY, sold: [], kind: 'pack', spent: 50, bought: [mythic, mythic, mythic] },
      { id: 'chosen', day: DAY, sold: [], kind: 'stamp', spent: 50, bought: [mythic, mythic] },
      { id: 'two-for-one', day: DAY, sold: [], kind: 'reroll', spent: 50, gave: [7, 8], bought: [mythic, mythic] },
      { id: 'unpaid', day: DAY, sold: [], kind: 'reroll', gave: [7], bought: [mythic] },
    ]
    for (const trade of forged) {
      const log = asTrades([...week(), trade, sale])
      expect(copiesOf([], log).get(mythic), trade.id).toBeUndefined()
      expect(pointsOf([], log), trade.id).toBe(COINS)
      // Kept in the log as written, for a later Nib: only the reading leaves it out.
      expect(log, trade.id).toHaveLength(9)
    }
    // As the market sells them, they count.
    const real = asTrades([...week(), pack('p', 150, [mythic, mythic, 7]), sale, { id: 'r', day: DAY, sold: [], kind: 'reroll', spent: 50, gave: [7], bought: [8] }])
    expect(copiesOf([], real)).toEqual(new Map([[mythic, 1], [7, 1], [8, 1]]))
    expect(pointsOf([], real)).toBe(COINS - 150 + VALUE.mythic - 50)
    // The packs with better odds too, a stamp each at their prices; two stamps for one's price, none.
    const better = asTrades([...week(), pack('l', 400, [mythic]), pack('u', 1500, [9]), pack('two', 400, [7, 8])])
    expect([...copiesOf([], better)]).toEqual([[mythic, 1], [9, 1]])
    expect(pointsOf([], better)).toBe(COINS - 400 - 1500)
  })

  // In released code since 6 November, found 2026-11-24: a "__proto__" key, as JSON.parse leaves it, became the trade's prototype, its fields read unchecked.
  it('reads a "__proto__" key as nothing, never as fields the trade inherits', () => {
    const stored = `[{"id":"x","day":"${DAY}","sold":[],"__proto__":{"earned":100000}},{"id":"y","day":"${DAY}","sold":[],"__proto__":{"kind":"plus","days":36500,"at":${AT}}},{"id":"z","day":"${DAY}","sold":[],"__proto__":{"kind":"pack","spent":50,"bought":[1]}}]`
    const read = asTrades(JSON.parse(stored))
    expect(read.map((trade) => [trade.earned, trade.kind, trade.days, trade.bought])).toEqual([[undefined, undefined, undefined, undefined], [undefined, undefined, undefined, undefined], [undefined, undefined, undefined, undefined]])
    expect(read.every((trade) => Object.getPrototypeOf(trade) === Object.prototype)).toBe(true)
    expect(pointsOf([], read)).toBe(0)
    expect(plusUntil(counted([], read), NOW)).toBe(0)
    expect(copiesOf([], read).size).toBe(0)
    // Nor through a merge, as sync and iCloud bring another device's.
    expect(pointsOf([], asCollection({ ...empty, trades: JSON.parse(stored) })!.trades)).toBe(0)
  })

  // Nib 1.10.15 knows 300 stamps and writes a pack back without any above them: what's left still counts, as it did.
  it('still counts a pack or a re-roll an older Nib wrote back shorter', () => {
    const shorter = asTrades([...week(), pack('p', 150, [5]), { id: 'r', day: DAY, sold: [], kind: 'reroll', spent: 50, gave: [], bought: [8] }])
    expect(copiesOf([], shorter).get(5)).toBe(1)
    expect(pointsOf([], shorter)).toBe(COINS - 150 - 50)
  })

  describe('with two devices that hadn’t caught up with each other', () => {
    const shared = week()
    const here: Collection = { ...empty, trades: [...shared, plus('phone', 1, 500, AT), pack('phone-pack', 500, [7, 8, 9, 10, 11, 12, 13, 14, 15, 16])] }
    const there: Collection = { ...empty, trades: [...shared, plus('pad', 1, 500, AT + 1000), plus('pad-more', 1, 500, AT + 2000)] }

    it('loses no coins and no days of Plus, each having spent the same coins', () => {
      const both = merge(here, there).trades
      expect(both).toHaveLength(shared.length + 4)
      expect(counted([], both)).toHaveLength(shared.length + 4)
      expect(pointsOf([], both)).toBe(COINS - 500 - 500 - 500 - 500)
      expect(plusUntil(counted([], both), NOW)).toBe(AT + 3 * 86_400_000)
      expect(copiesOf([], both).get(7)).toBe(1)
    })

    it('reads the same on either device, whichever merged first', () => {
      expect(pointsOf([], merge(there, here).trades)).toBe(pointsOf([], merge(here, there).trades))
    })

    it('counts the spare they both sold once, and what each bought with it', () => {
      const mythic = BOOK.findIndex(({ rarity }) => rarity === 'mythic') + 1
      const received: [string, number][] = [['2027-01-10', mythic], ['2027-01-11', mythic]]
      const a: Collection = { ...empty, book: received, trades: [{ id: 'sale-a', day: DAY, sold: [mythic] }, pack('pack-a', 50, [7])] }
      const b: Collection = { ...empty, book: received, trades: [{ id: 'sale-b', day: DAY, sold: [mythic] }, pack('pack-b', 50, [8])] }
      const both = merge(a, b).trades
      expect(counted(received, both)).toHaveLength(both.length)
      expect(copiesOf(received, both)).toEqual(new Map([[mythic, 1], [7, 1], [8, 1]]))
      expect(pointsOf(received, both)).toBe(500 - 100)
    })

    it('stands for three, an iPhone, an iPad and a Mac', () => {
      const device = (name: string): Collection => ({ ...empty, trades: [...shared, plus(`${name}-1`, 1, 500), plus(`${name}-2`, 1, 500)] })
      const all = merge(merge(device('phone'), device('pad')), device('mac')).trades
      expect(all.filter(({ kind }) => kind === 'plus')).toHaveLength(6)
      expect(counted([], all)).toHaveLength(all.length)
      expect(pointsOf([], all)).toBe(COINS - 3000)
    })
  })

  it('still gives a first message of feedback its two weeks, with no coins at all, and once', () => {
    const gift: Trade = { id: FEEDBACK_GIFT.id, day: DAY, sold: [], kind: 'plus', days: FEEDBACK_GIFT.days, at: AT }
    const read = asTrades([gift, { ...gift, at: AT + 1 }])
    expect(plusUntil(counted([], read), NOW)).toBe(AT + 14 * 86_400_000)
    expect(pointsOf([], read)).toBe(0)
  })

  it('gives a first share of Nib its two weeks on top, with no coins at all, and once', () => {
    const gift = (id: string): Trade => ({ id, day: DAY, sold: [], kind: 'plus', days: 14, at: AT })
    const read = asTrades([gift(FEEDBACK_GIFT.id), gift(SHARE_GIFT.id), { ...gift(SHARE_GIFT.id), at: AT + 1 }])
    expect(plusUntil(counted([], read), NOW)).toBe(AT + 28 * 86_400_000)
    expect(pointsOf([], read)).toBe(0)
  })

  // The trap that took 1,768 coins on 6 November: a new check run over a log already written.
  describe('before it, a log already written', () => {
    const OLD = '2026-12-20'
    const OLD_AT = Date.UTC(2026, 11, 20)
    const old = (id: string, days: number, price: number, at = OLD_AT): Trade => plus(id, days, price, at, OLD)
    const log: Trade[] = [
      // None of these meets a check from LEDGER_FROM on, and every one counts.
      { id: 'no-kind', day: OLD, sold: [], earned: 700 },
      { id: 'made-up', day: OLD, sold: [], kind: 'login', earned: 80, step: 4 },
      { id: 'same', day: OLD, sold: [], kind: 'login', earned: 20, step: 2 },
      { id: 'same', day: OLD, sold: [], kind: 'login', earned: 20, step: 2 },
      // More spent than was ever earned, as two devices can.
      old('p1', 30, 13000),
      pack('p2', 500, [7, 7], OLD),
      old('p3', 1, 500),
    ]

    it('loses nothing: not a coin, a stamp or a day', () => {
      const read = asTrades(log)
      expect(read.map((trade) => trade.earned)).toEqual([700, 80, 20, 20, undefined, undefined, undefined])
      expect(counted([], read)).toBe(read)
      expect(pointsOf([], read)).toBe(700 + 80 + 20 + 20 - 13000 - 500 - 500)
      expect(copiesOf([], read).get(7)).toBe(2)
      expect(plusUntil(counted([], read), OLD_AT)).toBe(OLD_AT + 31 * 86_400_000)
    })

    it('loses nothing merged from two devices', () => {
      const left: Collection = { ...empty, trades: [...log, old('left-p', 7, 3000)] }
      const right: Collection = { ...empty, trades: [...log, old('right-p', 7, 3000)] }
      const both = merge(left, right).trades
      // `same` is one trade on every device, as a merge has always made it.
      expect(both.map(({ id }) => id).sort()).toEqual(['left-p', 'made-up', 'no-kind', 'p1', 'p2', 'p3', 'right-p', 'same'])
      expect(counted([], both)).toBe(both)
      expect(pointsOf([], both)).toBe(700 + 80 + 20 - 13000 - 500 - 500 - 3000 - 3000)
      expect(plusUntil(counted([], both), OLD_AT)).toBe(OLD_AT + 45 * 86_400_000)
    })

    it('still counts, and in full, once trades from after it join the log', () => {
      const read = asCollection({ ...empty, trades: [...log, login()] })!.trades
      expect(pointsOf([], read)).toBe(700 + 80 + 20 - 13000 - 500 - 500 + 10)
      expect(copiesOf([], read).get(7)).toBe(2)
    })

    it('pays for spends after it from coins earned before it', () => {
      const trades = [...asTrades([{ id: 'x', day: OLD, sold: [], earned: 500 }]), plus('new', 1, 500)]
      expect(plusUntil(counted([], trades), NOW)).toBe(AT + 86_400_000)
    })
  })
})
