// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { PlusProduct } from '../lib/plus'

// The popup as it behaves inside the app, with the App Store faked.
const store = vi.hoisted(() => ({
  products: vi.fn(),
  purchase: vi.fn(),
  restore: vi.fn(),
}))
vi.mock('../lib/plus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/plus')>()),
  store,
}))

const { UpgradeDialog } = await import('./UpgradeDialog')
const { perMonth } = await import('../lib/plus')
const { GROUPS } = await import('./plusGroups')

const MONTHLY: PlusProduct = { id: 'app.nib.plus.monthly', displayName: 'Monthly', displayPrice: '$3.99', price: 3.99, currency: 'USD', period: 'month' }
const YEARLY: PlusProduct = { id: 'app.nib.plus.yearly', displayName: 'Yearly', displayPrice: '$29.99', price: 29.99, currency: 'USD', period: 'year' }

function setup() {
  const onEntitlement = vi.fn()
  const onClose = vi.fn()
  render(<UpgradeDialog onEntitlement={onEntitlement} onClose={onClose} />)
  return { onEntitlement, onClose }
}

beforeEach(() => {
  vi.resetAllMocks()
  store.products.mockResolvedValue({ products: [MONTHLY, YEARLY] })
})

describe('UpgradeDialog', () => {
  it('prices both plans as the App Store does, yearly chosen, with its saving and a month’s worth', async () => {
    setup()
    const yearly = await screen.findByRole('radio', { name: /Yearly/ })
    expect(yearly.getAttribute('aria-checked')).toBe('true')
    expect(yearly.textContent).toContain('$29.99')
    expect(yearly.textContent).toContain('Save 37%')
    expect(yearly.textContent).toMatch(/Just \$2\.50 a month/)
    expect(screen.getByRole('radio', { name: /Monthly/ }).textContent).toContain('$3.99')
    expect(screen.getByRole('button', { name: 'Get Nib Plus' })).toBeTruthy()
    expect(screen.getByText(/\$29\.99 a year\. Renews automatically/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Terms of Use' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toBeTruthy()
  })

  // A sheet's grab bar says it can be pulled down; this one couldn't, and Close is there (the audit of 2026-11-29).
  it('draws no grab bar it can’t be pulled down by', async () => {
    setup()
    await screen.findByRole('radio', { name: /Yearly/ })
    expect(document.querySelector('[class~="w-9"][class~="h-[5px]"]')).toBeNull()
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy()
  })

  it('offers the free trial only when Apple says this account can have it', async () => {
    store.products.mockResolvedValue({ products: [{ ...MONTHLY, trialDays: 14 }, { ...YEARLY, trialDays: 14 }] })
    setup()
    expect(await screen.findByRole('button', { name: 'Try it free for 14 days' })).toBeTruthy()
    expect(screen.getByText('Free for 14 days')).toBeTruthy()
    expect(screen.getByText(/Free for 14 days, then \$29\.99 a year/)).toBeTruthy()
  })

  it('makes no guess at a month’s price without the currency', () => {
    expect(perMonth({ ...YEARLY, currency: undefined })).toBeNull()
    expect(perMonth(MONTHLY)).toBeNull()
    expect(perMonth(YEARLY)).toMatch(/2\.50/)
  })

  it('buys the chosen plan and hands on the entitlement', async () => {
    const entitlement = { active: true, productId: MONTHLY.id }
    store.purchase.mockResolvedValue({ status: 'purchased', entitlement })
    const { onEntitlement } = setup()
    await userEvent.click(await screen.findByRole('radio', { name: /Monthly/ }))
    expect(screen.getByText(/\$3\.99 a month\. Renews automatically/)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Get Nib Plus' }))
    expect(store.purchase).toHaveBeenCalledWith({ id: MONTHLY.id })
    expect(onEntitlement).toHaveBeenCalledWith(entitlement)
  })

  it('says so when a purchase waits on approval or fails', async () => {
    store.purchase.mockResolvedValueOnce({ status: 'pending' }).mockRejectedValueOnce(new Error('nope'))
    const { onEntitlement } = setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Get Nib Plus' }))
    expect(screen.getByRole('status').textContent).toMatch(/Waiting for approval/)
    await userEvent.click(screen.getByRole('button', { name: 'Get Nib Plus' }))
    expect(screen.getByRole('status').textContent).toBe('The purchase didn’t go through. If you were charged, try Restore purchases.')
    expect(onEntitlement).not.toHaveBeenCalled()
  })

  it('restores, and says when there was nothing to restore', async () => {
    store.restore.mockResolvedValue({ active: false })
    const { onEntitlement } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Restore purchases' }))
    expect(onEntitlement).toHaveBeenCalledWith({ active: false })
    expect(screen.getByRole('status').textContent).toMatch(/No Nib Plus subscription/)
  })

  it('says when the App Store can’t be reached, and tries again', async () => {
    store.products.mockRejectedValueOnce(new Error('offline'))
    setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('radio', { name: /Yearly/ })).toBeTruthy()
  })

  // One clear screen: why Plus is there, and the promise, where it opens (copy draft §40).
  it('says why Nib Plus is there, that it supports an independent developer, and that free stays free', async () => {
    setup()
    await screen.findByRole('radio', { name: /Yearly/ })
    expect(screen.getByText('Sync, encrypted backup and a few other features run on Nib’s servers, which cost money to keep going. Nib Plus pays for them, and it supports an independent developer. Features that are free today stay free.')).toBeTruthy()
  })

  // The same six groups as Settings → Nib Plus, every part named, where its own list of 24 had drifted from them; and the New marks from 1.10.15 gone.
  it('lists what Plus gives as Settings’ six groups, every part in its group, and marks nothing New', async () => {
    setup()
    await screen.findByRole('radio', { name: /Yearly/ })
    const rows = within(screen.getByRole('list', { name: 'What Nib Plus gives' })).getAllByRole('listitem')
    expect(rows.map((row) => row.querySelector('[data-group]')?.textContent)).toEqual(GROUPS.map(({ name }) => name))
    rows.forEach((row, i) => {
      for (const { name } of GROUPS[i].items) expect(row.textContent).toContain(name)
      expect(row.querySelector('svg')).toBeTruthy()
    })
    // Said where they work, as Settings' own lines say it.
    expect(rows[3].textContent).toContain('Tabs, on iPad and Mac')
    expect(rows[5].textContent).toContain('Twelve more app icons, on iPhone and iPad')
    expect(screen.queryByText('New')).toBeNull()
  })

  it('closes at Not now, the close button and Escape', async () => {
    const { onClose } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Not now' }))
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    await userEvent.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(3)
  })
})
