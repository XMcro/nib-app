import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type PointerEvent, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import {
  addSubmission,
  ANSWER_WORDS,
  ANSWERS,
  answerOf,
  changeSubmission,
  followUpAfter,
  late,
  LINE_MAX,
  NOTE_MAX,
  pending,
  removeSubmission,
  submissionsOf,
  useSubmissions,
  type Answer,
  type Piece,
  type Submission,
} from '../lib/submissions'
import { growFrom, play } from '../lib/moments'
import { motion } from '../lib/motion'
import { onPhone } from '../lib/phone'
import { localDay } from '../lib/time'
import { Roll, SideViews } from './ScreenParts'
import { Sheet } from './Sheet'

type One = Submission & { id: string }
type Place = { kind: 'out' } | { kind: 'answered' } | { kind: 'piece'; piece: Piece }
/** One answered here: shown where it was, as it was, while its moment plays. What's kept has changed already. */
type Leaving = { was: One; to: Answer; followUp?: string }
type Section = { key: string; label?: string; late?: boolean; rows: One[] }

const DAY = 86_400_000
const dayOf = (day: string) => {
  const [year, month, date] = day.split('-').map(Number)
  return Date.UTC(year, month - 1, date)
}
const between = (from: string, to: string) => Math.round((dayOf(to) - dayOf(from)) / DAY)
// Made once: a formatter a day said is many times the cost of the saying (the review of 19 December).
let formats: [near: Intl.DateTimeFormat, far: Intl.DateTimeFormat] | undefined
/** A day in few words, as the device says it: "2 Sep", with its year where that's not near, or `year`. */
function words(day: string, today: string, year = false) {
  const [y, m, d] = day.split('-').map(Number)
  formats ??= [new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' }), new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })]
  return formats[!year && Math.abs(between(today, day)) < 300 ? 0 : 1].format(new Date(y, m - 1, d))
}
const soonest = (a: One, b: One) => (a.followUp ?? '9999').localeCompare(b.followUp ?? '9999') || (b.sent ?? '').localeCompare(a.sent ?? '')
const newest = (a: One, b: One) => (b.answered ?? b.sent ?? '').localeCompare(a.answered ?? a.sent ?? '')
const keyOf = (piece: Piece) => ('document' in piece ? `d:${piece.document}` : `b:${piece.book.toLocaleLowerCase()}`)
const placeKey = (place: Place) => (place.kind === 'piece' ? keyOf(place.piece) : place.kind)

/** By where each stands: Follow up now, Waiting, Asked for more; and of a piece, what's been answered after. */
function sectionsOf(list: One[], place: Place, today: string): Section[] {
  const answered = list.filter((one) => !pending(one)).sort(newest)
  if (place.kind === 'answered') return [{ key: 'answered', rows: answered }]
  const out = list.filter(pending)
  const sections: Section[] = [
    { key: 'late', label: 'Follow up now', late: true, rows: out.filter((one) => late(one, today)).sort(soonest) },
    { key: 'waiting', label: 'Waiting', rows: out.filter((one) => answerOf(one) === 'waiting' && !late(one, today)).sort(soonest) },
    { key: 'more', label: 'Asked for more', rows: out.filter((one) => answerOf(one) === 'more' && !late(one, today)).sort(soonest) },
  ]
  if (place.kind === 'piece') sections.push({ key: 'answered', label: 'Answered', rows: answered })
  return sections.filter((section) => section.rows.length > 0)
}

/** How far it's come from the day it was sent to its follow-up day, in per cent. */
function progress(one: Submission, today: string, followUp = one.followUp): number | undefined {
  if (!one.sent || !followUp) return undefined
  const span = between(one.sent, followUp)
  return span <= 0 ? 100 : Math.min(100, Math.max(0, (between(one.sent, today) / span) * 100))
}

/**
 * The submission tracker (lib/submissions) as a screen of its own (Docs/scope-1.21.0.md, A, chosen 18 December),
 * built like To-dos: Out and Answered down the side where To-dos has Today and Upcoming, and each piece below them.
 * Out by where each stands, Follow up now first; a bar from the day each was sent to its follow-up day; answers in
 * one tap, over a row on a Mac, swiped by touch on a phone or an iPad; the form a sheet of its own. Without Plus, the same,
 * and with nothing kept, what it does and the way to Plus; those kept from Plus days stay to read, change and remove.
 * In motion as the sketch has it, through Nib's Motion and Reduce Motion (lib/motion).
 */
export function Submissions({ startAt, adding = false, from, titleOf, onOpen, onPlus, onClose }: {
  /** Opened at a piece's, which can be added to; else at Out. */
  startAt?: Piece
  /** Opened to add one to `startAt`'s, the form up at once ("Sent it?", the line after an export): let go of, it all goes. */
  adding?: boolean
  /** Where it grows from: the bar's plane, gone off (components/SubmissionsButton). */
  from?: { x: number; y: number }
  /** A piece's title, as the library says it. */
  titleOf: (piece: Piece) => string
  /** The piece a submission is of, opened. */
  onOpen: (piece: Piece) => void
  /** Without Nib Plus: asks for it. Adding one is Plus. */
  onPlus?: () => void
  onClose: () => void
}) {
  const all = useSubmissions()
  const today = localDay(Date.now())
  const [place, setPlace] = useState<Place>(startAt ? { kind: 'piece', piece: startAt } : { kind: 'out' })
  // On a phone: the views, or the one picked. Out comes up first, with the way back to them.
  const [inView, setInView] = useState(true)
  const [leaving, setLeaving] = useState<Record<string, Leaving>>({})
  const [editing, setEditing] = useState<string | 'new' | null>(adding && startAt && !onPlus ? 'new' : null)
  const [undo, setUndo] = useState<{ id: string; said: string; run: () => void } | null>(null)
  useEffect(() => {
    if (!undo) return
    const timer = setTimeout(() => setUndo(null), 6000)
    return () => clearTimeout(timer)
  }, [undo])
  // Opened to add one: that form let go of without a save, the screen goes with it, back to where the writer was.
  const opening = useRef(adding)
  // The opening's moment plays once, on the first view shown.
  const moved = useRef(false)
  const sheet = useRef<HTMLDivElement>(null)
  // Grown from the plane: from its place, as the screen is laid out. Once, as it opens.
  useLayoutEffect(() => {
    if (from && sheet.current) growFrom(sheet.current, from)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const live = submissionsOf(all)
  // As they were, those answered here, till their moment is through.
  const shown = live.map((one) => leaving[one.id]?.was ?? one)
  const pieces = new Map<string, { piece: Piece; count: number; sent: string }>()
  for (const one of shown) {
    const had = pieces.get(keyOf(one.piece))
    pieces.set(keyOf(one.piece), { piece: one.piece, count: (had?.count ?? 0) + 1, sent: [had?.sent ?? '', one.sent ?? ''].sort()[1] })
  }
  if (startAt && !pieces.has(keyOf(startAt))) pieces.set(keyOf(startAt), { piece: startAt, count: 0, sent: '9999' })
  const ofPiece = (piece: Piece) => shown.filter((one) => keyOf(one.piece) === keyOf(piece))
  const list = place.kind === 'piece' ? ofPiece(place.piece) : shown
  const name = place.kind === 'out' ? 'Out' : place.kind === 'answered' ? 'Answered' : titleOf(place.piece)
  const out = shown.filter(pending)
  const lateCount = out.filter((one) => late(one, today)).length
  const sections = sectionsOf(list, place, today)
  // Without Plus, nothing kept: what it does, in place of it all.
  const offering = onPlus !== undefined && live.length === 0

  function go(next: Place) {
    moved.current = true
    setLeaving({})
    setPlace(next)
    setInView(true)
  }
  const gone = (id: string) =>
    setLeaving((was) => {
      const { [id]: _, ...rest } = was
      return rest
    })
  function answer(one: One, to: Answer) {
    const followUp = to === 'more' ? followUpAfter(today) : undefined
    setLeaving((was) => ({ ...was, [one.id]: { was: one, to, followUp } }))
    changeSubmission(one.id, { answer: to, answered: today, ...(followUp && { followUp }) })
    // One tap keeps it, a tap not meant too, and Asked for more takes its follow-up day: as it was, for a moment
    // after, as To-dos gives back one ticked (the audit of 19 December).
    setUndo({
      id: one.id,
      said: `${ANSWER_WORDS[to]}: ${one.where ?? 'Somewhere'}`,
      run: () => {
        gone(one.id)
        // Its answer as it was kept, a word a later Nib knows too, not as this one reads it (the review of 19 December).
        changeSubmission(one.id, { answer: one.answer ?? null, answered: one.answered ?? null, followUp: one.followUp ?? null })
      },
    })
  }
  const chosen = editing && editing !== 'new' ? live.find((one) => one.id === editing) : undefined

  return (
    <>
      <Sheet
        label="Submissions"
        onClose={onClose}
        ref={sheet}
        // On a phone, a step back to the views first.
        onEscape={
          inView && onPhone() && !offering
            ? () => {
                sheet.current?.focus()
                setInView(false)
              }
            : undefined
        }
        overlay="z-50 flex items-center justify-center bg-black/30 phone:items-stretch"
        focusOnTouch
        className={`${from ? 'nib-grow' : 'nib-pop'} flex h-[min(720px,calc(100dvh-4rem))] w-[min(820px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_30px_80px_rgba(10,20,40,0.25)] phone:h-auto phone:w-full phone:rounded-none phone:border-0 phone:pt-[env(safe-area-inset-top)] phone:pr-[env(safe-area-inset-right)] phone:pb-[env(safe-area-inset-bottom)] phone:pl-[env(safe-area-inset-left)]`}
      >
        <div className="flex min-h-[52px] shrink-0 items-center justify-between gap-2 border-b border-line px-4 py-2">
          {inView && !offering ? (
            <button onClick={() => setInView(false)} className="nib-tap -ml-1 hidden cursor-pointer items-center gap-1 rounded-md px-1 py-1 text-[15px] text-accent pointer-coarse:min-h-11 phone:flex">
              <span aria-hidden className="text-[22px] leading-none">
                ‹
              </span>
              Submissions
            </button>
          ) : null}
          <h2 className={`text-[17px] font-semibold tracking-[-0.01em] ${inView && !offering ? 'phone:hidden' : ''}`}>Submissions</h2>
          <button onClick={onClose} className="nib-tap cursor-pointer text-[15px] font-semibold text-accent pointer-coarse:min-h-11">
            Done
          </button>
        </div>
        {offering ? (
          <Offer onPlus={onPlus!} />
        ) : (
          <div className="flex min-h-0 flex-1">
            <SideViews label="Views" inView={inView}>
              <ViewRow label="Out" count={out.length} late={lateCount > 0} current={place.kind === 'out'} rise={!moved.current} onClick={() => go({ kind: 'out' })} />
              <ViewRow label="Answered" count={shown.length - out.length} current={place.kind === 'answered'} rise={!moved.current} onClick={() => go({ kind: 'answered' })} />
              {pieces.size > 0 && <div className="mx-2 mt-4 mb-1 text-[11px] font-semibold tracking-[0.06em] text-muted uppercase">Pieces</div>}
              {[...pieces.values()]
                .sort((a, b) => b.sent.localeCompare(a.sent))
                .map(({ piece, count }) => (
                  <ViewRow key={keyOf(piece)} label={titleOf(piece)} count={count} current={place.kind === 'piece' && keyOf(place.piece) === keyOf(piece)} rise={!moved.current} onClick={() => go({ kind: 'piece', piece })} />
                ))}
            </SideViews>
            <section aria-label={name} className={`flex min-w-0 flex-1 flex-col ${inView ? '' : 'phone:hidden'}`}>
              <div key={placeKey(place)} className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-6 phone:px-4 ${moved.current ? 'nib-swap' : ''}`}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <div className="min-w-0 flex-1 truncate text-[28px] leading-[1.2] font-bold tracking-[-0.02em]">{name}</div>
                  {place.kind === 'piece' && (
                    <>
                      <button onClick={onPlus ?? (() => setEditing('new'))} className="nib-tap cursor-pointer rounded-lg bg-ink px-3 py-1.5 text-[13px] font-medium text-paper pointer-coarse:min-h-11">
                        Add a submission
                      </button>
                      <button onClick={() => onOpen(place.piece)} aria-label={`Open ${name}`} className="nib-tap cursor-pointer rounded-lg border border-line px-3 py-1.5 text-[13px] hover:bg-item-hover pointer-coarse:min-h-11">
                        Open
                      </button>
                    </>
                  )}
                </div>
                {place.kind === 'out' && live.length > 0 && (
                  <div role="group" aria-label="Where things stand" className="mt-3 flex gap-7 phone:gap-5">
                    <Stat value={out.length} label="out" rise={!moved.current} />
                    <Stat value={lateCount} label="to follow up" late rise={!moved.current} />
                    <Stat value={shown.filter((one) => answerOf(one) === 'accepted' && (one.answered ?? '').slice(0, 4) === today.slice(0, 4)).length} label="accepted this year" rise={!moved.current} />
                  </div>
                )}
                <Rows
                  sections={sections}
                  leaving={leaving}
                  today={today}
                  titleOf={place.kind === 'piece' ? undefined : titleOf}
                  rise={!moved.current}
                  onEdit={setEditing}
                  onAnswer={answer}
                  onGone={gone}
                />
                {sections.length === 0 && (
                  <p className="mt-6 text-[14px] leading-[1.55] text-muted">
                    {place.kind === 'piece'
                      ? 'Not sent anywhere yet. Add where it goes when you send it, and Nib reminds you to follow up.'
                      : live.length === 0
                        ? 'Nothing sent yet. Add a submission from Share… in a note or page’s ••• menu, or from a book’s Manuscript.'
                        : place.kind === 'out'
                          ? 'Nothing out right now.'
                          : 'Nothing answered yet.'}
                  </p>
                )}
              </div>
            </section>
          </div>
        )}
        {/* Not for one gone meanwhile, deleted here or on another device: there's nothing to put back. */}
        {undo && live.some((one) => one.id === undo.id) && (
          <div role="status" className="flex shrink-0 items-center gap-3 border-t border-line px-4 py-2 text-[13px]">
            <span className="min-w-0 flex-1 truncate">{undo.said}</span>
            <button
              onClick={() => {
                undo.run()
                setUndo(null)
                // The keyboard stays in the screen as the button goes.
                sheet.current?.focus()
              }}
              className="nib-tap cursor-pointer font-semibold text-accent pointer-coarse:min-h-11"
            >
              Undo
            </button>
          </div>
        )}
      </Sheet>
      {(editing === 'new' || chosen) && (
        <SubmissionForm
          submission={chosen}
          of={chosen ? titleOf(chosen.piece) : place.kind === 'piece' ? titleOf(place.piece) : ''}
          onDone={() => {
            // The form gone first, then the screen: gone together, the screen gave the keyboard back to the page while the
            // form still held it out of reach, and it was left nowhere (the audit of 19 December).
            flushSync(() => setEditing(null))
            if (opening.current) onClose()
          }}
          onSave={(changes) => {
            // Opened before the App Store said there's no Plus, as Nib opens: asked for as one's added (the audit of 19 December).
            if (!chosen && onPlus) return onPlus()
            if (chosen) changeSubmission(chosen.id, changes)
            else if (place.kind === 'piece') addSubmission(place.piece, changes)
            opening.current = false
            setEditing(null)
          }}
          onDelete={
            chosen &&
            (() => {
              removeSubmission(chosen.id)
              setEditing(null)
            })
          }
        />
      )}
    </>
  )
}

/** Without Plus, with nothing kept: what it does, and the way to Plus. */
function Offer({ onPlus }: { onPlus: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
      <svg viewBox="0 0 24 24" aria-hidden className="size-9 text-faint" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21.5 2.5 10.6 13.4" />
        <path d="M21.5 2.5 14.6 21.5l-4-8.1-8.1-4z" />
      </svg>
      <div className="mt-3.5 text-[20px] font-bold tracking-[-0.015em]">Keep track of where your writing goes</div>
      <p className="mt-2 max-w-[420px] text-[14px] leading-[1.55] text-muted">Where you sent each story, poem or book, what came back, and a reminder to follow up when an answer is late.</p>
      <button onClick={onPlus} className="nib-tap mt-[18px] cursor-pointer rounded-lg bg-ink px-4 py-2 text-[13px] font-semibold text-paper pointer-coarse:min-h-11">
        Keep track with Nib Plus
      </button>
    </div>
  )
}

function ViewRow({ label, count, late = false, current, rise, onClick }: { label: string; count: number; late?: boolean; current: boolean; rise: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-current={current ? 'page' : undefined}
      aria-label={count ? `${label} ${count}` : label}
      className={`nib-tap relative flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[14px] pointer-coarse:min-h-11 phone:py-2.5 phone:text-[16px] ${current ? 'font-semibold phone:font-normal' : 'hover:bg-item-hover'}`}
    >
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count > 0 && (
        <span className={`text-[12.5px] ${late ? 'font-semibold text-accent' : 'text-muted'}`}>
          <Roll value={count} rise={rise} />
        </span>
      )}
      <span aria-hidden className="hidden text-[18px] leading-none text-faint phone:inline">
        ›
      </span>
    </button>
  )
}

function Stat({ value, label, late = false, rise }: { value: number; label: string; late?: boolean; rise: boolean }) {
  return (
    <div>
      <b className={`block text-[24px] leading-[1.1] font-bold tracking-[-0.02em] ${late && value > 0 ? 'text-accent' : ''}`}>
        <Roll value={value} rise={rise} />
      </b>
      <span className="text-[12px] text-muted">{label}</span>
    </div>
  )
}

const SPRING = 'cubic-bezier(.2,.9,.3,1.25)'
const FOLD = 'cubic-bezier(.4,0,.2,1)'

/** A row opening up where it's come. */
function openUp(row: HTMLElement) {
  row.style.overflow = 'hidden'
  const animation = play(row, [{ height: '0px', opacity: 0 }, { height: `${row.offsetHeight}px`, opacity: 1 }], { duration: 450, easing: FOLD })
  if (animation) animation.onfinish = () => void (row.style.overflow = '')
  else row.style.overflow = ''
}

/** A row folding away; then `done`. */
function fold(row: HTMLElement, done: () => void) {
  row.style.overflow = 'hidden'
  const animation = play(row, [{ height: `${row.offsetHeight}px`, opacity: 1, transform: 'none' }, { height: '0px', opacity: 0, transform: 'translateX(16px)' }], { duration: 550, easing: FOLD, fill: 'forwards' })
  if (animation) animation.onfinish = done
  else done()
}

/** Where each row is on the screen, by its id. */
const placesOf = (box: HTMLElement) => new Map([...box.querySelectorAll<HTMLElement>(':scope > [data-row]')].map((row) => [row.dataset.row!, row.getBoundingClientRect().top]))
const SLIDE = 'slide'

/**
 * The rows, by section, in one list: a row moved to another section is the same row, which slides there. As the
 * screen opens they come in one after another and their bars fill, a late one pulsing once; one added opens up.
 *
 * A row slides from where it was seen, read as the list renders, before anything in it changes: a row folding away
 * or opening up has moved those under it already, and they go on from there (the review of 19 December).
 */
function Rows({ sections, leaving, today, titleOf, rise, onEdit, onAnswer, onGone }: {
  sections: Section[]
  leaving: Record<string, Leaving>
  today: string
  /** Each one's piece, in the whole list. */
  titleOf?: (piece: Piece) => string
  rise: boolean
  onEdit: (id: string) => void
  onAnswer: (one: One, to: Answer) => void
  onGone: (id: string) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const seen = useRef<Map<string, number> | null>(null)
  const left = useRef(leaving)
  // Read as it renders, before this render reaches the screen: what a class's getSnapshotBeforeUpdate is for.
  if (box.current) seen.current = placesOf(box.current)
  useLayoutEffect(() => {
    const rows = [...box.current!.querySelectorAll<HTMLElement>(':scope > [data-row]')]
    const before = seen.current
    const ended = left.current
    left.current = leaving
    if (!before) {
      if (rise) opening(box.current!, rows)
      return
    }
    const opened = new Set<HTMLElement>()
    for (const row of rows) {
      const id = row.dataset.row!
      const to = ended[id] && !leaving[id] ? ended[id].to : undefined
      if (to) {
        row.getAnimations({ subtree: true }).forEach((animation) => animation.cancel())
        row.style.overflow = ''
      }
      if (!before.has(id) || (to && to !== 'more')) {
        openUp(row)
        opened.add(row)
      }
    }
    for (const row of rows) {
      if (opened.has(row)) continue
      row.getAnimations().forEach((animation) => animation.id === SLIDE && animation.cancel())
      const by = before.get(row.dataset.row!)! - row.getBoundingClientRect().top
      if (Math.abs(by) > 1) {
        const slide = play(row, [{ transform: `translateY(${by}px)` }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.2,.9,.3,1.1)' })
        if (slide) slide.id = SLIDE
      }
    }
  })
  return (
    <div ref={box} className="relative mt-1">
      {/* One list, not one a section: a row that goes to another section is the same row (the review of 19 December). */}
      {sections.flatMap((section) => [
        section.label && (
          <h3 key={`#${section.key}`} className={`mt-4 mb-0.5 text-[11px] font-semibold tracking-[0.06em] uppercase ${section.late ? 'text-accent' : 'text-muted'}`}>
            {section.label}
          </h3>
        ),
        ...section.rows.map((one) => <Row key={one.id} one={one} ghost={leaving[one.id]} today={today} title={titleOf?.(one.piece)} onEdit={() => onEdit(one.id)} onAnswer={(to) => onAnswer(one, to)} onGone={() => onGone(one.id)} />),
      ])}
    </div>
  )
}

/** As the screen opens: the rows in one after another, the bars filling, a late one pulsing once. */
function opening(box: HTMLElement, rows: HTMLElement[]) {
  rows.forEach((row, at) => play(row, [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 600, delay: 80 + Math.min(at, 8) * 110, easing: SPRING, fill: 'backwards' }))
  for (const bar of box.querySelectorAll<HTMLElement>('[data-fill]')) {
    play(bar, [{ width: '0%' }, { width: bar.style.width }], { duration: 1000, delay: 260, easing: 'cubic-bezier(.3,.9,.3,1)', fill: 'backwards' })
    if (bar.dataset.late === undefined) continue
    const ink = getComputedStyle(bar).backgroundColor
    play(bar, [{ boxShadow: `0 0 0 0 color-mix(in srgb, ${ink} 50%, transparent)` }, { boxShadow: `0 0 0 7px color-mix(in srgb, ${ink} 0%, transparent)` }], { duration: 1000, delay: 1400, easing: 'ease-out' })
  }
}

const ANSWER = 'nib-answer nib-tap cursor-pointer rounded-lg border px-3 py-1 text-[12.5px] whitespace-nowrap pointer-coarse:min-h-11'

/**
 * One submission: where it went, its piece, when, and how long; out, a bar to its follow-up day and its answers in one
 * tap, over it on a Mac, or under it by touch on a phone or an iPad, swiped. A press opens its form. Answered here, its moment
 * plays where it was: Accepted, a postmark; Declined, Withdrawn, No answer, its bar greying; then it folds away.
 * Asked for more, its bar stretches to the new follow-up day, and it moves down.
 */
function Row({ one, ghost, today, title, onEdit, onAnswer, onGone }: { one: One; ghost?: Leaving; today: string; title?: string; onEdit: () => void; onAnswer: (to: Answer) => void; onGone: () => void }) {
  const row = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLElement>(null)
  const mark = useRef<HTMLSpanElement>(null)
  const ink = useRef<HTMLSpanElement>(null)
  const answers = useRef<HTMLDivElement>(null)
  const more = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [asking, setAsking] = useState(false)
  const swipe = useSwipe(answers, pending(one) && !ghost)
  const out = pending(one)
  const answer = answerOf(one)
  const isLate = late(one, today)
  // Only while it's out: answered, its follow-up day is past caring.
  const bars = out ? progress(one, today, ghost?.followUp) : undefined
  const before = progress(one, today)

  useLayoutEffect(() => {
    if (!ghost) return
    const m = motion()
    const timers: number[] = []
    const after = (ms: number, run: () => void) => timers.push(window.setTimeout(run, ms))
    if (ghost.to === 'accepted') {
      play(mark.current, [{ opacity: 0, transform: 'rotate(-15deg) scale(1.9)' }, { opacity: 0.95, transform: 'rotate(-8deg) scale(.95)', offset: 0.6 }, { opacity: 0.9, transform: 'rotate(-9deg) scale(1)' }], { duration: 500, delay: 200, easing: 'cubic-bezier(.3,1.5,.5,1)', fill: 'backwards' })
      play(ink.current, [{ opacity: 0.55, transform: 'scale(.92)' }, { opacity: 0, transform: 'scale(1.4)' }], { duration: 700, delay: 380, easing: 'ease-out' })
      // Turned down, nothing travels, and the postmark is there a moment before the row goes.
      after(m ? 1400 * m : 1000, () => fold(row.current!, onGone))
    } else if (ghost.to === 'more') {
      play(bar.current, [{ width: `${before}%` }, { width: `${bars}%` }], { duration: 600, easing: 'cubic-bezier(.3,.9,.3,1)' })
      after(650 * m, onGone)
    } else {
      play(bar.current, [{ opacity: 0.75 }, { opacity: 0.25 }], { duration: 400, easing: 'ease-out', fill: 'forwards' })
      after(450 * m, () => fold(row.current!, onGone))
    }
    return () => timers.forEach(clearTimeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as it's answered
  }, [ghost])

  // The answers' menu has the keyboard as it opens; a press outside it closes it.
  useEffect(() => {
    if (!asking) return
    menu.current?.querySelector('button')?.focus()
    const away = (event: Event) => !row.current?.contains(event.target as Node) && setAsking(false)
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [asking])

  const meta: (string | { late: string })[] = []
  if (title) meta.push(title)
  if (!out) {
    if (one.sent) meta.push(`sent ${words(one.sent, today)}`)
    if (one.answered) meta.push(`${ANSWER_WORDS[answer].toLowerCase()} ${words(one.answered, today)}`)
  } else {
    if (answer === 'more' && one.answered) meta.push(`asked for more ${words(one.answered, today)}`)
    else if (one.sent) meta.push(`sent ${words(one.sent, today)}`)
    if (one.followUp) meta.push(isLate ? { late: `follow-up was ${words(one.followUp, today)}` } : `follow up ${words(one.followUp, today)}`)
  }
  const since = answer === 'more' ? one.answered : one.sent
  // Not fewer than none: a sent day still to come, a slip or a day planned, read as “-5 days” (the audit of 19 December).
  const days = out && since ? Math.max(0, between(since, today)) : undefined
  const pick = (to: Answer) => {
    setAsking(false)
    // Answered from its answers under it on a phone, the row slides back over them, so its moment plays on it (the device
    // check of 19 December).
    swipe.close()
    // From the keyboard, it goes on to the next row, as this one goes (the review of 19 December).
    const focused = document.activeElement
    if (focused instanceof HTMLElement && row.current!.contains(focused) && focused.matches(':focus-visible')) nextTo(row.current!)?.focus()
    onAnswer(to)
  }

  return (
    <div
      ref={row}
      data-row={one.id}
      role="group"
      aria-label={one.where ?? 'Somewhere'}
      inert={ghost ? true : undefined}
      // Escape closes the answers' menu, not the screen.
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !asking) return
        event.stopPropagation()
        setAsking(false)
        more.current?.focus()
      }}
      className="group relative"
    >
      <div className="relative overflow-hidden rounded-lg">
        <div
          data-front
          {...swipe.handlers}
          style={{ transform: `translateX(${swipe.offset}px)` }}
          className={`relative z-10 flex items-start gap-3 border-b border-line bg-paper px-2 py-2.5 touch-pan-y pointer-fine:group-hover:bg-item-hover ${swipe.dragging ? '' : 'nib-swipe'}`}
        >
          <button
            onClick={() => {
              if (swipe.consume()) return
              onEdit()
            }}
            className="min-w-0 flex-1 cursor-pointer text-left"
          >
            <span className="block truncate text-[15px] leading-[1.4]">{one.where ?? 'Somewhere'}</span>
            <span className="mt-0.5 block text-[12.5px] leading-[1.4] text-muted">
              {meta.map((part, at) => (
                <span key={at}>
                  {at > 0 && ' · '}
                  {typeof part === 'string' ? part : <span className="text-accent">{part.late}</span>}
                </span>
              ))}
            </span>
            {bars !== undefined && (
              <span aria-hidden className="relative mt-2 block h-1 rounded-sm bg-line">
                <b ref={bar} data-fill data-late={isLate ? '' : undefined} style={{ width: `${bars}%` }} className={`absolute inset-y-0 left-0 rounded-sm ${isLate ? 'bg-accent' : 'bg-ink opacity-75'}`} />
              </span>
            )}
          </button>
          {days !== undefined && <span className={`shrink-0 pt-0.5 text-[12.5px] whitespace-nowrap tabular-nums ${isLate ? 'text-accent' : 'text-muted'}`}>{`${days} ${days === 1 ? 'day' : 'days'}`}</span>}
        </div>
        {/* After the row, so Tab goes from it to them; seen, not hidden, so Tab can reach them (the review of 19 December). */}
        {out && (
          <div
            ref={answers}
            data-answers
            className={`absolute inset-y-0 right-0 flex items-center gap-1.5 pr-2 pl-3 pointer-fine:z-20 pointer-fine:bg-item-hover pointer-coarse:bg-shell ${ghost || swipe.open ? '' : 'pointer-events-none opacity-0 group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100 pointer-coarse:pointer-events-auto pointer-coarse:opacity-100'}`}
          >
            <button onClick={() => pick('accepted')} className={`${ANSWER} ${ghost?.to === 'accepted' ? 'scale-[.94] border-ink bg-ink text-paper' : 'border-line bg-paper hover:border-ink'}`}>
              Accepted
            </button>
            <button onClick={() => pick('declined')} className={`${ANSWER} border-line bg-paper hover:border-ink`}>
              Declined
            </button>
            <button ref={more} onClick={() => setAsking((was) => !was)} aria-label="More answers" aria-haspopup="menu" aria-expanded={asking} className={`${ANSWER} border-line bg-paper hover:border-ink`}>
              ···
            </button>
          </div>
        )}
      </div>
      {asking && (
        <div
          ref={menu}
          role="menu"
          aria-label="More answers"
          className="nib-float absolute top-full right-2 z-30 -mt-1 flex min-w-[160px] flex-col rounded-lg border border-line bg-paper p-1 shadow-[0_10px_30px_rgba(10,20,40,0.15)]"
        >
          {(['more', 'withdrawn', 'silent'] as const).map((to) => (
            <button key={to} role="menuitem" onClick={() => pick(to)} className="nib-tap cursor-pointer rounded-md px-3 py-1.5 text-left text-[13px] hover:bg-item-hover pointer-coarse:min-h-11">
              {ANSWER_WORDS[to]}
            </button>
          ))}
        </div>
      )}
      {ghost?.to === 'accepted' && (
        <span aria-hidden className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
          <span ref={mark} data-postmark style={{ transform: 'rotate(-9deg)' }} className="relative rounded-lg border-2 border-accent bg-paper/70 px-2.5 pt-[3px] pb-1 text-center text-[13px] leading-[1.15] font-extrabold tracking-[0.12em] text-accent uppercase opacity-90">
            Accepted
            <small className="block text-[8.5px] font-bold tracking-[0.14em]">{words(one.answered ?? today, today, true)}</small>
            <span ref={ink} className="absolute -inset-[5px] rounded-[11px] border-2 border-accent opacity-0" />
          </span>
        </span>
      )}
    </div>
  )
}

