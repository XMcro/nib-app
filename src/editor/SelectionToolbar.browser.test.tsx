import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { render, screen, waitFor, cleanup } from '@testing-library/react'
import { Editor } from '@tiptap/core'
import type { Editor as TiptapEditor, JSONContent } from '@tiptap/react'
import { Editor as NibEditor } from './Editor'
import '../index.css'
import { nibExtensions } from './extensions'
import { SelectionToolbar } from './SelectionToolbar'
import { resetLook, setLook, setLookPlus } from '../lib/look'

/**
 * The selection toolbar is a TipTap BubbleMenu: it is positioned by floating-ui
 * and driven by requestAnimationFrame, so it never appeared under jsdom and the
 * backgrounded Chrome connector suspended rAF entirely. A real foreground
 * browser is the only place it can be exercised at all.
 */

let editor: Editor | undefined

/** Mounts the toolbar over a document holding `text`, with that text selected. */
async function selectAll(text: string, { showHeading = true } = {}) {
  const element = document.createElement('div')
  document.body.append(element)
  editor = new Editor({
    element,
    extensions: nibExtensions(showHeading),
    content: `<p>${text}</p>`,
  })
  render(<SelectionToolbar editor={editor} showHeading={showHeading} />)

  editor.commands.focus()
  editor.view.dom.focus()
  // The whole paragraph, which is what opens the toolbar.
  editor.commands.setTextSelection({ from: 1, to: text.length + 1 })
  await waitFor(() => expect(screen.getByLabelText('Bold')).toBeTruthy())
}

const body = (): JSONContent => editor!.getJSON() as JSONContent
const firstText = () => body().content?.[0].content?.[0]
const markTypes = () => (firstText()?.marks ?? []).map((mark) => mark.type)

afterEach(() => {
  cleanup()
  editor?.destroy()
  editor = undefined
  document.body.replaceChildren()
})

