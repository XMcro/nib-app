import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import '../index.css'
import { cheer, hush } from '../lib/cheers'
import { keepTalk } from '../lib/buddy'

// On an iPhone or iPad.
vi.mock('../lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/platform')>()), nativeApp: true, macApp: false, touchApp: true }))

const { BuddyCorner, BuddyPanel } = await import('./Buddy')

afterEach(() => {
  cleanup()
  hush()
  localStorage.clear()
  keepTalk(null)
})

describe('the writing buddy’s corner on an iPhone or iPad', () => {
  it('steps aside while the cursor is in the writing, and comes back when it leaves', async () => {
    render(
      <>
        <div className="ProseMirror" contentEditable tabIndex={0} data-testid="writing" />
        <input aria-label="Search" />
        <BuddyCorner onOpen={vi.fn()} />
      </>,
    )
    const corner = () => screen.queryByRole('button', { name: 'Inkwell' })
    expect(corner()).toBeTruthy()
    await act(async () => screen.getByTestId('writing').focus())
    expect(corner()).toBeNull()
    await act(async () => screen.getByRole('textbox', { name: 'Search' }).focus())
    expect(corner()).toBeTruthy()
    await act(async () => screen.getByTestId('writing').focus())
    await act(async () => screen.getByTestId('writing').blur())
    expect(corner()).toBeTruthy()
  })

  it('keeps a cheer till the writing lets go of the keyboard', async () => {
    render(
      <>
        <div className="ProseMirror" contentEditable tabIndex={0} data-testid="writing" />
        <BuddyCorner onOpen={vi.fn()} />
      </>,
    )
    await act(async () => screen.getByTestId('writing').focus())
    act(() => cheer({ kind: 'milestone', words: 5_000 }))
    await new Promise((resolve) => setTimeout(resolve, 1800))
    expect(screen.queryByText(/5,000 words/)).toBeNull()
    // Not said yet, so not spent unseen.
    expect(localStorage.getItem('nib-buddy-spoke')).toBeNull()
    await act(async () => screen.getByTestId('writing').blur())
    expect(await screen.findByText('5,000 words in this one. It’s taking shape.', {}, { timeout: 2500 })).toBeTruthy()
  })
})

