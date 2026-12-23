import { readJson, writeJson } from './jsonStorage'

/**
 * A device with nothing on it has joined a sync (components/SyncPanel): its library is on its way, and what it was
 * made with is to be switched on as it comes (lib/madeWith). Forgotten as soon as that's no longer so: sync turned off
 * (sync/index), or anything of the device's own: writing, an import or a backup put back (db/items), a switch changed
 * (lib/features). After that the switches here are the writer's (the break attempt of 14 December). Not when the join's
 * Nib Plus lapses: paid for again, the library still comes (the owner's word, 14 December).
 */
const KEY = 'nib-features-arriving'

export const expectLibrary = () => writeJson(KEY, true)

export const libraryExpected = () => readJson<boolean>(KEY, false) === true

export function forgetLibrary() {
  if (libraryExpected()) writeJson(KEY, false)
}
