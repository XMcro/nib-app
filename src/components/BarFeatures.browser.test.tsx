import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { cdp, page } from 'vitest/browser'
import { StrictMode, useEffect, useRef } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { BarFeatures, type BarStamps } from './BarFeatures'
import type { BarGroups } from './GroupsButton'
import type { BarSubmissions } from './SubmissionsButton'
import { holdUnder } from '../lib/holdUnder'
import '../index.css'

/**
 * The library bar's buttons in motion (Docs/scope-1.21.0.md, approved 18 December): each button's moment under a Mac's
 * pointer as it comes, or under a finger as it presses; a count gone up played as it's seen, the library open and
 * nothing over it; the features list growing from its button, or rising on a phone with its rows one by one. Once
 * each, and none with Motion off.
 */

afterEach(() => {
  document.getAnimations().forEach((animation) => animation.cancel())
  cleanup()
})

const stamps = (more: Partial<BarStamps> = {}): BarStamps => ({ points: 120, found: 1, of: 425, onStampbook: vi.fn(), onMarket: vi.fn(), ...more })
const todos = (count = 0, done = 0) => ({ count, done, onOpen: vi.fn() })
const sent = (more: Partial<BarSubmissions> = {}): BarSubmissions => ({ due: 0, kept: 0, accepted: 0, plus: false, onOpen: vi.fn(), ...more })
const groups = (count: BarGroups['count'] = 0): BarGroups => ({ count, onOpen: vi.fn() })
const button = (name: RegExp | string) => screen.getByRole('button', { name })
/** What's moving in it, itself and inside. */
const moving = (element: Element) => element.getAnimations({ subtree: true }).filter((animation) => animation.playState === 'running')
const part = (selector: string) => document.querySelector(selector)!
function still() {
  document.documentElement.dataset.motion = 'none'
  onTestFinished(() => void delete document.documentElement.dataset.motion)
}
/** The system asking for less motion, for the test. */
async function reduced() {
  const settled = () => new Promise((resolve) => setTimeout(resolve, 50))
  await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  // Told as the page is (lib/motion), a moment later.
  await settled()
  onTestFinished(async () => {
    await cdp().send('Emulation.setEmulatedMedia', { features: [] })
    await settled()
  })
}
/** As wide as a phone, for the test. */
async function onPhone() {
  await page.viewport(390, 844)
  onTestFinished(() => page.viewport(1280, 800))
}
/** Something over the library, let go at the end whatever happens. */
function hold() {
  const release = holdUnder({})
  let held = true
  const letGo = () => {
    if (held) release()
    held = false
  }
  onTestFinished(letGo)
  return letGo
}
/** A sheet coming up as it renders, as one does (Sheet, lib/holdUnder). */
function Over() {
  const sheet = useRef({})
  useEffect(() => holdUnder(sheet.current), [])
  return null
}
const mouse = (element: Element) => fireEvent.pointerEnter(element, { pointerType: 'mouse' })
const finger = (element: Element) => fireEvent.pointerDown(element, { pointerType: 'touch' })

describe('each button’s moment', () => {
  it('plays as a Mac’s pointer comes over it, once while it plays, and not as a finger only passes over', () => {
    render(<BarFeatures open stamps={stamps()} onOpenFeatures={vi.fn()} />)
    mouse(button('Stampbook'))
    expect(moving(part('[data-stamp]'))).toHaveLength(1)
    mouse(button('Stampbook'))
    expect(moving(part('[data-stamp]'))).toHaveLength(1)
    fireEvent.pointerEnter(button(/^Market/), { pointerType: 'touch' })
    expect(moving(button(/^Market/))).toHaveLength(0)
    mouse(button(/^Market/))
    expect(moving(part('[data-coin]'))).toHaveLength(1)
  })

  it('plays on a phone as the finger presses', () => {
    render(<BarFeatures open todos={todos()} stamps={stamps()} onOpenFeatures={vi.fn()} />)
    finger(button(/^Features/))
    expect(moving(button(/^Features/))).toHaveLength(4)
  })

  it('settles on a phone as the finger lifts, and what it opens comes up', async () => {
    render(<BarFeatures open todos={todos()} stamps={stamps()} onOpenFeatures={vi.fn()} />)
    finger(button(/^Features/))
    fireEvent.pointerUp(button(/^Features/), { pointerType: 'touch' })
    const parting = moving(button(/^Features/))
    expect(parting).toHaveLength(4)
    for (const animation of parting) {
      await animation.ready
      expect(animation.playbackRate).toBeGreaterThan(1)
    }
  })

  it('takes Motion at Less as twice as quick', () => {
    document.documentElement.dataset.motion = 'less'
    onTestFinished(() => void delete document.documentElement.dataset.motion)
    render(<BarFeatures open stamps={stamps()} onOpenFeatures={vi.fn()} />)
    mouse(button(/^Market/))
    expect(moving(part('[data-coin]'))[0].effect!.getTiming().duration).toBe(475)
  })

  it('plays nothing for someone who asks for less motion', async () => {
    await reduced()
    const { rerender } = render(<BarFeatures open todos={todos(0)} stamps={stamps({ points: 120 })} onOpenFeatures={vi.fn()} />)
    rerender(<BarFeatures open stamps={stamps({ points: 135, found: 3 })} onOpenFeatures={vi.fn()} />)
    mouse(button('Stampbook'))
    mouse(button(/^Market/))
    expect(document.getAnimations()).toHaveLength(0)
    expect(part('[data-was]').textContent).toBe('')
  })

  it('plays nothing with Motion off', () => {
    still()
    render(<BarFeatures open todos={todos()} stamps={stamps()} onOpenFeatures={vi.fn()} />)
    mouse(button(/^Features/))
    finger(button(/^Features/))
    expect(moving(button(/^Features/))).toHaveLength(0)
  })
})

