import { useEffect, useId, useState } from 'react'
import { type DailyReminder, DEFAULT_TIME } from '../lib/dailyReminder'
import { invitationsHere } from '../lib/invitationSwitch'
import { calendarEverywhere } from '../lib/dayWords'
import { CALENDAR_DAYS, readCalendar } from '../lib/goal'
import { localDay } from '../lib/time'
import { ReminderError } from '../lib/reminders'
import { download, SaveRefused } from '../lib/download'
import { macApp } from '../lib/platform'
import { MacTime } from './MacTime'
import { hourOf, readFolders, readHours, summarize, type Summary } from '../lib/writingStats'
import { cardDue } from '../lib/yearCard'
import { Sheet } from './Sheet'
import { type Card, cardTitle, drawCard } from './yearCard'

const WEEKS = CALENDAR_DAYS / 7
/** The books and folders listed, most words first. */
const BOOKS_SHOWN = 5

const wordsOf = (words: number) => `${words.toLocaleString()} word${words === 1 ? '' : 's'}`
const daysOf = (days: number) => `${days.toLocaleString()} ${days === 1 ? 'day' : 'days'}`
const dayOf = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

/**
 * The daily goal and the daily reminder, free, and with Nib Plus a calendar
 * of words written each day for the last 26 weeks on every device (lib/dayWords),
 * a week to a column, Sunday at the top; and under it the year's stats
 * (lib/writingStats): its days every device's, its books, folders and hours
 * this device's, which is all that's known of them.
 */
/** Why Nib Plus opened, from Words each day, and your year’s stats. */
export const CALENDAR_PLUS = 'A calendar of your words each day, and your year’s stats, are part of Nib Plus.'

export function Goals({
  goal,
  onGoalChange,
  daily,
  stamps,
  counted = true,
  plus,
  onOpenBilling,
}: {
  goal: number
  onGoalChange: (goal: number) => void
  /** Where notifications can ring: the app. */
  daily?: Pick<DailyReminder, 'time' | 'change' | 'invitations' | 'changeInvitations'>
  /** Stamps are on (lib/features): off, there's no pack for the daily reminder to ring for, nor for an invitation to name. */
  stamps: boolean
  /** The daily goal is on (lib/features): off, there's no goal to set here, nor the year's words to look over. */
  counted?: boolean
  plus: boolean
  onOpenBilling: () => void
  /** Not used: Settings' bar is the way back. */
  onBack?: () => void
}) {
  // Read once on opening: nothing is written while the writer is in here.
  const [calendar] = useState(() => calendarEverywhere(readCalendar()))
  const [stats] = useState(() => summarize(calendar, readFolders(), readHours(), Date.now()))
  const today = new Date()
  const first = new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay() - (WEEKS - 1) * 7)
  const days: { label: string; words: number }[] = []
  for (const date = new Date(first); date <= today; date.setDate(date.getDate() + 1)) {
    const words = calendar[localDay(date.getTime())] ?? 0
    const day = date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
    days.push({ label: `${day}: ${words.toLocaleString()} word${words === 1 ? '' : 's'}`, words })
  }
  const most = Math.max(0, ...days.map((day) => day.words))
  const total = days.reduce((sum, day) => sum + day.words, 0)
  const written = days.filter((day) => day.words > 0).length
  const summary = total
    ? `${total.toLocaleString()} word${total === 1 ? '' : 's'} on ${written} ${written === 1 ? 'day' : 'days'} in the last 26 weeks`
    : 'Nothing written in the last 26 weeks yet'

  return (
    <div>

      {/* Free: the year's card, in December, once there's a word to put on it. */}
      {counted && cardDue(Date.now()) && stats.total > 0 && <YearCard sums={stats} calendar={calendar} />}

      {/* Empty means no goal. */}
      {counted && <label className="mt-3 flex w-full items-center gap-2 rounded-lg border border-line px-3 py-2.5">
        <span className="flex-1 text-[14px] font-medium whitespace-nowrap">Daily goal</span>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          step={50}
          value={goal || ''}
          placeholder="Off"
          onChange={(event) => onGoalChange(Number(event.target.value))}
          aria-label="Daily goal, in words"
          className="w-12 min-w-0 bg-transparent text-right text-[13px] outline-none placeholder:text-muted pointer-coarse:text-[16px]"
        />
        {goal > 0 && <span className="text-[13px] text-muted">words</span>}
      </label>}
      {daily && stamps && <DailyRow daily={daily} />}
      {daily && invitationsHere && <InvitationsRow daily={daily} stamps={stamps} />}

      {!counted ? null : !plus ? (
        <button
          onClick={onOpenBilling}
          className="nib-tap mt-3 flex w-full cursor-pointer items-center justify-between gap-2 text-left text-[13px] text-muted hover:text-ink"
        >
          <span>Words each day, and your year’s stats</span>
          <span>Plus ›</span>
        </button>
      ) : (
        <>
          <div className="mt-3 text-[13px] text-muted">Words each day</div>
          <div
            role="img"
            aria-label={summary}
            className="mt-1.5 grid grid-flow-col grid-rows-7 gap-[2px]"
            style={{ gridTemplateColumns: `repeat(${WEEKS}, minmax(0, 1fr))` }}
          >
            {days.map((day) => (
              <span
                key={day.label}
                title={day.label}
                className="aspect-square rounded-[1px] bg-ink"
                // Shaded against the writer's own best day, so a quiet writer's
                // calendar isn't all pale. An empty day is a faint outline of one.
                style={{ opacity: day.words ? 0.25 + (0.75 * day.words) / most : 0.07 }}
              />
            ))}
          </div>
          <p className="mt-1.5 text-[13px] leading-[1.5] text-muted">
            {summary}. From all your devices.
          </p>
          <Stats sums={stats} />
        </>
      )}
    </div>
  )
}

