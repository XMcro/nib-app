import { useEffect, useState, type ReactNode } from 'react'
import { touchApp } from '../lib/platform'
import { momentOf } from '../lib/time'
import { CONSENT, formatElapsed, ON_DEVICE, type Kept, type Recording, type Transcribing } from '../lib/voiceNotes'
import { Sheet } from './Sheet'

/** Before the first voice note on this device: to let everyone know (lib/voiceNotes CONSENT). */
export function VoiceConsent({ onGo, onClose }: { onGo: () => void; onClose: () => void }) {
  return (
    <Sheet label="Before you record" onClose={onClose} className="nib-pop h-fit w-[min(400px,90vw)] rounded-lg border border-line bg-paper p-4">
      <h2 className="text-[15px] font-semibold">Before you record</h2>
      <p className="mt-2 text-[14px] leading-[1.5]">{CONSENT}</p>
      <p className="mt-2 text-[12.5px] leading-[1.5] text-muted">{ON_DEVICE}</p>
      <div className="mt-4 flex justify-end gap-2">
        <button onClick={onClose} className="nib-tap min-h-9 cursor-pointer rounded-md px-3 text-[14px] text-muted hover:bg-item-hover">
          Cancel
        </button>
        <button onClick={onGo} className="nib-tap min-h-9 cursor-pointer rounded-md bg-ink px-3 text-[14px] font-medium text-paper">
          Start recording
        </button>
      </div>
    </Sheet>
  )
}

/**
 * While a voice note is recorded (lib/useVoiceNote): that it's recording, a
 * red dot and how loud, for how long; Pause or Resume, and Stop. Over the
 * middle of the bottom edge as the reading bar is, in the library and the
 * writing alike, so the writing can go on meanwhile. On a phone, above
 * Inkwell's corner and the library's round New note button, which it's as
 * wide as to reach. Over the library (components/Library, z-30) and Inkwell
 * (z-35), and under every sheet (z-50): under the library, a note started
 * there recorded with no sign of it and no Stop (found 12 December 2026).
 * With the library showing (`library`), above the library's foot, however
 * tall (Library's --nib-foot): what the foot says, and what's done there
 * with the notes selected; and on a phone above the round New, which rises
 * with the foot.
 */
export function RecordingBar({ recording, limit = null, library = false, onPause, onResume, onStop }: { recording: Recording; limit?: number | null; library?: boolean; onPause: () => void; onResume: () => void; onStop: () => void }) {
  const { elapsed, level, paused, interrupted, full } = recording
  const why = full ? 'Paused: there’s no room on this device for more. What’s recorded so far is kept.' : interrupted ? 'Paused: another app is using the microphone.' : ''
  const writing = useWriting()
  return (
    // While words are written, the keyboard and its bar lie over the foot of the screen: above them, as the count of words chosen goes (EditorStatus).
    <div
      style={writing ? { bottom: 'calc(var(--nib-above-bar, 0px) + 0.5rem)' } : undefined}
      className={`pointer-events-none fixed inset-x-0 z-40 flex flex-col items-center gap-1 ${place(library)}`}
    >
      {/* Said once, as it pauses for a call, another app or a full device, not each second. */}
      <p role="status" className={`nib-float rounded-md bg-paper px-2 py-0.5 text-[12px] text-muted ${why ? '' : 'sr-only'}`}>
        {why}
      </p>
      <div role="toolbar" aria-label="Recording a voice note" className="nib-float pointer-events-auto flex flex-wrap items-center justify-center gap-px rounded-lg border border-line bg-paper p-1 text-[12px] pointer-coarse:text-[15px]">
        <span className="flex grow basis-0 items-center gap-2 px-2">
          <span aria-hidden className={`size-2.5 rounded-full ${paused ? 'bg-faint' : 'nib-recording-dot bg-[#d93a3a]'}`} />
          <span>{paused ? 'Paused' : 'Recording'}</span>
          {/* Without Nib Plus, against the time it may run. */}
          <span className="min-w-[5ch] text-muted tabular-nums">{limit === null ? formatElapsed(elapsed) : `${formatElapsed(elapsed)} of ${formatElapsed(limit)}`}</span>
          {/* How loud, so it's plain the microphone hears. */}
          <span aria-hidden className="h-1.5 w-8 overflow-hidden rounded-full bg-line">
            <span className="block h-full rounded-full bg-muted" style={{ width: `${Math.round(Math.min(1, paused ? 0 : level) * 100)}%` }} />
          </span>
        </span>
        <span className="mx-1 h-4 w-px bg-line" />
        <Action onClick={paused ? onResume : onPause}>{paused ? 'Resume' : 'Pause'}</Action>
        <span className="mx-1 h-4 w-px bg-line" />
        <Action onClick={onStop}>Stop</Action>
      </div>
    </div>
  )
}

