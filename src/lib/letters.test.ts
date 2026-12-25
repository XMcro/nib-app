// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import { asksToKeep, isRead, latestLetter, LETTER_1_21_0, LETTERS, lettersAnswer, lettersOn, markRead, setLetters } from './letters'

beforeEach(() => localStorage.clear())

/** A version as one number, 1.21.0 as 1021000, to compare. */
const at = (version: string) => version.split('.').map(Number).reduce((sum, part) => sum * 1000 + part, 0)
const appVersion = () => (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version

describe('letters after an update', () => {
  it('are on till they’re turned off, and the answer is kept', () => {
    expect(lettersAnswer()).toBeNull()
    expect(lettersOn()).toBe(true)
    setLetters(false)
    expect(localStorage.getItem('nib-letters')).toBe('off')
    expect(lettersAnswer()).toBe(false)
    expect(lettersOn()).toBe(false)
    setLetters(true)
    expect(lettersAnswer()).toBe(true)
  })

  it('wait till opened, and once opened stay read', () => {
    const { version } = latestLetter()
    expect(isRead(version)).toBe(false)
    markRead(version)
    markRead(version)
    expect(JSON.parse(localStorage.getItem('nib-letters-read')!)).toEqual([version])
    expect(isRead(version)).toBe(true)
  })

  it('take what’s there damaged as nothing read, and mend it', () => {
    localStorage.setItem('nib-letters-read', '{oops')
    expect(isRead('9.9.9')).toBe(false)
    markRead('9.9.9')
    expect(JSON.parse(localStorage.getItem('nib-letters-read')!)).toContain('9.9.9')
  })

  it('send 1.20.0 as the parcel, asking whether to keep them', () => {
    const letter = LETTERS.find((one) => one.version === '1.20.0')!
    expect(letter.tier).toBe('parcel')
    expect(asksToKeep(letter)).toBe(true)
    // Each Show me opens a card the scene knows.
    expect([...letter.body.matchAll(/data-show="(\w+)"/g)].map((match) => match[1])).toEqual(['ribbon', 'kinds'])
  })

  it('say in 1.20.0 that Look is one screen, before what it says of Nib Plus (copy draft §44)', () => {
    const { body } = LETTERS.find((one) => one.version === '1.20.0')!
    expect(body).toContain('<p>Settings → Look is one screen now.</p><p>Nib Plus now says plainly what it gives.</p>')
  })

  it('carry no date (the owner’s word, 21 December)', () => {
    for (const letter of [...LETTERS, LETTER_1_21_0]) {
      expect(letter).not.toHaveProperty('date')
      expect(letter.title + letter.body).not.toMatch(/\b20\d\d\b/)
    }
  })

  it('end with this version’s letter, or an earlier one', () => {
    expect(at(latestLetter().version)).toBeLessThanOrEqual(at(appVersion()))
  })

  it('have 1.21.0’s ready as an envelope with every improvement and three cards, and send it once Nib is 1.21.0 (copy draft §49, §59 and §60)', () => {
    expect(LETTER_1_21_0.tier).toBe('envelope')
    expect(asksToKeep(LETTER_1_21_0)).toBe(false)
    expect([...LETTER_1_21_0.body.matchAll(/data-show="(\w+)"/g)].map((show) => show[1])).toEqual(['menu', 'tracker', 'todos'])
    expect([...LETTER_1_21_0.body.matchAll(/<div class="r"><span>(.+?)<\/span>/g)].map((row) => row[1])).toEqual([
      'A menu on every note',
      'Keeping track of where it goes',
      'To-dos, a calm list',
      'One free share in a writing group',
      'Writing groups, in the library’s bar',
      'One Features button beside the gear',
      'Colours for your to-do lists',
      'A list to sort by, and longer titles',
      'On a Mac, no title bar',
    ])
    // The bump to 1.21.0 puts it in LETTERS: left out, this says so.
    if (at(appVersion()) >= at('1.21.0')) expect(LETTERS).toContain(LETTER_1_21_0)
    else expect(LETTERS).not.toContain(LETTER_1_21_0)
  })
})
