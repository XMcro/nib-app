// @vitest-environment jsdom
import { beforeEach, expect, it } from 'vitest'
import { markWriterTypeAsked, PUT_OFF_TIMES, putOffWriterType, writerTypeDue } from './writerTypeAsked'

beforeEach(() => localStorage.clear())

// The owner's word, 14 December: closed unanswered twice, "How do you write?" isn't brought up again by itself, and the
// questions after it have their turns. Settings → Features has it all the same.
it('is due till it’s answered, or closed unanswered twice', () => {
  expect(PUT_OFF_TIMES).toBe(2)
  expect(writerTypeDue()).toBe(true)
  putOffWriterType()
  expect(writerTypeDue()).toBe(true)
  putOffWriterType()
  expect(writerTypeDue()).toBe(false)
  expect(localStorage.getItem('nib-writer-type-asked')).toBeNull()
})

it('isn’t due once answered', () => {
  markWriterTypeAsked()
  expect(writerTypeDue()).toBe(false)
})

it('takes a damaged count as none', () => {
  localStorage.setItem('nib-writer-type-put-off', '"two"')
  expect(writerTypeDue()).toBe(true)
})
