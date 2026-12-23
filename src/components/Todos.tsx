import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { addDays } from '../lib/earning'
import { addList, addTodo, changeTodo, clearDone, listsOf, readTodos, removeList, removeTodo, renameList, restoreTodo, useTodos, type Todo, type TodoChanges, type Todos as All } from '../lib/todoStore'
import { countIn, dueWords, shownIn, timeWords, todayIs, type Place, type Shown } from '../lib/todoViews'
import { macApp } from '../lib/platform'
import { MacTime } from './MacTime'
import { Sheet } from './Sheet'

/**
 * To-dos, a feature of their own (lib/todoStore), from the button in the
 * library's bar: the lists down the side, Today, Upcoming, the general list
 * and the writer's own, and the one picked beside them. On a phone, the lists
 * first, then one of them, with the way back. Every change is kept at once.
 */
export function Todos({ onClose, startAt }: { onClose: () => void; startAt?: { id: string } }) {
  const all = useTodos()
  const today = useToday()
  const [place, setPlace] = useState<Place>(() => placeOf(startAt?.id, readTodos(), todayIs()))
  // On a phone: the lists, or the one picked.
  const [inList, setInList] = useState(startAt !== undefined)
  const [editing, setEditing] = useState<string | null>(startAt?.id ?? null)
  const [undo, setUndo] = useState<{ said: string; run: () => void } | null>(null)
  useEffect(() => {
    if (!undo) return
    const timer = setTimeout(() => setUndo(null), 6000)
    return () => clearTimeout(timer)
  }, [undo])

  const lists = listsOf(all)
  // The list shown, deleted on another device: the general list in its place, where what's added then goes.
  if (place.kind === 'list' && place.list !== undefined && !lists.some((list) => list.id === place.list)) setPlace({ kind: 'list' })
  const go = (next: Place) => {
    setPlace(next)
    setInList(true)
    setEditing(null)
  }
  const name = nameOf(place, all)
  // The focus kept in To-dos as a step back takes away the field it was in: left nowhere, the same Escape reached
  // Sheet's key for a lost focus too, and closed To-dos.
  const sheet = useRef<HTMLDivElement>(null)
  const back = (step: () => void) => {
    sheet.current?.focus()
    step()
  }

  function tick(todo: Shown, done: boolean) {
    changeTodo(todo.id, { done })
    if (done) setUndo({ said: `Done: ${todo.text}`, run: () => changeTodo(todo.id, { done: false }) })
  }
  function remove(todo: Shown) {
    const { id, ...was } = todo
    removeTodo(id)
    setEditing(null)
    setUndo({ said: `Deleted: ${todo.text}`, run: () => restoreTodo(id, was as Todo) })
  }

  return (
    <Sheet
      label="To-dos"
      onClose={onClose}
      ref={sheet}
      // A step back, where there's one: a to-do's details closed, or on a phone the lists again. Otherwise To-dos closes.
      onEscape={editing ? () => back(() => setEditing(null)) : inList && matchMedia(PHONE).matches ? () => back(() => setInList(false)) : undefined}
      overlay="z-50 flex items-center justify-center bg-black/30 phone:items-stretch"
      focusOnTouch
      className="nib-pop flex h-[min(720px,calc(100dvh-4rem))] w-[min(820px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_30px_80px_rgba(10,20,40,0.25)] phone:h-auto phone:w-full phone:rounded-none phone:border-0 phone:pt-[env(safe-area-inset-top)] phone:pr-[env(safe-area-inset-right)] phone:pb-[env(safe-area-inset-bottom)] phone:pl-[env(safe-area-inset-left)]"
    >
      <div className="flex min-h-[52px] shrink-0 items-center justify-between gap-2 border-b border-line px-4 py-2">
        {inList ? (
          <button onClick={() => setInList(false)} className="nib-tap -ml-1 hidden cursor-pointer items-center gap-1 rounded-md px-1 py-1 text-[15px] text-accent pointer-coarse:min-h-11 phone:flex">
            <span aria-hidden className="text-[22px] leading-none">
              ‹
            </span>
            Lists
          </button>
        ) : null}
        <h2 className={`text-[17px] font-semibold tracking-[-0.01em] ${inList ? 'phone:hidden' : ''}`}>To-dos</h2>
        <button onClick={onClose} className="nib-tap cursor-pointer text-[15px] font-semibold text-accent pointer-coarse:min-h-11">
          Done
        </button>
      </div>
      <div className="flex min-h-0 flex-1">
        <nav aria-label="Lists" className={`w-[220px] shrink-0 overflow-y-auto border-r border-line bg-shell p-2 phone:w-full phone:border-0 phone:bg-paper ${inList ? 'phone:hidden' : ''}`}>
          <PlaceRow label="Today" count={countIn(all, { kind: 'today' }, today)} current={place.kind === 'today'} onClick={() => go({ kind: 'today' })} />
          <PlaceRow label="Upcoming" count={countIn(all, { kind: 'upcoming' }, today)} current={place.kind === 'upcoming'} onClick={() => go({ kind: 'upcoming' })} />
          <div className="mx-2 mt-4 mb-1 text-[11px] font-semibold tracking-[0.06em] text-muted uppercase">Lists</div>
          <PlaceRow label="To-dos" count={countIn(all, { kind: 'list' }, today)} current={place.kind === 'list' && place.list === undefined} onClick={() => go({ kind: 'list' })} />
          {lists.map((list) => (
            <PlaceRow key={list.id} label={list.name} count={countIn(all, { kind: 'list', list: list.id }, today)} current={place.kind === 'list' && place.list === list.id} onClick={() => go({ kind: 'list', list: list.id })} />
          ))}
          <NewList onMade={(id) => go({ kind: 'list', list: id })} />
        </nav>
        <section aria-label={name} className={`flex min-w-0 flex-1 flex-col ${inList ? '' : 'phone:hidden'}`}>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-6 phone:px-4">
            <ListHead place={place} name={name} all={all} onGone={() => go({ kind: 'list' })} />
            <ListBody all={all} place={place} today={today} editing={editing} setEditing={setEditing} onTick={tick} onRemove={remove} />
          </div>
          <AddTodo place={place} today={today} />
        </section>
      </div>
      {undo && (
        <div role="status" className="flex shrink-0 items-center gap-3 border-t border-line px-4 py-2 text-[13px]">
          <span className="min-w-0 flex-1 truncate">{undo.said}</span>
          <button
            onClick={() => {
              undo.run()
              setUndo(null)
            }}
            className="nib-tap cursor-pointer font-semibold text-accent pointer-coarse:min-h-11"
          >
            Undo
          </button>
        </div>
      )}
    </Sheet>
  )
}

