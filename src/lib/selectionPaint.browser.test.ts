import { afterEach, describe, expect, it } from 'vitest'
import '../index.css'
import { paintSelection } from './selectionPaint'

/**
 * The chosen words in the Mac app (lib/selectionPaint): the app draws a selection itself and paints nothing of
 * `::selection`, so the owner's pick of 30 November, the words inverted, showed in a browser only (the check of
 * 11 December). There the page keeps the selection as a highlight of its own as well, which the app does paint.
 * What the app paints was seen in the Mac app; here, that the highlight is where the selection is, and its colours.
 */

const changed = () => new Promise<void>((done) => document.addEventListener('selectionchange', () => done(), { once: true }))

function page() {
  document.body.innerHTML = '<div class="nib-editor"><p>The ferry left at dawn.</p><p>Nobody waved.</p></div><p id="outside">Not the writing.</p>'
  const [first, second] = Array.from(document.querySelectorAll('.nib-editor p')).map((p) => p.firstChild!)
  return { first, second, outside: document.getElementById('outside')!.firstChild! }
}

async function select(from: Node, start: number, to: Node, end: number) {
  const heard = changed()
  getSelection()!.setBaseAndExtent(from, start, to, end)
  await heard
}

const kept = () => [...(CSS.highlights.get('nib-selection') ?? [])] as AbstractRange[]

describe('the chosen words, kept as a highlight of the page’s own', () => {
  let stop = () => {}
  afterEach(() => {
    stop()
    getSelection()!.removeAllRanges()
  })

  it('is where the selection is in the writing, and goes as it does', async () => {
    const { first, second } = page()
    stop = paintSelection()
    expect(kept()).toEqual([])
    await select(first, 4, second, 6)
    const [range] = kept()
    expect([range.startContainer, range.startOffset, range.endContainer, range.endOffset]).toEqual([first, 4, second, 6])
    expect(String(range)).toBe('ferry left at dawn.Nobody')
    // Drawn on: the highlight follows.
    await select(first, 4, first, 9)
    expect(kept().map(String)).toEqual(['ferry'])
    // A caret is no selection.
    await select(first, 2, first, 2)
    expect(CSS.highlights.has('nib-selection')).toBe(false)
  })

  it('is nowhere but the writing: not words chosen elsewhere, nor a selection that runs out of it', async () => {
    const { first, outside } = page()
    stop = paintSelection()
    await select(outside, 0, outside, 3)
    expect(CSS.highlights.has('nib-selection')).toBe(false)
    await select(first, 4, outside, 3)
    expect(CSS.highlights.has('nib-selection')).toBe(false)
  })

  // An input method's words in the making: the app paints no selection in them, and nor does the page. The
  // independent check of the fix: a clause being converted would have shown inverted, if the Mac ever chose it.
  it('is put away while an input method composes, and back after', async () => {
    const { first } = page()
    stop = paintSelection()
    await select(first, 4, first, 9)
    const editor = document.querySelector('.nib-editor')!
    editor.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))
    expect(CSS.highlights.has('nib-selection')).toBe(false)
    await select(first, 4, first, 12)
    expect(CSS.highlights.has('nib-selection')).toBe(false)
    editor.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }))
    expect(kept().map(String)).toEqual(['ferry le'])
  })

  it('has what’s chosen already when it starts, and nothing once it stops', async () => {
    const { first } = page()
    await select(first, 0, first, 3)
    stop = paintSelection()
    expect(kept().map(String)).toEqual(['The'])
    stop()
    expect(CSS.highlights.has('nib-selection')).toBe(false)
    await select(first, 0, first, 9)
    expect(CSS.highlights.has('nib-selection')).toBe(false)
  })
})

describe('the highlight’s colours', () => {
  const style = (classes: string, inside = '<p>The lamp was lit at nine.</p>') => {
    document.body.innerHTML = `<div class="${classes}">${inside}</div>`
    const words = document.querySelector(`.${classes.split(' ')[0]} :is(p, span)`)!
    return { words, highlight: getComputedStyle(words, '::highlight(nib-selection)') }
  }
  const variable = (name: string) => {
    const probe = document.body.appendChild(document.createElement('i'))
    probe.style.color = `var(${name})`
    const colour = getComputedStyle(probe).color
    probe.remove()
    return colour
  }

  it('are the ink as the fill and the paper as the words, as a browser’s selection is', () => {
    const { highlight } = style('nib-editor')
    const [ink, paper] = [variable('--color-ink'), variable('--color-paper')]
    expect(ink).not.toBe(paper)
    expect([highlight.backgroundColor, highlight.color]).toEqual([ink, paper])
  })

  it('are none while the editor hides the selection, for a picture or a formula chosen whole', () => {
    const { words, highlight } = style('nib-editor ProseMirror-hideselection')
    expect([highlight.backgroundColor, highlight.color]).toEqual(['rgba(0, 0, 0, 0)', getComputedStyle(words).color])
  })

  it('leave a formula its ink and no fill: its lines are drawn in the ink, and went under one', () => {
    const { highlight } = style('nib-editor', '<p><span class="nib-math"><span>x</span></span></p>')
    const inner = getComputedStyle(document.querySelector('.nib-math span')!, '::highlight(nib-selection)')
    expect(highlight.backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
    expect([inner.backgroundColor, inner.color]).toEqual(['rgba(0, 0, 0, 0)', variable('--color-ink')])
  })
})