describe('SelectionToolbar', () => {
  it('appears once there is a selection', async () => {
    await selectAll('the quick brown fox')
    expect(screen.getByLabelText('Italic')).toBeTruthy()
    expect(screen.getByLabelText('Add a link')).toBeTruthy()
  })

  it.each([
    ['Bold', 'bold'],
    ['Italic', 'italic'],
    ['Strikethrough', 'strike'],
    ['Code', 'code'],
  ])('%s applies its mark to the selection', async (label, mark) => {
    await selectAll('formatted')
    await userEvent.click(screen.getByLabelText(label))
    await waitFor(() => expect(markTypes()).toContain(mark))
  })

  it('reports what is already active through aria-pressed', async () => {
    await selectAll('formatted')
    expect(screen.getByLabelText('Bold').getAttribute('aria-pressed')).toBe('false')

    await userEvent.click(screen.getByLabelText('Bold'))
    await waitFor(() =>
      expect(screen.getByLabelText('Bold').getAttribute('aria-pressed')).toBe('true'),
    )
  })

  it('offers H2 on a page but not in a note', async () => {
    await selectAll('a heading', { showHeading: true })
    expect(screen.queryByLabelText('Heading')).toBeTruthy()

    cleanup()
    editor?.destroy()
    document.body.replaceChildren()

    await selectAll('not a heading', { showHeading: false })
    expect(screen.queryByLabelText('Heading')).toBeNull()
  })

  it('turns the selection into a quote', async () => {
    await selectAll('quoted')
    await userEvent.click(screen.getByLabelText('Quote'))
    await waitFor(() => expect(body().content?.[0].type).toBe('blockquote'))
  })

  it('adds a link from the prompt, then offers to remove it', async () => {
    await selectAll('linked')
    await userEvent.click(screen.getByLabelText('Add a link'))

    const field = await screen.findByPlaceholderText('Paste a link, then press Return')
    await userEvent.fill(field, 'https://example.com')
    await userEvent.keyboard('{Enter}')

    await waitFor(() => expect(markTypes()).toContain('link'))
    expect(firstText()?.marks?.[0].attrs?.href).toBe('https://example.com')
    // The button becomes the inverse action once a link is active.
    await waitFor(() => expect(screen.getByLabelText('Remove link')).toBeTruthy())
  })

  it.each([
    ['Checklist', 'taskList'],
    ['Bulleted list', 'bulletList'],
    ['Numbered list', 'orderedList'],
  ])('opens the More panel and turns the selection into a %s', async (label, type) => {
    await selectAll('an item')
    await userEvent.click(screen.getByLabelText('More'))

    await userEvent.click(await screen.findByText(label))
    await waitFor(() => expect(body().content?.[0].type).toBe(type))
  })

  it.each([
    ['Underline', 'underline'],
    ['Highlight', 'highlight'],
  ])('applies %s from the More panel', async (label, mark) => {
    await selectAll('formatted')
    await userEvent.click(screen.getByLabelText('More'))
    await userEvent.click(await screen.findByText(label))
    await waitFor(() => expect(markTypes()).toContain(mark))
  })

  it('adds a footnote carrying its text', async () => {
    await selectAll('a claim')
    await userEvent.click(screen.getByLabelText('More'))
    await userEvent.click(await screen.findByText('Add a footnote'))

    const field = await screen.findByPlaceholderText('Write the footnote, then press Return')
    await userEvent.fill(field, 'Pevensie 1950')
    await userEvent.keyboard('{Enter}')

    await waitFor(() => {
      const inline = body().content?.[0].content ?? []
      expect(inline.some((node) => node.type === 'footnote')).toBe(true)
    })
    const note = (body().content?.[0].content ?? []).find((node) => node.type === 'footnote')
    expect(note?.attrs?.text).toBe('Pevensie 1950')
  })

  it('adds a note to self on the selected words', async () => {
    await selectAll('at seven')
    await userEvent.click(screen.getByLabelText('More'))
    await userEvent.click(await screen.findByText('Add a note to self'))

    const field = await screen.findByPlaceholderText('Write the note, then press Return')
    await userEvent.fill(field, 'Check the tide times.')
    await userEvent.keyboard('{Enter}')

    await waitFor(() => expect(markTypes()).toEqual(['noteToSelf']))
    expect(firstText()?.text).toBe('at seven')
    expect(firstText()?.marks?.[0].attrs).toEqual({ id: expect.stringMatching(/^[0-9a-f-]{36}$/), text: 'Check the tide times.' })
  })

  it('clears formatting but not a note to self, which isn’t formatting', async () => {
    await selectAll('formatted')
    await userEvent.click(screen.getByLabelText('Bold'))
    await userEvent.click(screen.getByLabelText('More'))
    await userEvent.click(await screen.findByText('Add a note to self'))
    await userEvent.fill(await screen.findByPlaceholderText('Write the note, then press Return'), 'Too much?')
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(markTypes()).toEqual(['bold', 'noteToSelf']))

    await userEvent.click(await screen.findByLabelText('More'))
    await userEvent.click(await screen.findByText('Clear formatting'))
    await waitFor(() => expect(markTypes()).toEqual(['noteToSelf']))
  })

  it('clears formatting it applied', async () => {
    await selectAll('formatted')
    await userEvent.click(screen.getByLabelText('Bold'))
    await waitFor(() => expect(markTypes()).toContain('bold'))

    await userEvent.click(screen.getByLabelText('More'))
    await userEvent.click(await screen.findByText('Clear formatting'))
    await waitFor(() => expect(markTypes()).toHaveLength(0))
  })

  it('names the shortcut on hover, which is the only place it is shown', async () => {
    await selectAll('formatted')
    await userEvent.hover(screen.getByLabelText('Bold'))
    expect(await screen.findByText(/^(⌘B|Ctrl\+B)$/)).toBeTruthy()
  })
})

