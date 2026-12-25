import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentProps, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { onUp, up } from '../lib/holdUnder'
import { Sheet } from './Sheet'

/** Where a list drops to, from the window's top and its right edge; `pointed`, from a pointer rather than under a button. */
export type DropAt = { top: number; right: number; pointed?: boolean }

/** Under `button`, its right edge with the button's. */
export function under(button: HTMLElement): DropAt {
  const rect = button.getBoundingClientRect()
  return { top: rect.bottom + 6, right: document.documentElement.clientWidth - rect.right }
}

/** From a pointer, its left edge there: as wide as `width`, and all of it in the window. */
export const fromPointer = (event: { clientX: number; clientY: number }, width: number): DropAt => ({
  top: event.clientY,
  right: Math.max(EDGE, document.documentElement.clientWidth - event.clientX - width),
  pointed: true,
})

/** The least room between a list and the window's edge. */
const EDGE = 12

/**
 * A short list that drops from a button on a wider screen and rises from the
 * foot of a phone's: the features button's (components/BarFeatures), a note's
 * ··· menu (components/NoteMenu) and the library's sort. Its rows are buttons,
 * gone round with the arrows as well as Tab.
 *
 * Out in the body: a sheet holds everything under it inert (Sheet), and the
 * library is. In the library it was held too, out of reach, and under
 * Inkwell's corner (the review of 18 December).
 */
export function DropList({ at, label, heading, width, onClose, children }: { at: DropAt; label?: string; heading: ReactNode; width: number; onClose: () => void; children: ReactNode }) {
  const sheet = useRef<HTMLDivElement>(null)
  const headed = useId()
  // It goes for anything else that comes up, which it would otherwise cover (the review of 18 December): for another over
  // it, not for its own going and coming as React sets it up twice in development (the audit of 19 December). And for the
  // window made another width: it's where its button was. Not another height, as a phone's keyboard going down makes it.
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const told = onUp(() => up.includes(sheet) && up.at(-1) !== sheet && close.current())
    const wide = window.innerWidth
    const resized = () => window.innerWidth !== wide && close.current()
    window.addEventListener('resize', resized)
    return () => {
      told()
      window.removeEventListener('resize', resized)
    }
  }, [])
  // Taller than the room under it, it stands as much higher, all of it in the window: from a card near the foot, say.
  const [top, setTop] = useState(at.top)
  useLayoutEffect(() => {
    setTop(Math.max(EDGE, Math.min(at.top, window.innerHeight - EDGE - (sheet.current?.offsetHeight ?? 0))))
  }, [at.top, children])

  function arrows(event: KeyboardEvent) {
    const tiled = document.activeElement?.closest('.nib-tiles')
    const across = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : tiled ? across : 0
    if (!step) return
    event.preventDefault()
    // Side by side, one is left up or down from any of them, for the row under or over them all.
    const rows = [...sheet.current!.querySelectorAll<HTMLElement>('button')].filter((row) => !tiled || across || row === document.activeElement || !tiled.contains(row))
    const on = rows.indexOf(document.activeElement as HTMLElement)
    rows[on < 0 ? (step > 0 ? 0 : rows.length - 1) : (on + step + rows.length) % rows.length]?.focus()
  }

  return createPortal(
    <Sheet
      ref={sheet}
      aria-label={label}
      aria-labelledby={label ? undefined : headed}
      onClose={onClose}
      onKeyDown={arrows}
      overlay="z-50 phone:bg-ink/20"
      focusOnTouch
      style={{ '--at-top': `${top}px`, '--at-right': `${at.right}px`, '--wide': `${width}px`, ...(at.pointed ? { transformOrigin: '0 0' } : {}) } as CSSProperties}
      className="nib-features fixed top-(--at-top) right-(--at-right) max-h-[calc(100dvh-1.5rem)] w-(--wide) max-w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain rounded-lg border border-line bg-paper p-1.5 shadow-[0_18px_50px_rgba(10,20,40,0.25)] outline-none phone:inset-x-0 phone:top-auto phone:bottom-0 phone:max-h-[calc(100dvh-env(safe-area-inset-top)-0.75rem)] phone:w-auto phone:max-w-none phone:rounded-b-none phone:pt-3 phone:pr-[max(0.75rem,env(safe-area-inset-right))] phone:pb-[max(1rem,env(safe-area-inset-bottom))] phone:pl-[max(0.75rem,env(safe-area-inset-left))]"
    >
      <h2 id={headed} className="truncate px-2.5 pt-1 pb-1.5 text-[12px] font-semibold text-muted phone:text-[15px] phone:text-ink">
        {heading}
      </h2>
      {children}
    </Sheet>,
    document.body,
  )
}

/**
 * One row of it: its picture, its name with a plain line under it if it has one, and what's at its end (Plus's mark, a
 * shortcut, a tick). `i`, its place from the top, for the way they rise in on a phone (index.css .nib-features); `first`,
 * the first of a group, under a line of its own.
 */
export function DropRow({ i, icon, name, what, first = false, children, ...button }: { i: number; icon?: ReactNode; name: string; what?: string; first?: boolean } & ComponentProps<'button'>) {
  return (
    <button
      // The last soon after the first, however many there are.
      style={{ '--i': Math.min(i, 8) * 0.4 } as CSSProperties}
      className={`nib-tap flex w-full cursor-pointer items-center gap-3 rounded-md px-2.5 py-1.5 text-left hover:bg-item-hover pointer-coarse:min-h-11 ${first ? 'mt-[11px] before:absolute before:inset-x-2.5 before:-top-[6px] before:border-t before:border-line' : ''}`}
      {...button}
    >
      {icon && <span className="flex w-5 shrink-0 justify-center text-muted">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] leading-[1.35] font-medium phone:text-[15px]">{name}</span>
        {what && <span className="block text-[11.5px] leading-[1.35] text-muted phone:text-[12.5px]">{what}</span>}
      </span>
      {children}
    </button>
  )
}

/** The few most wanted, side by side over the rows: each its picture over a word, and all of its name to a screen reader. */
export const DropTiles = ({ children }: { children: ReactNode }) => <div className="nib-tiles mx-1 mb-1.5 flex gap-1.5 phone:mb-2.5 phone:gap-2">{children}</div>

export function DropTile({ icon, name, short, ...button }: { icon: ReactNode; name: string; short: string } & ComponentProps<'button'>) {
  return (
    <button
      aria-label={name}
      className="nib-tap flex min-h-14 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-md bg-item-hover px-0.5 py-1.5 text-center hover:bg-line phone:min-h-17 phone:gap-1.5 phone:rounded-lg phone:[&_svg]:size-[21px]"
      {...button}
    >
      {icon}
      <span className="text-[11px] leading-[1.25] font-medium phone:text-[12px]">{short}</span>
    </button>
  )
}
