import { useRef } from 'react'
import { setFeature, useFeatures } from '../lib/features'
import { Switch } from './SettingsParts'
import { submissionsTurned } from './SmallMoments'
import { SMALL_ROW, SmallIcon, SmallSheet } from './SmallSheet'

/**
 * Submissions turned off at 1.21.0 (lib/features), said once to a writer who has a submission kept, at a pause
 * (lib/useUnprompted), with its switch on the card to turn it on again here (copy draft words approved 18 December).
 */
export function TrackerOff({ onClose }: { onClose: () => void }) {
  const done = useRef<HTMLButtonElement>(null)
  const row = useRef<HTMLDivElement>(null)
  const on = useFeatures().submissions
  return (
    <SmallSheet title="Submissions now starts off" picture={<SmallIcon kind="plane" />} yes={{ label: 'Done', moment: 'done', onClick: onClose, ref: done }} where="Also in Settings → Features." onClose={onClose} unasked focus={done}>
      <p className="mt-2">
        From this update the submission tracker is off until you turn it on, as To-dos and Stamps are. Every submission of yours is kept, and its follow-up reminder
        still comes.
      </p>
      <div ref={row} className={SMALL_ROW}>
        <span className="font-medium text-ink">Submissions</span>
        <Switch
          on={on}
          label="Submissions"
          onClick={() => {
            setFeature('submissions', !on)
            // Turned on, its plane flies into the bar, where its button now is.
            void submissionsTurned(row.current?.closest('[role="dialog"]') ?? null, !on)
          }}
        />
      </div>
    </SmallSheet>
  )
}
