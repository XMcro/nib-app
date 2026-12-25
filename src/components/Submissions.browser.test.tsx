import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import '../index.css'
import { readSubmissions, removeSubmission, replaceSubmissions, type Piece, type Submissions as All } from '../lib/submissions'
import { Submissions } from './Submissions'

/**
 * The submission tracker as a screen of its own (Docs/scope-1.21.0.md, A, chosen 18 December): Out and Answered down
 * the side where To-dos has Today and Upcoming, and each piece below them; Out by where each stands, Follow up now
 * first; a bar from the day it was sent to its follow-up day; answers in one tap, hovered on a Mac, swiped by touch
 * on a phone or an iPad; the form a sheet of its own; and without Plus, the same screen, saying what it does. In motion as the
 * sketch has it, through Nib's Motion and Reduce Motion (lib/motion).
 */

const TITLES: Record<string, string> = { low: 'Low Tide', weather: 'Weather Coming' }
const titleOf = (piece: Piece) => ('book' in piece ? piece.book : (TITLES[piece.document] ?? 'A note'))
const AT = 1_700_000_000_000
/** The sketch's: three pieces sent to seven places, on 18 December 2026. Four still out, one past its follow-up day. */
const SAMPLE: All = {
  lamp: { at: AT, piece: { document: 'low' }, where: 'The Lamp Quarterly', sent: '2026-09-02', followUp: '2026-12-01', answer: 'waiting' },
  harbour: { at: AT, piece: { document: 'weather' }, where: 'Harbour Review', sent: '2026-11-03', followUp: '2027-02-01', answer: 'waiting' },
  tom: { at: AT, piece: { book: 'Salt Year' }, where: 'Tom Abara', sent: '2026-11-14', followUp: '2027-02-12', answer: 'waiting' },
  rosa: { at: AT, piece: { book: 'Salt Year' }, where: 'Rosa Lindqvist', sent: '2026-10-28', answer: 'more', answered: '2026-12-05', followUp: '2027-03-05' },
  bramble: { at: AT, piece: { document: 'weather' }, where: 'Bramble Prize', sent: '2026-08-15', answer: 'accepted', answered: '2026-12-10' },
  pine: { at: AT, piece: { book: 'Salt Year' }, where: 'Pine Press', sent: '2026-07-01', answer: 'declined', answered: '2026-09-20' },
  gull: { at: AT, piece: { document: 'weather' }, where: 'Gull Review', sent: '2026-06-01', answer: 'declined', answered: '2026-08-01' },
}

/** A day as the device says it, as the screen does: "2 Sep" this side of the year, "18 Dec 2026" on a postmark. */
const words = (day: string, year = false) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(undefined, year ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' })
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 18, 12))
  localStorage.clear()
  replaceSubmissions(structuredClone(SAMPLE))
  await page.viewport(1280, 800)
})
afterEach(() => {
  document.getAnimations().forEach((animation) => animation.cancel())
  cleanup()
  vi.useRealTimers()
})

function opened(more: Partial<Parameters<typeof Submissions>[0]> = {}) {
  const props = { titleOf, onOpen: vi.fn(), onClose: vi.fn(), ...more }
  render(<Submissions {...props} />)
  return props
}
const sheet = () => screen.getByRole('dialog', { name: 'Submissions' })
const views = () => within(screen.getByRole('navigation', { name: 'Views' }))
/** A view's row as it reads, but the phone's chevron. */
const reads = (button: HTMLElement) => button.textContent!.replace('›', '')
const main = () => screen.getByRole('region', { name: /./ })
/** A row, by where it went. */
const row = (where: string) => screen.getByRole('group', { name: where })
/** The sections of what's shown, each with its rows, as the screen has them. */
const sections = () =>
  [...main().querySelectorAll('h3, [data-row]')].map((one) => (one.tagName === 'H3' ? `# ${one.textContent}` : one.getAttribute('aria-label')))
