import { describe, expect, it } from 'vitest'
import { emptyLibrary, noMatches, press, THE_PEN } from './emptyLists'

// Copy draft §40, approved 14 December, with Tap on an iPhone or iPad and Click on a Mac and in a browser.
describe('an empty list', () => {
  it('says how to put something in it, as each device presses a button', () => {
    expect(press(true)).toBe('Tap')
    expect(press(false)).toBe('Click')
    expect(emptyLibrary('note', { all: true }, true)).toBe('No notes yet. Tap New note to jot one down.')
    expect(emptyLibrary('note', { all: true }, false)).toBe('No notes yet. Click New note to jot one down.')
    expect(emptyLibrary('page', { all: true }, true)).toBe('No pages yet. Tap New page to start writing one out.')
    expect(emptyLibrary('note', { named: 'Ideas' }, true)).toBe('No notes in Ideas yet. Tap New note to start one here.')
    expect(emptyLibrary('page', { named: 'Ideas' }, false)).toBe('No pages in Ideas yet. Click New page to start one here.')
    expect(emptyLibrary('note', { archive: true }, true)).toBe('No notes in the archive yet. To put one away here, choose Move to the archive in its ••• menu.')
    expect(emptyLibrary('page', { archive: true }, false)).toBe('No pages in the archive yet. To put one away here, choose Move to the archive in its ••• menu.')
    expect(emptyLibrary('note', { templates: true }, true)).toBe('No note templates yet. Tap New note to make one, or choose More… → Save as template in a note’s ••• menu.')
    expect(emptyLibrary('page', { templates: true }, false)).toBe('No page templates yet. Click New page to make one, or choose More… → Save as template in a page’s ••• menu.')
  })

  // The owner's word, 14 December: on a phone the New button is a pen and no words.
  it('names the pen where that is all the button shows', () => {
    expect(emptyLibrary('note', { all: true }, true, THE_PEN)).toBe('No notes yet. Tap the pen to jot one down.')
    expect(emptyLibrary('page', { all: true }, true, THE_PEN)).toBe('No pages yet. Tap the pen to start writing one out.')
    expect(emptyLibrary('note', { named: 'Ideas' }, true, THE_PEN)).toBe('No notes in Ideas yet. Tap the pen to start one here.')
    expect(emptyLibrary('note', { templates: true }, true, THE_PEN)).toBe('No note templates yet. Tap the pen to make one, or choose More… → Save as template in a note’s ••• menu.')
    expect(emptyLibrary('note', { archive: true }, true, THE_PEN)).toBe(emptyLibrary('note', { archive: true }, true))
  })

  it('found nothing, suggests fewer words only where there were more than one', () => {
    expect(noMatches(0)).toBe('No matches.')
    expect(noMatches(1)).toBe('No matches.')
    expect(noMatches(2)).toBe('No matches. Try fewer words: Nib finds only what has them all.')
  })
})