/** The fields over the text (the audit of 2026-12-12): what's kept as they're left, Cancel, and where the focus goes. */
describe('a field over the text', () => {
  const writing = () => editor!.view.dom
  /** Where the focus is once the editor has taken it, which it does a frame on. */
  const settled = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))

  /** A document whose one footnote, after "A claim", reads "Old", chosen to edit. */
  async function chooseFootnote() {
    const element = document.createElement('div')
    element.style.paddingTop = '120px'
    document.body.append(element)
    editor = new Editor({ element, extensions: nibExtensions(true), content: '<p>A claim<sup data-footnote data-text="Old"></sup> and more words after it.</p>' })
    render(<SelectionToolbar editor={editor} showHeading />)
    editor.view.dom.focus()
    editor.commands.setNodeSelection(8)
    return screen.findByPlaceholderText('Empty to remove this footnote')
  }
  const footnote = () => body().content?.[0].content?.find((node) => node.type === 'footnote')

  it('keeps a footnote’s new words when its field is left by a click back in the text', async () => {
    const field = await chooseFootnote()
    await userEvent.fill(field, 'Pevensie 1950')
    await userEvent.click(writing().querySelector('p')!, { position: { x: 200, y: 8 } })
    await waitFor(() => expect(footnote()?.attrs?.text).toBe('Pevensie 1950'))
  })

  it('leaves a footnote as it was with Cancel, and goes back to the writing after it', async () => {
    const field = await chooseFootnote()
    await userEvent.fill(field, 'Changed my mind')
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await settled()
    expect(footnote()?.attrs?.text).toBe('Old')
    expect(document.activeElement).toBe(writing())
    expect(editor!.state.selection.empty).toBe(true)
    expect(editor!.state.selection.from).toBe(9)
  })

  it('leaves a link’s field with Cancel, adding nothing, and with Escape, back in the writing', async () => {
    await selectAll('linked')
    await userEvent.click(screen.getByLabelText('Add a link'))
    await userEvent.fill(await screen.findByPlaceholderText('Paste a link, then press Return'), 'https://example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await settled()
    expect(markTypes()).toEqual([])
    expect(document.activeElement).toBe(writing())

    await userEvent.click(await screen.findByLabelText('Add a link'))
    await screen.findByPlaceholderText('Paste a link, then press Return')
    await userEvent.keyboard('{Escape}')
    await settled()
    expect(document.activeElement).toBe(writing())
  })

  it('goes back to the writing when Return is pressed with nothing written', async () => {
    await selectAll('linked')
    await userEvent.click(screen.getByLabelText('Add a link'))
    await screen.findByPlaceholderText('Paste a link, then press Return')
    await userEvent.keyboard('{Enter}')
    await settled()
    expect(document.activeElement).toBe(writing())
  })

  it('doesn’t come back with its words at the next words chosen, once it’s left by a tap in the text', async () => {
    await selectAll('the quick brown fox')
    await userEvent.click(screen.getByLabelText('Add a link'))
    await userEvent.fill(await screen.findByPlaceholderText('Paste a link, then press Return'), 'half a link')
    await userEvent.click(writing().querySelector('p')!, { position: { x: 4, y: 8 } })
    await waitFor(() => expect(screen.queryByPlaceholderText('Paste a link, then press Return')).toBeNull())
    editor!.commands.setTextSelection({ from: 5, to: 10 })
    expect(await screen.findByLabelText('Bold')).toBeTruthy()
    expect(screen.queryByPlaceholderText('Paste a link, then press Return')).toBeNull()
  })

  // A new one's words were lost by a tap back in the text, where an edit to one was kept (the review of 2026-12-12).
  describe('a new footnote or note to self', () => {
    const LINE = 'The ferry leaves at seven from the pier'
    /** "at seven" chosen, and the field for a new one open: `which` is its item under •••. */
    async function ask(which: 'Add a footnote' | 'Add a note to self') {
      await selectAll(LINE)
      editor!.commands.setTextSelection({ from: 18, to: 26 })
      await userEvent.click(await screen.findByLabelText('More'))
      await userEvent.click(await screen.findByText(which))
      return screen.findByPlaceholderText(which === 'Add a footnote' ? 'Write the footnote, then press Return' : 'Write the note, then press Return')
    }
    const tapAtStart = () => userEvent.click(writing().querySelector('p')!, { position: { x: 2, y: 8 } })
    const inline = () => (body().content?.[0].content ?? []).map((node) => (node.type === 'text' ? [node.text, ...(node.marks ?? []).map((mark) => mark.attrs?.text)].join(' + ') : `${node.type}: ${node.attrs?.text}`))

    it('makes the footnote, after the words chosen, when its field is left by a tap in the text', async () => {
      await userEvent.fill(await ask('Add a footnote'), '  Pevensie 1950  ')
      await tapAtStart()
      await waitFor(() => expect(inline()).toEqual(['The ferry leaves at seven', 'footnote: Pevensie 1950', ' from the pier']))
      expect(screen.queryByPlaceholderText('Write the footnote, then press Return')).toBeNull()
    })

    it('puts the note on the words chosen when its field is left by a tap in the text', async () => {
      await userEvent.fill(await ask('Add a note to self'), 'Check the tide times.')
      await tapAtStart()
      await waitFor(() => expect(inline()).toEqual(['The ferry leaves ', 'at seven + Check the tide times.', ' from the pier']))
    })

    it('makes one with Return, and no second as the field goes', async () => {
      await userEvent.fill(await ask('Add a footnote'), 'Pevensie 1950')
      await userEvent.keyboard('{Enter}')
      await settled()
      await tapAtStart()
      await settled()
      expect(inline()).toEqual(['The ferry leaves at seven', 'footnote: Pevensie 1950', ' from the pier'])
    })

    it('makes nothing with Escape, with Cancel, or left empty', async () => {
      await userEvent.fill(await ask('Add a footnote'), 'Not this')
      await userEvent.keyboard('{Escape}')
      await settled()
      await tapAtStart()
      editor!.commands.setTextSelection({ from: 18, to: 26 })
      await userEvent.click(await screen.findByLabelText('More'))
      await userEvent.click(await screen.findByText('Add a note to self'))
      await userEvent.fill(await screen.findByPlaceholderText('Write the note, then press Return'), 'Nor this')
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      await settled()
      editor!.commands.setTextSelection({ from: 18, to: 26 })
      await userEvent.click(await screen.findByLabelText('More'))
      await userEvent.click(await screen.findByText('Add a footnote'))
      await userEvent.fill(await screen.findByPlaceholderText('Write the footnote, then press Return'), '   ')
      await tapAtStart()
      await settled()
      expect(inline()).toEqual([LINE])
    })
  })

  it.each([
    ['example.com/tides', 'https://example.com/tides'],
    ['www.example.com', 'https://www.example.com'],
    ['tide@example.com', 'mailto:tide@example.com'],
    ['http://example.com', 'http://example.com'],
    // A port isn't a scheme: these were refused (the review of 2026-12-12).
    ['example.com:8080', 'https://example.com:8080'],
    ['localhost:3000/notes', 'https://localhost:3000/notes'],
  ])('takes "%s" as %s', async (typed, href) => {
    await selectAll('linked')
    await userEvent.click(screen.getByLabelText('Add a link'))
    await userEvent.fill(await screen.findByPlaceholderText('Paste a link, then press Return'), typed)
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(firstText()?.marks?.[0].attrs?.href).toBe(href))
  })

  it('says so when an address is refused, and keeps it in the field to put right', async () => {
    await selectAll('linked')
    await userEvent.click(screen.getByLabelText('Add a link'))
    const field = await screen.findByPlaceholderText('Paste a link, then press Return')
    await userEvent.fill(field, 'javascript:alert(1)')
    await userEvent.keyboard('{Enter}')
    expect((await screen.findByRole('alert')).textContent).toBe('Can’t link to that address.')
    expect((field as HTMLInputElement).value).toBe('javascript:alert(1)')
    expect(markTypes()).toEqual([])
    await userEvent.fill(field, 'example.com')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  // Whatever is taken for an address without its scheme, none of these is given one and let through.
  it.each([
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    '   javascript:alert(1)',
    '\u00a0javascript:alert(1)',
    '\u2028javascript:alert(1)',
    'java\tscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'DATA:text/html,x',
    'file:///etc/passwd',
    'vbscript:msgbox(1)',
    'blob:https://example.com/0f1e',
    'intent://scan/#Intent;scheme=zxing;end',
  ])('refuses %j', async (typed) => {
    await selectAll('linked')
    await userEvent.click(screen.getByLabelText('Add a link'))
    await userEvent.fill(await screen.findByPlaceholderText('Paste a link, then press Return'), typed)
    await userEvent.keyboard('{Enter}')
    expect((await screen.findByRole('alert')).textContent).toBe('Can’t link to that address.')
    expect(markTypes()).toEqual([])
  })
})

