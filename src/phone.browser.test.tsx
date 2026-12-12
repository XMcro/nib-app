// The Playwright provider's types, for cdp()'s send (touch emulation below).
/// <reference types="@vitest/browser-playwright" />
import { afterEach, describe, expect, it, onTestFinished } from 'vitest'
import { cdp, page } from 'vitest/browser'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { App } from './App'
import { DailyCoins } from './components/DailyCoins'
import { db } from './db/db'
import * as items from './db/items'
import { makeCategory, makeFolder, removeCategory, removeFolder } from './lib/folders'
import './index.css'

/**
 * The library and the text at a phone's size and a desktop's, and where the
 * text starts under the controls above it. Only a real layout can show these.
 */

const library = () => document.querySelector<HTMLElement>('.nib-library')!
const main = () => document.querySelector('main')!
const newNote = () => act(async () => within(library()).getByRole('button', { name: 'New note' }).click())

afterEach(cleanup)

describe('a library of many folders and categories, on a phone', () => {
  // The audit of 2026-11-29: the title, the search and the chips don't scroll, and a vault brought in with its
  // 12 folders and 30 tags stood 918 points tall, the notes below the screen and out of reach.
  it('keeps its chips to a third of the screen, scrolling in their own place, with the notes in sight under them', async () => {
    localStorage.clear()
    await db.items.clear()
    for (let i = 0; i < 12; i++) makeFolder(`Folder number ${i + 1}`, { folders: [], categories: [] })
    for (let i = 0; i < 30; i++) makeCategory(`category ${i + 1}`, 'blue', { folders: [], categories: [] })
    onTestFinished(() => {
      for (let i = 0; i < 12; i++) removeFolder(`Folder number ${i + 1}`)
      for (let i = 0; i < 30; i++) removeCategory(`category ${i + 1}`)
      localStorage.clear()
    })
    const id = await items.create('note', { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Tides' }] }] })
    await page.viewport(390, 844)
    await act(async () => void render(<App />))
    const chips = within(library()).getByRole('group', { name: 'Show' })
    await expect.poll(() => within(chips).queryAllByRole('button').length).toBeGreaterThan(40)
    const box = chips.getBoundingClientRect()
    expect(box.height).toBeLessThanOrEqual(844 * 0.32 + 1)
    expect(chips.scrollHeight).toBeGreaterThan(chips.clientHeight)
    expect(getComputedStyle(chips).overflowY).toBe('auto')
    // Six of a phone's rows and half of a seventh: a row cut through says there are more.
    expect(getComputedStyle(chips).maxHeight).toBe('270px')
    // The first note is on the screen, with room to read it; and the last chip is reached by scrolling the chips.
    const card = library().querySelector<HTMLElement>(`[data-id="${id}"]`)!
    expect(card.getBoundingClientRect().top).toBeLessThan(844 - 150)
    const last = within(chips).getAllByRole('button').at(-1)!
    last.scrollIntoView({ block: 'nearest' })
    const seen = last.getBoundingClientRect()
    expect(seen.bottom).toBeLessThanOrEqual(chips.getBoundingClientRect().bottom + 1)
    expect(seen.top).toBeGreaterThanOrEqual(chips.getBoundingClientRect().top - 1)
  })

  it('leaves a few chips as they were, with nothing to scroll', async () => {
    localStorage.clear()
    await db.items.clear()
    makeFolder('Novel', { folders: [], categories: [] })
    onTestFinished(() => {
      removeFolder('Novel')
      localStorage.clear()
    })
    await page.viewport(390, 844)
    await act(async () => void render(<App />))
    const chips = within(library()).getByRole('group', { name: 'Show' })
    await expect.poll(() => within(chips).queryByRole('button', { name: /Novel/ })).not.toBeNull()
    expect(chips.scrollHeight).toBeLessThanOrEqual(chips.clientHeight)
  })
})

describe('at phone width', () => {
  it('starts a document from the round button, the text the whole screen, and goes back to the list', async () => {
    await page.viewport(375, 812)
    await act(async () => void render(<App />))
    expect(getComputedStyle(within(library()).getByRole('button', { name: 'New note' })).position).toBe('fixed')

    await newNote()
    await expect.poll(() => library().dataset.open).toBe('false')
    expect(main().getBoundingClientRect().width).toBe(375)

    await act(async () => within(main()).getByRole('button', { name: 'Notes' }).click())
    await expect.poll(() => library().dataset.open).toBe('true')
  })
})

describe('at desktop width', () => {
  it('puts the library away for a new note, with the cursor ready', async () => {
    await page.viewport(1280, 800)
    await act(async () => void render(<App />))
    await newNote()
    await expect.poll(() => library().dataset.open).toBe('false')
    // Outside the iOS app a new note is "cursor ready" (nativeFocus.browser.test).
    await expect.poll(() => document.activeElement?.closest('.ProseMirror')).not.toBeNull()
  })
})

describe('a phone on its side', () => {
  // Wider than `sm`, so by width alone it was a desktop, with a desktop's
  // controls to reach by touch.
  it('is a phone too: the phone rules answer to a touch screen under 500px tall', async () => {
    await page.viewport(800, 400)
    const element = document.createElement('div')
    element.className = 'phone:fixed'
    document.body.append(element)
    onTestFinished(() => element.remove())
    expect(getComputedStyle(element).position).toBe('static')

    await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
    try {
      expect(getComputedStyle(element).position).toBe('fixed')
    } finally {
      await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: false })
    }
  })
})

