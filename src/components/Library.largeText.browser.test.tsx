import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { page } from 'vitest/browser'
import { cleanup, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { Library } from './Library'
import { LinkRow, Words } from './SettingsParts'
import { StyleTiles, WallpaperTiles } from './StyleTiles'
import { setLetters } from '../lib/letters'
import '../index.css'
// The app's own face (main.tsx): "Pages" is wider in it than in the system's.
import '@fontsource-variable/inter'

/**
 * A phone at iOS's largest text (lib/textSize, 200%), as the check of 2026-12-11 found it on a simulator. There the
 * adjustment doubles the root's font size, and with it every rem: stood in for here by a root of 32px, since only
 * iOS has the adjustment. Words sized in px don't grow here as they do there, the coins' count among them, so the
 * title has more room here than on a phone: what's shown is that it fits its place, not how large it comes out.
 */

afterEach(cleanup)

function twice() {
  document.documentElement.style.fontSize = '32px'
  onTestFinished(() => void document.documentElement.style.removeProperty('font-size'))
}

const props = (extra: Partial<ComponentProps<typeof Library>> = {}): ComponentProps<typeof Library> => ({
  open: true,
  archived: 0,
  onOpenSettings: vi.fn(),
  onOpenFeatures: vi.fn(),
  kind: 'note',
  onKindChange: vi.fn(),
  query: '',
  onQueryChange: vi.fn(),
  searching: false,
  items: [],
  activeId: null,
  onSelect: vi.fn(),
  onDelete: vi.fn(),
  onArchive: vi.fn(),
  all: [],
  onTogglePin: vi.fn(),
  onNew: vi.fn(),
  sort: 'updated',
  onSortChange: vi.fn(),
  trash: [],
  onViewTrash: vi.fn(),
  onManage: vi.fn(),
  saveFailed: false,
  notice: null,
  onDismissNotice: vi.fn(),
  plus: false,
  sync: { status: { state: 'off' }, code: null, known: true } as ComponentProps<typeof Library>['sync'],
  place: null,
  onPlaceChange: vi.fn(),
  library: { folders: [], categories: [] },
  run: vi.fn(),
  onExport: vi.fn(async () => {}),
  unlimited: true,
  onLimit: vi.fn(),
  stamps: { points: 1240, found: 3, of: 425, onStampbook: vi.fn(), onMarket: vi.fn() },
  ...extra,
})

describe('the library’s title on a phone at the largest text', () => {
  // The title read "N…": the Stampbook's and Settings' buttons, sized in rem, had doubled to 88 points each beside it.
  it.each([
    [402, 'note', 'Notes'],
    [375, 'note', 'Notes'],
    [402, 'page', 'Pages'],
    [375, 'page', 'Pages'],
  ] as const)('is whole at %i points wide, for %ss, beside the coins', async (width, kind, title) => {
    await page.viewport(width, 800)
    twice()
    // As it was before the mailbox (letters off): the mailbox's own case is below.
    setLetters(false)
    onTestFinished(() => localStorage.clear())
    await document.fonts.load('700 30px "Inter Variable"')
    render(<Library {...props({ kind })} />)
    const heading = screen.getByRole('heading', { name: title })
    expect(getComputedStyle(heading).fontFamily).toContain('Inter Variable')
    expect(document.fonts.check('700 30px "Inter Variable"')).toBe(true)
    expect(heading.scrollWidth).toBeLessThanOrEqual(heading.clientWidth)
    // With room to spare, not by a rounding: the word itself against its place.
    const word = document.createRange()
    word.selectNodeContents(heading)
    expect(word.getBoundingClientRect().width).toBeLessThanOrEqual(heading.getBoundingClientRect().width * 0.98)
    // Not shrunk to nothing to do it: still as large as the rows' own words at this size.
    expect(parseFloat(getComputedStyle(heading).fontSize)).toBeGreaterThanOrEqual(24)
    for (const name of ['Stampbook', 'Settings']) expect(screen.getByRole('button', { name }).getBoundingClientRect().width, name).toBe(44)
  })

  // The mailbox beside the gear (lib/letters, 1.20.0) takes 48 more points: at 375 the title comes to about 20px here,
  // under the 24px the rows' words have. Whole all the same, and the owner's to decide (asked 15 December).
  it.each([
    [402, 'Notes', 24],
    [375, 'Notes', 20],
  ] as const)('is whole at %i points wide beside the coins and the mailbox', async (width, title, least) => {
    await page.viewport(width, 800)
    twice()
    await document.fonts.load('700 30px "Inter Variable"')
    render(<Library {...props()} />)
    const heading = screen.getByRole('heading', { name: title })
    expect(heading.scrollWidth).toBeLessThanOrEqual(heading.clientWidth)
    expect(parseFloat(getComputedStyle(heading).fontSize)).toBeGreaterThanOrEqual(least)
    for (const name of ['Stampbook', 'Mailbox: a letter is waiting', 'Settings']) expect(screen.getByRole('button', { name }).getBoundingClientRect().width, name).toBe(44)
  })

  it('is the size it was at the default text', async () => {
    await page.viewport(402, 800)
    render(<Library {...props()} />)
    const heading = screen.getByRole('heading', { name: 'Notes' })
    expect(getComputedStyle(heading).fontSize).toBe('30px')
    expect(heading.scrollWidth).toBeLessThanOrEqual(heading.clientWidth)
    for (const name of ['Stampbook', 'Settings']) expect(screen.getByRole('button', { name }).getBoundingClientRect().width, name).toBe(44)
  })

  // The independent check of 2026-12-11: with coins in the thousands on a phone 320 points wide, the room left is a few
  // points, and a size asked of it alone came to 8px, then to nothing. Never smaller than iOS's own body text, cut if it must be.
  it('is never smaller than body text, however little room the coins leave', async () => {
    await page.viewport(320, 568)
    twice()
    render(<Library {...props({ stamps: { points: 123456, found: 3, of: 425, onStampbook: vi.fn(), onMarket: vi.fn() } })} />)
    expect(parseFloat(getComputedStyle(screen.getByRole('heading', { name: 'Notes' })).fontSize)).toBe(17)
  })

  it('grows with the text while there’s room', async () => {
    await page.viewport(402, 800)
    twice()
    render(<Library {...props({ stamps: undefined })} />)
    expect(getComputedStyle(screen.getByRole('heading', { name: 'Notes' })).fontSize).toBe('60px')
  })
})

describe('a locked row in Settings', () => {
  const lock = () => screen.getByRole('img', { name: 'Nib Plus' })
  const box = (node: Node) => {
    const range = document.createRange()
    range.selectNodeContents(node)
    return range.getBoundingClientRect()
  }
  /** The name's last word, which the lock comes after. */
  const lastWord = () => lock().previousSibling!

  // "Your blog" at the largest text: beside a name of two lines the lock stood apart from it, at the row's far side.
  it('has its lock after the last word of a name of two lines', async () => {
    await page.viewport(402, 800)
    render(
      <div style={{ width: 190 }}>
        <LinkRow label="Your blog and others" sub="WordPress, Ghost or Micro.blog" locked value="" onClick={() => {}} />
      </div>,
    )
    const [word, mark] = [box(lastWord()), lock().getBoundingClientRect()]
    expect(lastWord().textContent).toBe('others')
    expect(box(screen.getByText('Your blog and', { exact: false }).firstChild!).top).toBeLessThan(word.top)
    expect(Math.round(mark.left - word.right)).toBe(6)
    expect(mark.top).toBeGreaterThanOrEqual(word.top - 1)
    expect(mark.bottom).toBeLessThanOrEqual(word.bottom + 1)
  })

  // On the simulator, with only a word joiner before it: "Your blog" had the room and the lock didn't, and went under it alone.
  it('takes the last word down with it when the line has no room for the lock', async () => {
    await page.viewport(402, 800)
    const { container } = render(<LinkRow label="Your blog" locked onClick={() => {}} />)
    const row = container.querySelector('button')!
    const name = lock().closest<HTMLElement>('.block')!
    // As wide as the name alone on one line, and no wider.
    const spare = name.getBoundingClientRect().width - (lock().getBoundingClientRect().right - name.getBoundingClientRect().left)
    row.style.width = `${row.getBoundingClientRect().width - spare - 8}px`
    const [word, mark] = [box(lastWord()), lock().getBoundingClientRect()]
    expect(box(name.firstChild!).top).toBeLessThan(word.top)
    expect(Math.round(mark.left - word.right)).toBe(6)
    expect(mark.top).toBeGreaterThanOrEqual(word.top - 1)
    expect(mark.bottom).toBeLessThanOrEqual(word.bottom + 1)
  })

  it('has it beside the name on one line, as it was', async () => {
    await page.viewport(402, 800)
    render(<LinkRow label="Your blog" locked value="" onClick={() => {}} />)
    const [word, mark] = [box(lastWord()), lock().getBoundingClientRect()]
    expect(box(lock().closest('.block')!.firstChild!).top).toBe(word.top)
    expect(Math.round(mark.left - word.right)).toBe(6)
    expect(Math.abs(mark.top + mark.height / 2 - (word.top + word.height / 2))).toBeLessThanOrEqual(2)
    expect(screen.getByRole('button').textContent).toBe('Your blogPlus›')
  })

  it('keeps the lock on a name that isn’t plain words', () => {
    render(<Words label={<em>Voice</em>} locked />)
    expect(screen.getByRole('img', { name: 'Nib Plus' })).toBeTruthy()
  })

  it('reads as it did, the name whole', () => {
    render(<LinkRow label="Backup to a folder" locked value="" onClick={() => {}} />)
    expect(screen.getByRole('button', { name: /^Backup to a folder Nib Plus/ })).toBeTruthy()
  })
})

// Seen on a simulator on 2026-12-11, as wallpapers came into main: at the largest text two tiles a row had no room
// for "Penmanship", "Blueprint" or "Scrapbook", cut short with their locks pushed out of the tile.
describe('the style and wallpaper tiles on a phone', () => {
  const tiles = (name: string) => [...screen.getByRole('radiogroup', { name }).querySelectorAll('[role=radio]')].map((tile) => tile.getBoundingClientRect())
  const across = (name: string) => new Set(tiles(name).map((tile) => Math.round(tile.left))).size
  function show() {
    const column = document.createElement('div')
    column.style.width = '330px'
    document.body.append(column)
    onTestFinished(() => column.remove())
    render(
      <>
        <StyleTiles plus={false} onPlus={() => {}} />
        <WallpaperTiles plus={false} />
      </>,
      { container: column },
    )
  }

  const rows = (name: string) => new Set(tiles(name).map((tile) => Math.round(tile.top))).size

  // Rows to swipe along since Look became one screen (16 December): the styles in two, the wallpapers in one, each tile the width it had two across.
  it('are rows to swipe along at the default text, each tile as wide as it was', () => {
    show()
    expect([rows('Styles'), rows('Wallpapers')]).toEqual([2, 1])
    expect([across('Styles'), across('Wallpapers')]).toEqual([7, 9])
    for (const tile of [...tiles('Styles'), ...tiles('Wallpapers')]) expect(Math.round(tile.width)).toBe(150)
  })

  it('are no wider than the page at the largest text, so each can be seen whole', () => {
    twice()
    show()
    expect([rows('Styles'), rows('Wallpapers')]).toEqual([2, 1])
    for (const tile of [...tiles('Styles'), ...tiles('Wallpapers')]) expect(Math.round(tile.width)).toBeLessThanOrEqual(330)
  })
})

