import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { useState, type ComponentProps } from 'react'
import { cleanup, render, screen, within } from '@testing-library/react'
import { page, userEvent } from 'vitest/browser'
import type { Sync } from '../sync'
import { Settings } from './Settings'
import '../index.css'
import '../styles.css'

/** Settings as a screen of its own: a sheet on a wider screen, the whole of a phone's. Needs layout, so a browser. */

/** Settings opens from a gear elsewhere (App's \`openTo\`); this stands in for it. */
function WithGear(props: ComponentProps<typeof Settings>) {
  const [openTo, setOpenTo] = useState<ComponentProps<typeof Settings>['openTo']>(null)
  return (
    <>
      <button aria-label="Settings" className="size-4" onClick={() => setOpenTo({ view: 'main', at: Date.now() })} />
      <Settings {...props} openTo={props.openTo ?? openTo} />
    </>
  )
}

const SYNC_OFF: Sync = { status: { state: 'off' }, code: null, known: true, create: async () => '', join: async () => {}, turnOff: async () => {}, wipe: async () => {}, changeCode: async () => '', signing: async () => null, requireSigned: async () => {}, filesRoom: async () => null, manual: false, setManual: () => {}, syncNow: () => {}, refetch: async () => {}, inboxAddress: async () => undefined, newInboxAddress: async () => ({ address: '', clipper: '' }), endInbox: async () => {} }

afterEach(cleanup)

