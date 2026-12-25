import { describe, expect, it } from 'vitest'
import { countIn, dayOf, dueWords, findTodos, shownIn, weekAhead } from './todoViews'
import type { Todos } from './todoStore'

const TODAY = '2026-12-13'
const at = (day: string, hour = 12) => new Date(`${day}T${String(hour).padStart(2, '0')}:00:00`).getTime()

const all: Todos = {
  late: { at: 1, made: 1, text: 'Send chapter four', due: '2026-12-11' },
  later: { at: 1, made: 2, text: 'Pay the printer', due: '2026-12-12', time: '09:00' },
  now2: { at: 1, made: 3, text: 'Call Ana', due: TODAY, time: '15:00' },
  now1: { at: 1, made: 4, text: 'Buy stamps', due: TODAY },
  doneToday: { at: 1, made: 5, text: 'Post the letter', due: TODAY, done: at(TODAY) },
  doneBefore: { at: 1, made: 6, text: 'Old', due: '2026-12-10', done: at('2026-12-10') },
  tomorrow: { at: 1, made: 7, text: 'Proof the cover', due: '2026-12-14' },
  week: { at: 1, made: 8, text: 'Edit chapter five', due: '2026-12-20', list: 'b', note: 'The bit with the boat' },
  none: { at: 1, made: 9, text: 'Read more poems' },
  milk: { at: 1, made: 10, text: 'Milk', list: 'g' },
  bread: { at: 1, made: 11, text: 'Bread', list: 'g', done: at(TODAY) },
  lost: { at: 1, made: 12, text: 'In a list that’s gone', list: 'x' },
  g: { at: 1, list: true, name: 'Groceries', made: 1 },
  b: { at: 1, list: true, name: 'Book', made: 2 },
}
const texts = (shown: { text: string }[]) => shown.map((todo) => todo.text)

describe('the To-dos’ lists', () => {
  it('Today: what’s overdue, soonest first, then today’s, and what was ticked today', () => {
    const { sections, done } = shownIn(all, { kind: 'today' }, TODAY)
    expect(sections.map((section) => [section.title, texts(section.todos)])).toEqual([
      ['Overdue', ['Send chapter four', 'Pay the printer']],
      ['Today', ['Buy stamps', 'Call Ana']],
    ])
    expect(texts(done)).toEqual(['Post the letter'])
    expect(countIn(all, { kind: 'today' }, TODAY)).toBe(4)
  })

  // 1.21.0, step 6 (Docs/scope-1.21.0.md): "1 of 4 done" in Today, and the ring of the bar's button.
  it('the day so far: of today’s and the overdue, how many were ticked today, and of how many', () => {
    expect(dayOf(all, TODAY)).toEqual({ done: 1, of: 5 })
    // One ticked yesterday, though due today, isn't today's; nor is one not due till tomorrow, ticked today.
    expect(dayOf({ a: { at: 1, made: 1, text: 'A', due: TODAY, done: at('2026-12-12') }, b: { at: 1, made: 2, text: 'B', due: '2026-12-14', done: at(TODAY) } }, TODAY)).toEqual({ done: 0, of: 0 })
    expect(dayOf({}, TODAY)).toEqual({ done: 0, of: 0 })
  })

  it('the week ahead: the seven days after today, with how many are still to do on each', () => {
    const week = weekAhead({ ...all, ticked: { at: 1, made: 20, text: 'Done early', due: '2026-12-14', done: at(TODAY) }, far: { at: 1, made: 21, text: 'Far', due: '2026-12-21' } }, TODAY)
    expect(week.map(({ day, count }) => `${day} ${count}`)).toEqual(['2026-12-14 1', '2026-12-15 0', '2026-12-16 0', '2026-12-17 0', '2026-12-18 0', '2026-12-19 0', '2026-12-20 1'])
  })

  it('Today with nothing overdue has no headings', () => {
    const { sections } = shownIn({ a: { at: 1, made: 1, text: 'One', due: TODAY } }, { kind: 'today' }, TODAY)
    expect(sections).toEqual([{ title: null, todos: [expect.objectContaining({ text: 'One' })] }])
  })

  it('Upcoming: by day, from tomorrow', () => {
    const { sections } = shownIn(all, { kind: 'upcoming' }, TODAY)
    expect(sections.map((section) => texts(section.todos))).toEqual([['Proof the cover'], ['Edit chapter five']])
    expect(sections[0].title).toBe('Tomorrow')
  })

  it('a list: its own, as written, and its done; one whose list is gone is in the general list', () => {
    expect(texts(shownIn(all, { kind: 'list', list: 'g' }, TODAY).sections[0].todos)).toEqual(['Milk'])
    expect(texts(shownIn(all, { kind: 'list', list: 'g' }, TODAY).done)).toEqual(['Bread'])
    expect(texts(shownIn(all, { kind: 'list' }, TODAY).sections[0].todos)).toEqual(['Send chapter four', 'Pay the printer', 'Call Ana', 'Buy stamps', 'Proof the cover', 'Read more poems', 'In a list that’s gone'])
  })

  it('finds by every word, in the words or the note, still to do first', () => {
    expect(texts(findTodos(all, 'chapter'))).toEqual(['Send chapter four', 'Edit chapter five'])
    expect(texts(findTodos(all, 'boat'))).toEqual(['Edit chapter five'])
    expect(texts(findTodos(all, 'post letter'))).toEqual(['Post the letter'])
    expect(findTodos(all, '  ')).toEqual([])
  })

  it('says when one is due', () => {
    expect(dueWords(TODAY, undefined, TODAY)).toBe('Today')
    expect(dueWords('2026-12-14', undefined, TODAY)).toBe('Tomorrow')
    expect(dueWords('2026-12-12', undefined, TODAY)).toBe('Yesterday')
    expect(dueWords(TODAY, '15:00', TODAY)).toMatch(/^Today, 3:00/)
    // Another year's says its year, so two 20 Decembers don't read the same.
    expect(dueWords('2027-12-20', undefined, TODAY)).toMatch(/2027/)
    expect(dueWords('2026-12-20', undefined, TODAY)).not.toMatch(/2026/)
  })
})
