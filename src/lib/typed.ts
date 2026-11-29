import type { JSONContent } from '@tiptap/react'

/**
 * What the editor hands over as it is typed in: its words, to be written out
 * when they are wanted (a save, 400 ms on), not at every key. Written out at
 * every key, a long document cost a whole copy of itself per letter. Or, from
 * anywhere else, the words themselves.
 */
export type Typed = JSONContent | (() => JSONContent)

export const written = (typed: Typed): JSONContent => (typeof typed === 'function' ? typed() : typed)
