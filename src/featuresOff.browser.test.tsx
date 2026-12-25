import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import './index.css'
import { db } from './db/db'
import { onCard, openNoteMenu } from './test-menu'

/**
 * Every feature a switch (lib/features), through the whole app as on the Mac
 * with Nib Plus: off, its ways in go (its rows in Commands, its rows in
 * Settings, the Mac's menus, which say where it's turned on), and what's
 * already there is still reached, changed and taken off. And the kinds of
 * writer over them, in Settings → Features.
 */

vi.mock('./lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('./lib/platform')>()), nativeApp: true, macApp: true, touchApp: false }))
vi.mock('./lib/inbox', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/inbox')>()),
  inbox: { list: async () => ({ captures: [] }), ack: async () => {}, addListener: async () => ({ remove: async () => {} }) },
}))
vi.mock('./lib/plus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/plus')>()),
  usePlus: () => [{ active: true }, () => {}, true],
  store: { products: async () => ({ products: [] }), purchase: vi.fn(), restore: vi.fn(), manage: vi.fn(), entitlement: vi.fn() },
}))

const { App } = await import('./App')
const { DEFAULT_FEATURES, TYPE_FEATURES, setFeature, setFeatures } = await import('./lib/features')
const { setBuddy } = await import('./lib/buddy')

const library = () => within(document.querySelector<HTMLElement>('.nib-library')!)
const menu = (id: string) => act(async () => void window.dispatchEvent(Object.assign(new Event('nibmenu'), { id })))
/** Every row Commands has now, by what it says. */
async function rows() {
  await menu('palette')
  const palette = screen.getByRole('dialog', { name: 'Commands' })
  const names = [...palette.querySelectorAll('[role=option]')].map((row) => row.textContent ?? '')
  await userEvent.keyboard('{Escape}')
  return names
}
const has = (names: string[], label: string) => names.some((name) => name.startsWith(label))
const body = (text: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] })
/** The app, with the note open. */
async function opened() {
  await act(async () => void render(<App />))
  fireEvent.click(await library().findByText('A note to work on'))
  await expect.poll(() => document.querySelector('main .ProseMirror')?.textContent).toContain('A note to work on')
}

/** A feature's way in from Commands, with a note open on the Mac with Plus. */
const WAYS = [
  ['templates', 'Save as template'],
  ['reminders', 'Remind me…'],
  ['reminders', 'Set an expiry date…'],
  ['tabs', 'New tab'],
  ['tabs', 'Open in a new tab…'],
  ['tabs', 'Open beside…'],
  ['styleCheck', 'Check style'],
  ['notesToSelf', 'Notes to self and TKs'],
  ['focusSounds', 'Focus sounds…'],
  ['sprints', 'Set a goal for this…'],
  ['sprints', 'Start a sprint…'],
  ['sprints', 'Start a 25-minute sprint'],
  ['shareDraft', 'Share a draft…'],
  ['groups', 'Writing groups…'],
  ['submissions', 'All submissions…'],
  ['submissions', 'Submissions of this one…'],
  ['blog', 'Send to your blog'],
] as const

beforeEach(async () => {
  localStorage.clear()
  localStorage.setItem('nib-device-asked', '1') // the welcome, already seen
  localStorage.setItem('nib-writer-type-asked', 'true') // and what kind of writer
  localStorage.setItem('nib-firsts', JSON.stringify({ done: [], away: true })) // first steps, put away
  await db.items.clear()
  await db.items.add({ id: 'a', kind: 'note', body: body('A note to work on'), version: 1, createdAt: Date.now() - 172_800_000, updatedAt: Date.now() - 172_800_000 })
  await page.viewport(1280, 800)
})
afterEach(() => {
  cleanup()
  // The modules' own memory of what's chosen, back to what a new launch reads.
  localStorage.clear()
  setFeatures(DEFAULT_FEATURES)
  setBuddy(false)
  localStorage.clear()
})

