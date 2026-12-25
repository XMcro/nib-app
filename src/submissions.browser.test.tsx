import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import './index.css'
import { db } from './db/db'
import * as items from './db/items'

/**
 * Every way into the submission tracker's screen (components/Submissions, Docs/scope-1.21.0.md), as on the Mac: from
 * Commands, at Out or at the note's own, and from a book's Manuscript, at the book's; with Nib Plus and without, where
 * what's kept still opens and adding one asks for Plus, its offer over the screen.
 */

const state = vi.hoisted(() => ({ active: true, known: true, download: vi.fn(async (..._: unknown[]) => true) }))
vi.mock('./lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('./lib/platform')>()), nativeApp: true, macApp: true, touchApp: false }))
vi.mock('./lib/inbox', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/inbox')>()),
  inbox: { list: async () => ({ captures: [] }), ack: async () => {}, addListener: async () => ({ remove: async () => {} }) },
}))
vi.mock('./lib/plus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/plus')>()),
  usePlus: () => [{ active: state.active }, () => {}, state.known],
  store: { products: async () => ({ products: [] }), purchase: vi.fn(), restore: vi.fn(), manage: vi.fn(), entitlement: vi.fn() },
}))

vi.mock('./lib/download', async (importOriginal) => ({ ...(await importOriginal<typeof import('./lib/download')>()), download: state.download }))

const { App } = await import('./App')
const { setFeature } = await import('./lib/features')
const { removeFolder, renameFolder } = await import('./lib/folders')
const { replaceSubmissions, readSubmissions } = await import('./lib/submissions')

const library = () => within(document.querySelector<HTMLElement>('.nib-library')!)
const menu = (id: string) => act(async () => void window.dispatchEvent(Object.assign(new Event('nibmenu'), { id })))
const body = (title: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: title }] }] })
const tracker = () => screen.findByRole('dialog', { name: 'Submissions' })
const shown = async () => (await tracker()).querySelector('section')!.getAttribute('aria-label')
/** A row of Commands, run. */
async function command(label: string) {
  await menu('palette')
  await userEvent.click(within(screen.getByRole('dialog', { name: 'Commands' })).getByRole('option', { name: new RegExp(`^${label}`) }))
}
async function opened() {
  await act(async () => void render(<App />))
  fireEvent.click(await library().findByText('A note to work on'))
  await expect.poll(() => document.querySelector('main .ProseMirror')?.textContent).toContain('A note to work on')
}

beforeEach(async () => {
  state.active = true
  state.known = true
  state.download.mockClear()
  localStorage.clear()
  localStorage.setItem('nib-device-asked', '1') // the welcome, already seen
  localStorage.setItem('nib-writer-type-asked', 'true') // and what kind of writer
  localStorage.setItem('nib-firsts', JSON.stringify({ done: [], away: true })) // first steps, put away
  setFeature('submissions', true)
  await db.items.clear()
  await db.items.add({ id: 'a', kind: 'note', body: body('A note to work on'), version: 1, createdAt: Date.now() - 172_800_000, updatedAt: Date.now() - 172_800_000 })
  await items.create('page', body('Chapter one'), { folder: 'Novel' })
  replaceSubmissions({
    granta: { at: 1, piece: { document: 'a' }, where: 'Granta', sent: '2026-11-01', followUp: '2099-01-30', answer: 'waiting' },
    faber: { at: 1, piece: { book: 'Novel' }, where: 'Faber', sent: '2026-10-01', followUp: '2099-01-01', answer: 'waiting' },
  })
  await page.viewport(1280, 800)
})
afterEach(() => {
  cleanup()
  replaceSubmissions({})
  localStorage.clear()
})

