import { beforeEach, describe, expect, it, vi } from 'vitest'

// The Mac app: a file is saved with the Save dialog (ios/App/App/NibSavePlugin.swift), not shared.
const saver = vi.hoisted(() => ({ save: vi.fn() }))
vi.mock('@capacitor/core', async (importOriginal) => ({ ...(await importOriginal<typeof import('@capacitor/core')>()), registerPlugin: () => saver }))
// And the iPhone and iPad app, where it goes to the share sheet.
const device = vi.hoisted(() => ({ mac: true, share: vi.fn() }))
vi.mock('./platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./platform')>()),
  get macApp() {
    return device.mac
  },
}))
vi.mock('@capacitor/share', () => ({ Share: { share: device.share } }))

const { SaveRefused, share } = await import('./download')

beforeEach(() => {
  saver.save.mockReset()
  device.share.mockReset()
  device.mac = true
})

describe('saving on the Mac', () => {
  it('saves, or lets the writer cancel, without complaint; and says which (for "Sending it somewhere?", fileActions)', async () => {
    saver.save.mockResolvedValueOnce({ saved: true }).mockResolvedValueOnce({ saved: false })
    await expect(share('file:///exports/nib-backup.json')).resolves.toBe(true)
    await expect(share('file:///exports/nib-backup.json')).resolves.toBe(false)
  })

  // Seen on a Mac, 2026-11-12: with the Desktop in iCloud Drive, macOS wouldn't let Nib write its backup there.
  it('tells a folder that wouldn’t take the file from anything else going wrong', async () => {
    saver.save.mockRejectedValueOnce(Object.assign(new Error('Operation not permitted'), { code: 'refused' }))
    await expect(share('file:///exports/nib-backup.json')).rejects.toBeInstanceOf(SaveRefused)
    saver.save.mockRejectedValueOnce(new Error('Already saving.'))
    await expect(share('file:///exports/nib-backup.json')).rejects.not.toBeInstanceOf(SaveRefused)
  })
})

describe('the share sheet on an iPhone or iPad', () => {
  it('hands the file over, or lets the writer dismiss it without complaint; and says which', async () => {
    device.mac = false
    device.share.mockResolvedValueOnce({ activityType: 'com.apple.DocumentManagerUICore.SaveToFiles' }).mockRejectedValueOnce(new Error('Share canceled'))
    await expect(share('file:///exports/Weather.md')).resolves.toBe(true)
    await expect(share('file:///exports/Weather.md')).resolves.toBe(false)
    device.share.mockRejectedValueOnce(new Error('Can’t share while sharing is in progress'))
    await expect(share('file:///exports/Weather.md')).rejects.toThrow('in progress')
  })
})
