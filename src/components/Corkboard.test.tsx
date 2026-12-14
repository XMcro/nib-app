// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Item } from '../db/db'
import { Summary } from './Corkboard'

const chapter: Item = { id: 'a', kind: 'page', body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Shingle' }] }] }, version: 1, createdAt: 1, updatedAt: 1 }

afterEach(cleanup)

// Return ended a summary mid-word, cutting off Japanese and Chinese typed through an input method (the audit of 2026-12-12).
describe('a chapter’s summary', () => {
  it('leaves Return to an input method while it’s choosing the words, and ends with the next', async () => {
    const onSummary = vi.fn()
    render(<Summary item={chapter} lines={1} onSummary={onSummary} />)
    await userEvent.click(screen.getByRole('button', { name: 'Add a summary of Shingle' }))
    const field = screen.getByRole('textbox', { name: 'Summary of Shingle' })
    fireEvent.change(field, { target: { value: '彼女は' } })
    expect(fireEvent.keyDown(field, { key: 'Enter', isComposing: true })).toBe(true)
    expect(onSummary).not.toHaveBeenCalled()
    expect(screen.getByRole('textbox', { name: 'Summary of Shingle' })).toBe(field)

    fireEvent.keyDown(field, { key: 'Enter' })
    expect(onSummary).toHaveBeenCalledWith('彼女は')
  })
})
