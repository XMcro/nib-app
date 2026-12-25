// @vitest-environment jsdom
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { useState, type ComponentProps } from 'react'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { setFeature, setFeatures, TYPE_FEATURES } from '../lib/features'
import userEvent from '@testing-library/user-event'
import type { Entitlement } from '../lib/plus'
import type { Sync } from '../sync'

// Settings as it is inside the iOS app, where Plus is sold.
vi.mock('../lib/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/platform')>()),
  nativeApp: true,
}))
vi.mock('../lib/plus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/plus')>()),
  store: { products: vi.fn(async () => ({ products: [] })), purchase: vi.fn(), restore: vi.fn(), manage: vi.fn() },
}))

// The year's card: jsdom draws no canvas, and nothing is handed over.
vi.mock('./yearCard', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./yearCard')>()),
  drawCard: vi.fn(async () => ({ png: new Blob(['png'], { type: 'image/png' }), src: 'data:image/png;base64,', title: 'Your writing so far', alt: 'The card' })),
}))
vi.mock('../lib/download', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/download')>()), download: vi.fn() }))

const { Settings } = await import('./Settings')
const { PLUS_MARKS, SWITCH_LINES, SWITCH_NAMES, SWITCHES } = await import('../lib/featureList')
const { YearCardOffer } = await import('./Goals')
const { store } = await import('../lib/plus')
const { download } = await import('../lib/download')
const { dailyCardsOn } = await import('../lib/dailyCards')

/** Settings opens from a gear elsewhere (App's \`openTo\`); this stands in for it. */
function WithGear(props: ComponentProps<typeof Settings>) {
  const [openTo, setOpenTo] = useState<ComponentProps<typeof Settings>['openTo']>(null)
  return (
    <>
      <button aria-label="Settings" onClick={() => setOpenTo({ view: 'main', at: Date.now() })} />
      <Settings {...props} openTo={props.openTo ?? openTo} />
    </>
  )
}

const SYNC_OFF: Sync = { status: { state: 'off' }, code: null, known: true, create: async () => '', join: async () => {}, turnOff: async () => {}, wipe: async () => {}, changeCode: async () => '', signing: async () => null, requireSigned: async () => {}, filesRoom: async () => null, manual: false, setManual: () => {}, syncNow: () => {}, refetch: async () => {}, inboxAddress: async () => undefined, newInboxAddress: async () => ({ address: '', clipper: '' }), endInbox: async () => {} }

const props = (plus: Entitlement) => ({
  theme: 'system' as const,
  canExportCurrent: true,
  subscription: plus,
  plus: plus.active,
  sync: SYNC_OFF,
  onThemeChange: vi.fn(),
  onExport: vi.fn(),
  onExportCurrent: vi.fn(),
  onExportCurrentAs: vi.fn(),
  goal: 0,
  onGoalChange: vi.fn(),
  onImport: vi.fn(),
  onBackup: vi.fn(),
  onRestore: vi.fn(),
  onPlusChange: vi.fn(),
})

async function open(plus: Entitlement, { goal = 0, written = 0, onGoalChange = vi.fn() } = {}) {
  const onExportCurrentAs = vi.fn()
  render(
    <WithGear
      theme="system"
      canExportCurrent
      subscription={plus}
      plus={plus.active}
      sync={SYNC_OFF}
      onThemeChange={vi.fn()}
      onExport={vi.fn()}
      onExportCurrent={vi.fn()}
      onExportCurrentAs={onExportCurrentAs}
      goal={goal}
      written={written}
      onGoalChange={onGoalChange}
      onImport={vi.fn()}
      onBackup={vi.fn()}
      onRestore={vi.fn()}
      onPlusChange={vi.fn()}
    />,
  )
  await userEvent.click(screen.getByLabelText('Settings'))
  return onExportCurrentAs
}

describe('Features in the app', () => {
  it('says where a screenplay is started, as it is here', async () => {
    render(<WithGear {...props({ active: false })} />)
    await userEvent.click(screen.getByLabelText('Settings'))
    await userEvent.click(screen.getByRole('button', { name: /^Features,/ }))
    expect(screen.getByText('A page set out as a script as you type, from + Screenplay in Pages.')).toBeTruthy()
  })
  // 1.10.18's Note-taker had tabs on: still a Note-taker, every switch as it was.
  it('still calls a Note-taker from 1.10.18 a Note-taker, tabs and all, and Note-taker tapped again changes nothing', async () => {
    const then = { ...TYPE_FEATURES.notes, tabs: true }
    setFeatures(then)
    // As lib/features found the switches when this version first opened (decided as Nib opens: here, before this test).
    localStorage.setItem('nib-features-earlier', 'notes')
    localStorage.setItem('nib-buddy', 'off')
    onTestFinished(() => ['nib-features', 'nib-features-earlier', 'nib-buddy'].forEach((key) => localStorage.removeItem(key)))
    render(<WithGear {...props({ active: false })} />)
    await userEvent.click(screen.getByLabelText('Settings'))
    expect(screen.getByRole('button', { name: /^Features, Note-taker$/ })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: /^Features,/ }))
    expect(screen.getByRole('radio', { name: /^Note-taker/ }).getAttribute('aria-checked')).toBe('true')
    await userEvent.click(screen.getByRole('radio', { name: /^Note-taker/ }))
    expect(JSON.parse(localStorage.getItem('nib-features')!)).toEqual(then)
  })
})

