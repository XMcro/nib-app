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

/**
 * How many times the sheet has been closed unanswered. That twice, it isn't brought up again by itself, so the questions
 * after it have their turns: Settings → Features has it all (the owner's word, 14 December).
 */
const PUT_OFF_KEY = 'nib-writer-type-put-off'
export const PUT_OFF_TIMES = 2
const putOff = () => {
  const n = readJson<unknown>(PUT_OFF_KEY, 0)
  return typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : 0
}
export const putOffWriterType = () => writeJson(PUT_OFF_KEY, putOff() + 1)
/** Still to be brought up: neither answered nor closed unanswered twice. */
export const writerTypeDue = () => !writerTypeAsked() && putOff() < PUT_OFF_TIMES
