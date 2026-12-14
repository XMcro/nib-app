import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { page, userEvent } from 'vitest/browser'
import type { Sync } from '../sync'
import '../index.css'
import '../styles.css'

// Goals is the app's (Settings' `nativeApp` tiles): as on the Mac.
vi.mock('../lib/platform', async (actual) => ({ ...(await actual<typeof import('../lib/platform')>()), nativeApp: true, macApp: true, touchApp: false }))
const { Settings } = await import('./Settings')

const SYNC_OFF: Sync = { status: { state: 'off' }, code: null, known: true, create: async () => '', join: async () => {}, turnOff: async () => {}, wipe: async () => {}, changeCode: async () => '', signing: async () => null, requireSigned: async () => {}, filesRoom: async () => null, manual: false, setManual: () => {}, syncNow: () => {}, refetch: async () => {}, inboxAddress: async () => undefined, newInboxAddress: async () => ({ address: '', clipper: '' }), endInbox: async () => {} }

afterEach(cleanup)

// Seen on the Mac, 26 November: Goals stopped at 620 points in a sheet some 745 wide, a band of nothing beside it.
it('fills the width of its sheet with Goals, on the Mac', async () => {
  await page.viewport(1280, 860)
  render(<Settings openTo={{ view: 'main', at: Date.now() }} theme="system" canExportCurrent goal={0} subscription={{ active: true }} plus sync={SYNC_OFF} onThemeChange={vi.fn()} onExport={vi.fn()} onExportCurrent={vi.fn()} onExportCurrentAs={vi.fn()} onGoalChange={vi.fn()} onImport={vi.fn()} onBackup={vi.fn()} onRestore={vi.fn()} onPlusChange={vi.fn()} />)
  await userEvent.click(await screen.findByRole('button', { name: /^Goals,/ }))
  const heading = await screen.findByRole('heading', { level: 2, name: 'Goals' })
  const calendar = await screen.findByRole('img', { name: /in the last 26 weeks/ })
  // The page's width within its padding, the heading's own: the calendar reaches across it.
  // Once the place has opened out of its tile.
  const across = () => heading.parentElement!.getBoundingClientRect().width - 40
  await expect.poll(across, { timeout: 3000 }).toBeGreaterThan(660)
  expect(calendar.getBoundingClientRect().width).toBeGreaterThan(across() - 2)
})

// Seen on the iPad and iPhone, 12 December: Features, two wide, after Writing left the cell beside Writing empty.
it.each([
  [1280, 800],
  [834, 1194],
  [390, 844],
])('fills the grid with the app’s tiles, at %ix%i', async (width, height) => {
  await page.viewport(width, height)
  render(<Settings openTo={{ view: 'main', at: Date.now() }} theme="system" canExportCurrent goal={0} subscription={{ active: false }} plus={false} sync={SYNC_OFF} onThemeChange={vi.fn()} onExport={vi.fn()} onExportCurrent={vi.fn()} onExportCurrentAs={vi.fn()} onGoalChange={vi.fn()} onImport={vi.fn()} onBackup={vi.fn()} onRestore={vi.fn()} onPlusChange={vi.fn()} />)
  const grid = (await screen.findByRole('button', { name: /^Look,/ })).parentElement!
  await screen.findByRole('button', { name: /^Privacy,/ })
  const tiles = [...grid.children].map((tile) => tile.getBoundingClientRect())
  const style = getComputedStyle(grid)
  const columns = style.gridTemplateColumns.split(' ').map(parseFloat)
  const rows = style.gridTemplateRows.split(' ').map(parseFloat)
  const gap = parseFloat(style.columnGap)
  const at = grid.getBoundingClientRect()
  const empty: string[] = []
  rows.forEach((tall, row) =>
    columns.forEach((across, column) => {
      const x = at.left + columns.slice(0, column).reduce((sum, one) => sum + one + gap, 0) + across / 2
      const y = at.top + rows.slice(0, row).reduce((sum, one) => sum + one + gap, 0) + tall / 2
      if (!tiles.some((tile) => x >= tile.left && x <= tile.right && y >= tile.top && y <= tile.bottom)) empty.push(`row ${row + 1}, column ${column + 1}`)
    }),
  )
  expect({ columns: columns.length, empty }).toEqual({ columns: columns.length, empty: [] })
})