/**
 * The text scrolls inside its own box (App.tsx's `data-scroll`), not the
 * window. The toolbar has to go with it: placed against the window, it stayed
 * where it was while the text slid under it, covering the lines it then hid.
 */
describe('SelectionToolbar in the live editor', () => {
  it('scrolls with the text it belongs to', async () => {
    let live: TiptapEditor | null = null
    const lines = Array.from({ length: 60 }, (_, i) => ({ type: 'paragraph', content: [{ type: 'text', text: `Line ${i + 1}` }] }))
    render(
      <div data-scroll style={{ height: '400px', overflowY: 'auto', width: '360px' }}>
        <div style={{ paddingTop: '200px' }}>
          <NibEditor kind="page" focus={false} initialBody={{ type: 'doc', content: lines }} onChange={() => {}} onEditor={(next) => (live = next)} />
        </div>
      </div>,
    )
    await waitFor(() => expect(live).not.toBeNull())
    const editor = live! as TiptapEditor
    // The editor puts the caret at the end on opening, which scrolls there.
    await new Promise((resolve) => setTimeout(resolve, 100))
    const scroller = document.querySelector<HTMLElement>('[data-scroll]')!
    scroller.scrollTop = 0
    editor.view.dom.focus()
    // "Line 3", selected.
    editor.commands.setTextSelection({ from: editor.view.posAtDOM(document.querySelectorAll('.ProseMirror p')[2].firstChild!, 0), to: editor.view.posAtDOM(document.querySelectorAll('.ProseMirror p')[2].firstChild!, 6) })
    const toolbar = await screen.findByLabelText('Bold')
    const word = () => document.querySelectorAll('.ProseMirror p')[2].getBoundingClientRect().top
    await waitFor(() => expect(toolbar.getBoundingClientRect().bottom).toBeLessThanOrEqual(word()))
    const gap = word() - toolbar.getBoundingClientRect().top

    scroller.scrollTop = 120
    // At once, in the same frame as the text: no repositioning to wait for.
    expect(Math.round(word() - toolbar.getBoundingClientRect().top)).toBe(Math.round(gap))
  })
})

