import { describe, expect, it } from 'vitest'
import '../index.css'
import '../post.css'
import { LETTERS } from './letters'
import { letterHtml, makeLetter } from './post/letter'

describe('a letter’s words', () => {
  // The paper is one size (244 × 330, folded in three), so a line too many runs off its foot unseen by any other test:
  // the line first approved for Look took four lines where there was room for less than one (16 December).
  it.each(LETTERS.map((letter) => [letter.version, letter] as const))('fit its paper: %s', async (_version, letter) => {
    const stage = document.createElement('div')
    stage.className = 'post-stage'
    stage.style.cssText = 'position:fixed;inset:0'
    document.body.appendChild(stage)
    try {
      const { flat } = makeLetter(stage, letterHtml(letter))
      await document.fonts.ready
      const paper = flat.getBoundingClientRect()
      expect(paper.height).toBe(330)
      expect(flat.scrollHeight).toBe(330)
      // The signature ends clear of the paper's edge.
      expect(paper.bottom - flat.lastElementChild!.getBoundingClientRect().bottom).toBeGreaterThanOrEqual(8)
    } finally {
      stage.remove()
    }
  })
})
