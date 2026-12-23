import { useRef } from 'react'
import { markWriterTypeAsked } from '../lib/writerTypeAsked'
import { Sheet } from './Sheet'
import { WriterType } from './WriterType'

/**
 * What kind of writer this is, asked once of a writer from before Nib asked
 * (lib/writerTypeAsked), as what Nib asks once is (lib/useUnprompted): a new
 * one is asked in the welcome. Their switches are as they had them, with stamps
 * off (lib/features), so a collector is told where theirs went. Done answers it,
 * and so does a kind picked or a switch changed, kept as it's done, however it's
 * closed after, or if Nib is ended with it up; with neither, a tap outside it or
 * Escape closes it unanswered, to be asked again at a later launch (the owner's
 * word, 14 December). Settings → Features has it all. In its first second, a tap
 * anywhere on it reaches nothing, nor Escape, an arrow key or Return
 * (components/Sheet): it's large, and comes up under a finger that may be about
 * to tap what it covers.
 */
export function WriterTypeSheet({
  collector,
  onDone,
  onClose,
}: {
  /** With stamps from before: they're off now, and kept. */
  collector: boolean
  onDone: () => void
  onClose: () => void
}) {
  const answered = useRef(false)
  return (
    <Sheet
      label="How do you write?"
      onClose={() => (answered.current ? onDone() : onClose())}
      unasked="whole"
      focusOnTouch
      // Centred, and no taller than the screen between its safe edges: the usual card starts a fifth of the way down, where this one ran off the foot of a phone.
      overlay="z-50 flex items-center justify-center bg-ink/10 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]"
      className="nib-pop flex max-h-full w-[min(560px,100%)] flex-col rounded-[18px] border border-line bg-paper text-ink"
    >
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pt-6 pb-2 phone:px-5">
        <h2 className="text-[22px] leading-[1.15] font-bold tracking-[-0.02em]">How do you write?</h2>
        <p className="mt-2 mb-5 text-[14px] leading-[1.5] text-muted">
          Nib now has only what you pick. Start from a kind of writer, or leave it as you have it: every switch is yours to turn on or off, here and later in Settings → Features.
          {collector ? ' Stamps are off to begin with, and yours are kept: turn Stamps on under Keeping going to have them back.' : ''}
        </p>
        <WriterType
          onAnswer={() => {
            answered.current = true
            markWriterTypeAsked()
          }}
        />
      </div>
      <div className="flex shrink-0 justify-end px-6 py-4 phone:px-5">
        <button onClick={onDone} className="nib-tap cursor-pointer rounded-md bg-ink px-5 py-2 text-[13px] font-medium text-paper pointer-coarse:min-h-11">
          Done
        </button>
      </div>
    </Sheet>
  )
}
