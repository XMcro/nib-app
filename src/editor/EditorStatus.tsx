import { useEffect, useReducer, useRef, useState } from 'react'
import { Fragment, type Node } from '@tiptap/pm/model'
import type { EditorState } from '@tiptap/pm/state'
import { type Editor, useEditorState } from '@tiptap/react'
import type { Goal, Item } from '../db/db'
import { describeGoal, MAX_GOAL_WORDS } from '../lib/documentGoal'
import type { DailyGoal } from '../lib/goal'
import { MAX_SPRINT_MINUTES, SPRINT_LENGTHS, type Sprint, type SprintDone } from '../lib/sprint'
import { useLook } from '../lib/look'
import { touchApp } from '../lib/platform'
import { pageCount } from '../lib/fountain'
import { countCharacters, countWords, describeCount } from '../lib/stats'
import { screenplayKey } from './Screenplay'
import { relativeTime } from '../lib/time'
import { reasonAt, styleChecking, styleTaste, styleUnderlined, suggestions } from './styleCheck/plugin'

/**
 * A document's goal and sprints, which are Nib Plus. Passed only in the app,
 * where Plus is sold; without Plus they are a single row that leads to
 * Billing. The daily goal is free, and comes in as `goal`.
 */
export type GoalControls = {
  plus: boolean
  /** Sprints and goals turned off (lib/features): none is begun here. A goal there is still changed and taken off, a sprint running still ended. */
  off?: boolean
  /** A writing group's sprint joined (groups/useGroupSprint): its time and words shown without Plus too. */
  inGroupSprint?: boolean
  sprint: Sprint | null
  sprintDone: SprintDone | null
  onSetGoal: (goal: Goal | null) => void
  onStartSprint: (minutes: number) => void
  onStopSprint: () => void
  onDismissSprint: () => void
  /** Something here that's Plus's, asked for without it: Plus, saying why. */
  onPlus: (reason: string) => void
  /** From the palette: open the panel at one of its forms. `at` makes a repeat a new request. */
  request: { form: 'goal' | 'sprint'; at: number } | null
}

/**
 * The only always-on chrome in the editor pane, and deliberately the quietest
 * thing on screen. Clicking it opens the rest of what is known about the note.
 */