describe('a count gone up', () => {
  it('flies coins earned into the Market, the coin flips and the total turns over', async () => {
    const { rerender } = render(<BarFeatures open stamps={stamps({ points: 120 })} onOpenFeatures={vi.fn()} />)
    expect(moving(button(/^Market/))).toHaveLength(0)
    rerender(<BarFeatures open stamps={stamps({ points: 135 })} onOpenFeatures={vi.fn()} />)
    const flying = () => [...button(/^Market/).querySelectorAll('[data-flying-coin]')].filter((coin) => moving(coin).length)
    expect(flying()).toHaveLength(3)
    expect(moving(part('[data-coin]')).length).toBeGreaterThan(0)
    expect(moving(part('[data-total]')).length).toBeGreaterThan(0)
    expect(part('[data-total]').textContent).toBe('135')
    // What it was, turning over and out.
    expect(part('[data-was]').textContent).toBe('120')
    act(() => document.getAnimations().forEach((animation) => animation.finish()))
    expect(flying()).toHaveLength(0)
    await vi.waitFor(() => expect(part('[data-was]').textContent).toBe(''))
    expect(part('[data-was]').getAnimations()).toHaveLength(0)
  })

  it('keeps the number it was while a second lot turns over', async () => {
    const { rerender } = render(<BarFeatures open stamps={stamps({ points: 120 })} onOpenFeatures={vi.fn()} />)
    rerender(<BarFeatures open stamps={stamps({ points: 135 })} onOpenFeatures={vi.fn()} />)
    const first = part('[data-was]').getAnimations()[0]
    rerender(<BarFeatures open stamps={stamps({ points: 150 })} onOpenFeatures={vi.fn()} />)
    expect(part('[data-was]').textContent).toBe('135')
    await act(async () => {
      first.finish()
      await first.finished.catch(() => {})
    })
    expect(part('[data-was]').textContent).toBe('135')
  })

  it('plays again what something came over before it was through, as the day’s pack follows its coins', async () => {
    const { rerender } = render(<BarFeatures open stamps={stamps({ points: 120 })} onOpenFeatures={vi.fn()} />)
    rerender(<BarFeatures open stamps={stamps({ points: 135 })} onOpenFeatures={vi.fn()} />)
    let letGo = () => {}
    await act(async () => void (letGo = hold()))
    expect(moving(button(/^Market/))).toHaveLength(0)
    await vi.waitFor(() => expect(part('[data-was]').textContent).toBe(''))
    // Gone, it plays from where it was, with nothing else to set it off.
    await act(async () => letGo())
    expect(moving(part('[data-coin]')).length).toBeGreaterThan(0)
    expect(part('[data-was]').textContent).toBe('120')
  })

  it('plays a count gone up as a sheet comes up only once the sheet goes', () => {
    const { rerender } = render(<BarFeatures open stamps={stamps({ points: 120 })} onOpenFeatures={vi.fn()} />)
    rerender(
      <>
        <BarFeatures open stamps={stamps({ points: 170 })} onOpenFeatures={vi.fn()} />
        <Over />
      </>,
    )
    expect(moving(button(/^Market/))).toHaveLength(0)
    rerender(<BarFeatures open stamps={stamps({ points: 170 })} onOpenFeatures={vi.fn()} />)
    expect(moving(part('[data-coin]')).length).toBeGreaterThan(0)
  })

  it('lands the coins on the coin at any text size', () => {
    document.documentElement.style.fontSize = '32px'
    onTestFinished(() => void document.documentElement.style.removeProperty('font-size'))
    render(<BarFeatures open stamps={stamps()} onOpenFeatures={vi.fn()} />)
    const coin = part('[data-coin]').getBoundingClientRect()
    for (const flying of button(/^Market/).querySelectorAll('[data-flying-coin]')) {
      const ring = flying.getBoundingClientRect()
      expect(ring.width).toBe(12)
      expect(Math.abs(ring.left + ring.width / 2 - (coin.left + coin.width / 2))).toBeLessThan(0.6)
      expect(Math.abs(ring.top + ring.height / 2 - (coin.top + coin.height / 2))).toBeLessThan(0.6)
    }
  })

  it('waits for the library to be open, and for whatever is over it to go', () => {
    const { rerender } = render(<BarFeatures open={false} stamps={stamps({ points: 120 })} onOpenFeatures={vi.fn()} />)
    rerender(<BarFeatures open={false} stamps={stamps({ points: 135 })} onOpenFeatures={vi.fn()} />)
    expect(moving(button(/^Market/))).toHaveLength(0)
    const letGo = hold()
    rerender(<BarFeatures open stamps={stamps({ points: 135 })} onOpenFeatures={vi.fn()} />)
    expect(moving(button(/^Market/))).toHaveLength(0)
    letGo()
    rerender(<BarFeatures open stamps={stamps({ points: 135 })} onOpenFeatures={vi.fn()} />)
    expect(moving(part('[data-coin]')).length).toBeGreaterThan(0)
  })

  it('plays nothing for a count gone down, or with Motion off, and not later either', () => {
    const { rerender } = render(<BarFeatures open stamps={stamps({ points: 135 })} onOpenFeatures={vi.fn()} />)
    rerender(<BarFeatures open stamps={stamps({ points: 100 })} onOpenFeatures={vi.fn()} />)
    expect(moving(button(/^Market/))).toHaveLength(0)
    document.documentElement.dataset.motion = 'none'
    rerender(<BarFeatures open stamps={stamps({ points: 150 })} onOpenFeatures={vi.fn()} />)
    delete document.documentElement.dataset.motion
    rerender(<BarFeatures open stamps={stamps({ points: 150 })} onOpenFeatures={vi.fn()} />)
    expect(moving(button(/^Market/))).toHaveLength(0)
  })

  it('drops each new stamp into the Stampbook, which bumps', () => {
    const { rerender } = render(<BarFeatures open stamps={stamps({ found: 1 })} onOpenFeatures={vi.fn()} />)
    rerender(<BarFeatures open stamps={stamps({ found: 3 })} onOpenFeatures={vi.fn()} />)
    expect([...document.querySelectorAll('[data-fall]')].filter((stamp) => moving(stamp).length)).toHaveLength(2)
    expect(moving(part('[data-album]'))).toHaveLength(2)
  })

  it('drops at most three of a big pack', () => {
    const { rerender } = render(<BarFeatures open stamps={stamps({ found: 1 })} onOpenFeatures={vi.fn()} />)
    rerender(<BarFeatures open stamps={stamps({ found: 11 })} onOpenFeatures={vi.fn()} />)
    expect([...document.querySelectorAll('[data-fall]')].filter((stamp) => moving(stamp).length)).toHaveLength(3)
  })

  it('pops a square and drops the dot on the features button as a to-do comes due', () => {
    const { rerender } = render(<BarFeatures open todos={todos(0)} stamps={stamps()} onOpenFeatures={vi.fn()} />)
    expect(button(/^Features/).querySelector('[data-dot]')).toBeNull()
    rerender(<BarFeatures open todos={todos(1)} stamps={stamps()} onOpenFeatures={vi.fn()} />)
    expect(moving(part('[data-dot]'))).toHaveLength(1)
    expect(moving(part('[data-square="2"]'))).toHaveLength(1)
  })
})