describe('the top of the text', () => {
  it.each([
    [375, 812],
    [1280, 800],
  ])('scrolls away under the way back, Commands and Settings rather than behind them, at %ix%i', async (width, height) => {
    await page.viewport(width, height)
    await act(async () => void render(<App />))
    await newNote()
    await expect.poll(() => library().dataset.open).toBe('false')
    const scroller = document.querySelector<HTMLElement>('[data-scroll]')!.getBoundingClientRect()
    for (const name of ['Notes', 'Settings']) expect(within(main()).getByRole('button', { name }).getBoundingClientRect().bottom, name).toBeLessThanOrEqual(scroller.top)
    // Unscrolled, the text starts where it always did: 114px down, once it has arrived.
    document.querySelector('.ProseMirror')!.getAnimations().forEach((animation) => animation.finish())
    const text = document.querySelector('.ProseMirror')!.getBoundingClientRect()
    expect(Math.round(text.top - main().getBoundingClientRect().top)).toBe(114)
  })
})

describe('the settings screen', () => {
  it('scrolls, in its longest place, rather than running past the top of a short screen', async () => {
    await page.viewport(874, 402)
    await act(async () => void render(<App />))
    await act(async () => within(library()).getByRole('button', { name: 'Settings' }).click())
    await act(async () => screen.getByRole('button', { name: /^Look,/ }).click())
    const sheet = screen.getByRole('dialog', { name: 'Settings' }).getBoundingClientRect()
    expect(sheet.top).toBeGreaterThanOrEqual(0)
    expect(sheet.bottom).toBeLessThanOrEqual(402)
    let scroller: HTMLElement | null = screen.getByRole('radiogroup', { name: 'Themes' })
    while (scroller && !(scroller.scrollHeight > scroller.clientHeight && getComputedStyle(scroller).overflowY === 'auto')) scroller = scroller.parentElement
    expect(screen.getByRole('dialog', { name: 'Settings' }).contains(scroller)).toBe(true)
  })
})

/** A note in a folder, its title its first line, ready in the library. */
async function noteIn(folder: string | undefined, title: string) {
  const id = crypto.randomUUID()
  await items.createMany([{ kind: 'note', id, folder, body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: title }] }, { type: 'paragraph', content: [{ type: 'text', text: 'The tide came in.' }] }] } }])
  return id
}

