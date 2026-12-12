// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

/**
 * The check of the 29 November fixes: Nib's error screen takes the place of the whole app, the recording bar and
 * its Stop with it, and the app's recorder went on behind it with nothing on screen to say so or to stop it.
 */
const { stop } = vi.hoisted(() => ({ stop: vi.fn(async () => ({ id: 'rec-1', seconds: 12 })) }))
vi.mock('../lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/platform')>()), nativeApp: true }))
vi.mock('../lib/voiceNotes', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/voiceNotes')>()), recorder: { stop } }))
const { ErrorBoundary } = await import('./ErrorBoundary')

function Broken(): never {
  throw new RangeError('Invalid time value')
}

it('stops a voice note that’s recording when Nib can’t show the app, and keeps it', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  render(
    <ErrorBoundary save={async () => {}}>
      <Broken />
    </ErrorBoundary>,
  )
  expect(await screen.findByText('Nib couldn’t show this')).toBeTruthy()
  expect(stop).toHaveBeenCalledOnce()
})

it('is none the worse where nothing is recording', async () => {
  stop.mockClear()
  stop.mockRejectedValueOnce(new Error('Nothing is recording.'))
  vi.spyOn(console, 'error').mockImplementation(() => {})
  render(
    <ErrorBoundary save={async () => {}}>
      <Broken />
    </ErrorBoundary>,
  )
  expect(await screen.findByText('Nib couldn’t show this')).toBeTruthy()
  expect(stop).toHaveBeenCalledOnce()
})