describe('the features list', () => {
  const opened = async () => {
    render(<BarFeatures open todos={todos(2)} stamps={stamps()} onOpenFeatures={vi.fn()} />)
    fireEvent.click(button(/^Features/))
    return screen.findByRole('dialog', { name: 'Your features' })
  }

  it('grows from its button on a wider screen', async () => {
    await page.viewport(1280, 800)
    const list = await opened()
    const style = getComputedStyle(list)
    expect(style.animationName).toBe('featuresGrow')
    expect(style.transformOrigin).toBe(`${list.offsetWidth}px 0px`)
  })

  it('stays up as React sets it up twice, as it does in development (the audit of 19 December)', async () => {
    render(
      <StrictMode>
        <BarFeatures open todos={todos(2)} stamps={stamps()} onOpenFeatures={vi.fn()} />
      </StrictMode>,
    )
    fireEvent.click(button(/^Features/))
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(screen.getByRole('dialog', { name: 'Your features' })).toBeTruthy()
  })

  it('goes as the window’s made another width, where its button was; not another height, as a phone’s keyboard makes it (the audit of 19 December)', async () => {
    await page.viewport(1280, 800)
    onTestFinished(() => page.viewport(1280, 800))
    await opened()
    await page.viewport(1280, 600)
    await new Promise((resolve) => setTimeout(resolve, 150))
    expect(screen.getByRole('dialog', { name: 'Your features' })).toBeTruthy()
    await page.viewport(900, 600)
    await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: 'Your features' })).toBeNull())
  })

  it('rises on a phone, its rows one after another', async () => {
    await page.viewport(390, 844)
    onTestFinished(() => page.viewport(1280, 800))
    const list = await opened()
    expect(getComputedStyle(list).animationName).toBe('featuresRise')
    const delays = [...list.querySelectorAll('button')].map((row) => parseFloat(getComputedStyle(row).animationDelay))
    expect(delays).toHaveLength(4)
    for (let i = 1; i < delays.length; i++) expect(delays[i]).toBeGreaterThan(delays[i - 1])
  })

  it.each([
    [1280, 800],
    [390, 844],
  ])('is there at once with Motion off, %i wide', async (width, height) => {
    still()
    await page.viewport(width, height)
    onTestFinished(() => page.viewport(1280, 800))
    const list = await opened()
    expect(getComputedStyle(list).animationDuration).toBe('0s')
    for (const row of list.querySelectorAll('button')) expect(parseFloat(getComputedStyle(row).animationDelay)).toBe(0)
  })

  it.each([
    [1280, 800],
    [390, 844],
  ])('is there at once for someone who asks for less motion, %i wide', async (width, height) => {
    await reduced()
    await page.viewport(width, height)
    onTestFinished(() => page.viewport(1280, 800))
    const list = await opened()
    expect(getComputedStyle(list).animationDuration).toBe('0.001s')
    for (const row of list.querySelectorAll('button')) expect(parseFloat(getComputedStyle(row).animationDelay)).toBe(0)
  })
})

