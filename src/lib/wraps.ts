/**
 * Whether a file's lines were wrapped by an editor at a width, and where: told from its line ends alone. A `.txt`'s
 * lines are kept as they were typed, and only run on where this says a line ended because the next word wouldn't have
 * fitted: in plain text (`importApps`'s `textBody`) and in a `.txt` read as Markdown (`import`'s `markdownToHtml`).
 */

/** A line this long or longer may be one an editor wrapped at its width (`wrapWidth`); a list's or a poem's are shorter. */
const WRAP = 40
/** The fewest line ends that must agree on a width before lines are run together (`wrapWidth`). */
const WRAPS = 5
/**
 * A first word longer than this says nothing of a width: an address, a path, a row of figures, or a whole line of
 * writing that has no spaces between its words. Any line would have ended before it: counted, every line of Japanese
 * looked wrapped, and a list of links came in as one line (the break tests of the audit's fixes, 15 December). The
 * line before it keeps its end, which German pays for: 3 to 16 wraps in a hundred left a line break, as such words
 * are few or many in it. Set at 24 to spare it, a list of short links ran together, and notes in Thai and Japanese
 * (the fifth break test): it stays at 16.
 */
const LONG_WORD = 16
/**
 * A link or an address alone on its line, however short, was typed there, and so was the line over it:
 * `t.co/q7XbL2mN4e` under its title, `ann@gmail.com` under a name. A list of those ran together more often than in the
 * released code (the sixth break test). Alone, since "and/or" in a sentence is a word like another.
 */
const ADDRESS = /[@/]|^www\./i

/**
 * A line's end, as evidence of a wrap. `from` to `to`: the widths it would be a wrap at, its line's own length to one
 * short of the next line's first word fitting; no width at all (`to` under `from`) where that word is past LONG_WORD.
 * An end with no width counts for nothing in the telling (`wrapWidth`): only as the line under another (`wrapsAt`).
 * `typed`: never a wrap, whatever its widths. The next line is an ADDRESS alone, or it is set in further than this
 * one (the callers say so: a set-in paragraph's first line, a note under a task). It votes for the width as any end
 * of its widths does: left out of everything, a list of tasks with one address under the last was told a width where
 * it had not been, and ran together (the seventh break test). How it counts is `wrapWidth`'s to say.
 * `closes`: the line closes a sentence.
 * `flows`: a sentence goes on over it. The line doesn't close one, and the next begins with a small letter, or with a
 * letter of a writing that has no capitals: there the close alone tells, and without it a journal in Hebrew, a
 * sentence a line, came in as one line (the fourth break test of the audit's fixes, 15 December).
 */