/**
 * The year's card, offered once a year in December without being asked
 * (lib/feedback askDue): drawn as it comes up, as the picture is the offer.
 * It's in Goals all month. Answered by its own buttons, Not now and Share… or
 * Save…: closed any other way, a tap outside or Escape, it's offered again at a
 * later launch (the owner's word, 14 December).
 */
export function YearCardOffer({ onAnswer, onDone }: { onAnswer: (came: number) => void; onDone: () => void }) {
  // Answered as of when it came up: after midnight on New Year's Eve, it's the year it was offered in that's kept.
  const [came] = useState(Date.now)
  const [calendar] = useState(() => calendarEverywhere(readCalendar()))
  const [sums] = useState(() => summarize(calendar, readFolders(), readHours(), Date.now()))
  const heading = useId()
  return (
    <Sheet aria-labelledby={heading} onClose={onDone} unasked z="z-[57]" top="pt-[6vh]" focusOnTouch className="nib-pop h-fit w-[min(380px,90vw)] rounded-lg border border-line bg-paper p-4">
      {/* Not the card's own title, which is just below. */}
      <h2 id={heading} className="text-[14px] font-medium">
        Your {sums.year}, as a card
      </h2>
      <p className="mt-2 text-[14px] leading-[1.5] text-muted">Made from what you wrote on all your devices, to save or share. You’ll find it in Settings, under Goals, all December.</p>
      <YearCard
        sums={sums}
        calendar={calendar}
        onHand={() => onAnswer(came)}
        onClose={() => {
          onAnswer(came)
          onDone()
        }}
      />
    </Sheet>
  )
}

/**
 * The year's card (components/yearCard): drawn when asked for, shown, then
 * saved on the Mac or shared on iPhone and iPad. `onClose`: offered, drawn
 * at once, and closing closes the offer. `onHand`: saved or shared, from the offer.
 */
