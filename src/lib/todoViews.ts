import { addDays } from './earning'
import { dateOf, localDay, shortDay } from './time'
import { listOf, todosOf, type Todo, type Todos } from './todoStore'

/**
 * What each of the To-dos' lists shows (components/Todos): Today, with what's
 * overdue; Upcoming, by day; the general list; and each of the writer's own.
 * Each has what's still to do, then what's done.
 */

/** Which list: Today, Upcoming, or one of the lists, `list` undefined for the general one. */
export type Place = { kind: 'today' } | { kind: 'upcoming' } | { kind: 'list'; list?: string }

export type Shown = Todo & { id: string }
export type Section = { title: string | null; todos: Shown[] }

const open = (todo: Todo) => todo.done === undefined
/** Soonest first: by day, then time (a time after none), then as written. */
const byDue = (a: Shown, b: Shown) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || (a.time ?? '').localeCompare(b.time ?? '') || a.made - b.made
/** Ticked last first. */
const byDone = (a: Shown, b: Shown) => (b.done ?? 0) - (a.done ?? 0)

/** Still to do, in sections, and what's done. */
export function shownIn(all: Todos, place: Place, today: string): { sections: Section[]; done: Shown[] } {
  const todos = todosOf(all)
  if (place.kind === 'today') {
    const overdue = todos.filter((todo) => open(todo) && todo.due !== undefined && todo.due < today).sort(byDue)
    const due = todos.filter((todo) => open(todo) && todo.due === today).sort(byDue)
    const done = todos.filter((todo) => !open(todo) && todo.due !== undefined && todo.due <= today && localDay(todo.done!) === today).sort(byDone)
    return { sections: [...(overdue.length ? [{ title: 'Overdue', todos: overdue }] : []), { title: overdue.length ? 'Today' : null, todos: due }], done }
  }
  if (place.kind === 'upcoming') {
    const ahead = todos.filter((todo) => open(todo) && todo.due !== undefined && todo.due > today).sort(byDue)
    const days = [...new Set(ahead.map((todo) => todo.due!))]
    return { sections: days.map((day) => ({ title: dueWords(day, undefined, today), todos: ahead.filter((todo) => todo.due === day) })), done: [] }
  }
  const mine = todos.filter((todo) => listOf(todo, all) === place.list)
  return { sections: [{ title: null, todos: mine.filter(open) }], done: mine.filter((todo) => !open(todo)).sort(byDone) }
}

/** How many are still to do there: for Today, overdue ones too. */
export function countIn(all: Todos, place: Place, today: string): number {
  return shownIn(all, place, today).sections.reduce((sum, section) => sum + section.todos.length, 0)
}

/**
 * How far the day has come, as To-dos' Today and the ring of its button in the bar show it: of today's to-dos and
 * those overdue, how many are ticked today, and of how many.
 */
export function dayOf(all: Todos, today: string): { done: number; of: number } {
  const { sections, done } = shownIn(all, { kind: 'today' }, today)
  return { done: done.length, of: done.length + sections.reduce((sum, section) => sum + section.todos.length, 0) }
}

/** The week after today, day by day, with how many are still to do on each: Upcoming's strip. */
export function weekAhead(all: Todos, today: string): { day: string; count: number }[] {
  const ahead = todosOf(all).filter((todo) => open(todo) && todo.due !== undefined && todo.due > today)
  return [1, 2, 3, 4, 5, 6, 7].map((n) => {
    const day = addDays(today, n)
    return { day, count: ahead.filter((todo) => todo.due === day).length }
  })
}

/** "Today", "Tomorrow", "Yesterday" or the day, with its time if it has one: "Tomorrow, 3:00 PM". */
export function dueWords(day: string, time: string | undefined, today: string): string {
  // With its year, in another year than this one: "20 Dec 2027".
  const other = day.slice(0, 4) !== today.slice(0, 4) ? dateOf(day).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : shortDay(day)
  const named = day === today ? 'Today' : day === addDays(today, 1) ? 'Tomorrow' : day === addDays(today, -1) ? 'Yesterday' : other
  return time ? `${named}, ${timeWords(time)}` : named
}

/** A time of day, "15:00", as the device says it: "3:00 PM". */
export function timeWords(time: string): string {
  const [hours, minutes] = time.split(':').map(Number)
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

/** Those whose words or note have every word of `query` in them, still to do first. */
export function findTodos(all: Todos, query: string): Shown[] {
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  return todosOf(all)
    .filter((todo) => {
      const said = `${todo.text} ${todo.note ?? ''}`.toLocaleLowerCase()
      return words.every((word) => said.includes(word))
    })
    .sort((a, b) => Number(open(b)) - Number(open(a)) || byDue(a, b))
}

/** Today's, kept up to date by whoever shows it. */
export const todayIs = () => localDay(Date.now())
