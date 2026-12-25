import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { cleanup, render } from '@testing-library/react'
import { Switch } from './components/SettingsParts'
import { Goals } from './components/Goals'
import { CountsAsk } from './components/TellUs'
import { CALLOUT_KINDS } from './lib/callouts'
import { applyTheme, NAMED } from './lib/theme'
import './index.css'

/**
 * Every named theme has its colours in index.css, and they read: the text on
 * its paper at 7:1 or more, the muted text at 4.5:1. Measured from the
 * computed styles, so a misspelt selector or a missing block fails here.
 */

const rgb = (color: string) => color.match(/\d+(\.\d+)?/g)!.slice(0, 3).map(Number)
const luminance = (color: string) => {
  const [r, g, b] = rgb(color).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

function colours() {
  const probe = (cls: string) => {
    const element = document.createElement('div')
    element.className = cls
    document.body.append(element)
    return element
  }
  const paper = getComputedStyle(probe('bg-paper')).backgroundColor
  const ink = getComputedStyle(probe('text-ink')).color
  const muted = getComputedStyle(probe('text-muted')).color
  return { paper, ink, muted }
}

// The tag index.html has, that a theme paints the window's chrome through.
beforeAll(() => {
  const tag = document.createElement('meta')
  tag.name = 'theme-color'
  document.head.append(tag)
})

afterEach(() => {
  cleanup()
  document.body.replaceChildren()
  applyTheme('light')
})

/** A colour as it lands on the paper under it: computed ones can be color(), with alpha, which rgb() above can't read. */
function painted(color: string, under: string) {
  const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  context.fillStyle = under
  context.fillRect(0, 0, 1, 1)
  context.fillStyle = color
  context.fillRect(0, 0, 1, 1)
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data
  return `rgb(${r}, ${g}, ${b})`
}

describe('callouts', () => {
  const THEMES = ['light', 'dark', ...NAMED.map((one) => one.id), 'custom'] as const
  it.each(THEMES)('all eight read on %s: the words on the box, and its icon and rule', (theme) => {
    applyTheme(theme)
    const { paper, ink } = colours()
    for (const kind of CALLOUT_KINDS) {
      const box = document.body.appendChild(document.createElement('div'))
      box.className = 'nib-callout'
      box.dataset.callout = kind
      const style = getComputedStyle(box)
      const behind = painted(style.backgroundColor, paper)
      expect(behind, kind).not.toBe(paper)
      expect(contrast(ink, behind), `${kind}: words`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(painted(style.borderInlineStartColor, behind), behind), `${kind}: icon`).toBeGreaterThanOrEqual(3)
    }
  })

  it('are told apart by colour on every theme', () => {
    for (const theme of THEMES.filter((one) => one !== 'custom')) {
      applyTheme(theme)
      const colors = CALLOUT_KINDS.map((kind) => {
        const box = document.body.appendChild(document.createElement('div'))
        box.className = 'nib-callout'
        box.dataset.callout = kind
        return getComputedStyle(box).borderInlineStartColor
      })
      expect(new Set(colors).size, theme).toBe(8)
    }
  })
})

/**
 * Selected words in the writing (the owner's decision of 30 November): the ink
 * as the fill, the paper as the words. The tint before was 1.2:1 against the
 * paper in every theme. Read as the browser has it, the selection's own style.
 */
describe('the selection in the writing', () => {
  const selected = (classes = 'nib-editor') => {
    const editor = document.body.appendChild(document.createElement('div'))
    editor.className = classes
    const words = editor.appendChild(document.createElement('p'))
    words.textContent = 'The lamp was lit at nine.'
    return getComputedStyle(words, '::selection')
  }

  it.each(['light', 'dark', ...NAMED.map((one) => one.id), 'custom'] as const)('reads on %s: its words on its fill, and the fill on the paper', (theme) => {
    applyTheme(theme)
    const { paper } = colours()
    const style = selected()
    const fill = painted(style.backgroundColor, paper)
    const words = painted(style.color, fill)
    // A theme of one's own holds its text to 4.5:1 (lib/ownTheme OWN_MIN); the named ones to 7.
    expect(contrast(words, fill), 'words').toBeGreaterThanOrEqual(theme === 'custom' ? 4.5 : 7)
    expect(contrast(fill, paper), 'fill').toBeGreaterThanOrEqual(3)
  })

  // The check of the picks: WebKit lays the fill over a picture in the selection, and the ink at 99% left a black
  // box where the picture was (a drag across one, or ⌘A). A picture keeps the tint it had, and shows through.
  it('leaves a picture in the selection to be seen: the tint over it, not the ink', () => {
    const editor = document.body.appendChild(document.createElement('div'))
    editor.className = 'nib-editor'
    const picture = editor.appendChild(document.createElement('img'))
    expect(getComputedStyle(picture, '::selection').backgroundColor).toBe('rgba(74, 122, 140, 0.18)')
  })

  // ProseMirror hides the selection while a picture or a formula is chosen whole: the words stay as they were, not paper on paper.
  it('leaves the words their colour while the editor hides the selection', () => {
    const { ink } = colours()
    expect(painted(selected('nib-editor ProseMirror ProseMirror-hideselection').color, 'white')).toBe(painted(ink, 'white'))
  })
})

describe('the named themes', () => {
  it.each(NAMED.map((one) => [one.label, one] as const))('%s has its own colours, and they read', (_, one) => {
    applyTheme('light')
    const light = colours()
    applyTheme(one.id)
    expect(document.documentElement.dataset.theme).toBe(one.id)
    expect(document.documentElement.classList.contains('dark')).toBe(one.dark)
    const { paper, ink, muted } = colours()
    expect(paper).not.toBe(light.paper)
    expect(contrast(ink, paper)).toBeGreaterThanOrEqual(7)
    expect(contrast(muted, paper)).toBeGreaterThanOrEqual(4.5)
    expect(document.querySelector('meta[name="theme-color"]')!.getAttribute('content')).toBe(one.shell)
  })

  it('takes its colours off again for Light', () => {
    applyTheme('alien-pink')
    applyTheme('light')
    expect(document.documentElement.dataset.theme).toBeUndefined()
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })
})

/**
 * Off the paper (the audit of 2026-11-29): the muted words are on the
 * library's shell and on a chosen or hovered row too, and the accent is
 * words (a link, Done, ‹ Settings) on the paper and the shell. Each at 4.5:1.
 * And what shows a control is one, where nothing else does, at 3:1 against
 * the paper: a field's edge and an off switch's.
 */
describe('off the paper', () => {
  const THEMES = ['light', 'dark', ...NAMED.map((one) => one.id)] as const
  const probe = (cls: string, tag = 'div') => {
    const element = document.createElement(tag)
    element.className = cls
    document.body.append(element)
    return getComputedStyle(element)
  }

  it.each(THEMES)('%s: the muted words read on the shell, a chosen row and a hovered one', (theme) => {
    applyTheme(theme)
    const muted = probe('text-muted').color
    for (const ground of ['bg-paper', 'bg-shell', 'bg-item-active', 'bg-item-hover']) expect(contrast(muted, probe(ground).backgroundColor), ground).toBeGreaterThanOrEqual(4.5)
  })

  it.each(THEMES)('%s: the accent as words reads on the paper and the shell', (theme) => {
    applyTheme(theme)
    const words = probe('text-accent').color
    for (const ground of ['bg-paper', 'bg-shell']) expect(contrast(words, probe(ground).backgroundColor), ground).toBeGreaterThanOrEqual(4.5)
  })

  it.each(THEMES)('%s: a field’s edge shows on the paper and the shell', (theme) => {
    applyTheme(theme)
    const { paper } = colours()
    const edge = painted(probe('border border-line', 'input').borderTopColor, paper)
    for (const ground of ['bg-paper', 'bg-shell']) expect(contrast(edge, probe(ground).backgroundColor), ground).toBeGreaterThanOrEqual(3)
  })

  it.each(THEMES)('%s: an off switch’s edge shows on the paper', (theme) => {
    applyTheme(theme)
    const { paper } = colours()
    const { container } = render(createElement(Switch, { on: false, label: 'A switch', onClick: () => {} }))
    const shadow = getComputedStyle(container.querySelector('[role=switch]')!).boxShadow
    // The ring, of the shadows Tailwind lists: the one that isn't see-through.
    const ring = [...shadow.matchAll(/(rgba?\([^)]*\)|color\([^)]*\))[^,]*?inset/g)].map((one) => one[1]).find((color) => !/,\s*0\)$|\/\s*0\)$/.test(color))
    expect(ring, shadow).toBeDefined()
    expect(contrast(painted(ring!, paper), paper)).toBeGreaterThanOrEqual(3)
  })

  // Goals' daily reminder and invitations are switches of their own, a line's colour when off, and were left out (the close of 2026-11-30).
  it.each(THEMES)('%s: Goals’ two off switches’ edges show on the paper', (theme) => {
    applyTheme(theme)
    const { paper } = colours()
    const daily = { time: null, change: async () => {}, invitations: false, changeInvitations: async () => {} }
    const { container } = render(createElement(Goals, { goal: 0, onGoalChange: () => {}, daily, stamps: true, plus: false, onOpenBilling: () => {} }))
    const switches = [...container.querySelectorAll('[role=switch]')]
    expect(switches.map((one) => one.getAttribute('aria-label'))).toEqual(['Daily reminder', 'Invitations to write'])
    for (const one of switches) {
      const shadow = getComputedStyle(one).boxShadow
      const ring = [...shadow.matchAll(/(rgba?\([^)]*\)|color\([^)]*\))[^,]*?inset/g)].map((found) => found[1]).find((color) => !/,\s*0\)$|\/\s*0\)$/.test(color))
      expect(ring, `${one.getAttribute('aria-label')}: ${shadow}`).toBeDefined()
      expect(contrast(painted(ring!, paper), paper)).toBeGreaterThanOrEqual(3)
    }
  })

})

/**
 * The small sheets' words (components/SmallSheet), softer than the ink: found by the review of 19 December, at three
 * quarters of it Cream Soda's were 4.1:1 on its paper.
 */
describe('the small sheets', () => {
  it.each(['light', 'dark', ...NAMED.map((one) => one.id), 'custom'] as const)('%s: the words read on the sheet', (theme) => {
    applyTheme(theme)
    render(createElement(CountsAsk, { onAnswer: () => {}, onClose: () => {} }))
    const sheet = document.querySelector<HTMLElement>('[role="dialog"]')!
    const paper = getComputedStyle(sheet).backgroundColor
    const words = painted(getComputedStyle(sheet.querySelector('p')!).color, paper)
    expect(contrast(words, paper)).toBeGreaterThanOrEqual(4.5)
  })
})
