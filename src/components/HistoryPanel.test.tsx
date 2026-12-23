// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Revision } from '../db/db'
import { HistoryPanel } from './HistoryPanel'

const HOUR = 3_600_000
const DAY = 24 * HOUR

// Pinned to local midday. A version says "Yesterday" rather than "Today"
// once the offset crosses local midnight, so against a real clock these
// assertions failed every night between 00:00 and roughly 05:00.
const NOON = new Date(2026, 0, 15, 12, 0, 0).getTime()

beforeEach(() => {
  vi.spyOn(Date, 'now').mockReturnValue(NOON)
})
afterEach(() => {
  vi.restoreAllMocks()
})

const revision = (id: string, text: string, agoMs: number): Revision => ({
  id,
  itemId: 'doc',
  body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] },
  createdAt: Date.now() - agoMs,
})

const versions = () => within(screen.getByRole('list', { name: 'Versions' })).getAllByRole('listitem')

function setup(revisions: Revision[]) {
  const handlers = { onBack: vi.fn(), onRestore: vi.fn(), onBringBack: vi.fn(), onPlus: vi.fn(), compares: true }
  render(<HistoryPanel revisions={revisions} {...handlers} />)
  return handlers
}

describe('HistoryPanel', () => {
  it('says when a document has no history yet', () => {
    setup([])
    expect(screen.getByText('No earlier versions yet. Nib keeps them as you write.')).toBeTruthy()
  })

  it('labels the newest revision Current and dates the rest', () => {
    setup([revision('r1', 'now', 0), revision('r2', 'before', 2 * HOUR)])
    expect(screen.getByText('Current')).toBeTruthy()
    expect(screen.getByText('Today, 10:00 AM')).toBeTruthy()
  })

  // Twenty saves all read "last week" (the audit of 2026-12-12).
  it('tells apart versions of the same week, each by its day and time', () => {
    setup([revision('r1', 'now', 0), revision('r2', 'one', 8 * DAY), revision('r3', 'two', 8 * DAY + 3 * HOUR), revision('r4', 'three', 9 * DAY)])
    expect(versions().slice(1).map((version) => version.querySelector('div')?.textContent)).toEqual(['Jan 7, 12:00 PM', 'Jan 7, 9:00 AM', 'Jan 6, 12:00 PM'])
  })

  it('lets a read-only document’s versions be read, and none of them brought back', async () => {
    const handlers = { onBack: vi.fn(), onRestore: vi.fn(), onBringBack: vi.fn(), onPlus: vi.fn(), compares: true }
    render(<HistoryPanel revisions={[revision('r1', 'The boats came in early.', 0), revision('r2', 'The boats came in late.', 2 * HOUR)]} {...handlers} readOnly />)
    await userEvent.click(screen.getByText('Today, 10:00 AM'))
    expect(screen.getByText('late').tagName).toBe('DEL')
    expect(screen.queryByRole('button', { name: /Restore this whole version/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Bring back/ })).toBeNull()
  })

  it('compares a version, once opened, with the newest', async () => {
    setup([revision('r1', 'The boats came in early.', 0), revision('r2', 'The boats came in late.', 2 * HOUR)])
    expect(screen.queryByText('late')).toBeNull()

    await userEvent.click(screen.getByText('Today, 10:00 AM'))
    expect(screen.getByRole('heading').textContent).toBe('Today, 10:00 AM → Current')
    expect(screen.getByText('late').tagName).toBe('DEL')
    expect(screen.getByText('early').tagName).toBe('INS')

    await userEvent.click(screen.getByText('← Back'))
    expect(screen.getByText('Current')).toBeTruthy()
    expect(screen.queryByText('late')).toBeNull()
  })

  it('compares with the text as stored, when it is given', async () => {
    const handlers = { onBack: vi.fn(), onRestore: vi.fn(), onBringBack: vi.fn(), onPlus: vi.fn(), compares: true }
    const now = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'The boats came in at dawn.' }] }] }
    render(<HistoryPanel revisions={[revision('r1', 'The boats came in early.', 0), revision('r2', 'The boats came in late.', 2 * HOUR)]} now={now} {...handlers} />)
    await userEvent.click(screen.getByText('Today, 10:00 AM'))
    expect(screen.getByText('late').tagName).toBe('DEL')
    expect(screen.getByText('at dawn').tagName).toBe('INS')
  })

  // Seen in the audit of 25 November: a version from a device whose clock ran fast is stamped ahead of the text as it
  // is, and sat at the top as "Current", which can't be opened.
  it('calls the version the text is at Current, first, wherever its time puts it, and opens one stamped ahead of it', async () => {
    const ahead = revision('r1', 'From a clock a day fast', -DAY)
    const here = { ...revision('r2', 'Written here since', 0), version: 7 }
    const handlers = { onBack: vi.fn(), onRestore: vi.fn(), onBringBack: vi.fn(), onPlus: vi.fn(), compares: true }
    render(<HistoryPanel revisions={[ahead, here, { ...revision('r3', 'Before', 2 * HOUR), version: 5 }]} version={7} {...handlers} />)
    const [first, second] = versions()
    expect(within(first).getByText('Current')).toBeTruthy()
    expect(within(first).getByText(/^3 words/)).toBeTruthy()
    await userEvent.click(within(second).getByRole('button'))
    expect(screen.getByText('From a clock a day fast')).toBeTruthy()
  })

  it('offers nothing to compare for the version already on screen', () => {
    setup([revision('r1', 'current text', 0), revision('r2', 'older text', 2 * HOUR)])
    expect(screen.getByText('Current').closest('button')).toBeNull()
    expect(screen.getByText('Today, 10:00 AM').closest('button')).toBeTruthy()
  })

  // Moved to Plus 2026-11-20, for everyone: reading a version and restoring it whole stay free.
  it('shows a version as it was without Plus, to restore whole, and asks for Plus to compare it', async () => {
    const handlers = { onBack: vi.fn(), onRestore: vi.fn(), onBringBack: vi.fn(), onPlus: vi.fn(), compares: false }
    const older = revision('r2', 'The boats came in late.', 2 * HOUR)
    render(<HistoryPanel revisions={[revision('r1', 'The boats came in early.', 0), older]} {...handlers} />)
    await userEvent.click(screen.getByText('Today, 10:00 AM'))
    expect(screen.getByRole('heading').textContent).toBe('Today, 10:00 AM')
    expect(screen.getByText('The boats came in late.')).toBeTruthy()
    expect(document.querySelector('del, ins')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Bring back/ })).toBeNull()

    await userEvent.click(screen.getByText('Compare it with now, and bring back one paragraph'))
    expect(handlers.onPlus).toHaveBeenCalledWith(expect.stringMatching(/^Comparing a version .* are part of Nib Plus\./))
    await userEvent.click(screen.getByText('Restore this whole version'))
    expect(handlers.onRestore).toHaveBeenCalledWith(older)
  })

  it('restores the version being compared', async () => {
    const older = revision('r2', 'older text', 2 * HOUR)
    const { onRestore } = setup([revision('r1', 'current text', 0), older])
    await userEvent.click(screen.getByText('Today, 10:00 AM'))
    await userEvent.click(screen.getByText('Restore this whole version'))
    expect(onRestore).toHaveBeenCalledWith(older)
  })

  describe('without Plus', () => {
    // Until the audit of 2026-11-29 the ones from before the last 30 days were counted and led to Nib Plus, on a
    // panel that says reading and restoring are free: a writer's own drafts, out of sight once a subscription lapsed.
    it('shows every version, however old, to read and restore, and none of them leads to Nib Plus', async () => {
      const old = revision('r4', 'older', 60 * DAY)
      const { onPlus, onRestore } = setup([revision('r1', 'now', 0), revision('r2', 'last week', 7 * DAY), revision('r3', 'old', 40 * DAY), old])
      expect(versions()).toHaveLength(4)
      expect(screen.queryByText(/older version/)).toBeNull()
      expect(screen.queryByText(/Plus/)).toBeNull()
      await userEvent.click(versions()[3].querySelector('button')!)
      await userEvent.click(screen.getByText('Restore this whole version'))
      expect(onRestore).toHaveBeenCalledWith(old)
      expect(onPlus).not.toHaveBeenCalled()
    })

    it('still shows the text on screen when it was last changed long ago, and what came before it', () => {
      setup([revision('r1', 'untouched', 90 * DAY), revision('r2', 'before', 100 * DAY)])
      expect(screen.getByText('Current')).toBeTruthy()
      expect(versions()).toHaveLength(2)
    })
  })

  it('shows every version with Plus', () => {
    setup([revision('r1', 'now', 0), revision('r2', 'old', 40 * DAY), revision('r3', 'older', 400 * DAY)])
    expect(versions()).toHaveLength(3)
    expect(screen.queryByText(/Plus/)).toBeNull()
  })

  it('brings a paragraph back from the version being compared, with the text it was compared with', async () => {
    const older = revision('r2', 'The boats came in late.', 2 * HOUR)
    const newest = revision('r1', 'The boats came in early.', 0)
    const { onBringBack } = setup([newest, older])
    await userEvent.click(screen.getByText('Today, 10:00 AM'))
    await userEvent.click(screen.getByRole('button', { name: /^Bring back/ }))
    expect(onBringBack).toHaveBeenCalledWith(older, newest.body, older.body)
  })

  it('compares an empty version: everything since is added', async () => {
    setup([revision('r1', 'Written since.', 0), revision('r2', '', 2 * HOUR)])
    await userEvent.click(screen.getByText('Today, 10:00 AM'))
    expect(screen.getByText('Written since.').tagName).toBe('INS')
  })
})

