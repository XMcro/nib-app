import { useEffect, useSyncExternalStore } from 'react'
import type { Look } from './look'
import type { Notice } from './notices'
import type { Theme } from './theme'

/**
 * A look of Nib Plus's tried on without it (the owner's word, 16 December 2026): a theme, a style, a wallpaper, an
 * accent or highlight, a font, the paragraphs or the edges. Worn until Nib is closed, or put back, and never kept:
 * it's held here and nowhere else, so nothing of it is stored with the look, synced or backed up. What is worn is
 * drawn over the writer's own look (lib/look `update`, lib/useTheme), and said in one line with the way back and the
 * way to keep it (components/TryingLine). Only Keep leads to Nib Plus.
 *
 * "Closed" is also a while away: an iPhone seldom closes an app, so a look tried on would stay for days or go in
 * minutes, as iOS chose (AWAY_MS).
 */

/** The parts of a look that can be tried on, each shown on Look's page as it's chosen. */
export type TryPart = 'style' | 'wallpaper' | 'accent' | 'highlight' | 'notesFont' | 'pagesFont' | 'paragraphs' | 'align'

/** One thing tried on: its part, what to call it in the line, and why Nib Plus opens if it's kept (copy draft §40). */
type Trial = { part: 'theme' | TryPart; name: string; reason: string }

export type Tried = { theme?: Theme; look: Partial<Pick<Look, TryPart>>; /** The last tried first. */ trials: Trial[] }

const NONE: Tried = { look: {}, trials: [] }
/** Its names and the reason, kept only so the next launch can say it went back. */
const KEY = 'nib-tried'
/** Away from Nib this long, a look tried on is put back as Nib returns. */
export const AWAY_MS = 30 * 60 * 1000

let tried: Tried = NONE
const listeners = new Set<() => void>()

function set(next: Tried) {
  tried = next.trials.length ? next : NONE
  try {
    if (tried === NONE) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, JSON.stringify({ said: triedSaid(tried), reason: tried.trials[0].reason }))
  } catch {
    // Storage off: the next launch says nothing of it.
  }
  listeners.forEach((listener) => listener())
}

/** Told of every change: the look draws again (lib/look). Answers its ending. */
export function onTried(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const readTried = () => tried
export const useTried = () => useSyncExternalStore(onTried, readTried)

/** Puts one thing on, in place of whatever was tried of the same part. */
export function tryOn(trial: Trial, what: { theme: Theme } | Partial<Pick<Look, TryPart>>) {
  const trials = [trial, ...tried.trials.filter(({ part }) => part !== trial.part)]
  set('theme' in what ? { ...tried, theme: what.theme, trials } : { ...tried, look: { ...tried.look, ...what }, trials })
}

/** These parts are no longer tried: the writer chose something of their own for them, or what they have anyway. */
export function leaveOff(parts: readonly string[]) {
  if (!tried.trials.some(({ part }) => parts.includes(part))) return
  const look = Object.fromEntries(Object.entries(tried.look).filter(([part]) => !parts.includes(part)))
  set({ theme: parts.includes('theme') ? undefined : tried.theme, look, trials: tried.trials.filter(({ part }) => !parts.includes(part)) })
}

/** Everything as it was. */
export const putBack = () => set(NONE)

/** What's tried, as the line says it: one by its name, more by how many, so the line fits a phone with its two buttons. */
export const triedSaid = ({ trials }: Tried): string => (trials.length === 1 ? trials[0].name : `${trials.length} looks`)

/** Said once a look tried on has gone back by itself: at the next launch, or as Nib comes back after a while away. */
export const wentBack = (said: string) => `You tried ${said}. Your own look is back.`

/** What the last launch left tried on, read once. */
function leftOver(): { said: string; reason: string } | null {
  try {
    const left = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { said?: unknown; reason?: unknown } | null
    localStorage.removeItem(KEY)
    return left && typeof left.said === 'string' && typeof left.reason === 'string' ? { said: left.said.slice(0, 80), reason: left.reason.slice(0, 200) } : null
  } catch {
    return null
  }
}

/**
 * The two ways a look tried on goes back by itself, each said once with the way to Nib Plus: found left from the
 * last launch, once the App Store has said there's no Plus (with Plus there is nothing to say); and on coming back
 * to Nib after AWAY_MS away.
 */
export function useTryingEnds(plus: { active: boolean; known: boolean }, setNotice: (notice: Notice) => void, askPlus: (reason: string) => void) {
  useEffect(() => {
    if (!plus.known) return
    // Not what this launch has on already, tried before the App Store said: that is still on, and the next launch's to say.
    const left = tried === NONE ? leftOver() : null
    if (left && !plus.active) setNotice({ text: wentBack(left.said), plain: true, action: { label: 'Nib Plus', run: () => askPlus(left.reason) } })
    // Once, as the App Store answers: not again as Plus comes and goes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plus.known])
  useEffect(() => {
    let hidden = 0
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return void (hidden = Date.now())
      if (!hidden || Date.now() - hidden < AWAY_MS || tried === NONE) return
      const { reason } = tried.trials[0]
      const said = triedSaid(tried)
      putBack()
      setNotice({ text: wentBack(said), plain: true, action: { label: 'Nib Plus', run: () => askPlus(reason) } })
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}