const stat = (label: string) => within(screen.getByRole('group', { name: 'Where things stand' })).getByText(label).previousElementSibling!.textContent
const fill = (where: string) => row(where).querySelector<HTMLElement>('[data-fill]')!
const moving = (element: Element) => element.getAnimations({ subtree: true }).filter((animation) => animation.playState === 'running')
/** Played from script (lib/moments), not the stylesheet's, which Reduce Motion cuts to nothing in index.css. */
const scripted = (animation: Animation) => !(animation instanceof CSSAnimation || animation instanceof CSSTransition)
const pause = (ms: number) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)))
function still() {
  document.documentElement.dataset.motion = 'none'
  onTestFinished(() => void delete document.documentElement.dataset.motion)
}
/** The system asking for less motion, for the test. */
async function reduced() {
  const settled = () => new Promise((resolve) => setTimeout(resolve, 50))
  await cdp().send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  await settled()
  onTestFinished(async () => {
    await cdp().send('Emulation.setEmulatedMedia', { features: [] })
    await settled()
  })
}
/** A row answered in one tap, as a Mac's pointer does: over it, then the answer. */
async function answer(where: string, said: string) {
  await userEvent.hover(within(row(where)).getByRole('button', { name: new RegExp(`^${where}`) }))
  if (said === 'Accepted' || said === 'Declined') return userEvent.click(within(row(where)).getByRole('button', { name: said }))
  await userEvent.click(within(row(where)).getByRole('button', { name: 'More answers' }))
  await userEvent.click(within(row(where)).getByRole('menuitem', { name: said }))
}

describe('the screen', () => {
  it('opens on Out: where things stand, then Follow up now, Waiting and Asked for more', async () => {
    still()
    opened()
    expect(sheet()).toBeTruthy()
    expect(main().getAttribute('aria-label')).toBe('Out')
    expect(stat('out')).toBe('4')
    expect(stat('to follow up')).toBe('1')
    expect(stat('accepted this year')).toBe('1')
    expect(sections()).toEqual(['# Follow up now', 'The Lamp Quarterly', '# Waiting', 'Harbour Review', 'Tom Abara', '# Asked for more', 'Rosa Lindqvist'])
    // What each says: its piece, when it went, its follow-up (late, in the accent), and how long.
    expect(row('The Lamp Quarterly').textContent).toContain(`Low Tide · sent ${words('2026-09-02')} · follow-up was ${words('2026-12-01')}`)
    expect(row('The Lamp Quarterly').textContent).toContain('107 days')
    expect(row('Harbour Review').textContent).toContain(`Weather Coming · sent ${words('2026-11-03')} · follow up ${words('2027-02-01')}`)
    expect(row('Harbour Review').textContent).toContain('45 days')
    expect(row('Rosa Lindqvist').textContent).toContain(`Salt Year · asked for more ${words('2026-12-05')} · follow up ${words('2027-03-05')}`)
    expect(row('Rosa Lindqvist').textContent).toContain('13 days')
    // The bar: from the day it was sent to its follow-up day, full once that's past.
    expect(fill('Harbour Review').style.width).toBe('50%')
    expect(parseFloat(fill('Tom Abara').style.width)).toBeCloseTo(37.8, 0)
    expect(fill('The Lamp Quarterly').style.width).toBe('100%')
    expect(fill('The Lamp Quarterly').dataset.late).toBe('')
  })

  it('has Out, Answered and each piece down the side, with how many, and shows each', async () => {
    still()
    opened()
    const side = views()
    expect(side.getByRole('button', { name: 'Out 4' }).getAttribute('aria-current')).toBe('page')
    expect(side.getAllByRole('button').map(reads)).toEqual(['Out4', 'Answered3', 'Salt Year3', 'Weather Coming3', 'Low Tide1'])
    await userEvent.click(side.getByRole('button', { name: 'Answered 3' }))
    expect(main().getAttribute('aria-label')).toBe('Answered')
    expect(sections()).toEqual(['Bramble Prize', 'Pine Press', 'Gull Review'])
    expect(row('Bramble Prize').textContent).toContain(`Weather Coming · sent ${words('2026-08-15')} · accepted ${words('2026-12-10')}`)
    await userEvent.click(side.getByRole('button', { name: 'Salt Year 3' }))
    expect(main().getAttribute('aria-label')).toBe('Salt Year')
    expect(sections()).toEqual(['# Waiting', 'Tom Abara', '# Asked for more', 'Rosa Lindqvist', '# Answered', 'Pine Press'])
    // Of one piece, it doesn't say which.
    expect(row('Tom Abara').textContent).toContain(`sent ${words('2026-11-14')} · follow up ${words('2027-02-12')}`)
    expect(row('Tom Abara').textContent).not.toContain('Salt Year')
  })

  it('opens at a piece, its own, to add to and to open', async () => {
    still()
    const { onOpen } = opened({ startAt: { document: 'low' } })
    expect(main().getAttribute('aria-label')).toBe('Low Tide')
    expect(views().getByRole('button', { name: 'Low Tide 1' }).getAttribute('aria-current')).toBe('page')
    await userEvent.click(within(main()).getByRole('button', { name: 'Open Low Tide' }))
    expect(onOpen).toHaveBeenCalledWith({ document: 'low' })
  })

  it('opens at a piece not sent anywhere yet, listed while it’s shown', async () => {
    still()
    opened({ startAt: { document: 'new' } })
    expect(main().getAttribute('aria-label')).toBe('A note')
    expect(views().getByRole('button', { name: 'A note' }).getAttribute('aria-current')).toBe('page')
    expect(within(main()).getByText(/Not sent anywhere yet/)).toBeTruthy()
  })

  it('closes with Done', async () => {
    const { onClose } = opened()
    await userEvent.click(within(sheet()).getByRole('button', { name: 'Done' }))
    expect(onClose).toHaveBeenCalledOnce()
  })
})

