import { useRef, useState } from 'react'
import { ReminderError } from '../lib/reminders'
import { SMALL_ALERT, SmallIcon, SmallSheet } from './SmallSheet'

/**
 * Invitations to write (lib/invitations), offered once, on their own, at a
 * pause (lib/feedback askDue): promotional notifications are asked for apart
 * from anything else (App Store guideline 4.5.4). iOS asks its own question
 * the first time, if the daily reminder hasn't already. Only its buttons answer
 * it: closed any other way, a tap outside or Escape, it's offered again at a
 * later launch (the owner's word, 14 December).
 */
export function InvitationsOffer({ onYes, onNo, onClose }: { onYes: () => Promise<void>; onNo: () => void; onClose: () => void }) {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const yes = useRef<HTMLButtonElement>(null)

  /** Whether they were turned on: its moment plays only then (components/SmallMoments). */
  async function accept() {
    setBusy(true)
    setMessage('')
    try {
      await onYes()
      return true
    } catch (error) {
      setMessage(error instanceof ReminderError ? error.message : 'Couldn’t turn them on.')
      setBusy(false)
      return false
    }
  }

  return (
    <SmallSheet
      title="A nudge now and then?"
      label="Invitations to write"
      picture={<SmallIcon kind="note" />}
      yes={{ label: 'Yes, nudge me', moment: 'nudge', onClick: accept, disabled: busy, ref: yes }}
      no={{ label: 'Not now', onClick: onNo }}
      where="It’s in Settings, under Goals, to change."
      onClose={onClose}
      unasked
      focus={yes}
    >
      <p className="mt-2">
        A short line to bring you back to the page, about your streak, your book or today’s pack, around the time you usually write. One a day at most, the daily
        reminder included, and none once you’ve written. Made on this device, and nothing leaves it.
      </p>
      {message && (
        <p role="alert" className={SMALL_ALERT}>
          {message}
        </p>
      )}
    </SmallSheet>
  )
}
