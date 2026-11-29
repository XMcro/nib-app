import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { Editor } from '@tiptap/core'
import { nibExtensions } from './extensions'
import { OutlineRail } from './OutlineRail'

/** In the app on an iPhone or an iPad, which is which read as the rail is drawn. */
const device = vi.hoisted(() => ({ kind: 'iphone' as 'iphone' | 'ipad' }))
vi.mock('../lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/platform')>()), nativeApp: true, touchApp: true, deviceKind: () => device.kind }))

let editor: Editor | undefined
afterEach(() => {
  cleanup()
  editor?.destroy()
  document.body.replaceChildren()
})

function mount() {
  const scroller = document.body.appendChild(document.createElement('div'))
  scroller.setAttribute('data-scroll', '')
  editor = new Editor({ element: scroller.appendChild(document.createElement('div')), extensions: nibExtensions(true), content: '<h1>One</h1><p>a</p><h2>Two</h2>' })
  render(<OutlineRail editor={editor} />)
}

describe('the outline rail in the app', () => {
  it('isn’t made at all on an iPhone, beside whose text there’s never room for it', () => {
    device.kind = 'iphone'
    mount()
    expect(document.querySelector('.nib-rail')).toBeNull()
  })

  it('is on an iPad, where a wide enough window has room', () => {
    device.kind = 'ipad'
    mount()
    expect([...document.querySelectorAll('.nib-rail button')].map((entry) => entry.textContent)).toEqual(['One', 'Two'])
  })
})
