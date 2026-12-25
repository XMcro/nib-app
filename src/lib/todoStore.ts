import { useSyncExternalStore } from 'react'
import { readJson, writeJson } from './jsonStorage'
import { asDay } from './submissions'

/**
 * To-dos (Settings → Features), a feature of their own (the owner's word, 13
 * December): to-dos written in the list, not read from notes, each with a day
 * it's due and a time, in lists of the writer's own.
 *
 * Kept on this device, carried by sync in a sealed record of its own
 * (sync/engine) and in backups, as the submissions are (lib/submissions): two
 * devices' are merged one by one, the one changed last kept, and one deleted is
 * kept gone, so another device's older copy can't bring it back. A Nib from
 * before this takes no notice of it. A to-do and a list are kept side by side,
 * by id.
 */

/**
 * `made`: when it was written, for its place in a list. `list`: its list's id,
 * none for the list everyone has (`GENERAL`). `due`: a day, `YYYY-MM-DD`;
 * `time`: `HH:MM` on it, for a reminder. `done`: when it was ticked.
 */
export type Todo = { at: number; made: number; text: string; list?: string; due?: string; time?: string; done?: number; note?: string }
/**
 * A list of the writer's own. `color`: one of Customize's accents (lib/look); `icon`: one of lib/folderIcons, as a
 * folder's are (lib/folderSettings), and set with Nib Plus as a folder's are. Each kept as any name a Nib might
 * give, so one from a later Nib with more isn't lost here. A Nib from before 1.21.0 reads the list without them.
 */
export type TodoList = { at: number; list: true; name: string; made: number; color?: string; icon?: string }
type Kept = Todo | TodoList | { at: number; gone: true }
export type Todos = Record<string, Kept>

/** More than anyone keeps, the deleted included, and few enough to sit in storage beside the rest of Nib's. */
const MAX_ENTRIES = 10_000
const MAX_TEXT = 500
const MAX_NOTE = 2000
const MAX_NAME = 60

const asId = (raw: unknown) => (typeof raw === 'string' && /^[\w-]{1,100}$/.test(raw) ? raw : undefined)
const asLine = (raw: unknown, most: number) => {
  const line = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : ''
  return line && line.length <= most ? line : undefined
}
const asNote = (raw: unknown) => {
  const note = typeof raw === 'string' ? raw.trim() : ''
  return note && note.length <= MAX_NOTE ? note : undefined
}
/** A colour's or an icon's name, as lib/folderSettings takes one. */
const asLookName = (raw: unknown) => (typeof raw === 'string' && /^[a-z0-9-]{1,40}$/.test(raw) ? raw : undefined)
const asTime = (raw: unknown) => (typeof raw === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw) ? raw : undefined)
const asWhen = (raw: unknown) => (Number.isFinite(raw) && (raw as number) >= 0 ? (raw as number) : undefined)

function asKept(raw: unknown): Kept | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const one = raw as Record<string, unknown>
  const at = asWhen(one.at)
  if (at === undefined) return undefined
  if (one.gone === true) return { at, gone: true }
  const made = asWhen(one.made) ?? at
  if (one.list === true) {
    const name = asLine(one.name, MAX_NAME)
    if (!name) return undefined
    const list: TodoList = { at, list: true, name, made }
    const color = asLookName(one.color)
    const icon = asLookName(one.icon)
    if (color) list.color = color
    if (icon) list.icon = icon
    return list
  }
  const text = asLine(one.text, MAX_TEXT)
  if (!text) return undefined
  const todo: Todo = { at, made, text }
  const list = asId(one.list)
  const due = asDay(one.due)
  const time = due ? asTime(one.time) : undefined
  const done = asWhen(one.done)
  const note = asNote(one.note)
  if (list) todo.list = list
  if (due) todo.due = due
  if (time) todo.time = time
  if (done !== undefined) todo.done = done
  if (note) todo.note = note
  return todo
}

/**
 * What tells two changed at the same moment apart, the same on every device. A list goes by what a Nib from before
 * 1.21.0 keeps of it, then by its colour and icon, one with either after the same list with neither: an older Nib
 * hands a list back plain, changed when it was, each time it sends its to-dos, and by what's written alone the plain
 * one won, the look lost to a to-do ticked on another device.
 */
const told = (one: Kept): [string, string] =>
  'list' in one && one.list === true ? [JSON.stringify({ at: one.at, list: true, name: one.name, made: one.made }), JSON.stringify([one.color ?? '', one.icon ?? ''])] : [JSON.stringify(one), '']