describe('Word, PDF and HTML export in the app', () => {
  it('exports with Plus', async () => {
    const onExportCurrentAs = await open({ active: true })
    await userEvent.click(screen.getByRole('button', { name: /^Import & export,/ }))
    await userEvent.click(screen.getByRole('button', { name: 'PDF' }))
    expect(onExportCurrentAs).toHaveBeenCalledWith('pdf')
    await userEvent.click(screen.getByRole('button', { name: 'Word' }))
    expect(onExportCurrentAs).toHaveBeenCalledWith('docx')
  })

  it('without Plus, shows the formats marked Plus and leads to Billing instead of exporting', async () => {
    const onExportCurrentAs = await open({ active: false })
    await userEvent.click(screen.getByRole('button', { name: /^Import & export,/ }))
    expect(screen.getByText('Export this one as').parentElement!.textContent).toContain('Plus')
    await userEvent.click(screen.getByRole('button', { name: 'HTML' }))
    expect(onExportCurrentAs).not.toHaveBeenCalled()
    expect(await screen.findByText('Restore purchases')).toBeTruthy()
    expect(screen.getByText('Word, PDF and HTML export are part of Nib Plus. Markdown export is free, always.')).toBeTruthy()
  })
})

// Where free notes are kept, said plainly, with the way to Nib Plus's backup (copy draft §40). jsdom is taken for an iPhone (lib/platform deviceKind).
describe('Where your notes are kept', () => {
  const ONLY_HERE = 'Your notes are only on this iPhone and its backups. Downloading a backup is free, below. Nib Plus keeps an encrypted copy off this iPhone, and your iPad and Mac in step.'

  it('is said at the top of Sync & backup and on its tile, without Plus and with sync off, with one tap to Nib Plus saying why', async () => {
    await open({ active: false })
    const tile = screen.getByRole('button', { name: /^Sync & backup,/ })
    expect(tile.textContent).toContain('Only on this iPhone')
    expect(tile.textContent).not.toContain('Sync off')
    await userEvent.click(tile)
    expect(screen.getByText(ONLY_HERE)).toBeTruthy()
    // Above sync and the backups, the free one among them.
    expect(screen.getByText(ONLY_HERE).compareDocumentPosition(screen.getByRole('button', { name: 'Download a full backup' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Back up with Nib Plus' }))
    expect(screen.getByRole('heading', { name: 'Nib Plus' })).toBeTruthy()
    expect(screen.getByText('Nib Plus keeps an encrypted copy of your library off this iPhone, and puts it on your iPad and Mac too.')).toBeTruthy()
  })

  it('isn’t said with a Nib Plus subscription', async () => {
    await open({ active: true })
    const tile = screen.getByRole('button', { name: /^Sync & backup,/ })
    expect(tile.textContent).toContain('Sync off')
    await userEvent.click(tile)
    expect(screen.queryByText(ONLY_HERE)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Back up with Nib Plus' })).toBeNull()
  })

  it('isn’t said with sync on: the library is elsewhere too', async () => {
    render(<WithGear {...props({ active: false })} sync={{ ...SYNC_OFF, code: 'AAAA-BBBB-CCCC-DDDD-EEEE-FFFF', status: { state: 'synced' } }} />)
    await userEvent.click(screen.getByLabelText('Settings'))
    const tile = screen.getByRole('button', { name: /^Sync & backup,/ })
    expect(tile.textContent).toContain('Synced')
    await userEvent.click(tile)
    expect(screen.queryByText(ONLY_HERE)).toBeNull()
  })
})

// Every row marked Plus says on Nib Plus why it sent you there (copy draft §40).
describe('Rows marked Plus', () => {
  it('Backup to a folder says what it is on Nib Plus', async () => {
    await open({ active: false })
    await userEvent.click(screen.getByRole('button', { name: /^Sync & backup,/ }))
    await userEvent.click(screen.getByRole('button', { name: /^Backup to a folder/ }))
    expect(screen.getByRole('heading', { name: 'Nib Plus' })).toBeTruthy()
    expect(screen.getByText('A backup once a day to a folder you choose, on iCloud Drive, Dropbox or a drive, is part of Nib Plus.')).toBeTruthy()
  })

  it('Sync’s See Nib Plus says sync is part of it', async () => {
    await open({ active: false })
    await userEvent.click(screen.getByRole('button', { name: /^Sync & backup,/ }))
    await userEvent.click(screen.getByRole('button', { name: /^Sync\s?Keeps/ }))
    await userEvent.click(screen.getByRole('button', { name: 'See Nib Plus' }))
    expect(screen.getByText('Sync between your iPhone, iPad and Mac is part of Nib Plus.')).toBeTruthy()
  })
})

// Read aloud is Nib Plus, and the voice it reads in comes with it (lib/voices).
// Writing groups were reached only from Commands, which an iPhone's library doesn't have (the audit of 2026-11-29).
describe('Writing groups', () => {
  it('are a row in Import & export, beside your blog, that opens them in the library', async () => {
    const onGroups = vi.fn()
    render(<WithGear {...props({ active: false })} onGroups={onGroups} />)
    await userEvent.click(screen.getByLabelText('Settings'))
    expect(screen.getByRole('button', { name: /^Import & export,/ }).textContent).toContain('Export, import, your blog, writing groups')
    await userEvent.click(screen.getByRole('button', { name: /^Import & export,/ }))
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: /^Writing groups/ }))
    expect(onGroups).toHaveBeenCalledOnce()
    expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull()
  })

  it('are found by search', async () => {
    render(<WithGear {...props({ active: false })} onGroups={vi.fn()} />)
    await userEvent.click(screen.getByLabelText('Settings'))
    await userEvent.type(screen.getByRole('searchbox'), 'groups')
    // Their row in Import & export, and their switch in Features.
    const found = () => screen.getAllByRole('button', { name: /^Writing groups/ }).map((one) => one.textContent)
    // Still both with the switch off, for a writer in a group: their row is kept then, so search finds it (the break attempt of 13 December).
    act(() => setFeature('groups', false))
    expect(found()).toEqual(expect.arrayContaining([expect.stringContaining('Import & export'), expect.stringContaining('Features')]))
    act(() => setFeature('groups', true))
    expect(screen.getAllByRole('button', { name: /^Writing groups/ }).map((found) => found.textContent)).toEqual(expect.arrayContaining([expect.stringContaining('Import & export'), expect.stringContaining('Features')]))
  })
})

describe('Read aloud’s voice', () => {
  it('is chosen in Writing with Plus, on a page of its own', async () => {
    await open({ active: true })
    await userEvent.click(screen.getByRole('button', { name: /^Writing,/ }))
    await userEvent.click(screen.getByRole('button', { name: /^Voice/ }))
    expect(await screen.findByRole('heading', { name: 'Read aloud' })).toBeTruthy()
    expect(await screen.findByRole('radio', { name: /^Automatic/ })).toBeTruthy()
  })

  it('without Plus, is marked Plus and leads to Nib Plus', async () => {
    await open({ active: false })
    await userEvent.click(screen.getByRole('button', { name: /^Writing,/ }))
    const row = screen.getByRole('button', { name: /^Voice/ })
    expect(row.textContent).toContain('Plus')
    await userEvent.click(row)
    expect(await screen.findByText('Restore purchases')).toBeTruthy()
  })
})

describe('Goals', () => {
  it('shows today’s words toward the goal on its tile, and only the goal with none set', async () => {
    await open({ active: true }, { goal: 500, written: 312 })
    const tile = screen.getByRole('button', { name: /^Goals,/ })
    expect(tile.getAttribute('aria-label')).toBe('Goals, 500 a day')
    expect(tile.textContent).toContain('312 written today')
    expect(tile.textContent).toContain('62%')
    cleanup()

    await open({ active: true })
    expect(screen.getByRole('button', { name: /^Goals,/ }).textContent).not.toContain('%')
  })

  it('sets the daily goal in words with Plus, in the Goals view', async () => {
    const onGoalChange = vi.fn()
    await open({ active: true }, { onGoalChange })
    await userEvent.click(screen.getByRole('button', { name: /Goals/ }))
    await userEvent.type(screen.getByLabelText('Daily goal, in words'), '5')
    expect(onGoalChange).toHaveBeenLastCalledWith(5)
  })

  it('shows the words written each day, from this device’s calendar', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-04T12:00:00') }) // noon: the test's days can't change under it
    onTestFinished(() => void vi.useRealTimers())
    const today = new Date()
    const day = (back: number) => {
      const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back)
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    }
    localStorage.setItem('nib-goal-calendar', JSON.stringify({ [day(0)]: 400, [day(3)]: 1200 }))
    await open({ active: true }, { goal: 500 })
    expect(screen.getByRole('button', { name: /Goals/ }).textContent).toContain('500 a day')
    await userEvent.click(screen.getByRole('button', { name: /Goals/ }))
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('1,600 words on 2 days in the last 26 weeks')
    expect(screen.getByTitle(/: 1,200 words$/)).toBeTruthy()
    localStorage.clear()
  })

  it('shows the year’s stats under the calendar, with Plus', async () => {
    // Friday 20 November 2026.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-20T12:00:00') })
    onTestFinished(() => void vi.useRealTimers())
    localStorage.setItem('nib-goal-calendar', JSON.stringify({ '2026-11-03': 1200, '2026-11-18': 100, '2026-11-19': 300, '2026-11-20': 250 }))
    localStorage.setItem('nib-goal-folders', JSON.stringify({ '2026-11-19': { Novel: 300 }, '2026-11-20': { '': 250 } }))
    const hours = Array<number>(24).fill(0)
    hours[21] = 400
    localStorage.setItem('nib-goal-hours', JSON.stringify({ day: '2026-11-20', last: 250, years: { 2026: hours } }))
    await open({ active: true })
    await userEvent.click(screen.getByRole('button', { name: /Goals/ }))
    const row = (name: string) => screen.getByText(name).nextElementSibling?.textContent
    expect(row('This week')).toBe('650 words')
    expect(row('2026 so far')).toBe('1,850 words on 4 days')
    expect(row('Best day')).toMatch(/: 1,200 words$/)
    expect(row('Longest run')).toBe('3 days')
    expect(row('Run going now')).toBe('3 days')
    expect(row('Busiest hour')).toMatch(/9.*to.*10/)
    expect(row('Novel')).toBe('300 words')
    expect(row('In no folder')).toBe('250 words')
    localStorage.clear()
  })

  // Every device's words (lib/dayWords calendarEverywhere): the books, folders and hours are this device's alone.
  it('counts every device’s words in the calendar and the stats, and says so', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-20T12:00:00') })
    onTestFinished(() => void vi.useRealTimers())
    localStorage.setItem('nib-goal-calendar', JSON.stringify({ '2026-11-19': 300 }))
    localStorage.setItem('nib-day-words', JSON.stringify({ macmacmacmac0002: { '2026-11-19': 200, '2026-11-20': 650 } }))
    await open({ active: true })
    await userEvent.click(screen.getByRole('button', { name: /Goals/ }))
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('1,150 words on 2 days in the last 26 weeks')
    const row = (name: string) => screen.getByText(name).nextElementSibling?.textContent
    expect(row('2026 so far')).toBe('1,150 words on 2 days')
    expect(row('Best day')).toMatch(/: 650 words$/)
    expect(row('Run going now')).toBe('2 days')
    expect(screen.getByText(/^1,150 words on 2 days in the last 26 weeks\. From all your devices\.$/)).toBeTruthy()
    expect(screen.getByText(/^Words from all your devices\. Books, folders and hours/)).toBeTruthy()
    localStorage.clear()
  })

  it('offers the year’s card in December, free, and hands it over', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-12T12:00:00') })
    onTestFinished(() => void vi.useRealTimers())
    localStorage.setItem('nib-goal-calendar', JSON.stringify({ '2026-10-02': 400, '2026-12-11': 250 }))
    await open({ active: false })
    await userEvent.click(screen.getByRole('button', { name: /Goals/ }))
    await userEvent.click(screen.getByRole('button', { name: /Your writing so far/ }))
    expect(screen.getByAltText('The card')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Share…' }))
    expect(download).toHaveBeenCalledWith(expect.any(Blob), 'Your writing so far 2026.png', 'image/png')
    localStorage.clear()
  })

  it('offered unasked, shows the card at once, to share or put off', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-12T12:00:00') })
    onTestFinished(() => void vi.useRealTimers())
    localStorage.setItem('nib-goal-calendar', JSON.stringify({ '2026-12-11': 250 }))
    const onDone = vi.fn()
    const onAnswer = vi.fn()
    render(<YearCardOffer onAnswer={onAnswer} onDone={onDone} />)
    expect(screen.getByRole('heading', { name: 'Your 2026, as a card' })).toBeTruthy()
    expect(await screen.findByAltText('The card')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Share…' }))
    expect(download).toHaveBeenLastCalledWith(expect.any(Blob), 'Your writing so far 2026.png', 'image/png')
    expect(onAnswer).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: 'Not now' }))
    expect(onDone).toHaveBeenCalled()
    expect(onAnswer).toHaveBeenCalledTimes(2)
    localStorage.clear()
  })

  it('offers no card before December, or with nothing written', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-20T12:00:00') })
    onTestFinished(() => void vi.useRealTimers())
    localStorage.setItem('nib-goal-calendar', JSON.stringify({ '2026-11-19': 250 }))
    await open({ active: true })
    await userEvent.click(screen.getByRole('button', { name: /Goals/ }))
    expect(screen.queryByRole('button', { name: /Your writing so far/ })).toBeNull()
    localStorage.clear()
  })

  // The audit of 12 December (U13): they came up every day, and couldn't be turned off.
  it('turns today’s coins and pack coming up by themselves off and on, on this device', async () => {
    // With stamps on (lib/features): off, there are no cards to come up, and no switch for them.
    localStorage.setItem('nib-features', JSON.stringify({ stamps: true }))
    onTestFinished(() => localStorage.removeItem('nib-features'))
    await open({ active: false })
    await userEvent.click(screen.getByRole('button', { name: /Goals/ }))
    const toggle = screen.getByRole('switch', { name: 'Today’s coins and pack as Nib opens' })
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    await userEvent.click(toggle)
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    expect(dailyCardsOn()).toBe(false)
    await userEvent.click(toggle)
    expect(dailyCardsOn()).toBe(true)
  })

  // Copy draft §40, approved 14 December: each switch's part of Nib Plus after its name, said as its description, and
  // what the marks mean under the last group; none of it once Nib Plus is on.
  it('marks each switch Plus or Partly Plus without Nib Plus, and none with it', async () => {
    await open({ active: false })
    await userEvent.click(screen.getByRole('button', { name: /^Features,/ }))
    const settings = within(screen.getByRole('dialog', { name: 'Settings' }))
    for (const one of SWITCHES) {
      const row = settings.getByRole('switch', { name: SWITCH_NAMES[one] })
      const mark = PLUS_MARKS[one]
      expect(row.getAttribute('aria-describedby')?.split(' ').map((id) => document.getElementById(id)?.textContent), SWITCH_NAMES[one]).toEqual(
        [mark, SWITCH_LINES[one]].filter(Boolean),
      )
    }
    expect(settings.getByRole('switch', { name: 'Read aloud', description: /^Plus / })).toBeTruthy()
    expect(settings.getByRole('switch', { name: 'Books', description: /^Partly Plus / })).toBeTruthy()
    expect(settings.getByRole('switch', { name: 'To-dos', description: SWITCH_LINES.todos })).toBeTruthy()
    expect(settings.getByText('These switches are for this device. Plus means it’s part of Nib Plus. Partly Plus means it’s free, with more in Nib Plus.')).toBeTruthy()
    cleanup()

    await open({ active: true })
    await userEvent.click(screen.getByRole('button', { name: /^Features,/ }))
    const paid = within(screen.getByRole('dialog', { name: 'Settings' }))
    expect(paid.getByRole('switch', { name: 'Read aloud', description: SWITCH_LINES.readAloud })).toBeTruthy()
    expect(paid.queryByText('Partly Plus')).toBeNull()
    expect(paid.queryByText('Plus', { exact: true })).toBeNull()
    expect(paid.getByText('These switches are for this device.')).toBeTruthy()
  })

  it('has Stamps in Features, off till turned on, and with them off no switch for the day’s cards nor a daily reminder in Goals', async () => {
    localStorage.removeItem('nib-features')
    onTestFinished(() => localStorage.removeItem('nib-features'))
    await open({ active: false })
    await userEvent.click(screen.getByRole('button', { name: /Goals/ }))
    expect(screen.queryByRole('switch', { name: 'Today’s coins and pack as Nib opens' })).toBeNull()
    expect(screen.queryByRole('switch', { name: 'Daily reminder' })).toBeNull()
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Settings' })).getByRole('button', { name: 'Settings' }))
    await userEvent.click(screen.getByRole('button', { name: /^Features,/ }))
    const stamps = screen.getByRole('switch', { name: 'Stamps' })
    expect(stamps.getAttribute('aria-checked')).toBe('false')
    await userEvent.click(stamps)
    expect(stamps.getAttribute('aria-checked')).toBe('true')
    expect(JSON.parse(localStorage.getItem('nib-features')!).stamps).toBe(true)
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Settings' })).getByRole('button', { name: 'Settings' }))
    await userEvent.click(screen.getByRole('button', { name: /Goals/ }))
    expect(screen.getByRole('switch', { name: 'Today’s coins and pack as Nib opens' })).toBeTruthy()
  })

  it('without Plus, sets the daily goal, and the calendar leads to Billing', async () => {
    const onGoalChange = vi.fn()
    await open({ active: false }, { onGoalChange })
    await userEvent.click(screen.getByRole('button', { name: /Goals/ }))
    await userEvent.type(screen.getByLabelText('Daily goal, in words'), '5')
    expect(onGoalChange).toHaveBeenLastCalledWith(5)
    expect(screen.queryByRole('img')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: /Words each day/ }))
    expect(await screen.findByText('Restore purchases')).toBeTruthy()
  })

  it('opens at Billing when asked to from elsewhere', async () => {
    const { rerender } = render(<WithGear {...props({ active: false })} />)
    expect(screen.queryByText('Restore purchases')).toBeNull()
    rerender(<WithGear {...props({ active: false })} openTo={{ view: 'billing', at: 1 }} />)
    expect(await screen.findByText('Restore purchases')).toBeTruthy()
  })

  // Its welcome's badge lands in the library or on the gear, which Settings
  // would otherwise be covering.
  it('makes way for the welcome once Plus is on', async () => {
    vi.mocked(store.restore).mockResolvedValueOnce({ active: true })
    const shown = props({ active: false })
    render(<WithGear {...shown} openTo={{ view: 'billing', at: 1 }} />)
    await userEvent.click(await screen.findByText('Restore purchases'))
    await vi.waitFor(() => expect(shown.onPlusChange).toHaveBeenCalledWith({ active: true }))
    expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull()
  })
})

