import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { page } from 'vitest/browser'
import { cleanup, render, screen } from '@testing-library/react'
import '../index.css'

/** The popup on an iPhone or iPad, where the app icons to pick are shown. */

vi.mock('../lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/platform')>()), touchApp: true }))
const store = vi.hoisted(() => ({ products: vi.fn(async () => ({ products: [] })), purchase: vi.fn(), restore: vi.fn() }))
vi.mock('../lib/plus', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/plus')>()), store }))
const { UpgradeDialog } = await import('./UpgradeDialog')

afterEach(cleanup)

// The audit of 2026-11-29: five to a row of a 320-point phone, the icons' names ran into each other from 170% text.
it('leaves the app icons’ names the size they are, as the Home Screen does, whatever Larger Text is', async () => {
  await page.viewport(320, 568)
  // As lib/textSize sets it, for twice the default.
  document.documentElement.style.setProperty('-webkit-text-size-adjust', '200%')
  onTestFinished(() => void document.documentElement.style.removeProperty('-webkit-text-size-adjust'))
  render(<UpgradeDialog onEntitlement={() => {}} onClose={() => {}} />)
  const names = (await screen.findAllByText('Nib Plus', { selector: 'div' })).filter((name) => name.querySelector('img'))
  expect(names.length).toBeGreaterThan(0)
  for (const name of names) expect(getComputedStyle(name).webkitTextSizeAdjust).toBe('100%')
  // What's said over them still follows it.
  expect(getComputedStyle(screen.getAllByText('Pick your app icon')[0]).webkitTextSizeAdjust).toBe('200%')
})