/** Whichever of two was changed last; if at once, the same one on every device (`told`). */
function later(a: Kept | undefined, b: Kept): Kept {
  if (!a || b.at > a.at) return b
  if (b.at < a.at) return a
  const [x, y] = [told(a), told(b)]
  return y[0] > x[0] || (y[0] === x[0] && y[1] > x[1]) ? b : a
}

/**
 * Taken from storage, a backup or another device: each once, in one order, so
 * the same read the same on every device. Anything but an object says nothing.
 * Past MAX_ENTRIES, the deleted are let go first, oldest first.
 */
export function asTodos(raw: unknown): Todos | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const kept = new Map<string, Kept>()
  for (const [id, value] of Object.entries(raw)) {
    const one = asKept(value)
    if (one && asId(id)) kept.set(id, later(kept.get(id), one))
  }
  const entries = [...kept]
  // Last changed first, then by id, so every device keeps the same ones, whatever order they came in.
  const newest = ([a, x]: [string, Kept], [b, y]: [string, Kept]) => y.at - x.at || (a < b ? -1 : a > b ? 1 : 0)
  const alive = entries.filter(([, one]) => !('gone' in one)).sort(newest)
  const gone = entries.filter(([, one]) => 'gone' in one).sort(newest)
  const chosen = [...alive.slice(0, MAX_ENTRIES), ...gone.slice(0, Math.max(0, MAX_ENTRIES - alive.length))]
  return Object.fromEntries(chosen.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}

/** Both devices' together: for each, the one changed last. */
export function mergeTodos(here: Todos, there: Todos): Todos {
  const both: Todos = { ...here }
  for (const [id, one] of Object.entries(there)) both[id] = later(both[id], one)
  return asTodos(both)!
}

const isTodo = (one: Kept | undefined): one is Todo => !!one && !('gone' in one) && !('list' in one && one.list === true)
const isList = (one: Kept | undefined): one is TodoList => !!one && 'list' in one && one.list === true

/** The to-dos, with their ids, in the order they were written. */
export const todosOf = (all: Todos): (Todo & { id: string })[] =>
  Object.entries(all)
    .flatMap(([id, one]) => (isTodo(one) ? [{ ...one, id }] : []))
    .sort((a, b) => a.made - b.made || (a.id < b.id ? -1 : 1))

/** The writer's own lists, with their ids, in the order they were made. */
export const listsOf = (all: Todos): (TodoList & { id: string })[] =>
  Object.entries(all)
    .flatMap(([id, one]) => (isList(one) ? [{ ...one, id }] : []))
    .sort((a, b) => a.made - b.made || (a.id < b.id ? -1 : 1))

/** A to-do's list as it's shown: one whose list is gone is in the general one. */
export const listOf = (todo: Todo, all: Todos) => (todo.list && isList(all[todo.list]) ? todo.list : undefined)

// ---------------------------------------------------------------------------
// This device's.

const KEY = 'nib-todo-list'

/** Sent on the window when they're changed here, for sync to send them soon (sync/session). */
export const TODOS_CHANGED = 'nib-todos-changed'

let todos: Todos = asTodos(readJson<unknown>(KEY, null)) ?? {}
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const useTodos = () => useSyncExternalStore(subscribe, () => todos)
export const readTodos = () => todos

/** Kept, in their one order, and with storage off, kept for this session. `here`: changed on this device, so said for sync. */
function keep(next: Todos, here: boolean) {
  todos = asTodos(next)!
  writeJson(KEY, todos)
  listeners.forEach((listener) => listener())
  if (here) window.dispatchEvent(new Event(TODOS_CHANGED))
}

/** A backup's, in place of this device's (lib/backup putBack). */
export function replaceTodos(next: Todos) {
  keep(next, false)
}

/** Another device's, merged with this one's, as sync brings them. */
export function takeInTodos(there: Todos) {
  const both = mergeTodos(todos, there)
  if (JSON.stringify(both) !== JSON.stringify(todos)) keep(both, false)
}

/** For tests: read again from storage, as a new launch would. */
export function rereadTodos() {
  todos = asTodos(readJson<unknown>(KEY, null)) ?? {}
  listeners.forEach((listener) => listener())
}

export type TodoChanges = { text?: string; list?: string | null; due?: string | null; time?: string | null; done?: boolean; note?: string | null }

/**
 * When a change to `was` is made: now, or just after `was` if that's later.
 * Another device's clock may run ahead, and the later change is the one kept
 * (`later`): a change made here after it still has to be.
 */
const after = (was: Kept | undefined) => Math.max(Date.now(), (was?.at ?? 0) + 1)

/** Whether there's room for another: none past the most kept. */
const room = () => Object.values(todos).filter((one) => !('gone' in one)).length < MAX_ENTRIES