function YearCard({ sums, calendar, onClose, onHand }: { sums: Summary; calendar: Record<string, number>; onClose?: () => void; onHand?: () => void }) {
  const [card, setCard] = useState<Card | null>(null)
  const [message, setMessage] = useState('')
  const title = cardTitle(calendar, sums.year)
  // Drawn once on coming up: what it's drawn from is read once too.
  useEffect(() => {
    if (onClose) void show()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- drawn once, as it comes up
  }, [])

  async function show() {
    setMessage('')
    try {
      setCard(await drawCard(sums, calendar, Date.now()))
    } catch {
      setMessage('Couldn’t make the card.')
    }
  }

  async function hand(made: Card) {
    onHand?.()
    setMessage('')
    try {
      await download(made.png, `${made.title} ${sums.year}.png`, 'image/png')
    } catch (error) {
      setMessage(error instanceof SaveRefused ? 'That folder wouldn’t take the card. Try another, such as Downloads.' : 'Couldn’t save the card.')
    }
  }

  return (
    <div className="mt-3">
      {!card && onClose ? (
        // The card's own shape, till it's drawn.
        !message && <div className="aspect-[4/5] w-full rounded-md border border-line" />
      ) : !card ? (
        <button
          onClick={() => void show()}
          className="nib-tap flex w-full cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-2.5 text-left hover:bg-item-hover"
        >
          <span className="flex-1">
            <span className="block text-[14px] font-medium">{title}</span>
            <span className="block text-[13px] leading-[1.4] text-muted">Your {sums.year}, as a card to save or share.</span>
          </span>
          <span className="text-[13px] text-muted">›</span>
        </button>
      ) : (
        <>
          <img src={card.src} alt={card.alt} className="w-full rounded-md border border-line" />
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <button onClick={onClose ?? (() => setCard(null))} className="nib-tap cursor-pointer text-[13px] text-muted hover:text-ink">
              {onClose ? 'Not now' : 'Close'}
            </button>
            <button
              onClick={() => void hand(card)}
              className="nib-tap cursor-pointer rounded-md bg-ink px-2.5 py-1 text-[13px] font-medium text-paper"
            >
              {macApp ? 'Save…' : 'Share…'}
            </button>
          </div>
        </>
      )}
      {message && (
        <p role="alert" className="mt-1.5 text-[13px] leading-[1.4] text-ink">
          {message}
        </p>
      )}
      {/* Offered and not drawn, it can still be answered: with no button it came back every launch, holding back the rest. */}
      {!card && onClose && message && (
        <button onClick={onClose} className="nib-tap mt-1.5 cursor-pointer text-[13px] text-muted hover:text-ink">
          Not now
        </button>
      )}
    </div>
  )
}

