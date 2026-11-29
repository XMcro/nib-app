// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Stamp } from '../lib/rewards'
import { Stars } from '../lib/stars'
import { MOTIFS } from '../lib/stampWords'
import { StampArt } from './StampArt'

describe('the stamps’ drawings', () => {
  // Drawn by index (MOTIFS and StampArt's DRAWN in step): one short and a stamp prints blank, or another's drawing.
  it('are one for every motif named, each a drawing', () => {
    for (const [motif, name] of MOTIFS.entries()) {
      const markup = renderToStaticMarkup(<StampArt stamp={{ day: '2026-12-01', motif, ink: '#4f9bd9', prompt: '', rarity: 'common', ground: 'plain', no: 0 }} width={60} print />)
      const drawn = [...markup.matchAll(/<path d="([^"]*)" transform="translate\(30 31\)"/g)].map(([, d]) => d)
      expect(drawn.length, name).toBe(2)
      expect(drawn[0], name).toMatch(/^M-?\d/)
      expect(drawn[0], name).not.toContain('undefined')
      expect(drawn[0], name).not.toContain('NaN')
    }
    // And none past them: a drawing with no motif named would put every one after it a place out.
    const past = renderToStaticMarkup(<StampArt stamp={{ day: '2026-12-01', motif: MOTIFS.length, ink: '#4f9bd9', prompt: '', rarity: 'common', ground: 'plain', no: 0 }} width={60} print />)
    expect(past).not.toMatch(/<path d="M[^"]*" transform="translate\(30 31\)"/)
  })
})

describe('a stamp’s stars', () => {
  const drawn = (stars?: number) => renderToStaticMarkup(<StampArt stamp={{ day: '2026-12-01', motif: 0, ink: '#4f9bd9', prompt: '', rarity: 'rare', ground: 'dots', no: 1, stars }} width={120} print />)
  // The badge's stars: one five-pointed star a path, each ten corners and a close.
  const badged = (markup: string) => (markup.match(/<path d="([^"]*)" style="fill:(?:#4f9bd9|#4b5464|#fffaf0)[^"]*stroke-linejoin:round/)?.[1].match(/Z/g) ?? []).length

  it('add a layer at each level, keeping the last one’s, with as many stars on the badge', () => {
    expect(drawn()).toBe(drawn(0))
    expect(drawn(0)).not.toContain('stroke-dasharray')
    expect(drawn(1)).toContain('stroke-dasharray')
    expect(drawn(1)).not.toContain('-star)')
    for (const stars of [1, 2, 3, 4]) expect(badged(drawn(stars)), `${stars}`).toBe(stars)
    // Each level draws more than the one before it.
    expect(new Set([0, 1, 2, 3, 4].map((stars) => drawn(stars).length)).size).toBe(5)
    for (const stars of [1, 2, 3]) expect(drawn(stars + 1).length, `${stars + 1}`).toBeGreaterThan(drawn(stars).length)
  })

  it('stop at four, and start at none', () => {
    expect(drawn(9)).toBe(drawn(4))
    expect(drawn(-2)).toBe(drawn(0))
    expect(drawn(2.7)).toBe(drawn(2))
  })

  // Wherever a stamp of the book is drawn, it wears the stars the writer has put on it (lib/stars).
  it('are the stamp’s own, from the app, unless the drawing says how many', () => {
    const owned = new Map([[1, 3]])
    const inApp = (stamp: Partial<Stamp>) =>
      renderToStaticMarkup(
        <Stars value={owned}>
          <StampArt stamp={{ day: '2026-12-01', motif: 0, ink: '#4f9bd9', prompt: '', rarity: 'rare', ground: 'dots', ...stamp }} width={120} print />
        </Stars>,
      )
    expect(badged(inApp({ no: 1 }))).toBe(3)
    expect(inApp({ no: 1 })).toMatch(/aria-label="A nib, [^",]+, 3 stars"/)
    expect(badged(inApp({ no: 1, stars: 0 }))).toBe(0)
    expect(badged(inApp({ no: 2 }))).toBe(0)
    expect(inApp({ no: 2 })).toMatch(/aria-label="A nib, [^",]+"/)
    // A holiday's, a door's or a keepsake's is no stamp of the book's, and never has stars.
    expect(badged(inApp({}))).toBe(0)
  })
})