/** The same, but for when it was changed. */
const same = (a: Kept, b: Kept) => JSON.stringify({ ...a, at: 0 }) === JSON.stringify({ ...b, at: 0 })

/** `changes` made to `todo`, each checked as one from outside would be; null takes one off. A time needs a day. */
function changed(todo: Todo, changes: TodoChanges, now: number): Todo {
  const next: Todo = { ...todo, at: now }
  if (changes.text !== undefined) {
    const text = asLine(changes.text, MAX_TEXT)
    if (text) next.text = text
  }
  const set = <K extends 'list' | 'due' | 'time' | 'note'>(key: K, value: string | null | undefined, check: (raw: unknown) => string | undefined) => {
    if (value === undefined) return
    const checked = value === null ? undefined : check(value)
    if (checked) next[key] = checked as Todo[K]
    else delete next[key]
  }
  set('list', changes.list, asId)
  set('due', changes.due, asDay)
  set('time', changes.time, asTime)
  set('note', changes.note, asNote)
  if (!next.due) delete next.time
  if (changes.done === true && next.done === undefined) next.done = now
  if (changes.done === false) delete next.done
  return next
}

/** A new to-do, its words `text`; none if there are no words. Answers its id. */
export function addTodo(text: string, changes: Omit<TodoChanges, 'text' | 'done'> = {}): string | null {
  if (!asLine(text, MAX_TEXT) || !room()) return null
  const now = Date.now()
  const id = crypto.randomUUID()
  // After every one there is, so two written in one millisecond keep the order they were written in.
  const made = Math.max(now, ...todosOf(todos).map((todo) => todo.made + 1))
  keep({ ...todos, [id]: changed({ at: now, made, text: asLine(text, MAX_TEXT)! }, changes, now) }, true)
  return id
}

/** One changed: nothing if it's gone. */
export function changeTodo(id: string, changes: TodoChanges) {
  const was = todos[id]
  if (!isTodo(was)) return
  const next = changed(was, changes, after(was))
  if (!same(next, was)) keep({ ...todos, [id]: next }, true)
}

/** One taken off, kept gone. */
export function removeTodo(id: string) {
  if (isTodo(todos[id])) keep({ ...todos, [id]: { at: after(todos[id]), gone: true } }, true)
}

/** One put back as it was, after Undo: changed now, so it's this that every device keeps. */
export function restoreTodo(id: string, todo: Todo) {
  const back = asKept({ ...todo, at: after(todos[id]) })
  if (back && !('gone' in back)) keep({ ...todos, [id]: back }, true)
}

/** A new list. Answers its id, or null for a name that isn't one. */
export function addList(name: string): string | null {
  const named = asLine(name, MAX_NAME)
  if (!named || !room()) return null
  const now = Date.now()
  const id = crypto.randomUUID()
  // After every list there is, as a to-do's `made` is.
  const made = Math.max(now, ...listsOf(todos).map((list) => list.made + 1))
  keep({ ...todos, [id]: { at: now, list: true, name: named, made } }, true)
  return id
}

export function renameList(id: string, name: string) {
  const was = todos[id]
  const named = asLine(name, MAX_NAME)
  if (isList(was) && named && named !== was.name) keep({ ...todos, [id]: { ...was, at: after(was), name: named } }, true)
}

/** A list's colour or icon given, or taken off with null; one left out stays as it is. */
export function lookList(id: string, changes: { color?: string | null; icon?: string | null }) {
  const was = todos[id]
  if (!isList(was)) return
  // Null takes one off, as does a name that isn't one's; read as one from outside is, so it's written down as every device writes it.
  const look = (key: 'color' | 'icon') => (changes[key] === undefined ? was[key] : (changes[key] ?? undefined))
  const next = asKept({ ...was, at: after(was), color: look('color'), icon: look('icon') })
  if (!next) return
  if (!same(next, was)) keep({ ...todos, [id]: next }, true)
}

/** A list taken off, and its to-dos with it, each kept gone. */
export function removeList(id: string) {
  if (!isList(todos[id])) return
  const next: Todos = { ...todos, [id]: { at: after(todos[id]), gone: true } }
  for (const [todoId, one] of Object.entries(todos)) if (isTodo(one) && one.list === id) next[todoId] = { at: after(one), gone: true }
  keep(next, true)
}

/** The ticked to-dos of a list taken off (`list` undefined: the general one; null: every list). */
export function clearDone(list: string | undefined | null) {
  const next: Todos = { ...todos }
  for (const [id, one] of Object.entries(todos)) if (isTodo(one) && one.done !== undefined && (list === null || listOf(one, todos) === list)) next[id] = { at: after(one), gone: true }
  keep(next, true)
}
