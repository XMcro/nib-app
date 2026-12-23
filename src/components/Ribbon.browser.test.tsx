import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import type { Editor as TiptapEditor, JSONContent } from '@tiptap/react'
import '../index.css'
import { Editor } from '../editor/Editor'
import type { GoalControls } from '../editor/EditorStatus'
import { ALL_IDEAS, ANOTHER_IDEA, RIBBON_LABEL } from '../lib/ribbon'
import type { Pull } from '../lib/ribbonCloth'
import { applyTheme, NAMED } from '../lib/theme'

const still = vi.hoisted(() => ({ on: false }))
vi.mock('../lib/motion', () => ({ motion: () => (still.on ? 0 : 1) }))
// The device's hold and movement (lib/deviceMotion), as this test gives it, and who's watching it.
const sensor = vi.hoisted(() => ({ watching: new Set<(pull: Pull) => void>() }))
vi.mock('../lib/deviceMotion', () => ({
  watchMotion: (listener: (pull: Pull) => void) => {
    sensor.watching.add(listener)
    return () => void sensor.watching.delete(listener)
  },
}))

beforeEach(() => {
  localStorage.clear()
  still.on = false
})
afterEach(async () => {
  cleanup()
  document.body.replaceChildren()
  sensor.watching.clear()
  await page.viewport(414, 896)
})

const wait = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)))

/**
 * A new note opened. `wide`: laid out as App lays it, to 32 from the screen's right edge, where the 400 here leave
 * room. `covered`: under something that holds it out of reach, as App's library does (inert).
 */
async function opened({ ribbon = true, body, goals, wide = false, covered = false }: { ribbon?: boolean; body?: JSONContent; goals?: GoalControls; wide?: boolean; covered?: boolean } = {}) {
  let editor: TiptapEditor | null = null
  render(
    <div data-covered inert={covered}>
      <div data-scroll style={{ marginTop: 44, height: 600, padding: wide ? '0 32px' : undefined }}>
        <div style={{ width: wide ? undefined : 400 }}>
          <Editor kind="note" focus={false} onChange={() => {}} onEditor={(live) => (editor = live)} ribbon={ribbon} initialBody={body} goals={goals} />
        </div>
      </div>
    </div>,
  )
  await waitFor(() => expect(editor).not.toBeNull())
  return editor!
}

/** What a tap at (x, y), or in the middle of `element`, lands on. */
const under = (element: Element) => {
  const { left, top, width, height } = element.getBoundingClientRect()
  return document.elementFromPoint(left + width / 2, top + height / 2)
}
/** A finger or pen on the ribbon, as the browser gives it. */
const press = (button: Element, type: string, x: number, y: number) =>
  button.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, clientX: x, clientY: y }))
