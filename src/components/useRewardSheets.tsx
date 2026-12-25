import { useDelivered, useInkwellStory } from '../lib/buddy'
import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import type { Item, Placed } from '../db/db'
import { useBirthday } from '../lib/birthday'
import { useCounted } from '../lib/counts'
import { useDailyReminder } from '../lib/dailyReminder'
import { keepOff, rareOrBetter, somethingKept, takeKeptOff, useKeptOff, type Kept } from '../lib/keptOff'
import type { useFirsts } from '../lib/firsts'
import { samePlaced } from '../lib/placed'
import { gotOf } from '../lib/market'
import { BOOK, foundIn } from '../lib/stampbook'
import { nativeApp } from '../lib/platform'
import { remindersAvailable } from '../lib/reminders'
import { WINTER, type Theme } from '../lib/theme'
import { localDay } from '../lib/time'
import type { useStamps } from '../lib/useStamps'
import type { useUnprompted } from '../lib/useUnprompted'
import { BirthdayCard, BirthdayPresent } from './BirthdayGift'
import { ChristmasCalendar } from './ChristmasCalendar'
import { ChristmasCard, ChristmasPresent } from './ChristmasGift'
import { Coin } from './Coin'
import type { Command } from './CommandPalette'
import { DailyCoins } from './DailyCoins'
import { DailyReminderOffer } from './DailyReminderOffer'
import { FirstSteps, FirstStepsDone } from './FirstSteps'
import { KeptWhileOff } from './KeptWhileOff'
import { later } from './later'
import { StampCard } from './StampPage'

// Loaded the first time each is opened, or the pack waits: opened now and then, their 100 KB or so of
// code was read at every launch (Docs/audit-2026-11-25.md). The Forge comes with the Market.
const Stampbook = later(() => import('./Stampbook').then((module) => module.Stampbook))
const Market = later(() => import('./Market').then((module) => module.Market))
const PackButton = later(() => import('./Pack').then((module) => module.PackButton))
const PackOpening = later(() => import('./Pack').then((module) => module.PackOpening))

/**
 * What's free for writing and for coming back: the stampbook, the market, the
 * coins, the pack, the calendar and the presents. The ten sheets are in the
 * order they stack in, which is App's order; the buttons wait beside the way
 * back to the library.
 */
