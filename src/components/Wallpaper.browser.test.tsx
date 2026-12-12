import { beforeAll, describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { installTrustedTypes } from '../lib/trustedTypes'
import { Wallpaper } from './Wallpaper'
import '../index.css'

// As the app's page is (lib/csp): text turns into HTML only through its
// policy, which refuses an element's innerHTML. Set for this file's page alone.
beforeAll(() => {
  const meta = document.createElement('meta')
  meta.httpEquiv = 'Content-Security-Policy'
  meta.content = "require-trusted-types-for 'script'"
  document.head.append(meta)
  installTrustedTypes()
})

describe('a wallpaper, on a page that guards its HTML as the app’s does', () => {
  it('is a page that refuses an element’s HTML', () => {
    expect(() => {
      document.createElement('div').innerHTML = '<b>words</b>'
    }).toThrow(/no HTML for/)
  })

  it('is drawn all the same', async () => {
    const { container } = render(
      <div style={{ position: 'relative', isolation: 'isolate', width: 400, height: 300 }}>
        <Wallpaper id="waves" />
      </div>,
    )
    await expect.poll(() => container.querySelector('.nib-wallpaper svg pattern')).toBeTruthy()
    // Drawn as SVG, sized by its box.
    expect(container.querySelector('.nib-wallpaper svg')!.namespaceURI).toBe('http://www.w3.org/2000/svg')
    expect(container.querySelector('.nib-wallpaper')!.getBoundingClientRect()).toMatchObject({ width: 400, height: 300 })
  })
})
