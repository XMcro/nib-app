import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Editor } from '@tiptap/core'
import '../index.css'

/**
 * On an iPhone or iPad the keyboard and its bar lie over the status line while
 * the text has focus, and words are chosen only then: their count has to come
 * up clear of the two (editor/FormatBar's `--nib-above-bar`).
 */

vi.mock('../lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/platform')>()), touchApp: true }))

const { nibExtensions } = await import('./extensions')
const { EditorStatus } = await import('./EditorStatus')

let editor: Editor | undefined

afterEach(() => {
  cleanup()
  editor?.destroy()
  editor = undefined
  document.body.replaceChildren()
  document.documentElement.style.removeProperty('--nib-above-bar')
})

describe('words chosen on iPhone and iPad', () => {
  it('are counted above the keyboard and its bar, and the line goes back down after', async () => {
    const element = document.createElement('div')
    document.body.append(element)
    editor = new Editor({ element, extensions: nibExtensions(true), content: '<p>one two three four five</p>' })
    render(<EditorStatus editor={editor} />)
    // What FormatBar measured: the keyboard and the bar, 300 up from the foot of the screen.
    document.documentElement.style.setProperty('--nib-above-bar', '300px')
    const status = () => screen.getByRole('button')
    expect(status().getBoundingClientRect().bottom).toBeGreaterThan(innerHeight - 300)

    await act(async () => {
      editor!.view.dom.focus()
      editor!.commands.setTextSelection({ from: 1, to: 8 })
    })
    await waitFor(() => expect(status().textContent).toBe('2 of 5 words'))
    expect(status().getBoundingClientRect().bottom).toBeLessThanOrEqual(innerHeight - 300)

    await act(async () => void editor!.commands.setTextSelection(3))
    await waitFor(() => expect(status().textContent).toBe('5 words · 1 min'))
    expect(status().getBoundingClientRect().bottom).toBeGreaterThan(innerHeight - 300)
  })
})

describe('a goal’s deadline on an iPhone', () => {
  it('is drawn without the system’s look, no wider than it’s given: with it, an iPhone keeps a date’s padding outside its width (the device check of 19 December)', () => {
    const element = document.createElement('div')
    document.body.append(element)
    editor = new Editor({ element, extensions: nibExtensions(true), content: '<p>one</p>' })
    const goals = { plus: true, sprint: null, sprintDone: null, onSetGoal: vi.fn(), onStartSprint: vi.fn(), onStopSprint: vi.fn(), onDismissSprint: vi.fn(), onPlus: vi.fn(), request: null }
    render(<EditorStatus editor={editor} item={{ id: 'x', kind: 'note', body: { type: 'doc' }, version: 1, createdAt: 1, updatedAt: 1 }} goals={goals} />)
    fireEvent.click([...document.querySelectorAll<HTMLButtonElement>('button[aria-expanded]')].at(-1)!)
    fireEvent.click(screen.getByRole('button', { name: 'Set a goal for this' }))
    const deadline = screen.getByLabelText('Deadline, optional')
    expect(getComputedStyle(deadline).appearance).toBe('none')
    expect(deadline.getBoundingClientRect().width).toBeLessThanOrEqual(130)
  })
})