describe('answered in one tap', () => {
  it('Accepted: kept at once, the postmark on its row, then it leaves Out and Answered counts it', async () => {
    opened()
    await pause(1600)
    await answer('Harbour Review', 'Accepted')
    expect(readSubmissions().harbour).toMatchObject({ answer: 'accepted', answered: '2026-12-18' })
    const mark = row('Harbour Review').querySelector<HTMLElement>('[data-postmark]')!
    expect(mark.textContent).toBe(`Accepted${words('2026-12-18', true)}`)
    expect(moving(mark).length).toBeGreaterThan(0)
    await expect.poll(() => screen.queryByRole('group', { name: 'Harbour Review' }), { timeout: 4000 }).toBeNull()
    await expect.poll(() => reads(views().getByRole('button', { name: /^Answered/ }))).toBe('Answered4')
    await expect.poll(() => stat('accepted this year')).toBe('2')
    await expect.poll(() => stat('out')).toBe('3')
  })

  it('Declined: no postmark; it leaves quietly', async () => {
    opened()
    await pause(1600)
    await answer('Tom Abara', 'Declined')
    expect(readSubmissions().tom).toMatchObject({ answer: 'declined', answered: '2026-12-18' })
    expect(row('Tom Abara').querySelector('[data-postmark]')).toBeNull()
    await expect.poll(() => screen.queryByRole('group', { name: 'Tom Abara' }), { timeout: 3000 }).toBeNull()
    await expect.poll(() => reads(views().getByRole('button', { name: /^Answered/ }))).toBe('Answered4')
  })

  it('Asked for more: its follow-up 90 days from today, and it moves down into Asked for more', async () => {
    opened()
    await pause(1600)
    await answer('The Lamp Quarterly', 'Asked for more')
    expect(readSubmissions().lamp).toMatchObject({ answer: 'more', answered: '2026-12-18', followUp: '2027-03-18' })
    await expect.poll(sections, { timeout: 3000 }).toEqual(['# Waiting', 'Harbour Review', 'Tom Abara', '# Asked for more', 'Rosa Lindqvist', 'The Lamp Quarterly'])
    await expect.poll(() => stat('to follow up')).toBe('0')
  })

  it('can be undone, a tap that wasn’t meant: Out as it was, its follow-up day too (the audit of 19 December)', async () => {
    still()
    opened()
    await answer('The Lamp Quarterly', 'Asked for more')
    expect(readSubmissions().lamp).toMatchObject({ answer: 'more', followUp: '2027-03-18' })
    const said = screen.getByRole('status')
    expect(said.textContent).toContain('Asked for more')
    await userEvent.click(within(said).getByRole('button', { name: 'Undo' }))
    expect(readSubmissions().lamp).toMatchObject({ answer: 'waiting', followUp: '2026-12-01' })
    expect(readSubmissions().lamp).not.toHaveProperty('answered')
    await expect.poll(sections).toEqual(['# Follow up now', 'The Lamp Quarterly', '# Waiting', 'Harbour Review', 'Tom Abara', '# Asked for more', 'Rosa Lindqvist'])
    expect(screen.queryByRole('status')).toBeNull()

    // And one answered outright.
    await answer('Tom Abara', 'Declined')
    expect(screen.getByRole('status').textContent).toContain('Declined')
    await userEvent.click(within(screen.getByRole('status')).getByRole('button', { name: 'Undo' }))
    expect(readSubmissions().tom).toMatchObject({ answer: 'waiting', followUp: '2027-02-12' })
    expect(readSubmissions().tom).not.toHaveProperty('answered')
  })

  it('Undo: an answer a later Nib knows is the one put back; the keyboard stays in the screen; and it goes with one deleted meanwhile (the review of 19 December)', async () => {
    still()
    replaceSubmissions({ ...structuredClone(SAMPLE), tom: { ...SAMPLE.tom, answer: 'shortlisted' } as All[string] })
    opened()
    await answer('Tom Abara', 'Declined')
    const undo = within(screen.getByRole('status')).getByRole('button', { name: 'Undo' })
    undo.focus()
    await userEvent.keyboard('{Enter}')
    expect(readSubmissions().tom).toMatchObject({ answer: 'shortlisted' })
    expect(sheet().contains(document.activeElement)).toBe(true)

    await answer('Harbour Review', 'Declined')
    expect(screen.getByRole('status').textContent).toContain('Harbour Review')
    // Deleted on another device, as sync brings it.
    await act(async () => removeSubmission('harbour'))
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('Withdrawn and No answer, from More answers', async () => {
    still()
    opened()
    await answer('Tom Abara', 'Withdrawn')
    expect(readSubmissions().tom).toMatchObject({ answer: 'withdrawn', answered: '2026-12-18' })
    await answer('Harbour Review', 'No answer')
    expect(readSubmissions().harbour).toMatchObject({ answer: 'silent', answered: '2026-12-18' })
    await expect.poll(sections).toEqual(['# Follow up now', 'The Lamp Quarterly', '# Asked for more', 'Rosa Lindqvist'])
  })

  // Escape with the menu open closes the menu, not the screen.
  it('More answers: the menu has the keyboard, and Escape closes only it', async () => {
    still()
    const { onClose } = opened()
    await userEvent.hover(within(row('Tom Abara')).getByRole('button', { name: /^Tom Abara/ }))
    await userEvent.click(within(row('Tom Abara')).getByRole('button', { name: 'More answers' }))
    expect(document.activeElement).toBe(within(row('Tom Abara')).getByRole('menuitem', { name: 'Asked for more' }))
    await userEvent.keyboard('{Escape}')
    expect(within(row('Tom Abara')).queryByRole('menu')).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(within(row('Tom Abara')).getByRole('button', { name: 'More answers' }))
  })

  it('with Motion off: the postmark simply appears, nothing moves, and the row goes after a moment', async () => {
    still()
    opened()
    await answer('Harbour Review', 'Accepted')
    const mark = row('Harbour Review').querySelector<HTMLElement>('[data-postmark]')!
    expect(mark.textContent).toBe(`Accepted${words('2026-12-18', true)}`)
    expect(moving(sheet())).toEqual([])
    await expect.poll(() => screen.queryByRole('group', { name: 'Harbour Review' }), { timeout: 3000 }).toBeNull()
  })

  it('without Plus too: those kept are answered, changed and removed', async () => {
    still()
    const onPlus = vi.fn()
    opened({ onPlus })
    await answer('Harbour Review', 'Declined')
    expect(readSubmissions().harbour).toMatchObject({ answer: 'declined' })
    expect(onPlus).not.toHaveBeenCalled()
  })
})

describe('the form, a sheet of its own', () => {
  it('opens from a row, changes it, and deletes it; Escape closes only the form', async () => {
    still()
    opened()
    await userEvent.click(within(row('Tom Abara')).getByRole('button', { name: /^Tom Abara/ }))
    const form = within(screen.getByRole('dialog', { name: 'Tom Abara' }))
    expect(form.getByLabelText<HTMLInputElement>('Sent').value).toBe('2026-11-14')
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Tom Abara' })).toBeNull()
    expect(sheet()).toBeTruthy()

    await userEvent.click(within(row('Tom Abara')).getByRole('button', { name: /^Tom Abara/ }))
    const again = within(screen.getByRole('dialog', { name: 'Tom Abara' }))
    await userEvent.clear(again.getByRole('textbox', { name: 'Where it went' }))
    await userEvent.type(again.getByRole('textbox', { name: 'Where it went' }), 'Tom Abara Agency')
    await userEvent.click(again.getByRole('button', { name: 'Save' }))
    expect(readSubmissions().tom).toMatchObject({ where: 'Tom Abara Agency' })
    expect(screen.queryByRole('dialog', { name: 'Tom Abara' })).toBeNull()

    await userEvent.click(within(row('Tom Abara Agency')).getByRole('button', { name: /^Tom Abara Agency/ }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Tom Abara Agency' })).getByRole('button', { name: 'Delete this submission' }))
    expect(readSubmissions().tom).toMatchObject({ gone: true })
    expect(screen.queryByRole('group', { name: 'Tom Abara Agency' })).toBeNull()
  })

  it('stays, with what’s typed in it, at a press outside it: Cancel and Escape close it (the audit of 19 December)', async () => {
    still()
    opened({ startAt: { document: 'low' } })
    await userEvent.click(within(main()).getByRole('button', { name: 'Add a submission' }))
    const form = screen.getByRole('dialog', { name: 'Add a submission' })
    await userEvent.type(within(form).getByRole('textbox', { name: 'Where it went' }), 'Granta')
    // On the dimmed screen under it, well away from the form.
    await userEvent.click(form.parentElement!, { position: { x: 12, y: 12 } })
    expect(within(screen.getByRole('dialog', { name: 'Add a submission' })).getByRole<HTMLInputElement>('textbox', { name: 'Where it went' }).value).toBe('Granta')
    await userEvent.click(within(form).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog', { name: 'Add a submission' })).toBeNull()
  })

  it('counts no days for one whose sent day is still to come (the audit of 19 December)', async () => {
    still()
    replaceSubmissions({ ...structuredClone(SAMPLE), early: { at: AT, piece: { document: 'low' }, where: 'Early Bird', sent: '2026-12-23', followUp: '2027-03-23', answer: 'waiting' } })
    opened()
    expect(row('Early Bird').textContent).toContain('0 days')
    expect(row('Early Bird').textContent).not.toContain('-')
  })

  it('adds one to a piece, sent today and followed up 90 days on, its row opening up under Waiting', async () => {
    opened({ startAt: { document: 'low' } })
    await pause(1600)
    await userEvent.click(within(main()).getByRole('button', { name: 'Add a submission' }))
    const form = within(screen.getByRole('dialog', { name: 'Add a submission' }))
    expect(form.getByText('Low Tide')).toBeTruthy()
    const add = form.getByRole<HTMLButtonElement>('button', { name: 'Add' })
    expect(add.disabled).toBe(true)
    await userEvent.type(form.getByRole('textbox', { name: 'Where it went' }), 'Granta')
    await userEvent.click(add)
    const made = Object.values(readSubmissions()).find((one) => 'where' in one && one.where === 'Granta')
    expect(made).toMatchObject({ piece: { document: 'low' }, sent: '2026-12-18', followUp: '2027-03-18', answer: 'waiting' })
    expect(sections()).toEqual(['# Follow up now', 'The Lamp Quarterly', '# Waiting', 'Granta'])
    expect(moving(row('Granta')).length).toBeGreaterThan(0)
  })

  // Past what's kept, it was dropped whole on Save, with no word: a place pasted with its guidelines, a long note (the audit of 19 December, L18).
  it('takes no more than is kept: a place of 200 characters, a note of 2,000', async () => {
    opened({ startAt: { document: 'low' } })
    await userEvent.click(within(main()).getByRole('button', { name: 'Add a submission' }))
    const form = within(screen.getByRole('dialog', { name: 'Add a submission' }))
    await userEvent.fill(form.getByRole('textbox', { name: 'Where it went' }), 'w'.repeat(250))
    await userEvent.fill(form.getByRole('textbox', { name: 'Note' }), 'n'.repeat(2100))
    await userEvent.click(form.getByRole('button', { name: 'Add' }))
    const made = Object.values(readSubmissions()).find((one) => 'where' in one && one.where?.startsWith('www'))
    expect(made).toMatchObject({ where: 'w'.repeat(200), note: 'n'.repeat(2000) })
  })

  it('draws its dates without the system’s look: with it, an iPhone keeps them wider than the sheet (the device check of 19 December)', async () => {
    opened({ startAt: { document: 'low' } })
    await userEvent.click(within(main()).getByRole('button', { name: 'Add a submission' }))
    const form = screen.getByRole('dialog', { name: 'Add a submission' })
    await userEvent.selectOptions(within(form).getByRole('combobox', { name: 'What came back' }), 'accepted')
    const dates = [...form.querySelectorAll<HTMLInputElement>('input[type="date"]')]
    expect(dates.length).toBe(3)
    for (const date of dates) expect(getComputedStyle(date).appearance).toBe('none')
  })

  it('asks for Plus to add one without it', async () => {
    still()
    const onPlus = vi.fn()
    opened({ startAt: { document: 'low' }, onPlus })
    await userEvent.click(within(main()).getByRole('button', { name: 'Add a submission' }))
    expect(onPlus).toHaveBeenCalledOnce()
    expect(screen.queryByRole('dialog', { name: 'Add a submission' })).toBeNull()
  })
})

describe('without Nib Plus, and nothing kept', () => {
  it('says what it does, with the way to Plus', async () => {
    still()
    replaceSubmissions({})
    const onPlus = vi.fn()
    opened({ onPlus })
    expect(within(sheet()).getByText('Keep track of where your writing goes')).toBeTruthy()
    expect(screen.queryByRole('navigation', { name: 'Views' })).toBeNull()
    await userEvent.click(within(sheet()).getByRole('button', { name: 'Keep track with Nib Plus' }))
    expect(onPlus).toHaveBeenCalledOnce()
  })

  it('with Plus, says how one is added', async () => {
    still()
    replaceSubmissions({})
    opened()
    expect(within(main()).getByText(/Nothing sent yet/)).toBeTruthy()
  })
})

describe('in motion', () => {
  it('opening: the rows come in one after another, the bars fill, the late one pulses, the numbers roll up', async () => {
    opened()
    const rows = [...main().querySelectorAll('[data-row]')]
    const rising = rows.map((one) => one.getAnimations()[0]?.effect?.getTiming().delay)
    expect(rising.every((delay) => typeof delay === 'number')).toBe(true)
    expect(rising).toEqual([...rising].sort((a, b) => Number(a) - Number(b)))
    expect(moving(fill('Harbour Review')).length).toBeGreaterThan(0)
    expect(fill('The Lamp Quarterly').getAnimations().length).toBe(2)
    expect(stat('out')).not.toBe('4')
    await expect.poll(() => stat('out')).toBe('4')
    await expect.poll(() => moving(sheet()).length, { timeout: 4000 }).toBe(0)
  })

  it('none of it with Motion off: all there at once', async () => {
    still()
    opened()
    expect(moving(sheet())).toEqual([])
    expect(stat('out')).toBe('4')
  })

  it('none of it with Reduce Motion', async () => {
    await reduced()
    opened()
    expect(moving(sheet()).filter(scripted)).toEqual([])
    expect(stat('out')).toBe('4')
    await answer('Harbour Review', 'Accepted')
    expect(moving(row('Harbour Review')).filter(scripted)).toEqual([])
  })

  it('moving between views: the highlight glides to the one shown', async () => {
    still()
    opened()
    const glide = screen.getByRole('navigation', { name: 'Views' }).querySelector<HTMLElement>('[data-glide]')!
    const answered = views().getByRole('button', { name: 'Answered 3' })
    await userEvent.click(answered)
    expect(glide.style.top).toBe(`${answered.offsetTop}px`)
    expect(glide.style.height).toBe(`${answered.offsetHeight}px`)
  })
})

// The review of 19 December.
describe('as it’s used', () => {
  /** Where an element is on the screen, every 25 ms for `ms`. */
  async function track(element: () => Element, ms: number) {
    const tops: number[] = []
    for (let at = 0; at < ms; at += 25) {
      tops.push(Math.round(element().getBoundingClientRect().top))
      await pause(25)
    }
    return tops
  }
  const rising = (tops: number[]) => tops.every((top, at) => at === 0 || top >= tops[at - 1] - 1)
  const falling = (tops: number[]) => tops.every((top, at) => at === 0 || top <= tops[at - 1] + 1)

  it('Tab goes from the views to the first row, then to its answers, on a Mac’s keyboard', async () => {
    still()
    opened()
    views().getByRole('button', { name: 'Low Tide 1' }).focus()
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(within(row('The Lamp Quarterly')).getByRole('button', { name: /^The Lamp Quarterly/ }))
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(within(row('The Lamp Quarterly')).getByRole('button', { name: 'Accepted' }))
  })

  it('answered from the keyboard, the next row has it', async () => {
    still()
    opened()
    within(row('Harbour Review')).getByRole('button', { name: /^Harbour Review/ }).focus()
    await userEvent.keyboard('{Tab}{Tab}{Enter}')
    expect(readSubmissions().harbour).toMatchObject({ answer: 'declined' })
    expect(document.activeElement).toBe(within(row('Tom Abara')).getByRole('button', { name: /^Tom Abara/ }))
  })

  it('a row folding away: those under it rise once, and never jump back', async () => {
    opened()
    await pause(1600)
    const from = row('Rosa Lindqvist').getBoundingClientRect().top
    await answer('Harbour Review', 'Declined')
    const tops = [from, ...(await track(() => row('Rosa Lindqvist'), 1600))]
    expect(falling(tops), tops.join(' ')).toBe(true)
    expect(tops.at(-1)).toBeLessThan(from - 20)
  })

  it('a row added: those under it go down once, and never jump up', async () => {
    opened({ startAt: { book: 'Salt Year' } })
    await pause(1600)
    await userEvent.click(within(main()).getByRole('button', { name: 'Add a submission' }))
    const form = within(screen.getByRole('dialog', { name: 'Add a submission' }))
    await userEvent.type(form.getByRole('textbox', { name: 'Where it went' }), 'Granta')
    const rosa = row('Rosa Lindqvist')
    const from = rosa.getBoundingClientRect().top
    await userEvent.click(form.getByRole('button', { name: 'Add' }))
    const tops = [from, ...(await track(() => rosa, 900))]
    expect(rising(tops), tops.join(' ')).toBe(true)
    expect(tops.at(-1)).toBeGreaterThan(from + 20)
  })

  it('a row is the same row when a section comes or goes, its moment not begun again', async () => {
    still()
    opened()
    const harbour = row('Harbour Review')
    await answer('The Lamp Quarterly', 'Asked for more')
    await expect.poll(sections).toEqual(['# Waiting', 'Harbour Review', 'Tom Abara', '# Asked for more', 'Rosa Lindqvist', 'The Lamp Quarterly'])
    expect(row('Harbour Review')).toBe(harbour)
  })

  it('a row answered in a piece’s view is answered there: no bar, and nothing left on it', async () => {
    opened({ startAt: { book: 'Salt Year' } })
    await pause(1600)
    await answer('Tom Abara', 'Declined')
    await expect.poll(sections, { timeout: 3000 }).toEqual(['# Asked for more', 'Rosa Lindqvist', '# Answered', 'Tom Abara', 'Pine Press'])
    await pause(700)
    expect(row('Tom Abara').querySelector('[data-fill]')).toBeNull()
    expect(row('Tom Abara').getAnimations({ subtree: true })).toEqual([])
    expect(getComputedStyle(row('Tom Abara')).height).not.toBe('0px')
  })
})

describe('on a phone', () => {
  const touch = (element: Element, type: string, x: number) =>
    fireEvent(element, new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 7, isPrimary: true, clientX: x, clientY: 200 }))
  const front = (where: string) => row(where).querySelector<HTMLElement>('[data-front]')!

  it('one thing at a time: Out first, with the way back to the views', async () => {
    still()
    await page.viewport(390, 844)
    opened()
    expect(main().getAttribute('aria-label')).toBe('Out')
    await userEvent.click(within(sheet()).getByRole('button', { name: 'Submissions' }))
    await userEvent.click(views().getByRole('button', { name: 'Answered 3' }))
    expect(main().getAttribute('aria-label')).toBe('Answered')
  })

  it('a row swiped follows the finger, and stays open on the answers past half of them, or springs back', async () => {
    still()
    await page.viewport(390, 844)
    opened()
    const harbour = front('Harbour Review')
    touch(harbour, 'pointerdown', 300)
    touch(harbour, 'pointermove', 280)
    touch(harbour, 'pointermove', 250)
    expect(harbour.style.transform).toBe('translateX(-50px)')
    touch(harbour, 'pointerup', 250)
    expect(harbour.style.transform).toBe('translateX(0px)')

    touch(harbour, 'pointerdown', 300)
    touch(harbour, 'pointermove', 250)
    touch(harbour, 'pointermove', 100)
    touch(harbour, 'pointerup', 100)
    const answers = row('Harbour Review').querySelector<HTMLElement>('[data-answers]')!
    expect(harbour.style.transform).toBe(`translateX(-${answers.offsetWidth}px)`)
    // A swipe opens no form.
    expect(screen.queryByRole('dialog', { name: 'Harbour Review' })).toBeNull()
    await userEvent.click(within(row('Harbour Review')).getByRole('button', { name: 'Declined' }))
    expect(readSubmissions().harbour).toMatchObject({ answer: 'declined' })
  })

  it('answered from its swiped-open answers, the row slides back over them, so its moment plays on the row (the device check of 19 December)', async () => {
    still()
    await page.viewport(390, 844)
    opened()
    const harbour = front('Harbour Review')
    touch(harbour, 'pointerdown', 300)
    touch(harbour, 'pointermove', 250)
    touch(harbour, 'pointermove', 100)
    touch(harbour, 'pointerup', 100)
    expect(harbour.style.transform).not.toBe('translateX(0px)')
    await userEvent.click(within(row('Harbour Review')).getByRole('button', { name: 'Accepted' }))
    expect(row('Harbour Review').querySelector('[data-postmark]')).toBeTruthy()
    expect(harbour.style.transform).toBe('translateX(0px)')
  })

  it('answered elsewhere while it’s swiped open, as sync brings it, the row slides back over its answers (the review of 19 December)', async () => {
    still()
    await page.viewport(390, 844)
    opened()
    await userEvent.click(within(sheet()).getByRole('button', { name: 'Submissions' }))
    await userEvent.click(views().getByRole('button', { name: /^Weather Coming/ }))
    const harbour = front('Harbour Review')
    touch(harbour, 'pointerdown', 300)
    touch(harbour, 'pointermove', 250)
    touch(harbour, 'pointermove', 100)
    touch(harbour, 'pointerup', 100)
    expect(harbour.style.transform).not.toBe('translateX(0px)')
    const all = readSubmissions()
    act(() => replaceSubmissions({ ...all, harbour: { ...all.harbour, answer: 'accepted', answered: '2026-12-18' } }))
    expect(front('Harbour Review').style.transform).toBe('translateX(0px)')
  })

  it('a key a moment after a swipe is the writer’s own: no click comes after a swipe to be kept from (the review of 19 December)', async () => {
    still()
    await page.viewport(390, 844)
    opened()
    const harbour = front('Harbour Review')
    touch(harbour, 'pointerdown', 300)
    touch(harbour, 'pointermove', 280)
    touch(harbour, 'pointerup', 280)
    await new Promise((resolve) => setTimeout(resolve, 500))
    harbour.querySelector<HTMLElement>('button')!.focus()
    await userEvent.keyboard('{Enter}')
    expect(screen.getByRole('dialog', { name: 'Harbour Review' })).toBeTruthy()
  })
})