/** The year so far, Nib Plus: what it adds up to, its best day and runs, its busiest hour, and where the words went. */
function Stats({ sums }: { sums: Summary }) {
  if (sums.total === 0) return <p className="mt-3 text-[13px] leading-[1.5] text-muted">Nothing written in {sums.year} yet.</p>
  const { best, busiestHour } = sums
  const rows = (
    [
      ['This week', wordsOf(sums.thisWeek)],
      ['This month', wordsOf(sums.thisMonth)],
      [`${sums.year} so far`, `${wordsOf(sums.total)} on ${daysOf(sums.days)}`],
      best && ['Best day', `${dayOf(best.day)}: ${wordsOf(best.words)}`],
      ['Longest run', daysOf(sums.longestRun)],
      sums.currentRun > 0 && ['Run going now', daysOf(sums.currentRun)],
      busiestHour !== undefined && ['Busiest hour', `${hourOf(busiestHour)} to ${hourOf((busiestHour + 1) % 24)}`],
    ] as const
  ).filter((row) => !!row)
  const books = sums.books.slice(0, BOOKS_SHOWN)
  return (
    <>
      <div className="mt-3 text-[13px] text-muted">Your year</div>
      <dl className="mt-1.5 rounded-md border border-line px-2 py-1">
        {rows.map(([name, value]) => (
          <div key={name} className="flex items-baseline justify-between gap-2 py-0.5 text-[13px]">
            <dt className="text-muted">{name}</dt>
            <dd className="text-right tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {books.length > 0 && (
        <>
          <div className="mt-3 text-[13px] text-muted">Books and folders</div>
          <dl className="mt-1.5 rounded-md border border-line px-2 py-1">
            {books.map(({ name, words }) => (
              <div key={name} className="flex items-baseline justify-between gap-2 py-0.5 text-[13px]">
                <dt className={`min-w-0 truncate ${name ? '' : 'text-muted'}`}>{name || 'In no folder'}</dt>
                <dd className="shrink-0 text-right tabular-nums">{wordsOf(words)}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      <p className="mt-1.5 text-[13px] leading-[1.5] text-muted">
        Words from all your devices. Books, folders and hours from this one, counted from this update on.
      </p>
    </>
  )
}

/** Invitations to write (lib/invitations, free): on or off. Their time is the daily reminder's when that's on. */
function InvitationsRow({ daily, stamps }: { daily: Pick<DailyReminder, 'invitations' | 'changeInvitations'>; stamps: boolean }) {
  const [message, setMessage] = useState('')
  const on = daily.invitations

  async function change(next: boolean) {
    setMessage('')
    try {
      await daily.changeInvitations(next)
    } catch (error) {
      setMessage(error instanceof ReminderError ? error.message : 'Couldn’t turn them on.')
    }
  }

  return (
    <div className="mt-1.5 rounded-lg border border-line px-3 py-2.5">
      <div className="flex items-center gap-2">
        <span className="flex-1">
          <span className="block text-[14px] font-medium">Invitations to write</span>
          <span className="block text-[13px] leading-[1.4] text-muted">
            {stamps
              ? 'A short line to bring you back: your streak, your book, today’s pack. One a day at most, the reminder included, and none once you’ve written. On this device only.'
              : 'A short line to bring you back: your streak, your book. One a day at most, and none once you’ve written. On this device only.'}
          </span>
        </span>
        <button
          role="switch"
          aria-checked={on}
          aria-label="Invitations to write"
          onClick={() => void change(!on)}
          // Off, ringed in the muted colour, as Settings' switches are (SettingsParts Switch): the line is 1.2:1 on the paper (the close of the audit of 2026-11-29).
          className={`nib-tap relative h-[18px] w-[30px] shrink-0 cursor-pointer rounded-full transition-colors ${on ? 'bg-ink' : 'bg-line inset-ring inset-ring-muted'}`}
        >
          <span
            aria-hidden
            className={`absolute top-[2px] left-0 size-[14px] rounded-full bg-paper transition-transform ${on ? 'translate-x-[14px]' : 'translate-x-[2px]'}`}
          />
        </button>
      </div>
      {message && (
        <p role="alert" className="mt-1.5 text-[13px] leading-[1.4] text-ink">
          {message}
        </p>
      )}
    </div>
  )
}

/** The daily reminder (lib/dailyReminder): on or off, and when. */
function DailyRow({ daily }: { daily: Pick<DailyReminder, 'time' | 'change'> }) {
  // The time it would ring, kept while it's off, for when it's on again.
  const [time, setTime] = useState(daily.time ?? DEFAULT_TIME)
  const [message, setMessage] = useState('')
  const on = daily.time !== null

  async function change(next: string | null) {
    setMessage('')
    try {
      await daily.change(next)
    } catch (error) {
      setMessage(error instanceof ReminderError ? error.message : 'Couldn’t set the reminder.')
    }
  }

  return (
    <div className="mt-1.5 rounded-lg border border-line px-3 py-2.5">
      <div className="flex items-center gap-2">
        <span className="flex-1">
          <span className="block text-[14px] font-medium">Daily reminder</span>
          <span className="block text-[13px] leading-[1.4] text-muted">On each day your pack is still waiting. On this device only.</span>
        </span>
        <button
          role="switch"
          aria-checked={on}
          aria-label="Daily reminder"
          onClick={() => void change(on ? null : time)}
          // Off, ringed as the one for invitations is.
          className={`nib-tap relative h-[18px] w-[30px] shrink-0 cursor-pointer rounded-full transition-colors ${on ? 'bg-ink' : 'bg-line inset-ring inset-ring-muted'}`}
        >
          <span
            aria-hidden
            className={`absolute top-[2px] left-0 size-[14px] rounded-full bg-paper transition-transform ${on ? 'translate-x-[14px]' : 'translate-x-[2px]'}`}
          />
        </button>
      </div>
      {on && (
        <label className="mt-1.5 flex items-center justify-between gap-2 text-[13px] text-muted">
          <span>At</span>
          {/* The Mac's wheel isn't allowed there and ended Nib (components/MacTime). */}
          {macApp ? (
            <MacTime
              defaultValue={time}
              onChange={(next) => {
                setTime(next)
                void change(next)
              }}
              label="Daily reminder at"
              className="bg-transparent text-right text-[13px] text-ink outline-none"
            />
          ) : (
            <input
              type="time"
              value={time}
              onChange={(event) => {
                setTime(event.target.value)
                if (event.target.value) void change(event.target.value)
              }}
              aria-label="Daily reminder at"
              className="bg-transparent text-right text-[13px] text-ink outline-none pointer-coarse:text-[16px]"
            />
          )}
        </label>
      )}
      {message && (
        <p role="alert" className="mt-1.5 text-[13px] leading-[1.4] text-ink">
          {message}
        </p>
      )}
    </div>
  )
}
