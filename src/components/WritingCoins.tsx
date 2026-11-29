import { challengeName, share, STREAK_MONTH, STREAK_WEEK, streakNext, WRITE_MIN, type Writing } from '../lib/earning'
import { Coin } from './Coin'

/** A bar filling to `fill` (0 to 1), in the accent's colour, or green once it's done. */
function Bar({ fill, done = false }: { fill: number; done?: boolean }) {
  return (
    <span aria-hidden className="block h-[5px] overflow-hidden rounded-full bg-item-active">
      <span className={`block h-full rounded-full ${done ? 'bg-[#3f9b62]' : 'bg-accent'}`} style={{ width: `${fill * 100}%` }} />
    </span>
  )
}

const Check = () => (
  <span aria-hidden className="grid size-4 place-items-center rounded-full bg-[#3f9b62] text-white">
    <svg viewBox="0 0 10 10" width={8} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 5.2 L4.2 7.3 L8 2.8" />
    </svg>
  </span>
)

/**
 * Coins for writing, opened out from the market's tile (components/Market):
 * today's words and each step they pay at, the streak and what its next days
 * pay, and the week's three challenges, each with how far it's come.
 */
export function WritingCoins({ writing }: { writing: Writing }) {
  const { words, steps, run, ranToday, challenges } = writing
  const toWeek = STREAK_WEEK - (run % STREAK_WEEK)
  const toMonth = STREAK_MONTH - (run % STREAK_MONTH)
  return (
    <>
      <p className="text-[11.5px] leading-[1.5] text-muted">
        Nib pays for writing from {WRITE_MIN} words a day, whatever your own daily goal. These coins buy packs, re-rolls and styles; days of Plus take other coins.
      </p>

      <h4 className="mt-5 text-[12.5px] font-semibold">Today</h4>
      <p className="mt-0.5 text-[22px] leading-tight font-bold tabular-nums">
        {words.toLocaleString()} <span className="text-[13px] font-medium text-muted">{words === 1 ? 'word' : 'words'}</span>
      </p>
      <ol className="mt-2 space-y-1.5" aria-label="Today’s coins for writing">
        {steps.map(({ at, coins, paid }, i) => (
          <li key={at} className="flex items-center gap-2.5" aria-label={`${at.toLocaleString()} words, ${coins} coins${paid ? ', earned' : ''}`}>
            <span className="w-[64px] shrink-0 text-[12px] tabular-nums">{at.toLocaleString()}</span>
            <span className="min-w-0 flex-1">
              <Bar fill={share(words, i ? at - WRITE_MIN : 0, at)} done={paid} />
            </span>
            <span className="flex w-[52px] shrink-0 items-center justify-end gap-1 text-[12px] font-semibold tabular-nums">
              {paid ? <Check /> : <Coin size={13} />}
              {coins}
            </span>
          </li>
        ))}
      </ol>

      <h4 className="mt-5 text-[12.5px] font-semibold">Days in a row</h4>
      <p className="mt-1 text-[12.5px] leading-[1.5]">
        {run ? `${run} ${run === 1 ? 'day' : 'days'} of ${WRITE_MIN} words in a row.` : `No days of ${WRITE_MIN} words in a row yet.`}
        {!ranToday && run > 0 && ` ${WRITE_MIN} words today keeps it going.`}
      </p>
      <ol className="mt-2 grid grid-cols-7 gap-1" aria-hidden>
        {Array.from({ length: STREAK_WEEK }, (_, i) => {
          const done = i < run % STREAK_WEEK || (run > 0 && run % STREAK_WEEK === 0)
          return <li key={i} className={`h-[6px] rounded-full ${done ? 'bg-[#e0a526]' : 'bg-item-active'}`} />
        })}
      </ol>
      <p className="mt-1.5 text-[11.5px] leading-[1.5] text-muted">{streakNext(toWeek, toMonth)} Every 7th day pays 500, and every 30th 3,000 more.</p>

      <h4 className="mt-5 flex justify-between text-[12.5px] font-semibold">
        <span>This week’s challenges</span>
        <span className="font-normal text-muted">Monday to Sunday</span>
      </h4>
      <ul className="mt-2 space-y-3" aria-label="This week’s challenges">
        {challenges.map(({ kind, target, prize, progress, paid }) => (
          <li key={kind} aria-label={`${challengeName(kind, target)}, ${prize} coins, ${paid ? 'done' : `${Math.min(progress, target).toLocaleString()} of ${target.toLocaleString()}`}`}>
            <span className="flex items-center gap-2">
              <span className="min-w-0 flex-1 text-[12.5px] font-medium first-letter:uppercase">{challengeName(kind, target)}</span>
              <span className="flex shrink-0 items-center gap-1 text-[12px] font-semibold tabular-nums">
                {paid ? <Check /> : <Coin size={13} />}
                {prize}
              </span>
            </span>
            <span className="mt-1 block">
              <Bar fill={share(progress, 0, target)} done={paid} />
            </span>
            <span className="mt-0.5 block text-[11px] text-muted tabular-nums">{paid ? 'Done' : `${Math.min(progress, target).toLocaleString()} of ${target.toLocaleString()}`}</span>
          </li>
        ))}
      </ul>
    </>
  )
}