describe('the ••• menu’s lists', () => {
  /** The rows of the menu, or of the list `id` opens in it, by name. */
  const names = () => [...document.querySelectorAll('.nib-features [data-row] .font-medium')].map((name) => name.textContent)
  async function list(id: string) {
    await openNoteMenu()
    const row = document.querySelector<HTMLElement>(`.nib-features [data-row="${id}"]`)
    if (row) await userEvent.click(row)
    const found = row && names()
    await userEvent.keyboard('{Escape}')
    return found
  }

  it('have all that Commands can do with the note open', async () => {
    setFeatures({ ...DEFAULT_FEATURES, submissions: true })
    await opened()
    await openNoteMenu()
    expect(names()).toEqual(['Pin', 'Folder', 'Remind me', 'Find', 'Read aloud', 'Add to it…', 'Writing tools…', 'Share…', 'Export…', 'Version history', 'More…', 'Lock this note…', 'Move to the archive', 'Move to trash', 'All commands'])
    await userEvent.keyboard('{Escape}')
    expect(await list('add')).toEqual(['Add a picture from a link…', 'Attach a file…'])
    expect(await list('tools')).toEqual(['Focus mode', 'Set a goal for this…', 'Start a sprint…', 'Focus sounds…', 'Check style', 'Notes to self and TKs'])
    expect(await list('share')).toEqual(['Share a draft…', 'Send to your blog', 'Submissions…'])
    expect(await list('export')).toEqual(['Markdown', 'Word', 'PDF', 'HTML', 'Audio'])
    expect(await list('more')).toEqual(['Duplicate', 'Make read-only', 'Set an expiry date…', 'Save as template', 'Open beside…'])
  })

  it('are without what’s turned off, and one left alone is in the menu itself', async () => {
    setFeatures({ ...DEFAULT_FEATURES, sprints: false, focusSounds: false, styleCheck: false, notesToSelf: false, blog: false, submissions: false, tabs: false })
    await opened()
    await openNoteMenu()
    expect(names()).toEqual(['Pin', 'Folder', 'Remind me', 'Find', 'Read aloud', 'Add to it…', 'Focus mode', 'Share a draft…', 'Export…', 'Version history', 'More…', 'Lock this note…', 'Move to the archive', 'Move to trash', 'All commands'])
    await userEvent.keyboard('{Escape}')
    expect(await list('more')).toEqual(['Duplicate', 'Make read-only', 'Set an expiry date…', 'Save as template'])
  })

  it('open what each is for: a goal at the word count, and from a card its expiry date and its submissions', async () => {
    setFeatures({ ...DEFAULT_FEATURES, submissions: true })
    await opened()
    await openNoteMenu()
    for (const id of ['tools', 'goal']) await userEvent.click(document.querySelector(`.nib-features [data-row="${id}"]`)!)
    expect(await screen.findByRole('button', { name: 'Save' })).toBeTruthy()
    await userEvent.keyboard('{Escape}')

    await userEvent.click(await screen.findByRole('button', { name: 'Notes' }))
    await onCard('A note to work on', 'more', 'expiry')
    expect(await screen.findByRole('dialog', { name: 'Expiry date' })).toBeTruthy()
    await userEvent.keyboard('{Escape}')
    await onCard('A note to work on', 'share', 'submissions-here')
    expect(await screen.findByText(/^Not sent anywhere yet/)).toBeTruthy()
  })
})

describe('writing groups in the library’s bar (asked for on 24 December: they were deep in Settings)', () => {
  const bar = () => library().queryByRole('button', { name: 'Writing groups' })
  const heading = (name: string) => library().queryByRole('heading', { name })
  const inBar = async () => {
    await act(async () => void render(<App />))
    await library().findByText('A note to work on')
  }

  it('has a button while they’re on, and none while they’re off', async () => {
    await inBar()
    expect(bar()).toBeTruthy()
    act(() => setFeature('groups', false))
    expect(bar()).toBeNull()
    act(() => setFeature('groups', true))
    await userEvent.click(bar()!)
    expect(heading('Writing groups')).toBeTruthy()
  })

  it('opens them over whichever panel is up, and back at the groups from a screen inside', async () => {
    await opened()
    for (const panel of ['Version history', 'Notes to self and TKs']) {
      await menu('palette')
      await userEvent.type(await screen.findByRole('combobox'), panel)
      await userEvent.keyboard('{Enter}')
      await expect.poll(() => library().queryByRole('button', { name: '← Back' }), { message: panel }).toBeTruthy()
      expect(heading('Writing groups')).toBeNull()
      await userEvent.click(bar()!)
      expect(heading('Writing groups'), `over ${panel}`).toBeTruthy()
      await userEvent.click(library().getByRole('button', { name: 'Back' }))
      // To the notes, not the panel that was under it.
      expect(library().queryByRole('button', { name: /Back$/ })).toBeNull()
      await userEvent.click(await library().findByText('A note to work on'))
    }
    await userEvent.click(await screen.findByRole('button', { name: 'Notes' }))
    await userEvent.click(bar()!)
    await userEvent.click(library().getByRole('button', { name: 'Join with a code' }))
    expect(heading('Writing groups')).toBeNull()
    await userEvent.click(bar()!)
    expect(heading('Writing groups')).toBeTruthy()
    // And what's opened from Commands with the groups up comes over them (the check before build 85).
    for (const panel of ['Open trash', 'Attachments…']) {
      await userEvent.click(bar()!)
      await menu('palette')
      await userEvent.type(await screen.findByRole('combobox'), panel)
      await userEvent.keyboard('{Enter}')
      await expect.poll(() => library().queryByRole('button', { name: '← Back' }), { message: panel }).toBeTruthy()
      expect(heading('Writing groups'), `under ${panel}`).toBeNull()
    }
  })
})

