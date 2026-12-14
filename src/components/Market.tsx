import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useCounted } from '../lib/counts'
import { nextFill, nextSaid, writingOf } from '../lib/earning'
import { wordsEverywhere } from '../lib/dayWords'
import { readCalendar } from '../lib/goal'
import badge from '../assets/plus-badge.png'
import { coinsByDay, DAILY_PLUS, dailyOf, forgeOf, lastOne, LOGIN_WEEK, loginFor, PACKS, pickOf, PLUS_DAYS, plusCoinsOf, RARITY_PACKS, repeatsOf, REROLL, thisDay, VALUE } from '../lib/market'
import type { StampMarket } from '../lib/marketActions'
import { motion } from '../lib/motion'
import { touchApp } from '../lib/platform'
import { bookStamp } from '../lib/rewards'
import { BOOK, LUCKY, RARITIES, RARITY_INKS, RARITY_NAMES, type Rarity } from '../lib/stampbook'
import { longDay } from '../lib/time'
import { Coin } from './Coin'
import { countUp } from './countUp'
import { ForgeArea } from './ForgeArea'
import { ForgeRoom } from './ForgeRoom'
import { PackArt, PackOpening } from './Pack'
import { Sheet } from './Sheet'
import { StampArt } from './StampArt'
import { useOpenOut } from './useOpenOut'
import { WritingCoins } from './WritingCoins'

type Better = (typeof RARITY_PACKS)[number]['id']
type Odds = Partial<Record<Rarity, number>>
/** Which tile has opened out to fill the market. */
type Panel = 'writing' | 'forge' | 'sell' | 'plus' | 'code'
const PANELS: Record<Panel, string> = { writing: 'Coins for writing', forge: 'Forge', sell: 'Sell', plus: 'Nib Plus, from coins', code: 'Redeem a code' }

/** The rarities a pack gives, rarest first, as its odds have them. */
const given = (odds: Odds) => [...RARITIES].reverse().filter((rarity) => (odds[rarity] ?? 0) > 0)
const oddsSaid = (odds: Odds) => given(odds).map((rarity) => `${RARITY_NAMES[rarity].toLowerCase()} ${odds[rarity]}%`).join(', ')

/** A pack's odds as a bar, each rarity its share in its colour; said in words beside it. */
function OddsBar({ odds, className = '' }: { odds: Odds; className?: string }) {
  return (
    <span aria-hidden className={`flex h-1.5 gap-px overflow-hidden rounded-full ${className}`}>
      {given(odds).map((rarity) => (
        <span key={rarity} style={{ flex: odds[rarity], background: RARITY_INKS[rarity] }} />
      ))}
    </span>
  )
}

/** A tile of the market's grid, coming in after the one before it. */
function Tile({ i, wide = false, className = '', style, children }: { i: number; wide?: boolean; className?: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <div className={`nib-bento-in relative overflow-hidden rounded-[16px] border border-line bg-paper p-3 wrap-break-word ${wide ? 'col-span-2' : ''} ${className}`} style={{ '--i': i, ...style } as CSSProperties}>
      {children}
    </div>
  )
}

/**
 * The coins shown, counting up to the coins there are: from nothing as the
 * market opens, once its coin has landed, and from the last count after a
 * trade, whose gain rises beside them. A component of its own, so each frame
 * of the count redraws the number and not the whole market.
 */
function CoinCount({ points, scale }: { points: number; scale: number }) {
  const [shown, setShown] = useState(() => (scale ? 0 : points))
  const [gain, setGain] = useState<{ points: number; key: number } | null>(null)
  const from = useRef(scale ? 0 : points)
  const opened = useRef(false)
  const showing = useRef(scale ? 0 : points)
  useEffect(() => {
    const start = from.current
    from.current = points
    const first = !opened.current
    opened.current = true
    if (points === start) return
    if (!first && points > start) setGain((was) => ({ points: points - start, key: (was?.key ?? 0) + 1 }))
    const span = (first ? 900 : 600) * scale
    const show = (count: number) => {
      showing.current = count
      setShown(count)
    }
    if (!span) return show(points)
    const stop = countUp(start, points, span, (first ? 1100 : 0) * scale, show)
    // Cut short, by another trade or by React trying an effect twice in development: the next count
    // goes on from what's showing, and one cut short at opening is still the opening's.
    return () => {
      stop()
      from.current = showing.current
      if (first) opened.current = false
    }
  }, [points, scale])
  return (
    <>
      <span aria-hidden className="text-[32px] leading-none font-bold tracking-[-0.02em] tabular-nums">
        {shown.toLocaleString()}
      </span>
      {gain && (
        <span key={gain.key} aria-hidden className="nib-gain text-[15px] font-semibold text-accent">
          +{gain.points.toLocaleString()}
        </span>
      )}
    </>
  )
}

