import { marked, type Token } from 'marked'
import { endOf, wrapWidth, wrapsAt, type End } from './wraps'
import { generateJSON } from '@tiptap/html'
import type { JSONContent } from '@tiptap/react'
import type { Kind } from '../db/db'
import { nibExtensions } from '../editor/extensions'
import { withoutDefaultAlignment } from './alignment'
import { asCalloutKind, type CalloutKind } from './callouts'
import { allowedImageSrc, filterBodyImages } from './image'
import { looksLikeMath } from './math'
import { isTime } from './time'

/** `createdAt`, for one entry of a Nib export: the day its date line says. */
export type Incoming = { kind: Kind; markdown: string; createdAt?: number }

// Dated, so a user's own note titled "# Nib export format notes" is imported
// as the ordinary document it is rather than unpacked as an export. No `g`
// flag: this is reused across calls and `lastIndex` would make it stateful.
const EXPORT_HEADER = /^# Nib export — \d{4}-\d{2}-\d{2}/
// How every entry of an export starts (lib/export): its title, then its date. A section's heading and the rule
// between two entries are those only before one: a page with a "Notes" heading of its own, or code with a rule
// in it, came back as two documents otherwise.
const ENTRY_START = '###[^\\n]*\\n\\n\\*\\d{4}-\\d{2}-\\d{2}\\*(?:\\n|$)'
const SECTION = new RegExp(`\\n## (Notes|Pages)\\n(?=\\n${ENTRY_START})`)
const ENTRY_RULE = new RegExp(`\\n\\n---\\n\\n(?=${ENTRY_START})`)

/**
 * Drops the `### Title` and `*date*` lines an export adds back on, and keeps
 * the date: the day the document was made, as noon of it in UTC, where the
 * export wrote it, so it's that day wherever the file is read.
 */