// Asked 2026-11-13: the buddy alive, as a companion is, and moved by what happens.
describe('the writing buddy’s face', () => {
  const face = () => document.querySelector<SVGElement>('svg.nib-buddy')!

  it('breathes and blinks, perks up as its panel opens, then goes back to just living', async () => {
    render(<BuddyPanel onClose={vi.fn()} />)
    expect(face().dataset.mood).toBe('perk')
    expect(getComputedStyle(document.querySelector('.nib-buddy-eye')!).animationName).toBe('buddyBlink')
    act(() => void fireEvent.animationEnd(face()))
    expect(face().dataset.mood).toBeUndefined()
    expect(getComputedStyle(face()).animationName).toBe('buddyBreathe')
  })

  // Asked 2026-11-13: Inkwell's story, "The last drop", from a link under its greeting; since its conversation, a reply.
  it('tells its own story when asked who it is, written out as an answer is', async () => {
    render(<BuddyPanel onClose={vi.fn()} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Who are you?' }))
    const story = await screen.findByRole('article', { name: 'Who are you?' })
    expect(story.textContent).toMatch(/^Who are you\?I was the last drop of ink in an old inkwell/)
    expect(story.querySelectorAll('.nib-buddy-word').length).toBeGreaterThan(20)
  })

  // Asked 2026-11-13: a stamp of Inkwell's own, for hearing its story, the first time only.
  it('hands over its keepsake the first time it tells its story, and keeps the day', async () => {
    render(<BuddyPanel onClose={vi.fn()} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Who are you?' }))
    const note = await screen.findByRole('note')
    expect(note.querySelector('p')!.textContent).toBe('For listening, my own stamp. It’s with the keepsakes in the Stampbook.')
    expect(note.querySelector('svg')).not.toBeNull()
    expect(localStorage.getItem('nib-inkwell-story')).toMatch(/^\d{4}-\d\d-\d\d$/)
    cleanup()
    // Nib closed and opened again, so the conversation is new.
    keepTalk(null)
    render(<BuddyPanel onClose={vi.fn()} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Who are you?' }))
    await screen.findByRole('article', { name: 'Who are you?' })
    expect(screen.queryByRole('note')).toBeNull()
  })

  // Asked 2026-11-24: kept while Nib is open, and cleared at the writer's word.
  it('starts over from its bar, back to its greeting, the conversation forgotten', async () => {
    render(<BuddyPanel onClose={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Start over' })).toBeNull()
    await userEvent.click(await screen.findByRole('button', { name: 'Who are you?' }))
    await screen.findByRole('article', { name: 'Who are you?' })
    await userEvent.click(screen.getByRole('button', { name: 'Start over' }))
    expect(screen.queryByRole('article')).toBeNull()
    expect(await screen.findByRole('group', { name: 'Topics' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Start over' })).toBeNull()
    cleanup()
    render(<BuddyPanel onClose={vi.fn()} />)
    await screen.findByRole('group', { name: 'Topics' })
    expect(screen.queryByRole('article')).toBeNull()
  })

  // Asked 2026-11-13: with Nib Plus, Inkwell in the colours of Plus's badge; without, in the ink's.
  it('wears Nib Plus’s glow with Plus, and the ink’s colour without', async () => {
    render(<BuddyCorner onOpen={vi.fn()} plus />)
    const fill = getComputedStyle(face()).fill
    const glow = face().querySelector('linearGradient')!
    expect(fill).toBe(`url("#${glow.id}")`)
    expect([...glow.querySelectorAll('stop')].map((stop) => stop.getAttribute('stop-color'))).toEqual(['#65aefe', '#8097fc', '#987df8'])
    cleanup()
    render(<BuddyCorner onOpen={vi.fn()} />)
    expect(face().querySelector('linearGradient')).toBeNull()
    expect(getComputedStyle(face()).fill).toBe(getComputedStyle(face()).color)
  })

  it('perks up in its corner as it has something to say', async () => {
    render(<BuddyCorner onOpen={vi.fn()} />)
    expect(face().dataset.mood).toBeUndefined()
    act(() => cheer({ kind: 'milestone', words: 5_000 }, Date.now()))
    await vi.waitFor(() => expect(face().dataset.mood).toBe('perk'), { timeout: 2500 })
  })
})

// The audit of 2026-11-29 (20), decided 30 November: on a phone the writing starts 32 in (App's px-8), and the face
// was drawn from 23.6 to 48.4, over the words as they scrolled under it. In the margin at its full size it was 6 from the
// edge and 1 from the words (the owner, 21 December): smaller there, and further in over the library, with no round drawn for it (the owner, the same day).
describe('the writing buddy’s corner', () => {
  const at = () => ({ button: screen.getByRole('button', { name: 'Inkwell' }).getBoundingClientRect(), face: document.querySelector('svg.nib-buddy')!.getBoundingClientRect() })

  it.each([320, 375, 390, 430])('has its face in the margin of the writing on a phone %i wide, clear of the edge and the words, and all of its button on the screen', async (width) => {
    await page.viewport(width, 800)
    render(<BuddyCorner onOpen={vi.fn()} />)
    const { button, face } = at()
    // Half a pixel for its breathing.
    expect(face.left).toBeGreaterThanOrEqual(9.5)
    expect(face.right).toBeLessThanOrEqual(28.5)
    expect(button.left).toBeGreaterThanOrEqual(0)
    expect(button.width).toBeGreaterThanOrEqual(44)
  })

  it.each([
    [320, 800],
    [430, 800],
    [820, 1180],
    [1280, 800],
  ])('is 20 in over the library at %i by %i, its face in the middle of its button and nothing drawn round it, above the foot however tall', async (width, height) => {
    await page.viewport(width, height)
    render(<BuddyCorner library onOpen={vi.fn()} />)
    const { button, face } = at()
    expect(button.left).toBe(20)
    expect(button.width).toBe(48)
    expect(Math.round(face.height)).toBe(32)
    expect(face.left + face.width / 2).toBeCloseTo(44, 0)
    const its = getComputedStyle(screen.getByRole('button', { name: 'Inkwell' }))
    expect(its.backgroundColor).toBe('rgba(0, 0, 0, 0)')
    expect(its.boxShadow).toBe('none')
    // Solid, for what scrolls under it not to show through.
    expect(its.opacity).toBe('1')
    // A phone's round New: 56 across, 3.5rem up, or 15 over a taller foot (Library).
    const middle = () => height - at().button.top - 24
    expect(middle()).toBe(56 + 28)
    document.documentElement.style.setProperty('--nib-foot', '90px')
    onTestFinished(() => void document.documentElement.style.removeProperty('--nib-foot'))
    expect(middle()).toBe(90 + 15 + 28)
  })

  it('is its face alone over the writing on an iPad, where it was', async () => {
    await page.viewport(820, 1180)
    render(<BuddyCorner onOpen={vi.fn()} />)
    const { button, face } = at()
    expect(button.left).toBe(12)
    expect(face.left + face.width / 2).toBeCloseTo(36, 0)
    expect(Math.round(face.height)).toBe(40)
    expect(getComputedStyle(screen.getByRole('button', { name: 'Inkwell' })).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  })
})
