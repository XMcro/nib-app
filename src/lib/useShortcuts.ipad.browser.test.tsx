import { afterEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'

/**
 * On an iPad with a keyboard, Nib's own shortcuts work (the owner's decision
 * of 30 November): they were all ignored there, as they still are on an
 * iPhone (nativeFocus.browser.test). And what names them, and a field's ring,
 * wait for a key only a keyboard has. The keys here are made in script, as a
 * keyboard's would arrive at the page.
 */

vi.mock('./platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./platform')>()),
  nativeApp: true,
  macApp: false,
  touchApp: true,
  showsShortcuts: true,
  deviceKind: () => 'ipad',
}))

const { useShortcuts } = await import('./useShortcuts')

afterEach(() => {
  cleanup()
  delete document.documentElement.dataset.keys
  localStorage.clear()
})

function keys() {
  const ran = {
    toggleLibrary: vi.fn(),
    startNew: vi.fn(),
    togglePalette: vi.fn(),
    toggleFocus: vi.fn(),
    find: vi.fn(),
    searchLibrary: vi.fn(),
    back: vi.fn(() => false),
    tab: vi.fn((_id: string) => true),
  }
  function Page() {
    useShortcuts(ran)
    return <div className="nib-editor" contentEditable suppressContentEditableWarning role="textbox" aria-label="Writing" />
  }
  render(<Page />)
  return ran
}

const press = (code: string, { key = code, meta = false, shift = false, alt = false, ctrl = false } = {}) => {
  const event = new KeyboardEvent('keydown', { key, code, metaKey: meta, shiftKey: shift, altKey: alt, ctrlKey: ctrl, bubbles: true, cancelable: true })
  screen.getByRole('textbox', { name: 'Writing' }).dispatchEvent(event)
  return event
}

describe('a keyboard on an iPad', () => {
  it('runs Nib’s own shortcuts, the Mac’s keys among them', () => {
    const ran = keys()
    press('KeyK', { key: 'k', meta: true })
    press('KeyF', { key: 'f', meta: true })
    press('KeyF', { key: 'F', meta: true, shift: true })
    press('KeyF', { key: 'ƒ', meta: true, alt: true })
    press('Backslash', { key: '\\', meta: true })
    press('KeyS', { key: 's', meta: true, ctrl: true })
    expect([ran.togglePalette, ran.find, ran.toggleFocus, ran.searchLibrary].map((one) => one.mock.calls.length)).toEqual([1, 1, 1, 1])
    expect(ran.toggleLibrary).toHaveBeenCalledTimes(2)
    for (const [code, options] of [
      ['KeyN', { key: 'n', meta: true }],
      ['KeyN', { key: 'N', meta: true, shift: true }],
      ['KeyE', { key: 'E', meta: true, shift: true }],
      ['BracketRight', { key: ']', meta: true }],
      ['BracketLeft', { key: '[', meta: true }],
      ['KeyT', { key: 't', meta: true }],
    ] as const) {
      expect(press(code, options).defaultPrevented, code).toBe(true)
    }
    expect(ran.tab.mock.calls.map(([id]) => id)).toEqual(['new-note', 'new-page', 'export-one', 'format-indent', 'format-outdent', 'tab-new'])
  })

  // A sheet on a touch screen leaves the focus where it was (components/Sheet): Commands' words went into the writing under it.
  it('opens Commands with ⌘K ready to type in', async () => {
    function Page() {
      const [open, setOpen] = useState(false)
      useShortcuts({ toggleLibrary() {}, startNew() {}, togglePalette: () => setOpen((was) => !was), toggleFocus() {}, find() {}, searchLibrary() {}, back: () => false, tab: () => false })
      return (
        <>
          <div className="nib-editor" contentEditable suppressContentEditableWarning role="textbox" aria-label="Writing" />
          {open && (
            <div role="dialog" aria-label="Commands" aria-modal="true">
              <input aria-label="Type a command" />
            </div>
          )}
        </>
      )
    }
    render(<Page />)
    screen.getByRole('textbox', { name: 'Writing' }).focus()
    await act(async () => void press('KeyK', { key: 'k', meta: true }))
    await act(() => new Promise((resolve) => requestAnimationFrame(resolve)))
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Type a command' }))
  })

  it('lets ⌘B reach the writing, whose editor bolds', () => {
    keys()
    const reached: boolean[] = []
    screen.getByRole('textbox', { name: 'Writing' }).addEventListener('keydown', (event) => reached.push(event.defaultPrevented))
    press('KeyB', { key: 'b', meta: true })
    expect(reached).toEqual([false])
  })

  it('names shortcuts and rings fields after a key only a keyboard has, not after typing, and only till Nib closes', () => {
    // Remembered under 1.0, when one keypress turned the hints on for good: not now.
    localStorage.setItem('nib-keys', '1')
    document.documentElement.dataset.keys = ''
    keys()
    expect('keys' in document.documentElement.dataset).toBe(false)
    expect(localStorage.getItem('nib-keys')).toBeNull()
    // The on-screen keyboard types letters and Return, and a larger iPad's has Tab.
    press('KeyA', { key: 'a' })
    press('Enter', { key: 'Enter' })
    press('Tab', { key: 'Tab' })
    press('', { key: 'a' })
    expect('keys' in document.documentElement.dataset).toBe(false)
    for (const key of ['Escape', 'ArrowDown']) {
      delete document.documentElement.dataset.keys
      press(key)
      expect('keys' in document.documentElement.dataset, key).toBe(true)
    }
    delete document.documentElement.dataset.keys
    press('MetaLeft', { key: 'Meta', meta: true })
    expect('keys' in document.documentElement.dataset).toBe(true)
    expect(localStorage.getItem('nib-keys')).toBeNull()
  })
})