export function EditorStatus({
  editor,
  item,
  goal,
  goals,
  readOnly,
  screenplay = false,
}: {
  editor: Editor
  item?: Item
  goal?: DailyGoal | null
  goals?: GoalControls
  readOnly?: boolean
  /** A screenplay's length is its pages, about a minute each (lib/fountain pageCount). */
  screenplay?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState<'goal' | 'sprint' | null>(null)
  const look = useLook()
  const here = useRef<HTMLDivElement>(null)

  // Put away by a press anywhere else, or Escape, as the library's view picker is (components/Library). Only its own button shut it.
  useEffect(() => {
    if (!open) return
    const away = (event: Event) => {
      if (!here.current?.contains(event.target as globalThis.Node)) setOpen(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      setOpen(false)
      // From a field in it, back on its button; from the text, left there.
      if (here.current?.contains(document.activeElement)) here.current.querySelector<HTMLButtonElement>(':scope > button')?.focus()
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', escape, true)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', escape, true)
    }
  }, [open])

  const watched = useEditorState({
    editor,
    selector: ({ editor }) => ({
      ...countedIn(editor.state.doc, open),
      // Words chosen, while they can be seen: with the text in focus, or in
      // text that's read-only, which can't have it. Not while the count is hidden.
      chosen: look.wordCount && !editor.state.selection.empty && (editor.isFocused || !editor.isEditable) ? wordsChosen(editor.state) : null,
      styleOn: styleChecking(editor.state),
      // Without Nib Plus the check counts, and underlines only the first few (`taste`).
      count: styleChecking(editor.state) && !styleUnderlined(editor.state) ? suggestions(editor.state) : null,
      taste: styleTaste(editor.state),
      // A touch screen can't hover an underline, so its reason shows here
      // while the caret is in it.
      reason: touchApp ? reasonAt(editor.state, editor.state.selection.from) : null,
      pages: screenplay ? pageCount(screenplayKey.getState(editor.state)?.lines ?? []) : null,
    }),
  })
  const pages = watched?.pages ?? null
  const words = watched?.words ?? 0
  const chosen = watched?.chosen ?? null

  // A palette request is new each time, even for the same form. App keeps the
  // last for good and this remounts with every document, so the one it mounted
  // with was for a document before this one.
  const requested = goals?.request
  const mountedWith = useRef(requested)
  useEffect(() => {
    if (!requested || requested === mountedWith.current) return
    setOpen(true)
    setForm(requested.form)
  }, [requested])

  // The time left only needs to move while a sprint is under way.
  const [, tick] = useReducer((n: number) => n + 1, 0)
  const sprints = Boolean(goals?.plus || goals?.inGroupSprint)
  const running = Boolean(sprints && goals!.sprint)
  useEffect(() => {
    if (!running) return
    const timer = setInterval(tick, 15_000)
    return () => clearInterval(timer)
  }, [running])

  const now = Date.now()
  const target = goals?.plus ? item?.goal : null
  const sprint = sprints ? goals!.sprint : null
  const done = sprints ? goals!.sprintDone : null
  const met = goal && goal.written >= goal.goal
  const days = goal?.streak ? `${goal.streak} ${goal.streak === 1 ? 'day' : 'days'} in a row` : ''

  let line: string
  if (chosen !== null) {
    line = `${chosen.toLocaleString()} of ${describeWords(words)}`
  } else if (watched?.reason) {
    line = watched.reason
  } else if (sprint) {
    const left = Math.max(1, Math.ceil((sprint.endsAt - now) / 60_000))
    line = `Sprint · ${describeWords(sprint.written)} · ${left} min left`
  } else if (done) {
    line = `Sprint done · ${describeWords(done.written)} in ${done.minutes} min`
  } else {
    line = target ? describeGoal(target, words, now) : pages !== null ? describePages(pages, words) : describeCount(words)
    if (typeof watched?.count === 'number') line += ` · ${describeSuggestions(watched.count)}`
    if (goal) line += met ? ` · Goal met${days ? ` · ${days}` : ''}` : ` · ${goal.written.toLocaleString()} of ${goal.goal.toLocaleString()} today`
  }

  // Hidden in Settings → Writing, the line still comes when asked for (the palette's
  // goal and sprint commands open its panel), and while a sprint's time runs.
  if (typeof item?.archivedAt === 'number') line = `Archived · ${line}`
  if (item?.template === true) line = `Template · ${line}`
  // Said whatever Customize hides: that it can't be changed, and that it's on this device only (db Item.deviceOnly).
  const said = [item?.deviceOnly === true && 'This device only', readOnly && 'Read-only'].filter(Boolean).join(' · ')
  if (said) line = look.wordCount ? `${said} · ${line}` : said
  if (!look.wordCount && !open && !sprint && !said) return null

  return (
    // Fixed to the screen, so it has to keep clear of the home indicator and
    // the rounded corners itself: the app's own safe-area padding does not
    // reach a fixed element. And of a document open beside (App's main).
    // On an iPhone or iPad the keyboard and its bar lie over it while the
    // text has focus, which is when words are chosen: their count comes up
    // above the two (editor/FormatBar's --nib-above-bar).
    <div
      ref={here}
      style={touchApp && chosen !== null && editor.isFocused ? { bottom: 'calc(var(--nib-above-bar, 0px) + 0.5rem)' } : undefined}
      className="fixed right-[calc(1rem+env(safe-area-inset-right)+var(--nib-beside,0px))] bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-10 flex max-w-[calc(100vw-2rem-var(--nib-beside,0px))] flex-col items-end"
    >
      {open && (
        <div className="nib-float mb-2 min-w-[180px] origin-bottom-right rounded-md border border-line bg-paper p-3 text-[11px]">
          <dl>
            {pages !== null && <Row label="Pages" value={pages.toLocaleString()} />}
            <Row label="Words" value={chosen !== null ? `${chosen.toLocaleString()} of ${words.toLocaleString()}` : words.toLocaleString()} />
            <Row label="Characters" value={(watched?.characters ?? 0).toLocaleString()} />
            {target && <Row label="Goal" value={describeGoal(target, words, now)} />}
            {watched?.styleOn && (
              <Row label="Style" value={typeof watched.count === 'number' ? describeSuggestions(watched.count) : 'Checked on this device'} />
            )}
            {goal && (
              <>
                <Row label="Today" value={`${goal.written.toLocaleString()} of ${goal.goal.toLocaleString()} words`} />
                {days && <Row label="Goal met" value={days} />}
              </>
            )}
            {item && (
              <>
                <Row label="Kind" value={item.kind === 'note' ? 'Note' : 'Page'} />
                <Row label="Created" value={relativeTime(item.createdAt)} />
                <Row label="Edited" value={relativeTime(item.updatedAt)} />
              </>
            )}
          </dl>
          {typeof watched?.count === 'number' && watched.count > watched.taste && goals && (
            <button
              onClick={() => goals.onPlus('With Nib Plus, the style check underlines each suggestion in your text.')}
              className="nib-tap flex w-full cursor-pointer justify-between gap-6 py-[2px] text-left"
            >
              <span>{watched.taste ? 'See the rest underlined' : 'See them underlined'}</span>
              <span className="text-muted">Plus ›</span>
            </button>
          )}
          {goals && (goals.off ? goals.plus && (item?.goal || sprint !== null) : true) && (
            <div className="mt-2 border-t border-line pt-2">
              {goals.plus ? (
                <>
                  {item && (!goals.off || item.goal) && (
                    <GoalForm
                      goal={item.goal ?? null}
                      editing={form === 'goal'}
                      onEdit={(editing) => setForm(editing ? 'goal' : null)}
                      onSave={(next) => {
                        goals.onSetGoal(next)
                        setForm(null)
                      }}
                    />
                  )}
                  {(!goals.off || sprint !== null) && <SprintControls
                    running={sprint !== null}
                    choosing={form === 'sprint'}
                    onChoose={(choosing) => setForm(choosing ? 'sprint' : null)}
                    onStart={(minutes) => {
                      goals.onStartSprint(minutes)
                      setForm(null)
                    }}
                    onStop={goals.onStopSprint}
                  />}
                </>
              ) : (
                <button
                  onClick={() => goals.onPlus('Deadlines and sprints are part of Nib Plus, with a calendar of your writing days.')}
                  className="nib-tap flex w-full cursor-pointer justify-between gap-6 py-[2px] text-left"
                >
                  <span>Deadlines and sprints</span>
                  <span className="text-muted">Plus ›</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <button
        aria-expanded={open}
        onClick={() => {
          // The summary has been seen once it's clicked.
          if (done) goals?.onDismissSprint()
          setOpen((value) => !value)
        }}
        // On the paper, and a little round it: on a phone the line sits over the text, which scrolled through it (the audit of 2026-11-29).
        className="nib-tap cursor-pointer rounded-sm bg-paper text-[11px] text-muted ring-4 ring-paper hover:text-ink"
      >
        {line}
      </button>
    </div>
  )
}

/** What a block adds to the document's count: its words and characters, as the document's whole text has them, and whether it starts a line of that text. */
type Counted = { words: number; characters: number; line: boolean }
const counted = new WeakMap<Node, Counted>()

/** A block's count, read once. */
function countOf(block: Node): Counted {
  let count = counted.get(block)
  if (!count) {
    const text = Fragment.from(block).textBetween(0, block.nodeSize, '\n', ' ')
    // A line is a textblock, or a block that is a picture or a rule: one with none in it, the text has no line for.
    let line = block.isTextblock || block.isLeaf
    if (!line)
      block.descendants((node) => {
        line ||= node.isTextblock || (node.isBlock && node.isLeaf)
        return !line
      })
    counted.set(block, (count = { words: countWords(text), characters: countCharacters(text), line }))
  }
  return count
}

/**
 * The document's words, and its characters while they're shown: counted a
 * block at a time, each block once, as reading and counting the whole text
 * again on every key cost a long page 3 ms a key. Its whole text is as
 * `textBetween` reads it, with a line break between lines, which counts as a
 * character, and a space for a picture or a rule.
 */
function countedIn(doc: Node, characters: boolean): { words: number; characters: number | null } {
  let words = 0
  let letters = 0
  let lines = 0
  doc.forEach((block) => {
    const count = countOf(block)
    words += count.words
    letters += count.characters
    if (count.line) lines++
  })
  // Shown only in the panel: while it's shut, a letter typed into a word changes nothing to draw.
  return { words, characters: characters ? letters + Math.max(0, lines - 1) : null }
}

/**
 * The words chosen, counted as the document's are: a block chosen whole by
 * what it adds to that count, and only the text of the two ends read again,
 * so choosing to the end of a long page costs no more than the count does.
 * Each cell of a table's chosen ones is a range of its own.
 */
function wordsChosen({ doc, selection }: EditorState): number {
  let words = 0
  for (const { $from, $to } of selection.ranges) {
    const [from, to] = [$from.pos, $to.pos]
    doc.nodesBetween(from, to, (block, at) => {
      const end = at + block.nodeSize
      words += at >= from && end <= to ? countOf(block).words : countWords(doc.textBetween(Math.max(at, from), Math.min(end, to), '\n', ' '))
      return false
    })
  }
  return words
}

const describeWords = (n: number) => `${n.toLocaleString()} word${n === 1 ? '' : 's'}`
const describeSuggestions = (n: number) => (n ? `${n.toLocaleString()} suggestion${n === 1 ? '' : 's'}` : 'No suggestions')

const action = 'nib-tap cursor-pointer text-muted hover:text-ink'
const field = 'w-full min-w-0 rounded-[4px] border border-line bg-transparent px-1.5 py-0.5 text-[11px] outline-none pointer-coarse:text-[16px]'

/** The document's goal: what it is, and a small form to set, change or remove it. */
function GoalForm({
  goal,
  editing,
  onEdit,
  onSave,
}: {
  goal: Goal | null
  editing: boolean
  onEdit: (editing: boolean) => void
  onSave: (goal: Goal | null) => void
}) {
  if (!editing) {
    return (
      <button onClick={() => onEdit(true)} className={`${action} block py-[2px]`}>
        {goal ? 'Change the goal' : 'Set a goal for this'}
      </button>
    )
  }
  return <GoalEditor goal={goal} onCancel={() => onEdit(false)} onSave={onSave} />
}

/** Mounted afresh each time, so it starts from the goal as it is now, sync and all. A book's too (components/ManuscriptPanel), its date called something else beside who the book is by. */
export function GoalEditor({ goal, onCancel, onSave, dateLabel = 'By' }: { goal: Goal | null; onCancel: () => void; onSave: (goal: Goal | null) => void; dateLabel?: string }) {
  const [words, setWords] = useState(goal ? String(goal.words) : '')
  const [deadline, setDeadline] = useState(goal?.deadline ?? '')
  const count = Math.floor(Number(words))
  const valid = count >= 1 && count <= MAX_GOAL_WORDS
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (valid) onSave(deadline ? { words: count, deadline } : { words: count })
      }}
      className="flex flex-col gap-1.5 py-[2px]"
    >
      <label className="flex items-center justify-between gap-3">
        <span className="text-muted">Words</span>
        <input
          autoFocus
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_GOAL_WORDS}
          value={words}
          onChange={(event) => setWords(event.target.value)}
          aria-label="Goal, in words"
          className={`${field} max-w-[90px] text-right`}
        />
      </label>
      <label className="flex items-center justify-between gap-3">
        <span className="text-muted">{dateLabel}</span>
        <input
          type="date"
          value={deadline}
          onChange={(event) => setDeadline(event.target.value)}
          aria-label="Deadline, optional"
          // Without the system's look: with it, an iPhone keeps a date's padding outside its width, and it comes out
          // wider than this (the device check of 19 December, as the tracker's dates). Tapped, it still raises the system's own picker.
          className={`${field} max-w-[130px] appearance-none`}
        />
      </label>
      <div className="flex justify-end gap-3">
        {goal && (
          <button type="button" onClick={() => onSave(null)} className={action}>
            Remove
          </button>
        )}
        <button type="button" onClick={onCancel} className={action}>
          Cancel
        </button>
        <button type="submit" disabled={!valid} className={`${action} font-medium text-ink disabled:cursor-default disabled:text-faint`}>
          Save
        </button>
      </div>
    </form>
  )
}

/** Start a sprint of a set length or one of your own, or end the one under way. */
function SprintControls({
  running,
  choosing,
  onChoose,
  onStart,
  onStop,
}: {
  running: boolean
  choosing: boolean
  onChoose: (choosing: boolean) => void
  onStart: (minutes: number) => void
  onStop: () => void
}) {
  const [minutes, setMinutes] = useState('')

  if (running) {
    return (
      <button onClick={onStop} className={`${action} block py-[2px]`}>
        End the sprint
      </button>
    )
  }

  const count = Math.round(Number(minutes))
  const valid = count >= 1 && count <= MAX_SPRINT_MINUTES
  return (
    <div className="py-[2px]">
      <div className="flex items-center gap-2.5">
        <span className="flex-1 text-muted">Sprint</span>
        {SPRINT_LENGTHS.map((length) => (
          <button key={length} onClick={() => onStart(length)} aria-label={`Start a ${length}-minute sprint`} className={action}>
            {length} min
          </button>
        ))}
        <button onClick={() => onChoose(!choosing)} aria-expanded={choosing} className={action}>
          Other
        </button>
      </div>
      {choosing && (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (valid) onStart(count)
          }}
          className="mt-1.5 flex items-center justify-end gap-2"
        >
          <input
            autoFocus
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_SPRINT_MINUTES}
            value={minutes}
            onChange={(event) => setMinutes(event.target.value)}
            aria-label="Sprint length, in minutes"
            className={`${field} max-w-[60px] text-right`}
          />
          <span className="text-muted">min</span>
          <button type="submit" disabled={!valid} className={`${action} font-medium text-ink disabled:cursor-default disabled:text-faint`}>
            Start
          </button>
        </form>
      )}
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-6 py-[2px]">
      <dt className="text-muted">{label}</dt>
      <dd className="whitespace-nowrap">{value}</dd>
    </div>
  )
}

/** A screenplay's length: its pages, then its words. */
function describePages(pages: number, words: number): string {
  if (words === 0) return 'Empty'
  return `${pages.toLocaleString()} ${pages === 1 ? 'page' : 'pages'} · ${words.toLocaleString()} ${words === 1 ? 'word' : 'words'}`
}
