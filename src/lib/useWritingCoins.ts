import { useEffect, useEffectEvent } from 'react'
import { STAMPS_SYNCED } from './collection'
import { shareWords, wordsEverywhere } from './dayWords'
import { earnedSaid } from './earning'
import { readCalendar } from './goal'
import { keepOff } from './keptOff'
import type { StampMarket } from './marketActions'
import type { Notice } from './notices'

/** How long after the day's words stop moving its coins are looked at: not at every word, at a pause. */
const PAUSE = 1500

/**
 * Coins for writing (lib/earning), in the app, where the coins are: a moment
 * after today's words stop moving, and at once as Nib leaves the screen,
 * whatever they've earned and isn't kept yet is kept, and said; and whatever
 * the week's days before earned and wasn't (lib/marketActions earn). Each
 * day's words are every device's (lib/dayWords): this one's, by its calendar
 * (lib/goal), with those the others kept, or what another device's coins say
 * of them; and this one's are kept for the others. With stamps off
 * (lib/features), `saying` is false: the coins are earned all the same, and
 * counted as kept while off (lib/keptOff), but not said.
 */
export function useWritingCoins({ enabled, saying, written, today, market, say }: { enabled: boolean; saying: boolean; written: number; today: string; market: StampMarket; say: (notice: Notice) => void }) {
  const look = useEffectEvent(() => {
    if (!enabled) return
    const calendar = readCalendar()
    // Before today's first word too: the days before are the others' goals, streaks and stats as well.
    shareWords(today, written, calendar)
    if (written === 0) return
    const everywhere = wordsEverywhere(today, written, calendar)
    const { got, trades } = market.earn(everywhere(today), everywhere)
    if (!got.length) return
    if (saying) say({ text: earnedSaid(got, trades, today), coins: true })
    else keepOff({ coins: got.reduce((sum, trade) => sum + (trade.earned ?? 0), 0) })
  })
  useEffect(() => {
    if (!enabled) return
    // Hidden, Nib may not be back before the day is out: the words that came as it went, its last save's, are looked at at once.
    const timer = setTimeout(look, document.visibilityState === 'hidden' ? 0 : PAUSE)
    return () => clearTimeout(timer)
  }, [enabled, saying, written, today])
  // Quit within the pause, a step crossed would wait for the next look (Docs/audit-2026-11-25.md M5).
  // And as another device's words come, with which today may be a day of 500 after all.
  useEffect(() => {
    const hidden = () => document.visibilityState === 'hidden' && look()
    const theirs = () => look()
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener(STAMPS_SYNCED, theirs)
    return () => {
      document.removeEventListener('visibilitychange', hidden)
      window.removeEventListener(STAMPS_SYNCED, theirs)
    }
  }, [])
}
