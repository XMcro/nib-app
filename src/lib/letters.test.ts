// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import { asksToKeep, isRead, latestLetter, LETTERS, lettersAnswer, lettersOn, markRead, setLetters } from './letters'

beforeEach(() => localStorage.clear())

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
    for (const letter of LETTERS) {
      expect(letter).not.toHaveProperty('date')
      expect(letter.title + letter.body).not.toMatch(/\b20\d\d\b/)
    }
  })

  it('end with this version’s letter, or an earlier one', () => {
    const at = (version: string) => version.split('.').map(Number).reduce((sum, part) => sum * 1000 + part, 0)
    const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }
    expect(at(latestLetter().version)).toBeLessThanOrEqual(at(version))
  })
})
