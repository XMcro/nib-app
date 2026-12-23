import { afterEach, describe, expect, it, vi } from 'vitest'
import { Editor } from '@tiptap/core'
import { DOMSerializer } from '@tiptap/pm/model'
import { DecorationSet } from '@tiptap/pm/view'
import { nibExtensions } from '../extensions'
import { toHtml } from '../../lib/documentExport'
import { checks, DEBOUNCE_MS, reasonAt, styleCheck, styleCheckKey, styleTaste, styleUnderlined, suggestions, withRules } from './plugin'
import { RULES } from './rules'

/**
 * The style check on a live editor. The underlines are drawn, never written:
 * the document, its HTML, an export and a copy are all exactly as before.
 */

const ALL = new Set(RULES.map((rule) => rule.id))
let editor: Editor | undefined

function mount(content: string) {
  const element = document.createElement('div')
  document.body.append(element)
  editor = new Editor({ element, extensions: nibExtensions(true), content })
  return editor
}

/** Until every changed paragraph has been checked. */
async function settled(target: Editor) {
  await new Promise((resolve) => setTimeout(resolve, DEBOUNCE_MS + 50))
  for (let i = 0; i < 200 && styleCheckKey.getState(target.state)?.dirty.length; i++) await new Promise((resolve) => setTimeout(resolve, 10))
}

const flagged = () => [...document.querySelectorAll<HTMLElement>('.nib-style')].map((span) => span.textContent)

afterEach(() => {
  editor?.destroy()
  editor = undefined
  document.body.replaceChildren()
})

