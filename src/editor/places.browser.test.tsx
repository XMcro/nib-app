import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import type { ComponentProps } from 'react'
import type { Editor as TiptapEditor, JSONContent } from '@tiptap/react'
import type { Item } from '../db/db'
import { keepPlace, placeOf } from '../lib/places'
import { Editor } from './Editor'
import { forget } from './kept'

/**
 * A document opened where it was left on this device (lib/places, through
 * useKeptEditor): its caret, and as far down as it was. Not a locked one's,
 * and not when it's opened at a place of its own (App's openingAtPlace).
 */

const long: JSONContent = { type: 'doc', content: Array.from({ length: 80 }, (_, i) => ({ type: 'paragraph', content: [{ type: 'text', text: `Boat ${i + 1} leaves on the hour.` }] })) }
const item = (id: string, locked = false) => ({ id, kind: 'page', version: 1, createdAt: 0, updatedAt: 0, body: long, ...(locked && { vault: { salt: 's', sealed: 's' } }) }) as Item
const drawn = (props: Partial<ComponentProps<typeof Editor>>) => (
  <div data-scroll style={{ height: 300, overflowY: 'auto' }}>
    <Editor key={props.docKey} kind="page" focus={false} onChange={() => {}} initialBody={long} {...props} />
  </div>
)
const scroller = () => document.querySelector<HTMLElement>('[data-scroll]')!
const frames = () => act(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))

let editor: TiptapEditor | null = null
const onEditor = (live: TiptapEditor | null) => void (live && (editor = live))
/** The document `id` on screen, its caret put at `at` and scrolled `down`, once its own opening has settled. */
async function leftAt(id: string, at: number, down: number, props: Partial<ComponentProps<typeof Editor>> = {}) {
  editor = null
  const shown = render(drawn({ docKey: `${id}:1`, item: item(id), onEditor, ...props }))
  await waitFor(() => expect(editor).not.toBeNull())
  await frames()
  act(() => void editor!.commands.setTextSelection(at))
  scroller().scrollTop = down
  return shown
}

beforeEach(() => localStorage.removeItem('nib-places'))
afterEach(() => {
  cleanup()
  forget(() => false)
  document.body.replaceChildren()
})

describe('a document opened again', () => {
  it('is where it was left: its caret, and as far down as it was', async () => {
    const { rerender } = await leftAt('a', 500, 900)
    rerender(drawn({ docKey: 'b:1', item: item('b'), onEditor }))
    expect(placeOf('a')).toEqual({ anchor: 500, head: 500, scroll: 900 })

    editor = null
    rerender(drawn({ docKey: 'a:1', item: item('a'), onEditor }))
    await waitFor(() => expect(editor).not.toBeNull())
    await frames()
    expect(editor!.state.selection.from).toBe(500)
    expect(scroller().scrollTop).toBe(900)
  })

  // Seen on the iPhone 18 Pro simulator, 2026-11-27: words chosen when it was left came back chosen, unseen on touch with
  // nothing in focus, and Read aloud read those words alone.
  it('has its caret back where words were chosen, not the words chosen', async () => {
    keepPlace('a', { anchor: 300, head: 500, scroll: 900 })
    render(drawn({ docKey: 'a:1', item: item('a'), onEditor }))
    await waitFor(() => expect(editor).not.toBeNull())
    await frames()
    expect(editor!.state.selection.empty).toBe(true)
    expect(editor!.state.selection.head).toBe(500)
  })

  it('opened again in place of itself, changed elsewhere, is where it is now, not where it was last left', async () => {
    keepPlace('a', { anchor: 40, head: 40, scroll: 0 })
    const { rerender } = await leftAt('a', 500, 900)
    editor = null
    rerender(drawn({ docKey: 'a:2', item: { ...item('a'), version: 2 }, onEditor }))
    await waitFor(() => expect(editor).not.toBeNull())
    await frames()
    expect(editor!.state.selection.from).toBe(500)
    expect(scroller().scrollTop).toBe(900)
  })

  it('keeps where it is as Nib goes, which may be for good', async () => {
    await leftAt('a', 300, 600)
    window.dispatchEvent(new Event('pagehide'))
    expect(placeOf('a')).toEqual({ anchor: 300, head: 300, scroll: 600 })
  })

  it('isn’t put back where it was left when it’s opened at a place of its own', async () => {
    keepPlace('a', { anchor: 500, head: 500, scroll: 900 })
    editor = null
    render(drawn({ docKey: 'a:1', item: item('a'), onEditor, placed: () => true }))
    await waitFor(() => expect(editor).not.toBeNull())
    await frames()
    expect(editor!.state.selection.from).not.toBe(500)
    expect(scroller().scrollTop).not.toBe(900)
  })

  it('keeps no place for a locked one, and lets go of one kept from before it was locked', async () => {
    keepPlace('a', { anchor: 500, head: 500, scroll: 900 })
    editor = null
    const { rerender } = render(drawn({ docKey: 'a:1', item: item('a', true), onEditor }))
    await waitFor(() => expect(editor).not.toBeNull())
    await frames()
    expect(editor!.state.selection.from).not.toBe(500)
    expect(scroller().scrollTop).not.toBe(900)
    act(() => void editor!.commands.setTextSelection(300))
    window.dispatchEvent(new Event('pagehide'))
    rerender(drawn({ docKey: 'b:1', item: item('b'), onEditor }))
    expect(placeOf('a')).toBeNull()
  })
})
