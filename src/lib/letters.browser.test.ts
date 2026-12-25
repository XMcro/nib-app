import { describe, expect, it } from 'vitest'
import '../index.css'
import '../post.css'
import { LETTER_1_21_0, LETTERS } from './letters'
import { letterHtml, makeLetter } from './post/letter'

describe('a letter’s words', () => {
  // The paper is one size (244 × 330, folded in three, or as deep as the letter says: copy draft §59), so a line too many runs off its foot unseen by any other test:
  // the line first approved for Look took four lines where there was room for less than one (16 December).
  // And 1.21.0's, ready before the bump sends it (the review of 19 December).
  it.each([...new Set([...LETTERS, LETTER_1_21_0])].map((letter) => [letter.version, letter] as const))('fit its paper: %s', async (_version, letter) => {
    const stage = document.createElement('div')
    stage.className = 'post-stage'
    stage.style.cssText = 'position:fixed;inset:0'
    document.body.appendChild(stage)
    try {
      const { flat } = makeLetter(stage, letterHtml(letter), letter.third)
      await document.fonts.ready
      const paper = flat.getBoundingClientRect()
      const depth = 3 * (letter.third ?? 110)
      expect(paper.height).toBe(depth)
      expect(flat.scrollHeight).toBe(depth)
      // The signature ends clear of the paper's edge.
      expect(paper.bottom - flat.lastElementChild!.getBoundingClientRect().bottom).toBeGreaterThanOrEqual(8)
    } finally {
      stage.remove()
    }
  })
})