describe('the tracker’s screen, from everywhere', () => {
  it('from Commands, at Out; a piece opens from it, and it goes', async () => {
    await act(async () => void render(<App />))
    await library().findByText('A note to work on')
    await command('All submissions…')
    expect(await shown()).toBe('Out')
    const sheet = within(await tracker())
    expect(sheet.getByRole('group', { name: 'Granta' })).toBeTruthy()
    await userEvent.click(within(sheet.getByRole('navigation', { name: 'Views' })).getByRole('button', { name: 'A note to work on 1' }))
    await userEvent.click(sheet.getByRole('button', { name: 'Open A note to work on' }))
    expect(screen.queryByRole('dialog', { name: 'Submissions' })).toBeNull()
    await expect.poll(() => document.querySelector('main .ProseMirror')?.textContent).toContain('A note to work on')
  })

  it('from Commands with a note open, at the note’s own', async () => {
    await opened()
    await command('Submissions of this one…')
    expect(await shown()).toBe('A note to work on')
  })

  it('from a book’s Manuscript, at the book’s own; the book shown in Pages from it', async () => {
    await act(async () => void render(<App />))
    await userEvent.click(library().getByRole('tab', { name: 'Pages' }))
    await userEvent.click(await library().findByRole('button', { name: /^Novel/ }))
    await userEvent.click(await library().findByRole('button', { name: 'Manuscript' }))
    // The Manuscript's own line, with what's kept for the book after it; not the bar's button.
    await userEvent.click(await library().findByRole('button', { name: /^Submissions\s*(None yet|Plus|\d+ sent)/ }))
    expect(await shown()).toBe('Novel')
    await userEvent.click(within(await tracker()).getByRole('button', { name: 'Open Novel' }))
    expect(screen.queryByRole('dialog', { name: 'Submissions' })).toBeNull()
  })

  it('without Plus: what’s kept opens; adding one asks for Plus, its offer over the screen', async () => {
    state.active = false
    await opened()
    await command('Submissions of this one…')
    const sheet = await tracker()
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add a submission' }))
    const offer = document.getElementById('nib-plus-title')!.closest<HTMLElement>('[role=dialog]')!
    expect(offer).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'Add a submission' })).toBeNull()
    // Over it: later on the page, at the same height.
    expect(sheet.compareDocumentPosition(offer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(document.elementFromPoint(640, 400)?.closest('[role=dialog]')).toBe(offer)
  })

  it('without Plus, nothing kept: Commands asks for Plus, as before', async () => {
    state.active = false
    replaceSubmissions({})
    await act(async () => void render(<App />))
    await library().findByText('A note to work on')
    await command('All submissions…')
    expect(document.getElementById('nib-plus-title')).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'Submissions' })).toBeNull()
  })
})

/**
 * Finding it (Docs/scope-1.21.0.md, step 5): the bar's button, the screen grown from it; "Sent it?" over a note; the
 * Out mark on a card; the line after a piece is handed over. Without Plus each says so and offers it; none of it with
 * the tracker off.
 */
