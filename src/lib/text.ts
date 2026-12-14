import type { JSONContent } from '@tiptap/react'
import { attachedName } from './attachment'

/** Node types that sit inside a line rather than starting one. */
const INLINE = new Set(['text', 'hardBreak', 'footnote', 'image', 'noteLink', 'mathInline'])

/**
 * A node's children. Bodies are checked on the way in (lib/image
 * `filterBodyImages`), but one stored before that, with text that wasn't a
 * string, threw here, and the list, and so the app, drew nothing.
 */
const children = (node: JSONContent): JSONContent[] =>
  Array.isArray(node.content) ? node.content.filter((child) => typeof child === 'object' && child !== null) : []

/** What a link to a note in the vault reads as, wherever it's read: the title it still holds is what the lock is for. */
export const LOCKED_LINK = 'A locked note'

/** The notes in the vault, in the library or the trash (lib/links keeps it). */
let inTheVault: ReadonlySet<string> = new Set()

export const isInVault = (id: string) => inTheVault.has(id)

/** A node's words, as the library, search and counts read them. */
export function nodeText(node: JSONContent): string {
  if (typeof node.text === 'string') return node.text
  // A link to another note reads as that note's title, or its own words (lib/links linkShown), as it shows.
  if (node.type === 'noteLink') return isInVault(String(node.attrs?.id ?? '')) ? LOCKED_LINK : String((typeof node.attrs?.shown === 'string' && node.attrs.shown.trim() && node.attrs.shown) || (node.attrs?.title ?? ''))
  // A footnote's text is deliberately *not* included. It is an aside carried in
  // an attribute, so folding it in here fused it onto the preceding word — a
  // note titled "A claim" listed itself as "A claimPevensie 1950" — and made
  // this count disagree with the one the editor shows for the same document.
  if (node.type === 'hardBreak') return '\n'
  const content = children(node)
  // Blocks nested inside a block — list items, quoted paragraphs — each start
  // their own line. Joining them with nothing ran the words together, so the
  // word count and title here disagreed with what the editor itself showed.
  const separator = content.some((child) => !INLINE.has(child.type ?? '')) ? '\n' : ''
  return content.map(nodeText).join(separator)
}

// Bodies are never changed in place, only replaced, so a body's text is worked
// out once: the library's cards, the links' titles and the day's word count
// all ask for it on every render, of every document. Worked out again only if
// which notes are locked changes, as a link to one reads differently then.
let known = new WeakMap<JSONContent, string>()
/** The same for its title, which an A-to-Z sort asks for at every comparison. */
let knownTitles = new WeakMap<JSONContent, string>()
/** And what a search looks in, folded (`fold`). */
let knownSearches = new WeakMap<JSONContent, string>()

export function setInVault(ids: ReadonlySet<string>) {
  if (ids.size === inTheVault.size && [...ids].every(isInVault)) return
  inTheVault = ids
  known = new WeakMap()
  knownTitles = new WeakMap()
  knownSearches = new WeakMap()
}

/** One line per block. Feeds the list title, the preview, and length counts. */
export function plainText(body: JSONContent): string {
  if (typeof body !== 'object' || body === null) return ''
  let text = known.get(body)
  if (text === undefined) known.set(body, (text = children(body).map(nodeText).join('\n')))
  return text
}

function footnotes(node: JSONContent, found: string[] = []): string[] {
  if (node.type === 'footnote') {
    const text = String(node.attrs?.text ?? '').trim()
    if (text) found.push(text)
  }
  for (const child of children(node)) footnotes(child, found)
  return found
}

/** The names of the files attached, in order. Like a footnote's wording, not prose: found by a search, and not counted as words, which the editor doesn't count either. */
function attached(node: JSONContent, found: string[] = []): string[] {
  if (node.type === 'attachment') found.push(attachedName(node))
  for (const child of children(node)) attached(child, found)
  return found
}

/**
 * Everything a search should match. Separate from `plainText` because a
 * footnote's wording is part of what was written and worth finding, but it is
 * not prose: folding it in there fused it onto the neighbouring word and made
 * the word count disagree with the editor's own.
 */
export function searchText(body: JSONContent): string {
  return [plainText(body), ...footnotes(body), ...attached(body)].join('\n')
}

/**
 * Text as the library's search reads it, what's typed and what's written
 * alike: in lower case, without accents, and with curly quotes as straight
 * ones, so cafe finds Café and don't finds don’t. Put together again after,
 * so a Korean syllable isn't found by a part of it.
 */
export function fold(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
}