/** Where To-dos shows one thing at a time, as the `phone:` variant (index.css). */
const PHONE = '(max-width: 639px), (pointer: coarse) and (max-height: 500px)'

/** The day it is, kept up to date over midnight and as Nib comes back. */
function useToday() {
  const [today, setToday] = useState(todayIs)
  useEffect(() => {
    const look = () => setToday(todayIs())
    const timer = setInterval(look, 60_000)
    document.addEventListener('visibilitychange', look)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', look)
    }
  }, [])
  return today
}

/** Where a to-do is shown: its list, or the general one. */
function placeOf(id: string | undefined, all: All, today: string): Place {
  const todo = id ? all[id] : undefined
  if (!todo || !('text' in todo)) return { kind: 'today' }
  if (todo.due === today && todo.done === undefined) return { kind: 'today' }
  return { kind: 'list', list: todo.list && all[todo.list] && 'list' in all[todo.list] ? todo.list : undefined }
}

function nameOf(place: Place, all: All): string {
  if (place.kind === 'today') return 'Today'
  if (place.kind === 'upcoming') return 'Upcoming'
  const list = place.list ? all[place.list] : undefined
  return list && 'name' in list ? list.name : 'To-dos'
}

function PlaceRow({ label, count, current, onClick }: { label: string; count: number; current: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-current={current ? 'page' : undefined}
      className={`nib-tap flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[14px] pointer-coarse:min-h-11 phone:py-2.5 phone:text-[16px] ${current ? 'bg-item-active font-semibold phone:bg-transparent phone:font-normal' : 'hover:bg-item-hover'}`}
    >
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count > 0 && <span className="text-[12.5px] text-muted tabular-nums">{count}</span>}
      <span aria-hidden className="hidden text-[18px] leading-none text-faint phone:inline">
        ›
      </span>
    </button>
  )
}

function NewList({ onMade }: { onMade: (id: string) => void }) {
  const [naming, setNaming] = useState(false)
  const [name, setName] = useState('')
  if (!naming)
    return (
      <button onClick={() => setNaming(true)} className="nib-tap mt-1 flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[14px] text-accent pointer-coarse:min-h-11">
        + New list
      </button>
    )
  const make = () => {
    const id = addList(name)
    setNaming(false)
    setName('')
    if (id) onMade(id)
  }
  return (
    <input
      autoFocus
      aria-label="New list’s name"
      placeholder="Name"
      value={name}
      maxLength={60}
      onChange={(event) => setName(event.target.value)}
      onBlur={make}
      onKeyDown={(event) => {
        if (returned(event)) make()
        if (event.key === 'Escape') {
          event.stopPropagation()
          setNaming(false)
        }
      }}
      className="mt-1 w-full rounded-lg border border-line bg-paper px-2.5 py-1.5 text-[14px] outline-none focus:border-ink pointer-coarse:text-[16px] phone:text-[16px]"
    />
  )
}

