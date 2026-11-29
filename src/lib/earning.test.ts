import { describe, expect, it } from 'vitest'
import { addDays, challengeName, challengesOf, CHALLENGES, earnedBy, earnedSaid, earnedTo, PRIZES, progressOf, streakTo, weekOf, wordsKept, writingOf } from './earning'
import { asTrades, plusCoinsOf, pointsOf, styleCoinsOf, STYLE_PRICE, type Trade } from './market'

const none = () => 0
const write = (day: string, step: number, earned = step === 500 ? 200 : 50): Trade => ({ id: `write:${day}:${step}`, day, sold: [], kind: 'write', earned })
/** Days of 500 words, one after another from `from`. */
const daysOf500 = (from: string, days: number) => Array.from({ length: days }, (_, i) => write(addDays(from, i), 500))
const ids = (trades: Trade[]) => trades.map(({ id, earned }) => `${id} ${earned}`)

describe('coins for writing', () => {
  it('start at Nib’s own 500 words, 200 then, and 50 at each 500 after, to 2,500: 400 a day at most', () => {
    expect(earnedBy([], '2026-11-25', 499, none)).toEqual([])
    expect(ids(earnedBy([], '2026-11-25', 500, none))).toEqual(['write:2026-11-25:500 200'])
    expect(ids(earnedBy([], '2026-11-25', 1700, none))).toEqual(['write:2026-11-25:500 200', 'write:2026-11-25:1000 50', 'write:2026-11-25:1500 50'])
    const most = earnedBy([], '2026-11-25', 40_000, none)
    expect(most.reduce((sum, { earned = 0 }) => sum + earned, 0)).toBe(400)
  })

  it('pay each step once, whichever device kept it', () => {
    const kept = [write('2026-11-25', 500), write('2026-11-25', 1000)]
    expect(ids(earnedBy(kept, '2026-11-25', 1600, none))).toEqual(['write:2026-11-25:1500 50'])
    expect(earnedBy(kept, '2026-11-25', 1200, none)).toEqual([])
    expect(wordsKept(kept, '2026-11-25')).toBe(1000)
  })

  it('pay a streak on every 7th day of 500 words in a row, and 3,000 more on every 30th', () => {
    const streakOn = (days: number) => earnedBy(daysOf500('2026-01-01', days - 1), addDays('2026-01-01', days - 1), 500, none).filter(({ kind }) => kind === 'streak')
    expect(streakOn(6)).toEqual([])
    expect(ids(streakOn(7))).toEqual(['streak:2026-01-07 500'])
    expect(ids(streakOn(14))).toEqual(['streak:2026-01-14 500'])
    expect(ids(streakOn(30))).toEqual(['streak:2026-01-30 3000'])
    expect(ids(streakOn(210))).toEqual([`streak:${addDays('2026-01-01', 209)} 3500`])
    // Not before today's 500 words.
    expect(earnedBy(daysOf500('2026-01-01', 6), '2026-01-07', 499, none)).toEqual([])
  })

  // Docs/audit-2026-11-25.md M5: a day's coins and streak were paid only on that day, in that session.
  it('are paid for the week’s days before today too, by each one’s words, oldest first, once each', () => {
    // New Year's Eve written and never looked at, then paid on the 2nd: either side of the ledger's first day (lib/market LEDGER_FROM).
    const words: Record<string, number> = { '2026-12-31': 1200, '2027-01-02': 500 }
    const got = earnedTo([], '2027-01-02', 500, (day) => words[day] ?? 0)
    expect(ids(got.filter(({ kind }) => kind === 'write'))).toEqual(['write:2026-12-31:500 200', 'write:2026-12-31:1000 50', 'write:2027-01-02:500 200'])
    // Kept as writing pays them, every coin of them.
    const read = asTrades(JSON.parse(JSON.stringify(got)))
    expect(read.map(({ earned }) => earned)).toEqual(got.map(({ earned }) => earned))
    expect(pointsOf([], read)).toBe(got.reduce((sum, { earned = 0 }) => sum + earned, 0))
    expect(earnedTo(got, '2027-01-02', 500, (day) => words[day] ?? 0)).toEqual([])
    // A week back, and no further.
    expect(ids(earnedTo([], '2027-01-02', 0, (day) => (day === '2026-12-27' ? 600 : 0)))).toEqual(['write:2026-12-27:500 200'])
    expect(earnedTo([], '2027-01-02', 0, (day) => (day === '2026-12-26' ? 600 : 0))).toEqual([])
  })

  it('pay a 7th day’s streak late, once the six before it are known', () => {
    // The 7th day written on a device that hadn't yet heard of the six before: its 500 paid, and no streak.
    const run = [...daysOf500('2026-11-17', 6), write('2026-11-23', 500)]
    const got = earnedTo(run, '2026-11-25', 0, none)
    expect(ids(got.filter(({ kind }) => kind === 'streak'))).toEqual(['streak:2026-11-23 500'])
  })

  it('count a streak from the days of 500 words kept, and a day without them ends it', () => {
    const run = [...daysOf500('2026-01-01', 3), ...daysOf500('2026-01-05', 4)]
    expect(streakTo(run, '2026-01-08')).toBe(4)
    expect(streakTo(run, '2026-01-04')).toBe(0)
    // A day's later steps don't make it a day of 500 by themselves.
    expect(streakTo([write('2026-01-01', 1000)], '2026-01-01')).toBe(0)
  })

  describe('the week’s challenges', () => {
    it('run Monday to Sunday', () => {
      expect(weekOf('2026-11-23')).toBe('2026-11-23')
      expect(weekOf('2026-11-25')).toBe('2026-11-23')
      expect(weekOf('2026-11-29')).toBe('2026-11-23')
      expect(weekOf('2026-11-30')).toBe('2026-11-30')
    })

    it('are three, one of each kind, paying 200, 400 and 600, turning each week through every order', () => {
      const orders = new Set<string>()
      for (let i = 0; i < 6; i++) {
        const week = challengesOf(addDays('2026-11-23', 7 * i))
        expect(week.map(({ prize }) => prize)).toEqual([...PRIZES])
        expect(new Set(week.map(({ kind }) => kind)).size).toBe(3)
        for (const { kind, target, prize } of week) expect(CHALLENGES[kind][PRIZES.indexOf(prize as (typeof PRIZES)[number])]).toBe(target)
        orders.add(week.map(({ kind }) => kind).join())
      }
      expect(orders.size).toBe(6)
      // The same for everyone that week.
      expect(challengesOf('2026-11-23')).toEqual(challengesOf('2026-11-23'))
    })

    it('pay once each is met, by the words of each day so far', () => {
      const week = '2026-11-23'
      const words: Record<string, number> = { '2026-11-23': 600, '2026-11-24': 3000, '2026-11-25': 900, '2026-11-26': 5000 }
      const wordsOn = (day: string) => words[day] ?? 0
      expect(progressOf('words', week, wordsOn)).toBe(9500)
      expect(progressOf('days', week, wordsOn)).toBe(4)
      expect(progressOf('long', week, wordsOn)).toBe(5000)
      // On the Wednesday: the Thursday's words aren't written yet.
      const wednesday = earnedBy([write('2026-11-25', 500)], '2026-11-25', 900, wordsOn).filter(({ kind }) => kind === 'challenge')
      const met = challengesOf(week).filter(({ kind, target }) => progressOf(kind, week, (day) => (day > '2026-11-25' ? 0 : wordsOn(day))) >= target)
      expect(ids(wednesday)).toEqual(met.map(({ kind, prize }) => `challenge:${week}:${kind} ${prize}`))
      expect(earnedBy([write('2026-11-25', 500), ...wednesday], '2026-11-25', 900, wordsOn).filter(({ kind }) => kind === 'challenge')).toEqual([])
    })
  })

  it('say where today’s writing has got to: the next step, the streak, and the week’s challenges', () => {
    // Six days of 500 to yesterday, and 700 words today, its 500 paid.
    const kept = [...daysOf500('2026-11-19', 6), write('2026-11-25', 500)]
    const words: Record<string, number> = { '2026-11-25': 700 }
    const now = writingOf(kept, '2026-11-25', (day) => words[day] ?? 0)
    expect(now.words).toBe(700)
    expect(now.next).toEqual({ at: 1000, coins: 50 })
    expect(now.steps.map(({ paid }) => paid)).toEqual([true, false, false, false, false])
    expect(now.today).toBe(200)
    expect([now.run, now.ranToday]).toEqual([7, true])
    expect(now.week).toBe('2026-11-23')
    // Monday and Tuesday by the coins kept for them; today by its words.
    expect(now.challenges.find(({ kind }) => kind === 'words')?.progress).toBe(500 + 500 + 700)
    expect(now.challenges.find(({ kind }) => kind === 'days')?.progress).toBe(3)
    // Before today's 500: the run to yesterday, still going.
    const before = writingOf(daysOf500('2026-11-19', 6), '2026-11-25', () => 320)
    expect([before.run, before.ranToday, before.next]).toEqual([6, false, { at: 500, coins: 200 }])
    // All of today's paid.
    const all = writingOf([500, 1000, 1500, 2000, 2500].map((step) => write('2026-11-25', step)), '2026-11-25', () => 3000)
    expect([all.next, all.today]).toEqual([null, 400])
  })

  it('are said as what earned them, all at once', () => {
    expect(earnedSaid([write('2026-11-25', 500)], [], '2026-11-25')).toBe('200 coins for 500 words today.')
    expect(earnedSaid([write('2026-11-25', 1000), write('2026-11-25', 1500)], [], '2026-11-25')).toBe('100 coins for 1,500 words today.')
    const run = daysOf500('2026-11-19', 7)
    const streak: Trade = { id: 'streak:2026-11-25', day: '2026-11-25', sold: [], kind: 'streak', earned: 500 }
    const [small, , big] = challengesOf('2026-11-23')
    const challenge = (which: typeof small): Trade => ({ id: `challenge:2026-11-23:${which.kind}`, day: '2026-11-25', sold: [], kind: 'challenge', earned: which.prize })
    expect(earnedSaid([run[6], streak], run, '2026-11-25')).toBe('700 coins for 500 words today and a 7-day streak.')
    expect(earnedSaid([run[6], streak, challenge(small), challenge(big)], run, '2026-11-25')).toBe(
      `${(700 + small.prize + big.prize).toLocaleString()} coins for 500 words today, a 7-day streak, the challenge of ${challengeName(small.kind, small.target)} and the challenge of ${challengeName(big.kind, big.target)}.`,
    )
    expect([challengeName('words', 3500), challengeName('days', 4), challengeName('long', 1500)]).toEqual(['3,500 words this week', '4 days of 500 words', 'a day of 1,500 words'])
    // A day before today's, paid late, by its day.
    expect(earnedSaid([write('2026-11-22', 500), write('2026-11-24', 500), write('2026-11-24', 1000), write('2026-11-25', 500)], [], '2026-11-25')).toBe(
      `650 coins for 500 words on ${new Date(2026, 10, 22).toLocaleDateString(undefined, { weekday: 'long' })}, 1,000 words yesterday and 500 words today.`,
    )
  })

  it('are kept only as writing pays them, whatever a hand wrote in', () => {
    const week = '2026-11-23'
    const [small] = challengesOf(week)
    const read = asTrades([
      write('2026-11-25', 500),
      write('2026-11-25', 500, 5000),
      { ...write('2026-11-25', 1000), id: 'write:2026-11-24:1000' },
      write('2026-11-25', 3000),
      write('2026-11-25', 750),
      { id: 'write:2026-11-25:500:x', day: '2026-11-25', sold: [], kind: 'write', earned: 200 },
      { id: 'streak:2026-11-25', day: '2026-11-25', sold: [], kind: 'streak', earned: 500 },
      { id: 'streak:2026-11-25', day: '2026-11-25', sold: [], kind: 'streak', earned: 1_000_000 },
      { id: 'streak:2026-11-24', day: '2026-11-25', sold: [], kind: 'streak', earned: 500 },
      { id: `challenge:${week}:${small.kind}`, day: '2026-11-25', sold: [], kind: 'challenge', earned: small.prize },
      { id: `challenge:${week}:${small.kind}`, day: '2026-11-25', sold: [], kind: 'challenge', earned: 600 },
      { id: `challenge:${week}:${small.kind}`, day: '2026-12-01', sold: [], kind: 'challenge', earned: small.prize },
      { id: `challenge:2026-11-24:${small.kind}`, day: '2026-11-25', sold: [], kind: 'challenge', earned: small.prize },
      { id: `challenge:${week}:sprint`, day: '2026-11-25', sold: [], kind: 'challenge', earned: small.prize },
    ])
    expect(read.map(({ earned }) => earned)).toEqual([200, undefined, undefined, undefined, undefined, undefined, 500, undefined, undefined, small.prize, undefined, undefined, undefined, undefined])
  })

  it('buy packs, re-rolls and styles, but not days of Plus', () => {
    const login: Trade = { id: 'login:2026-11-25', day: '2026-11-25', sold: [], kind: 'login', earned: 640, step: 7 }
    const writing = [write('2026-11-25', 500), write('2026-11-25', 1000), write('2026-11-25', 1500), write('2026-11-25', 2000), write('2026-11-25', 2500)]
    const pack = (spent: number, id = 'p'): Trade => ({ id, day: '2026-11-25', sold: [], kind: 'pack', spent, bought: [1] })
    const code: Trade = { id: 'code:x', day: '2026-11-25', sold: [], kind: 'code', earned: 100 }
    expect(pointsOf([], [login, ...writing])).toBe(1040)
    expect(plusCoinsOf([], [login, ...writing])).toBe(640)
    expect(styleCoinsOf([], [login, ...writing])).toBe(1040)
    // A pack spends writing's coins before those that buy Plus.
    expect(plusCoinsOf([], [login, ...writing, pack(150)])).toBe(640)
    expect(plusCoinsOf([], [login, ...writing, pack(500)])).toBe(540)
    // And a code's before writing's.
    expect(plusCoinsOf([], [login, ...writing, code, pack(500)])).toBe(640)
    // A style spends writing's first too.
    const rich = [...writing, ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((n) => write(`2026-11-${String(n).padStart(2, '0')}`, 500)), login]
    const style: Trade = { id: 'style:Sketch', day: '2026-11-25', sold: [], kind: 'style', spent: STYLE_PRICE, style: 'Sketch' }
    expect(plusCoinsOf([], [...rich, style])).toBe(Math.min(640, pointsOf([], [...rich, style])))
  })
})
