import { setBuddy, useBuddy } from '../lib/buddy'
import { setFeature, setFeatures, startAs, typeOf, useFeatures, WRITER_TYPES, type WriterType as Type } from '../lib/features'
import { FEATURES_HERE, SWITCH_GROUPS, SWITCH_NAMES, TYPE_LINES, TYPE_NAMES, type Switch } from '../lib/featureList'

/**
 * What kind of writer someone is, asked in the welcome (components/Welcome)
 * and once of a writer from before it (components/WriterTypeSheet): each kind
 * turns on what it starts with (lib/features `TYPE_FEATURES`), Inkwell left as
 * it was, and every switch under them is still the writer's to turn on or off,
 * there and then.
 * A mix that is no kind's start is their own. Kept as it's picked: there is
 * nothing to save.
 */
export function WriterType({ onAnswer }: { /** A kind picked, the one they are already too, or a switch turned on or off. */ onAnswer?: () => void } = {}) {
  const features = useFeatures()
  const inkwell = useBuddy()
  const on = (one: Switch) => (one === 'inkwell' ? inkwell : features[one])
  const set = (one: Switch, next: boolean) => (one === 'inkwell' ? setBuddy(next) : setFeature(one, next))

  return (
    <div className="flex flex-col gap-4">
      <WriterTypes onPick={onAnswer} />
      {SWITCH_GROUPS.map((group) => (
        <div key={group.title} role="group" aria-label={group.title}>
          <div className="mb-1.5 text-[11px] font-semibold tracking-[0.06em] text-muted uppercase">{group.title}</div>
          <div className="flex flex-wrap gap-1.5">
            {group.switches.map((one) => (
              <button
                key={one}
                role="switch"
                aria-checked={on(one)}
                onClick={() => {
                  onAnswer?.()
                  set(one, !on(one))
                }}
                className={`nib-tap cursor-pointer rounded-full border px-3 py-1 text-[12.5px] font-medium pointer-coarse:min-h-11 pointer-coarse:px-4 ${on(one) ? 'border-ink bg-ink text-paper' : 'border-line text-muted hover:text-ink'}`}
              >
                {SWITCH_NAMES[one]}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/** The kinds alone, and which the switches are the start of now: over Settings → Features' own rows too. */
export function WriterTypes({ onPick }: { onPick?: () => void } = {}) {
  const features = useFeatures()
  const picked = typeOf(features, FEATURES_HERE)

  function pick(type: Type) {
    onPick?.()
    // The kind they are already: nothing to change, nor a 1.10.18 Note-taker's tabs to turn off (lib/features).
    if (type === picked) return
    setFeatures(startAs(type, features, FEATURES_HERE))
  }

  return (
    <>
      <div
        role="radiogroup"
        aria-label="What you write"
        // As radio buttons are: one stop for Tab, and the arrow keys from kind to kind, picking each. Kept from the welcome above, whose arrow keys turn its pages.
        onKeyDown={(event) => {
          const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
          const kinds = [...event.currentTarget.querySelectorAll<HTMLElement>('[role=radio]')]
          const at = kinds.indexOf(event.target as HTMLElement)
          if (!step || at < 0) return
          event.preventDefault()
          event.stopPropagation()
          const next = (at + step + kinds.length) % kinds.length
          kinds[next].focus()
          // Custom, last, is what's on now: nothing to pick.
          if (next < WRITER_TYPES.length) pick(WRITER_TYPES[next])
        }}
        className="grid grid-cols-2 gap-2 phone:grid-cols-1"
      >
        {WRITER_TYPES.map((type) => (
          <button
            key={type}
            role="radio"
            aria-checked={picked === type}
            tabIndex={picked === type ? 0 : -1}
            onClick={() => pick(type)}
            className={`nib-tap flex cursor-pointer items-center gap-3 rounded-xl border bg-paper px-3.5 py-2.5 text-left pointer-coarse:min-h-11 ${picked === type ? 'border-ink' : 'border-line'}`}
          >
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold">{TYPE_NAMES[type]}</span>
              <span className="mt-px block text-[12.5px] leading-[1.35] text-muted">{TYPE_LINES[type]}</span>
            </span>
            <span aria-hidden="true" className={`flex size-5 shrink-0 items-center justify-center rounded-full border-[1.5px] ${picked === type ? 'border-ink bg-ink text-paper' : 'border-line text-transparent'}`}>
              <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m2.5 6.2 2.3 2.3 4.7-5" />
              </svg>
            </span>
          </button>
        ))}
        {/* A fifth, Custom, once what's on is no kind's start (the owner's word, 13 December): picked, as it's what's on. */}
        {picked === null && (
          <button
            role="radio"
            aria-checked
            tabIndex={0}
            className="nib-tap flex items-center gap-3 rounded-xl border border-ink bg-paper px-3.5 py-2.5 text-left pointer-coarse:min-h-11"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold">Custom</span>
              <span className="mt-px block text-[12.5px] leading-[1.35] text-muted">Your own mix of what’s below.</span>
            </span>
            <span aria-hidden="true" className="flex size-5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-ink bg-ink text-paper">
              <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m2.5 6.2 2.3 2.3 4.7-5" />
              </svg>
            </span>
          </button>
        )}
      </div>
      <p aria-live="polite" className="mt-2.5 text-[12.5px] text-muted">
        {picked ? `${TYPE_NAMES[picked]}: what’s on is below. Change anything you like.` : 'Custom: your own mix, below. Pick a kind to start again from it, or change anything you like.'}
      </p>
    </>
  )
}
