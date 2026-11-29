import { describe, expect, it } from 'vitest'
import { matches, numberSearched } from './stampSearch'

describe('searching the Stampbook', () => {
  it('finds a name by the start of each word searched, in any order, whatever the case, accents or apostrophes', () => {
    expect(matches('shore cr', 'Shore Crab')).toBe(true)
    expect(matches('CRAB shore', 'Shore Crab')).toBe(true)
    expect(matches('writer', 'The Writer’s Desk')).toBe(true)
    expect(matches("writer's desk", 'The Writer’s Desk')).toBe(true)
    expect(matches('writers', 'The Writer’s Desk')).toBe(true)
    expect(matches('creme', 'Crème Brûlée')).toBe(true)
    // In any of the texts given: a stamp's name, or what its drawing shows.
    expect(matches('anglerfish', 'Deep Water', 'An anglerfish in the deep')).toBe(true)
  })

  it('needs every word, and each from the start of a word', () => {
    expect(matches('shore lobster', 'Shore Crab')).toBe(false)
    expect(matches('rab', 'Shore Crab')).toBe(false)
    // Nothing searched finds nothing, not everything.
    expect(matches('', 'Shore Crab')).toBe(false)
    expect(matches('  ’ ', 'Shore Crab')).toBe(false)
  })

  it('reads a number searched, as the book writes it or plainly', () => {
    expect(numberSearched('327')).toBe(327)
    expect(numberSearched(' No. 8 ')).toBe(8)
    expect(numberSearched('no 150')).toBe(150)
    expect(numberSearched('#191')).toBe(191)
    expect(numberSearched('№ 42')).toBe(42)
    expect(numberSearched('crab')).toBeNull()
    expect(numberSearched('door 3')).toBeNull()
    expect(numberSearched('3 crabs')).toBeNull()
  })
})
