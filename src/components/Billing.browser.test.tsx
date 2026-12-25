import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { page, userEvent } from 'vitest/browser'
import '../index.css'

vi.mock('../lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/platform')>()), nativeApp: true }))
const store = vi.hoisted(() => ({ products: vi.fn(), purchase: vi.fn(), restore: vi.fn(), manage: vi.fn(), entitlement: vi.fn() }))
vi.mock('../lib/plus', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/plus')>()), store }))
const { Billing } = await import('./Billing')

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const YEARLY = { id: 'app.nib.plus.yearly', displayName: 'Yearly', displayPrice: '$29.99', price: 29.99, period: 'year' }

/** Billing in a page that scrolls, as Settings holds it, its padding round it. */
function inPage() {
  store.products.mockResolvedValue({ products: [YEARLY] })
  render(
    <div data-page className="h-[600px] overflow-y-auto">
      <div className="px-5 pt-3 pb-8">
        <Billing entitlement={{ active: false }} onEntitlement={vi.fn()} onOpenSync={vi.fn()} />
      </div>
    </div>,
  )
  return document.querySelector<HTMLElement>('[data-page]')!
}

describe('A Nib Plus tile opened out', () => {
  it('covers the window onto the page, wherever it was scrolled to, holds the page still, and folds back to the tile it came from', async () => {
    await page.viewport(390, 800)
    const scroller = inPage()
    await screen.findByRole('radio', { name: /Yearly/ })
    // Down the page, to the last tile.
    const tile = screen.getByRole('button', { name: /^Your look,/ })
    tile.scrollIntoView({ block: 'end' })
    const scrolled = scroller.scrollTop
    expect(scrolled).toBeGreaterThan(0)
    await userEvent.click(tile)
    const panel = await screen.findByRole('region', { name: 'Your look' })
    await Promise.all(panel.getAnimations().map((animation) => animation.finished))
    // A To-dos list takes a colour and an icon too, since 1.21.0: Plus's own list says both.
    expect(within(panel).getByText('A colour and icon for each folder and list')).toBeTruthy()
    const window = scroller.getBoundingClientRect()
    const box = panel.getBoundingClientRect()
    expect([box.top, box.left, box.width, box.height].map(Math.round)).toEqual([window.top, window.left, scroller.clientWidth, scroller.clientHeight].map(Math.round))
    expect(getComputedStyle(scroller).overflowY).toBe('hidden')
    expect(scroller.scrollTop).toBe(scrolled)
    // The window made smaller, as an iPad turned: the panel with it.
    scroller.style.height = '480px'
    await waitFor(() => expect(Math.round(panel.getBoundingClientRect().height)).toBe(480))
    expect(Math.round(panel.getBoundingClientRect().top)).toBe(Math.round(scroller.getBoundingClientRect().top))
    scroller.style.height = ''
    await waitFor(() => expect(Math.round(panel.getBoundingClientRect().height)).toBe(600))
    await waitFor(() => expect(document.activeElement).toBe(within(panel).getByRole('button', { name: 'Back' })))

    // Folding back: an empty box, landing on the tile.
    const landed: DOMRect[] = []
    const animate = Element.prototype.animate
    vi.spyOn(Element.prototype, 'animate').mockImplementation(function (this: Element, ...args: Parameters<Element['animate']>) {
      const animation = animate.apply(this, args)
      if (this === panel) animation.addEventListener('finish', () => landed.push(panel.getBoundingClientRect()))
      return animation
    })
    await userEvent.click(within(panel).getByRole('button', { name: 'Back' }))
    await waitFor(() => expect(screen.queryByRole('region')).toBeNull())
    const at = tile.getBoundingClientRect()
    expect(landed).toHaveLength(1)
    expect([landed[0].top, landed[0].left, landed[0].width, landed[0].height].map(Math.round)).toEqual([at.top, at.left, at.width, at.height].map(Math.round))
    await waitFor(() => expect(scroller.style.overflow).toBe(''))
    expect(scroller.scrollTop).toBe(scrolled)
    await waitFor(() => expect(document.activeElement).toBe(tile))
  })
})

describe('Nib Plus, on', () => {
  // Seen on an iPad, 23 December: the plan’s tile is narrower there than a phone, and “Manage subscription” ran to its button’s edge.
  it.each([820, 390])('holds each button’s words inside its padding, on a screen %i wide', async (width) => {
    await page.viewport(width, 1180)
    store.products.mockResolvedValue({ products: [YEARLY] })
    render(
      <div style={{ width: Math.min(width, 757) }} className="px-5">
        <Billing entitlement={{ active: true, productId: YEARLY.id }} onEntitlement={vi.fn()} onOpenSync={vi.fn()} />
      </div>,
    )
    for (const name of ['Sync settings', 'Manage subscription']) {
      const button = await screen.findByRole('button', { name })
      const box = button.getBoundingClientRect()
      const words = document.createRange()
      words.selectNodeContents(button)
      const { left, right } = words.getBoundingClientRect()
      expect(left - box.left).toBeGreaterThanOrEqual(11.5)
      expect(box.right - right).toBeGreaterThanOrEqual(11.5)
    }
  })
})
