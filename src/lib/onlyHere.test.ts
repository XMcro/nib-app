// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { keptHere, onlyHereLine, onlyHereNotice, onlyHerePlus, onlyHereSaid, onlyHereTile, sayOnlyHereOnce, yoursHere } from './onlyHere'

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('where free notes are kept', () => {
  it('names the device in hand, and the two it isn’t', () => {
    expect(onlyHereLine('iPad')).toBe('Your notes are only on this iPad and its backups. Downloading a backup is free, below. Nib Plus keeps an encrypted copy off this iPad, and your iPhone and Mac in step.')
    expect(onlyHereTile('Mac')).toBe('Only on this Mac')
    expect(onlyHereNotice('Mac')).toBe('Your notes are only on this Mac and its backups. Downloading a backup is free, in Settings.')
    expect(onlyHerePlus('Mac')).toBe('Nib Plus keeps an encrypted copy of your library off this Mac, and puts it on your iPhone and iPad too.')
  })

  // The welcome's page about Nib (components/Welcome), copy draft §40.
  it('names it in the welcome too', () => {
    expect(yoursHere('iPad')).toBe('Yours, on this iPad')
    expect(keptHere('Mac')).toEqual({
      title: 'Kept on this Mac',
      line: 'Your notes are only on this Mac and its backups. Downloading a backup is free, any time, and so is Markdown export.',
    })
  })

  it('is said once on a device', () => {
    expect(onlyHereSaid()).toBe(false)
    sayOnlyHereOnce()
    expect(onlyHereSaid()).toBe(true)
  })

  it('is taken as said without storage, where it would come at every launch', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    expect(onlyHereSaid()).toBe(true)
  })
})
