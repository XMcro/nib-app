import { useEffect, useState } from 'react'
import * as items from '../db/items'
import type { useFirsts } from '../lib/firsts'
import { latestLetter, markRead } from '../lib/letters'
import { askedAboutDevices, markAskedAboutDevices } from '../lib/newDevice'
import { nativeApp } from '../lib/platform'
import type { Sync } from '../sync'
import { Welcome } from './Welcome'

/** The welcome on a new device (Welcome), not Plus's (PlusWelcome): who is welcomed, and what each way out of it does. */
export function useWelcome({ sync, firsts, importFiles, write, openSync }: {
  sync: Pick<Sync, 'known' | 'code'>
  firsts: ReturnType<typeof useFirsts>
  importFiles: (files: File[]) => unknown
  /** A new note, to begin writing. */
  write: () => void
  /** Sync's settings, to give a code from another device. */
  openSync: () => void
}) {
  const [greeting, setGreeting] = useState(false)

  // Welcomed once, on a device that opens to an empty library with sync off:
  // someone new, or someone with Nib elsewhere, who is asked about that there.
  // A device with writing on it already never needed welcoming.
  useEffect(() => {
    if (!nativeApp || !sync.known || sync.code !== null || askedAboutDevices()) return
    let live = true
    void items.listAll().then((all) => {
      if (!live) return
      if (all.length) markAskedAboutDevices()
      else setGreeting(true)
    })
    return () => {
      live = false
    }
  }, [sync.known, sync.code])

  function endWelcome() {
    markAskedAboutDevices()
    // New here, so this version's letter isn't news: it doesn't wait in the mailbox (lib/letters).
    markRead(latestLetter().version)
    setGreeting(false)
  }

  return {
    greeting,
    sheet: greeting && (
      <Welcome
        onStart={() => {
          endWelcome()
          firsts.start()
          write()
        }}
        onSync={() => {
          endWelcome()
          // Straight to the code, with Plus or without: one subscription covers a writer's devices, and the library
          // the code is for is the one that's paid for (components/SyncPanel).
          openSync()
        }}
        onImport={(files) => {
          endWelcome()
          firsts.start()
          void importFiles(files)
        }}
        onClose={() => {
          endWelcome()
          firsts.start()
        }}
      />
    ),
  }
}
