import { afterEach, describe, expect, it, vi } from 'vitest'
import { useState, type ComponentProps } from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import { page, userEvent } from 'vitest/browser'
import type { Sync } from '../sync'
import { Settings } from './Settings'
import '../index.css'
import '../styles.css'

/** Settings as a screen of its own: a sheet on a wider screen, the whole of a phone's. Needs layout, so a browser. */

/** Settings opens from a gear elsewhere (App's \`openTo\`); this stands in for it. */
function WithGear(props: ComponentProps<typeof Settings>) {
  const [openTo, setOpenTo] = useState<ComponentProps<typeof Settings>['openTo']>(null)
  return (
    <>
      <button aria-label="Settings" className="size-4" onClick={() => setOpenTo({ view: 'main', at: Date.now() })} />
      <Settings {...props} openTo={props.openTo ?? openTo} />
    </>
  )
}

const SYNC_OFF: Sync = { status: { state: 'off' }, code: null, known: true, create: async () => '', join: async () => {}, turnOff: async () => {}, wipe: async () => {}, changeCode: async () => '', signing: async () => null, requireSigned: async () => {}, filesRoom: async () => null, manual: false, setManual: () => {}, syncNow: () => {}, refetch: async () => {}, inboxAddress: async () => undefined, newInboxAddress: async () => ({ address: '', clipper: '' }), endInbox: async () => {} }

afterEach(cleanup)

