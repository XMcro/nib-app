import { afterEach, beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import '../../index.css'
import { installTrustedTypes } from '../trustedTypes'
import { playLetter, type FeatureKey, type Player, type PostLetter } from './scene'
import { BH, BW, ribbonInit } from './rope'
import { FW, deskImage, materials } from './kit'
import { LETTER_1_21_0, LETTERS } from '../letters'


// As the app's page is (lib/csp): text turns into HTML only through its policy, which refuses an element's innerHTML.
// Set for this file's page alone.
beforeAll(() => {
  const meta = document.createElement('meta')
  meta.httpEquiv = 'Content-Security-Policy'
  meta.content = "require-trusted-types-for 'script'"
  document.head.append(meta)
  installTrustedTypes()
})

/** The 1.20.0 letter as Nib sends it: a parcel, its rows' Show me cards the ribbon and the kinds. */
const PARCEL: PostLetter = {
  version: '1.20.0',
  tier: 'parcel',
  title: 'Nib 1.20.0',
  body:
    '<p>Dear writer,</p><p>Something new for the first page: a ribbon on a new note.</p>' +
    '<div class="bx"><div class="h">New features</div>' +
    '<div class="r"><span>A ribbon on new notes</span><span class="go" data-show="ribbon">Show me ›</span></div>' +
    '<div class="r"><span>Ideas for how you write</span><span class="go" data-show="kinds">Show me ›</span></div></div>' +
    '<div class="sg">With care,<br>Nib</div>',
}
/** A later, smaller update: an envelope, its one card the Undo. */
const ENVELOPE: PostLetter = {
  version: '1.20.1',
  tier: 'envelope',
  title: 'Nib 1.20.1',
  front: 'Update 1.20.1',
  body:
    '<p>Dear writer,</p><p>A few small things this time.</p>' +
    '<div class="bx"><div class="h">Better now</div>' +
    '<div class="r"><span>Undo keeps your place</span><span class="go" data-show="undo">Show me ›</span></div></div>' +
    '<div class="sg">With care,<br>Nib</div>',
}

interface Mounted {
  stage: HTMLElement
  player: Player
  log: string[]
  feature: Map<FeatureKey, boolean>
}

let mounted: Mounted[] = []
let errors: string[] = []
const onError = (e: ErrorEvent) => errors.push(e.message)
const onRejection = (e: PromiseRejectionEvent) => errors.push(String(e.reason))

beforeEach(async () => {
  await page.viewport(390, 844)
  errors = []
  window.addEventListener('error', onError)
  window.addEventListener('unhandledrejection', onRejection)
})
afterEach(() => {
  for (const m of mounted) {
    m.player.destroy()
    m.stage.remove()
  }
  mounted = []
  window.removeEventListener('error', onError)
  window.removeEventListener('unhandledrejection', onRejection)
  expect(errors).toEqual([])
})

function mount(o: { letter?: PostLetter; from?: DOMRect | null; reread?: boolean; motion?: number; keep?: boolean | null | 'none'; feature?: boolean; grow?: number } = {}): Mounted {
  const stage = document.createElement('div')
  stage.style.cssText = 'position:fixed;inset:0;z-index:200'
  document.body.appendChild(stage)
  const log: string[] = []
  const feature = new Map<FeatureKey, boolean>([['ribbon', o.feature ?? false]])
  let kept: boolean | null = o.keep === 'none' || o.keep === undefined ? null : o.keep
  const player = playLetter(stage, {
    letter: o.letter ?? PARCEL,
    from: o.from ?? null,
    reread: o.reread ?? false,
    motion: o.motion ?? 1,
    ...(o.grow === undefined ? {} : { grow: o.grow }),
    feature: {
      on: (key) => feature.get(key) ?? false,
      set: (key, on) => {
        feature.set(key, on)
        log.push('feature ' + key + ' ' + on)
      },
    },
    keep:
      o.keep === 'none'
        ? null
        : {
            on: kept,
            set: (on) => {
              kept = on
              log.push('keep ' + on)
            },
          },
    opened: () => log.push('opened'),
    close: () => log.push('close'),
  })
  const m = { stage, player, log, feature }
  mounted.push(m)
  return m
}

const frames = (n = 1) =>
  new Promise<void>((done) => {
    const step = () => (--n <= 0 ? done() : requestAnimationFrame(step))
    requestAnimationFrame(step)
  })
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))
const opened = (m: Mounted, timeout = 9000) => vi.waitFor(() => expect(m.log).toContain('opened'), { timeout, interval: 50 })

/** Where a point of the scene (its 360 × 560 frame) is on screen, and the scene's scale. */
function screenAt(m: Mounted, x: number, y: number) {
  const f = m.stage.querySelector<HTMLElement>('.post-frame')!.getBoundingClientRect(),
    s = f.width / FW
  return { x: f.left + x * s, y: f.top + y * s, s }
}
function pointer(type: string, x: number, y: number, target?: Element) {
  const el = target ?? document.elementFromPoint(x, y)!
  el.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true, pointerId: 7, isPrimary: true, pointerType: 'touch', buttons: type === 'pointerup' ? 0 : 1 }))
  return el
}
/** A press and a drag through `path` (screen points), a frame between each, and a release. */
async function drag(path: { x: number; y: number }[]) {
  const el = pointer('pointerdown', path[0].x, path[0].y)
  for (const p of path.slice(1)) {
    await frames()
    pointer('pointermove', p.x, p.y, el)
  }
  await frames()
  const last = path[path.length - 1]
  pointer('pointerup', last.x, last.y, el)
  return el
}
const tap = async (x: number, y: number) => {
  const el = pointer('pointerdown', x, y)
  await frames()
  pointer('pointerup', x, y, el)
  el.dispatchEvent(new MouseEvent('click', { clientX: x, clientY: y, bubbles: true }))
}
/** The ribbon's free end, where the parcel ties it (lib/post/parcel). */
function ribbonEnd() {
  const R = ribbonInit(FW / 2 - BW / 2, 150, FW / 2, 150 + BH / 2)
  const end = R.N[R.N.length - 1]
  return { x: end.x, y: end.y }
}
const keepButton = (m: Mounted, name: RegExp) => [...m.stage.querySelectorAll<HTMLElement>('.post-keep button')].find((b) => name.test(b.textContent ?? ''))!

/** Counts the scene's animation frames asked for from now on (this file's own `frames` among them: wait with `pause`). */
function countFrames() {
  const real = window.requestAnimationFrame
  let n = 0
  window.requestAnimationFrame = (cb) => {
    if (new Error().stack?.includes('/lib/post/')) n++
    return real.call(window, cb)
  }
  return {
    count: () => n,
    restore: () => {
      window.requestAnimationFrame = real
    },
  }
}