function readEntry(entry: string): { markdown: string; createdAt?: number } {
  // Trim first: the section split leaves a leading newline, which would stop
  // the ^ anchors below from matching.
  const headed = entry.trim().replace(/^###\s+.*\n+/, '')
  const day = /^\*(\d{4})-(\d{2})-(\d{2})\*\n+/.exec(headed)
  const createdAt = day ? Date.UTC(Number(day[1]), Number(day[2]) - 1, Number(day[3]), 12) : NaN
  return { markdown: headed.slice(day?.[0].length ?? 0).trim(), ...(isTime(createdAt) && { createdAt }) }
}

/** True for a file Nib's own export wrote, which holds many documents. */
export function isNibExport(markdown: string): boolean {
  return EXPORT_HEADER.test(markdown.trim())
}

/**
 * One file is normally one document. A Nib export is the exception: it is
 * unpacked back into the notes and pages it came from, so export/import
 * round-trips instead of collapsing into a single giant note.
 */
export function parseImport(markdown: string, fallbackKind: Kind): Incoming[] {
  const text = markdown.trim()
  if (!text) return []

  if (!isNibExport(text)) {
    return [{ kind: fallbackKind, markdown: text }]
  }

  const incoming: Incoming[] = []
  // Everything after a `## Notes` / `## Pages` heading belongs to that kind.
  const sections = text.split(SECTION)
  for (let i = 1; i < sections.length; i += 2) {
    const kind: Kind = sections[i] === 'Pages' ? 'page' : 'note'
    for (const entry of sections[i + 1].split(ENTRY_RULE)) {
      const read = readEntry(entry)
      if (read.markdown) incoming.push({ kind, ...read })
    }
  }
  // An export whose section headings were edited away unpacks to nothing.
  // Importing the file as one document keeps the text, where returning an
  // empty list would look identical to not having imported at all.
  return incoming.length ? incoming : [{ kind: fallbackKind, markdown: text }]
}

/**
 * Obsidian's kinds of callout that Nib has no kind for, and its other words for the ones it has, as the nearest of Nib's eight.
 * Its `important` and `caution` are Nib's own kinds, and stay those. A Map: a callout named `constructor` is no kind.
 */
const OBSIDIAN_CALLOUTS = new Map<string, CalloutKind>([
  ['abstract', 'note'],
  ['summary', 'note'],
  ['tldr', 'note'],
  ['example', 'note'],
  ['todo', 'info'],
  ['hint', 'tip'],
  ['check', 'success'],
  ['done', 'success'],
  ['help', 'question'],
  ['faq', 'question'],
  ['attention', 'warning'],
  ['failure', 'caution'],
  ['fail', 'caution'],
  ['missing', 'caution'],
  ['danger', 'caution'],
  ['error', 'caution'],
  ['bug', 'caution'],
])
/** Obsidian's callout that is a quotation: it stays one, without its marker. */
const OBSIDIAN_QUOTES = new Set(['quote', 'cite'])

/**
 * Two places where marked's HTML and Nib's schema disagree, and the schema
 * would silently drop what it does not recognise.
 *
 * marked emits GFM checkboxes as a plain `<li><input type=checkbox>`, which
 * TipTap reads as an ordinary bullet and discards; TaskItem matches on
 * `data-type`, so the markup is rewritten into the shape it expects. And an
 * image Nib will not store is turned back into visible text rather than
 * vanishing.
 */
function reshapeForSchema(html: string): string {
  const parsed = new DOMParser().parseFromString(html, 'text/html')
  for (const input of parsed.querySelectorAll('li > input[type="checkbox"]')) {
    const item = input.parentElement
    const list = item?.parentElement
    if (!item || list?.tagName !== 'UL') continue
    list.setAttribute('data-type', 'taskList')
    item.setAttribute('data-type', 'taskItem')
    item.setAttribute('data-checked', input.hasAttribute('checked') ? 'true' : 'false')
    input.remove()
  }

  // GitHub's and Obsidian's `> [!NOTE]` is a quotation to marked. A word in the square brackets that neither has stays one, as written.
  for (const quote of parsed.querySelectorAll('blockquote')) {
    const first = quote.firstElementChild
    const words = first?.tagName === 'P' ? first.firstChild : null
    const alert = words?.nodeType === Node.TEXT_NODE ? /^\[!(\w+)\]([+-]?)[ \t]*(.*)(\n?)\s*/.exec(words.textContent ?? '') : null
    const word = alert?.[1].toLowerCase() ?? ''
    const kind = asCalloutKind(word) ?? OBSIDIAN_CALLOUTS.get(word)
    if (!words || !alert || !(kind || OBSIDIAN_QUOTES.has(word))) continue
    const rest = words.textContent!.slice(alert[0].length)
    const title = alert[3].trim()
    // Obsidian's title for the box, written after the marker with the box's words under it: a line of its own, the one a folded box shows.
    if (title && alert[4]) {
      const line = parsed.createElement('p')
      line.textContent = title
      first!.before(line)
      words.textContent = rest
    } else words.textContent = alert[3] + rest
    if (!first!.textContent) first!.remove()
    if (!kind) continue
    const box = parsed.createElement('div')
    box.dataset.callout = kind
    if (alert[2] === '-') box.toggleAttribute('data-collapsed', true)
    box.append(...quote.childNodes)
    quote.replaceWith(box)
  }

  // An image Nib will not store — a file path, a remote URL — would otherwise
  // be dropped by the schema without a trace. Put the reference back as visible
  // text so the writer can see what was there and go and find it.
  for (const image of parsed.querySelectorAll('img')) {
    const src = image.getAttribute('src') ?? ''
    if (allowedImageSrc(src)) continue
    image.replaceWith(
      parsed.createTextNode(`![${image.getAttribute('alt') ?? ''}](${src})`),
    )
  }

  // The schema has no rule: a scene break written as one (`***`, `* * *`, `---`, an `<hr>`) is Nib's own, a line of three stars (lib/manuscript SCENE_BREAK).
  // One before all the words or after them all breaks nothing, and goes, so a note doesn't open with one, its title `***`.
  const walker = parsed.createTreeWalker(parsed.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT)
  const marks: Node[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeName === 'HR' || node.nodeName === 'IMG' || (node.nodeType === Node.TEXT_NODE && node.textContent!.trim())) marks.push(node)
  }
  const first = marks.findIndex((node) => node.nodeName !== 'HR')
  const last = marks.findLastIndex((node) => node.nodeName !== 'HR')
  for (const [i, rule] of marks.entries()) {
    if (!(rule instanceof Element) || rule.nodeName !== 'HR') continue
    if (first < 0 || i < first || i > last) rule.remove()
    else rule.replaceWith(Object.assign(parsed.createElement('p'), { textContent: '***' }))
  }
  return parsed.body.innerHTML
}