/** The row after this one still here, or else the one before: where the keyboard goes as this one is answered. */
function nextTo(row: HTMLElement): HTMLElement | null {
  const here = (at: Element | null) => at instanceof HTMLElement && at.dataset.row !== undefined && !at.inert
  let at: Element | null = row.nextElementSibling
  while (at && !here(at)) at = at.nextElementSibling
  if (!at) {
    at = row.previousElementSibling
    while (at && !here(at)) at = at.previousElementSibling
  }
  return at?.querySelector<HTMLElement>('[data-front] button') ?? row.closest<HTMLElement>('[role="dialog"]')
}

/**
 * A row swiped by a finger on a phone, following it, its answers under it: let go past half of them, it stays open on
 * them; short of that, it springs back. Not by a mouse, which has them over the row. A swipe opens nothing.
 */
function useSwipe(under: RefObject<HTMLElement | null>, can: boolean) {
  const [offset, setOffset] = useState(0)
  const [dragging, setDragging] = useState(false)
  const drag = useRef<{ x: number; y: number; from: number; on: boolean } | null>(null)
  // When the last swipe was let go: a click comes straight after it, if one comes at all; one a moment later, from a key
  // or a screen reader, is the writer's own (the review of 19 December).
  const swipedAt = useRef(0)
  const width = () => under.current?.offsetWidth ?? 0
  // Answered elsewhere while it's open, as sync brings it, it has no answers left to show: it slides back over them (the
  // review of 19 December).
  if (!can && offset !== 0) setOffset(0)
  const end = () => {
    const was = drag.current
    drag.current = null
    if (!was?.on) return
    swipedAt.current = performance.now()
    setDragging(false)
    setOffset((now) => (-now > width() / 2 ? -width() : 0))
  }
  return {
    offset,
    dragging,
    open: offset !== 0,
    /** Slides it back over its answers. */
    close: () => setOffset(0),
    /** Whether the press just let go was a swipe, or closed one open: not a press on the row. */
    consume() {
      const swiped = performance.now() - swipedAt.current < 400
      swipedAt.current = 0
      if (swiped) return true
      if (offset === 0) return false
      setOffset(0)
      return true
    },
    handlers: {
      onPointerDown(event: PointerEvent<HTMLElement>) {
        swipedAt.current = 0
        if (!can || event.pointerType === 'mouse') return
        drag.current = { x: event.clientX, y: event.clientY, from: offset, on: false }
      },
      onPointerMove(event: PointerEvent<HTMLElement>) {
        const was = drag.current
        if (!was) return
        const dx = event.clientX - was.x
        const dy = event.clientY - was.y
        if (!was.on) {
          // Up or down, it's the list scrolling.
          if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) drag.current = null
          if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return
          was.on = true
          setDragging(true)
          try {
            event.currentTarget.setPointerCapture(event.pointerId)
          } catch {
            // Not a pointer the page knows of: it goes on without.
          }
        }
        setOffset(Math.max(-width() * 1.15, Math.min(0, was.from + dx)))
      },
      onPointerUp: end,
      onPointerCancel: end,
    },
  }
}