/** A touch screen, as on an iPhone: Commands shows, and the phone rules answer on its side. */
async function touch() {
  await cdp().send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  onTestFinished(() => void cdp().send('Emulation.setTouchEmulationEnabled', { enabled: false }))
}

describe('the chips on a phone 320 points wide', () => {
  // The audit of 2026-11-29: beside Select and the order they stood in a column 185 wide, two short chips to a row, and a
  // name of 55 characters ran off the screen with no way to read it.
  const LONG = 'Correspondence with the regional newspaper editors 1999'
  it('have a row of their own, and a long name is cut short inside its chip, its count still showing', async () => {
    localStorage.clear()
    await db.items.clear()
    for (const name of ['Drafts', LONG, 'Ideas']) makeFolder(name, { folders: [], categories: [] })
    onTestFinished(() => {
      for (const name of ['Drafts', LONG, 'Ideas']) removeFolder(name)
      localStorage.clear()
    })
    await noteIn(LONG, 'Tides')
    await page.viewport(320, 568)
    await act(async () => void render(<App />))
    const chips = within(library()).getByRole('group', { name: 'Show' })
    const chip = await within(chips).findByRole('button', { name: /^Correspondence/ })
    const select = await within(library()).findByRole('button', { name: 'Select' })
    const row = chips.getBoundingClientRect()
    expect(row.width).toBeGreaterThanOrEqual(320 - 32 - 1)
    expect(select.getBoundingClientRect().top).toBeGreaterThanOrEqual(row.bottom - 1)
    const box = chip.getBoundingClientRect()
    expect(box.right).toBeLessThanOrEqual(row.right + 1)
    const name = chip.querySelector<HTMLElement>('.truncate')!
    expect(name.scrollWidth).toBeGreaterThan(name.clientWidth)
    const count = chip.querySelector<HTMLElement>('.nib-count')!
    expect(count.textContent).toBe('1')
    expect(count.getBoundingClientRect().right).toBeLessThanOrEqual(box.right)
  })
})

describe('a card’s title in a right-to-left script', () => {
  // The audit of 2026-11-29: laid out left to right, it was cut at its start, its first words out of sight.
  it('starts at the right and is cut at its end', async () => {
    localStorage.clear()
    await db.items.clear()
    const title = 'مرحبا بالعالم، هذه ملاحظة باللغة العربية مرحبا بالعالم، هذه ملاحظة باللغة العربية'
    const id = await noteIn(undefined, title)
    await page.viewport(390, 844)
    await act(async () => void render(<App />))
    await expect.poll(() => library().querySelector(`[data-id="${id}"] [data-title]`)).not.toBeNull()
    const shown = library().querySelector<HTMLElement>(`[data-id="${id}"] [data-title]`)!
    const first = document.createRange()
    first.setStart(shown.firstChild!, 0)
    first.setEnd(shown.firstChild!, 1)
    const box = shown.getBoundingClientRect()
    const letter = first.getBoundingClientRect()
    expect(letter.right).toBeLessThanOrEqual(box.right + 1)
    expect(letter.left).toBeGreaterThanOrEqual(box.left - 1)
  })
})

describe('the round New button', () => {
  // The audit of 2026-11-29: at 320 points it covered Folders and categories' Add, and under the Stampbook's and the
  // Market's cards it showed past their edge.
  it('isn’t over a place standing in for the list, nor under a sheet', async () => {
    localStorage.clear()
    await db.items.clear()
    makeFolder('Novel', { folders: [], categories: [] })
    onTestFinished(() => {
      removeFolder('Novel')
      localStorage.clear()
    })
    await page.viewport(320, 568)
    await act(async () => void render(<App />))
    const newNote = within(library()).getByRole('button', { name: 'New note' })
    expect(getComputedStyle(newNote).display).not.toBe('none')
    await act(async () => within(library()).getByRole('button', { name: 'Edit folders and categories' }).click())
    await expect.poll(() => within(library()).queryByRole('textbox', { name: 'New folder' })).not.toBeNull()
    expect(getComputedStyle(newNote).display).toBe('none')
    await act(async () => within(library()).getByRole('button', { name: '← Back' }).click())
    await expect.poll(() => getComputedStyle(newNote).display).not.toBe('none')
    await act(async () => within(library()).getByRole('button', { name: 'Settings' }).click())
    await screen.findByRole('dialog', { name: 'Settings' })
    expect(getComputedStyle(newNote).visibility).toBe('hidden')
  })
})

