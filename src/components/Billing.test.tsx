// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { PlusProduct } from '../lib/plus'

// Billing as it behaves inside the iOS app, with the App Store faked.
vi.mock('../lib/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/platform')>()),
  nativeApp: true,
}))

const store = vi.hoisted(() => ({
  products: vi.fn(),
  purchase: vi.fn(),
  restore: vi.fn(),
  manage: vi.fn(),
  entitlement: vi.fn(),
}))
vi.mock('../lib/plus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/plus')>()),
  store,
}))

const { Billing, FEATURES } = await import('./Billing')
const { GROUPS } = await import('./plusGroups')

const MONTHLY: PlusProduct = { id: 'app.nib.plus.monthly', displayName: 'Monthly', displayPrice: '$3.99', price: 3.99, period: 'month' }
const YEARLY: PlusProduct = { id: 'app.nib.plus.yearly', displayName: 'Yearly', displayPrice: '$29.99', price: 29.99, period: 'year' }

function setup(active = false) {
  const onEntitlement = vi.fn()
  render(<Billing entitlement={active ? { active: true, productId: YEARLY.id, expiresAt: Date.UTC(2027, 8, 23), willRenew: true } : { active: false }} onEntitlement={onEntitlement} onBack={vi.fn()} onOpenSync={vi.fn()} />)
  return { onEntitlement }
}

beforeEach(() => {
  vi.resetAllMocks()
  store.products.mockResolvedValue({ products: [MONTHLY, YEARLY] })
})

