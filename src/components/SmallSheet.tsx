import { useId, useRef, type ReactNode, type RefObject } from 'react'
import { Gear } from './Gear'
import { Sheet } from './Sheet'
import { answered, type Moment } from './SmallMoments'

/** A row under the words for what the yes sets: the reminder's time, the tracker's switch. */
export const SMALL_ROW = 'mt-3.5 flex items-center justify-between gap-3 rounded-[10px] border border-line px-3 py-2 text-left text-[14px]'

/** Said under the words when the yes can't be done, as notifications turned off. */
export const SMALL_ALERT = 'mt-2.5 text-[13px] text-ink'

/**
 * The small sheets that come up on their own or at the end of something: Meet Inkwell?, Help make Nib better?, What
 * should Nib do next?, A reminder to write?, A nudge now and then?, Submissions now starts off and First steps, done
 * (the smaller screens, B, approved 19 December). A picture, the question and its words, one yes the width of the sheet
 * with Not now in quiet words under it, and where it's kept in Settings on a line of its own. Centred on a Mac or an
 * iPad; on a phone, from the bottom, where the thumb is.
 *
 * One that comes up of its own accord takes no tap on it in its first second, nor Escape or Return (Sheet's 'whole'):
 * from the bottom of a phone its yes is where a thumb was already going, as to the New pen, and a question would be
 * answered unseen (the review of 19 December; the owner's word of 14 December, not the first tap). On a screen too short
 * for its picture, a phone on its side, it goes without, unless the picture is what's given.
 *
 * Each yes has its moment, and Not now a quiet one (components/SmallMoments), the answer kept at once.
 *
 * Before 1.21.0 they were three widths and two heights, with 12-point words and buttons a finger could miss.
 */
export function SmallSheet({
  title,
  label,
  picture,
  bare = false,
  given = false,
  yes,
  no,
  where,
  onClose,
  unasked = false,
  focus,
  z = 'z-50',
  children,
}: {
  title: string
  /** What VoiceOver calls it, where that isn't its title. */
  label?: string
  picture?: ReactNode
  /** A picture with a shape of its own, as Inkwell or a stamp, on no tile. */
  bare?: boolean
  /** The picture is what's given, as the first steps' stamp: kept on a screen too short for the others'. */
  given?: boolean
  /** Its moment, played as it's said; an `onClick` that asks first (the reminder asks iOS) says whether it was done, and plays it only then. */
  yes: { label: string; moment: Moment; onClick: () => void | Promise<boolean>; disabled?: boolean; ref?: RefObject<HTMLButtonElement | null> }
  no?: { label: string; onClick: () => void }
  where?: string
  onClose: () => void
  unasked?: boolean
  focus?: RefObject<HTMLElement | null>
  z?: string
  children?: ReactNode
}) {
  const heading = useId()
  const sheet = useRef<HTMLDivElement>(null)
  // Answered no, or closed: a yes still asking (a Mac's question doesn't hold the app) plays nothing once it's done.
  const left = useRef(false)
  const leave = (then: () => void) => () => {
    left.current = true
    then()
  }
  const say = (moment: Moment, then: () => void | Promise<boolean>) => () => void (sheet.current ? answered(sheet.current, moment, then, () => left.current) : then())
  return (
    <Sheet
      ref={sheet}
      label={label}
      aria-labelledby={label ? undefined : heading}
      onClose={leave(onClose)}
      unasked={unasked && 'whole'}
      focus={focus}
      focusOnTouch
      // Centred by its margins, so on a phone on its side, shorter than it, it scrolls from its top.
      overlay={`flex justify-center overflow-y-auto overscroll-contain bg-ink/10 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] phone:px-0 phone:pb-0 ${z}`}
      className="nib-pop nib-small-sheet my-auto h-fit w-[min(400px,100%)] rounded-[18px] border border-line bg-paper px-6 pt-7 pb-3.5 text-center shadow-[0_24px_70px_rgba(10,20,40,0.14)] phone:mb-0 phone:w-full phone:rounded-t-[26px] phone:rounded-b-none phone:border-x-0 phone:border-b-0 phone:pr-[max(22px,env(safe-area-inset-right))] phone:pb-[max(1.25rem,env(safe-area-inset-bottom))] phone:pl-[max(22px,env(safe-area-inset-left))] phone:shadow-[0_-10px_40px_rgba(10,20,40,0.12)]"
    >
      <div className="mx-auto max-w-[400px]">
        {picture && <div data-picture className={`mx-auto mb-3.5 ${bare ? `w-fit ${given ? '' : 'hidden tall:block'}` : `size-14 items-center justify-center rounded-2xl bg-item-active text-ink ${given ? 'flex' : 'hidden tall:flex'}`}`}>{picture}</div>}
        <h2 id={heading} className="text-[20px] leading-[1.25] font-bold tracking-[-0.015em] phone:text-[22px]">
          {title}
        </h2>
        <div className="text-[14.5px] leading-[1.55] text-ink/80 phone:text-[15px]">{children}</div>
        <button
          ref={yes.ref}
          data-yes
          disabled={yes.disabled}
          onClick={say(yes.moment, yes.onClick)}
          className="nib-tap mt-[18px] flex h-10 w-full cursor-pointer items-center justify-center rounded-[10px] bg-ink text-[14px] font-semibold text-paper disabled:opacity-50 pointer-coarse:min-h-11 phone:h-[50px] phone:rounded-[13px] phone:text-[16px]"
        >
          {yes.label}
        </button>
        {no && (
          <button onClick={say('no', leave(no.onClick))} className="nib-tap mt-1 h-[34px] w-full cursor-pointer text-[13.5px] font-medium text-muted hover:text-ink pointer-coarse:min-h-11 phone:h-11 phone:text-[15px]">
            {no.label}
          </button>
        )}
        {where && (
          <p className="mt-2 flex items-center justify-center gap-1.5 text-[12.5px] leading-[1.4] text-muted">
            <span className="shrink-0">
              <Gear size={13} />
            </span>
            {where}
          </p>
        )}
      </div>
    </Sheet>
  )
}

