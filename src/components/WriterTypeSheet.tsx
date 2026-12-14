import { Sheet } from './Sheet'
import { WriterType } from './WriterType'

/**
 * What kind of writer this is, asked once of a writer from before Nib asked
 * (lib/writerTypeAsked): a new one is asked in the welcome. Their switches are
 * as they had them, with stamps off (lib/features), so a collector is told
 * where theirs went. Closed any way, it isn't asked again: Settings → Features
 * has it all.
 */
export function WriterTypeSheet({ collector, onClose }: { /** With stamps from before: they're off now, and kept. */ collector: boolean; onClose: () => void }) {
  return (
    <Sheet
      label="How do you write?"
      onClose={onClose}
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
        <WriterType />
      </div>
      <div className="flex shrink-0 justify-end px-6 py-4 phone:px-5">
        <button onClick={onClose} className="nib-tap cursor-pointer rounded-md bg-ink px-5 py-2 text-[13px] font-medium text-paper pointer-coarse:min-h-11">
          Done
        </button>
      </div>
    </Sheet>
  )
}