describe('the submission tracker’s button (Docs/scope-1.21.0.md, 18 December)', () => {
  const center = (rect: DOMRect) => [rect.left + rect.width / 2, rect.top + rect.height / 2]

  it('sits after To-dos, says how many are due a follow-up, and is marked Plus only without Plus and nothing kept', () => {
    const { rerender } = render(<BarFeatures open todos={todos()} submissions={sent()} onOpenFeatures={vi.fn()} />)
    const names = () => screen.getAllByRole('button').map((one) => one.getAttribute('aria-label'))
    expect(names()).toEqual(['To-dos', 'Submissions'])
    expect(part('[data-trail]')).toBeNull()
    rerender(<BarFeatures open todos={todos()} submissions={sent({ due: 2, kept: 3 })} onOpenFeatures={vi.fn()} />)
    expect(names()).toEqual(['To-dos', 'Submissions, 2 to follow up'])
    // Flown back in, turned toward you, its path behind it, and the count.
    expect(part('[data-trail]')).not.toBeNull()
    expect(part('[data-count]').textContent).toBe('2')
    rerender(<BarFeatures open todos={todos()} submissions={sent({ plus: true })} onOpenFeatures={vi.fn()} />)
    expect(names()).toEqual(['To-dos', 'Submissions, Plus'])
    expect(button('Submissions, Plus').textContent).toBe('Plus')
  })

  it('folds with two others into the features list, which says what’s due; the dot for a follow-up too', async () => {
    const onOpen = vi.fn()
    render(<BarFeatures open todos={todos(0)} submissions={sent({ due: 1, kept: 2, onOpen })} stamps={stamps()} onOpenFeatures={vi.fn()} />)
    expect(screen.queryByRole('button', { name: /^Submissions/ })).toBeNull()
    expect(button(/^Features/).getAttribute('aria-label')).toBe('Features, 1 to follow up')
    expect(button(/^Features/).querySelector('[data-dot]')).not.toBeNull()
    fireEvent.click(button(/^Features/))
    const list = await screen.findByRole('dialog', { name: 'Your features' })
    const rows = [...list.querySelectorAll('button')].map((row) => row.getAttribute('aria-label'))
    expect(rows.slice(0, 2)).toEqual(['To-dos', 'Submissions, 1 to follow up'])
    fireEvent.click(screen.getByRole('button', { name: 'Submissions, 1 to follow up' }))
    expect(onOpen).toHaveBeenCalledWith()
  })

  it('says both on the features button, a to-do and a follow-up due', () => {
    render(<BarFeatures open todos={todos(2)} submissions={sent({ due: 1 })} stamps={stamps()} onOpenFeatures={vi.fn()} />)
    expect(button(/^Features/).getAttribute('aria-label')).toBe('Features, 2 to-dos due, 1 to follow up')
  })

  it('lifts and leans forward under a Mac’s pointer, or as a finger presses', () => {
    render(<BarFeatures open submissions={sent()} onOpenFeatures={vi.fn()} />)
    mouse(button('Submissions'))
    expect(moving(part('[data-plane]'))).toHaveLength(1)
    document.getAnimations().forEach((animation) => animation.cancel())
    finger(button('Submissions'))
    expect(moving(part('[data-plane]'))).toHaveLength(1)
  })

  it('flies back in on a follow-up’s day, its path drawn in and the count after it', () => {
    const { rerender } = render(<BarFeatures open submissions={sent({ due: 0, kept: 2 })} onOpenFeatures={vi.fn()} />)
    rerender(<BarFeatures open submissions={sent({ due: 1, kept: 2 })} onOpenFeatures={vi.fn()} />)
    for (const name of ['plane', 'trail', 'count']) expect(moving(part(`[data-${name}]`))).toHaveLength(1)
  })

  it('loops the loop as one is accepted', () => {
    const { rerender } = render(<BarFeatures open submissions={sent({ kept: 2 })} onOpenFeatures={vi.fn()} />)
    rerender(<BarFeatures open submissions={sent({ kept: 2, accepted: 1 })} onOpenFeatures={vi.fn()} />)
    expect(moving(part('[data-loop]'))).toHaveLength(1)
  })

  it('flies a small plane in as one is recorded, once the bar is seen; it lands in the number, and the button bumps', async () => {
    const { rerender } = render(
      <>
        <BarFeatures open submissions={sent({ due: 1, kept: 2 })} onOpenFeatures={vi.fn()} />
        <Over />
      </>,
    )
    rerender(
      <>
        <BarFeatures open submissions={sent({ due: 1, kept: 3 })} onOpenFeatures={vi.fn()} />
        <Over />
      </>,
    )
    // Not over the screen it was recorded on.
    expect(moving(part('[data-flyer]'))).toHaveLength(0)
    rerender(<BarFeatures open submissions={sent({ due: 1, kept: 3 })} onOpenFeatures={vi.fn()} />)
    const flyer = part('[data-flyer]')
    expect(moving(flyer)).toHaveLength(2)
    expect(button(/^Submissions/).getAnimations()).toHaveLength(1)
    // Where it ends: in the count.
    const [way] = flyer.getAnimations()
    way.pause()
    way.currentTime = 1659.9
    const [x, y] = center(flyer.getBoundingClientRect())
    const [cx, cy] = center(part('[data-count]').getBoundingClientRect())
    expect(Math.abs(x - cx)).toBeLessThan(1)
    expect(Math.abs(y - cy)).toBeLessThan(1)
  })

  it('lands on the plane as one is recorded on the screen it opened, though the plane is gliding back in as it comes', () => {
    const { rerender } = render(<BarFeatures open submissions={sent({ kept: 2 })} onOpenFeatures={vi.fn()} />)
    fireEvent.click(button('Submissions'))
    for (const kept of [2, 3])
      rerender(
        <>
          <BarFeatures open submissions={sent({ kept })} onOpenFeatures={vi.fn()} />
          <Over />
        </>,
      )
    rerender(<BarFeatures open submissions={sent({ kept: 3 })} onOpenFeatures={vi.fn()} />)
    const flyer = part('[data-flyer]')
    const [way] = flyer.getAnimations()
    way.pause()
    way.currentTime = 1659.9
    const [x, y] = center(flyer.getBoundingClientRect())
    const [px, py] = center(button('Submissions').querySelector('svg')!.getBoundingClientRect())
    expect(Math.abs(x - px)).toBeLessThan(1)
    expect(Math.abs(y - py)).toBeLessThan(1)
  })

  it('on a phone, takes off as it’s tapped, the screen grown from where it was; stays away while it’s up, and glides back in as it goes', async () => {
    await onPhone()
    const onOpen = vi.fn()
    const { rerender } = render(<BarFeatures open submissions={sent({ onOpen })} onOpenFeatures={vi.fn()} />)
    fireEvent.click(button('Submissions'))
    const [x, y] = center(button('Submissions').getBoundingClientRect())
    expect(onOpen).toHaveBeenCalledWith({ x, y })
    const [away] = part('[data-icon]').getAnimations()
    expect(away.playState).toBe('running')
    rerender(
      <>
        <BarFeatures open submissions={sent({ onOpen })} onOpenFeatures={vi.fn()} />
        <Over />
      </>,
    )
    act(() => away.finish())
    // Gone, and staying gone.
    expect(away.playState).toBe('finished')
    expect(getComputedStyle(part('[data-icon]')).opacity).toBe('0')
    rerender(<BarFeatures open submissions={sent({ onOpen })} onOpenFeatures={vi.fn()} />)
    expect(away.playState).toBe('idle')
    const [back] = part('[data-icon]').getAnimations()
    expect(back.playState).toBe('running')
    expect((back.effect as KeyframeEffect).getKeyframes()[0].transform).toContain('translate(-30px')
  })

  it('on a wider screen, stays in the bar as it’s tapped: beside a window, a gap showed (the owner’s word on build 83)', () => {
    const onOpen = vi.fn()
    render(<BarFeatures open submissions={sent({ onOpen })} onOpenFeatures={vi.fn()} />)
    fireEvent.click(button('Submissions'))
    const [x, y] = center(button('Submissions').getBoundingClientRect())
    expect(onOpen).toHaveBeenCalledWith({ x, y })
    expect(part('[data-icon]').getAnimations()).toHaveLength(0)
  })

  it('on a phone, comes straight back if nothing came up', async () => {
    await onPhone()
    render(<BarFeatures open submissions={sent()} onOpenFeatures={vi.fn()} />)
    fireEvent.click(button('Submissions'))
    const [away] = part('[data-icon]').getAnimations()
    await act(async () => {
      away.finish()
      await away.finished
    })
    expect(part('[data-icon]').getAnimations()).toHaveLength(0)
    expect(getComputedStyle(part('[data-icon]')).opacity).toBe('1')
  })

  it('plays nothing with Motion off, and still opens', () => {
    still()
    const onOpen = vi.fn()
    const { rerender } = render(<BarFeatures open submissions={sent({ onOpen })} onOpenFeatures={vi.fn()} />)
    rerender(<BarFeatures open submissions={sent({ due: 1, kept: 1, accepted: 1, onOpen })} onOpenFeatures={vi.fn()} />)
    mouse(button(/^Submissions/))
    fireEvent.click(button(/^Submissions/))
    expect(onOpen).toHaveBeenCalledTimes(1)
    expect(button(/^Submissions/).getAnimations({ subtree: true })).toHaveLength(0)
  })
})


