import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { cleanup, render, screen } from '@testing-library/react'
import './index.css'
import { applyTheme, NAMED } from './lib/theme'

/**
 * Where the keyboard is (the audit of 2026-11-29): WebKit's own ring is
 * faint, and fields that turned theirs off showed nothing at all. A ring in
 * the ink, a little out from the edge, for the keyboard only: none for a
 * click, none on the writing, which has its caret, and none on what takes the
 * focus only to be read from (a sheet, a heading).
 */

afterEach(() => {
  cleanup()
  applyTheme('light')
})

const ink = () => {
  const probe = Object.assign(document.createElement('span'), { className: 'text-ink' })
  document.body.append(probe)
  const color = getComputedStyle(probe).color
  probe.remove()
  return color
}
const ring = (element: Element) => {
  const style = getComputedStyle(element)
  return { style: style.outlineStyle, width: style.outlineWidth, color: style.outlineColor, offset: style.outlineOffset }
}

function page() {
  render(
    <div>
      <button>Before</button>
      <input aria-label="Search" className="outline-none" />
      <button className="outline-none">After</button>
      <div className="nib-editor" contentEditable suppressContentEditableWarning role="textbox" aria-label="Writing">
        Words
      </div>
      <div role="dialog" aria-label="A sheet" tabIndex={-1} className="outline-none" />
    </div>,
  )
}

describe('the focus ring', () => {
  it('rings a button reached with Tab, in the ink, out from its edge', async () => {
    page()
    await userEvent.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Before' }))
    expect(ring(document.activeElement!)).toEqual({ style: 'solid', width: '2px', color: ink(), offset: '2px' })
  })

  it('rings a field that turned its own off', async () => {
    page()
    await userEvent.tab()
    await userEvent.tab()
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Search' }))
    expect(ring(document.activeElement!).style).toBe('solid')
    await userEvent.tab()
    expect(ring(screen.getByRole('button', { name: 'After' })).style).toBe('solid')
  })

  it('shows none for a click', async () => {
    page()
    await userEvent.click(screen.getByRole('button', { name: 'After' }))
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'After' }))
    expect(ring(document.activeElement!).style).toBe('none')
  })

  it('leaves the writing and a sheet without one', async () => {
    page()
    const writing = screen.getByRole('textbox', { name: 'Writing' })
    await userEvent.tab()
    writing.focus()
    expect(document.activeElement).toBe(writing)
    expect(ring(writing).style).toBe('none')
    const sheet = screen.getByRole('dialog', { name: 'A sheet' })
    sheet.focus()
    expect(ring(sheet).style).toBe('none')
  })

  it('is the ink of every theme', async () => {
    page()
    await userEvent.tab()
    for (const theme of ['light', 'dark', ...NAMED.map((one) => one.id)] as const) {
      applyTheme(theme)
      expect(ring(document.activeElement!).color, theme).toBe(ink())
    }
  })

  // The close of 2026-11-30: drawn in the ink of whatever it was in, it was a tile's own ink on Look's theme tiles, each
  // in its theme (1.0 to 1.95:1 on the page round it), and the light themes' ink on the dark Plus card (1.02 to 1.84:1).
  const luminance = (color: string) => {
    const [r, g, b] = color.match(/\d+(\.\d+)?/g)!.slice(0, 3).map((v) => (Number(v) / 255 <= 0.03928 ? Number(v) / 255 / 12.92 : ((Number(v) / 255 + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
    return (hi + 0.05) / (lo + 0.05)
  }
  const THEMES = ['light', 'dark', ...NAMED.map((one) => one.id)] as const

  it('stays the page’s ink on a tile drawn in a theme of its own', async () => {
    render(
      <div>
        <button data-theme="purple-green" className="dark">
          Purple Green
        </button>
        <button data-theme="cream-soda">Cream Soda</button>
      </div>,
    )
    for (const theme of THEMES) {
      applyTheme(theme)
      for (const name of ['Purple Green', 'Cream Soda']) {
        screen.getByRole('button', { name }).focus({ focusVisible: true } as FocusOptions)
        expect(ring(document.activeElement!).color, `${name} on ${theme}`).toBe(ink())
      }
    }
  })

  it('shows on the dark Plus card in every theme', async () => {
    render(
      <div className="nib-plus-night">
        <button>Try again</button>
      </div>,
    )
    const card = getComputedStyle(document.querySelector('.nib-plus-night')!).backgroundColor
    for (const theme of THEMES) {
      applyTheme(theme)
      screen.getByRole('button', { name: 'Try again' }).focus({ focusVisible: true } as FocusOptions)
      expect(contrast(ring(document.activeElement!).color, card), theme).toBeGreaterThanOrEqual(3)
    }
  })
})
