import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { Editor } from '@tiptap/core'
import '../index.css'

/**
 * On iPhone and iPad the system's Cut, Copy and Paste menu sits by the
 * selection, over the ••• panel's rows ("Add a note to self" among them), so
 * opening the panel asks the app to put it away (NibWindowPlugin).
 */

const { hideEditMenu } = vi.hoisted(() => ({ hideEditMenu: vi.fn(() => Promise.resolve()) }))
vi.mock('../lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/platform')>()), touchApp: true }))
vi.mock('../lib/keyboard', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/keyboard')>()), nibWindow: { hideEditMenu } }))

const { nibExtensions } = await import('./extensions')
const { SelectionToolbar } = await import('./SelectionToolbar')

let editor: Editor | undefined

afterEach(() => {
  cleanup()
  editor?.destroy()
  editor = undefined
  document.body.replaceChildren()
})

describe('the selection toolbar on iPhone and iPad', () => {
  it('puts the system’s menu away as ••• opens, and only then', async () => {
    const element = document.createElement('div')
    document.body.append(element)
    editor = new Editor({ element, extensions: nibExtensions(true), content: '<p>at seven</p>' })
    render(<SelectionToolbar editor={editor} showHeading />)
    editor.view.dom.focus()
    editor.commands.setTextSelection({ from: 1, to: 9 })

    await userEvent.click(await screen.findByLabelText('More'))
    expect(await screen.findByText('Add a note to self')).toBeTruthy()
    expect(hideEditMenu).toHaveBeenCalledOnce()

    await userEvent.click(screen.getByLabelText('More'))
    await waitFor(() => expect(screen.queryByText('Add a note to self')).toBeNull())
    expect(hideEditMenu).toHaveBeenCalledOnce()
  })

  // At 320 points (an iPhone with Display Zoom, an iPad in Slide Over), eight 44-point buttons are 364 wide, and •••, on touch
  // the only way to a footnote or a note to self, was cut off by the text's box (the audit of 2026-12-12).
  it('keeps ••• on a 320-point screen, with the styles that don’t fit beside it under it', async () => {
    await page.viewport(320, 640)
    await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
    onTestFinished(async () => {
      await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: false })
      await page.viewport(414, 896)
    })
    expect(matchMedia('(pointer: coarse)').matches).toBe(true)
    // As App's: the text's box, its sides 32 in, and nothing shown past them.
    const scroller = document.body.appendChild(document.createElement('div'))
    scroller.dataset.scroll = ''
    scroller.style.cssText = 'width: 320px; height: 600px; padding: 0 32px; overflow-x: hidden; overflow-y: auto'
    const element = scroller.appendChild(document.createElement('div'))
    element.style.cssText = 'position: relative; padding-top: 200px'
    editor = new Editor({ element, extensions: nibExtensions(true), content: '<p>at seven sharp</p>' })
    render(<SelectionToolbar editor={editor} showHeading />)
    editor.view.dom.focus()
    editor.commands.setTextSelection({ from: 1, to: 9 })

    const more = await screen.findByLabelText('More')
    await waitFor(() => expect(more.getBoundingClientRect().right).toBeLessThanOrEqual(scroller.getBoundingClientRect().right))
    const row = [...screen.getByRole('toolbar', { name: 'Selection' }).querySelectorAll('button')].map((button) => button.getAttribute('aria-label'))
    expect(row).toEqual(['Bold', 'Italic', 'Strikethrough', 'Add a link', 'Heading', 'More'])
    // What went is under •••, at the head of what's there.
    await userEvent.click(more)
    expect(await screen.findByText('Quote')).toBeTruthy()
    expect(screen.getByText('Code')).toBeTruthy()
  })
})