/**
 * The stamp market, over the Stampbook: everything at a glance, in tiles. The
 * coins, counting up as they come, with the week's coins as a line and the
 * days of the week's coins for coming back; the day's pick, a pack with better
 * odds (lib/market pickOf); another go at today's stamp; days of Nib Plus's
 * features (never sync, which is the subscription's); packs of 1, 3 or 10 and
 * those with better odds, each with its odds, so many a day; the Forge (stars
 * on stamps from their repeats, ForgeArea) and Sell (every repeat, the rarest
 * first, a copy at a time or all at once, one of each always kept); and a code
 * for coins, given out by Nib's maker (lib/codes). The Forge, Sell, Plus and
 * the code open out from their tiles to fill the market, as do the coins for
 * writing (lib/earning): today's words to the next coins, the streak, and the
 * week's challenges (WritingCoins). A pack bought, or today's stamp again,
 * opens as the day's pack does.
 */
export function Market({ market, onClose }: { market: StampMarket; onClose: () => void }) {
  const { received, trades, canReroll, subscribed, plusUntil, today, behind, points, sell: onSell, buyPack: onBuyPack, buyBetter: onBuyBetter, daily, reroll: onReroll, buyPlus: onBuyPlus, redeem: onRedeem, addStar: onAddStar } = market
  useCounted(true, 'market_opened')
  // Each of these reads every trade there's been, so they're worked out once a change of the trades, not at every
  // render: a keen collector's year of them took 88 ms a render (Docs/audit-2026-11-25.md H3).
  const forge = useMemo(() => forgeOf(received, trades), [received, trades])
  const ready = forge.filter(({ spare, need }) => spare >= need)
  // The stamp at the anvil (ForgeRoom), as it was when it was brought there.
  const [forging, setForging] = useState<(typeof forge)[number] | null>(null)
  // Coins from codes and from writing buy packs and re-rolls, not Plus (lib/market plusCoinsOf).
  const plusCoins = useMemo(() => plusCoinsOf(received, trades), [received, trades])
  const repeats = useMemo(() => repeatsOf(received, trades).sort((a, b) => RARITIES.indexOf(BOOK[b.no - 1].rarity) - RARITIES.indexOf(BOOK[a.no - 1].rarity) || a.no - b.no), [received, trades])
  const spare = repeats.reduce((sum, { spare }) => sum + spare, 0)
  const worth = repeats.reduce((sum, { no, spare }) => sum + spare * VALUE[BOOK[no - 1].rarity], 0)
  const packsLeft = daily.packs - thisDay(trades, 'pack', today)
  const rerollsLeft = daily.rerolls - thisDay(trades, 'reroll', today)
  // Today's stamp, the one of it kept, its spares sold: a re-roll would give it back.
  const todays = useMemo(() => dailyOf(received, trades).filter(([day]) => day === today).at(-1)?.[1], [received, trades, today])
  const lastOfIt = useMemo(() => todays !== undefined && lastOne(received, trades, todays, today), [received, trades, todays, today])
  const keptOne = todays !== undefined && lastOfIt
  const [opening, setOpening] = useState<{ size: number } | { better: Better } | { again: true } | null>(null)
  const [unbought, setUnbought] = useState<string | null>(null)
  const [now] = useState(() => Date.now())
  const until = plusUntil > now ? new Date(plusUntil).toLocaleString(undefined, { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : null
  // Days just bought: said with a flourish.
  const [gotPlus, setGotPlus] = useState(0)
  // Asked first, as a tap spends up to 13,000 coins: the days of Plus chosen, and selling every repeat with legendary and mythic ones among them.
  const [buying, setBuying] = useState<(typeof PLUS_DAYS)[number] | null>(null)
  const [sellingAll, setSellingAll] = useState(false)
  // A legendary or mythic repeat, sold from its row: asked first, as Sell all asks (the audit of 12 December).
  const [sellingOne, setSellingOne] = useState<number | null>(null)
  const rare = repeats.reduce((sum, { no, spare }) => sum + (['legendary', 'mythic'].includes(BOOK[no - 1].rarity) ? spare : 0), 0)
  function sellAll() {
    setSellingAll(false)
    onSell(repeats.flatMap(({ no, spare }) => Array<number>(spare).fill(no)))
  }
  // A code being typed, and what came of the last one.
  const [code, setCode] = useState('')
  const [redeemed, setRedeemed] = useState<string | null>(null)
  // A code that won't do, said so from the field, with why; not one the server couldn't be asked about (the audit of 2026-11-29).
  const [wrongCode, setWrongCode] = useState(false)
  const redeemSaid = useId()
  const [asking, setAsking] = useState(false)
  // The week's coins, a day at a time, and where the week of the day's coins for coming back has got to.
  const week = useMemo(() => coinsByDay(received, trades, today), [received, trades, today])
  const weekCoins = week.reduce((sum, n) => sum + n, 0)
  // Which day of the week it is doesn't hang on Plus, only how many coins it brings.
  const login = loginFor(trades, today, false)
  const pick = pickOf(today)
  // Each day's words on every device (lib/dayWords), as its coins are paid on them; or what the coins kept for it say.
  const [wordsOn] = useState(() => {
    const calendar = readCalendar()
    return wordsEverywhere(today, calendar[today] ?? 0, calendar)
  })
  const writing = useMemo(() => writingOf(trades, today, wordsOn), [trades, today, wordsOn])
  const challengesPaid = writing.challenges.filter(({ paid }) => paid).length

  const [scale] = useState(motion)

  // A tile opened out to fill the market, from where the tile was, and folded back to it.
  const sheet = useRef<HTMLDivElement>(null)
  const { panel, open, shut, panelRef, back } = useOpenOut<Panel>(scale, () => sheet.current?.getBoundingClientRect())

  // Focus here for the keyboard, on a Mac: on iPhone and iPad it would ring Done in blue.
  // A trade can take the button pressed with it (the last of a repeat), and a pack, once opened,
  // hand it back to a tile its points no longer buy: focus stays in the market, for Escape.
  const doneButton = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const lost = !document.activeElement || document.activeElement === document.body
    if (!touchApp && lost && !opening && !forging) dialog.current?.focus()
  }, [points, opening, asking, forging])

  // The week's coins as a line, low to high, over the tile's corner.
  const top = Math.max(1, ...week)
  const line = week.map((n, i) => `${i ? 'L' : 'M'}${(i * 118) / (week.length - 1) + 1} ${38 - (n / top) * 32}`).join(' ')
  const tap = 'nib-tap cursor-pointer text-left transition-transform duration-200 active:scale-[0.97]'
  // A tile's few stamps, small and drawn still, as on a library card (Docs/audit-2026-11-25.md M10): they move in the Forge and the Stampbook.
  const fan = (nos: number[], gold: boolean) => (
    <span aria-hidden className="relative mt-2 block h-[52px]">
      {nos.slice(0, 3).map((no, i) => (
        <span key={no} className={`absolute top-0 block ${gold ? 'drop-shadow-[0_0_5px_rgba(224,165,38,0.8)]' : ''}`} style={{ left: i * 26, transform: `rotate(${(i - 1) * 7}deg)` }}>
          <StampArt stamp={bookStamp(no, today)} width={36} still />
        </span>
      ))}
    </span>
  )
  const short = (price: number) => price - points

  return (
    <>
      <Sheet
        ref={dialog}
        label="Market"
        onClose={() => (panel ? shut() : onClose())}
        z="z-[55]"
        top="pt-[7vh]"
        focus={doneButton}
        className="nib-market relative flex h-[min(700px,86dvh)] w-[min(420px,94vw)] flex-col overflow-hidden rounded-[20px] border border-line bg-[color-mix(in_srgb,var(--color-ink)_4%,var(--color-paper))]"
      >
        <div ref={sheet} className="pointer-events-none absolute inset-0" />
        <div className="flex items-center gap-3 px-4 pt-4 pb-2">
          {/* A heading, to find the market by (the audit of 2026-11-29). */}
          <h2 className="flex-1 text-[17px] font-semibold">Market</h2>
          <button ref={doneButton} onClick={onClose} className="nib-tap cursor-pointer text-[13px] text-muted hover:text-ink">
            Done
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4" inert={panel ? true : undefined}>
          {behind && (
            <p role="status" className="mb-2.5 rounded-[14px] bg-paper px-3 py-2 text-[11.5px] leading-[1.5]">
              Your stamps and coins have been used as late as {longDay(behind)}, and this device’s date is earlier. Till that day comes here, there are no daily coins or packs, and coins can’t be spent. If you’ve crossed time zones, it won’t be long. If not, check the date and time in Settings.
            </p>
          )}
          {unbought && <p className="mb-2.5 px-1 text-[11.5px] leading-[1.5] text-muted">{unbought}</p>}
          <div className="grid grid-cols-2 gap-2.5">
            {/* The coins: the coin drops in spinning and lands with a shower of little ones, the count running up beside it. */}
            <Tile i={0} wide className="nib-points">
              <span aria-hidden className="nib-points-glint" />
              <div className="flex items-baseline justify-between text-[11.5px] font-semibold text-muted">
                <span>Coins</span>
                <span>{weekCoins > 0 ? `+${weekCoins.toLocaleString()} this week` : 'This week'}</span>
              </div>
              <div className="mt-1 flex items-center gap-2.5">
                <span aria-hidden className="relative">
                  <span className="nib-points-coin block">
                    <Coin size={34} />
                  </span>
                  {scale > 0 && (
                    <span className="pointer-events-none absolute top-1/2 left-1/2">
                      {Array.from({ length: 8 }, (_, i) => (
                        <span key={i} className="nib-coin-fly" style={{ '--a': `${i * 45 + 20}deg`, '--r': `${40 + (i % 3) * 12}px` } as CSSProperties}>
                          <Coin size={11} />
                        </span>
                      ))}
                    </span>
                  )}
                </span>
                {/* Said as it is, not each number as it counts up. */}
                <span className="sr-only" aria-live="polite">{`${points.toLocaleString()} ${points === 1 ? 'coin' : 'coins'}`}</span>
                <CoinCount points={points} scale={scale} />
              </div>
              <svg aria-hidden viewBox="0 0 120 40" className="absolute top-8 right-3 h-10 w-[120px] overflow-visible">
                <path d={`${line} L119 40 L1 40 Z`} className="fill-accent opacity-10" />
                <path d={line} pathLength={1} className="nib-spark fill-none stroke-accent" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <div className="mt-2.5 flex items-center gap-2">
                <span aria-hidden className="flex gap-1">
                  {Array.from({ length: LOGIN_WEEK }, (_, i) => (
                    <span key={i} className={`h-[5px] w-3 rounded-full ${login.step && i < login.step ? 'bg-[#e0a526]' : 'bg-line'}`} />
                  ))}
                </span>
                <span className="text-[11px] text-muted">{`Coming back: day ${login.step} of ${LOGIN_WEEK}`}</span>
              </div>
              {points < 0 && <p className="mt-1.5 text-[11px] leading-[1.45] text-muted">Below nothing: coins were spent on two devices before they caught up with each other. New coins make it up first.</p>}
            </Tile>

            {/* Coins for writing: today's words to the next coins, the streak and the week's challenges, opening out. */}
            <Tile i={1} wide className="p-0">
              <button
                aria-label={`Coins for writing: ${nextSaid(writing)}, ${writing.run ? `a ${writing.run}-day streak` : 'no streak yet'}, ${challengesPaid} of ${writing.challenges.length} of this week’s challenges done`}
                onClick={(event) => open('writing', event.currentTarget)}
                className={`${tap} block w-full p-3`}
              >
                <span className="flex justify-between text-[11.5px] font-semibold text-muted">
                  <span>Coins for writing</span>
                  {writing.today > 0 && <span className="text-accent">+{writing.today.toLocaleString()} today</span>}
                </span>
                <span className="mt-1 block text-[17px] leading-tight font-bold">{nextSaid(writing)}</span>
                <span aria-hidden className="mt-2 block h-[5px] overflow-hidden rounded-full bg-item-active">
                  <span className="block h-full rounded-full bg-accent" style={{ width: `${nextFill(writing) * 100}%` }} />
                </span>
                <span className="mt-1.5 flex justify-between text-[11px] text-muted">
                  <span>{writing.run ? `${writing.run}-day streak` : 'No streak yet'}</span>
                  <span>
                    {challengesPaid} of {writing.challenges.length} challenges
                  </span>
                </span>
              </button>
            </Tile>

            {/* The day's pick: a pack with better odds, in its own colours. The keyboard's ring on it in white, as its words
                are: the theme's ink was 1.8 to 2.9:1 on them in the light themes (the close of the audit of 2026-11-29). */}
            <Tile i={2} wide className="border-transparent text-white [--nib-ring:#fff]" style={{ background: `linear-gradient(135deg, ${pick.wrapper.from}, ${pick.wrapper.to})` }}>
              <div className="relative z-10 max-w-[64%]">
                {/* Its small words in white at full: at 75% they read under 4.5:1 on the packs' greens, blues and golds (the audit of 2026-11-29). */}
                <div className="text-[10.5px] font-semibold tracking-[0.08em] text-white uppercase">Today’s pick</div>
                <div className="mt-0.5 text-[19px] leading-tight font-extrabold">{pick.name}</div>
                <p className="mt-1 text-[11.5px] leading-[1.4] text-white">{pick.about}</p>
                <OddsBar odds={pick.odds} className="mt-2" />
                <p className="mt-1 text-[10.5px] leading-[1.35] text-white">{oddsSaid(pick.odds)}</p>
                <button
                  aria-label={`Buy today’s pick, a ${pick.name} pack, a stamp at better odds, for ${pick.price.toLocaleString()} coins`}
                  disabled={!!behind || short(pick.price) > 0 || packsLeft <= 0}
                  onClick={() => setOpening({ better: pick.id })}
                  className="nib-tap mt-2.5 cursor-pointer rounded-full bg-white px-4 py-1.5 text-[12.5px] font-bold text-[#1d1b18] transition-transform active:scale-95 disabled:cursor-default disabled:opacity-60"
                >
                  {short(pick.price) > 0 ? `${short(pick.price).toLocaleString()} more` : `Get · ${pick.price.toLocaleString()}`}
                </button>
              </div>
              <span aria-hidden className="absolute top-4 right-4 rotate-[8deg] drop-shadow-[0_10px_16px_rgba(0,0,0,0.4)]">
                <PackArt day={today} width={78} inside={1} better={pick.id} />
              </span>
            </Tile>

            {/* Today's stamp, drawn again. */}
            <Tile i={3}>
              <div className="flex justify-between text-[11.5px] font-semibold text-muted">
                <span>Today’s stamp</span>
                {canReroll && !keptOne && <span>{Math.max(0, rerollsLeft)} left</span>}
              </div>
              <div className="mt-2 flex items-center gap-2.5">
                {todays !== undefined && (
                  <span className="nib-stamp shrink-0">
                    <StampArt stamp={bookStamp(todays, today)} width={38} />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  {!canReroll || keptOne || rerollsLeft <= 0 ? (
                    <span className="block text-[11px] leading-[1.4] text-muted">{!canReroll ? 'Open today’s pack first.' : keptOne ? `The one ${BOOK[todays - 1].name} you keep stays.` : 'None left today.'}</span>
                  ) : (
                    <span className="block text-[11px] leading-[1.4] text-muted">A new draw in its place.</span>
                  )}
                </span>
              </div>
              <button
                disabled={!!behind || !canReroll || keptOne || rerollsLeft <= 0 || points < REROLL}
                onClick={() => setOpening({ again: true })}
                className="nib-tap mt-2 w-full cursor-pointer rounded-full bg-item-hover px-2.5 py-1.5 text-[12px] font-semibold text-accent transition-transform active:scale-95 disabled:cursor-default disabled:opacity-45"
              >
                {points < REROLL ? `${(REROLL - points).toLocaleString()} more` : `Re-roll · ${REROLL}`}
              </button>
            </Tile>

            {/* Days of Plus, opening out. */}
            <Tile i={4} className="p-0">
              <button aria-label="Nib Plus, from coins" onClick={(event) => open('plus', event.currentTarget)} className={`${tap} block h-full w-full p-3`}>
                <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-muted">
                  <img src={badge} alt="" className="size-4" />
                  Nib Plus
                </span>
                <span className="mt-1.5 block text-[19px] leading-tight font-bold">{subscribed ? 'Yours' : until ? 'Open' : 'from 500'}</span>
                <span className="mt-0.5 block text-[11px] leading-[1.4] text-muted">{subscribed ? 'You have Nib Plus.' : until ? `till ${until}` : 'coins a day. Not sync.'}</span>
                {gotPlus > 0 && <span key={gotPlus} className="nib-plus-got mt-1.5 inline-block rounded-full bg-accent px-2 py-px text-[10.5px] font-semibold text-paper">Yours</span>}
              </button>
            </Tile>

            {/* Packs, as many a day. */}
            <Tile i={5} wide>
              <div className="flex justify-between text-[11.5px] font-semibold text-muted">
                <span>Packs</span>
                <span>{packsLeft > 0 ? `${packsLeft} of ${daily.packs} left today` : 'None left today'}</span>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2" role="group" aria-label="Packs">
                {PACKS.map(({ size, price }) => (
                  <button
                    key={size}
                    aria-label={`Buy a pack of ${size === 1 ? '1 stamp' : `${size} stamps`} for ${price} coins`}
                    disabled={!!behind || short(price) > 0 || packsLeft <= 0}
                    onClick={() => setOpening({ size })}
                    className="nib-market-pack nib-tap flex cursor-pointer flex-col items-center rounded-[12px] px-1 py-1.5 transition-transform hover:bg-item-hover active:scale-95 disabled:cursor-default disabled:opacity-45"
                  >
                    <PackArt day={today} width={38} shine={false} inside={size} />
                    <span className="mt-1 text-[12px] font-bold text-accent">{short(price) > 0 ? `${short(price).toLocaleString()} more` : price}</span>
                    <span className="text-[10.5px] text-muted">{size === 1 ? '1 stamp' : `${size} stamps`}</span>
                  </button>
                ))}
              </div>
              <OddsBar odds={LUCKY} className="mt-2.5" />
              <p className="mt-1 text-[10.5px] leading-[1.4] text-muted">Each stamp: {oddsSaid(LUCKY)}.</p>
              {daily.packs < DAILY_PLUS.packs && (
                <p className="mt-0.5 text-[10.5px] leading-[1.4] text-muted">
                  With Nib Plus, {DAILY_PLUS.packs} packs and {DAILY_PLUS.rerolls} re-rolls a day.
                </p>
              )}
            </Tile>

            {/* A stamp each, at odds of their own, as one of the day's packs. */}
            <Tile i={6} wide>
              <div className="flex justify-between text-[11.5px] font-semibold text-muted">
                <span>Better odds</span>
                <span>a stamp each</span>
              </div>
              <ul className="mt-1" aria-label="Better odds">
                {RARITY_PACKS.map(({ id, name, price, odds }) => (
                  <li key={id} className="flex items-center gap-2.5 py-1.5">
                    <PackArt day={today} width={24} shine={false} inside={1} better={id} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12.5px] font-medium">{name}</span>
                      <OddsBar odds={odds} className="mt-1" />
                      <span className="mt-0.5 block text-[10px] leading-[1.35] text-muted">{oddsSaid(odds)}</span>
                    </span>
                    <button
                      aria-label={`Buy a ${name} pack, a stamp at better odds, for ${price.toLocaleString()} coins`}
                      disabled={!!behind || short(price) > 0 || packsLeft <= 0}
                      onClick={() => setOpening({ better: id })}
                      className="nib-tap shrink-0 cursor-pointer rounded-full bg-item-hover px-3 py-1 text-[12px] font-bold text-accent transition-transform active:scale-95 disabled:cursor-default disabled:opacity-45"
                    >
                      {short(price) > 0 ? `${short(price).toLocaleString()} more` : price.toLocaleString()}
                    </button>
                  </li>
                ))}
              </ul>
            </Tile>

            {/* The Forge and Sell, each opening out. */}
            <Tile i={7} className="p-0">
              <button aria-label={ready.length ? `Forge, ${ready.length} ready` : 'Forge, none ready'} onClick={(event) => open('forge', event.currentTarget)} className={`${tap} block h-full w-full p-3`}>
                <span className="flex justify-between text-[11.5px] font-semibold text-muted">
                  <span>Forge</span>
                  {/* A darker gold on light paper, where #c99a1e was 2.1 to 2.6:1 (the audit of 2026-11-29). */}
                  <span className="text-[#a77e08] dark:text-[#c99a1e]">★</span>
                </span>
                <span className="mt-1 block text-[19px] leading-tight font-bold">{ready.length ? `${ready.length} ready` : 'None ready'}</span>
                {fan((ready.length ? ready : forge).map(({ no }) => no), ready.length > 0)}
              </button>
            </Tile>
            <Tile i={8} className="p-0">
              <button aria-label={spare ? `Sell, ${spare === 1 ? '1 repeat' : `${spare} repeats`}, ${worth.toLocaleString()} coins` : 'Sell, no repeats'} onClick={(event) => open('sell', event.currentTarget)} className={`${tap} block h-full w-full p-3`}>
                <span className="flex justify-between text-[11.5px] font-semibold text-muted">
                  <span>Sell</span>
                  {worth > 0 && <span>+{worth.toLocaleString()}</span>}
                </span>
                <span className="mt-1 block text-[19px] leading-tight font-bold">{spare ? `${spare} ${spare === 1 ? 'repeat' : 'repeats'}` : 'No repeats'}</span>
                {fan(repeats.map(({ no }) => no), false)}
              </button>
            </Tile>

            <Tile i={9} wide className="p-0">
              <button onClick={(event) => open('code', event.currentTarget)} className={`${tap} flex w-full items-center justify-between p-3 text-[12.5px]`}>
                <span className="font-medium">A code for coins</span>
                <span className="text-accent">Redeem ›</span>
              </button>
            </Tile>
          </div>
        </div>

        {panel && (
          <div ref={panelRef} role="region" aria-label={PANELS[panel]} tabIndex={-1} className="absolute inset-0 z-10 flex origin-top-left flex-col bg-paper outline-none">
            <div className="flex items-center gap-2 border-b border-line px-3 py-3">
              <button ref={back} aria-label="Back" onClick={shut} className="nib-tap grid size-8 cursor-pointer place-items-center rounded-full bg-item-hover text-[18px] leading-none">
                ‹
              </button>
              <span className="flex-1 text-[15px] font-semibold">{PANELS[panel]}</span>
              <span className="flex items-center gap-1 text-[12.5px] font-semibold tabular-nums">
                <Coin size={16} />
                {points.toLocaleString()}
              </span>
            </div>
            <div className="nib-panel-in min-h-0 flex-1 overflow-y-auto p-4">
              {panel === 'writing' && <WritingCoins writing={writing} />}
              {panel === 'forge' && <ForgeArea all={forge} today={today} behind={!!behind} onForge={(no) => setForging(forge.find((one) => one.no === no) ?? null)} />}

              {panel === 'sell' && (
                <>
                  <div className="text-[11px] text-muted">
                    Each repeat: {RARITIES.map((rarity) => `${RARITY_NAMES[rarity].toLowerCase()} ${VALUE[rarity]}`).join(', ')}
                  </div>
                  {repeats.length ? (
                    <>
                      <button
                        disabled={sellingAll}
                        onClick={() => (rare ? setSellingAll(true) : sellAll())}
                        className="nib-tap mt-3 w-full cursor-pointer rounded-full bg-ink px-3 py-2 text-[12.5px] font-medium text-paper disabled:cursor-default disabled:opacity-45"
                      >
                        {spare === 1 ? 'Sell the one repeat' : `Sell all ${spare} repeats`} · +{worth.toLocaleString()}
                      </button>
                      {sellingAll && (
                        <div className="mt-2 flex items-center gap-2 rounded-md bg-item-hover px-2.5 py-2">
                          <span className="min-w-0 flex-1 text-[11.5px] leading-[1.45]">
                            That sells {rare === 1 ? 'a legendary or mythic stamp' : `${rare} legendary and mythic stamps`} too, keeping one of each.
                          </span>
                          <button onClick={sellAll} className="nib-tap shrink-0 cursor-pointer rounded-md bg-ink px-2.5 py-1 text-[12px] font-medium text-paper">
                            Sell all
                          </button>
                          <button onClick={() => setSellingAll(false)} className="nib-tap shrink-0 cursor-pointer text-[12px] text-muted hover:text-ink">
                            Cancel
                          </button>
                        </div>
                      )}
                      <ul className="mt-4 space-y-2" aria-label="Your repeats">
                        {repeats.map(({ no, spare }, i) => {
                          const entry = BOOK[no - 1]
                          return (
                            <li key={no} className="nib-repeat flex flex-wrap items-center gap-3" style={{ '--i': i } as CSSProperties}>
                              <span className="nib-stamp shrink-0">
                                <StampArt stamp={bookStamp(no, today)} width={34} />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[13px]">{entry.name}</span>
                                <span className="block text-[11px] text-muted">
                                  {/* Deepened towards the ink, as the pack's are, to read on light paper and dark. */}
                                  <span style={{ color: entry.rarity === 'common' ? undefined : `color-mix(in srgb, ${RARITY_INKS[entry.rarity]} 65%, var(--color-ink))` }}>{RARITY_NAMES[entry.rarity]}</span> · {spare === 1 ? '1 spare' : `${spare} spare`} · +{VALUE[entry.rarity]} each
                                </span>
                              </span>
                              <button
                                aria-label={`Sell one copy of ${entry.name} for ${VALUE[entry.rarity]} ${VALUE[entry.rarity] === 1 ? 'coin' : 'coins'}`}
                                onClick={() => (entry.rarity === 'legendary' || entry.rarity === 'mythic' ? setSellingOne(no) : onSell([no]))}
                                className="nib-tap shrink-0 cursor-pointer rounded-full border border-line px-3 py-1 text-[12px] hover:bg-item-hover"
                              >
                                Sell 1
                              </button>
                              {sellingOne === no && (
                                <div className="flex basis-full items-center gap-2 rounded-md bg-item-hover px-2.5 py-2">
                                  <span className="min-w-0 flex-1 text-[11.5px] leading-[1.45]">
                                    Sell one {entry.name}, a {RARITY_NAMES[entry.rarity].toLowerCase()} stamp, for {VALUE[entry.rarity]} coins? You keep one.
                                  </span>
                                  <button
                                    onClick={() => {
                                      setSellingOne(null)
                                      onSell([no])
                                    }}
                                    className="nib-tap shrink-0 cursor-pointer rounded-md bg-ink px-2.5 py-1 text-[12px] font-medium text-paper"
                                  >
                                    Sell
                                  </button>
                                  <button onClick={() => setSellingOne(null)} className="nib-tap shrink-0 cursor-pointer text-[12px] text-muted hover:text-ink">
                                    Cancel
                                  </button>
                                </div>
                              )}
                            </li>
                          )
                        })}
                      </ul>
                    </>
                  ) : (
                    <p className="mt-3 text-[12.5px] leading-[1.5] text-muted">No repeats to sell. Any stamp you get twice from a pack is yours to sell here.</p>
                  )}
                </>
              )}

              {panel === 'plus' && (
                <div role="group" aria-label="Nib Plus from coins">
                  {gotPlus > 0 && (
                    <span key={gotPlus} className="nib-plus-got mb-2 inline-block rounded-full bg-accent px-2 py-px text-[10.5px] font-semibold text-paper">
                      Yours till {until}
                    </span>
                  )}
                  <p className="text-[12px] leading-[1.5] text-muted">
                    {subscribed
                      ? 'You have Nib Plus already.'
                      : `${until ? `Open until ${until}; more runs on from then. ` : ''}Plus’s features here: themes, styles, goals, Open beside, compiling and more. Not sync, which is the subscription’s. Days run from when they’re bought, alongside a subscription if you start one.`}
                  </p>
                  {!subscribed && plusCoins < points && <p className="mt-1.5 text-[11.5px] leading-[1.45] text-muted">{(points - plusCoins).toLocaleString()} of your coins are from codes or from writing: they buy packs and re-rolls, not Plus.</p>}
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {PLUS_DAYS.map((length) => (
                      <button
                        key={length.days}
                        aria-label={`${length.label} of Nib Plus for ${length.price.toLocaleString()} coins`}
                        aria-pressed={buying === length}
                        disabled={!!behind || subscribed || plusCoins < length.price}
                        onClick={() => setBuying(length)}
                        className="nib-tap flex cursor-pointer flex-col items-start rounded-[14px] border border-line px-3 py-2.5 transition-transform hover:bg-item-hover active:scale-[0.97] disabled:cursor-default disabled:opacity-45"
                      >
                        <span className="text-[13px] font-semibold">{length.label}</span>
                        <span className="text-[11.5px] text-muted">{length.price.toLocaleString()} coins</span>
                      </button>
                    ))}
                  </div>
                  {buying && (
                    <div className="mt-3 flex items-center gap-2 rounded-md bg-item-hover px-2.5 py-2">
                      <span className="min-w-0 flex-1 text-[11.5px] leading-[1.45]">
                        {buying.label} of Plus’s features for {buying.price.toLocaleString()} coins?
                      </span>
                      <button
                        onClick={() => {
                          setBuying(null)
                          if (onBuyPlus(buying.days)) setGotPlus((was) => was + 1)
                        }}
                        className="nib-tap shrink-0 cursor-pointer rounded-md bg-ink px-2.5 py-1 text-[12px] font-medium text-paper"
                      >
                        Buy
                      </button>
                      <button onClick={() => setBuying(null)} className="nib-tap shrink-0 cursor-pointer text-[12px] text-muted hover:text-ink">
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              )}

              {panel === 'code' && (
                <form
                  onSubmit={async (event) => {
                    event.preventDefault()
                    if (asking) return
                    setAsking(true)
                    setRedeemed(null)
                    const result = await onRedeem(code)
                    setAsking(false)
                    if (typeof result === 'number') setCode('')
                    setWrongCode(typeof result !== 'number' && result !== 'too many' && result !== 'offline')
                    setRedeemed(
                      typeof result === 'number'
                        ? `${result.toLocaleString()} ${result === 1 ? 'coin' : 'coins'}, yours.`
                        : result === 'used'
                          ? 'You’ve used that code already.'
                          : result === 'used up'
                            ? 'That code has been used as many times as it can be.'
                            : result === 'ended'
                              ? 'That code has ended.'
                              : result === 'too many'
                                ? 'That’s as many codes as Nib takes from one connection in a day. Try again tomorrow.'
                                : result === 'offline'
                                  ? 'Nib couldn’t reach its server. Try again when you’re online.'
                                  : 'That isn’t a code Nib knows. Check it and try again.',
                    )
                  }}
                >
                  <label htmlFor="nib-coin-code" className="block text-[12px] font-medium">
                    A code for coins
                  </label>
                  <div className="mt-2 flex gap-2">
                    <input
                      id="nib-coin-code"
                      value={code}
                      onChange={(event) => {
                        setCode(event.target.value)
                        setRedeemed(null)
                        setWrongCode(false)
                      }}
                      aria-invalid={wrongCode || undefined}
                      aria-describedby={redeemed ? redeemSaid : undefined}
                      // On iPhone and iPad the keyboard shortens the market and leaves the field below it: up it comes, once the keyboard has.
                      onFocus={(event) => {
                        const field = event.currentTarget
                        if (touchApp) window.setTimeout(() => field.scrollIntoView({ block: 'center' }), 350)
                      }}
                      placeholder="NIB-XXXX-XXXX"
                      autoCapitalize="characters"
                      autoComplete="off"
                      autoCorrect="off"
                      spellCheck={false}
                      // 16 points: any smaller and iOS zooms the page in to type.
                      className="min-w-0 flex-1 rounded-md border border-line bg-paper px-2.5 py-1 text-[16px] tracking-wide uppercase outline-none placeholder:text-muted focus:border-muted"
                    />
                    <button type="submit" disabled={!code.trim() || asking} className="nib-tap shrink-0 cursor-pointer rounded-md bg-ink px-3 py-1.5 text-[12.5px] font-medium text-paper disabled:cursor-default disabled:opacity-45">
                      {asking ? 'Redeeming…' : 'Redeem'}
                    </button>
                  </div>
                  {redeemed && (
                    <p id={redeemSaid} role="status" className="mt-1.5 text-[11.5px] text-muted">
                      {redeemed}
                    </p>
                  )}
                </form>
              )}
            </div>
          </div>
        )}
      </Sheet>
      {/* One room from stamp to stamp: each star's forge starts afresh inside it (ForgeRoom). */}
      {forging && (
        <ForgeRoom row={forging} points={points} today={today} others={ready} onForge={() => onAddStar(forging.no)} onPick={setForging} onClose={() => setForging(null)} />
      )}
      {opening && (
        <PackOpening
          day={today}
          bought={'size' in opening ? opening.size : 'better' in opening ? 1 : undefined}
          better={'better' in opening ? opening.better : undefined}
          again={'again' in opening}
          onOpen={() => {
            const pack = 'size' in opening ? onBuyPack(opening.size) : 'better' in opening ? onBuyBetter(opening.better) : onReroll()
            // Spent meanwhile, in another window or on another device, or the day's run out: said, not just closed.
            if (!pack) setUnbought('again' in opening ? 'Today’s stamp couldn’t be drawn again: the coins or today’s re-rolls have gone meanwhile.' : 'That pack couldn’t be bought: the coins or today’s packs have gone meanwhile.')
            return pack
          }}
          onClose={() => setOpening(null)}
        />
      )}
    </>
  )
}