describe('a long history', () => {
  const handlers = { onBack: vi.fn(), onRestore: vi.fn(), onBringBack: vi.fn(), onPlus: vi.fn(), compares: true }

  it('asks for more as the list nears the end of those read', () => {
    const onMore = vi.fn()
    const read = Array.from({ length: 40 }, (_, i) => revision(`r${i}`, `text ${i}`, i * HOUR))
    const now = Date.now()
    const { container } = render(<HistoryPanel revisions={read} times={Array.from({ length: 90 }, (_, i) => now - i * HOUR)}  onMore={onMore} {...handlers} />)
    const list = container.firstElementChild as HTMLElement
    Object.defineProperties(list, { scrollHeight: { value: 3000, configurable: true }, clientHeight: { value: 800, configurable: true }, scrollTop: { value: 1800, writable: true, configurable: true } })
    fireEvent.scroll(list)
    expect(onMore).toHaveBeenCalledOnce()
  })

  it('stops asking once all are read', () => {
    const onMore = vi.fn()
    const read = [revision('r0', 'now', 0), revision('r1', 'then', HOUR)]
    const { container } = render(<HistoryPanel revisions={read}  onMore={onMore} {...handlers} />)
    fireEvent.scroll(container.firstElementChild as HTMLElement)
    expect(onMore).not.toHaveBeenCalled()
  })
})