/** A formula's LaTeX, as text, for the span or div editor/Math reads one back from. */
const texAsText = (tex: string) => tex.replace(/[&<>]/g, (char) => `&#${char.charCodeAt(0)};`)

/**
 * Whether the Markdown being read has a dollar in it at all. marked asks at
 * every step of a paragraph where the next formula might start, and looking
 * through the rest of the text each time made a long paragraph's reading grow
 * with the square of its length. Most writing has none, and isn't looked through.
 */
let dollars = false

// A formula as Pandoc, Obsidian and GitHub write one, and as Nib does (lib/markdown): `$…$` in a
// line, `$$…$$` on lines of its own. Read before anything else in it, so its `_` and `*` aren't
// taken for emphasis; and never in code, which is read first.
marked.use({
  extensions: [
    {
      name: 'mathBlock',
      level: 'block',
      start: (src: string) => (dollars ? /^\$\$/m.exec(src)?.index : undefined),
      // No empty line inside it: LaTeX allows none there, and two stray pairs of dollars far apart aren't a formula.
      tokenizer(src: string) {
        const match = /^\$\$[ \t]*\n?((?:(?!\n[ \t]*\n)[^$])+?)\n?[ \t]*\$\$[ \t]*(?:\n+|$)/.exec(src)
        return match && match[1].trim() ? { type: 'mathBlock', raw: match[0], tex: match[1].trim() } : undefined
      },
      renderer: (token) => `<div data-math>${texAsText(String(token.tex))}</div>\n`,
    },
    {
      name: 'mathInline',
      level: 'inline',
      // Where one could open: a dollar after a space or a bracket. One in a word (US$5) is a dollar.
      // The first character of what marked hands over follows one it doesn't show, so a dollar there is tried.
      start(src: string) {
        if (!dollars) return undefined
        for (let at = src.indexOf('$'); at >= 0; at = src.indexOf('$', at + 1)) {
          if (at === 0 || /[\s(]/.test(src[at - 1])) return at
        }
        return undefined
      },
      // No space inside either dollar, no digit after the second, and more than a price between them (lib/math).
      tokenizer(src: string) {
        const match = /^\$([^\s$](?:[^$\n]*[^\s$])?)\$(?!\d)/.exec(src)
        return match && looksLikeMath(match[1]) ? { type: 'mathInline', raw: match[0], tex: match[1] } : undefined
      },
      renderer: (token) => `<span data-math>${texAsText(String(token.tex))}</span>`,
    },
  ],
})

/** How a line's end inside a paragraph is read: a space (false), a line break (true), or a line break unless an editor's wrap put it there. */
export type Breaks = boolean | 'unwrapped'

/**
 * Markdown as HTML, read the same way wherever Markdown comes in. With
 * `breaks`, a line's end is a line break, as Obsidian, Joplin and Simplenote
 * show one, rather than a space. 'unwrapped' for a `.txt`, whose lines are as
 * its writer typed them unless an editor wrapped them at a width (`unwrap`).
 */
export function markdownToHtml(markdown: string, breaks: Breaks = false): string {
  dollars = markdown.includes('$')
  const options = { ...marked.defaults, async: false, gfm: true, breaks: !!breaks }
  if (breaks !== 'unwrapped') return marked.parse(tame(markdown), options) as string
  const tokens = marked.lexer(tame(markdown), options)
  unwrap(tokens)
  return marked.parser(tokens, options) as string
}

/** Where a line break stands among what marked read: `at` in `within`. */
type Spot = { within: Token[]; at: number }
const lineEndsIn = (text: string) => text.split('\n').length - 1
/**
 * A place for each line end in a run of words as marked read it, in order: where its line break stands, or nothing
 * for one that isn't a break of its own. Those are inside code, or in what a link has after its words, an address, a
 * title or a name: left uncounted, the paragraph around such a link kept every wrap (the fifth break test of the
 * audit's fixes, 15 December).
 */
function lineEnds(tokens: Token[], spots: (Spot | null)[] = []): (Spot | null)[] {
  tokens.forEach((token, at) => {
    if (token.type === 'br') return spots.push({ within: tokens, at })
    const before = spots.length
    if ('tokens' in token && token.tokens) lineEnds(token.tokens, spots)
    for (let left = lineEndsIn(token.raw) - (spots.length - before); left > 0; left--) spots.push(null)
  })
  return spots
}

/**
 * Runs on the lines an editor wrapped at a width (`wrapWidth`), in what marked read with every line's end a line
 * break: the breaks that are wraps at that width become spaces.
 *
 * Only inside the runs of words marked itself found, a paragraph's or a list item's, in a quote or out of one. So
 * what a line is, a table's row, code, a heading, a list's next item, is marked's to say and stays as read. Done
 * before, by writing the lines out joined for marked to read, a table lost a row, two lines of code became one and a
 * quote's list lost an item (the fourth break test of the audit's fixes, 15 December).
 *
 * Each line is measured as it stands in the file, its marks before it and all: found again among the lines of the
 * block marked took it from, as the lines that end with the run's own, one under another. Measured by adding a
 * quote's two letters and an item's mark to what marked kept, a task's box went uncounted, and a line too long to be
 * a wrap was run on (the fifth break test).
 *
 * Everything with words of its own is looked for, a run of one line, a heading and code too, from where the last
 * ended: passed over, a line said twice in a block was measured as the first of the two. In the looking any run of spaces and tabs is one space, since marked
 * makes its own spaces of them in a list; in the measure a tab is four, as an editor whose tab is eight wide didn't
 * count it, and a list set in by its tabs keeps a wrap in five. What has no words of its own to look for, a table,
 * a rule, a link's definition, empty lines, is passed by its count of lines. A run that isn't found is left as read,
 * and the next looked for from the same place.
 *
 * The looking for one run passes PASSED lines and no more: between two runs lie only the lines of runs that weren't
 * found. So lines all alike are read in a moment (seven seconds for 60,000, the sixth break test), and a run that
 * isn't found costs the ones after it nothing until fifty lines of them come together: with one count of lines read
 * for the whole block, forty headings that weren't found (`## Part 3 ##`, whose words stop before the marks that
 * close it) used it up, and the paragraphs after them kept their wraps (the seventh). With the empty lines not
 * passed, fifty-two of them in a quote hid the paragraphs under them (the eighth).
 *
 * A paragraph's line set in further than the one over it isn't run on into, as in plain text (`textBody`): only in a
 * paragraph that is a block of its own, where the lines' own spaces are all that is before their words.
 */
const PASSED = 50
const flat = (text: string) => text.replace(/\s+/g, ' ').trim()
function unwrap(tokens: Token[]) {
  const runs: { ends: (End | null)[]; spots: (Spot | null)[] }[] = []
  for (const block of tokens) {
    const lines = block.raw.replace(/\t/g, '    ').split('\n').map((line) => line.trimEnd())
    const flats = lines.map(flat)
    let at = 0
    const read = (tokens: Token[]) => {
      for (const token of tokens) {
        if (token.type === 'blockquote') read(token.tokens ?? [])
        else if (token.type === 'list') for (const item of token.items as { tokens: Token[] }[]) read(item.tokens)
        // Empty lines begin with the end of the line over them, which is that line's and already passed.
        else if (!('text' in token) || typeof token.text !== 'string') at += Math.max(0, lineEndsIn(token.raw) - (token.type === 'space' ? 1 : 0))
        else {
          // Without the line ends marked leaves after code and HTML in a quote: counted as a line of the run, and one
          // that any line ends with, the paragraph under it was begun a line late and not found (the seventh break test).
          const rows = token.text.trimEnd().split('\n')
          const ends = rows.map(flat)
          let from = at
          while (from - at <= PASSED && from + rows.length <= lines.length && !ends.every((end, i) => flats[from + i].endsWith(end))) from++
          if (from - at > PASSED || from + rows.length > lines.length) continue
          at = from + rows.length
          if ((token.type !== 'paragraph' && token.type !== 'text') || !token.tokens) continue
          const spots = lineEnds(token.tokens)
          // Not where marked's breaks and the lines don't tally, which nothing known does: left as read.
          if (spots.length !== rows.length - 1) continue
          // Nor past a line break its writer put in, two spaces or a backslash: that end has no width, and tells only
          // that the line it is under isn't its paragraph's last (`wrapsAt`). Left out, a name under "write to me at",
          // the street under it by such a break, ran on as a paragraph's last line may (the seventh break test).
          const setIn = (i: number) => lines[from + i].length - lines[from + i].trimStart().length
          runs.push({ spots, ends: spots.map((_, i) => ({ ...endOf(lines[from + i], rows[i + 1]), ...(/(?: {2}|\\)$/.test(rows[i]) ? { to: -1 } : {}), ...(token === block && setIn(i + 1) > setIn(i) ? { typed: 'set in' as const } : {}) })) })
        }
      }
    }
    read([block])
  }
  const width = wrapWidth(runs.flatMap(({ ends }) => [...ends, null]))
  if (!width) return
  for (const { ends, spots } of runs) {
    ends.forEach((end, i) => {
      const spot = spots[i]
      if (end && spot && wrapsAt(end, width, ends[i + 1])) spot.within[spot.at] = { type: 'text', raw: ' ', text: ' ', escaped: false }
    })
  }
}

/** More `*`, `_`, `~` and `[` than any paragraph of writing has. */
const MAX_MARKS = 1000
/** What marked takes the square of a paragraph's count of: emphasis, strikethrough (one `~` will do), and link openers. */
const MARKS = /[*_~[]/g
/** Deeper than any list anyone writes: 32 levels at two spaces each. */
const MAX_INDENT = 64
/** What starts a line and is not emphasis: quote markers, indentation, a bullet, and a checklist's box. */
const PREFIX = /^(?:[ \t]*>)*[ \t]*(?:[*+-][ \t]+(?:\[[ xX]\][ \t]+)?)?/
/** Deeper than anyone quotes or lists on one line: as many markers as MAX_INDENT is levels. */
const MAX_NEST = 32
/** One more level down, at a line's start: a quote's `>`, a bullet, or a number. */
const MARKER = /[ \t]*(?:>|(?:[*+-]|\d{1,9}[.)])[ \t]+)/y
/** Indented past MAX_INDENT. */
const DEEP = /^[ \t]{65}/
/** A `***` or `___` rule, which escaped would read as text. */
const RULE = /^ {0,3}([*_-])(?:[ \t]*\1){2,}[ \t]*$/

/**
 * What marked takes too long over, on the main thread, made harmless in one
 * pass. Its emphasis takes time that grows with the square of a paragraph's
 * unmatched `*` and `_`: a 40 KB paragraph of them took 7.5 s. So does its
 * strikethrough with `~`, and its links with `[`. Past MAX_MARKS they are
 * escaped, and read as the characters they are; bullets
 * and rules, which are not emphasis, are left to mean what they did. And its
 * lists grow costly with their depth: 700 levels deep, an import failed.
 * Indentation past MAX_INDENT is held to it. And it follows each quote or list
 * marker at a line's start a level down, with no end to it: 3,000 `>` on a
 * line, and it ran out of stack. Past MAX_NEST they are escaped, and read as
 * the characters they are. Code fences are left as written, where they are
 * fences to marked too: a line it reads otherwise (```a```, which is a word
 * in code, or ``` inside an HTML block) left everything after it untamed, and
 * a post of 100,000 characters to the inbox took 47 s.
 */
function tame(markdown: string, fences = true): string {
  // Lines as marked counts them.
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n')
  let fence: string | null = null
  let [fenced, deep] = [0, false]
  let paragraph: number[] = []
  const prose = (line: string) => (RULE.test(line) ? '' : line.slice(PREFIX.exec(line)![0].length))
  const close = () => {
    const marks = paragraph.reduce((n, i) => n + (prose(lines[i]).match(MARKS)?.length ?? 0), 0)
    if (marks > MAX_MARKS) {
      for (const i of paragraph) {
        const text = prose(lines[i])
        // Not one escaped already, as a marker past MAX_NEST is (`nested`): escaped again, its backslash would be the text and it a mark once more.
        lines[i] = lines[i].slice(0, lines[i].length - text.length) + text.replace(/\\[\s\S]|[*_~[]/g, (mark) => (mark.length > 1 ? mark : `\\${mark}`))
      }
    }
    paragraph = []
  }
  lines.forEach((line, i) => {
    // As marked opens and closes one: no backtick after a backtick fence's opening, and nothing but spaces after a closing.
    const opener = fences ? /^ {0,3}(`{3,}(?=[^`]*$)|~{3,})/.exec(line)?.[1] : undefined
    if (fence) {
      fenced += unescaped(line)
      deep ||= DEEP.test(line) || nested(line) !== line
      if (/^ {0,3}([`~]+) *$/.exec(line)?.[1].startsWith(fence)) fence = null
      return
    }
    if (opener) {
      close()
      fence = opener
      return
    }
    if (!line.trim()) return close()
    if (DEEP.test(line)) lines[i] = line.replace(/^[ \t]+/, ' '.repeat(MAX_INDENT))
    if (!RULE.test(lines[i])) lines[i] = nested(lines[i])
    paragraph.push(i)
  })
  close()
  const tamed = lines.join('\n')
  // Enough left as written to matter: marked is asked whether it's code to it as well, and if not, nothing is taken for code.
  return (fenced > MAX_MARKS || deep) && !readAsCode(tamed) ? tame(markdown, false) : tamed
}

/** How many of `text`'s marks would still be read as marks. */
const unescaped = (text: string) => (text.match(/\\[\s\S]|[*_~[]/g) ?? []).filter((mark) => mark.length === 1).length

/** How far down `tokens` go, a block inside a block. */
const depthOf = (tokens: Token[]): number => tokens.reduce((most, token) => Math.max(most, 1 + depthOf([...(('tokens' in token && token.tokens) || []), ...(('items' in token && (token.items as Token[])) || [])])), 0)

/**
 * Whether marked finds no more marks in any one run of prose, and nothing
 * nested deeper, than `tame` leaves: it's asked for its blocks only, which is
 * quick, and what it would read for emphasis and links next is counted. With
 * room to spare, as a paragraph to `tame` and one to marked aren't cut at quite
 * the same places, and a level of a list is two blocks to marked. Running out
 * of stack over it is an answer too.
 */
function readAsCode(tamed: string): boolean {
  try {
    const lexer = new marked.Lexer({ ...marked.defaults, gfm: true })
    return depthOf(lexer.blockTokens(tamed)) <= 5 * MAX_NEST && lexer.inlineQueue.every(({ src }) => unescaped(src) <= 2 * MAX_MARKS)
  } catch {
    return false
  }
}

/** `line` with no more than MAX_NEST quote and list markers at its start: any after those are escaped, each one, up to the line's first word. */
function nested(line: string): string {
  MARKER.lastIndex = 0
  for (let depth = 0; depth < MAX_NEST; depth++) if (!MARKER.test(line)) return line
  const kept = MARKER.lastIndex
  let [escaped, from] = ['', kept]
  for (let marker = MARKER.exec(line); marker; marker = MARKER.exec(line)) {
    // The marker itself, or a number's `.` or `)`: escaped, it's no marker.
    escaped += marker[0].replace(/[>*+\-.)](?=[ \t]*$)/, '\\$&')
    from = MARKER.lastIndex
  }
  return line.slice(0, kept) + escaped + line.slice(from)
}

/** HTML becomes editor JSON on Nib's own schema. */
export function htmlToBody(html: string, kind: Kind): JSONContent {
  return filterBodyImages(withoutDefaultAlignment(generateJSON(reshapeForSchema(html), nibExtensions(kind === 'page'))))
}

/** Markdown becomes HTML, then editor JSON on Nib's own schema. */
export function markdownToBody(markdown: string, kind: Kind): JSONContent {
  return htmlToBody(markdownToHtml(markdown), kind)
}