describe('every feature a switch', () => {
  // Submissions, but for it: it starts off from 1.21.0 (lib/features), its rows there once it's turned on.
  it('has each one’s row in Commands while it’s on, as Nib always had, but Submissions till it’s turned on', async () => {
    await opened()
    let names = await rows()
    for (const [whose, label] of WAYS) expect(has(names, label), label).toBe(whose !== 'submissions')
    act(() => setFeature('submissions', true))
    names = await rows()
    for (const [, label] of WAYS) expect(has(names, label), label).toBe(true)
  })

  it('has none of them with everything off, and still everything that is no feature’s', async () => {
    setFeatures(Object.fromEntries(Object.keys(DEFAULT_FEATURES).map((feature) => [feature, false])) as typeof DEFAULT_FEATURES)
    await opened()
    const names = await rows()
    for (const [, label] of WAYS) expect(has(names, label), label).toBe(false)
    for (const label of ['New note', 'New page', 'Focus mode', 'Open trash']) expect(has(names, label), label).toBe(true)
  })

  it('takes only its own rows away, one switch at a time', async () => {
    setFeature('submissions', true)
    await opened()
    for (const feature of ['reminders', 'sprints', 'shareDraft'] as const) {
      act(() => setFeature(feature, false))
      const names = await rows()
      for (const [whose, label] of WAYS) expect(has(names, label), `${label} with ${feature} off`).toBe(whose !== feature)
      act(() => setFeature(feature, true))
    }
  })

  it('starts a kind of writer with its own: the Note-taker has reminders, and no tabs, sprints, groups or blog', async () => {
    setFeatures(TYPE_FEATURES.notes)
    await opened()
    const names = await rows()
    for (const label of ['Remind me…', 'Share a draft…', 'Save as template']) expect(has(names, label), label).toBe(true)
    for (const label of ['New tab', 'Start a sprint…', 'Set a goal for this…', 'Writing groups…', 'Send to your blog', 'Check style', 'Focus sounds…', 'All submissions…']) expect(has(names, label), label).toBe(false)
  })

  it('keeps the way to what’s already there: a reminder set, a date to expire, a goal', async () => {
    await db.items.update('a', { reminder: { at: Date.now() + 86_400_000 }, expires: '2031-01-01', goal: { words: 500 } })
    setFeatures({ ...DEFAULT_FEATURES, reminders: false, sprints: false })
    await opened()
    const names = await rows()
    for (const label of ['Change reminder…', 'Change expiry date…', 'Change the goal…']) expect(has(names, label), label).toBe(true)
    for (const label of ['Remind me…', 'Set an expiry date…', 'Start a sprint…', 'Start a 25-minute sprint']) expect(has(names, label), label).toBe(false)
    // And under the writing, as ever.
    expect(screen.getByRole('button', { name: /^Reminder · / })).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Expires · / })).toBeTruthy()
  })

  // A note to self already in the text, a writing group's comment among them, or a TK: their list stays, as a reader's notes do
  // (the break attempt of 13 December). Nothing to list, no row.
  it('keeps the list of a document’s notes to self and TKs while it has any, with Notes to self off', async () => {
    setFeatures({ ...DEFAULT_FEATURES, notesToSelf: false })
    await opened()
    expect(has(await rows(), 'Notes to self and TKs')).toBe(false)
    cleanup()
    await db.items.update('a', { body: { type: 'doc', content: [...body('A note to work on').content, ...body('On TK, the date to come').content] } })
    await opened()
    expect(has(await rows(), 'Notes to self and TKs')).toBe(true)
  })

  it('says where it’s turned on, asked for from the Mac’s menus while off, and opens Features from there', async () => {
    setFeatures({ ...DEFAULT_FEATURES, tabs: false, reminders: false })
    await opened()
    await menu('tab-new')
    expect(screen.getByText('Tabs and side by side are off. Turn them on in Settings → Features.')).toBeTruthy()
    expect(screen.queryByRole('group', { name: 'Open documents' })).toBeNull()
    await menu('remind')
    expect(screen.getByText('Reminders and expiry dates are off. Turn them on in Settings → Features.')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Open Features' }))
    const settings = within(await screen.findByRole('dialog', { name: 'Settings' }))
    expect(settings.getByRole('switch', { name: /^Tabs and side by side/ }).getAttribute('aria-checked')).toBe('false')
    // On again there.
    await userEvent.click(settings.getByRole('switch', { name: /^Tabs and side by side/ }))
    expect(JSON.parse(localStorage.getItem('nib-features')!)).toMatchObject({ tabs: true, reminders: false })
  })
})