describe('Settings, as a screen', () => {
  // display:none, they could be reached only by a pointer on their labels.
  it('keeps Import and Restore where the keyboard and VoiceOver can reach them', async () => {
    render(<WithGear theme="system" canExportCurrent goal={0} subscription={{ active: false }} plus={false} sync={SYNC_OFF} onThemeChange={vi.fn()} onExport={vi.fn()} onExportCurrent={vi.fn()} onExportCurrentAs={vi.fn()} onGoalChange={vi.fn()} onImport={vi.fn()} onBackup={vi.fn()} onRestore={vi.fn()} onPlusChange={vi.fn()} />)
    await userEvent.click(screen.getByLabelText('Settings'))
    await userEvent.click(screen.getByRole('button', { name: /^Import & export,/ }))
    expect(getComputedStyle(screen.getByLabelText(/^Import notes…/)).display).not.toBe('none')
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Settings' })).getByRole('button', { name: 'Settings' }))
    await userEvent.click(await screen.findByRole('button', { name: /^Sync & backup,/ }))
    expect(getComputedStyle(screen.getByLabelText('Restore from a backup…')).display).not.toBe('none')
  })

  // A place folding away kept its last frame, faded out, on the home that took its place: React kept the one element for both.
  it('folds a place back to a home that shows', async () => {
    render(<WithGear theme="system" canExportCurrent goal={0} subscription={{ active: false }} plus={false} sync={SYNC_OFF} onThemeChange={vi.fn()} onExport={vi.fn()} onExportCurrent={vi.fn()} onExportCurrentAs={vi.fn()} onGoalChange={vi.fn()} onImport={vi.fn()} onBackup={vi.fn()} onRestore={vi.fn()} onPlusChange={vi.fn()} />)
    await userEvent.click(screen.getByLabelText('Settings'))
    await userEvent.click(screen.getByRole('button', { name: /^Look,/ }))
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Settings' })).getByRole('button', { name: 'Settings' }))
    const home = (await screen.findByRole('button', { name: /^Look,/ })).closest<HTMLElement>('.pb-6')!
    await new Promise((done) => setTimeout(done, 700))
    expect(getComputedStyle(home).opacity).toBe('1')
    expect(home.getBoundingClientRect().height).toBeGreaterThan(200)
  })

  // In Notebook a place's heading stood in Inter among Caveat, and the
  // preview's chapter heading in Caveat, though a style never letters what's written.
  it('letters a place’s heading in the style, and the preview’s writing in its own font', async () => {
    document.documentElement.dataset.style = 'notebook'
    try {
      render(<WithGear theme="system" canExportCurrent goal={0} subscription={{ active: false }} plus={false} sync={SYNC_OFF} onThemeChange={vi.fn()} onExport={vi.fn()} onExportCurrent={vi.fn()} onExportCurrentAs={vi.fn()} onGoalChange={vi.fn()} onImport={vi.fn()} onBackup={vi.fn()} onRestore={vi.fn()} onPlusChange={vi.fn()} />)
      await userEvent.click(screen.getByLabelText('Settings'))
      await userEvent.click(screen.getByRole('button', { name: /^Look,/ }))
      expect(getComputedStyle(screen.getByRole('heading', { level: 2, name: 'Look' })).fontFamily).toContain('Caveat')
      expect(getComputedStyle(screen.getByText('Chapter one')).fontFamily).not.toContain('Caveat')
    } finally {
      delete document.documentElement.dataset.style
    }
  })

  // Each name had 54 pixels and needed up to 73: every one but drcl was cut
  // short, and Gruvbox Dark and Gruvbox Light both read "Gruvbo…".
  it('shows every theme’s whole name, on a phone', async () => {
    await page.viewport(375, 812)
    render(
      <div>
        <WithGear theme="system" canExportCurrent goal={0} subscription={{ active: false }} plus={false} sync={SYNC_OFF} onThemeChange={vi.fn()} onExport={vi.fn()} onExportCurrent={vi.fn()} onExportCurrentAs={vi.fn()} onGoalChange={vi.fn()} onImport={vi.fn()} onBackup={vi.fn()} onRestore={vi.fn()} onPlusChange={vi.fn()} />
      </div>,
    )
    await userEvent.click(screen.getByLabelText('Settings'))
    await userEvent.click(screen.getByRole('button', { name: /^Look,/ }))
    // Each under its own tab of Look's tray, where they are two rows to swipe along.
    for (const [tab, group] of [['Theme', 'Themes'], ['Style', 'Styles']]) {
      await userEvent.click(screen.getByRole('tab', { name: tab }))
      const names = within(screen.getByRole('radiogroup', { name: group })).getAllByRole('radio').map((tile) => tile.querySelector<HTMLElement>('span.flex-1')!)
      // The ten named, and one's own.
      expect(names.length).toBeGreaterThan(10)
      for (const name of names) expect(name.scrollWidth, name.textContent!).toBeLessThanOrEqual(name.clientWidth)
    }
  })

  // Where a name takes two lines, Purple Green beside its Plus lock, its row
  // stood taller than the rest, and Cream Soda beside it.
  it.each([[1280, 800, 'a Mac'], [375, 812, 'an iPhone']])('keeps every theme tile one size at %ix%i (%s)', async (width, height) => {
    await page.viewport(width, height)
    render(
      <div>
        <WithGear theme="system" canExportCurrent goal={0} subscription={{ active: false }} plus={false} sync={SYNC_OFF} onThemeChange={vi.fn()} onExport={vi.fn()} onExportCurrent={vi.fn()} onExportCurrentAs={vi.fn()} onGoalChange={vi.fn()} onImport={vi.fn()} onBackup={vi.fn()} onRestore={vi.fn()} onPlusChange={vi.fn()} />
      </div>,
    )
    await userEvent.click(screen.getByLabelText('Settings'))
    await userEvent.click(screen.getByRole('button', { name: /^Look,/ }))
    // The themes and the styles, each under its own tab, each group its own one size.
    for (const [tab, group] of [['Theme', 'Themes'], ['Style', 'Styles']]) {
      await userEvent.click(screen.getByRole('tab', { name: tab }))
      const sizes = within(screen.getByRole('radiogroup', { name: group })).getAllByRole('radio').map((tile) => `${Math.round(tile.getBoundingClientRect().width)}×${Math.round(tile.getBoundingClientRect().height)}`)
      expect(new Set(sizes), `${group}: ${sizes.join(' ')}`).toHaveProperty('size', 1)
    }
  })

  // Look as one screen (the owner's pick of 16 December). The page used to scroll away above four screens of choices.
  it('keeps the page in view on a phone, down to the end of the longest part of the tray', async () => {
    await page.viewport(375, 812)
    render(
      <div>
        <WithGear theme="system" canExportCurrent goal={0} subscription={{ active: false }} plus={false} sync={SYNC_OFF} onThemeChange={vi.fn()} onExport={vi.fn()} onExportCurrent={vi.fn()} onExportCurrentAs={vi.fn()} onGoalChange={vi.fn()} onImport={vi.fn()} onBackup={vi.fn()} onRestore={vi.fn()} onPlusChange={vi.fn()} />
      </div>,
    )
    await userEvent.click(screen.getByLabelText('Settings'))
    await userEvent.click(screen.getByRole('button', { name: /^Look,/ }))
    await userEvent.click(screen.getByRole('tab', { name: 'Text' }))
    const reset = screen.getByRole('button', { name: 'Reset to default' })
    reset.scrollIntoView({ block: 'end' })
    // The tray is what scrolls, under a page that stays where it is (the owner's word on build 76).
    const tray = reset.closest<HTMLElement>('[data-look-tray]')!
    expect(tray.scrollTop).toBeGreaterThan(100)
    const scroller = tray.parentElement!.closest<HTMLElement>('.overflow-y-auto')!
    expect(scroller.scrollTop).toBe(0)
    const within_ = (element: Element, box: Element = scroller) => element.getBoundingClientRect().top >= box.getBoundingClientRect().top - 1 && element.getBoundingClientRect().bottom <= box.getBoundingClientRect().bottom + 1
    const sample = screen.getByText('Chapter one').closest<HTMLElement>('[aria-hidden]')!
    expect(within_(sample)).toBe(true)
    expect(within_(screen.getByRole('tablist', { name: 'Look' }))).toBe(true)
    // And what's under it is still to be reached: the last row is clear of it.
    expect(within_(reset, tray)).toBe(true)
    expect(within_(tray)).toBe(true)
    expect(reset.getBoundingClientRect().top).toBeGreaterThan(screen.getByRole('tablist', { name: 'Look' }).getBoundingClientRect().bottom)
  })

  it.each([[375, 812, 'an iPhone', true], [1280, 800, 'a Mac', false]])('sets the themes, styles and wallpapers at %ix%i (%s) as rows to swipe along: %s', async (width, height, _name, swiped) => {
    await page.viewport(width, height)
    render(
      <div>
        <WithGear theme="system" canExportCurrent goal={0} subscription={{ active: false }} plus={false} sync={SYNC_OFF} onThemeChange={vi.fn()} onExport={vi.fn()} onExportCurrent={vi.fn()} onExportCurrentAs={vi.fn()} onGoalChange={vi.fn()} onImport={vi.fn()} onBackup={vi.fn()} onRestore={vi.fn()} onPlusChange={vi.fn()} />
      </div>,
    )
    await userEvent.click(screen.getByLabelText('Settings'))
    await userEvent.click(screen.getByRole('button', { name: /^Look,/ }))
    // Every part's name whole in its tab, and the five in the width there is.
    const tabs = screen.getByRole('tablist', { name: 'Look' })
    expect(tabs.scrollWidth).toBeLessThanOrEqual(tabs.clientWidth)
    for (const tab of within(tabs).getAllByRole('tab')) expect(tab.scrollWidth, tab.textContent!).toBeLessThanOrEqual(tab.clientWidth)
    for (const [tab, group, rows] of [['Theme', 'Themes', 2], ['Style', 'Styles', 2], ['Wallpaper', 'Wallpapers', 1]] as const) {
      await userEvent.click(screen.getByRole('tab', { name: tab }))
      const tray = screen.getByRole('radiogroup', { name: group })
      const tiles = within(tray).getAllByRole('radio')
      expect(tray.scrollWidth > tray.clientWidth, group).toBe(swiped)
      if (swiped) {
        // Out to the screen's edges, and no more rows than leave the page its room.
        expect(Math.round(tray.getBoundingClientRect().left)).toBe(0)
        expect(Math.round(tray.getBoundingClientRect().right)).toBe(width)
        expect(new Set(tiles.map((tile) => Math.round(tile.getBoundingClientRect().top))).size, group).toBe(rows)
        // The last can be brought in whole.
        tiles.at(-1)!.scrollIntoView({ inline: 'end', block: 'nearest' })
        expect(tiles.at(-1)!.getBoundingClientRect().right).toBeLessThanOrEqual(width)
      }
    }
  })

  // One line held about four of a code's six groups, so a pasted code couldn't
  // be checked by eye before connecting. On a phone the text must stay 16px,
  // or iOS zooms in, so no single line holds it there either.
  it('shows the whole of a sync code being entered', async () => {
    await page.viewport(375, 812)
    render(
      <div>
        <WithGear theme="system" canExportCurrent goal={0} subscription={{ active: false }} plus={false} sync={SYNC_OFF} openTo={{ view: 'sync', at: 1 }} onThemeChange={vi.fn()} onExport={vi.fn()} onExportCurrent={vi.fn()} onExportCurrentAs={vi.fn()} onGoalChange={vi.fn()} onImport={vi.fn()} onBackup={vi.fn()} onRestore={vi.fn()} onPlusChange={vi.fn()} />
      </div>,
    )
    const field = screen.getByLabelText<HTMLInputElement | HTMLTextAreaElement>('Sync code')
    await userEvent.type(field, 'ABCD-EFGH-JKMN-PQRS-TVWX-YZ23')
    expect(field.scrollWidth).toBeLessThanOrEqual(field.clientWidth)
    expect(field.scrollHeight).toBeLessThanOrEqual(field.clientHeight)
  })

  // Seen on an iPad: a Nib Plus tile, opened out, stopped short of the sheet's foot, the page being shorter than the sheet.
  // A name on one line was once wider than the row on a small phone at the largest text, and the card cut it off.
  // Everything twice the size, as iOS's Larger Text makes it: the page zoomed.
  it('shows the whole of the copyright line on a small phone at the largest text', async () => {
    await page.viewport(320, 700)
    document.documentElement.style.setProperty('zoom', '2')
    try {
      render(<WithGear theme="system" canExportCurrent goal={0} subscription={{ active: false }} plus={false} sync={SYNC_OFF} onThemeChange={vi.fn()} onExport={vi.fn()} onExportCurrent={vi.fn()} onExportCurrentAs={vi.fn()} onGoalChange={vi.fn()} onImport={vi.fn()} onBackup={vi.fn()} onRestore={vi.fn()} onPlusChange={vi.fn()} />)
      await userEvent.click(screen.getByLabelText('Settings'))
      await userEvent.click(screen.getByRole('button', { name: /^Help & about,/ }))
      // Between the edges the row above it keeps: where "Version" starts and where its number ends.
      const name = screen.getByText('© 2027 Andrew Neitsch').getBoundingClientRect()
      expect(name.left).toBeGreaterThanOrEqual(screen.getByText('Version').getBoundingClientRect().left - 1)
      expect(name.right).toBeLessThanOrEqual(screen.getByText('Version').nextElementSibling!.getBoundingClientRect().right + 1)
    } finally {
      document.documentElement.style.removeProperty('zoom')
    }
  })

  it('keeps its page as tall as the sheet, so a tile opened out on a short page reaches its foot', async () => {
    await page.viewport(1180, 820)
    render(<WithGear theme="system" canExportCurrent goal={0} subscription={{ active: false }} plus={false} sync={SYNC_OFF} onThemeChange={vi.fn()} onExport={vi.fn()} onExportCurrent={vi.fn()} onExportCurrentAs={vi.fn()} onGoalChange={vi.fn()} onImport={vi.fn()} onBackup={vi.fn()} onRestore={vi.fn()} onPlusChange={vi.fn()} />)
    await userEvent.click(screen.getByLabelText('Settings'))
    await userEvent.click(screen.getByRole('button', { name: /^Nib Plus,/ }))
    await userEvent.click(await screen.findByRole('button', { name: /^Your book,/ }))
    const sheet = screen.getByRole('dialog', { name: 'Settings' })
    const panel = await screen.findByRole('region', { name: 'Your book' })
    await Promise.all(panel.getAnimations().map((animation) => animation.finished))
    expect(Math.round(panel.getBoundingClientRect().bottom)).toBe(Math.round(sheet.getBoundingClientRect().bottom - parseFloat(getComputedStyle(sheet).borderBottomWidth)))
  })
})

