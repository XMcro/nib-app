import { afterEach, describe, expect, it } from 'vitest'
import { markFrames } from './components/settingsMark'

/**
 * The mark a settings search leaves on the setting it found (components/Settings' reveal). It was drawn square inside
 * the row, so a card's round corners cut it off, and on a tick box's label, which has no room round what's in it, it
 * ran through the box (the owner's word, 12 December). jsdom lays nothing out, so it's measured here.
 */

function mount(html: string): HTMLElement {
  const host = document.createElement('div')
  host.style.cssText = 'width: 360px; padding: 20px'
  host.innerHTML = html
  document.body.append(host)
  return host
}

afterEach(() => document.body.replaceChildren())

const ROW = 'padding: 10px 16px; min-height: 48px'
const card = (rows: number) =>
  `<div style="overflow: hidden; border: 1px solid gray; border-radius: 12px">${Array.from({ length: rows }, (_, i) => `<div data-row="${i}" style="${ROW}${i ? '; border-top: 1px solid gray' : ''}">Row ${i}</div>`).join('')}</div>`

const row = (host: HTMLElement, at: number) => host.querySelector<HTMLElement>(`[data-row="${at}"]`)!
const first = (frames: Keyframe[]) => frames[0] as Record<string, string>

describe('the mark on a found setting', () => {
  it('takes the corners of the card a row is in, where it shares them', () => {
    const host = mount(card(3))
    expect(first(markFrames(row(host, 0))).borderRadius).toBe('11px 11px 0px 0px')
    expect(first(markFrames(row(host, 1))).borderRadius).toBe('0px')
    expect(first(markFrames(row(host, 2))).borderRadius).toBe('0px 0px 11px 11px')
    expect(first(markFrames(row(host, 0))).boxShadow).toContain('inset')
  })

  it('takes all four on a card of one row', () => {
    const host = mount(card(1))
    expect(first(markFrames(row(host, 0))).borderRadius).toBe('11px')
  })

  it('keeps a row’s own corners', () => {
    const host = mount(`<button data-row="0" style="${ROW}; border-radius: 12px; border: 1px solid gray">Toolbar buttons</button>`)
    expect(first(markFrames(row(host, 0))).borderRadius).toBe('12px')
    expect(first(markFrames(row(host, 0))).boxShadow).toContain('inset')
  })

  // A segment of Light, Dark and System, or a wallpaper's tile: no room at its sides, but corners of its own, which
  // the mark stays inside (the review of 12 December: drawn outside, it spilled over the next segment).
  it('stays inside a row with corners of its own, though it has no room at its sides', () => {
    const host = mount('<div style="display: flex; border: 1px solid gray; border-radius: 9px; padding: 2px"><button data-row="0" style="flex: 1; padding: 8px 0; border-radius: 7px">Light</button><button style="flex: 1; padding: 8px 0">Dark</button></div>')
    const frames = markFrames(row(host, 0))
    expect(first(frames).boxShadow).toContain('inset')
    expect(first(frames).borderRadius).toBe('7px')
  })

  // A tick box's label: drawn round it with room to spare, not through the box at its edge.
  it('goes round a row with no room of its own, outside it', () => {
    const host = mount('<label data-row="0" style="display: flex; gap: 8px; padding: 6px 0"><input type="checkbox" />Word count</label>')
    const frames = markFrames(row(host, 0))
    expect(first(frames).boxShadow).not.toContain('inset')
    expect(first(frames).boxShadow).toMatch(/0px 0px 0px \d+px .*0px 0px 0px \d+px/)
    expect(first(frames).borderRadius).not.toBe('0px')
    // And fades: nothing of it left at the end.
    expect((frames.at(-1) as Record<string, string>).boxShadow).not.toContain('accent')
  })
})