describe('Settings, with features off', () => {
  async function settings() {
    await act(async () => void render(<App />))
    fireEvent.click(await library().findByRole('button', { name: 'Settings' }))
    return within(await screen.findByRole('dialog', { name: 'Settings' }))
  }

  it('shows the kind of writer on its tile, and in Features the kinds over every switch, in groups', async () => {
    setFeatures(TYPE_FEATURES.books)
    setBuddy(true)
    const home = await settings()
    const tile = home.getByRole('button', { name: /^Features/ })
    expect(tile.textContent).toContain('Author')
    fireEvent.click(tile)
    expect(home.getByRole('radio', { name: /^Author/ }).getAttribute('aria-checked')).toBe('true')
    expect(home.getByText('What you write')).toBeTruthy()
    expect(home.getByText('While you write')).toBeTruthy()
    expect(home.getByText('Keeping going')).toBeTruthy()
    expect(home.getByText('Sharing')).toBeTruthy()
    expect(home.getByRole('switch', { name: /^Writing groups/ }).getAttribute('aria-checked')).toBe('true')
    expect(home.getByRole('switch', { name: /^Your blog/ }).getAttribute('aria-checked')).toBe('false')
    expect(home.getByRole('switch', { name: /^Stamps/ }).getAttribute('aria-checked')).toBe('false')

    // Another kind, picked here: its start, at once.
    fireEvent.click(home.getByRole('radio', { name: /^Note-taker/ }))
    expect(home.getByRole('switch', { name: /^Writing groups/ }).getAttribute('aria-checked')).toBe('false')
    expect(home.getByRole('switch', { name: /^Voice notes/ }).getAttribute('aria-checked')).toBe('true')
    // Inkwell left as it was: only its own question turns it on or off (the owner's word, 14 December).
    expect(home.getByRole('switch', { name: /^Inkwell/ }).getAttribute('aria-checked')).toBe('true')
    // One switch changed: their own mix.
    fireEvent.click(home.getByRole('switch', { name: /^Books/ }))
    expect(home.getAllByRole('radio').filter((one) => one.getAttribute('aria-checked') === 'true').map((one) => one.textContent)).toEqual(['CustomYour own mix of what’s below.'])
    expect(JSON.parse(localStorage.getItem('nib-features')!)).toMatchObject({ manuscripts: true, todos: true, groups: false })
  })

  it('has no Goals on a Mac with the daily goal and stamps off, and has it back with either', async () => {
    setFeatures({ ...DEFAULT_FEATURES, dailyGoal: false })
    const home = await settings()
    expect(home.queryByRole('button', { name: /^Goals/ })).toBeNull()
    act(() => setFeature('dailyGoal', true))
    expect(home.getByRole('button', { name: /^Goals/ })).toBeTruthy()
    act(() => setFeatures({ ...DEFAULT_FEATURES, dailyGoal: false, stamps: true }))
    fireEvent.click(home.getByRole('button', { name: /^Goals/ }))
    // The pack's reminder, and no goal to set.
    expect(home.queryByLabelText('Daily goal, in words')).toBeNull()
    expect(home.getByText('Daily reminder')).toBeTruthy()
  })

  it('has no Style check rules with the style check off, nor Writing groups or Your blog in Import & export with those off', async () => {
    setFeatures({ ...DEFAULT_FEATURES, styleCheck: false, groups: false, blog: false })
    const home = await settings()
    fireEvent.click(home.getByRole('button', { name: /^Writing/ }))
    expect(home.queryByText('Style check')).toBeNull()
    expect(home.getByText('Read aloud')).toBeTruthy()
    fireEvent.click(home.getByRole('button', { name: 'Settings' }))
    fireEvent.click(await home.findByRole('button', { name: /^Import & export/ }))
    expect(home.queryByText('Writing groups')).toBeNull()
    expect(home.queryByText('Your blog')).toBeNull()
    expect(home.queryByText('Publish')).toBeNull()

    act(() => setFeatures(DEFAULT_FEATURES))
    expect(home.getByText('Writing groups')).toBeTruthy()
    expect(home.getByText('Your blog')).toBeTruthy()
  })
})
