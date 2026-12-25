import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { addDays } from '../lib/earning'
import { FOLDER_ICONS } from '../lib/folderIcons'
import type { Look } from '../lib/folders'
import { ACCENTS, type Accent } from '../lib/look'
import { growFrom, play, splash } from '../lib/moments'
import { motion } from '../lib/motion'
import { usePhone } from '../lib/phone'
import { macApp, nativeApp } from '../lib/platform'
import { dateOf } from '../lib/time'
import { addList, addTodo, changeTodo, clearDone, listsOf, lookList, readTodos, removeList, removeTodo, renameList, restoreTodo, useTodos, type Todo, type TodoChanges, type Todos as All } from '../lib/todoStore'
import { countIn, dayOf, dueWords, shownIn, timeWords, todayIs, weekAhead, type Place, type Shown } from '../lib/todoViews'
import { MacTime } from './MacTime'
import { CategoryDot, FolderMark, LookChoices } from './Places'
import { Roll, SideViews } from './ScreenParts'
import { Sheet } from './Sheet'
import { Drops } from './TodosButton'

/**
 * To-dos, a feature of their own (lib/todoStore), from the ticked circle in the library's bar (components/TodosButton):
 * the lists down the side, Today, Upcoming, the general list and the writer's own, and the one picked beside them. On
 * a phone, the lists first, then one of them, with the way back. Every change is kept at once.
 *
 * A calm list (A, Docs/scope-1.21.0.md, chosen 18 December): Today with its date and how far the day has come, and
 * Overdue with a Today button on each; Upcoming by day, the week ahead in a strip; rows with a round tick, the time in
 * a column of its own, the list as a small tag, and the first line of a note. On iPad and Mac the field to add one is at
 * the top, with its day beside it; on a phone it's at the foot, by the keyboard, with Today and Pick a date. On a
 * phone a row is swiped: right to tick it, left to delete it.
 *
 * In motion (approved 18 December), all through lib/motion: grown from the bar's circle, and shrunk back into it; the
 * rows in one after another, the day's bar filling and its numbers rolling up. Ticked, the circle inks and pops, the
 * tick draws itself and a line's drawn through the words; a moment later, time to undo it, the row folds down into
 * Done. A row moved slides where it goes, one added drops in, and the last of the day brings "All done for today", with
 * drops of ink. The highlight glides between the lists, and the list shown slides in.
 */
