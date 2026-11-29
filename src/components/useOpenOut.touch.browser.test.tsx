import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { page } from 'vitest/browser'
import '../index.css'
import type { StampMarket } from '../lib/marketActions'

/** On iPhone and iPad: VoiceOver goes where the focus goes, so a panel opened out of a tile takes it, and gives it back to the tile. */

vi.mock('../lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/platform')>()), nativeApp: true, macApp: false, touchApp: true }))
const store = vi.hoisted(() => ({ products: vi.fn(), purchase: vi.fn(), restore: vi.fn(), manage: vi.fn(), entitlement: vi.fn() }))
vi.mock('../lib/plus', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/plus')>()), store }))
const { Market } = await import('./Market')
const { Billing } = await import('./Billing')

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const market = {
  received: [['2026-11-25', 7]],
  trades: [],
  canReroll: true,
  subscribed: false,
  plusUntil: 0,
  today: '2026-11-25',
  behind: null,
  points: 1000,
  sell: vi.fn(),
  buyPack: vi.fn(),
  buyBetter: vi.fn(),
  daily: { packs: 10, rerolls: 10 },
  reroll: vi.fn(),
  buyPlus: vi.fn(),
  redeem: vi.fn(),
  addStar: vi.fn(),
  styles: [],
  stars: new Map(),
} as unknown as StampMarket

// Found in the audit of 25 November: on a touch screen neither way moved the focus, so VoiceOver was left on a tile under the panel, or on a Back that had gone.
// A tap there doesn't focus the button tapped, as a click in Chromium does: so a plain click() stands in for it.
describe('A tile opened out, on iPhone and iPad', () => {
  it('in the market, takes VoiceOver into its panel, and back to the tile once it’s shut', async () => {
    await page.viewport(390, 820)
    render(<Market market={market} onClose={vi.fn()} />)
    const sheet = screen.getByRole('dialog', { name: 'Market' })
    const tile = within(sheet).getByRole('button', { name: /^Coins for writing/ })
    tile.click()
    const panel = await within(sheet).findByRole('region', { name: 'Coins for writing' })
    await waitFor(() => expect(document.activeElement).toBe(panel))
    // And neither ringed in blue: they were tapped, not reached by a key.
    expect(getComputedStyle(panel).outlineStyle).toBe('none')
    within(panel).getByRole('button', { name: 'Back' }).click()
    await waitFor(() => expect(within(sheet).queryByRole('region')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(tile))
    expect(tile.matches(':focus-visible')).toBe(false)
  })

  it('in Settings → Nib Plus, takes VoiceOver into its panel, and back to the tile once it’s shut', async () => {
    await page.viewport(390, 800)
    store.products.mockResolvedValue({ products: [] })
    render(
      <div className="h-[600px] overflow-y-auto">
        <Billing entitlement={{ active: false }} onEntitlement={vi.fn()} onOpenSync={vi.fn()} />
      </div>,
    )
    const tile = screen.getByRole('button', { name: /^Your look,/ })
    tile.click()
    const panel = await screen.findByRole('region', { name: 'Your look' })
    await waitFor(() => expect(document.activeElement).toBe(panel))
    expect(getComputedStyle(panel).outlineStyle).toBe('none')
    within(panel).getByRole('button', { name: 'Back' }).click()
    await waitFor(() => expect(screen.queryByRole('region')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(tile))
    expect(tile.matches(':focus-visible')).toBe(false)
  })
})