describe('the style check rules', () => {
  it('switch on and off with Plus, on this device', async () => {
    localStorage.clear()
    await open({ active: true })
    await userEvent.click(screen.getByRole('button', { name: /^Writing,/ }))
    // Commands, as Nib calls it everywhere else: not "the palette" (the audit of 2026-11-29).
    expect(screen.getByText('Checked on this device. To turn it on, open a note or page and choose Writing tools… → Check style in its ••• menu.')).toBeTruthy()
    const passive = screen.getByLabelText('Passive voice') as HTMLInputElement
    expect(passive.checked).toBe(true)
    await userEvent.click(passive)
    expect((screen.getByLabelText('Passive voice') as HTMLInputElement).checked).toBe(false)
    expect(JSON.parse(localStorage.getItem('nib-style-off')!)).toEqual(['passive'])
    localStorage.clear()
  })

  it('switch on and off without Plus too, which only counts', async () => {
    localStorage.clear()
    await open({ active: false })
    await userEvent.click(screen.getByRole('button', { name: /^Writing,/ }))
    expect(screen.getByText(/It counts what it finds; Nib Plus underlines each one\./)).toBeTruthy()
    await userEvent.click(screen.getByLabelText('Clichés'))
    expect(JSON.parse(localStorage.getItem('nib-style-off')!)).toEqual(['cliche'])
    localStorage.clear()
  })
})