describe('the row Customize chooses', () => {
  const toolbar = () => screen.getByRole('toolbar', { name: 'Selection' })
  const row = () => [...toolbar().querySelectorAll('button, [role="separator"]')].map((child) => child.getAttribute('aria-label') ?? '|')
  const more = async () => {
    await userEvent.click(screen.getByLabelText('More'))
    await screen.findByText('Copy as Markdown')
    return screen.getAllByRole('button').filter((button) => !toolbar().contains(button)).map((button) => button.textContent)
  }

  afterEach(() => {
    resetLook()
    setLookPlus({ active: false, known: false })
  })

  it('is the row it always was by default, with the rest under •••', async () => {
    await selectAll('the quick brown fox')
    expect(row()).toEqual(['Bold', 'Italic', 'Strikethrough', 'Add a link', '|', 'Heading', 'Quote', 'Code', '|', 'More'])
    expect(await more()).toEqual(['Underline', 'Highlight', 'Checklist', 'Bulleted list', 'Numbered list', 'Add a footnote', 'Add a note to self', 'Copy as Markdown', 'Clear formatting'])
  })

  it('holds the chosen buttons in their order, with Plus, and moves the rest under •••', async () => {
    setLookPlus({ active: true, known: true })
    setLook({ toolbar: ['format-checklist', 'format-bold', 'format-highlight'] })
    await selectAll('the quick brown fox')
    expect(row()).toEqual(['Checklist', '|', 'Bold', 'Highlight', '|', 'More'])
    expect(await more()).toEqual([
      'Italic',
      'Strikethrough',
      'Add a link',
      'Heading',
      'Quote',
      'Code',
      'Underline',
      'Bulleted list',
      'Numbered list',
      'Add a footnote',
      'Add a note to self',
      'Copy as Markdown',
      'Clear formatting',
    ])

    await userEvent.click(screen.getByLabelText('Highlight'))
    expect(markTypes()).toContain('highlight')
  })

  it('is the old row again once Plus has gone', async () => {
    setLookPlus({ active: false, known: true })
    setLook({ toolbar: ['format-checklist'] })
    await selectAll('the quick brown fox', { showHeading: false })
    expect(row()).toEqual(['Bold', 'Italic', 'Strikethrough', 'Add a link', '|', 'Quote', 'Code', '|', 'More'])
  })
})

