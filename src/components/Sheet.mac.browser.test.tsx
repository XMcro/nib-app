import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

/**
 * In the Mac app Tab goes round the page from control to control, as it does
 * in a sheet (the audit of 2026-11-29): WebKit's own Tab reaches only fields
 * there, and the library, Stampbook, Market and Settings are buttons. The
 * Tabs here are made in script, which a browser doesn't act on itself: only
 * Nib moves the focus for them.
 */

vi.mock('../lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/platform')>()), nativeApp: true, macApp: true, touchApp: false }))

const { Sheet } = await import('./Sheet')

afterEach(cleanup)

const tab = (shiftKey = false) => (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true }))
const press = (key: string) => (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
const named = (name: string) => screen.getByRole('button', { name })

function page() {
  render(
    <div data-under-sheets>
      <button>Settings</button>
      <input aria-label="Search" />
      <button>Stampbook</button>
      <button disabled>Not now</button>
      <div className="nib-editor" contentEditable suppressContentEditableWarning role="textbox" aria-label="Writing" />
      <button>Market</button>
    </div>,
  )
}

describe('Tab in the Mac app', () => {
  it('goes from button to button through the page, the writing too, and round', () => {
    page()
    named('Settings').focus()
    tab()
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Search' }))
    tab()
    expect(document.activeElement).toBe(named('Stampbook'))
    tab()
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Writing' }))
    tab()
    expect(document.activeElement).toBe(named('Market'))
    tab()
    expect(document.activeElement).toBe(named('Settings'))
    tab(true)
    expect(document.activeElement).toBe(named('Market'))
  })

  // The close of 2026-11-30: from the code block's language, in the writing, it went to the first on the page.
  it('goes on from a control inside the writing to the one after the writing, and back to the writing', () => {
    render(
      <div data-under-sheets>
        <button>Settings</button>
        <div className="nib-editor" contentEditable suppressContentEditableWarning role="textbox" aria-label="Writing">
          <div contentEditable={false}>
            <select aria-label="Language">
              <option>js</option>
            </select>
          </div>
        </div>
        <button>Market</button>
      </div>,
    )
    const language = screen.getByRole('combobox', { name: 'Language' })
    language.focus()
    tab()
    expect(document.activeElement).toBe(named('Market'))
    language.focus()
    tab(true)
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Writing' }))
  })

  it('starts at the first with the focus nowhere', () => {
    page()
    ;(document.activeElement as HTMLElement | null)?.blur()
    tab()
    expect(document.activeElement).toBe(named('Settings'))
  })

  it('leaves a Tab the writing took for itself, and one with ⌃', () => {
    page()
    const writing = screen.getByRole('textbox', { name: 'Writing' })
    writing.addEventListener('keydown', (event) => event.preventDefault(), { once: true })
    writing.focus()
    tab()
    expect(document.activeElement).toBe(writing)
    named('Settings').focus()
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', ctrlKey: true, bubbles: true, cancelable: true }))
    expect(document.activeElement).toBe(named('Settings'))
  })

  // The owner's decision of 30 November: a Tab in a paragraph went on to the word count, and the next Space opened its form.
  it('keeps a Tab typed in the writing there, and a Shift+Tab', () => {
    page()
    const writing = screen.getByRole('textbox', { name: 'Writing' })
    writing.focus()
    tab()
    expect(document.activeElement).toBe(writing)
    tab(true)
    expect(document.activeElement).toBe(writing)
  })

  it('lets Tab pass the writing on the way round, till something is typed or clicked there', () => {
    page()
    const writing = screen.getByRole('textbox', { name: 'Writing' })
    named('Stampbook').focus()
    tab()
    expect(document.activeElement).toBe(writing)
    press('a')
    tab()
    expect(document.activeElement).toBe(writing)
    named('Market').focus()
    tab(true)
    expect(document.activeElement).toBe(writing)
    writing.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    tab(true)
    expect(document.activeElement).toBe(writing)
  })

  it('goes on after Escape, either way, even from where the writing takes Tab for itself (a list)', () => {
    page()
    const writing = screen.getByRole('textbox', { name: 'Writing' })
    const indented: string[] = []
    writing.addEventListener('keydown', (event) => {
      if (event.key !== 'Tab') return
      indented.push('indent')
      event.preventDefault()
    })
    writing.focus()
    press('Escape')
    tab()
    expect(document.activeElement).toBe(named('Market'))
    writing.focus()
    press('Escape')
    tab(true)
    expect(document.activeElement).toBe(named('Stampbook'))
    expect(indented).toEqual([])
    // Escape, then typing, and the Tab is the writing's again.
    writing.focus()
    press('Escape')
    press('a')
    tab()
    expect(document.activeElement).toBe(writing)
    expect(indented).toEqual(['indent'])
  })

  // The check of the picks: an Escape the writing uses itself (it closes the link picker, or a note being read)
  // armed the way out too, and the next Tab in a list left the writing instead of indenting.
  it('doesn’t take an Escape the writing used for itself as the way out', () => {
    page()
    const writing = screen.getByRole('textbox', { name: 'Writing' })
    const indented: string[] = []
    writing.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') event.preventDefault()
      if (event.key !== 'Tab') return
      indented.push('indent')
      event.preventDefault()
    })
    writing.focus()
    press('Escape')
    tab()
    expect(document.activeElement).toBe(writing)
    expect(indented).toEqual(['indent'])
  })

  it('leaves the page under a sheet alone: the sheet has its own', () => {
    page()
    render(
      <Sheet label="A sheet" onClose={() => {}}>
        <button>First</button>
        <button>Last</button>
      </Sheet>,
    )
    named('First').focus()
    tab()
    expect(document.activeElement).toBe(named('Last'))
    tab()
    expect(document.activeElement).toBe(named('First'))
  })
})
