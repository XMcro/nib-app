// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import { IDEAS } from './ribbonIdeas'
import { PROMPTS, WINTER_PROMPTS } from './stampWords'
import { contrast } from './ownTheme'
import { ALL_IDEAS, nextIdea, ribbonOn, sawIdea, setRibbonOn } from './ribbon'

beforeEach(() => localStorage.clear())

/** The same run of chances each time it's made (mulberry32), as a device's own. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const kindOf = new Map(ALL_IDEAS.map((idea) => [idea.text, idea.kind]))
/** The next idea, and shown, as the strip shows it. */
const show = (...of: Parameters<typeof nextIdea>) => {
  const idea = nextIdea(...of)
  sawIdea(idea)
  return idea
}
const seen = () => JSON.parse(localStorage.getItem('nib-ribbon-seen') ?? '[]') as string[]

describe('the ribbon’s switch', () => {
  it('is off till it’s turned on, and kept', () => {
    expect(ribbonOn()).toBe(false)
    setRibbonOn(true)
    expect(ribbonOn()).toBe(true)
    expect(localStorage.getItem('nib-ribbon')).toBe('on')
    setRibbonOn(false)
    expect(ribbonOn()).toBe(false)
  })
})

describe('the ideas', () => {
  const all = Object.values(IDEAS).flat()

  it('are at least 500, the owner’s number, each different and none of the stamps’ prompts', () => {
    expect(all.length).toBeGreaterThanOrEqual(500)
    const seen = new Set(all.map((idea) => idea.toLowerCase()))
    expect(seen.size).toBe(all.length)
    for (const prompt of [...PROMPTS, ...WINTER_PROMPTS]) expect(seen.has(prompt.toLowerCase()), prompt).toBe(false)
    // Each marked as seen by a mark of its own.
    expect(new Set(ALL_IDEAS.map((idea) => idea.key)).size).toBe(all.length)
  })

  it('each fits the strip on a phone, in Nib’s punctuation, as a whole sentence', () => {
    for (const idea of all) {
      expect(idea.length, idea).toBeLessThanOrEqual(80)
      expect(idea, idea).not.toMatch(/['"]|\.\.\.|!|\s{2}|^\s|\s$/)
      expect(idea, idea).toMatch(/^[A-Z“]/)
      expect(idea, idea).toMatch(/[.?…]”?$/)
    }
  })
})

describe('the next idea', () => {
  it('is one not yet seen on this device, till all have been; then round again, the last not first', () => {
    const random = seeded(1)
    const shown = ALL_IDEAS.map(() => show('everything', random))
    expect(new Set(shown).size).toBe(ALL_IDEAS.length)
    const again = show('everything', random)
    expect(again).not.toBe(shown.at(-1))
    expect(seen()).toHaveLength(1)
  })

  // The break test of 14 December, L7: one swapped in as the first letter came was kept as seen, and never shown.
  it('isn’t kept as seen till it’s been shown, and is kept once', () => {
    const first = nextIdea('everything', seeded(4))
    expect(seen()).toEqual([])
    expect(nextIdea('everything', seeded(4))).toBe(first)
    sawIdea(first)
    sawIdea(first)
    expect(seen()).toHaveLength(1)
    expect(nextIdea('everything', seeded(4))).not.toBe(first)
  })

  it('comes in an order of each device’s own', () => {
    const twenty = (random: () => number) => Array.from({ length: 20 }, () => show('everything', random))
    const one = twenty(seeded(2))
    localStorage.clear()
    expect(twenty(seeded(3))).not.toEqual(one)
  })

  it('leans to what each kind of writer writes most, and still brings up every kind', () => {
    // Over five devices' first hundred each, as a writer would meet them.
    const share = (type: 'notes' | 'books' | 'screenplays' | 'everything', kinds: string[]) => {
      const shown: string[] = []
      for (let device = 0; device < 5; device++) {
        localStorage.clear()
        const random = seeded(10 + device)
        for (let i = 0; i < 100; i++) shown.push(show(type, random))
      }
      return { part: shown.filter((idea) => kinds.includes(kindOf.get(idea)!)).length / shown.length, kinds: new Set(shown.map((idea) => kindOf.get(idea))).size }
    }
    const scripts = ['screenplay', 'dialogue']
    const notes = ['journal', 'practical']
    const stories = ['story', 'openings', 'firstLines']
    // By LEAN, about 2.5, 2 and 1.7 times as often as with no lean.
    expect(share('screenplays', scripts).part).toBeGreaterThan(share('everything', scripts).part * 2)
    expect(share('notes', notes).part).toBeGreaterThan(share('everything', notes).part * 1.6)
    expect(share('books', stories).part).toBeGreaterThan(share('everything', stories).part * 1.4)
    for (const type of ['notes', 'books', 'screenplays'] as const) expect(share(type, []).kinds, type).toBeGreaterThanOrEqual(10)
  })

  it('takes a writer’s own mix of switches as no lean, and goes on past what’s kept damaged', () => {
    expect(kindOf.has(nextIdea(null, seeded(5)))).toBe(true)
    localStorage.setItem('nib-ribbon-seen', 'damaged')
    expect(kindOf.has(nextIdea('books', seeded(6)))).toBe(true)
    localStorage.setItem('nib-ribbon-seen', JSON.stringify([1, null, 'gone']))
    expect(kindOf.has(nextIdea('books', seeded(7)))).toBe(true)
  })
})

// The break test of 14 December, L4: the paper's colour (the idea's text-paper) on the plain accent read at 3.1 to 4.5:1
// in five themes. Worked out from index.css itself: each theme's paper, and the strip's fill (.nib-ribbon-strip) as that
// theme gives it. A theme of one's own is the writer's: Customize holds its accent to 4.5:1 on its paper (lib/ownTheme
// readable), and an accent of one's own is held to it on every theme's paper (look.browser.test), the same two colours.
describe('the idea’s strip', () => {
  it('has its words at 4.5:1 or more on it in every theme', () => {
    const css = readFileSync('src/index.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const rules = new Map<string, Record<string, string>>()
    for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const set = rules.get(selector.trim()) ?? {}
      for (const [, name, value] of body.matchAll(/(--[\w-]+|fill)\s*:\s*([^;]+);/g)) set[name] = value.trim()
      rules.set(selector.trim(), set)
    }
    const fill = rules.get('.nib-ribbon-strip')?.fill
    expect(fill).toBeDefined()
    const base = rules.get('@theme')!
    const themes: Record<string, Record<string, string>> = { light: base, dark: { ...base, ...rules.get('.dark'), ...rules.get('.dark:not([data-theme])') } }
    for (const [selector, own] of rules) {
      const named = selector.match(/^\[data-theme='([\w-]+)'\]$/)?.[1]
      if (named && named !== 'custom' && own['--color-paper']) themes[named] = { ...base, ...own }
    }
    const resolve = (value: string, vars: Record<string, string>): string => {
      const used = value.match(/^var\((--[\w-]+)(?:,\s*(.+))?\)$/)
      if (!used) return value
      return vars[used[1]] !== undefined ? resolve(vars[used[1]], vars) : resolve(used[2], vars)
    }
    expect(Object.keys(themes).length).toBeGreaterThanOrEqual(20)
    for (const [theme, vars] of Object.entries(themes)) expect.soft(contrast(resolve('var(--color-paper)', vars), resolve(fill!, vars)), theme).toBeGreaterThanOrEqual(4.5)
  })
})