describe('finding the tracker', () => {
  const bar = () => library().getByRole('button', { name: /^Submissions(,|$)/ })
  const sending = () => screen.findByText('Sending it somewhere?')
  /** The form, opened to add, and the piece it's for. */
  async function adding() {
    const form = await screen.findByRole('dialog', { name: 'Add a submission' })
    return { form, piece: form.querySelector('form > div > div + div')?.textContent }
  }

  it('from the bar, at Out, grown from the button: from where it is, as the screen is laid out', async () => {
    await act(async () => void render(<App />))
    await library().findByText('A note to work on')
    const plane = bar().getBoundingClientRect()
    await userEvent.click(bar())
    expect(await shown()).toBe('Out')
    const sheet = await tracker()
    expect(sheet.classList).toContain('nib-grow')
    const origin = sheet.style.transformOrigin.split(' ').map(parseFloat)
    document.getAnimations().forEach((animation) => animation.finish())
    const laid = sheet.getBoundingClientRect()
    expect(Math.abs(laid.left + origin[0] - (plane.left + plane.width / 2))).toBeLessThan(1)
    expect(Math.abs(laid.top + origin[1] - (plane.top + plane.height / 2))).toBeLessThan(1)
  })

  it('“Sent it?” over a note opens Add with the note in it, and Cancel closes it all', async () => {
    await opened()
    await userEvent.click(screen.getByRole('button', { name: 'Sent it?' }))
    const { form, piece } = await adding()
    expect(piece).toBe('A note to work on')
    await userEvent.click(within(form).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog', { name: 'Add a submission' })).toBeNull()
    expect(screen.queryByRole('dialog', { name: 'Submissions' })).toBeNull()
  })

  it('gives the keyboard back to where it was as “Sent it?”’s form is let go of (the audit of 19 December)', async () => {
    await opened()
    const sent = screen.getByRole('button', { name: 'Sent it?' })
    sent.focus()
    await userEvent.keyboard('{Enter}')
    const { form } = await adding()
    await userEvent.click(within(form).getByRole('button', { name: 'Cancel' }))
    await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: 'Submissions' })).toBeNull())
    expect(document.activeElement).toBe(sent)
  })

  it('“Sent it?”, one added: the note’s own in the screen after, with it there', async () => {
    await opened()
    await userEvent.click(screen.getByRole('button', { name: 'Sent it?' }))
    const { form } = await adding()
    await userEvent.type(within(form).getByRole('textbox', { name: /Where/ }), 'Ploughshares')
    await userEvent.click(within(form).getByRole('button', { name: 'Add' }))
    expect(await shown()).toBe('A note to work on')
    expect(within(await tracker()).getByRole('group', { name: 'Ploughshares' })).toBeTruthy()
    expect(Object.values(readSubmissions()).filter((one) => 'piece' in one && 'document' in one.piece && one.piece.document === 'a')).toHaveLength(2)
  })

  it('keeps “Sent it?” away in focus mode, which keeps to the writing', async () => {
    await opened()
    await command('Focus mode')
    expect(screen.queryByRole('button', { name: 'Sent it?' })).toBeNull()
    await command('Leave focus mode')
    expect(screen.getByRole('button', { name: 'Sent it?' })).toBeTruthy()
  })

  it('without Plus, “Sent it?” is marked Plus and offers it', async () => {
    state.active = false
    await opened()
    const sent = screen.getByRole('button', { name: 'Sent it?, Plus' })
    expect(sent.textContent).toBe('Sent it?Plus')
    await userEvent.click(sent)
    expect(document.getElementById('nib-plus-title')).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'Add a submission' })).toBeNull()
  })

  it('marks nothing Plus till the App Store has said, as Nib opens, and “Sent it?” opens Add then all the same (the audit of 19 December)', async () => {
    // As every launch begins, a subscriber's too (lib/plus usePlus).
    state.active = false
    state.known = false
    replaceSubmissions({})
    await act(async () => void render(<App />))
    await library().findByText('A note to work on')
    expect(bar().getAttribute('aria-label')).not.toContain('Plus')
    fireEvent.click(library().getByText('A note to work on'))
    const sent = await screen.findByRole('button', { name: 'Sent it?' })
    expect(sent.textContent).toBe('Sent it?')
    await userEvent.click(sent)
    expect((await adding()).piece).toBe('A note to work on')
    expect(document.getElementById('nib-plus-title')).toBeNull()
  })

  it('asks for Plus as one’s added in a form opened before the App Store said there’s none (the audit of 19 December)', async () => {
    state.active = false
    state.known = false
    replaceSubmissions({})
    await opened()
    await userEvent.click(await screen.findByRole('button', { name: 'Sent it?' }))
    const { form } = await adding()
    // The App Store answers: no Plus.
    state.known = true
    await act(async () => void setFeature('todos', true))
    await userEvent.type(within(form).getByRole('textbox', { name: /Where/ }), 'Ploughshares')
    await userEvent.click(within(form).getByRole('button', { name: 'Add' }))
    const offer = document.getElementById('nib-plus-title')!.closest<HTMLElement>('[role=dialog]')!
    expect(Object.keys(readSubmissions())).toHaveLength(0)
    // Over the form, not under it, where none of it could be pressed (the review of 19 December).
    expect(document.elementFromPoint(640, 400)?.closest('[role=dialog]')).toBe(offer)
    await userEvent.click(within(offer).getByRole('button', { name: 'Not now' }))
    // And the form as it was left, under it.
    expect(within((await adding()).form).getByRole<HTMLInputElement>('textbox', { name: /Where/ }).value).toBe('Ploughshares')
  })

  it('marks a card Out with how many are waiting, and not once they’re answered', async () => {
    await act(async () => void render(<App />))
    await library().findByText('A note to work on')
    await expect.poll(() => document.querySelector('[data-out]')?.textContent).toBe('Out · 1')
    await act(async () => void replaceSubmissions({ granta: { at: 2, piece: { document: 'a' }, where: 'Granta', sent: '2026-11-01', answer: 'declined', answered: '2026-12-01' } }))
    await expect.poll(() => document.querySelector('[data-out]')).toBeNull()
  })

  it('after a Markdown export, “Sending it somewhere?”: Keep track of it opens Add with the note', async () => {
    await opened()
    await command('Export this one as Markdown')
    await expect.poll(() => state.download.mock.calls.length).toBe(1)
    await sending()
    await userEvent.click(screen.getByRole('button', { name: 'Keep track of it' }))
    expect((await adding()).piece).toBe('A note to work on')
  })

  it('“Keep track of it” pressed with the note gone to the trash since: says so, and adds nothing to it (the audit of 19 December)', async () => {
    await opened()
    await command('Export this one as Markdown')
    await sending()
    await act(() => items.remove('a'))
    await userEvent.click(screen.getByRole('button', { name: 'Keep track of it' }))
    expect(await screen.findByText('That note is in the trash.')).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'Add a submission' })).toBeNull()
    expect(screen.queryByRole('dialog', { name: 'Submissions' })).toBeNull()
  })

  /** A book compiled, and the line after it up. */
  async function compiled() {
    await act(async () => void render(<App />))
    await userEvent.click(library().getByRole('tab', { name: 'Pages' }))
    await userEvent.click(await library().findByRole('button', { name: /^Novel/ }))
    await userEvent.click(await library().findByRole('button', { name: 'Manuscript' }))
    await userEvent.click(await library().findByRole('button', { name: 'Compile as EPUB' }))
    await sending()
  }

  it('“Keep track of it” pressed with the book’s folder renamed since: it’s the book as it’s called now, not kept under the name it had (the audit of 19 December)', async () => {
    await compiled()
    await act(() => renameFolder('Novel', 'Novella'))
    await userEvent.click(screen.getByRole('button', { name: 'Keep track of it' }))
    const { form, piece } = await adding()
    expect(piece).toBe('Novella')
    await userEvent.type(within(form).getByRole('textbox', { name: /Where/ }), 'Pine Press')
    await userEvent.click(within(form).getByRole('button', { name: 'Add' }))
    expect(Object.values(readSubmissions()).find((one) => 'where' in one && one.where === 'Pine Press')).toMatchObject({ piece: { book: 'Novella' } })
  })

  it('“Keep track of it” pressed with the book’s folder gone since, its pages in none: says so, with nothing to keep track of (the audit of 19 December)', async () => {
    await compiled()
    await act(() => removeFolder('Novel'))
    await userEvent.click(screen.getByRole('button', { name: 'Keep track of it' }))
    // The owner's line, 19 December (copy draft §52): true of a folder deleted and of one emptied.
    expect(await screen.findByText('That book has no pages now.')).toBeTruthy()
    expect(screen.queryByText('Sending it somewhere?')).toBeNull()
    expect(screen.queryByRole('dialog', { name: 'Add a submission' })).toBeNull()
    expect(screen.queryByRole('dialog', { name: 'Submissions' })).toBeNull()
  })

  it('leaves what’s been said since the file began to be handed over, with its Undo, where it is (the audit of 19 December)', async () => {
    let handed = (_: boolean) => {}
    state.download.mockImplementationOnce(() => new Promise<boolean>((resolve) => (handed = resolve)))
    await opened()
    await command('Export this one as Markdown')
    await expect.poll(() => state.download.mock.calls.length).toBe(1)
    // The file not yet handed over, the note goes to the trash.
    await command('Move this to trash')
    expect(await screen.findByText('Moved to the trash.')).toBeTruthy()
    await act(async () => handed(true))
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(screen.queryByText('Sending it somewhere?')).toBeNull()
    expect(screen.getByText('Moved to the trash.')).toBeTruthy()
  })

  it('says nothing after an export the writer cancelled (the Mac’s Save panel, the share sheet dismissed)', async () => {
    state.download.mockResolvedValueOnce(false)
    await opened()
    await command('Export this one as Markdown')
    await expect.poll(() => state.download.mock.calls.length).toBe(1)
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(screen.queryByText('Sending it somewhere?')).toBeNull()
  })

  it('after compiling a book, the same, with the book', async () => {
    await act(async () => void render(<App />))
    await userEvent.click(library().getByRole('tab', { name: 'Pages' }))
    await userEvent.click(await library().findByRole('button', { name: /^Novel/ }))
    await userEvent.click(await library().findByRole('button', { name: 'Manuscript' }))
    await userEvent.click(await library().findByRole('button', { name: 'Compile as EPUB' }))
    await expect.poll(() => state.download.mock.calls.length).toBe(1)
    await sending()
    await userEvent.click(screen.getByRole('button', { name: 'Keep track of it' }))
    expect((await adding()).piece).toBe('Novel')
  })

  it('without Plus, the line says Plus, and offers it', async () => {
    state.active = false
    await opened()
    await command('Export this one as Markdown')
    await sending()
    await userEvent.click(screen.getByRole('button', { name: 'Keep track of it · Plus' }))
    expect(document.getElementById('nib-plus-title')).toBeTruthy()
  })

  it('shows none of it with the tracker off', async () => {
    setFeature('submissions', false)
    await opened()
    expect(screen.queryByRole('button', { name: /^Sent it/ })).toBeNull()
    await command('Export this one as Markdown')
    await expect.poll(() => state.download.mock.calls.length).toBe(1)
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(screen.queryByText('Sending it somewhere?')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Notes' }))
    expect(library().queryByRole('button', { name: /^Submissions/ })).toBeNull()
    expect(document.querySelector('[data-out]')).toBeNull()
  })
})

