// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useState, type ComponentProps } from 'react'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { resetLook, setLook } from '../lib/look'
import { putBack, readTried } from '../lib/trying'
import type { Notice } from '../lib/notices'
import type { Sync } from '../sync'
import { Settings } from './Settings'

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

function setup(overrides: Partial<Parameters<typeof Settings>[0]> = {}) {
  const handlers = {
    onThemeChange: vi.fn(),
    onExport: vi.fn(),
    onExportCurrent: vi.fn(),
    onExportCurrentAs: vi.fn(),
    onGoalChange: vi.fn(),
    onImport: vi.fn(),
    onBackup: vi.fn(),
    onRestore: vi.fn(),
    onPlusChange: vi.fn(),
  }
  render(
    <WithGear theme="system" canExportCurrent goal={0} subscription={{ active: false }} plus={false} sync={SYNC_OFF} {...handlers} {...overrides} />,
  )
  return handlers
}

const openPanel = () => userEvent.click(screen.getByLabelText('Settings'))
/** Settings, and one of its places, by its tile. */
const openPlace = async (name: string) => {
  await openPanel()
  await userEvent.click(screen.getByRole('button', { name: new RegExp(`^${name},`) }))
}

afterEach(() => {
  vi.restoreAllMocks()
  act(() => putBack())
  resetLook()
})