describe('To-dos’ button (Docs/scope-1.21.0.md, 18 December)', () => {
  const center = (rect: DOMRect) => [rect.left + rect.width / 2, rect.top + rect.height / 2]
  const ROUND = 2 * Math.PI * 8.5
  const ring = () => Number(part('[data-ring]').getAttribute('stroke-dashoffset'))

  it('is round as far as the day has come, says how many are left, and once all are done is filled, its number gone', () => {
    const { rerender } = render(<BarFeatures open todos={todos(3, 1)} onOpenFeatures={vi.fn()} />)
    expect(button(/^To-dos/).getAttribute('aria-label')).toBe('To-dos, 3 due, 1 of 4 done')
    expect(ring()).toBeCloseTo(ROUND * 0.75)
    expect(part('[data-total]').textContent).toBe('3')
    rerender(<BarFeatures open todos={todos(0, 4)} onOpenFeatures={vi.fn()} />)
    expect(button(/^To-dos/).getAttribute('aria-label')).toBe('To-dos, all done for today')
    expect(ring()).toBe(0)
    expect(part('[data-ink]')).not.toBeNull()
    expect(document.querySelector('[data-total]')).toBeNull()
    // Nothing for today: the circle whole, as it was.
    rerender(<BarFeatures open todos={todos(0, 0)} onOpenFeatures={vi.fn()} />)
    expect(button(/^To-dos/).getAttribute('aria-label')).toBe('To-dos')
    expect(ring()).toBe(0)
    expect(document.querySelector('[data-ink]')).toBeNull()
  })

  it('moves its ring on a step as one is ticked, draws the tick again and counts down', () => {
    const { rerender } = render(<BarFeatures open todos={todos(3, 1)} onOpenFeatures={vi.fn()} />)
    rerender(<BarFeatures open todos={todos(2, 2)} onOpenFeatures={vi.fn()} />)
    const [step] = part('[data-ring]').getAnimations()
    const [from, to] = (step.effect as KeyframeEffect).getKeyframes()
    expect(Number(from.strokeDashoffset)).toBeCloseTo(ROUND * 0.75)
    expect(Number(to.strokeDashoffset)).toBeCloseTo(ROUND * 0.5)
    expect(moving(part('[data-tick]'))).toHaveLength(1)
    expect(part('[data-was]').textContent).toBe('3')
    expect(part('[data-total]').getAnimations()).toHaveLength(1)
  })

  it('closes its ring as the last is ticked: the circle fills with ink, drops fly out and the number goes', () => {
    const { rerender } = render(<BarFeatures open todos={todos(1, 3)} onOpenFeatures={vi.fn()} />)
    rerender(<BarFeatures open todos={todos(0, 4)} onOpenFeatures={vi.fn()} />)
    expect(part('[data-ink]').getAnimations()).toHaveLength(1)
    expect(document.querySelectorAll('[data-drop]')).toHaveLength(6)
    for (const drop of document.querySelectorAll('[data-drop]')) expect(drop.getAnimations()).toHaveLength(1)
    expect(part('[data-was]').textContent).toBe('1')
    expect(part('[data-was]').getAnimations()).toHaveLength(1)
  })

  it('hops a small circle in as one comes for today, under its circle without touching it, into the number', () => {
    const { rerender } = render(<BarFeatures open todos={todos(2)} onOpenFeatures={vi.fn()} />)
    rerender(<BarFeatures open todos={todos(3)} onOpenFeatures={vi.fn()} />)
    const flyer = part('[data-flyer]')
    expect(moving(flyer)).toHaveLength(2)
    const [way, size] = flyer.getAnimations({ subtree: true })
    const [cx, cy] = center(button(/^To-dos/).querySelector('svg')!.getBoundingClientRect())
    // The circle's outside edge: 9.4 of its 24 units, drawn at 18 points.
    const edge = (9.4 * 18) / 24
    for (let at = 0; at < 1660; at += 10) {
      way.pause()
      size.pause()
      way.currentTime = at
      size.currentTime = at
      const small = flyer.firstElementChild!.getBoundingClientRect()
      const [x, y] = center(small)
      if (Number(getComputedStyle(flyer.firstElementChild!).opacity) > 0) expect(Math.hypot(x - cx, y - cy)).toBeGreaterThan(edge + small.width / 2)
    }
    way.currentTime = 1659.9
    const [x, y] = center(flyer.getBoundingClientRect())
    // Where the number settles, not where it's turning over from.
    part('[data-total]').getAnimations().forEach((animation) => animation.cancel())
    const [tx, ty] = center(part('[data-total]').getBoundingClientRect())
    expect(Math.abs(x - tx)).toBeLessThan(1)
    expect(Math.abs(y - ty)).toBeLessThan(1)
    expect(part('[data-was]').textContent).toBe('2')
  })

  it('plays one moment for what changed while it was covered, from the ring and number last seen (the review of 19 December)', () => {
    const covered = (count: number, done: number) => (
      <>
        <BarFeatures open todos={todos(count, done)} onOpenFeatures={vi.fn()} />
        <Over />
      </>
    )
    // One added for today and one ticked: the ring on from where it was, the number as it was.
    const { rerender } = render(<BarFeatures open todos={todos(3, 1)} onOpenFeatures={vi.fn()} />)
    rerender(covered(4, 1))
    rerender(covered(3, 2))
    rerender(<BarFeatures open todos={todos(3, 2)} onOpenFeatures={vi.fn()} />)
    const [step] = part('[data-ring]').getAnimations()
    const [from, to] = (step.effect as KeyframeEffect).getKeyframes()
    expect(Number(from.strokeDashoffset)).toBeCloseTo(ROUND * 0.75)
    expect(Number(to.strokeDashoffset)).toBeCloseTo(ROUND * 0.6)
    expect(moving(part('[data-flyer]'))).toHaveLength(0)
    expect(part('[data-was]').getAnimations()).toHaveLength(0)
    document.getAnimations().forEach((animation) => animation.cancel())
    cleanup()
    // Two added and one ticked: the number turns over once, from the one seen.
    const again = render(<BarFeatures open todos={todos(3, 1)} onOpenFeatures={vi.fn()} />)
    again.rerender(covered(5, 1))
    again.rerender(covered(4, 2))
    again.rerender(<BarFeatures open todos={todos(4, 2)} onOpenFeatures={vi.fn()} />)
    expect(part('[data-was]').textContent).toBe('3')
    expect(part('[data-was]').getAnimations()).toHaveLength(1)
    expect(moving(part('[data-flyer]'))).toHaveLength(0)
  })

  it('plays nothing as one is unticked, nothing having come', () => {
    const { rerender } = render(<BarFeatures open todos={todos(2, 2)} onOpenFeatures={vi.fn()} />)
    rerender(<BarFeatures open todos={todos(3, 1)} onOpenFeatures={vi.fn()} />)
    expect(button(/^To-dos/).getAnimations({ subtree: true })).toHaveLength(0)
  })

  it('keeps the last number’s room while it goes, the day all done', () => {
    const { rerender } = render(<BarFeatures open todos={todos(1, 3)} onOpenFeatures={vi.fn()} />)
    const wide = button(/^To-dos/).getBoundingClientRect().width
    rerender(<BarFeatures open todos={todos(0, 4)} onOpenFeatures={vi.fn()} />)
    expect(button(/^To-dos/).getBoundingClientRect().width).toBe(wide)
    act(() => part('[data-was]').getAnimations().forEach((animation) => animation.finish()))
    return expect.poll(() => button(/^To-dos/).getBoundingClientRect().width).toBeLessThan(wide)
  })

  it('nods and draws its tick again under a Mac’s pointer, or as a finger presses', () => {
    render(<BarFeatures open todos={todos(1)} onOpenFeatures={vi.fn()} />)
    mouse(button(/^To-dos/))
    expect(part('[data-circle]').getAnimations()).toHaveLength(1)
    expect(part('[data-tick]').getAnimations()).toHaveLength(1)
    document.getAnimations().forEach((animation) => animation.cancel())
    finger(button(/^To-dos/))
    expect(part('[data-circle]').getAnimations()).toHaveLength(1)
  })

  it('on a wider screen, stays in the bar as it’s tapped, To-dos grown from it (the owner’s word on build 83)', () => {
    const onOpen = vi.fn()
    render(<BarFeatures open todos={{ count: 1, done: 0, onOpen }} onOpenFeatures={vi.fn()} />)
    fireEvent.click(button(/^To-dos/))
    const [x, y] = center(button(/^To-dos/).querySelector('svg')!.getBoundingClientRect())
    expect(onOpen).toHaveBeenCalledWith(undefined, { x, y })
    expect(part('[data-circle]').getAnimations()).toHaveLength(0)
  })

  it('on a phone, opens out of its circle, To-dos grown from there; away while it’s up, back as it goes', async () => {
    await onPhone()
    const onOpen = vi.fn()
    const { rerender } = render(<BarFeatures open todos={{ count: 1, done: 0, onOpen }} onOpenFeatures={vi.fn()} />)
    fireEvent.click(button(/^To-dos/))
    const [x, y] = center(button(/^To-dos/).querySelector('svg')!.getBoundingClientRect())
    expect(onOpen).toHaveBeenCalledWith(undefined, { x, y })
    const [away] = part('[data-circle]').getAnimations()
    rerender(
      <>
        <BarFeatures open todos={{ count: 1, done: 0, onOpen }} onOpenFeatures={vi.fn()} />
        <Over />
      </>,
    )
    act(() => away.finish())
    expect(getComputedStyle(part('[data-circle]')).opacity).toBe('0')
    rerender(<BarFeatures open todos={{ count: 1, done: 0, onOpen }} onOpenFeatures={vi.fn()} />)
    expect(away.playState).toBe('idle')
    expect(moving(part('[data-circle]'))).toHaveLength(1)
  })

  it('shows its ring in the features list as in the bar', async () => {
    render(<BarFeatures open todos={todos(3, 1)} submissions={sent()} stamps={stamps()} onOpenFeatures={vi.fn()} />)
    fireEvent.click(button(/^Features/))
    const list = await screen.findByRole('dialog', { name: 'Your features' })
    expect(Number(list.querySelector('[data-ring]')!.getAttribute('stroke-dashoffset'))).toBeCloseTo(ROUND * 0.75)
  })

  it('plays nothing with Motion off, and still opens', () => {
    still()
    const onOpen = vi.fn()
    const { rerender } = render(<BarFeatures open todos={{ count: 2, done: 0, onOpen }} onOpenFeatures={vi.fn()} />)
    rerender(<BarFeatures open todos={{ count: 3, done: 0, onOpen }} onOpenFeatures={vi.fn()} />)
    rerender(<BarFeatures open todos={{ count: 2, done: 1, onOpen }} onOpenFeatures={vi.fn()} />)
    rerender(<BarFeatures open todos={{ count: 0, done: 3, onOpen }} onOpenFeatures={vi.fn()} />)
    mouse(button(/^To-dos/))
    fireEvent.click(button(/^To-dos/))
    expect(onOpen).toHaveBeenCalledTimes(1)
    expect(button(/^To-dos/).getAnimations({ subtree: true })).toHaveLength(0)
  })
})

