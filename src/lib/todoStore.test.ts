// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addList, addTodo, asTodos, changeTodo, clearDone, listOf, listsOf, mergeTodos, readTodos, removeList, removeTodo, renameList, replaceTodos, rereadTodos, restoreTodo, takeInTodos, todosOf, TODOS_CHANGED, type Todos } from './todoStore'

beforeEach(() => {
  localStorage.clear()
  rereadTodos()
  vi.useRealTimers()
})

describe('to-dos as they come from outside', () => {
  it('keeps what they are and lets go of what isn’t', () => {
    const raw = {
      a: { at: 5, made: 1, text: '  Buy   stamps ', due: '2026-12-14', time: '09:30', done: 7, note: 'Second class', extra: 'kept?' },
      b: { at: 5, text: '' },
      c: { at: -1, text: 'Negative' },
      d: { at: 5, text: 'Bad day', due: '2026-02-30', time: '25:00' },
      e: { at: 5, text: 'Time with no day', time: '10:00' },
      f: { at: 6, list: true, name: 'Groceries', made: 2 },
      g: { at: 6, list: true, name: '' },
      h: { at: 9, gone: true },
      'not an id!': { at: 5, text: 'Bad id' },
    }
    expect(asTodos(raw)).toEqual({
      a: { at: 5, made: 1, text: 'Buy stamps', due: '2026-12-14', time: '09:30', done: 7, note: 'Second class' },
      d: { at: 5, made: 5, text: 'Bad day' },
      e: { at: 5, made: 5, text: 'Time with no day' },
      f: { at: 6, list: true, name: 'Groceries', made: 2 },
      h: { at: 9, gone: true },
    })
    expect(asTodos([])).toBeUndefined()
    expect(asTodos('x')).toBeUndefined()
    expect(asTodos(null)).toBeUndefined()
  })

  it('merges one by one, the one changed last kept, one deleted kept gone, and the same on both devices', () => {
    const here: Todos = { a: { at: 10, made: 1, text: 'Here, newer' }, b: { at: 3, made: 1, text: 'Old here' }, c: { at: 8, gone: true } }
    const there: Todos = { a: { at: 4, made: 1, text: 'There, older' }, b: { at: 9, made: 1, text: 'Newer there' }, c: { at: 5, made: 1, text: 'Deleted here after' }, d: { at: 1, made: 1, text: 'Only there' } }
    const merged = mergeTodos(here, there)
    expect(merged).toEqual({ a: here.a, b: there.b, c: here.c, d: there.d })
    expect(mergeTodos(there, here)).toEqual(merged)
  })
})

