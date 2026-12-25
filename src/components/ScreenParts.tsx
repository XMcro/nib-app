import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { motion } from '../lib/motion'

/** What the tracker's screen (components/Submissions) and To-dos (components/Todos) share, made to move alike. */

/**
 * The views down the side, said as `label`, the one shown (`aria-current`) under a highlight that glides to it. On a
 * phone they're a screen of their own, gone while one is shown (`inView`).
 */
export function SideViews({ label, inView, children }: { label: string; inView: boolean; children: ReactNode }) {
  const nav = useRef<HTMLElement>(null)
  const glide = useRef<HTMLSpanElement>(null)
  const placed = useRef(false)
  useLayoutEffect(() => {
    const current = nav.current?.querySelector<HTMLElement>('[aria-current=page]')
    const highlight = glide.current
    if (!highlight) return
    if (!current) return void (highlight.style.opacity = '0')
    // Where it is at first, not glided to from nothing.
    if (!placed.current) highlight.style.transition = 'none'
    Object.assign(highlight.style, { top: `${current.offsetTop}px`, height: `${current.offsetHeight}px`, opacity: '1' })
    if (!placed.current) void highlight.offsetTop
    highlight.style.transition = ''
    placed.current = true
  })
  return (
    <nav ref={nav} aria-label={label} className={`relative w-[220px] shrink-0 overflow-y-auto border-r border-line bg-shell p-2 phone:w-full phone:border-0 phone:bg-paper ${inView ? 'phone:hidden' : ''}`}>
      <span ref={glide} data-glide aria-hidden className="nib-glide pointer-events-none absolute right-2 left-2 rounded-lg bg-item-active phone:hidden" />
      {children}
    </nav>
  )
}

/** A number that rolls to what it is: up from nothing as the screen opens, and from what it was as it changes. */
export function Roll({ value, rise }: { value: number; rise: boolean }) {
  const own = useRef<HTMLSpanElement>(null)
  const shown = useRef<number | null>(null)
  useLayoutEffect(() => {
    const element = own.current!
    const m = motion()
    const from = shown.current ?? (rise ? 0 : value)
    const put = (number: number) => {
      shown.current = number
      element.textContent = String(number)
    }
    if (!m || from === value) return put(value)
    const duration = (shown.current === null ? 700 : 400) * m
    const start = performance.now()
    let frame = 0
    const step = (now: number) => {
      const done = Math.min(1, (now - start) / duration)
      put(Math.round(from + (value - from) * (1 - (1 - done) ** 3)))
      if (done < 1) frame = requestAnimationFrame(step)
    }
    put(from)
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [value, rise])
  return <span ref={own} className="tabular-nums" />
}
