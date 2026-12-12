import { useState, type ReactNode } from 'react'
import { ATTACH_SECONDS, formatElapsed } from '../lib/voiceNotes'
import { Switch } from './SettingsParts'
import { Sheet } from './Sheet'

/** What becomes of the recording once its note is made. */
export type Keep = 'attach' | 'delete'

/**
 * A voice note turned into text, before it's a note (lib/useVoiceNote
 * `ready`), asked each time: lock the note or not, and the recording
 * attached to it or deleted; a copy saved first as often as asked, which
 * deletes nothing (a cancelled Save looks like a saved one, so it mustn't).
 * Attaching and locking are Nib Plus (`onPlus` without it); a locked note
 * can't hold the recording (lib/vault seals only text); nor can one too long
 * for a 25 MB attachment.
 */
export function VoiceReady({
  seconds,
  words,
  plus,
  onMake,
  onSaveCopy,
  onLater,
  onPlus,
}: {
  seconds: number
  words: number
  plus: boolean
  onMake: (choice: { lock: boolean; keep: Keep }) => void
  onSaveCopy: () => void
  onLater: () => void
  onPlus: (why: 'attach' | 'lock') => void
}) {
  const [lock, setLock] = useState(false)
  const tooLong = seconds > ATTACH_SECONDS
  const canAttach = plus && !lock && !tooLong
  const [keep, setKeep] = useState<Keep>(canAttach ? 'attach' : 'delete')
  const kept = keep === 'attach' && !canAttach ? 'delete' : keep
  const why = lock ? 'A locked note can’t hold the recording.' : tooLong ? 'Too long to attach: save a copy instead.' : null

  return (
    <Sheet label="Your voice note is ready" onClose={onLater} className="nib-pop h-fit w-[min(420px,92vw)] rounded-lg border border-line bg-paper p-4">
      <h2 className="text-[15px] font-semibold">Your voice note is ready</h2>
      <p className="mt-1 text-[13.5px] text-muted">
        {formatElapsed(seconds)} recorded, {words.toLocaleString()} words.
      </p>

      <div className="mt-4 flex items-center gap-3">
        <span className="min-w-0 flex-1 text-[14px] leading-[1.35]">
          Lock the note{!plus && <span className="ml-1.5 text-[12px] text-muted">Plus</span>}
          <span className="mt-0.5 block text-[12.5px] text-muted">Behind the vault’s passcode, as any locked note is.</span>
        </span>
        <Switch on={lock} label="Lock the note" onClick={() => (plus ? setLock(!lock) : onPlus('lock'))} />
      </div>

      <div role="radiogroup" aria-label="The recording" className="mt-4">
        <p className="mb-1.5 text-[13px] font-semibold text-muted">The recording</p>
        <Choice on={kept === 'attach'} disabled={plus && !canAttach} onPick={() => (plus ? canAttach && setKeep('attach') : onPlus('attach'))}>
          Attach it to the note{!plus && <span className="ml-1.5 text-[12px] text-muted">Plus</span>}
        </Choice>
        <Choice on={kept === 'delete'} onPick={() => setKeep('delete')}>
          Delete it
        </Choice>
        {why && <p className="mt-1 text-[12.5px] text-muted">{why}</p>}
        <button onClick={onSaveCopy} className="nib-tap mt-2 cursor-pointer text-[14px] font-medium text-accent">
          Save a copy…
        </button>
      </div>

      <div className="mt-5 flex justify-end gap-2">
        <button onClick={onLater} className="nib-tap h-9 cursor-pointer rounded-md px-3 text-[14px] text-muted hover:bg-item-hover">
          Later
        </button>
        <button onClick={() => onMake({ lock, keep: kept })} className="nib-tap h-9 cursor-pointer rounded-md bg-ink px-3 text-[14px] font-medium text-paper">
          Make the note
        </button>
      </div>
    </Sheet>
  )
}

function Choice({ on, disabled = false, onPick, children }: { on: boolean; disabled?: boolean; onPick: () => void; children: ReactNode }) {
  return (
    <button
      role="radio"
      aria-checked={on}
      aria-disabled={disabled}
      onClick={() => !disabled && onPick()}
      className={`nib-tap flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md px-1 text-left text-[14px] ${disabled ? 'text-faint' : ''}`}
    >
      <span aria-hidden className={`flex size-[18px] shrink-0 items-center justify-center rounded-full border ${on ? 'border-accent' : 'border-line'}`}>
        {on && <span className="size-2.5 rounded-full bg-accent" />}
      </span>
      <span>{children}</span>
    </button>
  )
}