function ListHead({ place, name, all, onGone }: { place: Place; name: string; all: All; onGone: () => void }) {
  const own = place.kind === 'list' && place.list !== undefined ? place.list : null
  const [renaming, setRenaming] = useState(false)
  const [asking, setAsking] = useState(false)
  useEffect(() => {
    setRenaming(false)
    setAsking(false)
  }, [own])
  const count = own ? Object.values(all).filter((one) => 'text' in one && one.list === own).length : 0
  return (
    <div className="mb-3">
      <div className="flex items-center gap-3">
        {renaming && own ? (
          <input
            autoFocus
            aria-label="List’s name"
            defaultValue={name}
            maxLength={60}
            onBlur={(event) => {
              renameList(own, event.target.value)
              setRenaming(false)
            }}
            onKeyDown={(event) => {
              if (returned(event)) event.currentTarget.blur()
              if (event.key === 'Escape') {
                event.stopPropagation()
                setRenaming(false)
              }
            }}
            className="min-w-0 flex-1 rounded-md border border-line px-2 py-0.5 text-[24px] font-bold outline-none focus:border-ink"
          />
        ) : (
          <h3 className="min-w-0 flex-1 truncate text-[26px] font-bold tracking-[-0.02em]">{name}</h3>
        )}
        {own && !renaming && (
          <>
            <button onClick={() => setRenaming(true)} className="nib-tap cursor-pointer text-[13px] text-muted hover:text-ink pointer-coarse:min-h-11">
              Rename
            </button>
            <button onClick={() => setAsking(true)} className="nib-tap cursor-pointer text-[13px] text-muted hover:text-ink pointer-coarse:min-h-11">
              Delete
            </button>
          </>
        )}
      </div>
      {asking && own && (
        <div role="alertdialog" aria-label={`Delete ${name}?`} className="mt-2 flex flex-wrap items-center gap-3 rounded-lg border border-line px-3 py-2 text-[13px]">
          <span className="min-w-0 flex-1">{count ? `Delete ${name} and its ${count === 1 ? 'to-do' : `${count} to-dos`}?` : `Delete ${name}?`}</span>
          <button onClick={() => setAsking(false)} className="nib-tap cursor-pointer text-muted pointer-coarse:min-h-11">
            Cancel
          </button>
          <button
            onClick={() => {
              removeList(own)
              onGone()
            }}
            className="nib-tap cursor-pointer rounded-md bg-ink px-3 py-1 font-medium text-paper pointer-coarse:min-h-11"
          >
            Delete
          </button>
        </div>
      )}
    </div>
  )
}

function ListBody({ all, place, today, editing, setEditing, onTick, onRemove }: { all: All; place: Place; today: string; editing: string | null; setEditing: (id: string | null) => void; onTick: (todo: Shown, done: boolean) => void; onRemove: (todo: Shown) => void }) {
  const { sections, done } = shownIn(all, place, today)
  // Open from the start for a done one opened at, from search.
  const [showingDone, setShowingDone] = useState(() => editing !== null && done.some((todo) => todo.id === editing))
  const empty = sections.every((section) => section.todos.length === 0)
  const row = (todo: Shown) => (
    <TodoRow key={todo.id} todo={todo} all={all} place={place} today={today} editing={editing === todo.id} onEdit={() => setEditing(editing === todo.id ? null : todo.id)} onTick={onTick} onRemove={onRemove} />
  )
  return (
    <>
      {empty && <p className="py-6 text-[14px] text-muted">{EMPTY[place.kind]}</p>}
      {sections.map((section, i) =>
        section.todos.length ? (
          <div key={section.title ?? i} className="mb-3">
            {section.title && <h4 className={`mt-2 mb-1 text-[12px] font-semibold tracking-[0.04em] uppercase ${section.title === 'Overdue' ? 'text-accent' : 'text-muted'}`}>{section.title}</h4>}
            <ul>{section.todos.map(row)}</ul>
          </div>
        ) : null,
      )}
      {done.length > 0 && (
        <div className="mt-4">
          <div className="flex items-center gap-3">
            <button onClick={() => setShowingDone(!showingDone)} aria-expanded={showingDone} className="nib-tap cursor-pointer text-[13px] font-semibold text-muted hover:text-ink pointer-coarse:min-h-11">
              <span className="flex items-center gap-1">
                <svg aria-hidden="true" width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={showingDone ? 'rotate-90' : ''}>
                  <path d="m4.5 2.5 3.5 3.5-3.5 3.5" />
                </svg>
                {`Done (${done.length})`}
              </span>
            </button>
            <span className="flex-1" />
            {showingDone && place.kind === 'list' && (
              <button onClick={() => clearDone(place.list)} className="nib-tap cursor-pointer text-[13px] text-muted hover:text-ink pointer-coarse:min-h-11">
                Clear done
              </button>
            )}
          </div>
          {showingDone && <ul className="mt-1">{done.map(row)}</ul>}
        </div>
      )}
    </>
  )
}