/** Every one with a button, folded into the list. */
const folded = () => <BarFeatures open todos={todos(3, 1)} submissions={sent({ due: 1 })} groups={groups(2)} stamps={stamps()} onOpenFeatures={vi.fn()} />
/** Each row of the list, with the parts of its icon that move. */
const ROWS: [RegExp, string[]][] = [
  [/^To-dos/, ['[data-circle]', '[data-tick]']],
  [/^Submissions/, ['[data-plane]']],
  [/^Writing groups/, ['[data-writer]', '[data-friend]', '[data-page]']],
  [/^Stampbook/, ['[data-stamp]']],
  [/^Market/, ['[data-coin]']],
]

describe('the features list’s icons (asked for on 24 December: folded, they had no moment)', () => {
  it('play as they do in the bar, a Mac’s pointer over any of the row, and the others stay still', async () => {
    render(folded())
    fireEvent.click(button(/^Features/))
    await screen.findByRole('dialog', { name: 'Your features' })
    expect(document.getAnimations().filter((animation) => !(animation instanceof CSSAnimation))).toHaveLength(0)
    for (const [name, parts] of ROWS) {
      mouse(button(name))
      for (const one of parts) expect(button(name).querySelector(one)!.getAnimations(), `${name} ${one}`).toHaveLength(1)
      for (const [other] of ROWS) if (other !== name) expect(moving(button(other)), `${other} with the pointer over ${name}`).toHaveLength(0)
      document.getAnimations().forEach((animation) => animation.cancel())
    }
  })

  it('play once on a phone as the list comes up, one after another, and again as a finger presses, the rows still rising', async () => {
    await onPhone()
    render(folded())
    fireEvent.click(button(/^Features/))
    await screen.findByRole('dialog', { name: 'Your features' })
    const starts = ROWS.map(([name, parts]) => {
      const [moment] = button(name).querySelector(parts[0])!.getAnimations()
      return moment.effect!.getTiming().delay!
    })
    expect(starts).toEqual([...new Set(starts)].sort((a, b) => a - b))
    button(/^Submissions/).querySelector('[data-plane]')!.getAnimations().forEach((animation) => animation.cancel())
    finger(button(/^Submissions/))
    expect(button(/^Submissions/).querySelector('[data-plane]')!.getAnimations()).toHaveLength(1)
  })

  it('stay still with Motion off', async () => {
    still()
    await onPhone()
    render(folded())
    fireEvent.click(button(/^Features/))
    await screen.findByRole('dialog', { name: 'Your features' })
    for (const [name] of ROWS) {
      mouse(button(name))
      finger(button(name))
      expect(moving(button(name)), String(name)).toHaveLength(0)
    }
  })
})