describe('a notice in the library’s footer', () => {
  // The close of 2026-11-30: beside Undo, Dismiss and Trash, with 200% text "Moved to the trash." had a column 6 points
  // wide, and Dismiss and Trash went under the round New button. On an upright phone its words have a line of their own,
  // with what can be done under them, and New floats above the footer, however tall; on a wider screen, one line as before.
  it.each([
    [320, 568, true],
    [390, 844, true],
    [1280, 800, false],
  ])('has its words to itself on a phone, clear of New, at %ix%i', async (width, height, phone) => {
    localStorage.clear()
    await db.items.clear()
    await noteIn(undefined, 'Tides')
    await page.viewport(width, height)
    if (phone) await touch()
    await act(async () => void render(<App />))
    const trash = await within(library()).findByRole('button', { name: 'Move Tides to trash' })
    await act(async () => trash.click())
    const words = await within(library()).findByText('Moved to the trash.')
    document.getAnimations().forEach((animation) => animation.finish())
    const text = words.getBoundingClientRect()
    const buttons = [...library().querySelectorAll('footer button')].map((button) => [button.textContent, button.getBoundingClientRect()] as const)
    expect(buttons.map(([name]) => name)).toEqual(['Undo', 'Dismiss', 'Trash (1)'])
    if (!phone) {
      for (const [name, box] of buttons) expect(Math.abs(box.top + box.height / 2 - (text.top + text.height / 2)), name!).toBeLessThanOrEqual(1)
      return
    }
    // The footer's own height under it, as with nothing said: 15 points of the list between them, once it's been measured.
    const gap = () => library().querySelector('footer')!.getBoundingClientRect().top - within(library()).getByRole('button', { name: 'New note' }).getBoundingClientRect().bottom
    await expect.poll(() => Math.round(gap())).toBe(15)
    for (const [name, box] of buttons) {
      expect(box.top, name!).toBeGreaterThanOrEqual(text.bottom)
      expect(box.bottom, name!).toBeLessThanOrEqual(height)
    }
  })
})

describe('first steps beside the way back', () => {
  // The audit of 2026-11-29: on a phone, beside the way back, the folder and today's pack, they ran 15 points under Commands at 320 and 375.
  it.each([
    [320, 568],
    [375, 667],
  ])('go under the way back rather than under Commands, at %ix%i', async (width, height) => {
    localStorage.clear()
    await db.items.clear()
    localStorage.setItem('nib-firsts', JSON.stringify({ done: ['write'] }))
    makeFolder('Drafts', { folders: [], categories: [] })
    onTestFinished(() => {
      removeFolder('Drafts')
      localStorage.clear()
    })
    const id = await noteIn('Drafts', 'The Lighthouse')
    await page.viewport(width, height)
    await touch()
    await act(async () => void render(<App />))
    await expect.poll(() => library().querySelector(`[data-id="${id}"] > button`)).not.toBeNull()
    await act(async () => library().querySelector<HTMLElement>(`[data-id="${id}"] > button`)!.click())
    await expect.poll(() => library().dataset.open).toBe('false')
    await expect.poll(() => main().querySelector('.absolute.top-3.left-3')?.textContent).toContain('Drafts')
    document.getAnimations().forEach((animation) => animation.finish())
    const firsts = within(main()).getByRole('button', { name: /^First steps, / }).getBoundingClientRect()
    const commands = within(main()).getByRole('button', { name: 'Commands' }).getBoundingClientRect()
    // Commands' words start 8 points into it.
    expect(firsts.right <= commands.left + 8 || firsts.top >= commands.bottom).toBe(true)
  })
})