export function useRewardSheets({ on, rewards, firsts, unprompted, everything, subscribed, stampsOnto, theme, changeTheme, writeFrom, settingsOpen }: {
  /** Stamps are on (lib/features). Off, nothing of them waits, is offered or has a way in; a stamp on the writing still opens. */
  on: boolean
  rewards: ReturnType<typeof useStamps>
  firsts: ReturnType<typeof useFirsts>
  /** What comes up without being asked for (lib/useUnprompted). */
  unprompted: ReturnType<typeof useUnprompted>
  everything: Item[]
  subscribed: boolean
  /** The note or page open, to put stamps on from the Stampbook (lib/placed). */
  stampsOnto: { label: string; stamps: Placed[]; set: (stamps: Placed[]) => void } | null
  theme: Theme
  changeTheme: (next: Theme) => void
  /** The day's prompt, as the first line of a new note. */
  writeFrom: (prompt: string) => void
  /** Settings is open: what was kept while stamps were off is said once it's closed, where the Stampbook can be seen. */
  settingsOpen: boolean
}) {
  const { coinsOpen, closeCoins, coinsWaiting, openCoins, packOpen, openPack, closePack, offeringDaily, setOfferingDaily, offerDaily } = unprompted
  const [viewingCalendar, setViewingCalendar] = useState(false)
  const [viewingStampbook, setViewingStampbook] = useState(false)
  // The market on its own, from the library's coin.
  const [viewingMarket, setViewingMarket] = useState(false)
  // How many of the book's stamps are found, for the bar's list (components/BarFeatures), where the library has stamps: once a
  // change of them, not at every key typed.
  const { received, trades } = rewards.market
  const shown = on && nativeApp
  const found = useMemo(() => (shown ? foundIn(gotOf(received, trades)).size : 0), [shown, received, trades])
  // A stamp on the writing, tapped open (components/Stampbook StampCard).
  const [lookingAt, setLookingAt] = useState<Placed | null>(null)
  // Christmas Day's present, opened and on screen.
  const [unwrapping, setUnwrapping] = useState(false)
  const birthday = useBirthday()
  // Inkwell's keepsake, kept the first time it tells its story (lib/buddy).
  const inkwell = useInkwellStory()
  // And its second, for finishing Nell's sentence at the end of it (lib/cheers).
  const delivered = useDelivered()
  const [celebrating, setCelebrating] = useState(false)
  // The daily reminder, offered once, as the first pack is put away.
  const daily = useDailyReminder(!rewards.waiting, on)
  useCounted(viewingStampbook, 'stampbook_opened')

  // Off, the day's pack and coins are kept all the same, quietly, and counted (lib/keptOff): once the App Store has
  // said whether Plus is on, for the coins, and sync and iCloud have looked, as for the cards that bring them.
  const collectQuietly = useEffectEvent(() => {
    const pack = rewards.waiting ? rewards.openPack(true) : null
    const coins = rewards.market.login ? rewards.market.collect() : null
    const got = pack ? [...pack.stamps, ...(pack.dayStamp ? [pack.dayStamp] : []), ...(pack.caughtUp ? [pack.caughtUp] : [])] : []
    if (got.length || coins) keepOff({ stamps: got.length, rare: got.filter((stamp) => rareOrBetter(stamp.rarity)).length, coins: coins ?? 0 })
  })
  const due = rewards.waiting || rewards.market.login !== null
  useEffect(() => {
    if (!on && nativeApp && unprompted.settled && due) collectQuietly()
  }, [on, unprompted.settled, due, rewards.today])
  // On again: what was kept said once, with Settings closed.
  const keptOff = useKeptOff()
  const [saying, setSaying] = useState<Kept | null>(null)
  useEffect(() => {
    if (on && nativeApp && !settingsOpen && somethingKept(keptOff)) setSaying(takeKeptOff())
  }, [on, settingsOpen, keptOff])

  return {
    sheets: (
      <>
        {viewingStampbook && (
          <Stampbook
            stamps={rewards.stamps}
            market={rewards.market}
            firstSteps={firsts.finished}
            written={everything.length ? localDay(Math.min(...everything.map((item) => item.createdAt))) : null}
            birthday={birthday.kept}
            inkwell={inkwell}
            delivered={delivered}
            onto={stampsOnto}
            onClose={() => setViewingStampbook(false)}
          />
        )}
        {viewingMarket && (
          <Market
            market={rewards.market}
            onClose={() => setViewingMarket(false)}
          />
        )}
        {lookingAt && stampsOnto && (
          <StampCard
            placed={lookingAt}
            label={stampsOnto.label}
            onTakeOff={() => stampsOnto.set(stampsOnto.stamps.filter((had) => !samePlaced(had, lookingAt)))}
            onClose={() => setLookingAt(null)}
          />
        )}
        {firsts.celebrating && firsts.finished && <FirstStepsDone day={firsts.finished} stamp={on} onClose={firsts.endCelebration} />}
        {viewingCalendar && <ChristmasCalendar stamps={rewards.stamps} onClose={() => setViewingCalendar(false)} />}
        {celebrating && birthday.kept && <BirthdayCard kept={birthday.kept} onStampbook={() => setViewingStampbook(true)} onClose={() => setCelebrating(false)} />}
        {unwrapping && <ChristmasCard stamps={rewards.stamps} wearingWinter={theme === WINTER} onWinter={() => changeTheme(WINTER)} onCalendar={() => setViewingCalendar(true)} onClose={() => setUnwrapping(false)} />}
        {coinsOpen && (
          <DailyCoins
            login={rewards.market.login}
            points={rewards.market.points}
            subscribed={subscribed}
            offered={coinsOpen === 'offered'}
            onCollect={rewards.market.collect}
            onClose={closeCoins}
          />
        )}
        {packOpen && (
          <PackOpening
            day={rewards.today}
            waiting={rewards.waiting}
            offered={packOpen === 'offered'}
            onOpen={rewards.openPack}
            onClose={(putAway) => {
              closePack()
              if (putAway && remindersAvailable && !daily.asked) offerDaily()
            }}
            onWrite={writeFrom}
            onStampbook={() => setViewingStampbook(true)}
            onCalendar={() => setViewingCalendar(true)}
            // Its code not had: put off, as if put away, not left open with nothing shown and holding back all that comes up unasked.
            onUnloaded={closePack}
          />
        )}
        {saying && <KeptWhileOff kept={saying} onStampbook={() => setViewingStampbook(true)} onClose={() => setSaying(null)} />}
        {offeringDaily && (
          <DailyReminderOffer
            onSet={async (time) => {
              await daily.change(time)
              setOfferingDaily(false)
            }}
            onDecline={() => {
              daily.decline()
              setOfferingDaily(false)
            }}
            // Unanswered: offered again as another day's pack is put away (the owner's word, 14 December).
            onClose={() => setOfferingDaily(false)}
          />
        )}
      </>
    ),
    buttons: (
      <>
        {/* With them off in Settings (lib/dailyCards), today's coins wait here to be collected, as a pack put off does. */}
        {on && nativeApp && coinsWaiting && (
          <button aria-label="Today’s coins" onClick={openCoins} className="nib-tap cursor-pointer">
            <span className="nib-pack-wait">
              <Coin size={16} />
            </span>
          </button>
        )}
        {on && nativeApp && rewards.waiting && !packOpen && (
          <PackButton day={rewards.today} onOpen={openPack} />
        )}
        {on && rewards.christmas && (
          <ChristmasPresent
            onOpen={() => {
              rewards.openChristmas()
              setUnwrapping(true)
            }}
          />
        )}
        {on && birthday.waiting && (
          <BirthdayPresent
            onOpen={() => {
              birthday.open()
              setCelebrating(true)
            }}
          />
        )}
        {firsts.showing && <FirstSteps done={firsts.done} fresh={firsts.fresh} stamp={on} onPutAway={firsts.putAway} />}
      </>
    ),
    /** Its rows in the palette. */
    commands: (): Command[] => [
      // Free, once there's a stamp to see: a pack's, or first steps' or the birthday's, which come without one.
      ...(on && nativeApp && (rewards.stamps.length || firsts.finished || birthday.kept) ? [{ id: 'stampbook', label: 'Stampbook', run: () => setViewingStampbook(true) }] : []),
      // Free, all December.
      ...(on && nativeApp && new Date().getMonth() === 11 ? [{ id: 'christmas', label: 'Christmas calendar', run: () => setViewingCalendar(true) }] : []),
    ],
    /** A stamp on the writing, tapped open. */
    lookAt: setLookingAt,
    /** The daily reminder, for Settings. */
    daily,
    /** The library's coin and its stamps. Free, in the app, where stamps are. */
    library: shown ? { points: rewards.market.points, found, of: BOOK.length, onStampbook: () => setViewingStampbook(true), onMarket: () => setViewingMarket(true) } : undefined,
  }
}
