import { useRef, useState } from 'react'
import { DEFAULT_TIME } from '../lib/dailyReminder'
import { macApp } from '../lib/platform'
import { ReminderError } from '../lib/reminders'
import { MacTime } from './MacTime'
import { SMALL_ALERT, SMALL_ROW, SmallIcon, SmallSheet } from './SmallSheet'

/**
 * The daily reminder (lib/dailyReminder), offered once, as the first stamp's
 * card closes: by then the writer knows what it would be for. iOS asks its
 * own question the first time it's set. Only its buttons answer it: closed
 * by a tap outside or Escape (`onClose`), it's offered again later.
 */
export function DailyReminderOffer({ onSet, onDecline, onClose }: { onSet: (time: string) => Promise<void>; onDecline: () => void; onClose: () => void }) {
  const [time, setTime] = useState(DEFAULT_TIME)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const remind = useRef<HTMLButtonElement>(null)

  /** Whether it was set: its moment plays only then (components/SmallMoments). */
  async function set() {
    setBusy(true)
    setMessage('')
    try {
      await onSet(time)
      return true
    } catch (error) {
      setMessage(error instanceof ReminderError ? error.message : 'Couldn’t set the reminder.')
      setBusy(false)
      return false
    }
  }

  return (
    <SmallSheet
      title="A reminder to write?"
      label="A reminder to write"
      picture={<SmallIcon kind="bell" />}
      yes={{ label: 'Remind me', moment: 'reminder', onClick: set, disabled: busy || !time, ref: remind }}
      no={{ label: 'Not now', onClick: onDecline }}
      where="It’s in Settings, under Goals, to change."
      onClose={onClose}
      unasked
      focus={remind}
    >
      <p className="mt-2">A notification at this time on each day your pack is still waiting, so a day’s stamps don’t slip by. On this device only.</p>
      <label data-row className={SMALL_ROW}>
        <span className="font-medium text-ink">Each day at</span>
        {/* The Mac's wheel isn't allowed there and ended Nib (components/MacTime). */}
        {macApp ? (
          <MacTime defaultValue={time} onChange={setTime} label="Remind me at" className="bg-transparent text-right text-[14px] font-semibold text-ink outline-none" />
        ) : (
          <input
            type="time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
            aria-label="Remind me at"
            className="bg-transparent text-right text-[14px] font-semibold text-ink outline-none pointer-coarse:text-[16px]"
          />
        )}
      </label>
      {message && (
        <p role="alert" className={SMALL_ALERT}>
          {message}
        </p>
      )}
    </SmallSheet>
  )
}