describe('Settings, as a screen', () => {
  // display:none, they could be reached only by a pointer on their labels.
  it('keeps Import and Restore where the keyboard and VoiceOver can reach them', async () => {
    render(<WithGear theme="system" canExportCurrent goal={0} subscription={{ active: false }} plus={false} sync={SYNC_OFF} onThemeChange={vi.fn()} onExport={vi.fn()} onExportCurrent={vi.fn()} onExportCurrentAs={vi.fn()} onGoalChange={vi.fn()} onImport={vi.fn()} onBackup={vi.fn()} onRestore={vi.fn()} onPlusChange={vi.fn()} />)
    await userEvent.click(screen.getByLabelText('Settings'))
    await userEvent.click(screen.getByRole('button', { name: /^Import & export,/ }))
    expect(getComputedStyle(screen.getByLabelText(/^Import notes…/)).display).not.toBe('none')
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Settings' })).getByRole('button', { name: 'Settings' }))
    await userEvent.click(await screen.findByRole('button', { name: /^Sync & backup,/ }))
    expect(getComputedStyle(screen.getByLabelText('Restore from a backup…')).display).not.toBe('none')
  })

  // A place folding away kept its last frame, faded out, on the home that took its place: React kept the one element for both.
  it('folds a place back to a home that shows', async () => {
    render(<WithGear theme="system" canExportCurrent goal={0} subscription={{ active: false }} plus={false} sync={SYNC_OFF} onThemeChange={vi.fn()} onExport={vi.fn()} onExportCurrent={vi.fn()} onExportCurrentAs={vi.fn()} onGoalChange={vi.fn()} onImport={vi.fn()} onBackup={vi.fn()} onRestore={vi.fn()} onPlusChange={vi.fn()} />)
    await userEvent.click(screen.getByLabelText('Settings'))
    await userEvent.click(screen.getByRole('button', { name: /^Look,/ }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Settings' })).getByRole('button', { name: 'Settings' }))
    const home = (await screen.findByRole('button', { name: /^Look,/ })).closest<HTMLElement>('.pb-6')!
    await new Promise((done) => setTimeout(done, 700))
    expect(getComputedStyle(home).opacity).toBe('1')
    expect(home.getBoundingClientRect().height).toBeGreaterThan(200)
  })

  // In Notebook a place's heading stood in Inter among Caveat, and the
  // preview's chapter heading in Caveat, though a style never letters what's written.
  it('letters a place’s heading in the style, and the preview’s writing in its own font', async () => {
    document.documentElement.dataset.style = 'notebook'
    try {
      render(<WithGear theme="system" canExportCurrent goal={0} subscription={{ active: false }} plus={false} sync={SYNC_OFF} onThemeChange={vi.fn()} onExport={vi.fn()} onExportCurrent={vi.fn()} onExportCurrentAs={vi.fn()} onGoalChange={vi.fn()} onImport={vi.fn()} onBackup={vi.fn()} onRestore={vi.fn()} onPlusChange={vi.fn()} />)
      await userEvent.click(screen.getByLabelText('Settings'))
      await userEvent.click(screen.getByRole('button', { name: /^Look,/ }))
      expect(getComputedStyle(screen.getByRole('heading', { level: 2, name: 'Look' })).fontFamily).toContain('Caveat')
      expect(getComputedStyle(screen.getByText('Chapter one')).fontFamily).not.toContain('Caveat')
    } finally {
      delete document.documentElement.dataset.style
    }
  })

  // Each name had 54 pixels and needed up to 73: every one but drcl was cut
  // short, and Gruvbox Dark and Gruvbox Light both read "Gruvbo…".
  it('shows every theme’s whole name, on a phone', async () => {
    await page.viewport(375, 812)
    render(
      <div>
        <WithGear theme="system" canExportCurrent goal={0} subscription={{ active: false }} plus={false} sync={SYNC_OFF} onThemeChange={vi.fn()} onExport={vi.fn()} onExportCurrent={vi.fn()} onExportCurrentAs={vi.fn()} onGoalChange={vi.fn()} onImport={vi.fn()} onBackup={vi.fn()} onRestore={vi.fn()} onPlusChange={vi.fn()} />
      </div>,
    )
    await userEvent.click(screen.getByLabelText('Settings'))
    await userEvent.click(screen.getByRole('button', { name: /^Look,/ }))
    const names = ['Themes', 'Styles'].flatMap((group) => within(screen.getByRole('radiogroup', { name: group })).getAllByRole('radio')).map((tile) => tile.querySelector<HTMLElement>('span:not([aria-hidden])')!)
    // The ten named, and one's own.
    expect(names.length).toBeGreaterThan(0)
    for (const name of names) expect(name.scrollWidth, name.textContent!).toBeLessThanOrEqual(name.clientWidth)
  })

  // Where a name takes two lines, Purple Green beside its Plus lock, its row
  // stood taller than the rest, and Cream Soda beside it.
  it.each([[1280, 800, 'a Mac'], [375, 812, 'an iPhone']])('keeps every theme tile one size at %ix%i (%s)', async (width, height) => {
    await page.viewport(width, height)
    render(
      <div>
        <WithGear theme="system" canExportCurrent goal={0} subscription={{ active: false }} plus={false} sync={SYNC_OFF} onThemeChange={vi.fn()} onExport={vi.fn()} onExportCurrent={vi.fn()} onExportCurrentAs={vi.fn()} onGoalChange={vi.fn()} onImport={vi.fn()} onBackup={vi.fn()} onRestore={vi.fn()} onPlusChange={vi.fn()} />
      </div>,
    )
    await userEvent.click(screen.getByLabelText('Settings'))
    await userEvent.click(screen.getByRole('button', { name: /^Look,/ }))
    // The themes, and under them the styles, each group its own one size.
    for (const group of ['Themes', 'Styles']) {
      const sizes = within(screen.getByRole('radiogroup', { name: group })).getAllByRole('radio').map((tile) => `${Math.round(tile.getBoundingClientRect().width)}×${Math.round(tile.getBoundingClientRect().height)}`)
      expect(new Set(sizes), `${group}: ${sizes.join(' ')}`).toHaveProperty('size', 1)
    }
  })

  // One line held about four of a code's six groups, so a pasted code couldn't
  // be checked by eye before connecting. On a phone the text must stay 16px,
  // or iOS zooms in, so no single line holds it there either.
  it('shows the whole of a sync code being entered', async () => {
    await page.viewport(375, 812)
    render(
      <div>
        <WithGear theme="system" canExportCurrent goal={0} subscription={{ active: false }} plus={false} sync={SYNC_OFF} openTo={{ view: 'sync', at: 1 }} onThemeChange={vi.fn()} onExport={vi.fn()} onExportCurrent={vi.fn()} onExportCurrentAs={vi.fn()} onGoalChange={vi.fn()} onImport={vi.fn()} onBackup={vi.fn()} onRestore={vi.fn()} onPlusChange={vi.fn()} />
      </div>,
    )
    const field = screen.getByLabelText<HTMLInputElement | HTMLTextAreaElement>('Sync code')
    await userEvent.type(field, 'ABCD-EFGH-JKMN-PQRS-TVWX-YZ23')
    expect(field.scrollWidth).toBeLessThanOrEqual(field.clientWidth)
    expect(field.scrollHeight).toBeLessThanOrEqual(field.clientHeight)
  })

  // Seen on an iPad: a Nib Plus tile, opened out, stopped short of the sheet's foot, the page being shorter than the sheet.
  it('keeps its page as tall as the sheet, so a tile opened out on a short page reaches its foot', async () => {
    await page.viewport(1180, 820)
    render(<WithGear theme="system" canExportCurrent goal={0} subscription={{ active: false }} plus={false} sync={SYNC_OFF} onThemeChange={vi.fn()} onExport={vi.fn()} onExportCurrent={vi.fn()} onExportCurrentAs={vi.fn()} onGoalChange={vi.fn()} onImport={vi.fn()} onBackup={vi.fn()} onRestore={vi.fn()} onPlusChange={vi.fn()} />)
    await userEvent.click(screen.getByLabelText('Settings'))
    await userEvent.click(screen.getByRole('button', { name: /^Nib Plus,/ }))
    await userEvent.click(await screen.findByRole('button', { name: /^Your book,/ }))
    const sheet = screen.getByRole('dialog', { name: 'Settings' })
    const panel = await screen.findByRole('region', { name: 'Your book' })
    await Promise.all(panel.getAnimations().map((animation) => animation.finished))
    expect(Math.round(panel.getBoundingClientRect().bottom)).toBe(Math.round(sheet.getBoundingClientRect().bottom - parseFloat(getComputedStyle(sheet).borderBottomWidth)))
  })
})


describe('Settings’ tiles in the browser', () => {
  // The audit of 2026-11-29: six of them, without Goals and Privacy, left two cells of the grid empty, at four to a row and at two.
  it.each([
    [1280, 800],
    [390, 844],
  ])('fill their grid, at %ix%i', async (width, height) => {
    await page.viewport(width, height)
    render(<WithGear theme="system" canExportCurrent goal={0} subscription={{ active: false }} plus={false} sync={SYNC_OFF} onThemeChange={vi.fn()} onExport={vi.fn()} onExportCurrent={vi.fn()} onExportCurrentAs={vi.fn()} onGoalChange={vi.fn()} onImport={vi.fn()} onBackup={vi.fn()} onRestore={vi.fn()} onPlusChange={vi.fn()} />)
    await userEvent.click(screen.getByLabelText('Settings'))
    const look = await screen.findByRole('button', { name: /^Look,/ })
    const grid = look.parentElement!
    const tiles = [...grid.children].map((tile) => tile.getBoundingClientRect())
    const style = getComputedStyle(grid)
    const columns = style.gridTemplateColumns.split(' ').map(parseFloat)
    const rows = style.gridTemplateRows.split(' ').map(parseFloat)
    const gap = parseFloat(style.columnGap)
    const at = grid.getBoundingClientRect()
    const empty: string[] = []
    rows.forEach((height, row) =>
      columns.forEach((across, column) => {
        const x = at.left + columns.slice(0, column).reduce((sum, one) => sum + one + gap, 0) + across / 2
        const y = at.top + rows.slice(0, row).reduce((sum, one) => sum + one + gap, 0) + height / 2
        if (!tiles.some((tile) => x >= tile.left && x <= tile.right && y >= tile.top && y <= tile.bottom)) empty.push(`row ${row + 1}, column ${column + 1}`)
      }),
    )
    expect(empty).toEqual([])
  })
})
