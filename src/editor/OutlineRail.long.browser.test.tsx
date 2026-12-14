import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { Editor } from '@tiptap/core'
import '../index.css'
import { nibExtensions } from './extensions'
import { OutlineRail } from './OutlineRail'

/**
 * A long outline, with the app's own styles, which the rail's height comes
 * from: on its own file, as they step the rail aside in the narrower window
 * OutlineRail.browser.test.tsx works in.
 */

let editor: Editor | undefined

beforeEach(() => page.viewport(1400, 900))
afterEach(async () => {
  cleanup()
  editor?.destroy()
  editor = undefined
  document.body.replaceChildren()
  document.head.querySelectorAll('style:not([data-vite-dev-id])').forEach((node) => node.remove())
  await page.viewport(414, 896)
})

/** A page of fifty headings, each with a tall paragraph, under a rail in a box as tall as the app's main. */
function mount() {
  // Tall paragraphs, so each heading in turn can be scrolled to the top.
  document.head.appendChild(document.createElement('style')).textContent = '.nib-editor p { height: 400px }'
  const main = document.body.appendChild(document.createElement('div'))
  main.style.cssText = 'position: relative; height: 600px'
  const scroller = main.appendChild(document.createElement('div'))
  scroller.setAttribute('data-scroll', '')
  scroller.style.cssText = 'height: 300px; overflow-y: auto'
  editor = new Editor({
    element: scroller.appendChild(document.createElement('div')),
    extensions: nibExtensions(true),
    content: Array.from({ length: 50 }, (_, i) => `<h2>Heading ${i + 1}</h2><p>Words.</p>`).join(''),
    editorProps: { attributes: { class: 'nib-editor' } },
  })
  render(<OutlineRail editor={editor} />, { container: main.appendChild(document.createElement('div')) })
  return scroller
}

const rail = () => document.querySelector<HTMLElement>('.nib-rail')!
const entry = (name: string) => screen.getByRole('button', { name })
/** Whether `element` is all inside what the rail shows, and inside the box it has. */
const shown = (element: HTMLElement) => {
  const [box, own] = [rail().parentElement!.getBoundingClientRect(), rail().getBoundingClientRect()]
  const { top, bottom } = element.getBoundingClientRect()
  return top >= Math.max(box.top, own.top) - 1 && bottom <= Math.min(box.bottom, own.bottom) + 1
}

// It ran on past the bottom of the window, its last headings out of reach (the audit of 2026-12-12).
describe('a long outline', () => {
  it('stays in its box, and scrolls to its last entries', async () => {
    mount()
    const box = rail().parentElement!.getBoundingClientRect()
    expect(rail().getBoundingClientRect().bottom).toBeLessThanOrEqual(box.bottom + 1)
    expect(shown(entry('Heading 50'))).toBe(false)
    rail().scrollTop = rail().scrollHeight
    expect(shown(entry('Heading 50'))).toBe(true)
    // Each entry as tall as its words, none squeezed to fit.
    expect(screen.getAllByRole('button').every((button) => button.getBoundingClientRect().height >= 14)).toBe(true)
  })

  it('keeps the heading the reader is at in sight, down the page and back', async () => {
    const scroller = mount()
    scroller.scrollTop = scroller.scrollHeight
    await waitFor(() => expect(entry('Heading 50').getAttribute('aria-current')).toBe('location'))
    await waitFor(() => expect(shown(entry('Heading 50'))).toBe(true))
    scroller.scrollTop = 0
    await waitFor(() => expect(entry('Heading 1').getAttribute('aria-current')).toBe('location'))
    await waitFor(() => expect(shown(entry('Heading 1'))).toBe(true))
  })
})
