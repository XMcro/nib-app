// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/**
 * Backup to a folder, as the app tells of it: a due backup that didn't happen, and backups stopped as Plus ended.
 * Both went unsaid (the audit of 2026-11-29). Its own file because the mocks below are module-wide: it's the app,
 * the folder's backups are stood in for (lib/backupFolder.test has them), and Plus is on or off as a test says.
 */

vi.mock('./editor/Editor', () => ({ Editor: () => <textarea data-testid="editor" /> }))
vi.mock('./lib/platform', async (importOriginal) => ({ ...(await importOriginal<typeof import('./lib/platform')>()), nativeApp: true, macApp: true, touchApp: false }))

const held = vi.hoisted(() => ({ plus: false, failed: false, stopped: false }))
vi.mock('./lib/plus', async (importOriginal) => {
  const real = await importOriginal<typeof import('./lib/plus')>()
  return {
    ...real,
    usePlus: (): ReturnType<typeof real.usePlus> => {
      const [entitlement, set] = real.usePlus()
      return [held.plus ? { ...entitlement, active: true } : { active: false }, set, true]
    },
  }
})
vi.mock('./lib/backupFolder', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./lib/backupFolder')>()),
  dueBackupFailed: async () => held.failed,
  backupsStopped: async () => held.stopped,
  folderPlugin: { folder: async () => ({ name: 'Backups' }), choose: async () => ({}), read: async () => ({}), write: async () => ({}), forget: async () => {} },
}))

const { App } = await import('./App')
const { db } = await import('./db/db')

beforeEach(async () => {
  await db.items.clear()
  localStorage.clear()
  localStorage.setItem('nib-device-asked', '1')
  localStorage.setItem('nib-writer-type-asked', 'true') // and what kind of writer (components/WriterTypeSheet)
  Object.assign(held, { plus: false, failed: false, stopped: false })
})

afterEach(cleanup)

describe('backups to a folder', () => {
  it('says when today’s didn’t happen, with the way to see why', async () => {
    Object.assign(held, { plus: true, failed: true })
    const user = userEvent.setup()
    render(<App />)
    expect(await screen.findByText('Today’s backup to your folder didn’t happen.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'See why' }))
    expect(await screen.findByText('Writing to Backups')).toBeTruthy()
  })

  it('says nothing when it happened, or was said already', async () => {
    held.plus = true
    render(<App />)
    await screen.findAllByRole('button', { name: /New note/ })
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(screen.queryByText(/backup to your folder/)).toBeNull()
  })

  it('says once that they’ve stopped, as Plus has ended', async () => {
    held.stopped = true
    render(<App />)
    expect(await screen.findByText('Nib Plus has ended, so backups to your folder have stopped. What’s in the folder stays.')).toBeTruthy()
  })
})