export function Todos({ onClose, startAt, from, onPlus }: { onClose: () => void; startAt?: { id: string }; from?: { x: number; y: number }; /** Without Nib Plus: its offer, where a list's colour and icon are picked with it. */ onPlus?: () => void }) {
  const all = useTodos()
  const today = useToday()
  const phone = usePhone()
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
  // Those ticked here, kept where they were till their moment is through (TodoRow): what's kept has changed already.
  const [ticking, setTicking] = useState<string[]>([])
  // The opening's moment plays once, on the first list shown.
  const moved = useRef(false)
  // What's typed to add one, kept as another list is picked or the window's made narrower (the review of 19 December).
  // Kept, not drawn from: each letter would draw every list and row again (the audit of 19 December).
  const adding = useRef('')

  const lists = listsOf(all)
  // Room for a mark before each list's name once one has one, so the names stay in line.
  const marks = lists.some((list) => dressed(lookOf(list)))
  // The list shown, deleted on another device: the general list in its place, where what's added then goes.
  if (place.kind === 'list' && place.list !== undefined && !lists.some((list) => list.id === place.list)) setPlace({ kind: 'list' })
  const held = ticking.filter((id) => {
    const one = all[id]
    return one !== undefined && 'text' in one && one.done !== undefined
  })
  const view = held.length ? asOpen(all, held) : all
  const go = (next: Place) => {
    moved.current = true
    setPlace(next)
    setInList(true)
    setEditing(null)
    setTicking([])
  }
  const name = nameOf(place, all)
  // The focus kept in To-dos as a step back takes away the field it was in: left nowhere, the same Escape reached
  // Sheet's key for a lost focus too, and closed To-dos.
  const sheet = useRef<HTMLDivElement>(null)
  const back = (step: () => void) => {
    sheet.current?.focus()
    step()
  }

  // Grown from the bar's circle: from its place, as the screen is laid out. Once, as it opens.
  useLayoutEffect(() => {
    if (from && sheet.current) growFrom(sheet.current, from)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // And shrunk back into it as it closes; on a phone, down as it came up. However it's closed, once; and not at all if
  // another To-dos took its place as it went, opened at a to-do from a reminder (the review of 19 December).
  const closing = useRef(false)
  const here = useRef(true)
  useEffect(() => {
    here.current = true
    return () => void (here.current = false)
  }, [])
  function close() {
    if (closing.current) return
    closing.current = true
    const box = sheet.current
    const shrink = from && box ? play(box, phone ? [{ transform: 'none' }, { transform: 'translateY(100%)' }] : [{ transform: 'none', opacity: 1 }, { transform: 'scale(0.15)', opacity: 0 }], { duration: 280, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' }) : null
    if (!shrink) return onClose()
    play(box!.parentElement, [{ opacity: 1 }, { opacity: 0 }], { duration: 280, fill: 'forwards' })
    const gone = () => here.current && onClose()
    shrink.finished.then(gone, gone)
  }

  function tick(todo: Shown, done: boolean) {
    changeTodo(todo.id, { done })
    setTicking((was) => (done ? [...was, todo.id] : was.filter((id) => id !== todo.id)))
    if (done) setUndo({ said: `Done: ${todo.text}`, run: () => tick(todo, false) })
  }
  function remove(todo: Shown) {
    const { id } = todo
    // As it's kept, not as it's shown: one being ticked is shown still to do (the review of 19 December).
    const was = readTodos()[id] as Todo
    removeTodo(id)
    setEditing(null)
    setUndo({ said: `Deleted: ${todo.text}`, run: () => restoreTodo(id, was) })
  }
  const gone = (id: string) => setTicking((was) => was.filter((one) => one !== id))

  return (
    <Sheet
      label="To-dos"
      onClose={close}
      ref={sheet}
      // A step back, where there's one: a to-do's details closed, or on a phone the lists again. Otherwise To-dos closes.
      onEscape={editing ? () => back(() => setEditing(null)) : inList && phone ? () => back(() => setInList(false)) : undefined}
      overlay="z-50 flex items-center justify-center bg-black/30 phone:items-stretch"
      focusOnTouch
      className={`${from ? 'nib-grow' : 'nib-pop'} flex h-[min(720px,calc(100dvh-4rem))] w-[min(820px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_30px_80px_rgba(10,20,40,0.25)] phone:h-auto phone:w-full phone:rounded-none phone:border-0 phone:pt-[env(safe-area-inset-top)] phone:pr-[env(safe-area-inset-right)] phone:pb-[env(safe-area-inset-bottom)] phone:pl-[env(safe-area-inset-left)]`}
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
        <button onClick={close} className="nib-tap cursor-pointer text-[15px] font-semibold text-accent pointer-coarse:min-h-11">
          Done
        </button>
      </div>
      <div className="flex min-h-0 flex-1">
        <SideViews label="Lists" inView={inList}>
          <PlaceRow label="Today" count={countIn(view, { kind: 'today' }, today)} current={place.kind === 'today'} rise={!moved.current} onClick={() => go({ kind: 'today' })} />
          <PlaceRow label="Upcoming" count={countIn(view, { kind: 'upcoming' }, today)} current={place.kind === 'upcoming'} rise={!moved.current} onClick={() => go({ kind: 'upcoming' })} />
          <div className="mx-2 mt-4 mb-1 text-[11px] font-semibold tracking-[0.06em] text-muted uppercase">Lists</div>
          <PlaceRow label="To-dos" look={marks ? {} : undefined} count={countIn(view, { kind: 'list' }, today)} current={place.kind === 'list' && place.list === undefined} rise={!moved.current} onClick={() => go({ kind: 'list' })} />
          {lists.map((list) => (
            <PlaceRow key={list.id} label={list.name} look={marks ? lookOf(list) : undefined} count={countIn(view, { kind: 'list', list: list.id }, today)} current={place.kind === 'list' && place.list === list.id} rise={!moved.current} onClick={() => go({ kind: 'list', list: list.id })} />
          ))}
          <NewList onMade={(id) => go({ kind: 'list', list: id })} />
        </SideViews>
        <section aria-label={name} className={`flex min-w-0 flex-1 flex-col ${inList ? '' : 'phone:hidden'}`}>
          <div key={placeKey(place)} className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-6 phone:px-4 ${moved.current ? 'nib-swap' : ''}`}>
            <ListHead place={place} name={name} look={place.kind === 'list' ? lookOf(lists.find((list) => list.id === place.list)) : {}} view={view} today={today} rise={!moved.current} onGone={() => go({ kind: 'list' })} onPlus={onPlus} />
            {!phone && <AddTodo place={place} phone={false} kept={adding} />}
            <ListBody
              all={all}
              view={view}
              place={place}
              today={today}
              held={held}
              phone={phone}
              editing={editing}
              setEditing={setEditing}
              rise={!moved.current}
              onTick={tick}
              onRemove={remove}
              onGone={gone}
            />
          </div>
          {phone && <AddTodo place={place} phone kept={adding} />}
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

/**
 * The day it is, kept up to date over midnight and as Nib comes back; and read as it's drawn, so what's just been given
 * today's day (TodoRow, AddTodo), a moment after midnight, is shown under it (the audit of 19 December).
 */
function useToday() {
  const [, setToday] = useState(todayIs)
  useEffect(() => {
    const look = () => setToday(todayIs())
    const timer = setInterval(look, 60_000)
    document.addEventListener('visibilitychange', look)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', look)
    }
  }, [])
  return todayIs()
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

const placeKey = (place: Place) => (place.kind === 'list' ? `list:${place.list ?? ''}` : place.kind)

/** All of them, those `held` (ticked here, their moment not through) shown as they were, still to do. */
function asOpen(all: All, held: string[]): All {
  const shown = { ...all }
  for (const id of held) {
    const { done: _, ...open } = all[id] as Todo
    shown[id] = open
  }
  return shown
}

/** A list's colour and icon as this Nib has them (lib/todoStore): a name from a later Nib, or what every object has, is none here. */
const lookOf = (list: { color?: string; icon?: string } | undefined): Look => ({
  color: list?.color && Object.hasOwn(ACCENTS, list.color) ? (list.color as Accent) : undefined,
  icon: list?.icon && Object.hasOwn(FOLDER_ICONS, list.icon) ? list.icon : undefined,
})
const dressed = (look: Look) => look.color !== undefined || look.icon !== undefined

/** A list's mark, before its name: its icon in its colour, as a folder's is drawn, or a dot of its colour alone. Nothing with neither. */
function ListMark({ look, size = 14 }: { look: Look; size?: number }) {
  if (!dressed(look)) return null
  return (
    <span data-list-mark className="flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      {look.icon ? <FolderMark look={look} size={size} /> : <CategoryDot color={look.color!} size={Math.round(size * 0.6)} />}
    </span>
  )
}

/** `look`: a list's, with room kept for its mark though it has none; left out, no room. */
function PlaceRow({ label, look, count, current, rise, onClick }: { label: string; look?: Look; count: number; current: boolean; rise: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-current={current ? 'page' : undefined}
      className={`nib-tap relative flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[14px] pointer-coarse:min-h-11 phone:py-2.5 phone:text-[16px] ${current ? 'font-semibold phone:font-normal' : 'hover:bg-item-hover'}`}
    >
      {look && (
        <span aria-hidden className="flex w-3.5 shrink-0 justify-center">
          <ListMark look={look} />
        </span>
      )}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count > 0 && (
        <span className="text-[12.5px] text-muted">
          <Roll value={count} rise={rise} />
        </span>
      )}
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
      <button onClick={() => setNaming(true)} className="nib-tap relative mt-1 flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[14px] text-accent pointer-coarse:min-h-11">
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
      className="relative mt-1 w-full rounded-lg border border-line bg-paper px-2.5 py-1.5 text-[14px] outline-none focus:border-ink pointer-coarse:text-[16px] phone:text-[16px]"
    />
  )
}

/** "Friday, 18 December", as the device says it. */
const longDay = (day: string) => dateOf(day).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })

function ListHead({ place, name, look, view, today, rise, onGone, onPlus }: { place: Place; name: string; look: Look; view: All; today: string; rise: boolean; onGone: () => void; onPlus?: () => void }) {
  const own = place.kind === 'list' && place.list !== undefined ? place.list : null
  const [renaming, setRenaming] = useState(false)
  // Its colour and icon being picked, with Nib Plus: without it, what's set stays, and setting more asks for it, as a folder's does (components/Places).
  const [dressing, setDressing] = useState(false)
  const [asking, setAsking] = useState(false)
  const count = own ? Object.values(view).filter((one) => 'text' in one && one.list === own).length : 0
  const day = place.kind === 'today' ? dayOf(view, today) : null
  return (
    <div className="mb-3">
      {/* On a phone a list of the writer's own has its buttons under its name, which has the line to itself. */}
      <div className={`flex items-end gap-3 ${own ? 'phone:flex-wrap phone:gap-y-0' : ''}`}>
        <div className={`min-w-0 flex-1 ${own ? 'phone:basis-full' : ''}`}>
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
              className="w-full rounded-md border border-line px-2 py-0.5 text-[24px] font-bold outline-none focus:border-ink"
            />
          ) : (
            <div className="flex items-center gap-2">
              <ListMark look={look} size={22} />
              <h3 className="min-w-0 truncate text-[26px] leading-[1.2] font-bold tracking-[-0.02em]">{name}</h3>
            </div>
          )}
          {day && <p className="mt-0.5 text-[13px] text-muted">{longDay(today)}</p>}
        </div>
        {own && !renaming && (
          <>
            <button
              aria-label={onPlus ? 'Colour and icon, Plus' : undefined}
              aria-expanded={onPlus ? undefined : dressing}
              onClick={() => (onPlus ? onPlus() : setDressing(!dressing))}
              className="nib-tap flex cursor-pointer items-center gap-1 text-[13px] text-muted hover:text-ink pointer-coarse:min-h-11"
            >
              Colour and icon
              {onPlus && <span className="text-[10.5px] font-normal text-muted">Plus</span>}
            </button>
            <button onClick={() => setRenaming(true)} className="nib-tap cursor-pointer text-[13px] text-muted hover:text-ink pointer-coarse:min-h-11">
              Rename
            </button>
            <button onClick={() => setAsking(true)} className="nib-tap cursor-pointer text-[13px] text-muted hover:text-ink pointer-coarse:min-h-11">
              Delete
            </button>
          </>
        )}
        {day && day.of > 0 && (
          <p className="shrink-0 pb-0.5 text-[13px] font-semibold">
            <Roll value={day.done} rise={rise} /> of {day.of} done
          </p>
        )}
      </div>
      {dressing && own && !renaming && !onPlus && (
        <LookChoices
          className="max-w-[17rem]"
          shown={name}
          color={look.color ?? null}
          icon={look.icon ?? null}
          noColor="No colour"
          noIcon="No icon"
          onChoose={(change) => lookList(own, change)}
          // No icon: the dot of its colour, as it then shows; with no colour either, an empty ring.
          mark={(one) => (dressed(one) ? <ListMark look={one} /> : <span className="size-[10px] rounded-full border border-dashed border-muted" />)}
        />
      )}
      {day && day.of > 0 && <DayBar part={day.done / day.of} rise={rise} />}
      {place.kind === 'upcoming' && <Week view={view} today={today} />}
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

/** How far the day has come, as a bar: filling as To-dos opens, and moving on as each is ticked (`.nib-day`). */
function DayBar({ part, rise }: { part: number; rise: boolean }) {
  const bar = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (rise) play(bar.current, [{ width: '0%' }, { width: bar.current!.style.width }], { duration: 1000, delay: 260, easing: 'cubic-bezier(0.3, 0.9, 0.3, 1)', fill: 'backwards' })
    // As it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className="mt-2.5 h-[5px] overflow-hidden rounded-full bg-line">
      <div ref={bar} data-day-bar className="nib-day h-full rounded-full bg-accent" style={{ width: `${part * 100}%` }} />
    </div>
  )
}

/** Upcoming's strip: the seven days after today, each with whether anything's to do then, and taking you to it. */
function Week({ view, today }: { view: All; today: string }) {
  return (
    <div role="group" aria-label="The week ahead" className="mt-3 grid grid-cols-7 gap-1">
      {weekAhead(view, today).map(({ day, count }) => {
        const date = dateOf(day)
        return (
          <button
            key={day}
            disabled={!count}
            aria-label={`${dueWords(day, undefined, today)}, ${count === 1 ? '1 to-do' : `${count || 'no'} to-dos`}`}
            onClick={(event) => event.currentTarget.closest('section')?.querySelector(`[data-day="${day}"]`)?.scrollIntoView({ block: 'start', behavior: motion() ? 'smooth' : 'auto' })}
            className="nib-tap flex cursor-pointer flex-col items-center gap-0.5 rounded-lg border border-line py-1.5 text-muted enabled:hover:bg-item-hover disabled:cursor-default pointer-coarse:min-h-11"
          >
            <span className="text-[10.5px] tracking-[0.04em] uppercase">{date.toLocaleDateString(undefined, { weekday: 'short' })}</span>
            <span className={`text-[15px] leading-tight font-semibold tabular-nums ${count ? 'text-ink' : ''}`}>{date.getDate()}</span>
            <span aria-hidden className={`size-[5px] rounded-full ${count ? 'bg-accent' : ''}`} />
          </button>
        )
      })}
    </div>
  )
}

/** The words for an empty list, the field to add one above it on iPad and Mac, and below it on a phone. */
function emptyWords(kind: Place['kind'], phone: boolean) {
  const where = phone ? 'below' : 'above'
  if (kind === 'today') return `Nothing due today. Anything you add ${where} is due today.`
  if (kind === 'upcoming') return 'Nothing coming up. Give a to-do a day after today, and it shows here.'
  return `Nothing to do here yet. Add a to-do ${where}.`
}

function ListBody({ all, view, place, today, held, phone, editing, setEditing, rise, onTick, onRemove, onGone }: {
  all: All
  view: All
  place: Place
  today: string
  held: string[]
  phone: boolean
  editing: string | null
  setEditing: (id: string | null) => void
  rise: boolean
  onTick: (todo: Shown, done: boolean) => void
  onRemove: (todo: Shown) => void
  onGone: (id: string) => void
}) {
  const { sections, done } = shownIn(view, place, today)
  // Open from the start for a done one opened at, from search.
  const [showingDone, setShowingDone] = useState(() => editing !== null && done.some((todo) => todo.id === editing))
  const empty = sections.every((section) => section.todos.length === 0)
  // The last of the day ticked here: "All done for today" settles in. Seen as it opens, it's simply there.
  const allDone = place.kind === 'today' && empty && done.length > 0
  const before = useRef(allDone)
  const arrived = allDone && !before.current
  useEffect(() => void (before.current = allDone))
  // The time in a column of its own, where one in the list has a time and its day is said by its heading.
  const timed = place.kind !== 'list' && sections.some((section) => section.todos.some((todo) => todo.time))
  // The lists' names, read once for them all: a row reading them each was every row through every to-do kept (the audit of 19 December).
  const named = new Map(place.kind === 'list' ? [] : listsOf(all).map((list) => [list.id, list]))
  const row = (todo: Shown) => (
    <TodoRow
      key={todo.id}
      todo={todo}
      all={all}
      listName={todo.list ? named.get(todo.list)?.name : undefined}
      listLook={lookOf(todo.list ? named.get(todo.list) : undefined)}
      place={place}
      today={today}
      timed={timed}
      held={held.includes(todo.id)}
      swipes={phone}
      editing={editing === todo.id}
      onEdit={() => setEditing(editing === todo.id ? null : todo.id)}
      onTick={onTick}
      onRemove={onRemove}
      onGone={() => onGone(todo.id)}
    />
  )
  return (
    <>
      {allDone ? <AllDone arrived={arrived} /> : empty && <p className="py-6 text-[14px] text-muted">{emptyWords(place.kind, phone)}</p>}
      {/* One list, not one a section: a row that goes to another section, out of Overdue, is the same row. */}
      <Rows rise={rise}>
        {sections.flatMap((section, i) => [
          section.title && section.todos.length > 0 && (
            <h4 key={`#${section.title}${i}`} data-head={section.title} data-day={place.kind === 'upcoming' ? section.todos[0].due : undefined} className={`mt-4 mb-0.5 scroll-mt-2 text-[11px] font-semibold tracking-[0.06em] uppercase ${section.title === 'Overdue' ? 'text-accent' : 'text-muted'}`}>
              {section.title}
            </h4>
          ),
          ...section.todos.map(row),
        ])}
      </Rows>
      {done.length > 0 && (
        <div className="mt-4">
          <div className="flex items-center gap-3">
            <button onClick={() => setShowingDone(!showingDone)} aria-expanded={showingDone} className="nib-tap cursor-pointer text-[13px] font-semibold text-muted hover:text-ink pointer-coarse:min-h-11">
              <span className="flex items-center gap-1">
                <svg aria-hidden="true" width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={showingDone ? 'rotate-90' : ''}>
                  <path d="m4.5 2.5 3.5 3.5-3.5 3.5" />
                </svg>
                <span>
                  Done (<Roll value={done.length} rise={false} />)
                </span>
              </span>
            </button>
            <span className="flex-1" />
            {showingDone && place.kind === 'list' && (
              <button onClick={() => clearDone(place.list)} className="nib-tap cursor-pointer text-[13px] text-muted hover:text-ink pointer-coarse:min-h-11">
                Clear done
              </button>
            )}
          </div>
          {showingDone && (
            <div className="mt-1">
              <Rows rise={false}>{done.map(row)}</Rows>
            </div>
          )}
        </div>
      )}
    </>
  )
}

