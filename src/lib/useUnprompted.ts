import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { Sync } from '../sync'
import { saying } from './cheers'
import { keepInCloud } from './cloud'
import { useDailyCards } from './dailyCards'
import { dailyAsked } from './dailyReminder'
import { askDue, rememberOffered } from './feedback'
import { rememberCardOffered } from './yearCard'
import type { useFirsts } from './firsts'
import { nativeApp, touchApp } from './platform'
import { store } from './plus'
import { cardCame, cardLately, caretInText, quiet, twoInARow, watchTyping } from './quiet'
import { reviewAsked, reviewDue, useGoodMoment } from './review'

const clearToAsk = () => quiet() && !caretInText()

/**
 * What Nib brings up without being asked, one at a time and in this order:
 * today's coins, today's pack, first steps' card, then what Nib asks once,
 * and last, in a launch where that asked nothing, Apple's prompt for a review
 * (lib/review). The Plus offer looks for itself, at moments of its own
 * (lib/upsell), by the same idea of quiet.
 */
export function useUnprompted({
  listed,
  writing,
  sync,
  plusKnown,
  coinsDue,
  packWaiting,
  today,
  firsts,
  held,
  sealed,
}: {
  /** The library, once read. */
  listed: readonly unknown[] | undefined
  /** There's writing in it. */
  writing: boolean
  sync: Pick<Sync, 'known' | 'code' | 'status'>
  plusKnown: boolean
  coinsDue: boolean
  packWaiting: boolean
  today: string
  firsts: ReturnType<typeof useFirsts>
  /** Something is up that holds all this back: the welcome, Plus's, the Plus sheet, focus mode. */
  held: boolean
  /** The document open is locked and the vault shut, as its screen says: the review doesn't come over that. */
  sealed: boolean
}) {
  /** Open, or 'offered': come up of its own accord rather than asked for. */
  const [packOpen, setPackOpen] = useState<boolean | 'offered'>(false)
  const [coinsOpen, setCoinsOpen] = useState(false)
  // What Nib asks once (lib/feedback).
  const [asking, setAsking] = useState<'counts' | 'card' | 'feedback' | 'buddy' | 'invitations' | null>(null)
  // The daily reminder, offered once, as the first pack is put away.
  const [offeringDaily, setOfferingDaily] = useState(false)
  // Its turn, held for a pause: it would have been the third in a row.
  const [dailyDue, setDailyDue] = useState(false)
  // Off in Settings (lib/dailyCards), the day's coins and pack wait to be asked for, and hold back nothing after them.
  const cards = useDailyCards()

  // Today's pack may have been opened, and today's coins collected, on another
  // device (lib/collection), signed in to the same Apple Account (lib/cloud) or
  // with sync on: they wait for iCloud's first read and sync's first look, or a
  // few seconds of neither.
  const [cloudLooked, setCloudLooked] = useState(!nativeApp)
  useEffect(() => (nativeApp ? keepInCloud(() => setCloudLooked(true)) : undefined), [])
  const [syncLooked, setSyncLooked] = useState(false)
  // Nor waited for where sync won't look by itself: only when asked ('manual'), or another tab's to do ('elsewhere').
  const lookedNow = cloudLooked && sync.known && (!sync.code || ['synced', 'offline', 'error', 'inactive', 'manual', 'elsewhere'].includes(sync.status.state))
  useEffect(() => {
    if (syncLooked || !nativeApp) return
    if (lookedNow) return setSyncLooked(true)
    const timer = setTimeout(() => setSyncLooked(true), 5000)
    return () => clearTimeout(timer)
  }, [syncLooked, lookedNow])

  useEffect(() => watchTyping(), [])

  // How many times Nib has come back to the front, and how many of those have been looked at.
  const [fronts, setFronts] = useState(0)
  const frontsSeen = useRef(0)
  useEffect(() => {
    const back = () => document.visibilityState === 'visible' && setFronts((n) => n + 1)
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [])

  const coinsOffered = useRef<string | null>(null)
  const packOffered = useRef<string | null>(null)
  // Whether the library had writing as Nib opened: a writer from before first steps, not one just begun.
  const wroteBefore = useRef<boolean | null>(null)
  useEffect(() => {
    if (listed && wroteBefore.current === null) wroteBefore.current = writing
  }, [listed, writing])
  const askedThisLaunch = useRef(false)
  // What Nib asks once looked, and asked nothing: the review may come, after a good moment this session, as one comes.
  const [askedNothing, setAskedNothing] = useState(false)
  const moment = useGoodMoment()
  const reviewNow = useEffectEvent(() => reviewDue(Date.now()))

  const bring = useEffectEvent((next: 'coins' | 'pack' | 'daily' | 'earned' | 'firsts') => {
    // Set in Settings while it waited its turn: nothing left to offer.
    if (next === 'daily' && dailyAsked()) return setDailyDue(false)
    cardCame()
    if (next === 'daily') {
      setDailyDue(false)
      setOfferingDaily(true)
    } else if (next === 'coins') {
      coinsOffered.current = today
      setCoinsOpen(true)
    } else if (next === 'pack') {
      packOffered.current = today
      setPackOpen('offered')
    } else if (next === 'earned') firsts.celebrate()
    else firsts.grant()
  })

  // Today's coins for coming back, then today's pack, come up of their own
  // accord a moment after Nib opens, or come back on a new day, once the
  // library's here and nothing else is being asked; the coins once the App
  // Store has said whether Plus is on, for Plus's two and a half times. Put
  // off, the pack waits beside the way back to the library. And only at a
  // pause (lib/quiet). Turned off in Settings, both wait there, to be asked for.
  // First steps' card next, when the last of them has been done. A writer with
  // a library from before first steps never saw the welcome that begins them:
  // theirs is given, once, its card at a pause after the day's coins, and its
  // pack offered or opened.
  // Then what Nib asks once (lib/feedback): at most one a launch, after the day's coins and pack, a few seconds in, at a
  // pause, and not with the caret in the text. Looked at again once the Keychain has answered: something may have come up.
  // Then, if that asked nothing, the review (lib/review), after a good moment this session, as long after it: not over
  // the buddy's line, nor a locked note's screen, nor within ROW_MS of anything else that came up unasked.
  // Each started afresh as what was up goes, so the next never comes in less than a tick.
  // The library read, not the library: it's read again with every save, and each began the wait below afresh.
  const read = listed !== undefined
  useEffect(() => {
    if (!nativeApp || !read || !syncLooked || coinsOpen || packOpen || held) return
    // Seen only now: come back to while something held all this, it was taken as seen then, and the keyboard never put away.
    const back = fronts !== frontsSeen.current
    frontsSeen.current = fronts
    const next = coinsDue && cards
      ? plusKnown && coinsOffered.current !== today
        ? 'coins'
        : null
      : packWaiting && cards && packOffered.current !== today
        ? 'pack'
        : dailyDue
          ? 'daily'
          : firsts.earned
            ? 'earned'
            : !firsts.begun && wroteBefore.current
              ? 'firsts'
              : plusKnown && !askedThisLaunch.current && !asking && !offeringDaily && !firsts.celebrating
                ? 'ask'
                : askedNothing && !sealed && !offeringDaily && !firsts.celebrating && reviewNow()
                  ? 'review'
                  : null
    if (!next) return
    // Come back to the front, iOS puts the caret and the keyboard back where they were left, and with the caret in the
    // text nothing comes up: a new day's coins and pack never came. Coming back is as good as opening Nib, where they come
    // first, so the keyboard is put away for them, as it is when Nib opens.
    if (back && touchApp && (next === 'coins' || next === 'pack') && caretInText()) (document.activeElement as HTMLElement).blur()
    let live = true
    let ticks = 0
    // The pack after the day's coins is the one arrival with them: not held as a third, whatever came up before the coins.
    const arrival = next === 'pack' && coinsOffered.current === today
    const timer = setInterval(() => {
      // The review not over the buddy's line either, nor straight after anything else.
      if (next === 'ask' || next === 'review' ? ++ticks < 5 || !clearToAsk() || (next === 'review' && (saying() || cardLately())) : !quiet(arrival)) return
      clearInterval(timer)
      // Kept as asked only once it's gone to Apple: not behind Lock Nib's cover, nor with Nib away (NibStore review).
      if (next === 'review')
        return void store.review().then(
          ({ asked }) => {
            if (!asked) return
            cardCame()
            reviewAsked()
          },
          () => {},
        )
      if (next !== 'ask') return bring(next)
      void askDue().then((due) => {
        if (!live) return
        askedThisLaunch.current = true
        if (!due || !clearToAsk()) return setAskedNothing(true)
        if (due === 'feedback') void rememberOffered()
        if (due === 'card') rememberCardOffered(Date.now())
        cardCame()
        setAsking(due)
      })
    }, 700)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [read, syncLooked, plusKnown, coinsDue, packWaiting, today, firsts.begun, firsts.earned, firsts.celebrating, asking, offeringDaily, dailyDue, coinsOpen, packOpen, held, fronts, askedNothing, sealed, moment, cards])

  return {
    coinsOpen,
    /**
     * `putOff`: closed once collected by a tap outside it or Escape, "not now" for the pack after it too: it waits
     * beside the way back, as Later leaves it, offered again when that would be (the audit of 12 December).
     */
    closeCoins: (putOff?: boolean) => {
      // The pack of the day the card came up for: left up over midnight, not the new day's.
      if (putOff) packOffered.current = coinsOffered.current
      setCoinsOpen(false)
    },
    /**
     * With them off in Settings, today's coins, to be asked for beside the way back to the library: once the App Store
     * has said whether Plus is on, for its two and a half times, and sync and iCloud have looked, for the days before.
     */
    coinsWaiting: !cards && coinsDue && plusKnown && syncLooked && !coinsOpen,
    /** The App Store has said whether Plus is on, and sync and iCloud have looked: the day's coins and pack are as they'll be. */
    settled: plusKnown && syncLooked,
    openCoins: () => {
      coinsOffered.current = today
      setCoinsOpen(true)
    },
    packOpen,
    /** Asked for, from the button beside the way back to the library: not offered again today. */
    openPack: () => {
      packOffered.current = today
      setPackOpen(true)
    },
    closePack: () => setPackOpen(false),
    asking,
    endAsking: () => setAsking(null),
    offeringDaily,
    setOfferingDaily,
    /** The first pack put away: the daily reminder offered then and there, or at a pause later if that would be a third in a row. */
    offerDaily: () => {
      if (twoInARow()) return setDailyDue(true)
      cardCame()
      setOfferingDaily(true)
    },
  }
}
