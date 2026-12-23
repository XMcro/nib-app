import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { choose, listenForFocusSounds, mixOf, setMix, SOUNDS, SOUNDS_PLUS, useFocusChoice } from '../lib/focusSounds'
import { SOUNDS_TASTE_MS, taste as haveTasted, tasted } from '../lib/tastes'
import { FocusSoundsSheet, Speaker } from './FocusSoundsSheet'

type Row = { id: string; label: string; run: () => void; badge?: string }

/**
 * Focus sounds, with Nib Plus (lib/focusSounds): its sheet, its row in
 * Commands, and in focus mode a button that plays or pauses what's chosen,
 * or, with nothing chosen yet, opens the sheet. Nothing plays until asked.
 *
 * Without Plus, where it's sold (`taste`), a taste of them: the sheet opens
 * and they play for a minute in all (lib/tastes), once until Nib is closed.
 * Then they stop, and the sheet says so and offers Plus (`onPlus`); with the
 * sheet shut by then, `onTasted` says it.
 */
export function useFocusSounds({ features, focusMode, taste = false, onTasted, onPlus }: { features: boolean; focusMode: boolean; taste?: boolean; onTasted?: () => void; onPlus?: () => void }) {
  const choice = useFocusChoice()
  const [playing, setPlaying] = useState(false)
  const [open, setOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const any = SOUNDS.some((sound) => choice[sound].on)
  // The minute is up: kept past this hook, which a new window makes again.
  const [over, setOver] = useState(() => tasted('sounds'))
  const tasting = taste && !features && !over
  const can = features || tasting
  // Plus ended, or the taste: what was playing stopped, and not to start again by itself if Plus comes back.
  if (!can && playing) setPlaying(false)
  // Nor does it play on as the taste when Plus ends with one still to be had (the review of 16 December).
  const [had, setHad] = useState(features)
  if (had !== features) {
    setHad(features)
    if (!features && playing) setPlaying(false)
  }
  const on = can && playing && any

  useEffect(() => (can ? listenForFocusSounds() : undefined), [can])
  // The taste's minute runs only while they play.
  const left = useRef(SOUNDS_TASTE_MS)
  const ended = useEffectEvent(() => {
    haveTasted('sounds')
    setOver(true)
    // The sheet says so itself, while it's open.
    if (!open) onTasted?.()
  })
  useEffect(() => {
    if (!tasting || !on) return
    let started = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    const stop = () => {
      clearTimeout(timer)
      if (started) left.current = Math.max(0, left.current - (Date.now() - started))
      started = 0
    }
    // Off the screen they're silent (lib/focusSounds), and the minute waits: it is of what was heard.
    const run = () => {
      stop()
      if (document.visibilityState === 'hidden') return
      started = Date.now()
      timer = setTimeout(ended, left.current)
    }
    run()
    document.addEventListener('visibilitychange', run)
    return () => {
      document.removeEventListener('visibilitychange', run)
      stop()
    }
  }, [tasting, on])
  useEffect(() => {
    let live = true
    setMix(on ? mixOf(choice) : {}).then(
      () => live && setFailed(false),
      () => live && setFailed(true),
    )
    return () => {
      live = false
    }
  }, [on, choice])

  return {
    dialog: open && (features || taste) && (
      <FocusSoundsSheet
        choice={choice}
        playing={on}
        failed={failed}
        taste={features ? undefined : over ? 'over' : 'on'}
        onPlus={() => {
          setOpen(false)
          onPlus?.()
        }}
        onChoose={choose}
        onPlaying={setPlaying}
        onClose={() => setOpen(false)}
      />
    ),
    button: focusMode && features && (
      <button
        aria-label={on ? 'Pause focus sounds' : 'Play focus sounds'}
        aria-pressed={on}
        onClick={() => (any ? setPlaying(!on) : setOpen(true))}
        className={`nib-tap pointer-events-auto flex size-8 cursor-pointer items-center justify-center rounded-md hover:text-ink ${on ? 'text-ink' : 'text-muted'}`}
      >
        <Speaker on={on} />
      </button>
    ),
    /** Its row, as Plus's rows are (`plusRow`, App); while there's a taste to be had, it opens the sheet, marked as Plus's. */
    commands: (plusRow: (row: Row, reason: string) => Row[]): Row[] => {
      const row = { id: 'focus-sounds', label: 'Focus sounds…', run: () => setOpen(true) }
      return tasting ? [{ ...row, badge: 'Plus' }] : plusRow(row, SOUNDS_PLUS)
    },
  }
}