const SPRING = 'cubic-bezier(0.2, 0.9, 0.3, 1.25)'
const FOLD = 'cubic-bezier(0.4, 0, 0.2, 1)'
const SLIDE = 'slide'
/** Where each row is on the screen, by its id. */
const placesOf = (box: HTMLElement) => new Map([...box.querySelectorAll<HTMLElement>(':scope > [data-row]')].map((row) => [row.dataset.row!, row.getBoundingClientRect().top]))

/**
 * Rows, each `[data-row]`, among their headings: as the list changes, a row that's moved slides from where it was seen,
 * read as the list renders, before anything in it changes (as the tracker's, the review of 19 December); one come
 * drops in on a spring. As To-dos opens (`rise`), they come in one after another. A heading with nothing left under
 * it, Overdue once it's empty, folds away where it was (the review of 19 December).
 */
function Rows({ rise, children }: { rise: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const seen = useRef<Map<string, number> | null>(null)
  const heads = useRef<{ title: string; top: number; copy: HTMLElement }[]>([])
  // Read as it renders, before this render reaches the screen: what a class's getSnapshotBeforeUpdate is for.
  if (box.current) {
    seen.current = placesOf(box.current)
    heads.current = [...box.current.querySelectorAll<HTMLElement>(':scope > [data-head]')].map((head) => ({ title: head.dataset.head!, top: head.offsetTop, copy: head.cloneNode(true) as HTMLElement }))
  }
  useLayoutEffect(() => {
    const rows = [...box.current!.querySelectorAll<HTMLElement>(':scope > [data-row]')]
    const before = seen.current
    if (!before) {
      if (rise) rows.forEach((row, at) => play(row, [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 600, delay: 80 + Math.min(at, 8) * 90, easing: SPRING, fill: 'backwards' }))
      return
    }
    const titles = new Set([...box.current!.querySelectorAll<HTMLElement>(':scope > [data-head]')].map((head) => head.dataset.head))
    for (const { title, top, copy } of heads.current) {
      if (titles.has(title) || !motion()) continue
      // A copy where it was, over what slides up under it, gone once it's folded.
      copy.dataset.ghost = ''
      delete copy.dataset.head
      delete copy.dataset.day
      copy.setAttribute('aria-hidden', 'true')
      Object.assign(copy.style, { position: 'absolute', top: `${top}px`, left: '0', right: '0', margin: '0', pointerEvents: 'none', transformOrigin: 'left top' })
      box.current!.append(copy)
      const fold = play(copy, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-4px) scaleY(0.5)' }], { duration: 300, easing: FOLD, fill: 'forwards' })
      const gone = () => copy.remove()
      if (fold) fold.finished.then(gone, gone)
      else gone()
    }
    for (const row of rows) {
      const was = before.get(row.dataset.row!)
      if (was === undefined) {
        play(row, [{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 520, easing: SPRING })
        continue
      }
      row.getAnimations().forEach((animation) => animation.id === SLIDE && animation.cancel())
      const by = was - row.getBoundingClientRect().top
      if (Math.abs(by) > 1) {
        const slide = play(row, [{ transform: `translateY(${by}px)` }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.1)' })
        if (slide) slide.id = SLIDE
      }
    }
  })
  return (
    <div ref={box} className="relative">
      {children}
    </div>
  )
}

/** The last of the day ticked: said where the list was, with the drops of ink the bar's circle has as it fills. */
function AllDone({ arrived }: { arrived: boolean }) {
  const own = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!arrived) return
    play(own.current, [{ opacity: 0, transform: 'translateY(10px) scale(0.96)' }, { opacity: 1, transform: 'none' }], { duration: 600, easing: SPRING, fill: 'backwards' })
    splash(own.current!.querySelectorAll('[data-drop]'), 36, 160)
    // As it comes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div ref={own} className="mt-6 mb-2 flex flex-col items-center text-center">
      <span className="relative flex size-11 items-center justify-center rounded-full bg-accent text-paper">
        <span className="text-accent">
          <Drops size={5} />
        </span>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="m2.5 6.2 2.3 2.3 4.7-5" />
        </svg>
      </span>
      <p className="mt-3 text-[15px] font-semibold">All done for today</p>
    </div>
  )
}

/** A line through the words, drawn left to right across each of their lines as it's ticked here. */
const STRUCK = { backgroundImage: 'linear-gradient(currentColor, currentColor)', backgroundRepeat: 'no-repeat', backgroundPosition: '0 58%', backgroundSize: '100% 1.5px' } as const
/** Ticked: the circle inking and popping. */
const POP = [{ transform: 'scale(0.7)' }, { transform: 'scale(1.18)', offset: 0.6 }, { transform: 'none' }]

function TodoRow({ todo, all, listName, listLook, place, today, timed, held, swipes, editing, onEdit, onTick, onRemove, onGone }: {
  todo: Shown
  all: All
  /** Its list said, where it isn't the list shown. */
  listName: string | undefined
  listLook: Look
  place: Place
  today: string
  /** The list has a column for the time. */
  timed: boolean
  /** Ticked here, shown where it was till its moment is through, then `onGone`. */
  held: boolean
  /** On a phone: swiped by a finger, its time and list said under it. */
  swipes: boolean
  editing: boolean
  onEdit: () => void
  onTick: (todo: Shown, done: boolean) => void
  onRemove: (todo: Shown) => void
  onGone: () => void
}) {
  const row = useRef<HTMLDivElement>(null)
  const done = held || todo.done !== undefined
  // Not the day where its heading says it, Today's and Upcoming's: the time alone, if it has one.
  const headed = (place.kind === 'today' && todo.due === today) || (place.kind === 'upcoming' && todo.done === undefined)
  const time = headed && todo.time ? timeWords(todo.time) : null
  const due = !todo.due || headed ? null : dueWords(todo.due, todo.time, today)
  const overdue = !done && todo.due !== undefined && todo.due < today
  const note = todo.note?.split('\n')[0]

  // Ticked here: the circle inks and pops, the tick draws itself, and a line's drawn through the words.
  const ticked = useRef(done)
  useLayoutEffect(() => {
    const now = done && !ticked.current
    ticked.current = done
    if (!now || !row.current) return
    const part = (name: string) => row.current!.querySelector(`[data-${name}]`)
    play(part('circle'), POP, { duration: 450, easing: 'cubic-bezier(0.3, 1.6, 0.5, 1)' })
    play(part('mark'), [{ strokeDashoffset: 11 }, { strokeDashoffset: 0 }], { duration: 300, delay: 120, easing: 'ease-out', fill: 'backwards' })
    play(part('words'), [{ backgroundSize: '0% 1.5px' }, { backgroundSize: '100% 1.5px' }], { duration: 350, delay: 250, easing: FOLD, fill: 'backwards' })
  }, [done])
  // Held where it was, time to undo it, then folded down into Done.
  const leave = useRef(onGone)
  leave.current = onGone
  useEffect(() => {
    const box = row.current
    if (!held || !box) return
    let folding: Animation | null = null
    const timer = setTimeout(() => {
      // The keyboard on it goes on to the next, or To-dos itself, not lost with it (the review of 19 December).
      if (box.contains(document.activeElement)) nextTo(box)?.focus()
      box.style.overflow = 'hidden'
      folding = play(box, [{ height: `${box.offsetHeight}px`, opacity: 1, transform: 'none' }, { height: '0px', opacity: 0, transform: 'translateY(6px)' }], { duration: 500, easing: FOLD, fill: 'forwards' })
      if (folding) folding.onfinish = () => leave.current()
      else leave.current()
    }, 1100)
    return () => {
      clearTimeout(timer)
      folding?.cancel()
      box.style.overflow = ''
    }
  }, [held])

  const swipe = useSwipe(row, swipes, { right: () => onTick(todo, !done), left: () => onRemove(todo) })
  // How far a swipe to the right has drawn the tick under it.
  const drawn = Math.min(1, Math.max(0, swipe.offset) / ((row.current?.offsetWidth ?? 300) / 3))
  return (
    <div ref={row} data-row={todo.id} className="relative border-b border-line">
      {swipes && swipe.offset !== 0 && (
        <div aria-hidden className="absolute inset-0 flex items-center justify-between px-4 text-[13px] font-semibold text-accent">
          {swipe.offset > 0 ? (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="8.5" />
              <path d="m8.5 12.2 2.4 2.4 4.6-5" strokeDasharray="11" strokeDashoffset={11 * (1 - drawn)} />
            </svg>
          ) : (
            <span className="ml-auto">Delete</span>
          )}
        </div>
      )}
      <div
        data-front
        {...swipe.handlers}
        style={swipe.offset ? { transform: `translateX(${swipe.offset}px)` } : undefined}
        className={`relative flex items-start gap-2 bg-paper touch-pan-y ${swipe.dragging ? '' : 'nib-swipe'}`}
      >
        <button
          role="checkbox"
          aria-checked={done}
          aria-label={todo.text}
          onClick={() => !swipe.consume() && onTick(todo, !done)}
          className="nib-tap flex size-8 shrink-0 cursor-pointer items-center justify-center pointer-coarse:size-11"
        >
          <span data-circle aria-hidden className={`flex size-[18px] items-center justify-center rounded-full border-[1.5px] ${done ? 'border-accent bg-accent text-paper' : 'border-faint'}`}>
            {done && (
              <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path data-mark d="m2.5 6.2 2.3 2.3 4.7-5" strokeDasharray="11" />
              </svg>
            )}
          </span>
        </button>
        {timed && !swipes && <span data-time className="flex h-8 min-w-[5.2em] shrink-0 items-center text-[12.5px] whitespace-nowrap text-muted tabular-nums pointer-coarse:h-11">{time}</span>}
        <button onClick={() => !swipe.consume() && onEdit()} aria-expanded={editing} className="nib-tap flex min-w-0 flex-1 cursor-pointer flex-col py-1.5 text-left pointer-coarse:py-3">
          {/* Its line as deep as its words', so the first stands level with its circle. */}
          <span className="text-[15px] leading-[1.35]">
            <span data-words className={`${done ? 'text-muted' : ''} ${done && !held ? 'line-through' : ''}`} style={held ? STRUCK : undefined}>
              {todo.text}
            </span>
          </span>
          {(due || (time && (swipes || !timed)) || (listName && swipes) || note) && (
            // Each after the first with a dot before it, where it's shown.
            <span className="mt-0.5 flex flex-wrap text-[12.5px] text-muted [&>*+*]:before:px-1.5 [&>*+*]:before:content-['·']">
              {due && <span className={overdue ? 'text-accent' : ''}>{due}</span>}
              {/* On a phone, the time and the list here; on iPad and Mac, in their column and tag. */}
              {time && (swipes || !timed) && <span>{time}</span>}
              {listName && swipes && (
                // The mark's room is its own margin: a gap would fall after the dot too, which is drawn in here.
                <span data-list-name className="inline-flex items-center [&>[data-list-mark]]:mr-1">
                  <ListMark look={listLook} size={12} />
                  {listName}
                </span>
              )}
              {note && <span className="min-w-0 truncate">{note}</span>}
            </span>
          )}
        </button>
        {listName && !swipes && (
          <span className="flex h-8 shrink-0 items-center pointer-coarse:h-11">
            <span data-list-tag className="flex max-w-[11em] items-center gap-1 rounded-full border border-line px-2 py-0.5 text-[11.5px] text-muted">
              <ListMark look={listLook} size={12} />
              <span className="min-w-0 truncate">{listName}</span>
            </span>
          </span>
        )}
        {overdue && (
          <span className="flex h-8 shrink-0 items-center pointer-coarse:h-11">
            <button
              aria-label={`Move “${todo.text}” to today`}
              onClick={() => {
                // The keyboard goes to its tick: the button goes with the press (the audit of 19 December). And today as it is now.
                row.current?.querySelector<HTMLElement>('[role=checkbox]')?.focus()
                changeTodo(todo.id, { due: todayIs() })
              }}
              className="nib-tap cursor-pointer rounded-lg border border-line px-2.5 py-1 text-[12.5px] hover:bg-item-hover">
              Today
            </button>
          </span>
        )}
      </div>
      {editing && <TodoEditor todo={todo} all={all} onRemove={() => onRemove(todo)} />}
    </div>
  )
}

/** The row after this one, or else the one before: where the keyboard goes as this one folds into Done. */
function nextTo(row: HTMLElement): HTMLElement | null {
  const isRow = (at: Element | null) => at instanceof HTMLElement && at.dataset.row !== undefined
  let at: Element | null = row.nextElementSibling
  while (at && !isRow(at)) at = at.nextElementSibling
  if (!at) {
    at = row.previousElementSibling
    while (at && !isRow(at)) at = at.previousElementSibling
  }
  return at?.querySelector<HTMLElement>('[role=checkbox]') ?? row.closest<HTMLElement>('[role="dialog"]')
}

/**
 * A row swiped by a finger on a phone, following it: right to tick it, the tick drawing under it as it's pulled; left
 * to delete it. Let go past a third of the row, it goes through; short of that, it springs back. Not by a mouse.
 */
function useSwipe(row: RefObject<HTMLElement | null>, can: boolean, through: { right: () => void; left: () => void }) {
  const [offset, setOffset] = useState(0)
  const [dragging, setDragging] = useState(false)
  const at = useRef(0)
  const drag = useRef<{ x: number; y: number; on: boolean } | null>(null)
  // When the last swipe was let go: a click comes straight after it, if one comes at all.
  const swipedAt = useRef(0)
  const move = (to: number) => {
    at.current = to
    setOffset(to)
  }
  const end = () => {
    const was = drag.current
    drag.current = null
    if (!was?.on) return
    swipedAt.current = performance.now()
    setDragging(false)
    const width = row.current?.offsetWidth ?? 0
    if (at.current > width / 3) {
      move(0)
      through.right()
    } else if (at.current < -width / 3) {
      // Off to the left first, then gone.
      move(-width)
      setTimeout(through.left, 200 * motion())
    } else move(0)
  }
  // Taken by the system (an alert, an edge of the screen pulled): back where it was, nothing done (the review of 19
  // December).
  const cancel = () => {
    const was = drag.current
    drag.current = null
    if (!was?.on) return
    setDragging(false)
    move(0)
  }
  return {
    offset,
    dragging,
    /**
     * Whether the press just let go was a swipe: not a press on the row. A click a moment later, from a key or a
     * screen reader, is the writer's own (the review of 19 December).
     */
    consume() {
      const was = performance.now() - swipedAt.current < 400
      swipedAt.current = 0
      return was
    },
    handlers: {
      onPointerDown(event: PointerEvent<HTMLElement>) {
        swipedAt.current = 0
        if (!can || event.pointerType === 'mouse') return
        drag.current = { x: event.clientX, y: event.clientY, on: false }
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
        const width = row.current?.offsetWidth ?? 0
        move(Math.max(-width, Math.min(width * 0.6, dx)))
      },
      onPointerUp: end,
      onPointerCancel: cancel,
    },
  }
}

/** The day one's added for unless another's picked: in Today, today; in Upcoming, tomorrow; in a list, none. */
const dayIn = (place: Place) => (place.kind === 'today' ? todayIs() : place.kind === 'upcoming' ? addDays(todayIs(), 1) : undefined)
/** "Wed, Dec 23", as the device writes it; with its year, in another. */
const dayWords = (day: string) => dateOf(day).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', ...(day.slice(0, 4) === todayIs().slice(0, 4) ? {} : { year: 'numeric' }) })

const DayIcon = () => (
  <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </svg>
)

/**
 * The field to add one, into the list shown. On iPad and Mac at the top, its day beside it, picked from a calendar (the
 * owner's word on build 83, where it was Today, Tomorrow and Next week), Return adding it. On a phone at the foot, by the
 * keyboard: Return adds it for the list's day, Today for today, and Pick a date raises the date picker, the one added
 * landing on the day picked (the owner's change, 18 December).
 */
function AddTodo({ place, phone, kept }: { place: Place; phone: boolean; kept: { current: string } }) {
  // Its own to draw from, begun with what was typed before, and kept there (Todos) for the next of these.
  const [text, setTyped] = useState(kept.current)
  const setText = (next: string) => {
    kept.current = next
    setTyped(next)
  }
  // The day picked, kept for the next one too, or none at all (null); undefined till one is, when it's the list's own.
  const [day, setDay] = useState<string | null>()
  // Today as it is at the press, not as it was when this was drawn (the audit of 19 December).
  const dayNow = () => (phone || day === undefined ? dayIn(place) : (day ?? undefined))
  // The one Pick a date just added, while its picker is open: another day picked moves it there.
  const [picked, setPicked] = useState<string | null>(null)
  const list = place.kind === 'list' && place.list ? { list: place.list } : {}
  const add = (due: string | undefined) => {
    const id = addTodo(text, { ...(due ? { due } : {}), ...list })
    if (id) emptied()
    return id
  }
  const words = useRef<HTMLInputElement>(null)
  // Emptied as a person would, all of it picked and deleted: emptied by the page, iOS drops the first keys that a
  // keyboard of its own (an iPad's) sends next, so the next one lost its first letters (seen 23 December).
  const emptied = () => {
    const input = words.current
    if (input && document.activeElement === input) {
      input.select()
      document.execCommand?.('delete')
    }
    setText('')
  }
  const field = (
    <input
      ref={words}
      aria-label="Add a to-do"
      // On a phone Return adds for the list's day, unseen: in Upcoming, as it said before 1.21.0 (the review of 19 December).
      placeholder={phone && place.kind === 'upcoming' ? 'Add a to-do for tomorrow' : 'Add a to-do'}
      value={text}
      maxLength={500}
      onChange={(event) => setText(event.target.value)}
      onKeyDown={(event) => {
        if (returned(event)) add(dayNow())
      }}
      enterKeyHint="done"
      className={phone ? 'w-full rounded-lg border border-line bg-paper px-3 py-2 text-[16px] outline-none focus:border-ink' : 'min-w-0 flex-1 bg-transparent py-1.5 text-[15px] outline-none pointer-coarse:text-[16px]'}
    />
  )
  // A press on Today or No day keeps the field's focus, and a phone's keyboard up, for the next one.
  const keep = (event: { preventDefault: () => void }) => event.preventDefault()
  if (!phone) {
    const due = dayNow()
    return (
      <div className="mb-2 flex items-center gap-2 rounded-lg border border-line py-1 pr-1.5 pl-3 focus-within:border-ink">
        {field}
        <div role="group" aria-label="When it’s due" className="flex shrink-0 items-center rounded-full border border-line text-[12px] focus-within:border-ink">
          {/* The date's own field over the words, unseen, so a press opens the device's calendar, as a phone's Pick a date does. */}
          <label className={`nib-tap relative flex cursor-pointer items-center gap-1.5 py-1 pl-2.5 whitespace-nowrap pointer-coarse:min-h-11 ${due ? 'pr-1 font-semibold text-ink' : 'pr-2.5 text-muted hover:text-ink'}`}>
            <DayIcon />
            {due ? dayWords(due) : 'Pick a date'}
            <input
              type="date"
              aria-label="Pick a date"
              value={due ?? ''}
              onChange={(event) => setDay(event.target.value || null)}
              onClick={(event) => {
                // A browser's opens only from its own small button, unseen here; the apps' opens as it's pressed.
                if (!nativeApp) event.currentTarget.showPicker?.()
              }}
              onKeyDown={(event) => {
                if (returned(event)) add(dayNow())
              }}
              // The calendar gone, back to the words, for Return to add them; not if something else was pressed instead.
              onBlur={(event) => {
                if (!event.relatedTarget && text.trim()) words.current?.focus()
              }}
              // Over the label's own hit area (index.css nib-tap), so the press is the field's.
              className="absolute inset-0 z-10 size-full cursor-pointer text-[16px] opacity-0"
            />
          </label>
          {due && (
            <button aria-label="No day" title="No day" onMouseDown={keep} onClick={() => setDay(null)} className="nib-tap flex h-6 w-6 cursor-pointer items-center justify-center text-muted hover:text-ink pointer-coarse:h-11 pointer-coarse:w-8">
              <svg aria-hidden="true" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
                <path d="M5 5l14 14M19 5 5 19" />
              </svg>
            </button>
          )}
        </div>
      </div>
    )
  }
  const ready = text.trim() !== ''
  return (
    <div className="shrink-0 border-t border-line px-4 pt-2.5 pb-2">
      {field}
      <div className="mt-2 flex gap-2">
        <button disabled={!ready} onMouseDown={keep} onClick={() => add(todayIs())} className="nib-tap flex h-11 flex-1 cursor-pointer items-center justify-center rounded-lg border border-ink text-[14px] font-semibold disabled:cursor-default disabled:border-line disabled:font-normal disabled:text-muted">
          Today
        </button>
        {/* The date's own field over the button, unseen, so a tap opens its picker as it would anywhere. */}
        <label className={`nib-tap relative flex h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border border-line text-[14px] ${ready ? 'cursor-pointer' : 'text-muted'}`}>
          <DayIcon />
          Pick a date
          <input
            type="date"
            aria-label="Pick a date"
            disabled={!ready && picked === null}
            onChange={(event) => {
              const day = event.target.value
              if (!day) return
              if (ready) setPicked(add(day))
              else if (picked) changeTodo(picked, { due: day })
            }}
            onBlur={(event) => {
              setPicked(null)
              event.target.value = ''
            }}
            // 16 points, as every field a finger types in or picks from: smaller, iOS zooms the page in to it.
            className="absolute inset-0 size-full cursor-pointer text-[16px] opacity-0 disabled:cursor-default"
          />
        </label>
      </div>
    </div>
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
  const look = lookOf(lists.find((list) => list.id === todo.list))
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
        {/* The list's own mark at the head of the menu, which is the system's and draws names alone. */}
        <span className="relative flex min-w-0 flex-1">
          <span className="pointer-events-none absolute inset-y-0 left-2 flex items-center">
            <ListMark look={look} />
          </span>
          <select aria-label="List" value={todo.list && lists.some((list) => list.id === todo.list) ? todo.list : ''} onChange={(event) => changeTodo(id, { list: event.target.value || null })} className={`${INPUT} ${dressed(look) ? 'pl-7' : ''}`}>
            <option value="">To-dos</option>
            {lists.map((list) => (
              <option key={list.id} value={list.id}>
                {list.name}
              </option>
            ))}
          </select>
        </span>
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
