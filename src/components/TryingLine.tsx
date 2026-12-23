import { putBack, triedSaid, useTried } from '../lib/trying'

/**
 * What of Nib Plus is tried on without it (lib/trying), in one line: its name, the way back, and the way to keep
 * it. Only Keep leads to Nib Plus (`onKeep`, with why); Put back asks nothing. Nothing to see with nothing tried.
 * Laid out where it's put (`className`): at the foot of Settings → Look, and over the library and the writing.
 */
export function TryingLine({ onKeep, className = '', waits = false }: { onKeep: (reason: string) => void; className?: string; /** Where a look is tried on (Look): see below. */ waits?: boolean }) {
  const tried = useTried()
  const on = tried.trials.length > 0
  if (!on && !waits) return null
  // Where it `waits`, there before anything is tried, empty and unseen: a status that arrives with its words already in it isn't read out,
  // and the first "Trying …" is the one a lock tapped has to say (the review of 16 December).
  return (
    <div
      role={on ? 'group' : undefined}
      aria-label={on ? 'A Nib Plus look, tried on' : undefined}
      className={on ? `nib-float pointer-events-auto flex w-fit max-w-full items-center gap-px rounded-lg border border-line bg-paper p-1 text-[12px] pointer-coarse:text-[14px] ${className}` : 'sr-only'}
    >
      {/* Said as it changes: a lock tapped has no other answer for VoiceOver. */}
      <span role="status" className="min-w-0 truncate px-2">
        {on && `Trying ${triedSaid(tried)}`}
      </span>
      {on && (
        <>
          <span aria-hidden className="mx-1 h-4 w-px shrink-0 bg-line" />
          <button onClick={putBack} className="nib-tap h-7 shrink-0 cursor-pointer rounded-md px-2 text-muted hover:bg-item-hover hover:text-ink pointer-coarse:h-11">
            Put back
          </button>
          <button onClick={() => onKeep(tried.trials[0].reason)} className="nib-tap h-7 shrink-0 cursor-pointer rounded-md px-2 font-medium hover:bg-item-hover pointer-coarse:h-11">
            Keep
          </button>
        </>
      )}
    </div>
  )
}
