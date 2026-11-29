import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { touchApp } from '../lib/platform'

/**
 * A tile that opens out into a panel of its own, from where the tile was, and
 * folds back into it (the Market's tiles, Settings → Nib Plus's). Both ways
 * the panel moves as an empty box: squeezed in with it, what's in it was a
 * blur of words. `box` is where the panel sits once it's open, `scale` the
 * motion's (lib/motion: 0 for none). The panel takes `panelRef`, its way
 * back `back`, which is focused once it's open, and the tile the focus again
 * once it's shut. On iPhone and iPad, where VoiceOver goes with the focus,
 * the panel itself is focused instead (it takes `tabIndex={-1}`), and neither
 * it nor the tile is ringed in blue.
 */
export function useOpenOut<P>(scale: number, box: () => DOMRect | undefined) {
  const [panel, setPanel] = useState<P | null>(null)
  const tileOf = useRef<HTMLElement | null>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const back = useRef<HTMLButtonElement>(null)
  // Closed before it was whole: what's in it stays hidden.
  const closing = useRef(false)
  // Back on the tile it opened from, once the tiles can be reached again (they're inert under a panel).
  const backTo = useRef<HTMLElement | null>(null)

  /** The tile's place and size, as a transform of the open panel's. */
  const flip = () => {
    const tile = tileOf.current?.getBoundingClientRect()
    const to = box()
    if (!tile || !to || !to.width || !to.height) return null
    return `translate(${tile.left - to.left}px, ${tile.top - to.top}px) scale(${tile.width / to.width}, ${tile.height / to.height})`
  }

  function open(kind: P, tile: HTMLElement) {
    tileOf.current = tile
    setPanel(kind)
  }

  useLayoutEffect(() => {
    const p = panelRef.current
    if (!panel || !p) return
    closing.current = false
    // Its way back on a Mac, for the keyboard. On iPhone and iPad the panel itself, for VoiceOver, which goes where the focus
    // goes: the button would be ringed in blue there.
    const focusIn = () => (touchApp ? p : back.current)?.focus()
    const start = scale && typeof p.animate === 'function' ? flip() : null
    if (!start) {
      focusIn()
      return
    }
    // An empty box out of the tile, what's in it coming in once it's whole: squeezed in with it, the header was a blur.
    const parts = [...p.children] as HTMLElement[]
    for (const part of parts) part.style.visibility = 'hidden'
    p.animate([{ transform: start, borderRadius: '16px' }, { transform: 'none', borderRadius: '0px' }], { duration: 420 * scale, easing: 'cubic-bezier(.3,1.1,.4,1)' })
    // In as soon as it looks whole, 250 of its 420 ms: its ease's long tail left it empty for a fifth of a second.
    const reveal = window.setTimeout(() => {
      if (closing.current) return
      for (const part of parts) {
        part.style.visibility = ''
        part.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 * scale, easing: 'ease-out' })
      }
      // Hidden, it couldn't take the focus.
      focusIn()
    }, 250 * scale)
    return () => window.clearTimeout(reveal)
    // Only on opening: the panel's own changes shouldn't open it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel])

  useEffect(() => {
    if (panel || !backTo.current) return
    // On iPhone and iPad too, for VoiceOver, but not ringed in blue: it was tapped, not reached by a key.
    backTo.current.focus(touchApp ? { focusVisible: false } : undefined)
    backTo.current = null
  }, [panel])

  function shut() {
    const p = panelRef.current
    const done = () => {
      backTo.current = tileOf.current
      setPanel(null)
    }
    const end = p && scale && typeof p.animate === 'function' ? flip() : null
    if (!p || !end) return done()
    closing.current = true
    // An empty box, as it opened: what's in it, squeezed into the tile with it, was a blur of words.
    for (const part of p.children) (part as HTMLElement).style.visibility = 'hidden'
    // Fading as it lands, and held there till it's taken away: let go, it was whole again for a frame or two first.
    p.animate(
      [
        { transform: 'none', opacity: 1, borderRadius: '0px' },
        { opacity: 1, offset: 0.6 },
        { transform: end, opacity: 0, borderRadius: '16px' },
      ],
      { duration: 300 * scale, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' },
    ).onfinish = done
  }

  return { panel, open, shut, panelRef, back }
}