describe('what’s beside the way back, at iOS’s largest text', () => {
  // The check of 2026-12-11, on a simulator: today's pack stood on Commands' first letter. iOS's adjustment doubles the
  // root's font size (lib/textSize), and with it the rem round Commands and Settings, which the room left for them
  // counted in px. Stood in for by a root of 32px, since only iOS has the adjustment.
  it.each([
    [402, 874],
    [375, 667],
  ])('can reach no further than Commands’ word, at %ix%i', async (width, height) => {
    localStorage.clear()
    await db.items.clear()
    localStorage.setItem('nib-firsts', JSON.stringify({ done: ['write'] }))
    document.documentElement.style.fontSize = '32px'
    onTestFinished(() => {
      document.documentElement.style.removeProperty('font-size')
      localStorage.clear()
    })
    const id = await noteIn(undefined, 'The Lighthouse')
    await page.viewport(width, height)
    await touch()
    await act(async () => void render(<App />))
    await expect.poll(() => library().querySelector(`[data-id="${id}"] > button`)).not.toBeNull()
    await act(async () => library().querySelector<HTMLElement>(`[data-id="${id}"] > button`)!.click())
    await expect.poll(() => library().dataset.open).toBe('false')
    document.getAnimations().forEach((animation) => animation.finish())
    const corner = main().querySelector<HTMLElement>('.absolute.top-3.left-3')!
    const commands = within(main()).getByRole('button', { name: 'Commands' })
    const word = commands.getBoundingClientRect().left + parseFloat(getComputedStyle(commands).paddingLeft)
    // As wide as it's let be: with more beside the way back than there is here.
    corner.style.width = '9999px'
    expect(corner.getBoundingClientRect().right).toBeLessThanOrEqual(word + 1)
  })
})

describe('a note in a folder, at iOS’s largest text on a phone 375 points wide', () => {
  // The independent check of 2026-12-11. At this size the folder's name has given way to nothing (BackToLibrary), yet it
  // still asked for the gap before it: with the room beside the way back counted rightly, that sent it to a line of its
  // own, 40 points of nothing, and first steps to a third. Here iOS's adjustment is stood in for by a root of 32px and
  // every word beside the way back at twice its size.
  it('has first steps on the line under the way back, with no empty line between', async () => {
    localStorage.clear()
    await db.items.clear()
    localStorage.setItem('nib-firsts', JSON.stringify({ done: ['write'] }))
    makeFolder('Drafts', { folders: [], categories: [] })
    document.documentElement.style.fontSize = '32px'
    onTestFinished(() => {
      document.documentElement.style.removeProperty('font-size')
      removeFolder('Drafts')
      localStorage.clear()
    })
    const id = await noteIn('Drafts', 'The Lighthouse')
    await page.viewport(375, 667)
    await touch()
    await act(async () => void render(<App />))
    await expect.poll(() => library().querySelector(`[data-id="${id}"] > button`)).not.toBeNull()
    await act(async () => library().querySelector<HTMLElement>(`[data-id="${id}"] > button`)!.click())
    await expect.poll(() => library().dataset.open).toBe('false')
    await expect.poll(() => main().querySelector('.absolute.top-3.left-3')?.textContent).toContain('Drafts')
    document.getAnimations().forEach((animation) => animation.finish())
    const corner = main().querySelector<HTMLElement>('.absolute.top-3.left-3')!
    const sizes = [corner, ...corner.querySelectorAll<HTMLElement>('*')].map((element) => [element, parseFloat(getComputedStyle(element).fontSize)] as const)
    for (const [element, size] of sizes) element.style.fontSize = `${size * 2}px`
    const back = within(corner).getByRole('button', { name: 'Notes' }).getBoundingClientRect()
    const firsts = within(corner).getByRole('button', { name: /^First steps, / }).getBoundingClientRect()
    // The folder's name is there to be read out, and takes no room.
    expect(within(corner).getByText('Drafts').getBoundingClientRect().width).toBe(0)
    expect(firsts.top).toBeGreaterThanOrEqual(back.bottom)
    // The row gap between them, 0.5rem, and no more.
    expect(firsts.top - back.bottom).toBeLessThanOrEqual(16 + 1)
  })
})