describe('the parcel', () => {
  it('unties at a tap on the bow, the letter comes up and unfolds, and the keep question answers', async () => {
    const m = mount()
    expect(m.stage.getAttribute('role')).toBe('dialog')
    expect(m.stage.getAttribute('aria-modal')).toBe('true')
    expect(m.stage.getAttribute('aria-label')).toBe('A letter from Nib')
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Untie the ribbon')
    const k = screenAt(m, FW / 2, 245)
    await tap(k.x, k.y)
    await opened(m)
    expect(m.log.filter((l) => l === 'opened')).toHaveLength(1)
    // The letter is read and focused as one flat page, not its folded panels.
    const flat = m.stage.querySelector<HTMLElement>('.post-flat')!
    expect(document.activeElement).toBe(flat)
    expect(flat.textContent).toContain('Nib 1.20.0')
    // Undated, so a release that moves needs no new build (the owner's word, 21 December).
    expect(flat.querySelector('.hd')!.textContent).toBe('Nib')
    expect(getComputedStyle(flat).transform).toBe('none')
    expect(m.stage.querySelector('.post-hit')).toBeNull()

    const yes = keepButton(m, /Keep them on/),
      no = keepButton(m, /Turn off/)
    await vi.waitFor(() => expect(Number(getComputedStyle(yes.closest('.post-keep')!).opacity)).toBe(1))
    yes.click()
    expect(m.log).toContain('keep true')
    expect(yes.getAttribute('aria-checked')).toBe('true')
    await vi.waitFor(() => expect(m.stage.querySelector('.post-keep .t')!.textContent).toBe('Kept on. Every letter waits in the mailbox for you.'))
    no.click()
    expect(m.log.at(-1)).toBe('keep false')
    expect(no.getAttribute('aria-checked')).toBe('true')
    await vi.waitFor(() =>
      expect(m.stage.querySelector('.post-keep .t')!.textContent).toBe('Turned off. You can turn letters back on any time in Settings → Features.'),
    )
  }, 15000)

  it('unties when its end is pulled away', async () => {
    const m = mount({ keep: 'none' })
    const e = ribbonEnd(),
      a = screenAt(m, e.x, e.y)
    const path = Array.from({ length: 31 }, (_, i) => ({ x: a.x + i * 4 * a.s, y: a.y + i * 2.5 * a.s }))
    const el = await drag(path)
    expect(el.className).toBe('post-rope')
    await opened(m)
    expect(m.stage.querySelector('.post-keep')).toBeNull()
  }, 15000)

  it('a short pull lets the ribbon spring back still tied', async () => {
    const m = mount()
    const e = ribbonEnd(),
      a = screenAt(m, e.x, e.y)
    await drag([a, { x: a.x + 8, y: a.y + 4 }, { x: a.x + 14, y: a.y + 8 }])
    await pause(1200)
    expect(m.log).not.toContain('opened')
    // And can still be untied.
    const k = screenAt(m, FW / 2, 245)
    await tap(k.x, k.y)
    await opened(m)
  }, 15000)

  // The audit of 15 December (D9): any finger lifted let go of the ribbon, the one pulling it still down.
  it('keeps hold of the ribbon while another finger is put down and lifted', async () => {
    const m = mount({ keep: 'none' })
    const e = ribbonEnd(),
      a = screenAt(m, e.x, e.y)
    const path = Array.from({ length: 31 }, (_, i) => ({ x: a.x + i * 4 * a.s, y: a.y + i * 2.5 * a.s }))
    const el = pointer('pointerdown', path[0].x, path[0].y)
    for (const p of path.slice(1, 4)) {
      await frames()
      pointer('pointermove', p.x, p.y, el)
    }
    for (const type of ['pointerdown', 'pointermove', 'pointerup'])
      el.dispatchEvent(new PointerEvent(type, { clientX: a.x - 70, clientY: a.y + 90, bubbles: true, pointerId: 8, pointerType: 'touch' }))
    for (const p of path.slice(4)) {
      await frames()
      pointer('pointermove', p.x, p.y, el)
    }
    await frames()
    pointer('pointerup', path[30].x, path[30].y, el)
    await opened(m)
  }, 15000)

  it('opens from the keyboard: Enter on the parcel', async () => {
    const m = mount()
    await userEvent.keyboard('{Enter}')
    await opened(m)
  }, 15000)

  it('a key pressed while it flies in from the mailbox is done as it lands', async () => {
    const m = mount({ from: new DOMRect(330, 20, 10, 7), keep: 'none' })
    await userEvent.keyboard('{Enter}')
    await opened(m)
  }, 15000)

  it('on a small window the scene is scaled down, and the ribbon is still caught and pulled', async () => {
    await page.viewport(320, 480)
    const m = mount()
    const e = ribbonEnd(),
      a = screenAt(m, e.x, e.y)
    expect(a.s).toBeCloseTo(480 / 560, 2)
    const view = m.stage.querySelector<HTMLElement>('.post-view')!
    expect(view.style.transform).toMatch(/^scale\(0\.857/)
    const path = Array.from({ length: 31 }, (_, i) => ({ x: a.x + i * 4 * a.s, y: a.y + i * 2.5 * a.s }))
    const el = await drag(path)
    expect(el.className).toBe('post-rope')
    await opened(m)
    // The letter fits the window.
    const r = m.stage.querySelector('.post-flat')!.getBoundingClientRect()
    expect(r.top).toBeGreaterThanOrEqual(0)
    expect(r.bottom).toBeLessThanOrEqual(480)
    expect(r.left).toBeGreaterThanOrEqual(0)
    expect(r.right).toBeLessThanOrEqual(320)
  }, 15000)

  // Asked 15 December: on an iPad the letter was the size it is on a phone, in the middle of the screen.
  describe('where it may grow (an iPad)', () => {
    const scale = (m: Mounted) => Number(/^scale\(([\d.]+)\)$/.exec(m.stage.querySelector<HTMLElement>('.post-view')!.style.transform)![1])

    it('is half as large again in a window with the room, and the ribbon is caught and pulled where it shows', async () => {
      await page.viewport(820, 1180)
      const m = mount({ grow: 1.5 })
      expect(scale(m)).toBe(1.5)
      const e = ribbonEnd(),
        a = screenAt(m, e.x, e.y)
      expect(a.s).toBeCloseTo(1.5, 3)
      const path = Array.from({ length: 31 }, (_, i) => ({ x: a.x + i * 4 * a.s, y: a.y + i * 2.5 * a.s }))
      const el = await drag(path)
      expect(el.className).toBe('post-rope')
      await opened(m)
      const r = m.stage.querySelector('.post-flat')!.getBoundingClientRect()
      expect(r.width).toBeGreaterThan(360) // 244 in the sketch
      expect(r.top).toBeGreaterThanOrEqual(0)
      expect(r.bottom).toBeLessThanOrEqual(1180)
      expect(r.left).toBeGreaterThanOrEqual(0)
      expect(r.right).toBeLessThanOrEqual(820)
    }, 15000)

    it('grows only as far as leaves room above and below it in a wide, short window', async () => {
      await page.viewport(1180, 820)
      const m = mount({ grow: 1.5 })
      expect(scale(m)).toBeCloseTo((820 / 560) * 0.92, 3)
      const f = m.stage.querySelector<HTMLElement>('.post-frame')!.getBoundingClientRect()
      expect(f.top).toBeGreaterThan(30)
      expect(820 - f.bottom).toBeGreaterThan(30)
    })

    it('is as small as anywhere in a window it only just fits, or doesn’t', async () => {
      await page.viewport(360, 600)
      expect(scale(mount({ grow: 1.5 }))).toBe(1)
      await page.viewport(320, 480)
      expect(scale(mount({ grow: 1.5 }))).toBeCloseTo(480 / 560, 3)
    })

    it('is the sketch’s size in the largest window where it isn’t told it may grow', async () => {
      await page.viewport(820, 1180)
      expect(scale(mount())).toBe(1)
      expect(scale(mount({ grow: 1 }))).toBe(1)
    })

    it('takes its new size when the window changes', async () => {
      await page.viewport(820, 1180)
      const m = mount({ grow: 1.5, reread: true })
      expect(scale(m)).toBe(1.5)
      await page.viewport(1180, 820)
      await vi.waitFor(() => expect(scale(m)).toBeCloseTo((820 / 560) * 0.92, 3))
    })
  })

  it('on a small window a tap on the bow, found where it shows, unties it', async () => {
    await page.viewport(320, 480)
    const m = mount()
    const k = screenAt(m, FW / 2, 245)
    await tap(k.x, k.y)
    await opened(m)
  }, 15000)
})

describe('the envelope', () => {
  async function turned(m: Mounted) {
    const c = screenAt(m, FW / 2, 291)
    await tap(c.x, c.y)
    await vi.waitFor(() => expect(m.stage.querySelector('.post-hint')!.textContent).toBe('Break the seal, or slide it off'), { timeout: 3000 })
  }

  it('turns over, and a tap breaks the seal', async () => {
    const m = mount({ letter: ENVELOPE, keep: 'none' })
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Open the envelope')
    expect(m.stage.querySelector('.post-ra')!.textContent).toBe('NibUpdate 1.20.1')
    await turned(m)
    const s = screenAt(m, FW / 2, 296)
    await tap(s.x, s.y)
    // The crack is drawn into the wax only.
    await opened(m)
    expect(m.stage.querySelector('.post-flat .hd')!.textContent).toBe('Nib')
    expect(m.stage.querySelector('.post-keep')).toBeNull()
  }, 15000)

  it('the seal slid off opens it too', async () => {
    const m = mount({ letter: ENVELOPE, keep: 'none' })
    await turned(m)
    const s = screenAt(m, FW / 2, 296)
    const path = Array.from({ length: 12 }, (_, i) => ({ x: s.x + i * 9 * s.s, y: s.y + i * 2 * s.s }))
    await drag(path)
    await opened(m)
  }, 15000)

  it('a seal dragged a little and let go settles back, still sealed', async () => {
    const m = mount({ letter: ENVELOPE, keep: 'none' })
    await turned(m)
    const s = screenAt(m, FW / 2, 296)
    await drag([s, { x: s.x + 10, y: s.y }, { x: s.x + 20, y: s.y + 4 }])
    await pause(800)
    expect(m.log).not.toContain('opened')
  }, 15000)

  // The audit of 15 December (D9): the seal held a little way off, a second finger's tap on it was taken as the first's.
  it('keeps the seal with the finger that holds it while another taps', async () => {
    const m = mount({ letter: ENVELOPE, keep: 'none' })
    await turned(m)
    const s = screenAt(m, FW / 2, 296)
    const el = pointer('pointerdown', s.x, s.y)
    await frames()
    pointer('pointermove', s.x + 20, s.y + 4, el)
    for (const type of ['pointerdown', 'pointerup']) el.dispatchEvent(new PointerEvent(type, { clientX: s.x, clientY: s.y, bubbles: true, pointerId: 8, pointerType: 'touch' }))
    await frames()
    pointer('pointerup', s.x + 20, s.y + 4, el)
    // Still there to be broken: a seal that breaks is taken away at once.
    expect((el as HTMLElement).style.display).toBe('')
    await pause(800)
    expect((el as HTMLElement).style.display).toBe('')
  }, 15000)

  // The break test of the audit's fixes (15 December): a press whose lifting never comes (a menu takes it, on a Mac)
  // left the seal held, and with one finger only it then took no press at all.
  it('takes a new press from a finger whose lifting never came', async () => {
    const m = mount({ letter: ENVELOPE, keep: 'none' })
    await turned(m)
    const s = screenAt(m, FW / 2, 296)
    const el = pointer('pointerdown', s.x, s.y)
    pointer('pointermove', s.x + 30, s.y, el)
    // No lifting. The same finger again, where the seal now is: a tap, and it breaks.
    pointer('pointerdown', s.x + 30, s.y, el)
    pointer('pointerup', s.x + 30, s.y, el)
    await opened(m)
  }, 15000)

  it('isn’t taken hold of by the other mouse button, whose menu takes its lifting', async () => {
    const m = mount({ letter: ENVELOPE, keep: 'none' })
    await turned(m)
    const s = screenAt(m, FW / 2, 296)
    const el = document.elementFromPoint(s.x, s.y)!
    el.dispatchEvent(new PointerEvent('pointerdown', { clientX: s.x, clientY: s.y, bubbles: true, pointerId: 1, pointerType: 'mouse', button: 2, buttons: 2 }))
    // Free for a tap still.
    pointer('pointerdown', s.x, s.y, el)
    pointer('pointerup', s.x, s.y, el)
    await opened(m)
  }, 15000)

  // The second break test of the audit's fixes (15 December): no test took the pointer from the seal; a Control-click
  // on a Mac is the first button and opens the same menu; a seal pressed again was drawn where the first press left
  // it, and leapt at the first move; and a key that broke a held seal left the lifting to break it again.
  it('lets go of the seal when the pointer is taken from it', async () => {
    const m = mount({ letter: ENVELOPE, keep: 'none' })
    await turned(m)
    const s = screenAt(m, FW / 2, 296)
    const el = pointer('pointerdown', s.x, s.y)
    pointer('pointermove', s.x + 30, s.y, el)
    el.dispatchEvent(new PointerEvent('lostpointercapture', { bubbles: true, pointerId: 7, pointerType: 'touch' }))
    // Not held: a move past where it would slide off, and a lifting, do nothing.
    pointer('pointermove', s.x + 90, s.y, el)
    pointer('pointerup', s.x + 90, s.y, el)
    await pause(800)
    expect((el as HTMLElement).style.display).toBe('')
    expect(m.log).not.toContain('opened')
  }, 15000)

  it('isn’t taken hold of by a Control-click, which opens the same menu on a Mac', async () => {
    const m = mount({ letter: ENVELOPE, keep: 'none' })
    await turned(m)
    const s = screenAt(m, FW / 2, 296)
    const el = document.elementFromPoint(s.x, s.y)!
    el.dispatchEvent(new PointerEvent('pointerdown', { clientX: s.x, clientY: s.y, bubbles: true, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, ctrlKey: true }))
    el.dispatchEvent(new PointerEvent('pointermove', { clientX: s.x + 90, clientY: s.y, bubbles: true, pointerId: 1, pointerType: 'mouse', buttons: 1 }))
    el.dispatchEvent(new PointerEvent('pointerup', { clientX: s.x + 90, clientY: s.y, bubbles: true, pointerId: 1, pointerType: 'mouse' }))
    await pause(800)
    expect((el as HTMLElement).style.display).toBe('')
    expect(m.log).not.toContain('opened')
  }, 15000)

  it('is put back where it sits by a press that begins afresh', async () => {
    const m = mount({ letter: ENVELOPE, keep: 'none' })
    await turned(m)
    const s = screenAt(m, FW / 2, 296)
    const el = pointer('pointerdown', s.x, s.y)
    pointer('pointermove', s.x + 30, s.y, el)
    const seal = [...m.stage.querySelectorAll<HTMLElement>('*')].find((n) => n.style.transform.startsWith('translate(30'))!
    expect(seal).toBeDefined()
    pointer('pointerdown', s.x, s.y, el)
    expect(seal.style.transform).toBe('')
    pointer('pointerup', s.x, s.y, el)
    await opened(m)
  }, 15000)

  it('is broken once by a key pressed while a finger holds it', async () => {
    const m = mount({ letter: ENVELOPE, keep: 'none' })
    await userEvent.keyboard('{Enter}')
    await vi.waitFor(() => expect(m.stage.querySelector('.post-hint')!.textContent).toBe('Break the seal, or slide it off'), { timeout: 3000 })
    const s = screenAt(m, FW / 2, 296)
    const el = pointer('pointerdown', s.x, s.y)
    await userEvent.keyboard('{Enter}')
    pointer('pointerup', s.x, s.y, el)
    await opened(m)
    await pause(2600)
    expect(m.log.filter((l) => l === 'opened')).toHaveLength(1)
    expect(m.stage.querySelectorAll('.post-crumb').length).toBeLessThanOrEqual(7)
  }, 20000)

  // (The third break test, 15 December.) The finger still down, moving, carried the breaking seal off from its crack.
  it('stays where it breaks when the finger that held it moves on', async () => {
    const m = mount({ letter: ENVELOPE, keep: 'none' })
    await userEvent.keyboard('{Enter}')
    await vi.waitFor(() => expect(m.stage.querySelector('.post-hint')!.textContent).toBe('Break the seal, or slide it off'), { timeout: 3000 })
    const s = screenAt(m, FW / 2, 296)
    const el = pointer('pointerdown', s.x, s.y)
    await userEvent.keyboard('{Enter}')
    pointer('pointermove', s.x + 100, s.y, el)
    expect([...m.stage.querySelectorAll<HTMLElement>('*')].filter((n) => n.style.transform.startsWith('translate(100'))).toHaveLength(0)
    pointer('pointerup', s.x + 100, s.y, el)
    await opened(m)
  }, 20000)

  // (The fourth break test, 15 December.) Slid a little way and then broken by a key, it cracked where it sits and the wax stayed where the finger had it.
  it('is back where it sits when a key breaks it a little way off', async () => {
    const m = mount({ letter: ENVELOPE, keep: 'none' })
    await userEvent.keyboard('{Enter}')
    await vi.waitFor(() => expect(m.stage.querySelector('.post-hint')!.textContent).toBe('Break the seal, or slide it off'), { timeout: 3000 })
    const s = screenAt(m, FW / 2, 296)
    const el = pointer('pointerdown', s.x, s.y)
    pointer('pointermove', s.x + 40, s.y, el)
    const moved = () => [...m.stage.querySelectorAll<HTMLElement>('*')].filter((n) => n.style.transform.startsWith('translate(40'))
    expect(moved().length).toBeGreaterThan(0)
    await userEvent.keyboard('{Enter}')
    expect(moved()).toHaveLength(0)
    pointer('pointerup', s.x + 40, s.y, el)
    await opened(m)
  }, 20000)

  // (The fifth break test, 15 December.) Let go a little way off, it springs back: a key pressed meanwhile cracked it
  // where it sits with the wax still on its way there.
  it('is back where it sits when a key breaks it as it springs back', async () => {
    const m = mount({ letter: ENVELOPE, keep: 'none' })
    await userEvent.keyboard('{Enter}')
    await vi.waitFor(() => expect(m.stage.querySelector('.post-hint')!.textContent).toBe('Break the seal, or slide it off'), { timeout: 3000 })
    const s = screenAt(m, FW / 2, 296)
    const el = pointer('pointerdown', s.x, s.y)
    pointer('pointermove', s.x + 40, s.y, el)
    const wax = [...m.stage.querySelectorAll<HTMLElement>('*')].filter((n) => n.style.transform.startsWith('translate(40'))
    expect(wax.length).toBeGreaterThan(0)
    pointer('pointerup', s.x + 40, s.y, el)
    await frames()
    expect(wax.some((n) => n.style.transform)).toBe(true)
    await userEvent.keyboard('{Enter}')
    for (let i = 0; i < 6; i++) {
      expect(wax.map((n) => n.style.transform)).toEqual(wax.map(() => ''))
      await frames()
    }
    await opened(m)
  }, 20000)

  // (The sixth break test, 15 December.) A press as it springs back ends the spring too: the seal is under the finger
  // where it sits, and stays there while it is held.
  it('is back where it sits when it is pressed as it springs back', async () => {
    const m = mount({ letter: ENVELOPE, keep: 'none' })
    await userEvent.keyboard('{Enter}')
    await vi.waitFor(() => expect(m.stage.querySelector('.post-hint')!.textContent).toBe('Break the seal, or slide it off'), { timeout: 3000 })
    const s = screenAt(m, FW / 2, 296)
    const el = pointer('pointerdown', s.x, s.y)
    pointer('pointermove', s.x + 40, s.y, el)
    const wax = [...m.stage.querySelectorAll<HTMLElement>('*')].filter((n) => n.style.transform.startsWith('translate(40'))
    expect(wax.length).toBeGreaterThan(0)
    pointer('pointerup', s.x + 40, s.y, el)
    await frames()
    expect(wax.some((n) => n.style.transform)).toBe(true)
    pointer('pointerdown', s.x, s.y, el)
    for (let i = 0; i < 6; i++) {
      expect(wax.map((n) => n.style.transform)).toEqual(wax.map(() => ''))
      await frames()
    }
    pointer('pointerup', s.x, s.y, el)
    await opened(m)
  }, 20000)

  it('turns over as it lands if a key was pressed while it flew in', async () => {
    const m = mount({ letter: ENVELOPE, from: new DOMRect(330, 20, 10, 7), keep: 'none' })
    await userEvent.keyboard('{Enter}')
    await vi.waitFor(() => expect(m.stage.querySelector('.post-hint')!.textContent).toBe('Break the seal, or slide it off'), { timeout: 5000 })
  }, 15000)

  it('opens from the keyboard: Enter turns it, Enter again breaks the seal', async () => {
    const m = mount({ letter: ENVELOPE, keep: 'none' })
    await userEvent.keyboard('{Enter}')
    await vi.waitFor(() => expect(m.stage.querySelector('.post-hint')!.textContent).toBe('Break the seal, or slide it off'), { timeout: 3000 })
    await userEvent.keyboard('{Enter}')
    await opened(m)
  }, 15000)

  it('its Show me card has the Undo and no switch', async () => {
    const m = mount({ letter: ENVELOPE, reread: true, keep: 'none' })
    const go = m.stage.querySelector<HTMLElement>('.post-flat .go[data-show="undo"]')!
    go.click()
    const card = await vi.waitFor(() => {
      const c = m.stage.querySelector<HTMLElement>('.post-tip')
      expect(c).not.toBeNull()
      return c!
    })
    expect(card.getAttribute('aria-label')).toBe('Undo keeps your place')
    expect(card.querySelector('.k')!.textContent).toBe('Better in 1.20.1')
    expect(card.querySelector('.post-tsw')).toBeNull()
    await vi.waitFor(() => expect(card.querySelector('.ub')).not.toBeNull(), { timeout: 3000 })
  })
})

describe('inside the letter', () => {
  it('a Show me card opens over the letter, its switch sets the feature, and Escape closes the card first', async () => {
    const m = mount({ reread: true })
    expect(m.log).toEqual(['opened'])
    const go = m.stage.querySelector<HTMLElement>('.post-flat .go[data-show="ribbon"]')!
    expect(go.getAttribute('role')).toBe('button')
    expect(go.getAttribute('aria-label')).toBe('Show me: A ribbon on new notes')
    go.focus()
    await userEvent.keyboard('{Enter}')
    const card = m.stage.querySelector<HTMLElement>('.post-tip')!
    expect(card.getAttribute('role')).toBe('dialog')
    expect(card.getAttribute('aria-label')).toBe('A ribbon on new notes')
    expect(card.querySelector('.k')!.textContent).toBe('New in 1.20.0')
    await vi.waitFor(() => expect(document.activeElement?.className).toBe('bk'), { timeout: 3000 })

    // Tab goes round the card and Close only.
    for (let i = 0; i < 4; i++) {
      await userEvent.keyboard('{Tab}')
      expect(card.contains(document.activeElement) || document.activeElement?.getAttribute('aria-label') === 'Close').toBe(true)
    }

    const sw = card.querySelector<HTMLElement>('.post-tsw')!
    expect(sw.getAttribute('role')).toBe('switch')
    expect(sw.getAttribute('aria-checked')).toBe('false')
    expect(document.getElementById(sw.getAttribute('aria-labelledby')!)!.textContent).toBe('A ribbon on new notes')
    expect(card.querySelector('.fs small')!.textContent).toBe('Off till you turn it on. Also in Settings → Features.')
    sw.click()
    expect(m.log).toContain('feature ribbon true')
    expect(sw.getAttribute('aria-checked')).toBe('true')
    await vi.waitFor(() => expect(card.querySelector('.fs small')!.textContent).toBe('On for every new note. Also in Settings → Features.'))

    await userEvent.keyboard('{Escape}')
    await vi.waitFor(() => expect(m.stage.querySelector('.post-tip')).toBeNull(), { timeout: 3000 })
    expect(m.log).not.toContain('close')
    expect(document.activeElement).toBe(go)

    // The kinds card shows the same feature's switch, now on.
    m.stage.querySelector<HTMLElement>('.post-flat .go[data-show="kinds"]')!.click()
    const kinds = m.stage.querySelector<HTMLElement>('.post-tip')!
    expect(kinds.querySelector('.post-tsw')!.getAttribute('aria-checked')).toBe('true')
    kinds.querySelector<HTMLElement>('.bk')!.click()
    await vi.waitFor(() => expect(m.stage.querySelector('.post-tip')).toBeNull(), { timeout: 3000 })

    await userEvent.keyboard('{Escape}')
    expect(m.log.at(-1)).toBe('close')
  }, 15000)

  it('holds the letter and its keep question out of reach while a card is out, and gives them back as it goes', async () => {
    const m = mount({ reread: true })
    const go = m.stage.querySelector<HTMLElement>('.post-flat .go[data-show="ribbon"]')!
    const keep = keepButton(m, /Keep them on/)
    go.focus()
    await userEvent.keyboard('{Enter}')
    const card = m.stage.querySelector<HTMLElement>('.post-tip')!
    expect(go.closest('[inert]')).not.toBeNull()
    expect(keep.closest('[inert]')).not.toBeNull()
    expect(card.closest('[inert]')).toBeNull()
    await userEvent.keyboard('{Escape}')
    await vi.waitFor(() => expect(m.stage.querySelector('.post-tip')).toBeNull(), { timeout: 3000 })
    expect(go.closest('[inert]')).toBeNull()
    expect(keep.closest('[inert]')).toBeNull()
    expect(document.activeElement).toBe(go)
  })

  // The audit of 15 December (D1): an iPhone's Larger Text grows the page's words (lib/textSize), and the letter's grew
  // in paper, cards and buttons of a fixed size, off their edges.
  it('keeps its words the size its paper was cut for, whatever Larger Text asks of the page', async () => {
    document.documentElement.style.setProperty('-webkit-text-size-adjust', '200%')
    onTestFinished(() => void document.documentElement.style.removeProperty('-webkit-text-size-adjust'))
    const m = mount({ reread: true })
    m.stage.querySelector<HTMLElement>('.post-flat .go[data-show="ribbon"]')!.click()
    for (const part of ['.post-flat', '.post-keep .q', '.post-keep button', '.post-tip .tt', '.post-tip .fs b', '.post-close'])
      expect(getComputedStyle(m.stage.querySelector(part)!).getPropertyValue('-webkit-text-size-adjust'), part).toBe('100%')
  })

  // (D5) The card's coming out went on writing the letter's size after its going had put it back.
  it('leaves the letter as it was when a card is sent back while it’s still coming out', async () => {
    const m = mount({ reread: true })
    const letter = m.stage.querySelector<HTMLElement>('.post-letter')!
    m.stage.querySelector<HTMLElement>('.post-flat .go[data-show="ribbon"]')!.click()
    await pause(150)
    m.stage.querySelector<HTMLElement>('.post-tdim')!.click()
    await pause(1500)
    expect(m.stage.querySelector('.post-tip')).toBeNull()
    expect([letter.style.scale, letter.style.translate]).toEqual(['', ''])
  })

  // (D6) The letter was held out of reach with the focus still on its Show me, which dropped it till the card had landed.
  it('takes the focus onto the card as it comes out', async () => {
    const m = mount({ reread: true })
    const go = m.stage.querySelector<HTMLElement>('.post-flat .go[data-show="ribbon"]')!
    go.focus()
    await userEvent.keyboard('{Enter}')
    expect(m.stage.querySelector('.post-tip')!.contains(document.activeElement)).toBe(true)
  })

  // (D7) The ribbon on its card was drawn again every frame for as long as the card was out, hanging still or not.
  it('stops drawing the card’s ribbon once it hangs still, and draws it again when it’s touched', async () => {
    const m = mount({ reread: true })
    m.stage.querySelector<HTMLElement>('.post-flat .go[data-show="ribbon"]')!.click()
    const canvas = await vi.waitFor(() => {
      const found = m.stage.querySelector<HTMLCanvasElement>('.post-tip .dm canvas')
      expect(found).not.toBeNull()
      return found!
    })
    const c = countFrames()
    try {
      await vi.waitFor(
        async () => {
          const before = c.count()
          await pause(300)
          expect(c.count()).toBe(before)
        },
        { timeout: 32000, interval: 500 },
      )
      // Its end, where it hangs (26 links of 5 from 42 above the page's edge, 176 across the 216 × 158 picture).
      const box = canvas.getBoundingClientRect(),
        x = box.left + (176 / 216) * box.width,
        y = box.top + (83 / 158) * box.height
      const before = c.count()
      pointer('pointerdown', x, y, canvas)
      await pause(200)
      expect(c.count()).toBeGreaterThan(before + 3)
      pointer('pointerup', x, y, canvas)
    } finally {
      c.restore()
    }
  }, 40000)

  // Seen on the test iPhone (16 December): played with a while, the card's ribbon went up over the page's edge and stayed
  // there, out of sight, with nothing left to take hold of till the card was opened again.
  describe('the card’s ribbon, however it’s played with, hangs back down where it can be taken hold of', () => {
    /** The finger at a point of the ribbon's 216 × 158 picture, wherever that is on screen. */
    const touch = (canvas: HTMLCanvasElement, type: string, [x, y]: [number, number]) => {
      const box = canvas.getBoundingClientRect()
      pointer(type, box.left + (x / 216) * box.width, box.top + (y / 158) * box.height, canvas)
    }
    /** A press at `path`'s first point, a frame between each move, held there `hold` ms, and `end` to finish. */
    async function play(canvas: HTMLCanvasElement, path: [number, number][], end = 'pointerup', hold = 0) {
      touch(canvas, 'pointerdown', path[0])
      for (const p of path.slice(1)) {
        await frames()
        touch(canvas, 'pointermove', p)
      }
      await frames()
      await pause(hold)
      touch(canvas, end, path[path.length - 1])
    }
    /** The lowest of it drawn, in the picture's points: right of the note's title, below the shade at the top. */
    function lowest(canvas: HTMLCanvasElement): [number, number] {
      const s = canvas.width / 216,
        { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
      let low: [number, number] = [-1, -1]
      for (let y = Math.round(8 * s); y < canvas.height; y++)
        for (let x = Math.round(100 * s); x < canvas.width; x++) if (data[(y * canvas.width + x) * 4 + 3] > 40) low = [x / s, y / s]
      return low
    }
    const up: [number, number][] = [
      [176, 82],
      [176, 40],
      [175, 0],
      [174, -60],
      [172, -140],
      [170, -240],
    ]
    const ways: [string, (canvas: HTMLCanvasElement, m: Mounted) => Promise<void>][] = [
      ['its end drawn up over the page, held there and let go', (canvas) => play(canvas, up, 'pointerup', 300)],
      ['its end drawn up over the page and taken from the finger', (canvas) => play(canvas, up, 'pointercancel', 300)],
      ['pulled down and flung up', (canvas) => play(canvas, [[176, 82], [176, 110], [176, 140], [176, 0]])],
      ['drawn up and over to the side', (canvas) => play(canvas, Array.from({ length: 12 }, (_, i): [number, number] => [176 - i * 12, 82 - i * 10]))],
      [
        'drawn up while its switch is turned',
        async (canvas, m) => {
          const sw = m.stage.querySelector<HTMLElement>('.post-tip .post-tsw')!
          touch(canvas, 'pointerdown', up[0])
          for (const p of up.slice(1)) {
            await frames()
            touch(canvas, 'pointermove', p)
            if (p[1] === 0) sw.click()
          }
          await pause(300)
          sw.click()
          touch(canvas, 'pointerup', up[up.length - 1])
        },
      ],
      [
        'pulled down, let go and taken again as it springs back, and drawn up',
        async (canvas) => {
          await play(canvas, [[176, 82], [176, 120], [176, 150]])
          await frames(3)
          await play(canvas, [[176, 70], [176, 20], [176, -50], [176, -160]], 'pointerup', 300)
        },
      ],
    ]
    it.each(ways)('%s', async (_way, playWith) => {
      const m = mount({ reread: true })
      m.stage.querySelector<HTMLElement>('.post-flat .go[data-show="ribbon"]')!.click()
      const canvas = await vi.waitFor(() => {
        const found = m.stage.querySelector<HTMLCanvasElement>('.post-tip .dm canvas')
        expect(found).not.toBeNull()
        return found!
      })
      // All of it out, and the tug it gives itself as the card comes (1.3 s in) given.
      await pause(1800)
      await playWith(canvas, m)
      // Back down, swinging, to all its length: its end within a link of where it hangs (26 links of 5 from 42 above the
      // page's edge, 83 down). Folded, it never was.
      await vi.waitFor(() => expect(lowest(canvas)[1]).toBeGreaterThan(83 - 5), { timeout: 10000, interval: 50 })
      // And a press on its end, where it is, takes hold of it.
      const [x, y] = lowest(canvas)
      touch(canvas, 'pointerdown', [x, y - 3])
      expect(canvas.style.cursor).toBe('grabbing')
      touch(canvas, 'pointerup', [x, y - 3])
    }, 20000)
  })

  // (D8) The confetti's picture was the whole window at the screen's full sharpness, with no most: past what WebKit
  // gives one picture on a large Mac window, and none was drawn.
  it('draws the confetti on no more dots than the ribbon’s picture has, however large the window', async () => {
    await page.viewport(4000, 2400)
    const m = mount({ reread: true })
    keepButton(m, /Keep them on/).click()
    const canvas = await vi.waitFor(() => {
      const found = m.stage.querySelector<HTMLCanvasElement>('.post-confetti')
      expect(found).not.toBeNull()
      return found!
    })
    expect(canvas.width * canvas.height).toBeLessThanOrEqual(8.05e6)
    expect([canvas.style.width, canvas.style.height]).toEqual(['4000px', '2400px'])
  })

  // The break test of the audit's fixes (15 December): the answer was saved after the seal and the confetti, so where
  // WebKit had no room for the confetti's picture the letter said "Kept on" and nothing was kept.
  it('keeps the answer even where the confetti can’t be drawn', async () => {
    const m = mount({ reread: true })
    const real = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...given: Parameters<typeof real>) {
      return this.className === 'post-confetti' ? null : real.apply(this, given)
    } as typeof real
    try {
      keepButton(m, /Keep them on/).click()
    } finally {
      HTMLCanvasElement.prototype.getContext = real
    }
    expect(m.log).toContain('keep true')
    // The confetti's own complaint, which stops nothing now.
    expect(errors.join()).toContain('No 2D canvas')
    errors = []
    // And it leaves no empty picture over the letter, and the button free to cheer the next time (the second break test).
    expect(m.stage.querySelector('.post-confetti')).toBeNull()
    keepButton(m, /Turn off/).click()
    keepButton(m, /Keep them on/).click()
    expect(m.stage.querySelector('.post-confetti')).not.toBeNull()
  })

  // (D11) Each letter of an answer was an element of its own, for VoiceOver to read and step through one at a time.
  it('writes an answer in letter by letter for the eye only, and leaves it as plain words', async () => {
    const m = mount({ reread: true })
    keepButton(m, /Keep them on/).click()
    const line = m.stage.querySelector<HTMLElement>('.post-keep .t')!
    expect(line.textContent).toBe('Kept on. Every letter waits in the mailbox for you.')
    expect([...line.children].map((part) => part.getAttribute('aria-hidden'))).toEqual(['true'])
    await vi.waitFor(() => expect(line.children).toHaveLength(0), { timeout: 4000 })
    expect(line.textContent).toBe('Kept on. Every letter waits in the mailbox for you.')
  })

  it('the switch starts as the feature is', async () => {
    const m = mount({ reread: true, feature: true })
    m.stage.querySelector<HTMLElement>('.post-flat .go[data-show="ribbon"]')!.click()
    const sw = m.stage.querySelector<HTMLElement>('.post-tip .post-tsw')!
    expect(sw.getAttribute('aria-checked')).toBe('true')
    expect(m.stage.querySelector('.post-tip .fs small')!.textContent).toBe('On for every new note. Also in Settings → Features.')
    sw.click()
    expect(m.log.at(-1)).toBe('feature ribbon false')
  })

  // The seal had one place on the paper, and a line more in the letter put the signature lower and words under the wax:
  // "plainly" of the 1.20.0 letter's last line was covered on the iPhone (16 December).
  it.each(LETTERS.map((letter) => [letter.version, letter] as const))('the seal sits beside the signature, on no words: %s', async (_version, letter) => {
    const m = mount({ letter, reread: true, keep: true })
    const flat = m.stage.querySelector<HTMLElement>('.post-flat')!
    const seal = m.stage.querySelector<HTMLElement>('.post-letter .post-seal')!
    const sign = flat.querySelector<HTMLElement>('.sg')!
    const above = sign.previousElementSibling as HTMLElement
    // Under the last line before the signature, and on the paper.
    expect(seal.offsetTop).toBeGreaterThanOrEqual(above.offsetTop + above.offsetHeight)
    expect(seal.offsetTop + seal.offsetHeight).toBeLessThanOrEqual(flat.offsetHeight)
    // Level with the signature, and to the left of its words (the wax is the middle two thirds of its box).
    expect(Math.abs(seal.offsetTop + seal.offsetHeight / 2 - (sign.offsetTop + sign.offsetHeight / 2))).toBeLessThanOrEqual(1)
    const words = document.createRange()
    words.selectNodeContents(sign)
    const paper = flat.getBoundingClientRect()
    const wordsLeft = ((words.getBoundingClientRect().left - paper.left) / paper.width) * flat.offsetWidth
    expect(seal.offsetLeft + seal.offsetWidth * (5 / 6)).toBeLessThanOrEqual(wordsLeft)
  })

  it('a keep answered before shows as answered, the seal already on the letter', async () => {
    const m = mount({ reread: true, keep: true })
    expect(keepButton(m, /Keep them on/).getAttribute('aria-checked')).toBe('true')
    expect(m.stage.querySelector('.post-keep .t')!.textContent).toBe('Kept on. Every letter waits in the mailbox for you.')
    expect(m.stage.querySelector('.post-letter .post-seal')).not.toBeNull()
    keepButton(m, /Turn off/).click()
    expect(m.log.at(-1)).toBe('keep false')
    // Peeled off, it falls away.
    await vi.waitFor(() => expect(m.stage.querySelector('.post-seal')).toBeNull(), { timeout: 2000 })
  })

  it('Close and Escape call close()', async () => {
    const m = mount({ reread: true, keep: 'none' })
    m.stage.querySelector<HTMLElement>('.post-close')!.click()
    expect(m.log.at(-1)).toBe('close')
    expect(m.stage.querySelector('.post-close')!.getAttribute('aria-label')).toBe('Close')
    await userEvent.keyboard('{Escape}')
    expect(m.log.filter((l) => l === 'close')).toHaveLength(2)
  })

  it('a reread shows the letter at once, out and unfolded', () => {
    const m = mount({ reread: true })
    expect(m.log).toEqual(['opened'])
    expect(m.stage.querySelector('.post-hit')).toBeNull()
    const flat = m.stage.querySelector<HTMLElement>('.post-flat')!
    expect(getComputedStyle(flat).visibility).toBe('visible')
    expect(flat.textContent).toContain('Nib 1.20.0')
    expect(document.activeElement).toBe(flat)
  })

  it('Tab stays on the stage', async () => {
    const m = mount({ reread: true })
    for (let i = 0; i < 8; i++) {
      await userEvent.keyboard('{Tab}')
      expect(m.stage.contains(document.activeElement)).toBe(true)
    }
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    expect(m.stage.contains(document.activeElement)).toBe(true)
  })
})

describe('with no motion', () => {
  it('the parcel opens at once, nothing animated', async () => {
    const m = mount({ motion: 0, from: new DOMRect(300, 20, 10, 8) })
    expect(m.stage.classList.contains('post-still')).toBe(true)
    await userEvent.keyboard('{Enter}')
    expect(m.log).toContain('opened')
    const flat = m.stage.querySelector<HTMLElement>('.post-flat')!
    expect(flat.getBoundingClientRect().top).toBeGreaterThan(0)
    expect(m.stage.getAnimations({ subtree: true }).filter((a) => a.playState === 'running')).toEqual([])
    keepButton(m, /Keep them on/).click()
    expect(m.log.at(-1)).toBe('keep true')
    expect(m.stage.querySelector('.post-keep .t')!.textContent).toBe('Kept on. Every letter waits in the mailbox for you.')
  })

  it('the envelope turns and opens at once', async () => {
    const m = mount({ motion: 0, letter: ENVELOPE, keep: 'none' })
    await userEvent.keyboard('{Enter}')
    expect(m.stage.querySelector('.post-hint')!.textContent).toBe('Break the seal, or slide it off')
    await userEvent.keyboard('{Enter}')
    await vi.waitFor(() => expect(m.log).toContain('opened'), { timeout: 500 })
  })

  it('a Show me card appears and goes at once', async () => {
    const m = mount({ motion: 0, reread: true })
    m.stage.querySelector<HTMLElement>('.post-flat .go[data-show="ribbon"]')!.click()
    await frames(2)
    expect(m.stage.querySelector<HTMLElement>('.post-tip')!.style.opacity).toBe('1')
    await userEvent.keyboard('{Escape}')
    expect(m.stage.querySelector('.post-tip')).toBeNull()
  })
})

describe('destroy', () => {
  async function stopsCleanly(m: Mounted) {
    const c = countFrames()
    try {
      m.player.destroy()
      await pause(600)
      expect(c.count()).toBe(0)
    } finally {
      c.restore()
    }
    expect(m.stage.children).toHaveLength(0)
    expect(m.stage.className).toBe('')
    expect(m.stage.getAttribute('role')).toBeNull()
  }

  // The audit of 15 December (D2): its keys were listened for before it was drawn, and a parcel that couldn't be
  // (WebKit out of room for pictures) left them listening: every Tab and Escape in Nib was taken till it was opened again.
  it('if it can’t be drawn, says so and leaves nothing behind: Tab and Escape are the page’s again', () => {
    deskImage()
    const real = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = (() => null) as typeof real
    const stage = document.createElement('div')
    document.body.appendChild(stage)
    onTestFinished(() => stage.remove())
    try {
      expect(() =>
        playLetter(stage, { letter: PARCEL, from: null, reread: false, motion: 1, feature: { on: () => false, set: () => {} }, keep: null, opened: () => {}, close: () => {} }),
      ).toThrow('No 2D canvas')
    } finally {
      HTMLCanvasElement.prototype.getContext = real
    }
    for (const key of ['Tab', 'Escape']) {
      const pressed = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
      document.body.dispatchEvent(pressed)
      expect(pressed.defaultPrevented, key).toBe(false)
    }
    expect([stage.children.length, stage.className, stage.getAttribute('role')]).toEqual([0, '', null])
  })

  // (D12, F7) The papers' textures, some three megabytes of pictures, were kept for the rest of the session.
  it('lets go of the papers it made', () => {
    const m = mount({ reread: true })
    const made = materials()
    m.player.destroy()
    expect(materials()).not.toBe(made)
  })

  it('in the middle of the flight', async () => {
    const m = mount({ from: new DOMRect(330, 14, 9, 7) })
    await pause(300)
    await stopsCleanly(m)
  })

  it('while the ribbon is flying off', async () => {
    const m = mount()
    const k = screenAt(m, FW / 2, 245)
    await tap(k.x, k.y)
    await pause(500)
    await stopsCleanly(m)
  })

  it('while the letter unfolds', async () => {
    const m = mount({ letter: ENVELOPE })
    await userEvent.keyboard('{Enter}')
    await pause(1100)
    await userEvent.keyboard('{Enter}')
    await pause(4200)
    expect(m.log).not.toContain('opened')
    await stopsCleanly(m)
  }, 10000)

  it('with a card and its ribbon going, and the confetti', async () => {
    const m = mount({ reread: true })
    keepButton(m, /Keep them on/).click()
    m.stage.querySelector<HTMLElement>('.post-flat .go[data-show="ribbon"]')!.click()
    await pause(1500)
    await stopsCleanly(m)
  })
})

describe('1.21.0’s cards (copy draft §49)', () => {
  /** The 1.21.0 letter, out and unfolded, with a card opened, and that card. */
  async function card(show: 'tracker' | 'todos' | 'menu', motion = 1) {
    const m = mount({ letter: LETTER_1_21_0, reread: true, keep: 'none', motion })
    m.stage.querySelector<HTMLElement>('.post-flat .go[data-show="' + show + '"]')!.click()
    const tip = await vi.waitFor(() => {
      const c = m.stage.querySelector<HTMLElement>('.post-tip')
      expect(c).not.toBeNull()
      return c!
    })
    // Its demo, once the card has landed.
    await vi.waitFor(() => expect(tip.querySelector({ tracker: '.tf', todos: '.dn', menu: '.mb' }[show])).not.toBeNull(), { timeout: 3000 })
    return { m, tip }
  }

  it('the tracker’s: its words, its own switch for Submissions, and a plane that lands in the count, again for each Sent it?', async () => {
    const { m, tip } = await card('tracker')
    expect(tip.getAttribute('aria-label')).toBe('Keeping track of where it goes')
    // The longest of the titles, a size down to sit evenly in its card (the owner's, 19 December).
    expect(getComputedStyle(tip.querySelector('.tt')!).fontSize).toBe('16px')
    expect(tip.querySelector('.k')!.textContent).toBe('Better in 1.21.0')
    expect(tip.querySelector('.cap')!.textContent).toBe('Sent a piece off? Tap Sent it? at the top of it, and Nib keeps where it went and reminds you to follow up. With Nib Plus.')
    expect(tip.querySelector('.fs b')!.textContent).toBe('Submissions')
    expect(tip.querySelector('.fs small')!.textContent).toBe('Off till you turn it on. Also in Settings → Features.')
    // Flown by itself as the card lands, the plane turning as it goes.
    const plane = tip.querySelector<HTMLElement>('.tf')!
    const turns = new Set<string>()
    await vi.waitFor(
      () => {
        turns.add(plane.style.rotate)
        expect(tip.querySelector('.tc')!.textContent).toBe('1')
      },
      { timeout: 5000, interval: 40 },
    )
    expect(turns.size).toBeGreaterThan(5)
    expect(Number(plane.style.opacity)).toBeLessThan(0.05)
    // Landed on the bar's plane, not its count.
    const middle = (el: Element) => {
      const r = el.getBoundingClientRect()
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    }
    const landed = middle(plane),
      icon = middle(tip.querySelector('.tq svg')!)
    expect(Math.hypot(landed.x - icon.x, landed.y - icon.y)).toBeLessThan(3)

    tip.querySelector<HTMLElement>('.post-tsw')!.click()
    expect(m.log).toContain('feature submissions true')
    await vi.waitFor(() => expect(tip.querySelector('.fs small')!.textContent).toBe('On, in the library’s bar and at the top of your writing. Also in Settings → Features.'), { timeout: 3000 })
    // Turned on, it flies again; and each Sent it? is one more.
    await vi.waitFor(() => expect(tip.querySelector('.tc')!.textContent).toBe('2'), { timeout: 5000 })
    tip.querySelector<HTMLElement>('.ts')!.click()
    await vi.waitFor(() => expect(tip.querySelector('.tc')!.textContent).toBe('3'), { timeout: 5000 })
  }, 20000)

  it('the To-dos card’s: the first ticks by itself and folds away, the bar moves on, and the last brings All done for today', async () => {
    const { tip } = await card('todos')
    expect(tip.getAttribute('aria-label')).toBe('To-dos, a calm list')
    expect(tip.querySelector('.cap')!.textContent).toBe('Tick one, and a line runs through it before it folds into Done. Today shows how much of the day is done.')
    expect(tip.querySelector('.post-tsw')).toBeNull()
    expect(tip.querySelector('.dn')!.textContent).toBe('0 of 3 done')
    const first = tip.querySelector<HTMLElement>('.dr')!
    await vi.waitFor(() => expect(first.getAttribute('aria-checked')).toBe('true'), { timeout: 4000 })
    // Ticked, its line drawn through, then a moment to see it before it folds.
    expect(first.isConnected).toBe(true)
    await vi.waitFor(() => expect(first.isConnected).toBe(false), { timeout: 4000 })
    expect(tip.querySelector('.dn')!.textContent).toBe('1 of 3 done')
    const bar = tip.querySelector<HTMLElement>('.db i')!
    await vi.waitFor(() => expect(parseFloat(bar.style.width)).toBeCloseTo(100 / 3, 0), { timeout: 2000 })

    // By the keyboard: ticked, and as it folds the focus goes on to the one left.
    const [next, last] = tip.querySelectorAll<HTMLElement>('.dr')
    next.focus()
    await userEvent.keyboard('{Enter}')
    await vi.waitFor(() => expect(document.activeElement).toBe(last), { timeout: 4000 })
    expect(next.isConnected).toBe(false)
    last.click()
    await vi.waitFor(() => expect(tip.querySelector('.dn')!.textContent).toBe('3 of 3 done'), { timeout: 4000 })
    await vi.waitFor(() => expect(getComputedStyle(tip.querySelector('.dd')!).opacity).toBe('1'), { timeout: 2000 })
    // The last gone, the keyboard on Back.
    expect(document.activeElement).toBe(tip.querySelector('.bk'))
  }, 20000)

  it('the tracker’s: a Sent it? or the switch turned on while the plane flies is one more flight, after it lands (the review of 19 December)', async () => {
    const { tip } = await card('tracker')
    const plane = tip.querySelector<HTMLElement>('.tf')!
    await vi.waitFor(() => expect(Number(plane.style.opacity)).toBeGreaterThan(0.9), { timeout: 3000, interval: 20 })
    tip.querySelector<HTMLElement>('.ts')!.click()
    tip.querySelector<HTMLElement>('.post-tsw')!.click()
    await vi.waitFor(() => expect(tip.querySelector('.tc')!.textContent).toBe('1'), { timeout: 4000 })
    await vi.waitFor(() => expect(tip.querySelector('.tc')!.textContent).toBe('3'), { timeout: 8000 })
  }, 20000)

  it('what VoiceOver hears: the counts as they change, All done once it is, and not the page’s ‹ (the review of 19 December)', async () => {
    const tracker = await card('tracker', 0)
    expect(tracker.tip.querySelector('.tb')!.getAttribute('aria-hidden')).toBe('true')
    expect(tracker.tip.querySelector('.tc')!.getAttribute('aria-live')).toBe('polite')
    tracker.m.player.destroy()
    tracker.m.stage.remove()
    mounted = mounted.filter((one) => one !== tracker.m)
    const { tip } = await card('todos')
    expect(tip.querySelector('.dn')!.getAttribute('aria-live')).toBe('polite')
    const all = tip.querySelector<HTMLElement>('.dd')!
    expect(all.getAttribute('aria-live')).toBe('polite')
    expect(all.textContent).toBe('')
    for (const row of tip.querySelectorAll<HTMLElement>('.dr')) row.click()
    await vi.waitFor(() => expect(all.textContent).toBe('All done for today'), { timeout: 5000 })
  }, 20000)

  it('the To-dos card’s bar moves on smoothly when ticks fold together (the review of 19 December)', async () => {
    const { tip } = await card('todos')
    const bar = tip.querySelector<HTMLElement>('.db i')!
    const rows = [...tip.querySelectorAll<HTMLElement>('.dr')]
    // The first ticks by itself; the other two together, so they fold together and the bar moves on twice at once.
    await vi.waitFor(() => expect(rows[0].isConnected).toBe(false), { timeout: 4000 })
    await vi.waitFor(() => expect(parseFloat(bar.style.width)).toBeCloseTo(100 / 3, 1), { timeout: 2000 })
    rows[1].click()
    rows[2].click()
    let was = parseFloat(bar.style.width),
      most = 0
    await vi.waitFor(
      async () => {
        await frames()
        const now = parseFloat(bar.style.width) || 0
        most = Math.max(most, Math.abs(now - was))
        was = now
        expect(now).toBeCloseTo(100, 1)
      },
      { timeout: 6000, interval: 0 },
    )
    expect(most).toBeLessThan(15)
  }, 20000)

  it('their words fit: each caption above Back, and the tracker’s switch line in its row, on or off', async () => {
    for (const show of ['tracker', 'todos', 'menu'] as const) {
      const { m, tip } = await card(show, 0)
      const below = (a: string, b: string) => tip.querySelector(a)!.getBoundingClientRect().bottom - tip.querySelector(b)!.getBoundingClientRect().top
      expect(below('.cap', '.bk'), show).toBeLessThanOrEqual(0)
      expect(below('.tt', '.dm'), show).toBeLessThanOrEqual(0)
      if (show === 'tracker') {
        const inRow = () => tip.querySelector('.fs small')!.getBoundingClientRect().bottom - tip.querySelector('.fs')!.getBoundingClientRect().bottom
        expect(inRow()).toBeLessThanOrEqual(0)
        tip.querySelector<HTMLElement>('.post-tsw')!.click()
        expect(inRow()).toBeLessThanOrEqual(0)
        expect(below('.fs', '.cap')).toBeLessThanOrEqual(0)
      }
      m.player.destroy()
      m.stage.remove()
      mounted = mounted.filter((one) => one !== m)
    }
  })

  it('the menu’s: it opens by itself at Pin, each says what it does, and ••• shuts it and opens it again (copy draft §59)', async () => {
    const { tip } = await card('menu')
    expect(tip.getAttribute('aria-label')).toBe('A menu on every note')
    expect(tip.querySelector('.cap')!.textContent).toBe('Tap ••• at the top of a note, or on its card. Everything you can do with it is there.')
    expect(tip.querySelector('.post-tsw')).toBeNull()
    const dots = tip.querySelector<HTMLElement>('.mb')!,
      menu = tip.querySelector<HTMLElement>('.mm')!,
      said = tip.querySelector<HTMLElement>('.ms')!
    await vi.waitFor(() => expect(said.textContent).toBe('Keep it at the top of your notes.'), { timeout: 4000 })
    expect(menu.hidden).toBe(false)
    expect(dots.getAttribute('aria-expanded')).toBe('true')
    // Each says its own, on one line of the foot, and the menu keeps clear of it.
    const rows = [...menu.querySelectorAll<HTMLElement>('button')]
    expect(rows.map((row) => row.textContent)).toEqual(['Pin', 'Folder', 'Remind me', 'Find', 'Add to it…', 'Writing tools…', 'Share…'])
    const lines = new Set<string>()
    for (const row of rows) {
      row.click()
      lines.add(said.textContent!)
      expect(menu.querySelectorAll('.on')).toHaveLength(1)
      expect(row.classList.contains('on')).toBe(true)
      expect(said.scrollWidth, said.textContent!).toBeLessThanOrEqual(said.clientWidth)
      expect(row.scrollWidth, row.textContent!).toBeLessThanOrEqual(row.offsetWidth)
    }
    expect(lines.size).toBe(7)
    expect(menu.offsetTop + menu.offsetHeight).toBeLessThanOrEqual(said.offsetTop)
    dots.click()
    expect(menu.hidden).toBe(true)
    expect(said.textContent).toBe('')
    dots.click()
    expect(menu.hidden).toBe(false)
  }, 20000)

  it('the menu’s: opened and shut before it would by itself, it’s left as it is', async () => {
    const { tip } = await card('menu')
    const dots = tip.querySelector<HTMLElement>('.mb')!
    dots.click()
    dots.click()
    await pause(1600)
    expect(tip.querySelector<HTMLElement>('.mm')!.hidden).toBe(true)
  })

  it('the letter’s paper is as deep as it says, in three even folds, and folded it fits in its envelope (the owner’s word on build 83)', async () => {
    const m = mount({ letter: LETTER_1_21_0, reread: true, keep: 'none' })
    expect(m.stage.querySelector<HTMLElement>('.post-flat')!.offsetHeight).toBe(3 * LETTER_1_21_0.third!)
    const panels = [...m.stage.querySelectorAll<HTMLElement>('.post-pn')]
    expect(panels.map((panel) => panel.offsetTop).sort((a, b) => a - b)).toEqual([0, 1, 2].map((k) => k * LETTER_1_21_0.third!))
    const shut = mount({ letter: LETTER_1_21_0, keep: 'none' })
    const letter = shut.stage.querySelector<HTMLElement>('.post-letter')!
    const foot = letter.offsetTop + 2 * LETTER_1_21_0.third!
    expect(foot).toBeLessThanOrEqual(196 + 190 - 6)
    // As the 1.20.0 letter's paper was: a letter that says no depth has the sketch's.
    expect(mount({ letter: ENVELOPE, reread: true, keep: 'none' }).stage.querySelector<HTMLElement>('.post-flat')!.offsetHeight).toBe(330)
  })

  it('with no motion: the plane’s count at once, and the first to-do already gone', async () => {
    const tracker = await card('tracker', 0)
    await vi.waitFor(() => expect(tracker.tip.querySelector('.tc')!.textContent).toBe('1'))
    expect(tracker.tip.querySelector<HTMLElement>('.tf')!.style.opacity).toBe('')
    tracker.m.player.destroy()
    tracker.m.stage.remove()
    mounted = mounted.filter((one) => one !== tracker.m)
    const todos = await card('todos', 0)
    await vi.waitFor(() => expect(todos.tip.querySelector('.dn')!.textContent).toBe('1 of 3 done'))
    expect(todos.tip.querySelectorAll('.dr')).toHaveLength(2)
    expect(parseFloat(todos.tip.querySelector<HTMLElement>('.db i')!.style.width)).toBeCloseTo(100 / 3, 2)
  })
})