const EMPTY: Record<Place['kind'], string> = {
  today: 'Nothing due today. Anything you add below is due today.',
  upcoming: 'Nothing coming up. Give a to-do a day after today, and it shows here.',
  list: 'Nothing to do here yet. Add a to-do below.',
}

function TodoRow({ todo, all, place, today, editing, onEdit, onTick, onRemove }: { todo: Shown; all: All; place: Place; today: string; editing: boolean; onEdit: () => void; onTick: (todo: Shown, done: boolean) => void; onRemove: (todo: Shown) => void }) {
  const done = todo.done !== undefined
  const lists = listsOf(all)
  // Its list said where it isn't the list shown.
  const listName = place.kind !== 'list' && todo.list ? lists.find((list) => list.id === todo.list)?.name : undefined
  // Not the day where its heading says it, Today's and Upcoming's: the time alone, if it has one.
  const headed = (place.kind === 'today' && todo.due === today) || (place.kind === 'upcoming' && todo.done === undefined)
  const due = !todo.due ? null : headed ? (todo.time ? timeWords(todo.time) : null) : dueWords(todo.due, todo.time, today)
  return (
    <li className="border-b border-line">
      <div className="flex min-h-11 items-center gap-2">
        <button
          role="checkbox"
          aria-checked={done}
          aria-label={todo.text}
          onClick={() => onTick(todo, !done)}
          className="nib-tap flex size-8 shrink-0 cursor-pointer items-center justify-center pointer-coarse:size-11"
        >
          <span aria-hidden className={`flex size-[18px] items-center justify-center rounded-full border-[1.5px] ${done ? 'border-accent bg-accent text-paper' : 'border-faint'}`}>
            {done && (
              <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m2.5 6.2 2.3 2.3 4.7-5" />
              </svg>
            )}
          </span>
        </button>
        <button onClick={onEdit} aria-expanded={editing} className="nib-tap flex min-w-0 flex-1 cursor-pointer flex-col py-1.5 text-left">
          <span className={`text-[15px] leading-[1.35] ${done ? 'text-muted line-through' : ''}`}>{todo.text}</span>
          {(due || listName || todo.note) && (
            <span className="mt-0.5 flex flex-wrap gap-x-2 text-[12.5px] text-muted">
              {due && <span className={!done && todo.due! < today ? 'text-accent' : ''}>{due}</span>}
              {listName && <span>{listName}</span>}
              {todo.note && <span className="truncate">{todo.note.split('\n')[0]}</span>}
            </span>
          )}
        </button>
      </div>
      {editing && <TodoEditor todo={todo} all={all} onRemove={() => onRemove(todo)} />}
    </li>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex items-center gap-3 text-[13px]">
      <span className="w-12 shrink-0 text-muted">{label}</span>
      {children}
    </label>
  )
}

// 16px where a touch types: smaller, iOS zooms the page in to a field as it's tapped.
/**
 * A Return that is the writer's own, not the keyboard's picking a word from its choices (Japanese, Chinese): taken as
 * theirs, it made the list or closed the field with the words half written (the audit of 15 December). WebKit says
 * the composing is over by then, and gives the key code 229.
 */
const returned = (event: KeyboardEvent) => event.key === 'Enter' && !event.nativeEvent.isComposing && event.keyCode !== 229

const INPUT = 'min-w-0 flex-1 rounded-md border border-line bg-paper px-2 py-1 text-[14px] outline-none focus:border-ink pointer-coarse:min-h-11 pointer-coarse:text-[16px] phone:text-[16px]'

