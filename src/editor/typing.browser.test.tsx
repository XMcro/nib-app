import { afterEach, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { cleanup, render, waitFor } from '@testing-library/react'
import type { Editor as Live, JSONContent } from '@tiptap/react'
import '../index.css'
import type { Item } from '../db/db'
import { Editor } from './Editor'
import { written, type Typed } from '../lib/typed'
import { wordsToday } from '../lib/writtenHere'

/**
 * Seen in the audit of 25 November (M13): every key wrote the whole document
 * out as JSON for a save 400 ms later, which only the last of them is used
 * for. At 158,000 words that was a copy of the book per letter.
 */

const para = (text: string): JSONContent => ({ type: 'paragraph', content: [{ type: 'text', text }] })

let live: Live | null = null
afterEach(() => {
  cleanup()
  live = null
})

it('doesn’t write the whole document out at each key, only when the save asks for it', async () => {
  const typed: Typed[] = []
  render(<Editor kind="note" initialBody={{ type: 'doc', content: [para('A start.')] }} focus={false} onChange={(body) => typed.push(body)} onEditor={(editor) => (live = editor)} />)
  await waitFor(() => expect(live).not.toBeNull())
  const node = Object.getPrototypeOf(live!.state.doc) as { toJSON: () => unknown }
  const toJSON = vi.spyOn(node, 'toJSON')
  const wholes = () => toJSON.mock.contexts.filter((one) => (one as { type: { name: string } }).type.name === 'doc').length
  await userEvent.click(document.querySelector<HTMLElement>('.ProseMirror')!)
  await userEvent.keyboard('{Control>}{End}{/Control} and more')
  expect(typed.length).toBeGreaterThanOrEqual(9)
  expect(wholes()).toBe(0)
  // All of it, when it is wanted.
  expect(written(typed.at(-1)!)).toEqual({ type: 'doc', content: [para('A start. and more')] })
  expect(wholes()).toBe(1)
  toJSON.mockRestore()
})

// Docs/audit-2026-11-25.md, left from M4: a paste was measured for the day's count by writing the whole document out, before it and after.
it('doesn’t write the whole document out to count what a paste added, and counts it as the day’s count does', async () => {
  const body: JSONContent = {
    type: 'doc',
    content: [
      para('A start.'),
      { type: 'bulletList', content: [{ type: 'listItem', content: [para('First item')] }, { type: 'listItem', content: [para('Second item')] }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'A line' }, { type: 'hardBreak' }, { type: 'text', text: 'and the next.' }] },
    ],
  }
  const item: Item = { id: 'measured', kind: 'page', body, createdAt: 0, updatedAt: 0, version: 1 }
  render(<Editor kind="page" item={item} initialBody={body} focus={false} onChange={() => {}} onEditor={(editor) => (live = editor)} />)
  await waitFor(() => expect(live).not.toBeNull())
  const today = () => wordsToday([{ ...item, body: live!.getJSON() }], Date.now())
  expect(today()).toBe(0)
  live!.commands.insertContentAt(live!.state.doc.content.size - 1, ' Four words typed here.')
  expect(today()).toBe(4)
  const node = Object.getPrototypeOf(live!.state.doc) as { toJSON: () => unknown }
  const toJSON = vi.spyOn(node, 'toJSON')
  const wholes = () => toJSON.mock.contexts.filter((one) => (one as { type: { name: string } }).type.name === 'doc').length
  const paste = (type: string, data: string) => {
    const clipboardData = new DataTransfer()
    clipboardData.setData(type, data)
    live!.view.dom.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData }))
  }
  const at = (text: string) => {
    let found = -1
    live!.state.doc.descendants((one, pos) => void (one.text === text && (found = pos)))
    return found
  }
  // Into the middle of a word, so it joins words at both ends; then paragraphs into a list's line, splitting it.
  live!.commands.setTextSelection(at('First item') + 2)
  paste('text/plain', 'alpha beta gamma')
  await new Promise((resolve) => setTimeout(resolve, 0))
  live!.commands.setTextSelection(at('Second item') + 3)
  paste('text/html', '<p>one two</p><p>three</p><ul><li>four</li></ul>')
  await new Promise((resolve) => setTimeout(resolve, 0))
  expect(live!.getText()).toContain('alpha beta gamma')
  expect(live!.getText()).toContain('three')
  expect(wholes()).toBe(0)
  toJSON.mockRestore()
  expect(today()).toBe(4)
})
