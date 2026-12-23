// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'

vi.mock('../lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/platform')>()), nativeApp: true }))

const { WriterType } = await import('./WriterType')
const { WriterTypeSheet } = await import('./WriterTypeSheet')
const { FEATURES, TYPE_FEATURES, setFeatures, DEFAULT_FEATURES } = await import('../lib/features')
const { buddyAsked, buddyOn, setBuddy } = await import('../lib/buddy')
const { SWITCHES, SWITCH_NAMES } = await import('../lib/featureList')

const stored = () => JSON.parse(localStorage.getItem('nib-features') ?? 'null')
const kind = (name: string) => screen.getByRole('radio', { name: new RegExp(`^${name}`) })
const chip = (name: string) => screen.getByRole('switch', { name })
const on = () => screen.getAllByRole('switch').filter((one) => one.getAttribute('aria-checked') === 'true').map((one) => one.textContent)

beforeEach(() => {
  localStorage.clear()
  act(() => setFeatures(DEFAULT_FEATURES))
  localStorage.clear()
})
afterEach(cleanup)

describe('How do you write?', () => {
  it('has a switch for every feature and Inkwell, each in a group', () => {
    render(<WriterType />)
    expect(SWITCHES.filter((one) => one !== 'inkwell').sort()).toEqual([...FEATURES].sort())
    expect(screen.getAllByRole('switch').map((one) => one.textContent)).toEqual(SWITCHES.map((one) => SWITCH_NAMES[one]))
    expect(screen.getAllByRole('group').map((one) => one.getAttribute('aria-label'))).toEqual(['What you write', 'While you write', 'Keeping going', 'Sharing'])
  })

  // The owner's word, 14 December: All-rounder no longer turns Inkwell on, and says so.
  // And Stamps, which no kind turns on (lib/features): the owner's word, 14 December, after the round.
  it('says All-rounder is every feature, and Inkwell and Stamps their own choice', () => {
    render(<WriterType />)
    expect(kind('All-rounder').textContent).toBe('All-rounderEvery feature on. Inkwell and Stamps are their own choice.')
  })

  it('for a writer from before, shows what they have, as Custom, the fifth, and stamps off', () => {
    render(<WriterType />)
    expect(screen.getAllByRole('radio').filter((one) => one.getAttribute('aria-checked') === 'true').map((one) => one.textContent)).toEqual(['CustomYour own mix of what’s below.'])
    expect(screen.getByText('Custom: your own mix, below. Pick a kind to start again from it, or change anything you like.')).toBeTruthy()
    expect(chip('Books').getAttribute('aria-checked')).toBe('true')
    expect(chip('Stamps').getAttribute('aria-checked')).toBe('false')
    expect(chip('To-dos').getAttribute('aria-checked')).toBe('false')
  })

  // Only Inkwell's own question turns it on or off (the owner's word, 14 December): a kind leaves it as it was.
  it('turns on what a kind of writer starts with, and keeps it, leaving Inkwell as it was', () => {
    render(<WriterType />)
    fireEvent.click(kind('Note-taker'))
    expect(kind('Note-taker').getAttribute('aria-checked')).toBe('true')
    expect(on()).toEqual(['To-dos', 'Voice notes', 'Templates', 'Reminders and expiry dates', 'Share a draft'])
    expect(stored()).toEqual(TYPE_FEATURES.notes)
    expect(buddyAsked()).toBe(false)

    fireEvent.click(kind('Author'))
    expect(buddyAsked()).toBe(false)
    act(() => setBuddy(true))
    fireEvent.click(kind('Note-taker'))
    expect(buddyOn()).toBe(true)
    fireEvent.click(kind('Author'))
    expect(on()).toEqual(['Books', 'Templates', 'Inkwell', 'Read aloud', 'Style check', 'Notes to self', 'Focus sounds', 'Sprints and goals', 'Tabs and side by side', 'Daily goal', 'Share a draft', 'Writing groups', 'Submissions'])
    expect(buddyOn()).toBe(true)
    expect(kind('Author').getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText('Author: what’s on is below. Change anything you like.')).toBeTruthy()
  })

  it('lets any switch be changed there and then: the mix is then the writer’s own, and a kind again if changed back', () => {
    render(<WriterType />)
    fireEvent.click(kind('Screenwriter'))
    fireEvent.click(chip('Style check'))
    expect(chip('Style check').getAttribute('aria-checked')).toBe('true')
    expect(stored().styleCheck).toBe(true)
    expect(kind('Screenwriter').getAttribute('aria-checked')).toBe('false')
    expect(kind('Custom').getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText('Custom: your own mix, below. Pick a kind to start again from it, or change anything you like.')).toBeTruthy()
    fireEvent.click(chip('Style check'))
    expect(kind('Screenwriter').getAttribute('aria-checked')).toBe('true')
    // Back to a kind's start, there's no Custom to show.
    expect(screen.getAllByRole('radio')).toHaveLength(4)
    // Inkwell's switch is there, kept where it always was (lib/buddy), and no kind's say.
    fireEvent.click(chip('Inkwell'))
    expect(buddyOn()).toBe(true)
    expect(kind('Screenwriter').getAttribute('aria-checked')).toBe('true')
    fireEvent.click(chip('Inkwell'))
    expect(buddyOn()).toBe(false)
    expect(kind('Screenwriter').getAttribute('aria-checked')).toBe('true')
  })

  // One stop for Tab, and the arrow keys between them, as radio buttons are: and kept from the welcome under them, whose
  // own arrow keys turn its pages (the break attempt of 13 December).
  it('moves between the kinds with the arrow keys, picking each, and keeps the key to itself', () => {
    const above = vi.fn()
    render(
      <div onKeyDown={above}>
        <WriterType />
      </div>,
    )
    // A writer from before has their own mix, Custom, the fifth: Tab stops there, and an arrow key goes on round.
    const mixed = screen.getAllByRole('radio')
    expect(mixed.map((one) => one.tabIndex)).toEqual([-1, -1, -1, -1, 0])
    mixed[4].focus()
    fireEvent.keyDown(mixed[4], { key: 'ArrowRight' })
    expect(screen.getAllByRole('radio')).toHaveLength(4)
    const kinds = screen.getAllByRole('radio')
    expect(document.activeElement).toBe(kinds[0])
    expect(kinds.map((one) => one.tabIndex)).toEqual([0, -1, -1, -1])
    fireEvent.keyDown(kinds[0], { key: 'ArrowRight' })
    expect(document.activeElement).toBe(kinds[1])
    expect(kinds.map((one) => one.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false', 'false'])
    expect(kinds.map((one) => one.tabIndex)).toEqual([-1, 0, -1, -1])
    fireEvent.keyDown(kinds[1], { key: 'ArrowUp' })
    expect(document.activeElement).toBe(kinds[0])
    fireEvent.keyDown(kinds[0], { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(kinds[3])
    expect(kinds[3].getAttribute('aria-checked')).toBe('true')
    fireEvent.keyDown(kinds[3], { key: 'ArrowDown' })
    expect(document.activeElement).toBe(kinds[0])
    expect(above).not.toHaveBeenCalled()
    // Any other key goes on up.
    fireEvent.keyDown(kinds[0], { key: 'Escape' })
    expect(above).toHaveBeenCalledTimes(1)
  })

  // Stamps are in no kind, on or off: off till a writer turns them on, and a kind picked after that would have turned them
  // off again with nothing said, the day's pack and coins with them (the break attempt of 13 December).
  it('has stamps in no kind: off till turned on, and then left on by a kind picked after, which is still that kind', () => {
    render(<WriterType />)
    for (const name of ['Note-taker', 'Author', 'Screenwriter', 'All-rounder']) {
      fireEvent.click(kind(name))
      expect(chip('Stamps').getAttribute('aria-checked'), name).toBe('false')
    }
    fireEvent.click(chip('Stamps'))
    expect(kind('All-rounder').getAttribute('aria-checked')).toBe('true')
    for (const name of ['Note-taker', 'Author', 'Screenwriter', 'All-rounder']) {
      fireEvent.click(kind(name))
      expect(chip('Stamps').getAttribute('aria-checked'), name).toBe('true')
      expect(kind(name).getAttribute('aria-checked'), name).toBe('true')
    }
    expect(stored().stamps).toBe(true)
  })
})

describe('How do you write?, asked once of a writer from before', () => {
  it('says the switches are theirs, and is answered with Done', () => {
    vi.useFakeTimers({ toFake: ['performance'] })
    onTestFinished(() => void vi.useRealTimers())
    const onDone = vi.fn()
    const onClose = vi.fn()
    render(<WriterTypeSheet collector={false} onDone={onDone} onClose={onClose} />)
    const sheet = within(screen.getByRole('dialog', { name: 'How do you write?' }))
    expect(sheet.getByText(/^Nib now has only what you pick\./)).toBeTruthy()
    expect(sheet.queryByText(/Stamps are off to begin with/)).toBeNull()
    // Past its first second, in which a tap on it reaches nothing (components/Sheet).
    vi.advanceTimersByTime(1000)
    fireEvent.click(sheet.getByRole('button', { name: 'Done' }))
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(onClose).not.toHaveBeenCalled()
  })

  it('tells a collector of stamps where theirs went', () => {
    render(<WriterTypeSheet collector onDone={vi.fn()} onClose={vi.fn()} />)
    expect(screen.getByText(/Stamps are off to begin with, and yours are kept: turn Stamps on under Keeping going to have them back\.$/)).toBeTruthy()
  })
})