describe('Writing groups’ button (24 December)', () => {
  const figures = () => ['[data-writer]', '[data-friend]', '[data-page]'].map((one) => moving(part(one)).length)

  it('sits after Submissions, and opens the groups', () => {
    const has = groups(1)
    render(<BarFeatures open submissions={sent()} groups={has} onOpenFeatures={vi.fn()} />)
    expect(screen.getAllByRole('button').map((one) => one.getAttribute('aria-label'))).toEqual(['Submissions', 'Writing groups'])
    fireEvent.click(button('Writing groups'))
    expect(has.onOpen).toHaveBeenCalledOnce()
  })

  it('folds with two others into the features list, which says how many groups there are', async () => {
    const has = groups(2)
    const { rerender } = render(<BarFeatures open stamps={stamps()} groups={has} onOpenFeatures={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Writing groups' })).toBeNull()
    fireEvent.click(button('Features'))
    fireEvent.click(await screen.findByRole('button', { name: 'Writing groups, 2 groups' }))
    expect(has.onOpen).toHaveBeenCalledOnce()
    for (const [count, name] of [[1, 'Writing groups, 1 group'], [0, 'Writing groups'], [null, 'Writing groups']] as const) {
      rerender(<BarFeatures open stamps={stamps()} groups={groups(count)} onOpenFeatures={vi.fn()} />)
      fireEvent.click(button('Features'))
      fireEvent.click(await screen.findByRole('button', { name }))
    }
  })

  it('passes a page from one to the other under a Mac’s pointer, or as a finger presses', () => {
    render(<BarFeatures open groups={groups()} onOpenFeatures={vi.fn()} />)
    mouse(button('Writing groups'))
    expect(figures()).toEqual([1, 1, 1])
    document.getAnimations().forEach((animation) => animation.cancel())
    finger(button('Writing groups'))
    expect(figures()).toEqual([1, 1, 1])
    // Not hurried as the finger lifts: the groups open under the bar, which stays in view.
    fireEvent.pointerUp(button('Writing groups'), { pointerType: 'touch' })
    expect(moving(button('Writing groups')).map((animation) => animation.playbackRate)).toEqual([1, 1, 1])
  })

  it('walks someone in as a group is made or joined, and not as those there already are read, or one is left', () => {
    const { rerender } = render(<BarFeatures open groups={groups(null)} onOpenFeatures={vi.fn()} />)
    const now = (count: number) => rerender(<BarFeatures open groups={groups(count)} onOpenFeatures={vi.fn()} />)
    now(2)
    expect(document.getAnimations()).toHaveLength(0)
    now(1)
    expect(document.getAnimations()).toHaveLength(0)
    now(2)
    // Walking in, then taking the page they're passed.
    expect(moving(part('[data-friend]'))).toHaveLength(2)
    expect(moving(part('[data-page]'))).toHaveLength(1)
  })

  it('plays nothing with Motion off, and still opens', () => {
    still()
    const has = groups(0)
    const { rerender } = render(<BarFeatures open groups={has} onOpenFeatures={vi.fn()} />)
    mouse(button('Writing groups'))
    rerender(<BarFeatures open groups={{ ...has, count: 1 }} onOpenFeatures={vi.fn()} />)
    expect(document.getAnimations()).toHaveLength(0)
    fireEvent.click(button('Writing groups'))
    expect(has.onOpen).toHaveBeenCalledOnce()
  })
})
