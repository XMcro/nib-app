import { StrictMode, useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import { userEvent } from 'vitest/browser'
import '../index.css'
import { ForgeRoom } from './ForgeRoom'
import { BOOK } from '../lib/stampbook'

afterEach(cleanup)

describe('the forge', () => {
  // In development React mounts, unmounts and mounts again: the forge took that first unmounting for being closed, and stopped at "0 of 1 in".
  it('goes on from feeding to striking under StrictMode', async () => {
    const onForge = vi.fn(() => ({ stars: 1, coins: 2 }))
    render(
      <StrictMode>
        <ForgeRoom row={{ no: 7, stars: 0, spare: 1, need: 1 }} points={0} today="2026-11-04" others={[]} onForge={onForge} onPick={vi.fn()} onClose={vi.fn()} />
      </StrictMode>,
    )
    const room = screen.getByRole('dialog', { name: /^Forging a star on / })
    await userEvent.click(room)
    expect(await within(room).findByText('Click to strike', undefined, { timeout: 6000 })).toBeTruthy()
    expect(onForge).not.toHaveBeenCalled()
  })

  // Seen on an iPhone, 26 November: the stamp picked to forge next brought a new room, its backdrop fading in again
  // from nothing, a flash. The room stays, and the stamp picked comes from where it was onto the anvil.
  it('goes on to the stamp picked next in the same room, which comes onto the anvil', async () => {
    const onForge = vi.fn(() => ({ stars: 1, coins: 2 }))
    // As the Market holds it: the stamp being forged, which a pick changes.
    function Forging() {
      const [row, setRow] = useState({ no: 7, stars: 0, spare: 1, need: 1 })
      return <ForgeRoom row={row} points={0} today="2026-11-04" others={[{ no: 9, stars: 0, spare: 2, need: 1 }]} onForge={onForge} onPick={setRow} onClose={vi.fn()} />
    }
    render(<Forging />)
    const room = screen.getByRole('dialog', { name: /^Forging a star on / })
    // The star at once (the button VoiceOver finds), to come to the stamps ready next.
    act(() => within(room).getByRole('button', { name: /^Forge the star on .* now/ }).click())
    await userEvent.click(await within(room).findByRole('button', { name: `Forge ${BOOK[8].name} next` }))
    expect(await within(room).findByText('Click the crucible to feed 1 repeat', undefined, { timeout: 3000 })).toBeTruthy()
    // The same room, not a new one, now the next stamp's.
    expect(screen.getByRole('dialog', { name: `Forging a star on ${BOOK[8].name}` })).toBe(room)
    // Coming onto the anvil, not just there.
    expect(room.querySelector('.nib-forge-stamp')!.getAnimations().length).toBeGreaterThan(0)
  })

  // On a touch screen there was no way out but to forge: no Done till the star was made, and no Escape key.
  it('can be left before the star is made, without feeding it', async () => {
    const onForge = vi.fn(() => ({ stars: 1, coins: 2 }))
    const onClose = vi.fn()
    render(<ForgeRoom row={{ no: 7, stars: 0, spare: 1, need: 1 }} points={0} today="2026-11-04" others={[]} onForge={onForge} onPick={vi.fn()} onClose={onClose} />)
    const room = screen.getByRole('dialog', { name: /^Forging a star on / })
    await userEvent.click(within(room).getByRole('button', { name: 'Close the forge' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(within(room).queryByText(/of 1 in/)).toBeNull()
    expect(onForge).not.toHaveBeenCalled()
  })

  // The star's made at the last strike, before it's shown: the way out goes then, not after, as if it could still be backed out of.
  it('takes the way out away once the star is made', async () => {
    const onForge = vi.fn(() => ({ stars: 1, coins: 2 }))
    render(<ForgeRoom row={{ no: 7, stars: 0, spare: 1, need: 1 }} points={0} today="2026-11-04" others={[]} onForge={onForge} onPick={vi.fn()} onClose={vi.fn()} />)
    const room = screen.getByRole('dialog', { name: /^Forging a star on / })
    room.focus()
    await userEvent.keyboard(' ')
    await within(room).findByText('Click to strike', undefined, { timeout: 6000 })
    for (let i = 0; i < 3; i++) {
      await new Promise((done) => setTimeout(done, 750))
      await userEvent.keyboard(' ')
    }
    await expect.poll(() => onForge.mock.calls.length, { interval: 20 }).toBe(1)
    // Gone as the star's kept, once React has drawn it so, and before the star is shown.
    await expect.poll(() => within(room).queryByRole('button', { name: 'Close the forge' }), { interval: 20 }).toBeNull()
    expect(within(room).queryByText(/has one star now/)).toBeNull()
  })

  // Closed while the crucible tipped, the pour went on to reach for what was gone, and threw.
  it('is closed mid-pour without an error', async () => {
    const thrown: unknown[] = []
    const keep = (event: PromiseRejectionEvent) => {
      thrown.push(event.reason)
      event.preventDefault()
    }
    window.addEventListener('unhandledrejection', keep)
    try {
      const { unmount } = render(<ForgeRoom row={{ no: 7, stars: 0, spare: 1, need: 1 }} points={0} today="2026-11-04" others={[]} onForge={vi.fn()} onPick={vi.fn()} onClose={vi.fn()} />)
      await userEvent.click(screen.getByRole('dialog', { name: /^Forging a star on / }))
      // 150 for the repeat and 700 after it, then the crucible tips for 650: gone partway through.
      await new Promise((done) => setTimeout(done, 1100))
      unmount()
      await new Promise((done) => setTimeout(done, 1200))
      expect(thrown).toEqual([])
    } finally {
      window.removeEventListener('unhandledrejection', keep)
    }
  })

  // Without a pointer: Space feeds and strikes, as a click does.
  it('is played with the keyboard too', async () => {
    const onForge = vi.fn(() => ({ stars: 1, coins: 2 }))
    render(<ForgeRoom row={{ no: 7, stars: 0, spare: 1, need: 1 }} points={0} today="2026-11-04" others={[]} onForge={onForge} onPick={vi.fn()} onClose={vi.fn()} />)
    const room = screen.getByRole('dialog', { name: /^Forging a star on / })
    room.focus()
    await userEvent.keyboard(' ')
    await within(room).findByText('Click to strike', undefined, { timeout: 6000 })
    for (let i = 0; i < 3; i++) {
      await userEvent.keyboard(' ')
      await new Promise((done) => setTimeout(done, 750))
    }
    expect(await within(room).findByText(/has one star now: a dotted frame\. 2 coins\.$/, undefined, { timeout: 6000 })).toBeTruthy()
    expect(onForge).toHaveBeenCalledTimes(1)
    // And the prompt's gone once the last blow has landed.
    expect(within(room).queryByText(/strike/i)).toBeNull()
  })

  // The audit of 12 December: the button that forges at once was for VoiceOver alone, and reached by Tab it couldn't be seen.
  it('shows the button that forges at once when the keyboard comes to it, and only then', async () => {
    render(<ForgeRoom row={{ no: 7, stars: 0, spare: 1, need: 1 }} points={0} today="2026-11-04" others={[]} onForge={vi.fn()} onPick={vi.fn()} onClose={vi.fn()} />)
    const room = screen.getByRole('dialog', { name: /^Forging a star on / })
    const now = within(room).getByRole('button', { name: /^Forge the star on .* now/ })
    expect(now.getBoundingClientRect().width).toBeLessThanOrEqual(1)
    for (let i = 0; i < 8 && document.activeElement !== now; i++) await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(now)
    const shown = now.getBoundingClientRect()
    const inside = room.getBoundingClientRect()
    expect(shown.width).toBeGreaterThan(150)
    expect(shown.height).toBeGreaterThan(20)
    // Within the room, and clear of its edges.
    expect(shown.left).toBeGreaterThan(inside.left)
    expect(shown.right).toBeLessThan(inside.right)
    expect(shown.bottom).toBeLessThan(inside.bottom)
  })

  // The sheen waited just left of the stamp, but slanted: its top corner reached into the stamp's box, a light wedge over the perforated corner (seen in 1.10.16 (57)).
  it('keeps its sheen off the stamp at rest, and off the perforations when it passes', async () => {
    render(<ForgeRoom row={{ no: 7, stars: 0, spare: 1, need: 1 }} points={0} today="2026-11-04" others={[]} onForge={vi.fn()} onPick={vi.fn()} onClose={vi.fn()} />)
    const room = screen.getByRole('dialog', { name: /^Forging a star on / })
    const art = room.querySelector('.nib-forge-stamp > svg')!.getBoundingClientRect()
    const sheen = room.querySelector('.nib-forge-sheen')!
    const window = sheen.parentElement!.getBoundingClientRect()
    const light = sheen.getBoundingClientRect()
    // At rest, nothing of it inside the window it shows through.
    expect(Math.min(light.right, window.right) - Math.max(light.left, window.left)).toBeLessThanOrEqual(0)
    // And the window inside the perforations, which bite 2.2 of the stamp's 60 by 72 units into each edge.
    const bite = { x: (art.width * 2.2) / 60, y: (art.height * 2.2) / 72 }
    expect(window.left - art.left).toBeGreaterThanOrEqual(bite.x - 0.5)
    expect(art.right - window.right).toBeGreaterThanOrEqual(bite.x - 0.5)
    expect(window.top - art.top).toBeGreaterThanOrEqual(bite.y - 0.5)
    expect(art.bottom - window.bottom).toBeGreaterThanOrEqual(bite.y - 0.5)
  })

  // The smithy's anvil (components/ForgeScene) took the old one's frame: the fourth star's crack still has to run down it, and the melt to sit in the crucible's mouth.
  it('runs the crack down the anvil, and keeps the melt inside the crucible\'s rim', () => {
    render(<ForgeRoom row={{ no: 7, stars: 0, spare: 1, need: 1 }} points={0} today="2026-11-04" others={[]} onForge={vi.fn()} onPick={vi.fn()} onClose={vi.fn()} />)
    const room = screen.getByRole('dialog', { name: /^Forging a star on / })
    const crack = room.querySelector<SVGPathElement>('.nib-forge-crack')!
    const anvil = crack.ownerSVGElement!.querySelector<SVGPathElement>('path')!
    const point = crack.ownerSVGElement!.createSVGPoint()
    const length = crack.getTotalLength()
    for (let at = 0; at <= length; at += 2) {
      const { x, y } = crack.getPointAtLength(at)
      point.x = x
      point.y = y
      expect(anvil.isPointInFill(point), `${x}, ${y}`).toBe(true)
    }
    const melt = room.querySelector('.nib-forge-melt')!.getBoundingClientRect()
    const rim = room.querySelector('.nib-forge-crucible ellipse')!.getBoundingClientRect()
    expect(melt.left).toBeGreaterThanOrEqual(rim.left)
    expect(melt.right).toBeLessThanOrEqual(rim.right)
    expect(melt.top).toBeGreaterThanOrEqual(rim.top - 1)
    expect(melt.bottom).toBeLessThanOrEqual(rim.bottom + 1)
  })
})