const ICONS = {
  // Three bars of a count, on their line.
  bars: (
    <>
      <path data-part="bar" d="M6 20v-7" />
      <path data-part="bar" d="M12 20V6" />
      <path data-part="bar" d="M18 20v-10" />
      <path d="M3 20.5h18" opacity=".45" />
    </>
  ),
  speech: (
    <>
      <path d="M20 14.5a2 2 0 0 1-2 2H8.5L4 20.5v-14a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2z" />
      <circle data-part="dot" cx="8.5" cy="10.5" r=".6" fill="currentColor" />
      <circle data-part="dot" cx="12" cy="10.5" r=".6" fill="currentColor" />
      <circle data-part="dot" cx="15.5" cy="10.5" r=".6" fill="currentColor" />
    </>
  ),
  // Its rings unseen till it rings (components/SmallMoments).
  bell: (
    <>
      <g data-part="swing">
        <path d="M6 9a6 6 0 0 1 12 0c0 6.5 2.5 8.5 2.5 8.5h-17S6 15.5 6 9" />
        <path d="M10.2 20.5a2 2 0 0 0 3.6 0" />
      </g>
      <path data-part="ring" opacity="0" d="M3 6.5a8 8 0 0 1 2-3" />
      <path data-part="ring" opacity="0" d="M21 6.5a8 8 0 0 0-2-3" />
    </>
  ),
  note: (
    <>
      <path d="M14.5 3H6.5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8z" />
      <path d="M14.5 3v5h5M8.5 13h7M8.5 16.5h4.5" />
    </>
  ),
  // The bar's paper plane (components/SubmissionsButton).
  plane: (
    <>
      <path d="M21.5 2.5 10.6 13.4" />
      <path d="M21.5 2.5 14.6 21.5l-4-8.1-8.1-4z" />
    </>
  ),
}

/** A small sheet's picture, in the bar's line. */
export function SmallIcon({ kind }: { kind: keyof typeof ICONS }) {
  return (
    <svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {ICONS[kind]}
    </svg>
  )
}