describe('Billing in the app', () => {
  it('shows both plans at the App Store’s prices, yearly chosen, with the saving', async () => {
    setup()
    const yearly = await screen.findByRole('radio', { name: /Yearly/ })
    expect(yearly.textContent).toContain('$29.99')
    expect(yearly.textContent).toContain('Save 37%')
    expect(yearly.getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: /Monthly/ }).textContent).toContain('$3.99')
    expect(screen.getByRole('link', { name: 'Terms of Use' })).toBeTruthy()
  })

  it('offers the free trial plainly when Apple says this account can have it', async () => {
    store.products.mockResolvedValue({ products: [{ ...MONTHLY, trialDays: 14 }, { ...YEARLY, trialDays: 14 }] })
    setup()
    // Yearly is chosen already, and renews by itself: the line says so, not that a plan is picked after (the audit of 2026-11-29).
    expect(await screen.findByText('Free for 14 days, then the plan you pick.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Try it free for 14 days' })).toBeTruthy()
    expect(screen.getByText(/Free for 14 days, then \$29\.99 a year/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toBeTruthy()
  })

  // The tile said "Until 14 Dec", the page "Free for 14 days, then the plan you pick", as if nothing were on (the audit of 2026-12-12, U14).
  it('says above the plans until when days of Nib Plus run, and what they don’t open', async () => {
    store.products.mockResolvedValue({ products: [{ ...MONTHLY, trialDays: 14 }, { ...YEARLY, trialDays: 14 }] })
    const until = new Date(2026, 11, 14, 15, 0).getTime()
    render(<Billing entitlement={{ active: false }} pointsUntil={until} onEntitlement={vi.fn()} onBack={vi.fn()} onOpenSync={vi.fn()} />)
    const said = await screen.findByText(/^Nib Plus is open until/)
    expect(said.textContent).toContain(new Date(until).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }))
    expect(said.textContent).toMatch(/everything but sync/)
    expect(said.textContent).toMatch(/shared drafts/)
    // Above the plans, which are still there to subscribe with.
    const plans = await screen.findByRole('radiogroup', { name: 'Plan' })
    expect(said.compareDocumentPosition(plans) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('says nothing of days of Nib Plus with none running, or to a subscriber', async () => {
    render(<Billing entitlement={{ active: false }} pointsUntil={null} onEntitlement={vi.fn()} onBack={vi.fn()} onOpenSync={vi.fn()} />)
    await screen.findByRole('radiogroup', { name: 'Plan' })
    expect(screen.queryByText(/^Nib Plus is open until/)).toBeNull()
  })

  it('says what a failed purchase cost: nothing, unless the App Store charged, and then to try Restore', async () => {
    store.purchase.mockRejectedValue(new Error('network'))
    setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Get Nib Plus' }))
    expect((await screen.findByRole('status')).textContent).toBe('The purchase didn’t go through. If you were charged, try Restore purchases.')
  })

  it('links the privacy policy on Nib’s own site', async () => {
    setup()
    expect(screen.getByRole('link', { name: 'Privacy Policy' }).getAttribute('href')).toBe('https://nibprivacy.com/privacy/')
  })

  it('buys the chosen plan and turns Plus on', async () => {
    const entitlement = { active: true, productId: MONTHLY.id }
    store.purchase.mockResolvedValue({ status: 'purchased', entitlement })
    const { onEntitlement } = setup()
    await userEvent.click(await screen.findByRole('radio', { name: /Monthly/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Get Nib Plus' }))
    expect(store.purchase).toHaveBeenCalledWith({ id: MONTHLY.id })
    expect(onEntitlement).toHaveBeenCalledWith(entitlement)
  })

  it('says so when a purchase waits for approval, and stays quiet on cancel', async () => {
    store.purchase.mockResolvedValueOnce({ status: 'pending' }).mockResolvedValueOnce({ status: 'cancelled' })
    const { onEntitlement } = setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Get Nib Plus' }))
    expect((await screen.findByRole('status')).textContent).toMatch(/Waiting for approval/)
    await userEvent.click(screen.getByRole('button', { name: 'Get Nib Plus' }))
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull())
    expect(onEntitlement).not.toHaveBeenCalled()
  })

  it('reports a failed purchase', async () => {
    store.purchase.mockRejectedValue(new Error('network'))
    setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Get Nib Plus' }))
    expect((await screen.findByRole('status')).textContent).toMatch(/didn’t go through/)
  })

  it('restores, and says when there was nothing to restore', async () => {
    store.restore.mockResolvedValue({ active: false })
    const { onEntitlement } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Restore purchases' }))
    expect(onEntitlement).toHaveBeenCalledWith({ active: false })
    expect((await screen.findByRole('status')).textContent).toMatch(/No Nib Plus subscription/)
  })

  it('shows the plan and renewal date to a subscriber, with Manage', async () => {
    setup(true)
    expect(await screen.findByText(/Yearly plan, renews/)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Manage subscription' }))
    expect(store.manage).toHaveBeenCalledOnce()
    expect(screen.queryByRole('button', { name: 'Get Nib Plus' })).toBeNull()
  })

  it('asks the App Store again when Manage closes, since cancelling there sends no update', async () => {
    const cancelled = { active: true, productId: YEARLY.id, expiresAt: Date.UTC(2027, 8, 23), willRenew: false }
    store.entitlement.mockResolvedValue(cancelled)
    const { onEntitlement } = setup(true)
    await userEvent.click(await screen.findByRole('button', { name: 'Manage subscription' }))
    expect(onEntitlement).toHaveBeenCalledWith(cancelled)
  })

  it('says nothing when the restore sign-in is cancelled', async () => {
    store.restore.mockRejectedValue(Object.assign(new Error('Cancelled.'), { code: 'cancelled' }))
    const { onEntitlement } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Restore purchases' }))
    await waitFor(() => expect(store.restore).toHaveBeenCalledOnce())
    expect(screen.queryByRole('status')).toBeNull()
    expect(onEntitlement).not.toHaveBeenCalled()
  })

  it('still reports a restore that really failed', async () => {
    store.restore.mockRejectedValue(new Error('offline'))
    setup()
    await userEvent.click(screen.getByRole('button', { name: 'Restore purchases' }))
    expect((await screen.findByRole('status')).textContent).toMatch(/Couldn’t reach the App Store/)
  })

  it('says Plus is not available when the App Store has no products', async () => {
    store.products.mockResolvedValue({ products: [] })
    setup()
    expect(await screen.findByText(/isn’t available yet/)).toBeTruthy()
  })

  it('offers a retry when the App Store cannot be reached', async () => {
    store.products.mockRejectedValueOnce(new Error('offline'))
    setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('radio', { name: /Yearly/ })).toBeTruthy()
  })

  it('says why Nib Plus is there, and that free stays free', async () => {
    setup()
    await screen.findByRole('radio', { name: /Yearly/ })
    expect(screen.getByText('Sync, encrypted backup and a few other features run on Nib’s servers, which cost money to keep going. Nib Plus pays for them, and it supports an independent developer. Features that are free today stay free.')).toBeTruthy()
  })

  // Sent here by something of Plus's in Settings: what it is, before the plans (copy draft §40).
  it('says what it was opened for, above the plans', async () => {
    render(<Billing entitlement={{ active: false }} reason="Accent colours are part of Nib Plus." onEntitlement={vi.fn()} onOpenSync={vi.fn()} />)
    await screen.findByRole('radio', { name: /Yearly/ })
    expect(screen.getByText('Accent colours are part of Nib Plus.')).toBeTruthy()
  })

  it('shows what Plus gives as six tiles, every line of the list in one of them', async () => {
    setup()
    const tiles = within(screen.getByRole('list', { name: 'What Nib Plus gives' })).getAllByRole('button')
    expect(tiles.map((tile) => tile.getAttribute('aria-label'))).toEqual([
      'On every device, Sync, encrypted backup and a vault',
      'Your book, Compile it, plan it, print it',
      'Sharing and publishing, Word, PDF, your blog, shared drafts',
      'Writing and revising, Side by side, comparing versions, read aloud',
      'Your writing days, Sounds, sprints, widgets',
      'Your look, 14 themes, 12 styles, app icons',
    ])
    // nibprivacy.com's list is FEATURES: each of its lines stands behind a tile once.
    const placed = GROUPS.flatMap(({ items }) => items.map(({ of }) => of)).sort((a, b) => a - b)
    expect(placed).toEqual(FEATURES.map((_, i) => i))
    await screen.findByRole('radio', { name: /Yearly/ })
  })

  // Escape closed all of Settings from an open group (the audit of 2026-12-12).
  it('closes an open group with Escape, and only the group', async () => {
    const under = vi.fn()
    render(
      <div onKeyDown={(event) => event.key === 'Escape' && under()}>
        <Billing entitlement={{ active: false }} onEntitlement={vi.fn()} onBack={vi.fn()} onOpenSync={vi.fn()} />
      </div>,
    )
    await userEvent.click(screen.getByRole('button', { name: /^Your book,/ }))
    within(screen.getByRole('region', { name: 'Your book' })).getByRole('button', { name: 'Back' }).focus()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('region')).toBeNull())
    expect(under).not.toHaveBeenCalled()
    await screen.findByRole('radio', { name: /Yearly/ })
  })

  it('opens a tile into its group, everything in it named, and Back closes it', async () => {
    setup()
    await userEvent.click(screen.getByRole('button', { name: /^Your book,/ }))
    const group = screen.getByRole('region', { name: 'Your book' })
    expect(within(group).getAllByRole('listitem').map((item) => item.firstElementChild?.textContent)).toEqual(GROUPS[1].items.map(({ name }) => name))
    expect(within(group).getByText('For Amazon KDP or IngramSpark.')).toBeTruthy()
    await userEvent.click(within(group).getByRole('button', { name: 'Back' }))
    expect(screen.queryByRole('region')).toBeNull()
    await screen.findByRole('radio', { name: /Yearly/ })
  })
})
