import { describe, expect, it } from 'vitest'
import { BOOK, SERIES } from './stampbook'
import { pagesOpen, TALE_OPENS, TALES } from './tales'

// Asked 2026-11-25: a tale for each of the stampbook's series, opening as its stamps are found.
describe('the stampbook’s tales', () => {
  it('has one for each series, of five pages, the first open with the first stamp found and the last with 20', () => {
    expect(Object.keys(TALES)).toEqual([...SERIES])
    expect(SERIES.every((series) => TALES[series].pages.length === TALE_OPENS.length)).toBe(true)
    expect([0, 1, 4, 5, 9, 10, 19, 20, 26].map(pagesOpen)).toEqual([0, 1, 1, 2, 2, 3, 4, 5, 5])
    // Every page can open: no series is smaller than the last page asks.
    expect(Math.min(...SERIES.map((series) => BOOK.filter((entry) => entry.series === series).length))).toBeGreaterThanOrEqual(TALE_OPENS.at(-1)!)
  })

  it('knows each of the 125 stamps after the first 300 by its series, and none before', () => {
    expect(SERIES.map((series) => BOOK.filter((entry) => entry.series === series).length)).toEqual([26, 25, 26, 24, 24])
    expect(BOOK.filter((entry) => entry.no <= 300).every((entry) => !entry.series)).toBe(true)
    expect(BOOK.find((entry) => entry.name === 'The Ink Spirit')?.series).toBe('The Writer’s Desk')
    expect(BOOK.find((entry) => entry.name === 'The Solstice')?.series).toBe('Seasons and Weather')
    expect(BOOK.find((entry) => entry.name === 'The Mermaid')?.series).toBe('The Sea')
    expect(BOOK.find((entry) => entry.name === 'The Star Whale')?.series).toBe('The Night Sky')
    expect(BOOK.at(-1)).toMatchObject({ no: 425, name: 'The Griffin', series: 'Myth and Fable' })
  })
})
