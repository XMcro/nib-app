import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import './index.css'

/**
 * A small control's hit area with a mouse (the audit of 2026-11-29): a
 * card's pin was 28 by 14 and Today's pack 16 by 22, under the 24 by 24 that
 * WCAG asks for. `.nib-tap` grows an invisible one round it, 44 points on
 * touch and 24 pixels here, so nothing around it moves.
 */

afterEach(cleanup)

describe('a small control, with a mouse', () => {
  it('is pressed 24 pixels across, round where it’s drawn, and drawn no bigger', () => {
    render(
      <div style={{ padding: 40 }}>
        <button className="nib-tap block" style={{ width: 16, height: 14, padding: 0, border: 0 }} aria-label="Pin" />
      </div>,
    )
    const pin = screen.getByRole('button', { name: 'Pin' })
    const box = pin.getBoundingClientRect()
    expect([box.width, box.height]).toEqual([16, 14])
    const middle = { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    for (const [x, y] of [
      [middle.x, middle.y - 11.5],
      [middle.x, middle.y + 11.5],
      [middle.x - 11.5, middle.y],
      [middle.x + 11.5, middle.y],
    ])
      expect(document.elementFromPoint(x, y), `${x - middle.x}, ${y - middle.y}`).toBe(pin)
    expect(document.elementFromPoint(middle.x, middle.y - 13)).not.toBe(pin)
  })
})
