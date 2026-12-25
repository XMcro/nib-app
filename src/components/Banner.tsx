import type { ReactNode } from 'react'
import type { NoticeAction } from '../lib/notices'

/**
 * A warning: the sign, its words, and what can be done about it. Over the text
 * it's a row of its own; in the library's foot (`foot`), a part of the row
 * that's there. Good news has a `sign` of its own in place of the warning's.
 * One that can't wait (`urgent`: words that couldn't be saved) is an alert,
 * which a screen reader says at once; the rest are said when it gets to them.
 */
export function Banner({ text, actions = [], foot = false, sign = '⚠', urgent = false }: { text: string; actions?: NoticeAction[]; foot?: boolean; sign?: ReactNode; urgent?: boolean }) {
  // No sign (null) for what's only said, not warned of (lib/notices `plain`, `good`).
  const words = (
    <>
      {sign !== null && (
        <span aria-hidden className="shrink-0 text-[11px] leading-none">
          {sign}
        </span>
      )}
      <span role={urgent ? 'alert' : 'status'} className={`text-[11px] font-medium text-ink ${foot ? 'min-w-0' : 'sm:whitespace-nowrap'}`}>
        {text}
      </span>
    </>
  )
  // With one to do (a primary action), it's a button, and the rest beside it buttons too, plainer: as words, both read as small grey text.
  const raised = actions.some((action) => action.primary)
  const buttons = actions.map(({ label, run, primary }) => (
    <button
      key={label}
      onClick={run}
      className={`nib-tap shrink-0 cursor-pointer ${primary ? 'rounded-md bg-ink px-2.5 py-1 text-[12px] font-medium text-paper' : raised ? 'rounded-md border border-line px-2.5 py-1 text-[12px] text-ink hover:bg-item-hover' : 'text-[11px] text-muted hover:text-ink'}`}
    >
      {label}
    </button>
  ))
  // In the foot of an upright phone, its words a line of their own (the foot wraps, Library), and what can be done under
  // them: beside them, with larger text, they were a column 6 wide (the close of the audit of 2026-11-29).
  if (foot)
    return (
      <>
        <span className="flex min-w-0 items-center gap-[7px] max-sm:basis-full">{words}</span>
        {buttons}
      </>
    )
  return (
    <div className={`nib-notice pointer-events-auto flex items-center gap-[7px] rounded-md border border-line bg-shell max-sm:flex-wrap ${raised ? 'px-2.5 py-2 max-sm:gap-y-2' : 'px-2 py-1'}`}>
      {words}
      {buttons}
    </div>
  )
}