type Changes = Parameters<typeof changeSubmission>[1]
const field = 'mt-1 h-9 w-full rounded-lg border border-line bg-paper px-2.5 text-[14px] text-ink outline-none focus:border-ink pointer-coarse:h-11 pointer-coarse:text-[16px]'
// A date without the system's look: with it, an iPhone keeps a date's padding outside its width, and it ran past the
// sheet's edge (the device check of 19 December). Tapped, it still raises the system's own picker.
const dateField = `${field} appearance-none`

/**
 * A submission's form, a sheet of its own over the screen, rising from the bottom on a phone: where it went and when,
 * what came back and when, a day to follow up, and a note. A new one's sent today, followed up 90 days on.
 */
function SubmissionForm({ submission, of, onSave, onDelete, onDone }: { submission?: Submission; of: string; onSave: (changes: Changes) => void; onDelete?: () => void; onDone: () => void }) {
  const today = localDay(Date.now())
  const [where, setWhere] = useState(submission?.where ?? '')
  const [sent, setSent] = useState(submission?.sent ?? today)
  const [answer, setAnswer] = useState<Answer>(submission ? answerOf(submission) : 'waiting')
  const [answered, setAnswered] = useState(submission?.answered ?? '')
  const [followUp, setFollowUp] = useState(submission ? (submission.followUp ?? '') : followUpAfter(today))
  const [note, setNote] = useState(submission?.note ?? '')
  const heard = answer !== 'waiting'
  const title = submission ? (submission.where ?? 'Somewhere') : 'Add a submission'
  // Anything in it changed, a press outside it no longer closes it: over a phone's keyboard, the dimmed screen is where
  // one taps to put the keyboard down, and what was typed went with it (the audit of 19 December).
  const [changed, setChanged] = useState(false)

  function save(event: FormEvent) {
    event.preventDefault()
    onSave({ where, sent: sent || null, answer, answered: heard ? answered || today : null, followUp: followUp || null, note: note || null })
  }

  return (
    <Sheet
      label={title}
      onClose={onDone}
      pressOutside={!changed}
      // As high as the screen, and after it on the page: over it, and under Plus's offer, which comes after both
      // (App). Higher, the offer asked for as one's added came up under it, out of reach (the review of 19 December).
      overlay="z-50 flex items-center justify-center bg-black/30 phone:items-end"
      focusOnTouch
      className="nib-pop nib-form-sheet max-h-[calc(100dvh-2rem)] w-[min(420px,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-line bg-paper p-5 shadow-[0_30px_80px_rgba(10,20,40,0.25)] phone:w-full phone:rounded-b-none phone:border-x-0 phone:border-b-0 phone:pb-[max(1.25rem,env(safe-area-inset-bottom))]"
    >
      <form onSubmit={save} onChange={() => setChanged(true)} className="flex flex-col gap-3">
        <div>
          <div className="truncate text-[17px] font-semibold tracking-[-0.01em]">{title}</div>
          <div className="truncate text-[12.5px] text-muted">{of}</div>
        </div>
        <label className="text-[12.5px] text-muted">
          Where it went
          <input value={where} onChange={(event) => setWhere(event.target.value)} maxLength={LINE_MAX} placeholder="A magazine, a contest, an agent" className={field} />
        </label>
        <label className="text-[12.5px] text-muted">
          Sent
          <input type="date" value={sent} onChange={(event) => setSent(event.target.value)} className={dateField} />
        </label>
        <label className="text-[12.5px] text-muted">
          What came back
          <select value={answer} onChange={(event) => setAnswer(event.target.value as Answer)} className={field}>
            {ANSWERS.map((one) => (
              <option key={one} value={one}>
                {ANSWER_WORDS[one]}
              </option>
            ))}
          </select>
        </label>
        {heard && (
          <label className="text-[12.5px] text-muted">
            When
            <input type="date" value={answered || today} onChange={(event) => setAnswered(event.target.value)} className={dateField} />
          </label>
        )}
        <label className="text-[12.5px] text-muted">
          Follow up
          <input type="date" value={followUp} onChange={(event) => setFollowUp(event.target.value)} className={dateField} />
        </label>
        {!heard && followUp && <p className="-mt-1.5 text-[12px] leading-[1.5] text-muted">Nib reminds you that morning, while you’re still waiting.</p>}
        <label className="text-[12.5px] text-muted">
          Note
          <textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={NOTE_MAX} rows={3} className={`${field} h-auto py-1.5`} />
        </label>
        <div className="mt-1 flex items-center justify-between gap-3">
          {onDelete ? (
            <button type="button" onClick={onDelete} className="nib-tap cursor-pointer text-[13px] text-muted hover:text-ink pointer-coarse:min-h-11">
              Delete this submission
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button type="button" onClick={onDone} className="nib-tap cursor-pointer rounded-lg border border-line px-3.5 py-1.5 text-[13px] hover:bg-item-hover pointer-coarse:min-h-11">
              Cancel
            </button>
            <button type="submit" disabled={!where.trim()} className="nib-tap cursor-pointer rounded-lg bg-ink px-3.5 py-1.5 text-[13px] font-medium text-paper disabled:cursor-default disabled:opacity-50 pointer-coarse:min-h-11">
              {submission ? 'Save' : 'Add'}
            </button>
          </div>
        </div>
      </form>
    </Sheet>
  )
}