function TodoEditor({ todo, all, onRemove }: { todo: Shown; all: All; onRemove: () => void }) {
  const lists = listsOf(all)
  const { id } = todo
  // What's been typed and not yet kept: kept as its field is left, and as the details close, however they close
  // (Escape, Done, a press outside), so nothing typed is lost. A day or time only once it's whole: one part of
  // it typed is no day at all yet, and was taking the day and time off.
  const pending = useRef<TodoChanges>({})
  const keepTyped = useCallback(() => {
    const changes = pending.current
    pending.current = {}
    if (Object.keys(changes).length) changeTodo(id, changes)
  }, [id])
  useEffect(() => keepTyped, [keepTyped])
  const day = useRef<HTMLInputElement>(null)
  const whole = (input: HTMLInputElement) => !input.validity.badInput
  return (
    <div className="mb-3 ml-10 flex flex-col gap-2 rounded-lg bg-shell p-3 phone:ml-0">
      <Field label="To-do">
        <input
          aria-label="To-do"
          defaultValue={todo.text}
          maxLength={500}
          onChange={(event) => void (pending.current.text = event.target.value)}
          onBlur={keepTyped}
          onKeyDown={(event) => returned(event) && event.currentTarget.blur()}
          className={INPUT}
        />
      </Field>
      <Field label="Day">
        <input
          ref={day}
          type="date"
          aria-label="Day"
          defaultValue={todo.due ?? ''}
          onChange={(event) => whole(event.target) && void (pending.current.due = event.target.value || null)}
          onBlur={keepTyped}
          className={INPUT}
        />
        {/* Kept in its place with no day, unseen: gone, the Day field widened under the finger, and on an iPhone the
            same tap opened its calendar, which put today back in as it closed. */}
        <button
          disabled={!todo.due}
          onClick={() => {
            delete pending.current.due
            if (day.current) day.current.value = ''
            changeTodo(id, { due: null })
          }}
          className={`nib-tap cursor-pointer text-muted hover:text-ink pointer-coarse:min-h-11 ${todo.due ? '' : 'invisible'}`}
        >
          No day
        </button>
      </Field>
      {todo.due && (
        <Field label="Time">
          {/* The Mac's wheel isn't allowed there and ended Nib (components/MacTime). A menu's pick is whole: kept at once. */}
          {macApp ? (
            <MacTime optional defaultValue={todo.time ?? ''} label="Time" onChange={(next) => ((pending.current.time = next || null), keepTyped())} className={INPUT} />
          ) : (
            <input
              type="time"
              aria-label="Time"
              defaultValue={todo.time ?? ''}
              onChange={(event) => whole(event.target) && void (pending.current.time = event.target.value || null)}
              onBlur={keepTyped}
              className={INPUT}
            />
          )}
        </Field>
      )}
      <Field label="List">
        <select aria-label="List" value={todo.list && lists.some((list) => list.id === todo.list) ? todo.list : ''} onChange={(event) => changeTodo(id, { list: event.target.value || null })} className={INPUT}>
          <option value="">To-dos</option>
          {lists.map((list) => (
            <option key={list.id} value={list.id}>
              {list.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Note">
        <textarea aria-label="Note" defaultValue={todo.note ?? ''} rows={2} maxLength={2000} onChange={(event) => void (pending.current.note = event.target.value || null)} onBlur={keepTyped} className={`${INPUT} resize-none`} />
      </Field>
      <div className="flex justify-end">
        <button onClick={onRemove} className="nib-tap cursor-pointer text-[13px] text-muted hover:text-ink pointer-coarse:min-h-11">
          Delete to-do
        </button>
      </div>
    </div>
  )
}

/** The field to add one: in Today, due today; in Upcoming, tomorrow; in a list, that list. */
function AddTodo({ place, today }: { place: Place; today: string }) {
  const [text, setText] = useState('')
  const add = () => {
    const due = place.kind === 'today' ? today : place.kind === 'upcoming' ? addDays(today, 1) : undefined
    if (addTodo(text, { ...(due ? { due } : {}), ...(place.kind === 'list' && place.list ? { list: place.list } : {}) })) setText('')
  }
  return (
    <div className="shrink-0 border-t border-line px-5 py-2.5 phone:px-4">
      <input
        aria-label="Add a to-do"
        placeholder={place.kind === 'upcoming' ? 'Add a to-do for tomorrow' : 'Add a to-do'}
        value={text}
        maxLength={500}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (returned(event)) add()
        }}
        enterKeyHint="done"
        className="w-full rounded-lg border border-line bg-paper px-3 py-2 text-[15px] outline-none focus:border-ink pointer-coarse:text-[16px] phone:text-[16px]"
      />
    </div>
  )
}
