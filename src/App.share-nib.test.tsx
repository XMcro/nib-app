// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/**
 * Sharing Nib with a friend through the whole app, from Commands to the two
 * weeks in the trade log, and rating it on the App Store. Its own file because the mocks below are
 * module-wide: it's the app, the share sheet and the Keychain are stood in
 * for, and Plus isn't on.
 */

vi.mock('./editor/Editor', () => ({ Editor: () => <textarea data-testid="editor" /> }))

const held = vi.hoisted(() => ({ keychain: new Map<string, string>(), share: null as unknown as Mock<(options: unknown) => Promise<unknown>> }))
vi.mock('./lib/keychain', () => ({
  keychain: {
    get: async ({ key }: { key: string }) => ({ value: held.keychain.get(key) ?? null }),
    set: async ({ key, value }: { key: string; value: string }) => void held.keychain.set(key, value),
    remove: async ({ key }: { key: string }) => void held.keychain.delete(key),
  },
}))
vi.mock('@capacitor/share', () => ({ Share: { share: (options: unknown) => held.share(options) } }))
vi.mock('./lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('./lib/platform')>()), nativeApp: true, macApp: true, touchApp: false }))

const { App } = await import('./App')
const { db } = await import('./db/db')
const { keepStamps, readTrades } = await import('./lib/collection')
const { FEEDBACK_GIFT, SHARE_GIFT } = await import('./lib/market')

const DAY = 86_400_000
const MOD = /Mac|iP(hone|ad|od)/.test(navigator.userAgent) ? 'Meta' : 'Control'
const palette = async (user: ReturnType<typeof userEvent.setup>, row: string | RegExp) => {
  await user.keyboard(`{${MOD}>}k{/${MOD}}`)
  await user.click(await screen.findByRole('button', { name: row }))
}

beforeEach(async () => {
  await db.items.clear()
  localStorage.clear()
  localStorage.setItem('nib-device-asked', '1')
  localStorage.setItem('nib-writer-type-asked', 'true') // and what kind of writer (components/WriterTypeSheet)
  held.keychain.clear()
  held.share = vi.fn(async () => ({ activityType: 'com.apple.UIKit.activity.Message' }))
})

afterEach(cleanup)

describe('sharing Nib with a friend', () => {
  it('is done from Commands, and its two weeks run on after the feedback gift’s', async () => {
    const at = Date.now() - 3 * DAY
    keepStamps({ trades: [{ id: FEEDBACK_GIFT.id, day: new Date(at).toISOString().slice(0, 10), sold: [], kind: 'plus', days: FEEDBACK_GIFT.days, at }] })
    const user = userEvent.setup()
    render(<App />)
    await palette(user, 'Share Nib with a friend…')
    expect((await screen.findByRole('dialog', { name: 'Share Nib with a friend' })).textContent).toMatch(/2 weeks of Nib Plus/)
    await user.click(screen.getByRole('button', { name: 'Share…' }))

    const until = new Date(at + 28 * DAY).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })
    expect((await screen.findByRole('status')).textContent).toBe(`Thank you for sharing Nib. Nib Plus is open until ${until}, everything but sync.`)
    expect(held.share).toHaveBeenCalledWith(expect.objectContaining({ url: 'https://apps.apple.com/app/nib-private-notes/id6815422995' }))
    expect(readTrades().filter(({ id }) => id === SHARE_GIFT.id)).toHaveLength(1)
    expect(held.keychain.get('share-gifted')).toBe('1')
  })

  it('promises nothing when another device has had the two weeks already, through the trades it synced', async () => {
    keepStamps({ trades: [{ id: SHARE_GIFT.id, day: new Date().toISOString().slice(0, 10), sold: [], kind: 'plus', days: SHARE_GIFT.days, at: Date.now() - DAY }] })
    const user = userEvent.setup()
    render(<App />)
    await palette(user, 'Share Nib with a friend…')
    const card = await screen.findByRole('dialog', { name: 'Share Nib with a friend' })
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(card.textContent).not.toMatch(/2 weeks/)
    await user.click(screen.getByRole('button', { name: 'Share…' }))
    expect((await screen.findByRole('status')).textContent).toBe('Thank you for sharing Nib.')
  })

  it('gives nothing a second time, after Nib is deleted and downloaded again', async () => {
    held.keychain.set('share-gifted', '1')
    const user = userEvent.setup()
    render(<App />)
    await palette(user, 'Share Nib with a friend…')
    expect((await screen.findByRole('dialog', { name: 'Share Nib with a friend' })).textContent).not.toMatch(/2 weeks/)
    await user.click(screen.getByRole('button', { name: 'Share…' }))
    expect((await screen.findByRole('status')).textContent).toBe('Thank you for sharing Nib.')
    expect(readTrades().some(({ id }) => id === SHARE_GIFT.id)).toBe(false)
  })
})

describe('rating Nib on the App Store', () => {
  it('is in Commands, opening the Mac App Store’s sheet for a review, with no card in Nib first', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    try {
      const user = userEvent.setup()
      render(<App />)
      await palette(user, 'Rate Nib on the App Store')
      expect(open).toHaveBeenCalledWith('macappstore://apps.apple.com/app/id6815422995?action=write-review', '_blank')
      expect(screen.queryByRole('dialog')).toBeNull()
    } finally {
      open.mockRestore()
    }
  })
})