describe('a note in a folder, at the default text', () => {
  it('has the folder’s mark 8 points from the way back, as it was', async () => {
    localStorage.clear()
    await db.items.clear()
    makeFolder('Drafts', { folders: [], categories: [] })
    onTestFinished(() => {
      removeFolder('Drafts')
      localStorage.clear()
    })
    const id = await noteIn('Drafts', 'The Lighthouse')
    await page.viewport(375, 667)
    await touch()
    await act(async () => void render(<App />))
    await expect.poll(() => library().querySelector(`[data-id="${id}"] > button`)).not.toBeNull()
    await act(async () => library().querySelector<HTMLElement>(`[data-id="${id}"] > button`)!.click())
    await expect.poll(() => library().dataset.open).toBe('false')
    await expect.poll(() => main().querySelector('.absolute.top-3.left-3')?.textContent).toContain('Drafts')
    document.getAnimations().forEach((animation) => animation.finish())
    const corner = main().querySelector<HTMLElement>('.absolute.top-3.left-3')!
    const back = within(corner).getByRole('button', { name: 'Notes' }).getBoundingClientRect()
    const name = within(corner).getByText('Drafts')
    const mark = name.previousElementSibling!.getBoundingClientRect()
    expect(Math.round(mark.left - back.right)).toBe(8)
    expect(Math.abs(mark.top + mark.height / 2 - (back.top + back.height / 2))).toBeLessThanOrEqual(1)
    expect(name.getBoundingClientRect().width).toBeGreaterThan(30)
  })
})

describe('first steps opened, on a short screen', () => {
  // The close of 2026-11-30: dropped a row by the wrap above, with 200% text at 390x844 the list ran past the foot of the
  // screen, "Put away" at 876, and nothing scrolled it there. Here a screen as much too short for it at its default text.
  it('scrolls the list to Put away', async () => {
    localStorage.clear()
    await db.items.clear()
    localStorage.setItem('nib-firsts', JSON.stringify({ done: ['write'] }))
    onTestFinished(() => localStorage.clear())
    const id = await noteIn(undefined, 'The Lighthouse')
    await page.viewport(390, 300)
    await touch()
    await act(async () => void render(<App />))
    await expect.poll(() => library().querySelector(`[data-id="${id}"] > button`)).not.toBeNull()
    await act(async () => library().querySelector<HTMLElement>(`[data-id="${id}"] > button`)!.click())
    await expect.poll(() => library().dataset.open).toBe('false')
    await act(async () => within(main()).getByRole('button', { name: /^First steps, / }).click())
    const list = await screen.findByRole('dialog', { name: 'First steps' })
    document.getAnimations().forEach((animation) => animation.finish())
    expect(list.getBoundingClientRect().bottom).toBeLessThanOrEqual(300)
    const away = within(list).getByRole('button', { name: 'Put away' })
    away.scrollIntoView({ block: 'nearest' })
    const box = away.getBoundingClientRect()
    expect(box.bottom).toBeLessThanOrEqual(300)
    expect(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)).toBe(away)
  })
})

describe('the writing at 320 points, its selection showing', () => {
  // The audit of 2026-11-29: the bubble ran 4 points past the side, and the writing scrolled sideways.
  it('doesn’t scroll sideways', async () => {
    localStorage.clear()
    await db.items.clear()
    await page.viewport(320, 568)
    await act(async () => void render(<App />))
    await newNote()
    const scroller = document.querySelector<HTMLElement>('[data-scroll]')!
    expect(getComputedStyle(scroller).overflowX).toBe('hidden')
  })
})

