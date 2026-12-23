/**
 * A taste of something of Nib Plus's, had without it: Read aloud reads one
 * paragraph (lib/readAloud's `tasteOf`), focus sounds play for a minute (the style check's is its first
 * few underlines, App's STYLE_TASTE, which needs no keeping). One of each
 * until Nib is closed, as a look tried on stays that long (lib/trying), so
 * it's kept here and nowhere else: asked for again, it's Nib Plus that is
 * asked for, as before (the owner's word, 16 December 2026).
 */
export type Taste = 'aloud' | 'sounds'

const had = new Set<Taste>()

export const tasted = (taste: Taste) => had.has(taste)
export const taste = (taste: Taste) => void had.add(taste)

/** How long focus sounds play, in all, as a taste. */
export const SOUNDS_TASTE_MS = 60_000

export const ALOUD_TASTED = 'That was a taste of Read aloud. With Nib Plus, it reads on to the end.'
export const SOUNDS_TASTED = 'That was a minute of focus sounds. With Nib Plus they play for as long as you write.'

/** For tests: nothing tasted yet, as at a launch. */
export const forgetTastes = () => had.clear()