/** The ribbon's outline, as points on the screen. */
function outline(): [number, number][] {
  const svg = document.querySelector('svg.fixed')!
  const box = svg.getBoundingClientRect()
  const d = svg.querySelector('path[fill="var(--color-accent)"]')?.getAttribute('d') ?? ''
  return [...d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((match) => [box.left + Number(match[1]), box.top + Number(match[2])])
}

/** How far the ribbon hangs, by its outline's lowest point, in its box. */
function hanging(): number {
  const outline = document.querySelector('svg.fixed path[fill="var(--color-accent)"]')?.getAttribute('d') ?? ''
  const ys = [...outline.matchAll(/,(-?[\d.]+)/g)].map((match) => Number(match[1]))
  return ys.length ? Math.max(...ys) : 0
}
const idea = () => document.querySelector('.nib-ribbon-idea')?.textContent ?? null
const anIdea = (text: string | null) => ALL_IDEAS.some((one) => one.text === text)

describe('the ribbon on a new note', () => {
  it('comes down onto the page, under the top of the writing at the right of the text', async () => {
    await opened()
    expect(hanging()).toBeLessThan(1)
    await wait(1600)
    expect(hanging()).toBeGreaterThan(50)
    expect(hanging()).toBeLessThan(70)
    const box = document.querySelector('svg.fixed')!.getBoundingClientRect()
    const text = document.querySelector('.ProseMirror')!.getBoundingClientRect()
    expect(box.top).toBe(document.querySelector('[data-scroll]')!.getBoundingClientRect().top)
    expect(Math.abs(box.left + box.width / 2 - (text.right - 14))).toBeLessThanOrEqual(1)
    expect(screen.getByRole('button', { name: RIBBON_LABEL })).toBeTruthy()
  })

  it('tapped, goes up out of sight, and an idea slides in; tapped, the idea, another', async () => {
    await opened()
    await wait(1200)
    screen.getByRole('button', { name: RIBBON_LABEL }).click()
    await wait(1600)
    expect(hanging()).toBeLessThan(2)
    expect(screen.queryByRole('button', { name: RIBBON_LABEL })).toBeNull()
    const first = idea()
    expect(anIdea(first)).toBe(true)
    expect(document.querySelector('.nib-ribbon-idea')!.classList.contains('on')).toBe(true)
    screen.getByRole('button', { name: ANOTHER_IDEA }).click()
    await wait(600)
    expect(anIdea(idea())).toBe(true)
    expect(idea()).not.toBe(first)
  })

  it('pulled down far, goes up and brings out an idea; pulled a little, falls back', async () => {
    await opened()
    await wait(1200)
    const button = screen.getByRole('button', { name: RIBBON_LABEL })
    const at = button.getBoundingClientRect()
    const press = (type: string, y: number) =>
      button.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, clientX: at.left + at.width / 2, clientY: y }))
    press('pointerdown', at.top + 40)
    press('pointermove', at.top + 60)
    press('pointerup', at.top + 60)
    await wait(1500)
    expect(hanging()).toBeGreaterThan(50)
    expect(idea()).toBe('')
    press('pointerdown', at.top + 40)
    for (let y = 50; y <= 160; y += 10) press('pointermove', at.top + y)
    await wait(200)
    expect(hanging()).toBeGreaterThan(120)
    press('pointerup', at.top + 160)
    await wait(1400)
    expect(hanging()).toBeLessThan(2)
    expect(anIdea(idea())).toBe(true)
  })

  it('goes at the first letter, up as when tapped, and the idea with it if it’s out', async () => {
    const editor = await opened()
    await wait(1200)
    act(() => void editor.commands.insertContent('T'))
    await wait(1200)
    expect(document.querySelector('svg.fixed')).toBeNull()
    expect(screen.queryByRole('button', { name: RIBBON_LABEL })).toBeNull()
    cleanup()

    const next = await opened()
    await wait(1200)
    screen.getByRole('button', { name: RIBBON_LABEL }).click()
    await wait(1600)
    expect(idea()).not.toBe('')
    act(() => void next.commands.insertContent('T'))
    await wait(1200)
    expect(document.querySelector('.nib-ribbon-idea')).toBeNull()
    // Never written into the note.
    expect(next.getText()).toBe('T')
  })

  // The audit of 15 December (F6): gone at the first letter, it went on reading the whole note's words at every key.
  it('stops listening for the first letter once it has come', async () => {
    const editor = await opened()
    await screen.findByRole('button', { name: RIBBON_LABEL })
    const listening = () => (editor as unknown as { callbacks: Record<string, unknown[]> }).callbacks.update.length
    const before = listening()
    act(() => void editor.commands.insertContent('A'))
    expect(listening()).toBe(before - 1)
  })

  it('isn’t on a note with words in it already, or without being asked for', async () => {
    await opened({ body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Words' }] }] } })
    await wait(800)
    expect(document.querySelector('svg.fixed')).toBeNull()
    cleanup()
    await opened({ ribbon: false })
    await wait(800)
    expect(document.querySelector('svg.fixed')).toBeNull()
  })

  it('with less motion asked for, only fades: it hangs straight, and the idea is there at once', async () => {
    still.on = true
    await opened()
    await wait(600)
    expect(hanging()).toBeCloseTo(58, 0)
    const ribbon = document.querySelector<SVGGElement>('svg.fixed .nib-ribbon-fade')!
    expect(ribbon.style.opacity).toBe('1')
    screen.getByRole('button', { name: RIBBON_LABEL }).click()
    await wait(100)
    expect(ribbon.style.opacity).toBe('0')
    expect(hanging()).toBeCloseTo(58, 0)
    await wait(400)
    expect(anIdea(idea())).toBe(true)
    // In place at once, not slid in: Chrome gives 0.00px back as 0px.
    await waitFor(() => expect(document.querySelector<HTMLElement>('.nib-ribbon-idea')!.style.transform).toBe('translateX(0px)'))
  })
})