describe('a picture selected', () => {
  // One dot by one: its own size is far under the text's width.
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
  const picture = () => editor!.state.doc.firstChild!.firstChild!
  // Not the one ProseMirror puts after it to keep the line open, which has no picture.
  const drawn = () => editor!.view.dom.querySelector<HTMLImageElement>('img[src]')!

  async function selectPicture() {
    const element = document.createElement('div')
    element.className = 'nib-editor'
    element.style.width = '600px'
    document.body.append(element)
    editor = new Editor({ element, extensions: nibExtensions(true), content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'image', attrs: { src: PNG, alt: '' } }] }] } })
    render(<SelectionToolbar editor={editor} showHeading />)
    editor.commands.focus()
    editor.view.dom.focus()
    editor.commands.setNodeSelection(1)
    await waitFor(() => expect(screen.getByRole('toolbar', { name: 'Picture' })).toBeTruthy())
  }

  it('has a row of its own, sizes and where it sits, in place of the styles for words', async () => {
    await selectPicture()
    expect(screen.queryByLabelText('Bold')).toBeNull()
    expect(screen.queryByLabelText('More')).toBeNull()
    const row = screen.getByRole('toolbar', { name: 'Picture' })
    expect([...row.querySelectorAll('button')].map((button) => button.getAttribute('aria-label'))).toEqual(['Small', 'Medium', 'Large', 'Full width', 'Align left', 'Align center', 'Align right'])
  })

  // Every picture went in with an empty description: VoiceOver passed over it, and EPUBs, Word files and posts had none (the audit of 2026-12-12).
  it('takes a description, which is the picture’s alt text, still chosen after; and Escape puts back what it had', async () => {
    await selectPicture()
    const field = screen.getByRole('textbox', { name: 'Description' })
    await userEvent.fill(field, 'The ferry at the pier, at dawn')
    await userEvent.keyboard('{Enter}')
    expect(picture().attrs.alt).toBe('The ferry at the pier, at dawn')
    expect(editor!.getHTML()).toContain('alt="The ferry at the pier, at dawn"')
    expect(screen.getByRole('toolbar', { name: 'Picture' })).toBeTruthy()

    await userEvent.fill(screen.getByRole('textbox', { name: 'Description' }), 'Never mind')
    await userEvent.keyboard('{Escape}')
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    expect(picture().attrs.alt).toBe('The ferry at the pier, at dawn')
    expect((screen.getByRole('textbox', { name: 'Description' }) as HTMLInputElement).value).toBe('The ferry at the pier, at dawn')
  })

  it('keeps a description when its field is left for a size', async () => {
    await selectPicture()
    await userEvent.fill(screen.getByRole('textbox', { name: 'Description' }), 'A gull')
    await userEvent.click(screen.getByLabelText('Medium'))
    expect(picture().attrs.alt).toBe('A gull')
    expect(picture().attrs.size).toBe('medium')
  })

  it('is shown at the size chosen, a share of the text’s width, and at its own again when that’s chosen twice', async () => {
    await selectPicture()
    await waitFor(() => expect(drawn().getBoundingClientRect().width).toBe(1))
    await userEvent.click(screen.getByLabelText('Medium'))
    expect(picture().attrs.size).toBe('medium')
    expect(screen.getByLabelText('Medium').getAttribute('aria-pressed')).toBe('true')
    expect(Math.round(drawn().getBoundingClientRect().width)).toBe(300)
    // Still the picture chosen, with its row, for the next choice.
    await userEvent.click(screen.getByLabelText('Full width'))
    expect(Math.round(drawn().getBoundingClientRect().width)).toBe(600)
    await userEvent.click(screen.getByLabelText('Small'))
    expect(Math.round(drawn().getBoundingClientRect().width)).toBe(198)
    await userEvent.click(screen.getByLabelText('Large'))
    expect(Math.round(drawn().getBoundingClientRect().width)).toBe(450)
    await userEvent.click(screen.getByLabelText('Large'))
    expect(picture().attrs.size).toBeNull()
    expect(drawn().getBoundingClientRect().width).toBe(1)
    // One step each to undo.
    editor!.commands.undo()
    expect(picture().attrs.size).toBe('large')
  })

  it('sits where its line is aligned: in the middle, at the right, and back at the left', async () => {
    await selectPicture()
    await userEvent.click(screen.getByLabelText('Small'))
    const left = () => Math.round(drawn().getBoundingClientRect().left - editor!.view.dom.getBoundingClientRect().left)
    expect(left()).toBe(0)
    await userEvent.click(screen.getByLabelText('Align center'))
    expect(editor!.state.doc.firstChild!.attrs.textAlign).toBe('center')
    expect(screen.getByLabelText('Align center').getAttribute('aria-pressed')).toBe('true')
    expect(left()).toBe(201)
    await userEvent.click(screen.getByLabelText('Align right'))
    expect(left()).toBe(402)
    await userEvent.click(screen.getByLabelText('Align right'))
    expect(editor!.state.doc.firstChild!.attrs.textAlign).toBeNull()
    expect(left()).toBe(0)
  })
})
