import { useState } from 'react'

const pad = (n: number) => String(n).padStart(2, '0')
const HOURS = Array.from({ length: 24 }, (_, hour) => pad(hour))
const MINUTES = Array.from({ length: 60 }, (_, minute) => pad(minute))

/**
 * A time in the Mac app: an hour menu, 00 to 23 (the 24-hour clock, as asked
 * 13 December 2026), and a minute menu, every minute there, so one set on an
 * iPhone shows as it is. The Mac app is iPad's UIKit made for the
 * Mac, where a time field's spinning wheel (UIPickerView) isn't allowed: opened,
 * it ended Nib (build 71's crash reports). iPhone and iPad keep their wheel.
 * `optional`: a dash at the top of the hour menu, for no time at all.
 */
export function MacTime({
  defaultValue,
  onChange,
  label,
  className,
  optional = false,
}: {
  /** "HH:MM", or "" for none. */
  defaultValue: string
  onChange: (time: string) => void
  label: string
  className: string
  optional?: boolean
}) {
  const [time, setTime] = useState(defaultValue)
  const [hour = '', minute = ''] = time ? time.split(':') : []
  const pick = (next: string) => {
    setTime(next)
    onChange(next)
  }
  return (
    <span role="group" aria-label={label} className="flex min-w-0 flex-1 items-center gap-1">
      <select aria-label="Hour" value={hour} onChange={(event) => pick(event.target.value && `${event.target.value}:${minute || '00'}`)} className={className}>
        {optional && <option value="">—</option>}
        {HOURS.map((one) => (
          <option key={one} value={one}>
            {one}
          </option>
        ))}
      </select>
      <span aria-hidden>:</span>
      <select aria-label="Minute" value={minute} disabled={!hour} onChange={(event) => pick(`${hour}:${event.target.value}`)} className={className}>
        {!hour && <option value="" />}
        {MINUTES.map((one) => (
          <option key={one} value={one}>
            {one}
          </option>
        ))}
      </select>
    </span>
  )
}