// The break test of 14 December, each by its number there.
describe('the ribbon, as it was broken', () => {
  // M2: the strip's Another idea lay over the lower half of the count's panel, and took the taps meant for it.
  it('lies under the count’s panel, which can all be read and pressed with an idea out', async () => {
    await page.viewport(1000, 800)
    const goals: GoalControls = { plus: false, sprint: null, sprintDone: null, onSetGoal() {}, onStartSprint() {}, onStopSprint() {}, onDismissSprint() {}, onPlus() {}, request: null }
    await opened({ goals })
    await wait(1200)
    screen.getByRole('button', { name: RIBBON_LABEL }).click()
    await wait(1600)
    await userEvent.click(screen.getByRole('button', { name: 'Empty' }))
    const panel = screen.getByText('Characters').closest('.nib-float')!
    const strip = document.querySelector<HTMLElement>('.nib-ribbon-idea')!.parentElement!
    // They do lie over each other here.
    expect(strip.getBoundingClientRect().top).toBeLessThan(panel.getBoundingClientRect().bottom)
    const deadlines = screen.getByRole('button', { name: /^Deadlines and sprints/ })
    expect(deadlines.contains(under(deadlines))).toBe(true)
    // Drawn over it too: with taps let into the strip, what's drawn on top there.
    strip.style.pointerEvents = 'auto'
    for (const row of [deadlines, screen.getByText('Characters')]) expect(panel.contains(under(row))).toBe(true)
  })

  // M3: past 5 points it was a pull, and the click after it was dropped; with less motion asked for, where it can't be
  // pulled, so was every tap that moved at all.
  it.each([6, 8])('opens for a tap that moves %i points on the way, as a finger’s does', async (by) => {
    await opened()
    await wait(1200)
    const button = screen.getByRole('button', { name: RIBBON_LABEL })
    const at = button.getBoundingClientRect()
    const x = at.left + at.width / 2
    press(button, 'pointerdown', x, at.top + 40)
    press(button, 'pointermove', x, at.top + 40 + by)
    press(button, 'pointerup', x, at.top + 40 + by)
    button.click()
    await wait(1600)
    expect(anIdea(idea())).toBe(true)
  })

  it('opens for a tap that moves, with less motion asked for, as it can’t be pulled then', async () => {
    still.on = true
    await opened()
    await wait(600)
    const button = screen.getByRole('button', { name: RIBBON_LABEL })
    const at = button.getBoundingClientRect()
    const x = at.left + at.width / 2
    press(button, 'pointerdown', x, at.top + 30)
    press(button, 'pointermove', x, at.top + 60)
    press(button, 'pointerup', x, at.top + 60)
    button.click()
    await wait(600)
    expect(anIdea(idea())).toBe(true)
  })

  // M4: under App's library it watched the device's movement all the same, and came down unseen.
  it('watches the device’s movement, and comes down, only while its note is on screen', async () => {
    await opened({ covered: true })
    await wait(1200)
    expect(sensor.watching.size).toBe(0)
    expect(hanging()).toBeLessThan(1)
    const cover = document.querySelector('[data-covered]')!
    cover.removeAttribute('inert')
    await expect.poll(() => sensor.watching.size).toBe(1)
    await wait(1200)
    expect(hanging()).toBeGreaterThan(50)
    cover.setAttribute('inert', '')
    await expect.poll(() => sensor.watching.size).toBe(0)
  })

  // L1: with less motion it's only faded out at its length, which came back when motion did.
  it('stays up when motion is let back in with an idea out', async () => {
    still.on = true
    await opened()
    await wait(600)
    screen.getByRole('button', { name: RIBBON_LABEL }).click()
    await wait(600)
    expect(anIdea(idea())).toBe(true)
    still.on = false
    screen.getByRole('button', { name: ANOTHER_IDEA }).click()
    await wait(600)
    expect(hanging()).toBeLessThan(2)
  })

  // L2: its button goes as the idea comes, and the keyboard's place with it, to the page.
  it('leaves the keyboard on Another idea, opened from the keyboard', async () => {
    await opened()
    await wait(1200)
    screen.getByRole('button', { name: RIBBON_LABEL }).focus()
    await userEvent.keyboard('{Enter}')
    await wait(1600)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: ANOTHER_IDEA }))
  })

  // L3: App asks for it only as a note opens, out of focus mode; Editor kept it through focus mode begun after.
  it('goes up when focus mode begins, with the idea if it’s out', async () => {
    const at = (focus: boolean) => (
      <div data-scroll style={{ marginTop: 44, height: 600 }}>
        <div style={{ width: 400 }}>
          <Editor kind="note" focus={focus} onChange={() => {}} ribbon />
        </div>
      </div>
    )
    const { rerender } = render(at(false))
    await wait(1200)
    screen.getByRole('button', { name: RIBBON_LABEL }).click()
    await wait(1600)
    expect(anIdea(idea())).toBe(true)
    rerender(at(true))
    await wait(1200)
    expect(document.querySelector('svg.fixed')).toBeNull()
    expect(document.querySelector('.nib-ribbon-idea')).toBeNull()
  })

  // L4: the paper's colour on the plain accent read at 3.1 to 4.5:1 in five themes.
  it('says its idea in the paper’s colour on a shade of the accent that reads, at 4.5:1 or more in every theme', async () => {
    await opened()
    await wait(1200)
    const words = document.querySelector('.nib-ribbon-idea')!
    const strip = words.parentElement!.querySelector('svg path')!
    const luminance = (color: string) => {
      const [r, g, b] = color.match(/\d+(\.\d+)?/g)!.slice(0, 3).map((v) => {
        const c = Number(v) / 255
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    try {
      for (const theme of ['light', 'dark', ...NAMED.map((one) => one.id)] as const) {
        applyTheme(theme)
        const [hi, lo] = [luminance(getComputedStyle(words).color), luminance(getComputedStyle(strip).fill)].sort((a, b) => b - a)
        expect((hi + 0.05) / (lo + 0.05), theme).toBeGreaterThanOrEqual(4.5)
      }
    } finally {
      applyTheme('light')
    }
  })

  // L6: on a phone on its side its end went 9 past the screen's edge, and turned further, up over the top, out of
  // sight; and where it lay then, its button wasn't.
  it('keeps on the screen when the phone is turned on its side and further, and is tapped where it lies', async () => {
    await page.viewport(390, 844)
    await opened({ wide: true })
    await wait(1200)
    const box = document.querySelector('svg.fixed')!.getBoundingClientRect()
    const pin = [box.left + box.width / 2, box.top]
    for (const degrees of [90, 110]) {
      const a = (degrees * Math.PI) / 180
      sensor.watching.forEach((listener) => listener({ gx: Math.sin(a), gy: Math.cos(a), jx: 0, jy: 0 }))
      await wait(3000)
      const points = outline()
      expect(Math.max(...points.map(([x]) => x)), `${degrees}°`).toBeLessThanOrEqual(innerWidth)
      expect(Math.min(...points.map(([, y]) => y)), `${degrees}°`).toBeGreaterThanOrEqual(box.top)
      // It did lie over to the side.
      const far = points.reduce((most, one) => (Math.hypot(one[0] - pin[0], one[1] - pin[1]) > Math.hypot(most[0] - pin[0], most[1] - pin[1]) ? one : most))
      expect(far[0] - pin[0], `${degrees}°`).toBeGreaterThan(30)
      // Its end, a little in, is its button's.
      const d = Math.hypot(far[0] - pin[0], far[1] - pin[1])
      const end = document.elementFromPoint(far[0] - ((far[0] - pin[0]) / d) * 4, far[1] - ((far[1] - pin[1]) / d) * 4)
      expect(end, `${degrees}°`).toBe(screen.getByRole('button', { name: RIBBON_LABEL }))
    }
  })

  // L7: an idea swapped in as the first letter came was kept as seen, and never shown.
  it('keeps an idea as seen only once it’s been shown', async () => {
    const editor = await opened()
    await wait(1200)
    screen.getByRole('button', { name: RIBBON_LABEL }).click()
    await wait(1600)
    const seen = () => (JSON.parse(localStorage.getItem('nib-ribbon-seen') ?? '[]') as string[]).length
    expect(seen()).toBe(1)
    screen.getByRole('button', { name: ANOTHER_IDEA }).click()
    await wait(20)
    act(() => void editor.commands.insertContent('T'))
    await wait(1200)
    expect(seen()).toBe(1)
  })

  // L8: a pull called off left it taking the next click for a pull's, as Enter, Space and VoiceOver give one.
  it('takes a click with no press, after a pull called off; and still not the click a pull let go gives', async () => {
    await opened()
    await wait(1200)
    const button = screen.getByRole('button', { name: RIBBON_LABEL })
    const at = button.getBoundingClientRect()
    const x = at.left + at.width / 2
    press(button, 'pointerdown', x, at.top + 40)
    press(button, 'pointermove', x, at.top + 70)
    press(button, 'pointerup', x, at.top + 70)
    button.click()
    await wait(1500)
    expect(idea()).toBe('')
    expect(hanging()).toBeGreaterThan(50)

    press(button, 'pointerdown', x, at.top + 40)
    press(button, 'pointermove', x, at.top + 70)
    press(button, 'pointercancel', x, at.top + 70)
    await wait(100)
    button.click()
    await wait(1600)
    expect(anIdea(idea())).toBe(true)
  })
})