describe('the word count over the writing', () => {
  // The audit of 2026-11-29: on a phone it floats over the text, which scrolled through its words.
  it('stands on the paper', async () => {
    localStorage.clear()
    await db.items.clear()
    const id = await noteIn(undefined, 'The Lighthouse')
    await page.viewport(375, 667)
    await act(async () => void render(<App />))
    await expect.poll(() => library().querySelector(`[data-id="${id}"] > button`)).not.toBeNull()
    await act(async () => library().querySelector<HTMLElement>(`[data-id="${id}"] > button`)!.click())
    const count = await within(main()).findByRole('button', { name: /\d words?/ })
    const paper = document.body.appendChild(document.createElement('div'))
    paper.className = 'bg-paper'
    onTestFinished(() => paper.remove())
    expect(getComputedStyle(count).backgroundColor).toBe(getComputedStyle(paper).backgroundColor)
  })
})

describe('today’s coins on a phone on its side', () => {
  // The audit of 2026-11-29: 412 points tall, it ran past a 390-point screen, Collect under its edge.
  it('fits, Collect on the screen', async () => {
    await page.viewport(844, 390)
    render(<DailyCoins login={{ step: 3, coins: 40 }} points={25} subscribed={false} onCollect={() => 40} onClose={() => {}} />)
    const collect = screen.getByRole('button', { name: 'Collect' })
    expect(collect.getBoundingClientRect().bottom).toBeLessThanOrEqual(390)
    expect(screen.getByRole('dialog', { name: 'Today’s coins' }).getBoundingClientRect().height).toBeLessThanOrEqual(390 - 32)
  })
})

describe('the library on a phone too short for all of it', () => {
  // The audit of 2026-11-29: with larger text on a phone on its side, or the keyboard up, the title, the switch, the search
  // and the chips left the footer under the screen: Trash, the storage line and a failed save's warning out of reach.
  it('scrolls, the footer reached at its end', async () => {
    localStorage.clear()
    await db.items.clear()
    for (let i = 0; i < 6; i++) makeFolder(`Folder number ${i + 1}`, { folders: [], categories: [] })
    onTestFinished(() => {
      for (let i = 0; i < 6; i++) removeFolder(`Folder number ${i + 1}`)
      localStorage.clear()
    })
    await noteIn(undefined, 'Tides')
    await page.viewport(320, 300)
    await act(async () => void render(<App />))
    await expect.poll(() => within(library()).getByRole('group', { name: 'Show' }).querySelectorAll('button').length).toBeGreaterThan(6)
    const footer = library().querySelector('footer')!
    library().scrollTop = library().scrollHeight
    expect(footer.getBoundingClientRect().bottom).toBeLessThanOrEqual(300 + 1)
    expect(footer.getBoundingClientRect().top).toBeGreaterThanOrEqual(0)
  })

  it('keeps a place standing in for the list 9rem tall, as with the keyboard up, and scrolls the rest', async () => {
    localStorage.clear()
    await db.items.clear()
    makeFolder('Novel', { folders: [], categories: [] })
    onTestFinished(() => {
      removeFolder('Novel')
      localStorage.clear()
    })
    await page.viewport(320, 300)
    await act(async () => void render(<App />))
    await act(async () => within(library()).getByRole('button', { name: 'Edit folders and categories' }).click())
    const field = await within(library()).findByRole('textbox', { name: 'New folder' })
    const place = field.closest('.nib-swap')!.parentElement!
    expect(place.getBoundingClientRect().height).toBeGreaterThanOrEqual(144 - 1)
    library().scrollTop = library().scrollHeight
    expect(library().querySelector('footer')!.getBoundingClientRect().bottom).toBeLessThanOrEqual(300 + 1)
  })
})