describe('Settings', () => {
  it('stays closed until asked', () => {
    setup()
    expect(screen.queryByText('Appearance')).toBeNull()
  })

  it('marks the active theme and reports a change', async () => {
    const { onThemeChange } = setup({ theme: 'dark' })
    await openPlace('Look')

    expect(screen.getByText('Dark').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText('Light').getAttribute('aria-pressed')).toBe('false')

    await userEvent.click(screen.getByText('Light'))
    expect(onThemeChange).toHaveBeenCalledWith('light')
  })

  it('offers the named themes, a free one at once', async () => {
    const { onThemeChange } = setup({ theme: 'gruvbox-light' })
    await openPlace('Look')
    // The seventeen named (Winter waits for Christmas Day), and one's own.
    expect(within(screen.getByRole('radiogroup', { name: 'Themes' })).getAllByRole('radio')).toHaveLength(18)
    expect(screen.getByRole('radio', { name: /Gruvbox Light/ }).getAttribute('aria-checked')).toBe('true')
    // None of Light, Dark and System is the choice.
    for (const mode of ['Light', 'Dark', 'System']) expect(screen.getByText(mode).getAttribute('aria-pressed')).toBe('false')

    await userEvent.click(screen.getByRole('radio', { name: /Midnight Blue/ }))
    expect(onThemeChange).toHaveBeenCalledWith('midnight-blue')
  })

  // Tried on rather than asked for (the owner's word, 16 December 2026): one line says so, with the way back and the way to keep it.
  it('tries a Plus theme on without Plus: shown chosen, never chosen, and said in a line at the foot of Look', async () => {
    const { onThemeChange } = setup()
    await openPlace('Look')
    expect(screen.queryByRole('group', { name: 'A Nib Plus look, tried on' })).toBeNull()
    await userEvent.click(screen.getByRole('radio', { name: /Alien Pink/ }))
    expect(onThemeChange).not.toHaveBeenCalled()
    expect(screen.getByText('Appearance')).toBeTruthy()
    expect(screen.getByRole('radio', { name: /Alien Pink/ }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('button', { name: 'System' }).getAttribute('aria-pressed')).toBe('false')
    const line = within(screen.getByRole('group', { name: 'A Nib Plus look, tried on' }))
    expect(line.getByRole('status').textContent).toBe('Trying Alien Pink')
    expect(localStorage.getItem('nib-theme')).toBeNull()

    await userEvent.click(line.getByRole('button', { name: 'Put back' }))
    expect(screen.queryByRole('group', { name: 'A Nib Plus look, tried on' })).toBeNull()
    expect(screen.getByRole('radio', { name: /Alien Pink/ }).getAttribute('aria-checked')).toBe('false')
    expect(screen.getByRole('button', { name: 'System' }).getAttribute('aria-pressed')).toBe('true')
    // Asked nothing.
    expect(screen.queryByRole('heading', { name: 'Nib Plus' })).toBeNull()
  })

  it('names on Look’s tile the theme that is on, tried or chosen, as its picture shows it and as the style beside it is (the review of 16 December)', async () => {
    setup()
    await openPlace('Look')
    await userEvent.click(screen.getByRole('radio', { name: /Alien Pink/ }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Settings' })).getByRole('button', { name: 'Settings' }))
    expect(screen.getByRole('button', { name: /^Look,/ }).textContent).toContain('Alien Pink, Plain')
    act(() => putBack())
    expect(screen.getByRole('button', { name: /^Look,/ }).textContent).toContain('System, Plain')
  })

  it('opens Nib Plus only at Keep, saying why of the last tried, the look still on', async () => {
    setup()
    await openPlace('Look')
    await userEvent.click(screen.getByRole('radio', { name: /Alien Pink/ }))
    await userEvent.click(screen.getByRole('tab', { name: 'Wallpaper' }))
    await userEvent.click(screen.getByRole('radio', { name: 'Fern, Nib Plus' }))
    const line = within(screen.getByRole('group', { name: 'A Nib Plus look, tried on' }))
    expect(line.getByRole('status').textContent).toBe('Trying 2 looks')
    expect(screen.queryByRole('heading', { name: 'Nib Plus' })).toBeNull()
    await userEvent.click(line.getByRole('button', { name: 'Keep' }))
    expect(screen.getByRole('heading', { name: 'Nib Plus' })).toBeTruthy()
    expect(screen.getByText('Fern is one of the Nib Plus wallpapers.')).toBeTruthy()
    expect(readTried().trials).toHaveLength(2)
  })

  it('chooses a free theme over one tried on', async () => {
    const { onThemeChange } = setup()
    await openPlace('Look')
    await userEvent.click(screen.getByRole('radio', { name: /Alien Pink/ }))
    await userEvent.click(screen.getByRole('radio', { name: /Cream Soda/ }))
    expect(onThemeChange).toHaveBeenCalledWith('cream-soda')
  })

  it('leads one’s own theme to Billing without Plus, and chooses it with', async () => {
    const { onThemeChange } = setup()
    await openPlace('Look')
    await userEvent.click(screen.getByRole('radio', { name: /Your own/ }))
    expect(onThemeChange).not.toHaveBeenCalled()
    expect(screen.queryByText('Appearance')).toBeNull()
    cleanup()

    const plus = setup({ subscription: { active: true }, plus: true })
    await openPlace('Look')
    await userEvent.click(screen.getByRole('radio', { name: /Your own/ }))
    expect(plus.onThemeChange).toHaveBeenCalledWith('custom')
  })

  it('chooses a Plus theme with Plus', async () => {
    const { onThemeChange } = setup({ subscription: { active: true }, plus: true })
    await openPlace('Look')
    await userEvent.click(screen.getByRole('radio', { name: /Alien Pink/ }))
    expect(onThemeChange).toHaveBeenCalledWith('alien-pink')
  })

  it('offers Plus through Billing, and promises free Markdown export', async () => {
    setup()
    await openPanel()
    expect(screen.getByText(/Markdown export is free forever/)).toBeTruthy()
    // Every way writing leaves, as the welcome says them: writing groups weren't named (the audit of 2026-11-29).
    expect(screen.getByText(/never leaves this device unless you share a draft, turn on sync, post it to a writing group, send it to your blog or back it up to a folder elsewhere,/)).toBeTruthy()
    expect(screen.queryByText('Planned')).toBeNull()
    // The lock is native; a browser has nothing to lock it with.
    expect(screen.queryByRole('switch', { name: 'Lock Nib' })).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: /Nib Plus/ }))
    expect(screen.getByRole('heading', { name: 'Nib Plus' })).toBeTruthy()
    // jsdom is a browser, not the iOS app, so nothing is for sale here.
    expect(screen.getByText(/sold in the Nib app for iPhone, iPad and Mac/)).toBeTruthy()

    await userEvent.click(within(screen.getByRole('dialog', { name: 'Settings' })).getByRole('button', { name: 'Settings' }))
    expect(screen.getByRole('button', { name: /^Look,/ })).toBeTruthy()
  })

  // Sent to Nib Plus by something of Plus's: it says what that was (copy draft §40). Opened from its own tile, it says nothing more.
  it('says on Nib Plus why a row marked Plus sent you there, and not when its tile is opened', async () => {
    setup()
    await openPlace('Look')
    await userEvent.click(screen.getByRole('tab', { name: 'Colour' }))
    await userEvent.click(within(screen.getByRole('radiogroup', { name: 'Accent' })).getByRole('radio', { name: 'Blue' }))
    await userEvent.click(screen.getByRole('button', { name: 'Keep' }))
    expect(screen.getByRole('heading', { name: 'Nib Plus' })).toBeTruthy()
    expect(screen.getByText('Accent colours are part of Nib Plus.')).toBeTruthy()

    await userEvent.click(within(screen.getByRole('dialog', { name: 'Settings' })).getByRole('button', { name: 'Settings' }))
    await userEvent.click(screen.getByRole('button', { name: /^Nib Plus,/ }))
    expect(screen.getByRole('heading', { name: 'Nib Plus' })).toBeTruthy()
    expect(screen.queryByText('Accent colours are part of Nib Plus.')).toBeNull()
  })

  // In a browser Nib has no Plus to sell, so what asks for it opens Nib Plus here (App askPlus): saying why, as the sheet would.
  it('says why it was opened at Nib Plus from elsewhere', () => {
    setup({ openTo: { view: 'billing', at: 1, reason: 'Sprints are part of Nib Plus, with a calendar of your writing days.' } })
    expect(screen.getByRole('heading', { name: 'Nib Plus' })).toBeTruthy()
    expect(screen.getByText('Sprints are part of Nib Plus, with a calendar of your writing days.')).toBeTruthy()
  })

  // A browser's library is this browser's alone, but Nib Plus isn't sold there: Settings says nothing of it (copy draft §40).
  it('says nothing of where notes are kept in a browser', async () => {
    setup()
    await openPanel()
    expect(screen.getByRole('button', { name: /^Sync & backup,/ }).textContent).toContain('Sync off')
    await userEvent.click(screen.getByRole('button', { name: /^Sync & backup,/ }))
    expect(screen.queryByText(/Your notes are only on this/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Back up with Nib Plus' })).toBeNull()
  })

  // "Nib Plus is sold in the Nib app…", and no way there (the audit of 2026-12-12).
  it('leads from Nib Plus in a browser to the app on the App Store', async () => {
    setup()
    await openPlace('Nib Plus')
    expect(screen.getByRole('link', { name: 'Nib on the App Store' }).getAttribute('href')).toBe('https://apps.apple.com/app/nib-private-notes/id6815422995')
  })

  it('shows Plus as active once bought', async () => {
    setup({ subscription: { active: true }, plus: true })
    await openPanel()
    expect(screen.getByRole('button', { name: /Nib Plus/ }).textContent).toContain('Active')
  })

  it('opens on its places, each a tile, with nothing tucked under Advanced', async () => {
    setup()
    await openPanel()
    // In a browser: no Goals or Privacy, which are the app's.
    expect(screen.getAllByRole('button', { name: /^[A-Z][\w &]+, / }).map((tile) => tile.getAttribute('aria-label')?.split(',')[0])).toEqual(['Look', 'Features', 'Writing', 'Nib Plus', 'Sync & backup', 'Import & export', 'Help & about'])
    expect(screen.queryByRole('button', { name: /Advanced/ })).toBeNull()
    expect(screen.queryByText('Export everything as Markdown')).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: /^Import & export,/ }))
    expect(screen.getByRole('heading', { name: 'Import & export' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Export everything as Markdown' })).toBeTruthy()
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Settings' })).getByRole('button', { name: 'Settings' }))
    expect(screen.getByRole('button', { name: /^Import & export,/ })).toBeTruthy()
  })

  it('exports everything and the open document separately', async () => {
    const { onExport, onExportCurrent } = setup()
    await openPlace('Import & export')

    await userEvent.click(screen.getByText('Export everything as Markdown'))
    expect(onExport).toHaveBeenCalledOnce()

    await userEvent.click(screen.getByText('Export this one as Markdown'))
    expect(onExportCurrent).toHaveBeenCalledOnce()
  })

  it('disables Export this one when nothing is open', async () => {
    setup({ canExportCurrent: false })
    await openPlace('Import & export')
    const button = screen.getByRole('button', { name: 'Export this one as Markdown' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
  })

  it('hands over the chosen files and clears the input for a repeat pick', async () => {
    const { onImport } = setup()
    await openPlace('Import & export')

    const input = screen.getByLabelText(/^Import notes…/) as HTMLInputElement
    const file = new File(['# hi'], 'note.md', { type: 'text/markdown' })
    await userEvent.upload(input, file)

    expect(onImport).toHaveBeenCalledOnce()
    expect(onImport.mock.calls[0][0][0].name).toBe('note.md')
    // Cleared, so choosing the same file twice still fires a change.
    expect(input.value).toBe('')
  })

  it('downloads a full backup from Sync & backup', async () => {
    const { onBackup } = setup()
    await openPlace('Sync & backup')
    await userEvent.click(screen.getByText('Download a full backup'))
    expect(onBackup).toHaveBeenCalledOnce()
    // And says what isn't in it: a picture's original, which is a file beside the library (lib/files).
    expect(screen.getByText(/A backup keeps ids/).textContent).toMatch(/each picture as its note has it\.\s+Full-quality originals and attached files, kept with Nib Plus,\s+aren’t in it: they stay on this device, and are in the device’s\s+own backups\./)
  })

  it('asks before restoring, and does nothing if the answer is no', async () => {
    const { onRestore } = setup()
    await openPlace('Sync & backup')
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)

    const input = screen.getByLabelText('Restore from a backup…') as HTMLInputElement
    const file = new File(['{}'], 'nib-backup-2026-08-13.json', { type: 'application/json' })
    await userEvent.upload(input, file)

    expect(confirm).toHaveBeenCalledOnce()
    expect(onRestore).not.toHaveBeenCalled()
  })

  it('hands over the backup file once restore is confirmed', async () => {
    const { onRestore } = setup()
    await openPlace('Sync & backup')
    vi.spyOn(window, 'confirm').mockReturnValue(true)

    const input = screen.getByLabelText('Restore from a backup…') as HTMLInputElement
    const file = new File(['{}'], 'nib-backup-2026-08-13.json', { type: 'application/json' })
    await userEvent.upload(input, file)

    expect(onRestore).toHaveBeenCalledOnce()
    expect(onRestore.mock.calls[0][0].name).toBe('nib-backup-2026-08-13.json')
    expect(input.value).toBe('')
  })

  // With sync on, a restore is merged with the server's copy, the newer kept: "replaces every note" was followed by nothing changing (the audit of 2026-12-12, U3).
  it('says, before restoring with sync on, that the backup is merged rather than put in place, and how to have only it', async () => {
    const { onRestore } = setup({ sync: { ...SYNC_OFF, code: 'AAAA-BBBB-CCCC-DDDD-EEEE-FFFF', status: { state: 'synced' } } })
    await openPlace('Sync & backup')
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await userEvent.upload(screen.getByLabelText('Restore from a backup…'), new File(['{}'], 'nib-backup.json', { type: 'application/json' }))
    expect(confirm).toHaveBeenCalledOnce()
    const asked = confirm.mock.calls[0][0]!
    expect(asked).toMatch(/^Sync is on/)
    expect(asked).toMatch(/turn off sync/)
    expect(asked).not.toMatch(/replaces every note/)
    expect(onRestore).not.toHaveBeenCalled()
  })

  // Said in the banner under the sheet, it went unseen and unheard; and Import could be pressed again as it ran, importing twice (the audit of 2026-12-12, U7).
  it('says by the row what came of an import, and holds the row while it runs', async () => {
    let finish = () => {}
    function Noticed(props: ComponentProps<typeof Settings>) {
      const [notice, setNotice] = useState<Notice | null>({ text: 'Copied.' })
      const onImport = () =>
        new Promise<void>((done) => {
          finish = () => {
            setNotice({ text: 'Imported 1 note.' })
            done()
          }
        })
      return <WithGear {...props} notice={notice} onImport={onImport} />
    }
    const noop = vi.fn()
    render(<Noticed theme="system" canExportCurrent goal={0} subscription={{ active: false }} plus={false} sync={SYNC_OFF} onThemeChange={noop} onExport={noop} onExportCurrent={noop} onExportCurrentAs={noop} onGoalChange={noop} onImport={noop} onBackup={noop} onRestore={noop} onPlusChange={noop} />)
    await openPlace('Import & export')
    const input = screen.getByLabelText(/^Import notes…/) as HTMLInputElement
    await userEvent.upload(input, new File(['# hi'], 'note.md', { type: 'text/markdown' }))
    expect(input.disabled).toBe(true)
    expect(screen.getByText('Importing…').closest('[role="status"]')).toBeTruthy()
    // What was said before it isn't its result.
    expect(screen.queryByText('Copied.')).toBeNull()
    await act(async () => finish())
    expect(input.disabled).toBe(false)
    expect(screen.getByText('Imported 1 note.').closest('[role="status"]')).toBeTruthy()
  })

  it('says by Restore why a backup wasn’t restored, and stays open', async () => {
    function Noticed(props: ComponentProps<typeof Settings>) {
      const [notice, setNotice] = useState<Notice | null>(null)
      return (
        <WithGear
          {...props}
          notice={notice}
          onRestore={async () => {
            setNotice({ text: 'This backup is damaged.' })
            return false
          }}
        />
      )
    }
    const noop = vi.fn()
    render(<Noticed theme="system" canExportCurrent goal={0} subscription={{ active: false }} plus={false} sync={SYNC_OFF} onThemeChange={noop} onExport={noop} onExportCurrent={noop} onExportCurrentAs={noop} onGoalChange={noop} onImport={noop} onBackup={noop} onRestore={noop} onPlusChange={noop} />)
    await openPlace('Sync & backup')
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await userEvent.upload(screen.getByLabelText('Restore from a backup…'), new File(['{'], 'nib-backup.json', { type: 'application/json' }))
    expect((await screen.findByText('This backup is damaged.')).closest('[role="status"]')).toBeTruthy()
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy()
  })

  it('shows the notices of what Nib is built with, from the file the build writes beside it', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('react 19.2.8 (MIT)', { headers: { 'content-type': 'text/plain; charset=utf-8' } }))
    setup()
    await openPlace('Help & about')
    await userEvent.click(screen.getByRole('button', { name: 'Acknowledgements' }))

    expect(await screen.findByText('react 19.2.8 (MIT)')).toBeTruthy()
    expect(fetch).toHaveBeenCalledWith('/licences.txt')
    await userEvent.click(screen.getByRole('button', { name: 'Help & about' }))
    expect(screen.getByRole('button', { name: 'Acknowledgements' })).toBeTruthy()
  })

  // Inkwell's switch is Features', with every other one. Help & about had it too, the same switch twice (the owner's
  // word on build 77, 16 December): there it's gone, and the tile says Nib's version where it said Inkwell on or off.
  it('keeps Inkwell’s switch in Features alone: Help & about has none, and its tile says Nib’s version', async () => {
    setup()
    await openPanel()
    expect(screen.getByRole('button', { name: `Help & about, Nib ${__APP_VERSION__}` })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: /^Help & about,/ }))
    expect(screen.getByRole('button', { name: 'Acknowledgements' })).toBeTruthy()
    expect(screen.queryByRole('switch')).toBeNull()
    expect(screen.getByRole('dialog', { name: 'Settings' }).textContent).not.toMatch(/Inkwell/)
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Settings' })).getByRole('button', { name: 'Settings' }))
    await userEvent.click(screen.getByRole('button', { name: /^Features,/ }))
    const toggle = screen.getByRole('switch', { name: 'Inkwell' })
    const was = toggle.getAttribute('aria-checked')
    await userEvent.click(toggle)
    expect(toggle.getAttribute('aria-checked')).toBe(was === 'true' ? 'false' : 'true')
    expect(localStorage.getItem('nib-buddy')).toBe(was === 'true' ? 'off' : 'on')
    await userEvent.click(toggle)
    localStorage.removeItem('nib-buddy')
  })

  it('says whose copyright Nib is, under its version', async () => {
    setup()
    await openPlace('Help & about')
    const version = screen.getByText('Version').parentElement!
    const copyright = screen.getByText('Copyright').parentElement!
    expect(copyright.textContent).toBe('Copyright© 2027 Andrew Neitsch')
    expect(version.nextElementSibling).toBe(copyright)
  })

  it('shares Nib with a friend from Help & about, where the app can', async () => {
    const onShareNib = vi.fn()
    setup({ onShareNib })
    await openPlace('Help & about')
    await userEvent.click(screen.getByRole('button', { name: 'Share Nib with a friend' }))
    expect(onShareNib).toHaveBeenCalledOnce()
    cleanup()
    setup()
    await openPlace('Help & about')
    expect(screen.queryByRole('button', { name: 'Share Nib with a friend' })).toBeNull()
  })

  it('rates Nib on the App Store from Help & about, where the app can, below sharing it', async () => {
    const onRateNib = vi.fn()
    setup({ onFeedback: vi.fn(), onShareNib: vi.fn(), onRateNib })
    await openPlace('Help & about')
    const rows = screen.getAllByRole('button').map((button) => button.textContent?.replace('›', '').trim())
    expect(rows.indexOf('Rate Nib on the App Store')).toBe(rows.indexOf('Share Nib with a friend') + 1)
    await userEvent.click(screen.getByRole('button', { name: 'Rate Nib on the App Store' }))
    expect(onRateNib).toHaveBeenCalledOnce()
    cleanup()
    setup()
    await openPlace('Help & about')
    expect(screen.queryByRole('button', { name: 'Rate Nib on the App Store' })).toBeNull()
  })

  // The dev server answers with the app's page.
  it('says so where the build wrote no notices', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } }))
    setup()
    await openPlace('Help & about')
    await userEvent.click(screen.getByRole('button', { name: 'Acknowledgements' }))

    expect(await screen.findByText('This copy of Nib was built without its notices.')).toBeTruthy()
  })

  it('shows the page as it will read, on Look’s tile and at the head of Look, as the look changes', async () => {
    setup()
    await openPanel()
    const tilePage = () => within(screen.getByRole('button', { name: /^Look,/ })).getByText('Chapter one').closest<HTMLElement>('[aria-hidden]')!
    expect(tilePage().style.fontSize).toBe('13px')
    act(() => setLook({ size: 'larger', pagesFont: 'serif' }))
    expect(tilePage().style.fontSize).toBe('16px')
    expect(tilePage().style.fontFamily).toBe('var(--nib-serif)')

    await userEvent.click(screen.getByRole('button', { name: /^Look,/ }))
    const page = screen.getByText('Chapter one').closest<HTMLElement>('[aria-hidden]')!
    expect(page.style.fontSize).toBe('17.5px')
    act(() => setLook({ spacing: 'airy', width: 'narrow' }))
    expect(page.style.lineHeight).toBe('1.9')
    expect(page.firstElementChild!.getAttribute('style')).toContain('max-width: 78%')
  })

  // Look as one screen (the owner's pick of 16 December): the page, and under it a part of the look at a time.
  describe('Look’s tray', () => {
    const PARTS = { Theme: 'Themes', Style: 'Styles', Wallpaper: 'Wallpapers', Colour: 'Accent', Text: 'Line spacing' }

    it('shows one part at a time under the page, Theme first, and the page whichever it is', async () => {
      setup()
      await openPlace('Look')
      const tabs = within(screen.getByRole('tablist', { name: 'Look' })).getAllByRole('tab')
      expect(tabs.map((tab) => tab.textContent)).toEqual(Object.keys(PARTS))
      for (const [name, group] of Object.entries(PARTS)) {
        if (name !== 'Theme') await userEvent.click(screen.getByRole('tab', { name }))
        expect(screen.getByRole('tab', { name, selected: true })).toBeTruthy()
        // Only its own choices can be reached: the others are there, hidden.
        expect(screen.getAllByRole('tabpanel')).toHaveLength(1)
        expect(screen.getByRole('tabpanel', { name })).toBeTruthy()
        for (const other of Object.values(PARTS)) expect(screen.queryByRole('radiogroup', { name: other }) !== null).toBe(other === group)
        expect(screen.getByText('Chapter one')).toBeTruthy()
        // What goes for the whole look is under every part.
        expect(screen.getByRole('button', { name: /^Saved looks/ })).toBeTruthy()
        expect(screen.getByRole('button', { name: 'Reset to default' })).toBeTruthy()
      }
    })

    // A style is the shape of cards and a wallpaper is behind them: the page shows little of either (step 3, 16 December 2026).
    it('shows a style and a wallpaper on a small library, the wallpaper behind its notes, and the rest on the page: only to look at', async () => {
      setup({ subscription: { active: true }, plus: true })
      await openPlace('Look')
      const stage = () => document.querySelector<HTMLElement>('[data-stage]')!
      expect(stage().dataset.stage).toBe('page')
      for (const [name, on] of [['Style', 'library'], ['Wallpaper', 'library'], ['Colour', 'page'], ['Text', 'page'], ['Theme', 'page']]) {
        await userEvent.click(screen.getByRole('tab', { name }))
        expect(stage().dataset.stage).toBe(on)
      }
      const library = stage().querySelector<HTMLElement>('.nib-library-preview')!
      expect(library.getAttribute('aria-hidden')).toBe('true')
      expect(library.hasAttribute('inert')).toBe(true)
      // The library's own card, so a style draws it; none of them a stop for the keyboard.
      const cards = [...library.querySelectorAll<HTMLElement>('.nib-card > button:first-child')]
      expect(cards).toHaveLength(3)
      for (const card of cards) expect(card.tabIndex).toBe(-1)
      expect(library.querySelector('.nib-wallpaper')).toBeNull()
      await userEvent.click(screen.getByRole('tab', { name: 'Wallpaper' }))
      await userEvent.click(screen.getByRole('radio', { name: 'Fern' }))
      expect(library.querySelector('.nib-wallpaper')).not.toBeNull()
      await userEvent.click(screen.getByRole('radio', { name: 'None' }))
      expect(library.querySelector('.nib-wallpaper')).toBeNull()
    })

    it('answers each choice with a new ring on the page, and has none as Look opens or as its parts are turned to', async () => {
      setup()
      await openPlace('Look')
      const ring = () => document.querySelector('[data-stage] .nib-look-set')
      expect(ring()).toBeNull()
      await userEvent.click(screen.getByRole('tab', { name: 'Text' }))
      expect(ring()).toBeNull()
      await userEvent.click(within(screen.getByRole('radiogroup', { name: 'Line spacing' })).getByRole('radio', { name: 'Airy' }))
      const first = ring()
      expect(first).not.toBeNull()
      await userEvent.click(within(screen.getByRole('radiogroup', { name: 'Line spacing' })).getByRole('radio', { name: 'Tight' }))
      expect(ring()).not.toBeNull()
      expect(ring()).not.toBe(first)
      // The same again changes nothing, and answers with nothing new.
      const second = ring()
      await userEvent.click(within(screen.getByRole('radiogroup', { name: 'Line spacing' })).getByRole('radio', { name: 'Tight' }))
      expect(ring()).toBe(second)
      // One tried on of Nib Plus's answers as one chosen does.
      await userEvent.click(screen.getByRole('tab', { name: 'Theme' }))
      await userEvent.click(screen.getByRole('radio', { name: /Alien Pink/ }))
      expect(ring()).not.toBe(second)
    })

    it('moves between its parts with the arrow keys, round the ends', async () => {
      setup()
      await openPlace('Look')
      screen.getByRole('tab', { name: 'Theme' }).focus()
      await userEvent.keyboard('{ArrowLeft}')
      expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Text', selected: true }))
      await userEvent.keyboard('{ArrowRight}{ArrowRight}')
      expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Style', selected: true }))
      // One stop for the keyboard: the part that's open.
      expect(screen.getAllByRole('tab').filter((tab) => tab.tabIndex === 0)).toEqual([screen.getByRole('tab', { name: 'Style' })])
    })

    it('has the letters, which were Writing’s, and Writing has neither them nor the page', async () => {
      setup()
      await openPlace('Look')
      await userEvent.click(screen.getByRole('tab', { name: 'Text' }))
      for (const name of ['Size', 'Width', 'Line spacing', 'Notes in', 'Pages in', 'Paragraphs on pages', 'Page edges']) expect(screen.getByRole('radiogroup', { name })).toBeTruthy()
      await userEvent.click(within(screen.getByRole('radiogroup', { name: 'Line spacing' })).getByRole('radio', { name: 'Airy' }))
      expect(screen.getByText('Chapter one').closest<HTMLElement>('[aria-hidden]')!.style.lineHeight).toBe('1.9')

      await userEvent.click(within(screen.getByRole('dialog', { name: 'Settings' })).getByRole('button', { name: 'Settings' }))
      await userEvent.click(screen.getByRole('button', { name: /^Writing, Full motion/ }))
      expect(screen.getByRole('radiogroup', { name: 'Motion' })).toBeTruthy()
      expect(screen.queryByRole('radiogroup', { name: 'Line spacing' })).toBeNull()
      expect(screen.queryByText('Chapter one')).toBeNull()
    })

    it('is opened at the part a search names, and points to the one row', async () => {
      setup()
      await openPanel()
      await userEvent.type(screen.getByRole('searchbox', { name: 'Search settings' }), 'line spacing')
      const result = within(screen.getByRole('group', { name: 'Found in Settings' })).getByRole('button', { name: /^Line spacing/ })
      expect(result.textContent).toContain('Look, text')
      await userEvent.click(result)
      await waitFor(() => expect(screen.getByRole('tab', { name: 'Text', selected: true })).toBeTruthy())
      // The first of its own three, not of the seven rows' first.
      await waitFor(() => expect(document.activeElement).toBe(within(screen.getByRole('radiogroup', { name: 'Line spacing' })).getByRole('radio', { name: 'Tight' })))
    })

    it('is opened at Wallpaper by a search for it', async () => {
      setup()
      await openPanel()
      await userEvent.type(screen.getByRole('searchbox', { name: 'Search settings' }), 'wallpaper')
      await userEvent.click(within(screen.getByRole('group', { name: 'Found in Settings' })).getByRole('button', { name: /^Wallpaper/ }))
      await waitFor(() => expect(screen.getByRole('tab', { name: 'Wallpaper', selected: true })).toBeTruthy())
      expect(screen.getByRole('radiogroup', { name: 'Wallpapers' })).toBeTruthy()
    })
  })

  it('finds a setting by name, opens its place, and points to it', async () => {
    setup()
    await openPanel()
    const search = screen.getByRole('searchbox', { name: 'Search settings' })
    await userEvent.type(search, 'vellum')
    // The tiles make way for what's found, each saying where it is.
    expect(screen.queryByRole('button', { name: /^Look,/ })).toBeNull()
    const result = within(screen.getByRole('group', { name: 'Found in Settings' })).getByRole('button', { name: /Vellum/ })
    expect(result.textContent).toContain('Look, theme')

    await userEvent.click(result)
    expect(screen.getByRole('heading', { name: 'Look' })).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('radio', { name: /Vellum/ })))
    // Back, the search is empty and the tiles are there again.
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Settings' })).getByRole('button', { name: 'Settings' }))
    expect((screen.getByRole('searchbox', { name: 'Search settings' }) as HTMLInputElement).value).toBe('')
    expect(screen.getByRole('button', { name: /^Look,/ })).toBeTruthy()
  })

  // Found in the audit of 25 November: Gruvbox Dark's lock, a picture named "Nib Plus", came first in the page and took the focus.
  it('points to the theme a search names, not to a lock named as it is', async () => {
    setup()
    await openPanel()
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search settings' }), 'nib plus')
    const result = within(screen.getByRole('group', { name: 'Found in Settings' }))
      .getAllByRole('button')
      .find((button) => button.textContent?.includes('Look, theme'))!
    await userEvent.click(result)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('radio', { name: /^Nib Plus/ })))
  })

  // The same audit: a disabled button takes no focus, and the result pressed had gone, so the focus went nowhere.
  it('keeps the focus by a setting it points to that can’t be pressed now', async () => {
    setup({ canExportCurrent: false })
    await openPanel()
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search settings' }), 'export this one as markdown')
    await userEvent.click(within(screen.getByRole('group', { name: 'Found in Settings' })).getByRole('button', { name: /^Export this one as Markdown/ }))
    const row = screen.getByRole('button', { name: 'Export this one as Markdown' })
    await waitFor(() => expect(document.activeElement).not.toBe(document.body))
    expect((document.activeElement as HTMLElement).contains(row)).toBe(true)
  })

  it('offers Sync now and Sync only when I ask only with sync on, where they are', async () => {
    setup()
    await openPanel()
    const search = screen.getByRole('searchbox', { name: 'Search settings' })
    await userEvent.type(search, 'sync now')
    expect(screen.getByText(/Nothing in Settings called “sync now”/)).toBeTruthy()
    cleanup()
    setup({ sync: { ...SYNC_OFF, code: 'AAAA-BBBB-CCCC-DDDD-EEEE-FFFF', status: { state: 'synced' } } })
    await openPanel()
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search settings' }), 'sync now')
    expect(within(screen.getByRole('group', { name: 'Found in Settings' })).getByRole('button', { name: /^Sync now/ })).toBeTruthy()
  })

  // Neither what was found nor that nothing was reached a screen reader; nor did Sync's own (the audit of 2026-12-12).
  it('says to a screen reader how many settings it found, or that it found none', async () => {
    setup({ sync: { ...SYNC_OFF, code: 'AAAA-BBBB-CCCC-DDDD-EEEE-FFFF', status: { state: 'synced' } } })
    await openPanel()
    const said = screen.getByRole('status')
    expect(said.textContent).toBe('')
    const search = screen.getByRole('searchbox', { name: 'Search settings' })
    await userEvent.type(search, 'inbox')
    expect(within(screen.getByRole('group', { name: 'Found in Settings' })).getAllByRole('button')).toHaveLength(1)
    expect(said.textContent).toBe('1 setting found')
    await userEvent.clear(search)
    await userEvent.type(search, 'sync')
    const found = within(screen.getByRole('group', { name: 'Found in Settings' })).getAllByRole('button').length
    expect(found).toBeGreaterThan(1)
    expect(said.textContent).toBe(`${found} settings found`)
    await userEvent.clear(search)
    await userEvent.type(search, 'zzqx')
    expect(said.textContent).toBe('No settings found')
  })

  it('finds what Sync has with it on, and points to it there', async () => {
    setup({ sync: { ...SYNC_OFF, code: 'AAAA-BBBB-CCCC-DDDD-EEEE-FFFF', status: { state: 'synced' } } })
    await openPanel()
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search settings' }), 'turn off sync')
    await userEvent.click(within(screen.getByRole('group', { name: 'Found in Settings' })).getByRole('button', { name: /^Turn off sync on this device/ }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Turn off sync on this device' })))
  })

  it('finds a place too, and opens it at its top', async () => {
    setup()
    await openPanel()
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search settings' }), 'export')
    const found = within(screen.getByRole('group', { name: 'Found in Settings' })).getAllByRole('button')
    expect(found[0].textContent).toMatch(/^Import & export/)
    await userEvent.click(found[0])
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Import & export' })))
  })

  it('says so when nothing’s found, and Escape clears what’s typed before it closes Settings', async () => {
    setup()
    await openPanel()
    const search = screen.getByRole('searchbox', { name: 'Search settings' })
    await userEvent.type(search, 'zzqx')
    expect(screen.getByText(/Nothing in Settings called “zzqx”/)).toBeTruthy()
    await userEvent.keyboard('{Escape}')
    expect((search as HTMLInputElement).value).toBe('')
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Look,/ })).toBeTruthy()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull()
  })

  // Escape closed all of Settings from any depth, and the place was lost (the audit of 2026-12-12).
  it('goes back a page with Escape where there is one, and closes from the home', async () => {
    setup({ sync: { ...SYNC_OFF, code: 'AAAA-BBBB-CCCC-DDDD-EEEE-FFFF', status: { state: 'synced' } } })
    await openPlace('Sync & backup')
    await userEvent.click(screen.getByRole('button', { name: /^Sync/ }))
    expect(screen.getByRole('heading', { name: 'Sync' })).toBeTruthy()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Sync & backup' })).toBeTruthy())
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.getByRole('button', { name: /^Look,/ })).toBeTruthy())
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Settings' })).toBeNull()
  })

  it('shows the build version', async () => {
    setup()
    await openPlace('Help & about')
    // Split across two text nodes, so match on the element's whole content.
    expect(
      screen.getByText((_, element) => element?.textContent === 'Nib test'),
    ).toBeTruthy()
  })

  it('turns the device’s own spelling, grammar and autocorrect off in Writing, and on again, on this device', async () => {
    localStorage.removeItem('nib-spelling')
    setup()
    await openPlace('Writing')
    const toggle = screen.getByRole('switch', { name: 'Spelling, grammar and autocorrect' })
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    await userEvent.click(toggle)
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    expect(localStorage.getItem('nib-spelling')).toBe('off')
    await userEvent.click(toggle)
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    expect(localStorage.getItem('nib-spelling')).toBeNull()
  })

  // The owner's word on build 76 (16 December): a new feature's switch is in Settings → Features, with the others.
  // The ribbon's was in Writing and the letters' in Help & about, where nobody looked for them.
  it('has the letters’ switch in Features, under From Nib, on till it’s turned off, and Help & about has none', async () => {
    localStorage.removeItem('nib-letters')
    setup()
    await openPlace('Features')
    const group = screen.getByRole('heading', { name: 'From Nib' }).closest('section')!
    expect(within(group).getAllByRole('switch').map((one) => one.getAttribute('aria-label') ?? one.textContent)).toHaveLength(2)
    const toggle = within(group).getByRole('switch', { name: 'A letter when Nib updates', description: 'What’s new, waiting in your mailbox.' })
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    await userEvent.click(toggle)
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    expect(localStorage.getItem('nib-letters')).toBe('off')
    await userEvent.click(toggle)
    expect(localStorage.getItem('nib-letters')).toBe('on')
    // What the switches are kept on is said once, under the last group, which is this one.
    expect(group.textContent).toContain('These switches are for this device.')
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Settings' })).getByRole('button', { name: 'Settings' }))
    await userEvent.click(screen.getByRole('button', { name: /^Help & about,/ }))
    expect(screen.getByRole('button', { name: 'Acknowledgements' })).toBeTruthy()
    expect(screen.queryByRole('switch', { name: 'A letter when Nib updates' })).toBeNull()
  })

  it('turns the ribbon on for every new note in Features, under From Nib, off till then, and off again, on this device; Writing has no switch for it', async () => {
    localStorage.removeItem('nib-ribbon')
    setup()
    await openPlace('Writing')
    expect(screen.queryByRole('switch', { name: 'A ribbon on new notes' })).toBeNull()
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Settings' })).getByRole('button', { name: 'Settings' }))
    await userEvent.click(screen.getByRole('button', { name: /^Features,/ }))
    expect(within(screen.getByRole('heading', { name: 'From Nib' }).closest('section')!).getByRole('switch', { name: 'A ribbon on new notes' })).toBeTruthy()
    const toggle = screen.getByRole('switch', { name: 'A ribbon on new notes', description: 'A ribbon at the top of each new note: tap it for an idea to begin with.' })
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    await userEvent.click(toggle)
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    expect(localStorage.getItem('nib-ribbon')).toBe('on')
    await userEvent.click(toggle)
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    expect(localStorage.getItem('nib-ribbon')).toBeNull()
  })

  // A browser never shows + Screenplay, on or off: the line sent the writer looking for it (the audit of 2026-12-12, N12).
  // VoiceOver heard "Lock Nib, switch, dimmed" without the line saying why (the audit of 2026-12-12).
  it('ties each switch’s line to it, to be read with it', async () => {
    setup()
    await openPlace('Features')
    expect(screen.getByRole('switch', { name: 'To-dos', description: 'Your own to-dos, with days, times and lists of their own, from the ticked circle beside the library’s search.' })).toBeTruthy()
  })

  it('says in a browser that screenplays are made in the app', async () => {
    setup()
    await openPlace('Features')
    expect(screen.getByText('A page set out as a script as you type, from + Screenplay in Pages in the Nib app for iPhone, iPad and Mac.')).toBeTruthy()
  })

  it('turns manuscripts, screenplays and to-dos on and off in Features, on this device, and says on its tile which are on', async () => {
    localStorage.removeItem('nib-features')
    setup()
    await openPanel()
    // A browser's switches: books, screenplays, to-dos, templates, Inkwell and notes to self. As Nib was before them, a writer's own mix.
    expect(screen.getByRole('button', { name: /^Features, Custom, 4 on$/ })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: /^Features,/ }))
    expect(screen.getByRole('heading', { name: 'Features' })).toBeTruthy()
    const switches = ['Books', 'Screenplays', 'To-dos'].map((name) => screen.getByRole('switch', { name }))
    expect(switches.map((toggle) => toggle.getAttribute('aria-checked'))).toEqual(['true', 'true', 'false'])

    await userEvent.click(switches[1])
    await userEvent.click(switches[2])
    expect(switches.map((toggle) => toggle.getAttribute('aria-checked'))).toEqual(['true', 'false', 'true'])
    expect(JSON.parse(localStorage.getItem('nib-features')!)).toMatchObject({ manuscripts: true, screenplays: false, todos: true, stamps: false })
    // Stamps are the app's, as voice notes and writing groups are: a browser has no switch for them. The six, and From
    // Nib's two (the ribbon, the letters), which no kind of writer counts: the tile's "4 on" is of the six.
    expect(screen.getAllByRole('switch').map((toggle) => toggle.getAttribute('aria-label') ?? toggle.textContent)).toHaveLength(8)
    for (const name of ['Stamps', 'Voice notes', 'Writing groups']) expect(screen.queryByRole('switch', { name: new RegExp(`^${name}`) })).toBeNull()

    await userEvent.click(within(screen.getByRole('dialog', { name: 'Settings' })).getByRole('button', { name: 'Settings' }))
    expect(screen.getByRole('button', { name: /^Features, Custom, 4 on$/ })).toBeTruthy()

    // A kind of writer, picked: its start among the switches a browser has, the rest left as they were.
    await userEvent.click(screen.getByRole('button', { name: /^Features,/ }))
    await userEvent.click(screen.getByRole('radio', { name: /^Note-taker/ }))
    expect(JSON.parse(localStorage.getItem('nib-features')!)).toMatchObject({ manuscripts: false, screenplays: false, todos: true, templates: true, notesToSelf: false, groups: true, readAloud: true, stamps: false })
    expect(screen.getByRole('radio', { name: /^Note-taker/ }).getAttribute('aria-checked')).toBe('true')
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Settings' })).getByRole('button', { name: 'Settings' }))
    expect(screen.getByRole('button', { name: /^Features, Note-taker$/ })).toBeTruthy()
    localStorage.removeItem('nib-features')
  })
})