describe('the style check plugin', () => {
  it('underlines what the rules flag, with the reason on hover', async () => {
    const live = mount('<p>It was very quickly written.</p><h2>Very headings are left alone</h2><pre><code>really code</code></pre>')
    live.registerPlugin(styleCheck(ALL))
    await settled(live)
    expect(flagged()).toEqual(expect.arrayContaining(['very', 'quickly']))
    expect(flagged().join(' ')).not.toMatch(/Very headings|really code/)
    const span = [...document.querySelectorAll<HTMLElement>('.nib-style')].find((each) => each.textContent === 'quickly')!
    expect(span.title).toBe('Adverb: a stronger verb might do the work of “quickly”.')
    expect(reasonAt(live.state, live.state.doc.textContent.indexOf('quickly') + 2)).toMatch(/^Adverb/)
  })

  it('counts each flag once, though overlaps cut it into pieces', async () => {
    // "very", "quickly", and the passive "was very quickly written" around both: three flags, five pieces.
    const live = mount('<p>It was very quickly written.</p><p>Plain words here.</p>')
    live.registerPlugin(styleCheck(ALL))
    await settled(live)
    expect(flagged().length).toBeGreaterThan(3)
    expect(suggestions(live.state)).toBe(3)
  })

  it('without Plus, counts the same flags and draws none of them', async () => {
    const live = mount('<p>It was very quickly written.</p>')
    live.registerPlugin(styleCheck(ALL, { underline: false }))
    await settled(live)
    expect(suggestions(live.state)).toBe(3)
    expect(flagged()).toEqual([])
    expect(reasonAt(live.state, live.state.doc.textContent.indexOf('quickly') + 2)).toBeNull()
  })

  it('as a taste without Plus, underlines the first three flags whole, counts them all, and gives no reason below them', async () => {
    // Three in the second paragraph (the passive, and "very" and "quickly" inside it), two more below.
    const live = mount('<p>Plain words here.</p><p>It was very quickly written.</p><p>She ran quickly. He sat slowly.</p>')
    live.registerPlugin(styleCheck(ALL, { underline: 3 }))
    await settled(live)
    expect(suggestions(live.state)).toBe(5)
    expect(flagged().join('')).toBe('was very quickly written')
    expect(styleTaste(live.state)).toBe(3)
    expect(styleUnderlined(live.state)).toBe(false)
    // A place inside a word of the second paragraph, or with one more for the third.
    const at = (word: string) => live.state.doc.textBetween(0, live.state.doc.content.size, '\n').indexOf(word) + 3
    expect(reasonAt(live.state, at('quickly'))).toMatch(/^Adverb/)
    expect(reasonAt(live.state, at('slowly') + 1)).toBeNull()
  })

  it('a taste is of the first three as the text stands: one written above them takes the last one’s place', async () => {
    const live = mount('<p>Plain words here.</p><p>She ran quickly. He sat slowly. They left sadly. We won badly.</p>')
    live.registerPlugin(styleCheck(ALL, { underline: 3 }))
    await settled(live)
    expect(flagged()).toEqual(['quickly', 'slowly', 'sadly'])
    live.commands.insertContentAt(1, 'It fell softly. ')
    await settled(live)
    expect(flagged()).toEqual(['softly', 'quickly', 'slowly'])
    expect(suggestions(live.state)).toBe(5)
  })

  it('a taste draws a flag whole when a later one begins inside it, and with fewer than three, all there are', async () => {
    // Two adverbs first, then the passive: the third. "very" inside it is the fourth, drawn as part of it.
    const live = mount('<p>She ran fast. He sat slowly. They left sadly. It was very quickly written. We won badly.</p>')
    live.registerPlugin(styleCheck(ALL, { underline: 3 }))
    await settled(live)
    // The passive whole, and nothing of the fourth and fifth inside it: not their underline, nor their reason.
    expect(flagged().join('')).toBe('slowlysadlywas very quickly written')
    expect([...document.querySelectorAll('.nib-style-adverb')].map((each) => each.textContent)).toEqual(['slowly', 'sadly'])
    expect(document.querySelector('.nib-style-filler')).toBeNull()
    const inside = live.state.doc.textContent.indexOf('quickly') + 3
    expect(reasonAt(live.state, inside)).toMatch(/^Passive/)
    expect(suggestions(live.state)).toBe(6)
    live.destroy()
    const few = mount('<p>He sat slowly.</p>')
    few.registerPlugin(styleCheck(ALL, { underline: 3 }))
    await settled(few)
    expect([...few.view.dom.querySelectorAll('.nib-style')].map((each) => each.textContent)).toEqual(['slowly'])
  })

  it('a taste of a long sentence is three flags, not all that lie inside it (the review of 16 December)', async () => {
    // One sentence of over 35 words, long itself, with six adverbs in it: the sentence and the first two are the three.
    const live = mount('<p>She walked slowly along the harbour and quietly counted the boats that came in, and then she turned sadly for home, where the kettle sat coldly on the stove and the cat slept soundly by the door, and she barely noticed the letter on the mat at all.</p>')
    live.registerPlugin(styleCheck(ALL, { underline: 3 }))
    await settled(live)
    expect(suggestions(live.state)).toBeGreaterThan(5)
    expect([...document.querySelectorAll('.nib-style-adverb')].map((each) => each.textContent)).toEqual(['slowly', 'quietly'])
    expect(new Set([...document.querySelectorAll<HTMLElement>('.nib-style')].map((each) => each.title)).size).toBe(3)
    const at = (word: string) => live.state.doc.textContent.indexOf(word) + 3
    expect(reasonAt(live.state, at('quietly'))).toMatch(/^Adverb/)
    expect(reasonAt(live.state, at('soundly'))).toMatch(/^Long/)
    expect(flagged().join('')).toBe(live.state.doc.textContent)
  })

  it('counts a word two rules flag once, as it has one underline and one reason (the owner’s word, 17 December)', async () => {
    // "really" is filler and an adverb both: one suggestion, as "quickly" beside it is.
    const live = mount('<p>She really ran quickly.</p>')
    live.registerPlugin(styleCheck(ALL, { underline: false }))
    await settled(live)
    expect(suggestions(live.state)).toBe(2)
  })

  it('a taste is of three underlines: a word two rules flag is one of them, drawn as both', async () => {
    // "really" (filler and adverb), "very", then the passive "was left": three. "quickly" is the fourth.
    const live = mount('<p>The kettle was really very old, and it was left on the stove by someone who quickly forgot it.</p>')
    live.registerPlugin(styleCheck(ALL, { underline: 3 }))
    await settled(live)
    expect(flagged()).toEqual(['really', 'very', 'was left'])
    expect(document.querySelector('.nib-style-filler.nib-style-adverb')?.textContent).toBe('really')
    expect(suggestions(live.state)).toBe(4)
    live.destroy()
    // As the third of the three it's drawn as both too, and nothing after it.
    const last = mount('<p>She ran quickly. He sat slowly. It basically fell. We won badly.</p>')
    last.registerPlugin(styleCheck(ALL, { underline: 3 }))
    await settled(last)
    expect([...last.view.dom.querySelectorAll('.nib-style')].map((each) => each.textContent)).toEqual(['quickly', 'slowly', 'basically'])
    expect(last.view.dom.querySelector('.nib-style-filler.nib-style-adverb')?.textContent).toBe('basically')
  })

  it('underlines the words it flags after a formula in the line, and nothing of the formula (the break check of 17 December)', async () => {
    // A formula takes two more places in a line than it has letters: every underline after one sat two to the left.
    const live = mount('<p>Let <span data-math>x+y</span> be really small, and <span data-math>z^2</span> too. She ran quickly.</p>')
    live.registerPlugin(styleCheck(ALL))
    await settled(live)
    expect(flagged()).toEqual(['really', 'quickly'])
    const text = live.state.doc.textBetween(0, live.state.doc.content.size, '\n')
    // Two places for the first formula's ends before "really", four for both before "quickly", one for the paragraph's.
    expect(reasonAt(live.state, text.indexOf('really') + 2 + 2)).toMatch(/^Filler/)
    expect(reasonAt(live.state, text.indexOf('quickly') + 4 + 2)).toMatch(/^Adverb/)
    expect(suggestions(live.state)).toBe(2)
    live.destroy()
    // LaTeX isn't prose, as code isn't: what's written in a formula is never flagged.
    const formula = mount('<p>It is <span data-math>really very quickly</span> so.</p>')
    formula.registerPlugin(styleCheck(ALL))
    await settled(formula)
    expect([...formula.view.dom.querySelectorAll('.nib-style')]).toEqual([])
    expect(suggestions(formula.state)).toBe(0)
  })

  it('reads a formula in a line as one word, so "is k squared" is no passive, and a long sentence counts it once', async () => {
    // "is" and "squared" with a formula between: the formula is a word like any other there, and ends the passive's reach.
    const live = mount('<p>The value is <span data-math>k</span> squared. Here <span data-math>x</span> is <span data-math>y</span> divided by two.</p>')
    live.registerPlugin(styleCheck(ALL))
    await settled(live)
    expect(flagged()).toEqual([])
    live.destroy()
    // 34 words and a formula are 35, the most a sentence has before it's long; one word more is over.
    const words = Array.from({ length: 33 }, () => 'word').join(' ')
    const at = mount(`<p>${words} <span data-math>\\frac{a}{b} \\cdot \\sqrt{c}</span> end.</p><p>${words} more <span data-math>x</span> end.</p>`)
    at.registerPlugin(styleCheck(new Set(['long'])))
    await settled(at)
    expect(suggestions(at.state)).toBe(1)
    expect(reasonAt(at.state, at.state.doc.child(0).nodeSize + 3)).toBe('Long sentence: 36 words. Could it be two?')
  })

  it('leaves a formula on its own lines alone, as it does code: it isn’t counted, and takes none of a taste’s three', async () => {
    const live = mount('<div data-math>really \\text{very quickly}</div><p>She ran slowly. He sat sadly. They left badly.</p>')
    live.registerPlugin(styleCheck(ALL, { underline: 3 }))
    await settled(live)
    expect(suggestions(live.state)).toBe(3)
    expect(flagged()).toEqual(['slowly', 'sadly', 'badly'])
  })

  it('never touches the document, its HTML, an export, or what’s copied', async () => {
    const live = mount('<p>It was very quickly written, at the end of the day.</p>')
    const json = JSON.stringify(live.getJSON())
    const html = live.getHTML()
    live.registerPlugin(styleCheck(ALL))
    await settled(live)
    expect(flagged().length).toBeGreaterThan(0)
    expect(JSON.stringify(live.getJSON())).toBe(json)
    expect(live.getHTML()).toBe(html)
    expect(toHtml({ id: 'x', kind: 'page', body: live.getJSON(), version: 1, createdAt: 0, updatedAt: 0 })).not.toContain('nib-style')
    const copied = document.createElement('div')
    copied.append(DOMSerializer.fromSchema(live.schema).serializeFragment(live.state.doc.slice(0, live.state.doc.content.size).content))
    expect(copied.innerHTML).not.toContain('nib-style')
    expect(live.view.serializeForClipboard(live.state.doc.slice(0, live.state.doc.content.size)).dom.innerHTML).not.toContain('nib-style')
  })

  it('checks again only the paragraph that changed, a moment after typing', async () => {
    const live = mount(`${'<p>A plain line of writing here.</p>'.repeat(30)}<p id="last">The end.</p>`)
    live.registerPlugin(styleCheck(ALL))
    await settled(live)
    expect(flagged()).toEqual([])

    const before = checks.count
    live.commands.focus('end')
    live.commands.insertContent(' It went really well.')
    await settled(live)
    expect(checks.count - before).toBe(1)
    expect(flagged()).toEqual(['really'])
  })

  it('isn’t read through for each paragraph as a long page is drawn again, and draws the same', async () => {
    const live = mount('<p>It was very quickly written.</p><p>Plain words here.</p>'.repeat(100))
    live.registerPlugin(styleCheck(ALL))
    await settled(live)
    const drawn = flagged()
    const forChild = vi.spyOn(DecorationSet.prototype, 'forChild')
    live.view.dispatch(live.state.tr.insertText('x', 2))
    const kept = styleCheckKey.getState(live.state)!.decorations
    const given = styleCheckKey.get(live.state)!.props.decorations!.call(styleCheckKey.get(live.state)!, live.state)
    expect(forChild.mock.contexts.filter((set) => set === kept || set === given)).toHaveLength(0)
    forChild.mockRestore()
    // Each paragraph given what ProseMirror's own reading of the set gives it.
    live.state.doc.forEach((node, offset) => expect(given!.forChild(offset, node)).toEqual(kept.forChild(offset, node)))
    expect(flagged()).toEqual(drawn)
  })

  it('runs again with new rules when one is switched off', async () => {
    const live = mount('<p>It was very quickly written.</p>')
    live.registerPlugin(styleCheck(ALL))
    await settled(live)
    live.view.dispatch(live.state.tr.setMeta(styleCheckKey, withRules(new Set(['adverb'] as const))))
    await settled(live)
    expect(flagged()).toEqual(['quickly'])
  })

  it('leaves nothing behind when it’s turned off', async () => {
    const live = mount('<p>It was very quickly written.</p>')
    live.registerPlugin(styleCheck(ALL))
    await settled(live)
    live.unregisterPlugin(styleCheckKey)
    expect(flagged()).toEqual([])
  })
})