/** Settings → Look on a wider screen, what its choices are seen on, and how a choice answers (step 3, 16 December 2026). */
describe('Look’s stage', () => {
  const SETTINGS = <WithGear theme="system" canExportCurrent goal={0} subscription={{ active: false }} plus={false} sync={SYNC_OFF} onThemeChange={vi.fn()} onExport={vi.fn()} onExportCurrent={vi.fn()} onExportCurrentAs={vi.fn()} onGoalChange={vi.fn()} onImport={vi.fn()} onBackup={vi.fn()} onRestore={vi.fn()} onPlusChange={vi.fn()} />
  const open = async (width: number, height: number) => {
    await page.viewport(width, height)
    render(<div>{SETTINGS}</div>)
    await userEvent.click(screen.getByLabelText('Settings'))
    await userEvent.click(screen.getByRole('button', { name: /^Look,/ }))
    // The place opens out of its tile: measured once it has.
    await Promise.all(document.getAnimations().map((animation) => animation.finished))
  }
  /** What script set going on it (the answer to a tap), not a transition or a rule's animation. */
  const sprung = (element: Element) => element.getAnimations().filter((animation) => !(animation instanceof CSSTransition) && !(animation instanceof CSSAnimation)).length
  const stage = () => document.querySelector<HTMLElement>('[data-stage]')!
  const tabs = () => screen.getByRole('tablist', { name: 'Look' })
  const root = document.documentElement
  afterEach(() => {
    for (const name of ['style', 'motion']) delete root.dataset[name]
  })

  it.each([
    [1280, 800, 'a Mac'],
    [820, 1180, 'an iPad'],
    [844, 390, 'a phone on its side'],
  ])('stands the page beside the tray at %ix%i (%s), in view down to the end of the longest part', async (width, height) => {
    await open(width, height)
    const sheet = screen.getByRole('dialog', { name: 'Settings' }).getBoundingClientRect()
    // Side by side, both inside the sheet, the page the narrower.
    expect(stage().getBoundingClientRect().right).toBeLessThanOrEqual(tabs().getBoundingClientRect().left)
    expect(stage().getBoundingClientRect().left).toBeGreaterThanOrEqual(sheet.left)
    expect(tabs().getBoundingClientRect().right).toBeLessThanOrEqual(sheet.right)
    expect(stage().getBoundingClientRect().width).toBeLessThan(tabs().getBoundingClientRect().width)
    expect(stage().getBoundingClientRect().width).toBeGreaterThan(220)

    await userEvent.click(screen.getByRole('tab', { name: 'Text' }))
    const reset = screen.getByRole('button', { name: 'Reset to default' })
    reset.scrollIntoView({ block: 'end' })
    // On a screen with the height for it the tray scrolls by itself; on a phone on its side, the whole place.
    const tray = reset.closest<HTMLElement>('[data-look-tray]')!
    const scroller = height >= 600 ? tray : tray.closest<HTMLElement>('.overflow-y-auto')!
    expect(scroller.scrollTop).toBeGreaterThan(50)
    const sheetBox = scroller === tray ? tray.parentElement!.closest<HTMLElement>('.overflow-y-auto')! : scroller
    const inView = (element: Element) => element.getBoundingClientRect().top >= sheetBox.getBoundingClientRect().top - 1 && element.getBoundingClientRect().bottom <= sheetBox.getBoundingClientRect().bottom + 1
    if (height >= 600) expect(inView(stage())).toBe(true)
    expect(inView(tabs())).toBe(true)
    expect(inView(reset)).toBe(true)
    // The tray's rows are under its tabs, not under the page.
    expect(reset.getBoundingClientRect().left).toBeGreaterThanOrEqual(stage().getBoundingClientRect().right)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width)
  })

  // Two panes (the owner's word on build 76, 16 December): the place's name, the page and the tabs stay where they
  // are, and the tray is what scrolls. Before, the whole place scrolled: the name went off the top and the page moved
  // up to where it stuck; and a part opened while the tray was scrolled down showed an empty tray.
  it.each([
    [375, 812, 'an iPhone'],
    [820, 1180, 'an iPad'],
    [1280, 800, 'a Mac'],
  ])('keeps the page where it is at %ix%i (%s) and scrolls only the tray', async (width, height) => {
    await open(width, height)
    await userEvent.click(screen.getByRole('tab', { name: 'Text' }))
    const still = () => [screen.getByRole('heading', { name: 'Look' }), stage(), tabs()].map((element) => Math.round(element.getBoundingClientRect().top))
    const before = still()
    const reset = screen.getByRole('button', { name: 'Reset to default' })
    reset.scrollIntoView({ block: 'end' })
    const tray = reset.closest<HTMLElement>('[data-look-tray]')!
    expect(tray.scrollTop).toBeGreaterThan(50)
    expect(still()).toEqual(before)
    // Nothing else in the sheet has moved, and the tray is all of it that's left under the tabs.
    const sheet = screen.getByRole('dialog', { name: 'Settings' })
    for (const other of sheet.querySelectorAll<HTMLElement>('*')) if (other !== tray) expect(other.scrollTop, other.className).toBe(0)
    expect(tray.contains(stage())).toBe(false)
    expect(tray.contains(tabs())).toBe(false)
    expect(tray.getBoundingClientRect().top).toBeGreaterThanOrEqual(tabs().getBoundingClientRect().bottom - 1)
    expect(Math.abs(tray.getBoundingClientRect().bottom - sheet.getBoundingClientRect().bottom)).toBeLessThanOrEqual(2)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width)
    // Another part starts from its top.
    await userEvent.click(screen.getByRole('tab', { name: 'Style' }))
    expect(tray.scrollTop).toBe(0)
    expect(within(screen.getByRole('radiogroup', { name: 'Styles' })).getAllByRole('radio')[0].getBoundingClientRect().top).toBeGreaterThanOrEqual(tray.getBoundingClientRect().top)
  })

  // On a phone Settings is the whole screen, and a style's frame drawn at the sheet's own edge ran under the status
  // bar and was cut off by the screen's round corners (the owner's word on build 76, of Typewriter; on build 77, of
  // Sketch and Bold, which still drew theirs there). There the frame is drawn inside the screen's safe area, curved
  // as the screen's corners are, and the sheet's own edge is bare, as it is in Plain.
  it.each(['typewriter', 'letterpress', 'deco', 'bold', 'sketch'])('draws %s’s frame of a sheet inside a phone’s screen, curved, and at the sheet’s edge on a wider one', async (style) => {
    root.dataset.style = style
    await open(375, 812)
    const sheet = screen.getByRole('dialog', { name: 'Settings' })
    const edge = getComputedStyle(sheet)
    expect(edge.borderTopWidth).toBe('0px')
    expect(edge.boxShadow).toBe('none')
    expect(edge.borderTopLeftRadius).toBe('0px')
    const frame = getComputedStyle(sheet, '::after')
    expect(frame.position).toBe('fixed')
    expect(frame.pointerEvents).toBe('none')
    // No safe area in a browser: its least distance from the screen's edge, clear of the corners.
    expect([frame.top, frame.right, frame.bottom, frame.left]).toEqual(['8px', '8px', '8px', '8px'])
    expect(parseFloat(frame.borderTopWidth)).toBeGreaterThan(0)
    // Every corner is a curve, and what scrolls past the frame's line is not seen outside it.
    for (const corner of [frame.borderTopLeftRadius, frame.borderTopRightRadius, frame.borderBottomRightRadius, frame.borderBottomLeftRadius]) expect(parseFloat(corner)).toBeGreaterThanOrEqual(10)
    expect(frame.boxShadow).toContain('rgb')
    // Nothing the sheet shows is under the frame: its bar and its page start inside it, and its foot ends inside it.
    expect(within(sheet).getByRole('button', { name: 'Done' }).closest('div')!.getBoundingClientRect().top).toBeGreaterThanOrEqual(8 + parseFloat(frame.borderTopWidth))
    expect(sheet.querySelector('[data-look-tray]')!.getBoundingClientRect().bottom).toBeLessThanOrEqual(812 - 8 - parseFloat(frame.borderBottomWidth))
    for (const inside of [within(sheet).getByRole('button', { name: 'Done' }), screen.getByRole('heading', { name: 'Look' })]) {
      expect(inside.getBoundingClientRect().left).toBeGreaterThanOrEqual(8 + parseFloat(frame.borderLeftWidth))
      expect(inside.getBoundingClientRect().right).toBeLessThanOrEqual(375 - 8 - parseFloat(frame.borderRightWidth))
    }
    cleanup()
    await open(1280, 800)
    const wide = screen.getByRole('dialog', { name: 'Settings' })
    expect(getComputedStyle(wide, '::after').content).toBe('none')
    expect(parseFloat(getComputedStyle(wide).borderTopWidth)).toBeGreaterThan(0)
    if (style !== 'typewriter') expect(getComputedStyle(wide).boxShadow).not.toBe('none')
  })

  // The chosen one of a row of choices is a pill inside the row's outline. Its corners were 7 px whatever the style,
  // so where a style rounds the outline more (Soft 18 px, Glass 16 px) the first and the last stood out past its
  // curve, or were cut by it (the owner's screenshots of build 77). A pill's corner follows its row's.
  it.each(['', 'soft', 'glass', 'typewriter'])('keeps the chosen pill of a row of choices inside the row’s outline in the style “%s”', async (style) => {
    if (style) root.dataset.style = style
    await open(375, 812)
    const fits = (pill: Element) => {
      const row = getComputedStyle(pill.parentElement!)
      // The row's outline is 1 px and the pill 1 px inside it: a corner no tighter than the outline's, less those two.
      expect(parseFloat(getComputedStyle(pill).borderTopLeftRadius)).toBeGreaterThanOrEqual(parseFloat(row.borderTopLeftRadius) - 2)
      expect(parseFloat(getComputedStyle(pill).borderBottomRightRadius)).toBeGreaterThanOrEqual(parseFloat(row.borderBottomRightRadius) - 2)
    }
    for (const tab of within(tabs()).getAllByRole('tab')) fits(tab)
    fits(document.querySelector('.nib-segknob')!)
    await userEvent.click(screen.getByRole('tab', { name: 'Text' }))
    for (const name of ['Size', 'Width', 'Line spacing']) for (const choice of within(screen.getByRole('radiogroup', { name })).getAllByRole('radio')) fits(choice)
    // Plain is as it was.
    if (!style) expect(getComputedStyle(within(tabs()).getAllByRole('tab')[0]).borderTopLeftRadius).toBe('7px')
  })

  // Where the static part leaves the tray no room (a phone on its side), the whole place scrolls as it did.
  it('on a phone on its side scrolls the whole place, the tray no pane of its own', async () => {
    await open(700, 390)
    await userEvent.click(screen.getByRole('tab', { name: 'Text' }))
    const reset = screen.getByRole('button', { name: 'Reset to default' })
    reset.scrollIntoView({ block: 'end' })
    const tray = reset.closest<HTMLElement>('[data-look-tray]')!
    expect(tray.scrollTop).toBe(0)
    expect(getComputedStyle(tray).overflowY).toBe('visible')
    expect(tray.closest<HTMLElement>('.overflow-y-auto')!.scrollTop).toBeGreaterThan(50)
  })

  it('shows a style and a wallpaper on the library and the rest on the page, one fading into the other in the same box, so the tabs under it never move', async () => {
    await open(375, 812)
    expect(stage().getBoundingClientRect().bottom).toBeLessThanOrEqual(tabs().getBoundingClientRect().top)
    const [paper, library] = [stage().children[0] as HTMLElement, stage().querySelector<HTMLElement>('.nib-library-preview')!]
    const at = Math.round(tabs().getBoundingClientRect().top)
    for (const [name, on] of [['Style', 'library'], ['Wallpaper', 'library'], ['Colour', 'page'], ['Text', 'page'], ['Theme', 'page']] as const) {
      await userEvent.click(screen.getByRole('tab', { name }))
      expect(stage().dataset.stage).toBe(on)
      await expect.poll(() => [getComputedStyle(paper).opacity, getComputedStyle(library).opacity]).toEqual(on === 'library' ? ['0', '1'] : ['1', '0'])
      expect(Math.round(tabs().getBoundingClientRect().top)).toBe(at)
    }
    // The library fills the page's box exactly.
    expect(Math.round(library.getBoundingClientRect().height)).toBe(Math.round(stage().getBoundingClientRect().height))
    // Its three notes are whole inside it, each with its three lines inside the card.
    for (const card of library.querySelectorAll<HTMLElement>('.nib-card > button')) {
      expect(card.getBoundingClientRect().bottom).toBeLessThanOrEqual(library.getBoundingClientRect().bottom)
      for (const line of card.children) {
        expect(line.getBoundingClientRect().bottom).toBeLessThanOrEqual(card.getBoundingClientRect().bottom)
        // And none cut through its middle: each is as tall as its words.
        expect(line.scrollHeight).toBeLessThanOrEqual(line.clientHeight + 1)
      }
    }
  })

  // The review of 16 December, seen on the iPhone at an accessibility size: the page's picture grew to fill the sheet and stayed stuck there, with the choices out of reach under it; and the last tabs were off the screen.
  it('at iOS’s Larger Text keeps the previews the size they are, as the writing they picture is, and every tab within reach', async () => {
    await open(375, 812)
    // As lib/textSize sets it, for twice the default.
    document.documentElement.style.setProperty('-webkit-text-size-adjust', '200%')
    onTestFinished(() => void document.documentElement.style.removeProperty('-webkit-text-size-adjust'))
    const [paper, library] = [stage().children[0].firstElementChild as HTMLElement, stage().querySelector<HTMLElement>('.nib-library-preview')!]
    expect(getComputedStyle(paper).webkitTextSizeAdjust).toBe('100%')
    expect(getComputedStyle(library).webkitTextSizeAdjust).toBe('100%')
    expect(getComputedStyle(tabs()).webkitTextSizeAdjust).toBe('200%')
    // Chromium doesn't scale by it, so the tabs' words are doubled here by hand.
    for (const tab of screen.getAllByRole('tab')) tab.style.fontSize = '26px'
    const last = screen.getByRole('tab', { name: 'Text' })
    expect(last.textContent).toBe('Text')
    last.scrollIntoView({ inline: 'nearest', block: 'nearest' })
    expect(last.getBoundingClientRect().right).toBeLessThanOrEqual(tabs().getBoundingClientRect().right + 1)
    expect(tabs().getBoundingClientRect().right).toBeLessThanOrEqual(375)
    expect(last.scrollWidth).toBeLessThanOrEqual(last.clientWidth + 1)
    await userEvent.click(last)
    expect(last.getAttribute('aria-selected')).toBe('true')
  })

  // src/styles.css draws a style on the library and its cards: the preview is drawn by the same rules.
  it('draws the style in use on the library’s preview as on the library: Notebook’s ruled lines and hand, Scrapbook’s board', async () => {
    await open(375, 812)
    const library = stage().querySelector<HTMLElement>('.nib-library-preview')!
    const title = library.querySelector<HTMLElement>('[data-title]')!
    expect(getComputedStyle(library).backgroundImage).toBe('none')
    root.dataset.style = 'notebook'
    expect(getComputedStyle(library).backgroundImage).toContain('repeating-linear-gradient')
    expect(getComputedStyle(title).fontFamily).toContain('Caveat')
    root.dataset.style = 'scrapbook'
    expect(getComputedStyle(library).backgroundImage).toContain('radial-gradient')
  })

  it('answers a tap on a choice under the finger and with a ring on the page, and with neither when Motion is None', async () => {
    await open(375, 812)
    expect(stage().querySelector('.nib-look-set')).toBeNull()
    const cream = screen.getByRole('radio', { name: /Cream Soda/ })
    await userEvent.click(cream)
    expect(sprung(cream)).toBe(1)
    await userEvent.click(screen.getByRole('tab', { name: 'Text' }))
    // A tab is no choice: nothing answers.
    expect(sprung(screen.getByRole('tab', { name: 'Text' }))).toBe(0)
    const airy = within(screen.getByRole('radiogroup', { name: 'Line spacing' })).getByRole('radio', { name: 'Airy' })
    await userEvent.click(airy)
    expect(sprung(airy)).toBe(1)
    const ring = stage().querySelector<HTMLElement>('.nib-look-set')!
    expect(getComputedStyle(ring).animationName).toBe('lookSet')
    expect(parseFloat(getComputedStyle(ring).animationDuration)).toBeGreaterThan(0.3)
    // Faded away to nothing when it's done, and never in the way of a tap.
    expect(getComputedStyle(ring).pointerEvents).toBe('none')
    await Promise.all(ring.getAnimations().map((animation) => animation.finished))
    expect(getComputedStyle(ring).opacity).toBe('0')

    root.dataset.motion = 'none'
    const tight = within(screen.getByRole('radiogroup', { name: 'Line spacing' })).getByRole('radio', { name: 'Tight' })
    await userEvent.click(tight)
    expect(sprung(tight)).toBe(0)
    expect(parseFloat(getComputedStyle(stage().querySelector<HTMLElement>('.nib-look-set')!).animationDuration)).toBe(0)
  })
})