export type End = { from: number; to: number; flows: boolean; closes: boolean; typed: false | 'address' | 'set in' }
// In any writing: a list of the marks of a few left a journal in Amharic running together (the fifth break test). The
// marks after the stop are any that close a bracket or a quote; German closes its quotes with the marks we open ours.
const CLOSES = /[\p{Sentence_Terminal}…][\p{Pe}\p{Pf}\p{Pi}"']*\s*$/u
export function endOf(row: string, next: string): End {
  const word = /^\s*(\S*)/.exec(next)![1]
  const closes = CLOSES.test(row)
  const typed = ADDRESS.test(word) && next.trim() === word && 'address'
  return { from: row.length, to: word.length > LONG_WORD ? -1 : row.length + word.length, flows: /^[\p{Ll}\p{Lo}]/u.test(word) && !closes, closes, typed }
}
/** Whether a line's end would be a wrap at a width, going by its line's length and the next word's alone. */
const fitsAt = ({ from, to }: End, width: number) => from <= width && width <= to
/** Whether the line under an end goes on as wrapped words do. `after` is that line's own end, where it has one. */
const goesOn = (width: number, after?: End | null) => !(after && after.from * 2 < width && !after.closes)
/**
 * Whether a line's end is a wrap at a width: it fits the width (`fitsAt`), wasn't `typed`, and the line under it isn't
 * a short one with more under it. `after` is the end of the line under it, where it has one: more lines of the same
 * paragraph. Wrapped words go on to the width again, or their paragraph ends; a short line with more under it, and no
 * sentence closed, was typed short, and so was the line over it. Without this a list of titles, each with
 * a file's name or a word under it, ran together in a file in three, in the released code one in ten (found measuring
 * the sixth break test's fixes).
 */
export const wrapsAt = (end: End, width: number, after?: End | null) => fitsAt(end, width) && !end.typed && goesOn(width, after)
/**
 * The width an editor wrapped lines at, told from their ends, or 0 where they end as they were typed. The ends come
 * in the file's order, an empty place wherever two lines aren't of one paragraph (`wrapsAt`'s `after`). It is the width
 * most ends of lines of WRAP letters or more would be wraps at, where all of this holds of those ends:
 *
 * - There are WRAPS of them or more. One line's end is always a wrap at its own length, and two or three lines of a
 *   like length come by chance: asked for less, two typed lines ran together more often than not.
 * - They are three in four of the ends that count: those of lines half the width long or more, with a width to
 *   them. A shorter line, an address's or a list's, is as short in wrapped words as in typed ones, and isn't run on.
 *   A `typed` end that would else be a wrap counts neither way: for, and tasks with an address under the last ran
 *   together; against, and wrapped paragraphs over a list of titles and their links kept every line break. For an
 *   address's that is wherever it fits the width, the short line under it being the address. For a set-in line's
 *   the line under is asked of as of any: a short note set in under a task is a short line with more under it, and
 *   its end counts against, or one such note under nine tasks was enough for the rest to run together (the eighth).
 * - Their lines are of three lengths or more: a wrapped edge is ragged, and a table's rows are of one length.
 * - One in three or more `flows`: a wrap falls inside a sentence, and lines typed one by one begin with a capital, a
 *   figure or a mark, or follow a full stop. Without it a week's plans, a line a day and each a little under one length, came in as one line.
 *
 * The first two are asked of the ends that are wraps (`wrapsAt`), and the third of their lines. The last is one in
 * three of every end that fits the width, a wrap or not: an end that fits and isn't a wrap, a title's over the word
 * under it, is a typed line's, and says the others may be. Asked of the wraps alone, a day's name under one task of
 * nine was enough for the rest to run together (the seventh break test). So a file is told a width only where it
 * would be with every end of a line of WRAP letters or more that fits taken for a wrap, as it was before `typed` and
 * `after` (the fifth break test's rule): those two only ever leave more lines as they were typed. That holds only
 * while the one end left out of the count is one that was a wrap then: a `typed` end of a shorter line never was, and
 * left out too, tasks a little under WRAP letters with addresses under two of them ran together (the eighth).
 *
 * Each was added for files that ran together without it (the break tests of the audit's fixes, 15 December). Where it
 * errs it leaves wrapped words their line breaks, to take out by hand; the other way a writer's lines are lost.
 */
export function wrapWidth(ends: (End | null)[]): number {
  const all = ends.filter((end) => end !== null)
  const voting = all.filter(({ from, to }) => from >= WRAP && to >= from)
  const edges = voting.flatMap(({ from, to }) => [[from, 1], [to + 1, -1]])
  edges.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  let [now, most, width] = [0, 0, 0]
  for (const [at, step] of edges) if ((now += step) > most) [most, width] = [now, at]
  const wraps = ends.filter((end, i) => end !== null && end.from >= WRAP && wrapsAt(end, width, ends[i + 1])) as End[]
  const of = ends.filter((end, i) => end !== null && end.to >= end.from && end.from * 2 >= width && !(end.typed && end.from >= WRAP && fitsAt(end, width) && (end.typed === 'address' || goesOn(width, ends[i + 1])))).length
  const fits = all.filter((end) => end.from >= WRAP && fitsAt(end, width)).length
  const told = wraps.length >= WRAPS && wraps.length * 4 >= of * 3 && new Set(wraps.map(({ from }) => from)).size >= 3 && wraps.filter(({ flows }) => flows).length * 3 >= fits
  return told ? width : 0
}