describe('this device’s to-dos', () => {
  it('adds, changes, ticks and deletes, keeps them, and tells sync', () => {
    const told = vi.fn()
    window.addEventListener(TODOS_CHANGED, told)
    const id = addTodo('Call the printer', { due: '2026-12-14', time: '15:00' })!
    expect(addTodo('   ')).toBeNull()
    expect(todosOf(readTodos())).toMatchObject([{ id, text: 'Call the printer', due: '2026-12-14', time: '15:00' }])
    changeTodo(id, { due: null })
    expect(readTodos()[id]).not.toHaveProperty('time')
    changeTodo(id, { done: true })
    expect(todosOf(readTodos())[0].done).toBeTypeOf('number')
    changeTodo(id, { done: false })
    expect(todosOf(readTodos())[0]).not.toHaveProperty('done')
    rereadTodos()
    expect(todosOf(readTodos())).toHaveLength(1)
    const was = todosOf(readTodos())[0]
    removeTodo(id)
    expect(todosOf(readTodos())).toEqual([])
    expect(readTodos()[id]).toMatchObject({ gone: true })
    restoreTodo(id, was)
    expect(todosOf(readTodos())).toMatchObject([{ id, text: 'Call the printer' }])
    expect(told.mock.calls.length).toBeGreaterThanOrEqual(6)
    window.removeEventListener(TODOS_CHANGED, told)
  })

  it('keeps lists of the writer’s own; a list taken off takes its to-dos with it', () => {
    const groceries = addList('Groceries')!
    const edits = addList('Book edits')!
    expect(addList(' ')).toBeNull()
    renameList(edits, 'Chapter edits')
    expect(listsOf(readTodos()).map((list) => list.name)).toEqual(['Groceries', 'Chapter edits'])
    const milk = addTodo('Milk', { list: groceries })!
    const general = addTodo('Post the letter')!
    expect(listOf(readTodos()[milk] as never, readTodos())).toBe(groceries)
    expect(listOf(readTodos()[general] as never, readTodos())).toBeUndefined()
    removeList(groceries)
    expect(listsOf(readTodos()).map((list) => list.name)).toEqual(['Chapter edits'])
    expect(todosOf(readTodos()).map((todo) => todo.text)).toEqual(['Post the letter'])
  })

  it('clears the ticked of one list, and leaves the rest', () => {
    const edits = addList('Edits')!
    const a = addTodo('One', { list: edits })!
    addTodo('Two', { list: edits })
    const c = addTodo('Three')!
    changeTodo(a, { done: true })
    changeTodo(c, { done: true })
    clearDone(edits)
    expect(todosOf(readTodos()).map((todo) => todo.text)).toEqual(['Two', 'Three'])
  })

  it('takes in another device’s, and a backup’s in place of its own', () => {
    const mine = addTodo('Mine')!
    takeInTodos({ theirs: { at: Date.now(), made: 1, text: 'Theirs' } })
    expect(todosOf(readTodos()).map((todo) => todo.text)).toEqual(['Theirs', 'Mine'])
    replaceTodos({ backup: { at: 1, made: 1, text: 'From the backup' } })
    expect(todosOf(readTodos()).map((todo) => todo.text)).toEqual(['From the backup'])
    expect(readTodos()[mine]).toBeUndefined()
  })
})

describe('changes against another device’s clock', () => {
  it('wins over what came from a device whose clock runs ahead, a tick and a delete alike', () => {
    const ahead = Date.now() + 3_600_000
    takeInTodos({ x: { at: ahead, made: 1, text: 'From a fast clock' }, y: { at: ahead, made: 2, text: 'Also' } })
    const server = readTodos()
    changeTodo('x', { done: true })
    removeTodo('y')
    const merged = mergeTodos(server, readTodos())
    expect((merged.x as { done?: number }).done).toBeDefined()
    expect(merged.y).toMatchObject({ gone: true })
  })

  it('writes nothing for a change that changes nothing', () => {
    const id = addTodo('Same', { due: '2026-12-14' })!
    const was = readTodos()[id]
    const sent = vi.fn()
    window.addEventListener(TODOS_CHANGED, sent)
    changeTodo(id, { text: 'Same', due: '2026-12-14', note: null })
    window.removeEventListener(TODOS_CHANGED, sent)
    expect(readTodos()[id]).toBe(was)
    expect(sent).not.toHaveBeenCalled()
  })
})

describe('past the most kept', () => {
  const many = (prefix: string, count: number, at: number): Todos => Object.fromEntries(Array.from({ length: count }, (_, i) => [`${prefix}${i}`, { at: at + i, made: i, text: `${prefix} ${i}` }]))

  it('keeps the same ones whichever device merges, the last changed', () => {
    const a = many('a', 6000, 1000)
    const b = many('b', 6000, 2000)
    const one = mergeTodos(a, b)
    expect(Object.keys(one)).toEqual(Object.keys(mergeTodos(b, a)))
    expect(Object.keys(one)).toHaveLength(10_000)
    expect(one.b5999).toBeDefined()
  })

  it('adds no more to-dos or lists when full, and says so', () => {
    replaceTodos(many('a', 10_000, 1000))
    expect(addTodo('One too many')).toBeNull()
    expect(addList('A list too many')).toBeNull()
  })
})