describe('Settings’ tiles in the browser', () => {
  // The audit of 2026-11-29: six of them, without Goals and Privacy, left two cells of the grid empty, at four to a row and at two.
  it.each([
    [1280, 800],
    [390, 844],
  ])('fill their grid, at %ix%i', async (width, height) => {
    await page.viewport(width, height)
    render(<WithGear theme="system" canExportCurrent goal={0} subscription={{ active: false }} plus={false} sync={SYNC_OFF} onThemeChange={vi.fn()} onExport={vi.fn()} onExportCurrent={vi.fn()} onExportCurrentAs={vi.fn()} onGoalChange={vi.fn()} onImport={vi.fn()} onBackup={vi.fn()} onRestore={vi.fn()} onPlusChange={vi.fn()} />)
    await userEvent.click(screen.getByLabelText('Settings'))
    const look = await screen.findByRole('button', { name: /^Look,/ })
    const grid = look.parentElement!
    const tiles = [...grid.children].map((tile) => tile.getBoundingClientRect())
    const style = getComputedStyle(grid)
    const columns = style.gridTemplateColumns.split(' ').map(parseFloat)
    const rows = style.gridTemplateRows.split(' ').map(parseFloat)
    const gap = parseFloat(style.columnGap)
    const at = grid.getBoundingClientRect()
    const empty: string[] = []
    rows.forEach((height, row) =>
      columns.forEach((across, column) => {
        const x = at.left + columns.slice(0, column).reduce((sum, one) => sum + one + gap, 0) + across / 2
        const y = at.top + rows.slice(0, row).reduce((sum, one) => sum + one + gap, 0) + height / 2
        if (!tiles.some((tile) => x >= tile.left && x <= tile.right && y >= tile.top && y <= tile.bottom)) empty.push(`row ${row + 1}, column ${column + 1}`)
      }),
    )
    expect(empty).toEqual([])
  })
})