/**
 * Over the middle of the bottom edge, and on a phone above Inkwell's corner. Over the library, above its foot, and on a
 * phone above the round New: New's place (Library, `nib-new`), its 3.5rem and a little air.
 */
export const place = (library: boolean) =>
  library
    ? 'bottom-[calc(var(--nib-foot,2.75rem)+0.75rem+env(safe-area-inset-bottom))] phone:bottom-[calc(max(3.5rem,var(--nib-foot,0px)+15px)+3.75rem+env(safe-area-inset-bottom))]'
    : 'bottom-[calc(0.75rem+env(safe-area-inset-bottom))] phone:bottom-[calc(6.75rem+env(safe-area-inset-bottom))]'

/** Whether the writing has the focus, on an iPhone or iPad: the keyboard is up then. Text only to be read raises none. */
export function useWriting() {
  const [writing, setWriting] = useState(false)
  useEffect(() => {
    if (!touchApp) return
    const check = () => setWriting(document.activeElement?.matches('.ProseMirror[contenteditable="true"]') ?? false)
    check()
    document.addEventListener('focusin', check)
    document.addEventListener('focusout', check)
    return () => {
      document.removeEventListener('focusin', check)
      document.removeEventListener('focusout', check)
    }
  }, [])
  return writing
}

function Action({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} className="h-7 min-w-7 cursor-pointer rounded-md px-2 hover:bg-item-hover pointer-coarse:h-11 pointer-coarse:min-w-11">
      {children}
    </button>
  )
}

/** While a recording is turned into text (lib/useVoiceNote): how far, where the bar was and over the library as it was, saying so to VoiceOver. */
export function TranscribingBar({ transcribing, library = false }: { transcribing: Transcribing; library?: boolean }) {
  const { done, of, preparing } = transcribing
  const words = preparing ? 'Getting Apple’s speech model for this language…' : of > 1 ? `Turning it into text… ${done} of ${of}` : 'Turning it into text…'
  return (
    <div className={`pointer-events-none fixed inset-x-0 z-40 flex justify-center ${place(library)}`}>
      <p role="status" className="nib-float rounded-lg border border-line bg-paper px-3 py-2 text-[12px] pointer-coarse:text-[15px]">
        {words}
      </p>
    </div>
  )
}

/** A recording not made into a note when Nib last closed: offered as Nib opens. */
export function VoiceLeft({ left, onFinish, onLater }: { left: Kept; onFinish: () => void; onLater: () => void }) {
  return (
    <Sheet label="A voice note to finish" onClose={onLater} className="nib-pop h-fit w-[min(400px,90vw)] rounded-lg border border-line bg-paper p-4">
      <h2 className="text-[15px] font-semibold">A voice note to finish</h2>
      <p className="mt-1 text-[13.5px] text-muted">
        {momentOf(left.startedAt)} · {formatElapsed(left.seconds)}
      </p>
      {/* Nib closed first, it was put off, or it couldn't be made into text then. */}
      <p className="mt-2 text-[14px] leading-[1.5]">It isn’t a note yet. Nothing of it is lost.</p>
      <div className="mt-4 flex justify-end gap-2">
        <button onClick={onLater} className="nib-tap h-9 cursor-pointer rounded-md px-3 text-[14px] text-muted hover:bg-item-hover">
          Later
        </button>
        <button onClick={onFinish} className="nib-tap h-9 cursor-pointer rounded-md bg-ink px-3 text-[14px] font-medium text-paper">
          Make it a note
        </button>
      </div>
    </Sheet>
  )
}