/** `searchText` folded, worked out once a body. */
export function searchable(body: JSONContent): string {
  let text = knownSearches.get(body)
  if (text === undefined) knownSearches.set(body, (text = fold(searchText(body))))
  return text
}

/** What's typed in the library's search, as the words to find: every one of them, in any order. */
export const searchWords = (query: string): string[] => fold(query).split(/\s+/).filter(Boolean)

/** Where any of `words` (`searchWords`) is in `text`, as it's written: from and to, in order, those that touch as one. None if it isn't there. */
export function foundIn(text: string, words: string[]): [number, number][] {
  const folded = fold(text)
  if (!words.some((word) => folded.includes(word))) return []
  // Folded a letter at a time, to know which of the text's letters each folded one came from.
  let read = ''
  const from: number[] = []
  const to: number[] = []
  let at = 0
  for (const letter of text) {
    const as = fold(letter)
    for (let i = 0; i < as.length; i++) {
      from.push(at)
      to.push(at + letter.length)
    }
    read += as
    at += letter.length
  }
  const found: [number, number][] = []
  for (const word of words) {
    for (let i = read.indexOf(word); i !== -1; i = read.indexOf(word, i + word.length)) found.push([from[i], to[i + word.length - 1]])
  }
  found.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const joined: [number, number][] = []
  for (const [start, end] of found) {
    const last = joined.at(-1)
    if (last && start <= last[1]) last[1] = Math.max(last[1], end)
    else joined.push([start, end])
  }
  return joined
}

/** Letters either side of a match, about: cut at a space, so no word is broken. */
const AROUND = 40

/** What's before a match, as much as AROUND letters of it, said to go on before that (editor/bookFind, `passageOf`). */
export function lead(text: string): string {
  if (text.length <= AROUND) return text
  const cut = text.slice(-AROUND)
  const space = cut.indexOf(' ')
  return `…${space >= 0 && space < AROUND - 1 ? cut.slice(space + 1) : cut}`
}

/** What's after a match, as much as AROUND letters of it, said to go on after that (editor/bookFind). */
export function trail(text: string): string {
  if (text.length <= AROUND) return text
  const cut = text.slice(0, AROUND)
  const space = cut.lastIndexOf(' ')
  return `${space > 0 ? cut.slice(0, space) : cut}…`
}

/** The first line after the title: what Preview rows show under it. */
export function previewOf(body: JSONContent): string {
  const lines = plainText(body).split('\n').map((line) => line.trim()).filter(Boolean)
  return lines[1] ?? ''
}

/**
 * What a card shows under its title while the library's search has found it
 * (components/Library), in place of `previewOf`: the line after the title
 * it's first found on, from a little before, in pieces, the words searched
 * marked. None if it's found in the title alone, or only in a footnote or a
 * file's name, which the lines don't show.
 */
export function passageOf(body: JSONContent, query: string): { text: string; marked: boolean }[] | null {
  const words = searchWords(query)
  if (words.length === 0) return null
  // What a search looks in has the same lines, folded already: looked through first, as it's quicker.
  const lines = plainText(body).split('\n')
  const read = searchable(body).split('\n')
  let titled = false
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line) continue
    if (!titled) {
      titled = true
      continue
    }
    if (!words.some((word) => read[i].includes(word))) continue
    const found = foundIn(line, words)
    if (found.length === 0) continue
    const before = lead(line.slice(0, found[0][0]))
    const shift = before.length - found[0][0]
    const text = before + line.slice(found[0][0])
    const pieces: { text: string; marked: boolean }[] = []
    let at = 0
    for (const [from, to] of found) {
      if (from + shift > at) pieces.push({ text: text.slice(at, from + shift), marked: false })
      pieces.push({ text: text.slice(from + shift, to + shift), marked: true })
      at = to + shift
    }
    if (at < text.length) pieces.push({ text: text.slice(at), marked: false })
    return pieces
  }
  return null
}

export function titleOf(body: JSONContent): string {
  if (typeof body !== 'object' || body === null) return 'Untitled'
  let title = knownTitles.get(body)
  if (title === undefined) knownTitles.set(body, (title = plainText(body).split('\n').map((line) => line.trim()).find(Boolean) ?? attached(body)[0] ?? 'Untitled'))
  return title
}

/** The corkboard's (lib/manuscript, Nib Plus): a chapter's summary is one line, of at most this many characters. */
export const SUMMARY_MAX = 200

/** One line of at most SUMMARY_MAX characters: what a summary is kept as, from what's typed or arrives. Nothing left is none. */
export function oneLine(text: string): string | null {
  return [...text.replace(/\s+/g, ' ').trim()].slice(0, SUMMARY_MAX).join('').trim() || null
}
