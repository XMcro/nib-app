// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useState, type ComponentProps } from 'react'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { resetLook, setLook } from '../lib/look'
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

  it('leads a Plus theme to Billing without Plus, and chooses it with', async () => {
    const { onThemeChange } = setup()
    await openPlace('Look')
    await userEvent.click(screen.getByRole('radio', { name: /Alien Pink/ }))
    expect(onThemeChange).not.toHaveBeenCalled()
    expect(screen.queryByText('Appearance')).toBeNull()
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

  it('shows Plus as active once bought', async () => {
    setup({ subscription: { active: true }, plus: true })
    await openPanel()
    expect(screen.getByRole('button', { name: /Nib Plus/ }).textContent).toContain('Active')
  })

  it('opens on its places, each a tile, with nothing tucked under Advanced', async () => {
    setup()
    await openPanel()
    // In a browser: no Goals or Privacy, which are the app's.
    expect(screen.getAllByRole('button', { name: /^[A-Z][\w &]+, / }).map((tile) => tile.getAttribute('aria-label')?.split(',')[0])).toEqual(['Look', 'Writing', 'Nib Plus', 'Sync & backup', 'Import & export', 'Help & about'])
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

  it('shows the notices of what Nib is built with, from the file the build writes beside it', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('react 19.2.8 (MIT)', { headers: { 'content-type': 'text/plain; charset=utf-8' } }))
    setup()
    await openPlace('Help & about')
    await userEvent.click(screen.getByRole('button', { name: 'Acknowledgements' }))

    expect(await screen.findByText('react 19.2.8 (MIT)')).toBeTruthy()
    expect(fetch).toHaveBeenCalledWith('/licences.txt')
    await userEvent.click(screen.getByRole('button', { name: 'Help & about' }))
    expect(screen.getByRole('switch', { name: 'Inkwell' })).toBeTruthy()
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

  it('shows the page as it will read, on Look’s tile and at the head of Look and Writing, as the look changes', async () => {
    setup()
    await openPanel()
    const tilePage = () => within(screen.getByRole('button', { name: /^Look,/ })).getByText('Chapter one').closest<HTMLElement>('[aria-hidden]')!
    expect(tilePage().style.fontSize).toBe('13px')
    act(() => setLook({ size: 'larger', pagesFont: 'serif' }))
    expect(tilePage().style.fontSize).toBe('16px')
    expect(tilePage().style.fontFamily).toBe('var(--nib-serif)')

    await userEvent.click(screen.getByRole('button', { name: /^Writing,/ }))
    const page = screen.getByText('Chapter one').closest<HTMLElement>('[aria-hidden]')!
    expect(page.style.fontSize).toBe('17.5px')
    act(() => setLook({ spacing: 'airy', width: 'narrow' }))
    expect(page.style.lineHeight).toBe('1.9')
    expect(page.firstElementChild!.getAttribute('style')).toContain('max-width: 78%')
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
})

