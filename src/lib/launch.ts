import { useSyncExternalStore } from 'react'
import { countLaunch } from './feedback'
import { touchApp } from './platform'

/**
 * A launch of Nib: on iPhone and iPad, Nib opened, as main.tsx counts it (lib/feedback countLaunch). The Mac app, and a
 * browser's tab, may be left open for days: there, Nib come back to after LAUNCH_AWAY_MS or more away is a new launch,
 * counted in the launches what Nib asks once goes by (the owner's word, 14 December). Away is in the background, or with
 * nothing done in Nib: a Mac's page isn't told it's in the background while the Mac sleeps or is locked, nor behind
 * another app (NibLockPlugin), so eight hours with no key, click or move in it are eight hours away too. Timed by the
 * clock: performance.now may not count the hours a Mac sleeps, and a night asleep is a night away.
 */
export const LAUNCH_AWAY_MS = 8 * 60 * 60 * 1000

/** Something done in Nib. */
const DONE = ['pointerdown', 'pointermove', 'wheel', 'keydown'] as const

let launch = 0
/** When Nib was last in use: something done in it, or its page put in the background. */
let usedAt = 0
const minding = new Set<() => void>()

/** Back after long enough away: a new launch. */
function back() {
  if (Date.now() - usedAt >= LAUNCH_AWAY_MS) {
    launch++
    countLaunch()
    for (const changed of minding) changed()
  }
  usedAt = Date.now()
}

function onVisibility() {
  if (document.visibilityState === 'hidden') usedAt = Date.now()
  else back()
}

function mind(changed: () => void) {
  if (minding.size === 0 && !touchApp) {
    usedAt = Date.now()
    document.addEventListener('visibilitychange', onVisibility)
    for (const type of DONE) window.addEventListener(type, back, { capture: true, passive: true })
  }
  minding.add(changed)
  return () => {
    minding.delete(changed)
    if (minding.size > 0) return
    document.removeEventListener('visibilitychange', onVisibility)
    for (const type of DONE) window.removeEventListener(type, back, { capture: true })
  }
}

/** Which launch this is, from 0 as Nib opens: a new one where Nib has been left running, as above. */
export const useLaunch = () => useSyncExternalStore(mind, () => launch)
