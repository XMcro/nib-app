import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import type { Editor as Live, JSONContent } from '@tiptap/react'
import '../index.css'
import { setSpelling } from '../lib/spelling'
import { Editor } from './Editor'

vi.mock('../lib/platform', async (actual) => ({ ...(await actual<typeof import('../lib/platform')>()), nativeApp: true, touchApp: true, macApp: false }))

/**
 * Settings → Writing's spelling switch (lib/spelling), in the writing. Off,
 * the device's own spelling, grammar and autocorrect are asked for none:
 * iOS 27's grammar check otherwise shimmers its finds in a copy that comes
 * away from the line as the writing scrolls.
 */

const DOC: JSONContent = {
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'They was very self aware about it.' }] },
    { type: 'codeBlock', attrs: { language: null }, content: [{ type: 'text', text: 'set in mono' }] },
  ],
}

let live: Live | null = null
const writing = () => document.querySelector<HTMLElement>('.ProseMirror')!
const open = () => render(<Editor kind="page" initialBody={DOC} focus={false} onChange={() => {}} onEditor={(editor) => (live = editor)} />)

beforeEach(() => localStorage.removeItem('nib-spelling'))
afterEach(() => {
  cleanup()
  live = null
  localStorage.removeItem('nib-spelling')
})

describe('The spelling switch', () => {
  it('on, as ever: the writing asks nothing of the device', async () => {
    open()
    await waitFor(() => expect(live).not.toBeNull())
    expect(writing().hasAttribute('spellcheck')).toBe(false)
    expect(writing().hasAttribute('autocorrect')).toBe(false)
    expect(writing().spellcheck).toBe(true)
  })

  it('off: no spelling, grammar or autocorrect in the writing, a plain code block in it too', async () => {
    setSpelling(false)
    open()
    await waitFor(() => expect(live).not.toBeNull())
    expect(writing().getAttribute('spellcheck')).toBe('false')
    expect(writing().getAttribute('autocorrect')).toBe('off')
    expect(writing().querySelector('code')!.spellcheck).toBe(false)
  })

  it('reaches a document already open, either way', async () => {
    open()
    await waitFor(() => expect(live).not.toBeNull())
    act(() => setSpelling(false))
    await waitFor(() => expect(writing().getAttribute('spellcheck')).toBe('false'))
    expect(writing().getAttribute('autocorrect')).toBe('off')
    act(() => setSpelling(true))
    await waitFor(() => expect(writing().hasAttribute('spellcheck')).toBe(false))
    expect(writing().hasAttribute('autocorrect')).toBe(false)
    // Still the writing it was: its class and the rest.
    expect(writing().classList.contains('ProseMirror')).toBe(true)
  })
})
