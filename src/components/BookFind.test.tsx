// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { Item } from '../db/db'
import { BookFind } from './BookFind'

const chapter = (id: string, text: string, number: number) => ({
  item: { id, kind: 'page', body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] }, version: 1, createdAt: 1, updatedAt: 1 } as Item,
  number,
})
const book = [chapter('one', 'The colour of the sea.', 1), chapter('two', 'The color of the sky.', 2)]

beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }))
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('a book’s Replace all', () => {
  it('waits for a search of the words typed now, not the one before', async () => {
    const onRewrite = vi.fn(async () => [])
    render(<BookFind chapters={book} onOpenAt={vi.fn()} onRewrite={onRewrite} onClose={vi.fn()} />)
    await act(async () => {})
    const find = screen.getByRole('textbox', { name: 'Find in this book' })
    const replaceAll = screen.getByRole('button', { name: 'Replace all' })
    fireEvent.change(find, { target: { value: 'colour' } })
    act(() => vi.advanceTimersByTime(150))
    expect(screen.getByRole('status').textContent).toBe('1 in 1 chapter')

    // Pressed before the book is looked through for the new words.
    fireEvent.change(find, { target: { value: 'color' } })
    fireEvent.click(replaceAll)
    expect(onRewrite).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(150))
    // Or a switch flipped.
    fireEvent.click(screen.getByRole('button', { name: 'Whole words' }))
    fireEvent.click(replaceAll)
    expect(onRewrite).not.toHaveBeenCalled()

    act(() => vi.advanceTimersByTime(150))
    await act(async () => fireEvent.click(replaceAll))
    expect(onRewrite).toHaveBeenCalledExactlyOnceWith(['two'], expect.any(Function))
  })
})
