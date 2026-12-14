import { readJson, writeJson } from './jsonStorage'

/**
 * Whether this device has been asked what kind of writer its writer is
 * (components/WriterType): in the welcome, for a new one, or once in a sheet
 * of its own (components/WriterTypeSheet) for one from before Nib asked. Kept
 * on this device, as the switches are (lib/features).
 */
const KEY = 'nib-writer-type-asked'

export const writerTypeAsked = () => readJson<boolean>(KEY, false) === true
export const markWriterTypeAsked = () => writeJson(KEY, true)
