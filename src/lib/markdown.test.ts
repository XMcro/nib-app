import { describe, expect, it } from 'vitest'
import { marked } from 'marked'
import { toMarkdown } from './markdown'

const doc = (...content: unknown[]) => ({ type: 'doc', content }) as never
const text = (value: string, marks?: unknown[]) => ({ type: 'text', text: value, marks })
const para = (...children: unknown[]) => ({ type: 'paragraph', content: children })
const heading = (level: number, value: string) => ({
  type: 'heading',
  attrs: { level },
  content: [text(value)],
})

describe('toMarkdown', () => {
  it('writes a callout as the alert GitHub and Obsidian read', () => {
    const callout = (attrs: object, ...content: object[]) => doc({ type: 'callout', attrs, content })
    expect(toMarkdown(callout({ kind: 'warning', collapsed: false }, para(text('Mind the step'))))).toBe('> [!WARNING]\n> Mind the step')
    expect(toMarkdown(callout({ kind: 'tip', collapsed: true }, para(text('First')), para(text('Second'))))).toBe('> [!TIP]-\n> First\n> \n> Second')
    expect(toMarkdown(callout({ kind: 'nonsense"' }, para(text('x'))))).toBe('> [!NOTE]\n> x')
  })

  it('writes headings at their level', () => {
    expect(toMarkdown(doc(heading(1, 'One'), heading(3, 'Three'), heading(6, 'Six')))).toBe('# One\n\n### Three\n\n###### Six')
  })

  it('wraps each mark', () => {
    expect(toMarkdown(doc(para(text('a', [{ type: 'bold' }]))))).toBe('**a**')
    expect(toMarkdown(doc(para(text('a', [{ type: 'italic' }]))))).toBe('*a*')
    expect(toMarkdown(doc(para(text('a', [{ type: 'strike' }]))))).toBe('~~a~~')
    expect(toMarkdown(doc(para(text('a', [{ type: 'code' }]))))).toBe('`a`')
  })

  it('leaves notes to self behind, keeping the words they are on', () => {
    const note = { type: 'noteToSelf', attrs: { id: 'n1', text: 'Check the tide times.' } }
    expect(toMarkdown(doc(para(text('The ferry leaves '), text('at seven', [note, { type: 'bold' }]))))).toBe('The ferry leaves **at seven**')
  })

  it('writes links with their href', () => {
    const linked = doc(para(text('site', [{ type: 'link', attrs: { href: 'https://x.dev' } }])))
    expect(toMarkdown(linked)).toBe('[site](https://x.dev)')
  })

  // A mark named after one of Object's own properties, or a heading at level
  // 1e10, threw, and one such note made "Export everything" fail.
  it('writes past a mark it doesn’t know and a heading level out of range', () => {
    const odd = doc(para(text('a', [{ type: 'hasOwnProperty' }, { type: 'constructor' }])), heading(1e10, 'Big'), heading(-3, 'Small'))
    expect(toMarkdown(odd)).toBe('a\n\n###### Big\n\n# Small')
  })

  // The editor refuses these; Markdown export wrote them out as links.
  // The second check of the 29 November fixes: two more ways for words a writer can type, or bring in, to be read
  // back by marked as a live link or as HTML.
  it('writes a bracket straight after a link to another note so that the two aren’t one link', () => {
    const out = toMarkdown(doc(para({ type: 'noteLink', attrs: { id: 'n', title: 'Ideas' } }, text('(javascript:alert(document.domain)) and more'))))
    expect(out).toBe('[[Ideas]]\\(javascript:alert(document.domain)) and more')
    expect(marked.parse(out, { async: false })).not.toMatch(/<a\b/)
  })

  it('fences code with more backticks than any formula beside it has, so a formula’s backtick can’t open the code', () => {
    const formula = (tex: string) => ({ type: 'mathInline', content: [text(tex)] })
    const code = text('<img src=x onerror=alert(1)>', [{ type: 'code' }])
    for (const tex of ['`', '``x\'\'', 'a ` b `` c']) {
      const out = toMarkdown(doc(para(formula(tex), text(' and '), code, text(' and '), formula(tex))))
      expect(marked.parse(out, { async: false })).not.toMatch(/<img\b/)
    }
    // With no formula beside it, code is fenced as it always was.
    expect(toMarkdown(doc(para(code)))).toBe('`<img src=x onerror=alert(1)>`')
  })

  it('still writes a link to a place in the page, or to a file beside it, which can’t be to anything else', () => {
    for (const href of ['#the-ending', 'other.md', './ch2.md', '../b.pdf', 'notes/a.md?part=2#top']) {
      expect(toMarkdown(doc(para(text('there', [{ type: 'link', attrs: { href } }]))))).toBe(`[there](${href})`)
    }
    for (const href of ['//evil.example/a.md', '/\\evil.example', 'a.md?x=&#58;', 'java&Tab;script&colon;alert(1)', 'a\\b.md', '']) {
      expect(toMarkdown(doc(para(text('there', [{ type: 'link', attrs: { href } }]))))).toBe('there')
    }
  })

  // No way to make one is known (a line's end in code comes in as a space), but a blank line ends a code span in
  // Markdown, and what followed it was then read as HTML and links.
  it('writes code that holds a blank line on one line, so nothing after it is read as anything else', () => {
    const out = toMarkdown(doc(para(text('x\n\n<img src=x onerror=alert(1)>\n\n[a](javascript:alert(1))', [{ type: 'code' }]))))
    expect(out).toBe('`x <img src=x onerror=alert(1)> [a](javascript:alert(1))`')
    expect(marked.parse(out, { async: false })).not.toMatch(/<(a|img)\b/)
  })

  // The audit of 2026-11-29: the editor keeps these as harmless text, and marked, commonmark.js and Pandoc read the
  // exported link back as javascript:, or as an address on another computer.
  it('writes a link that isn’t to the web, to write to or to call as its words alone, however it’s spelled', () => {
    for (const href of ['&#106;avascript:alert(document.domain)', 'javascript&colon;alert(1)', '&#x6A;avascript:alert(1)', '//evil.example/share', '\\\\host\\share', 'ftp://x.dev/file', 'x-app://open', ' https://x.dev']) {
      expect(toMarkdown(doc(para(text('the notes', [{ type: 'link', attrs: { href } }]))))).toBe('the notes')
    }
    for (const href of ['https://x.dev/a?b=c#d', 'HTTP://x.dev', 'mailto:ada@x.dev', 'tel:+15551234']) {
      expect(toMarkdown(doc(para(text('the notes', [{ type: 'link', attrs: { href } }]))))).toBe(`[the notes](${href})`)
    }
  })

  it('writes a link the editor wouldn’t allow as its words alone', () => {
    const odd = doc(para(text('share', [{ type: 'link', attrs: { href: 'file://attacker.example/x' } }]), text(' '), text('run', [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }])))
    expect(toMarkdown(odd)).toBe('share run')
  })

  it('nests marks outward from the text', () => {
    const both = doc(para(text('a', [{ type: 'bold' }, { type: 'italic' }])))
    expect(toMarkdown(both)).toBe('***a***')
  })

  it('prefixes every line of a blockquote', () => {
    const quoted = doc({ type: 'blockquote', content: [para(text('one')), para(text('two'))] })
    expect(toMarkdown(quoted)).toBe('> one\n> \n> two')
  })

  it('writes bullet lists', () => {
    const list = doc({
      type: 'bulletList',
      content: [
        { type: 'listItem', content: [para(text('first'))] },
        { type: 'listItem', content: [para(text('second'))] },
      ],
    })
    expect(toMarkdown(list)).toBe('- first\n- second')
  })

  it('numbers ordered lists, honouring start', () => {
    const list = (start?: number) => ({
      type: 'orderedList',
      attrs: start ? { start } : undefined,
      content: [
        { type: 'listItem', content: [para(text('one'))] },
        { type: 'listItem', content: [para(text('two'))] },
      ],
    })
    expect(toMarkdown(doc(list()))).toBe('1. one\n2. two')
    expect(toMarkdown(doc(list(5)))).toBe('5. one\n6. two')
  })

  it('writes checklists with their checked state', () => {
    const tasks = doc({
      type: 'taskList',
      content: [
        { type: 'taskItem', attrs: { checked: true }, content: [para(text('done'))] },
        { type: 'taskItem', attrs: { checked: false }, content: [para(text('todo'))] },
      ],
    })
    expect(toMarkdown(tasks)).toBe('- [x] done\n- [ ] todo')
  })

  // Counted by spreading them into one call, some 130,000 were more than a call takes: the export failed.
  it('fences code with more runs of backticks in it than a call takes arguments', () => {
    const source = '` '.repeat(200_000) + '````'
    expect(toMarkdown(doc({ type: 'codeBlock', content: [text(source)] }))).toBe(`\`\`\`\`\`\n${source}\n\`\`\`\`\``)
  })

  it('fences code blocks, carrying the language when set', () => {
    const block = (language?: string) => ({
      type: 'codeBlock',
      attrs: language ? { language } : undefined,
      content: [text('const a = 1')],
    })
    expect(toMarkdown(doc(block()))).toBe('```\nconst a = 1\n```')
    expect(toMarkdown(doc(block('ts')))).toBe('```ts\nconst a = 1\n```')
  })

  it('leaves code block content unformatted', () => {
    const block = {
      type: 'codeBlock',
      content: [text('**not bold** and *not italic*')],
    }
    expect(toMarkdown(doc(block))).toBe('```\n**not bold** and *not italic*\n```')
  })

  it('turns hard breaks into a markdown line break', () => {
    const broken = doc(para(text('a'), { type: 'hardBreak' }, text('b')))
    expect(toMarkdown(broken)).toBe('a  \nb')
  })

  it('separates blocks with a blank line and trims the result', () => {
    expect(toMarkdown(doc(para(text('a')), para(text('b'))))).toBe('a\n\nb')
  })

  it('survives an empty document', () => {
    expect(toMarkdown(doc())).toBe('')
  })
})

// An image is an atom with no `text` to fall through to, exactly like a
// footnote. Without a case for it the picture leaves the document on export —
// and export is the only backup this app has.
describe('toMarkdown, images', () => {
  const PNG =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
  const image = (attrs: Record<string, unknown>) => ({ type: 'image', attrs })

  it('writes an image as Markdown', () => {
    expect(toMarkdown(doc(para(image({ src: PNG, alt: 'a cat' }))))).toBe(`![a cat](${PNG})`)
  })

  // Markdown has no way to say how wide: the picture goes out as any other, as an aligned line goes out as any line.
  it('writes a picture the writer sized as any picture', () => {
    expect(toMarkdown(doc(para(image({ src: PNG, alt: 'a cat', size: 'medium' }))))).toBe(`![a cat](${PNG})`)
  })

  it('leaves the data URI byte-identical', () => {
    const written = toMarkdown(doc(para(image({ src: PNG, alt: '' }))))
    expect(written.slice(written.indexOf('(') + 1, -1)).toBe(PNG)
  })

  it('escapes the alt text', () => {
    const written = toMarkdown(doc(para(image({ src: PNG, alt: 'a]b*c -x' }))))
    expect(written.startsWith('![a\\]b\\*c -x](')).toBe(true)
  })

  // The guard: before the branch existed this whole document serialised to ''.
  it('does not lose a document that is only a picture', () => {
    expect(toMarkdown(doc(para(image({ src: PNG, alt: '' }))))).not.toBe('')
  })

  it('keeps the text either side of an image', () => {
    const mixed = doc(para(text('before '), image({ src: PNG, alt: 'x' }), text(' after')))
    expect(toMarkdown(mixed)).toBe(`before ![x](${PNG}) after`)
  })
})

// The audit of 25 November (M3): a formula's LaTeX went out as it was, and one from an imported page, a capture or
// an inbox post that held `<img onerror>` was live HTML in the .md, for every app that shows HTML in Markdown.
describe('a formula', () => {
  const HOSTILE = '<img src=x onerror=alert(document.title)>'
  const formula = (type: 'mathInline' | 'mathBlock', tex: string) => ({ type, content: [text(tex)] })

  it('can’t carry HTML out in its LaTeX, inline or on its own lines', () => {
    for (const out of [toMarkdown(doc(para(text('see '), formula('mathInline', HOSTILE)))), toMarkdown(doc(formula('mathBlock', `x ${HOSTILE} y </b> <!-- <?x`)))]) {
      expect(out).not.toMatch(/<[A-Za-z/!?]/)
      expect(out).toContain('< img src=x onerror=alert(document.title)>')
    }
  })

  // The check of the 29 November fixes: Markdown's own links, written in a formula, were read back by marked as links.
  it('can’t carry a Markdown link out in its LaTeX either, written in place or by reference', () => {
    const live = (body: ReturnType<typeof doc>) => (marked.parse(toMarkdown(body), { async: false }) as string).match(/<(a|img)\b[^>]*>/g) ?? []
    for (const tex of ['[x](javascript:alert(1))', '![x](javascript:alert(1))', '[x][r]\n\n[r]: javascript:alert(1)', '[x]\n\n[x]: javascript:alert(1)', '\n\n[x]: javascript:alert(1)\n\n[x]', '[x]:javascript:alert(1)\n\n[x]']) {
      expect(live(doc(para(text('see '), formula('mathInline', tex))))).toEqual([])
      expect(live(doc(para(text('see')), formula('mathBlock', tex)))).toEqual([])
    }
    // And LaTeX reads the space as nothing.
    expect(toMarkdown(doc(para(formula('mathInline', 'f[a,b](c) = [0,1]: x'))))).toBe('$f[a,b] (c) = [0,1] : x$')
  })

  it('keeps what can’t open a tag as it is, and LaTeX reads the rest the same', () => {
    expect(toMarkdown(doc(para(formula('mathInline', 'x < y, A <=> B, A <- B, a<b>c'))))).toBe('$x < y, A <=> B, A <- B, a< b>c$')
    expect(toMarkdown(doc(formula('mathBlock', '\\sum_{i<n} x_i')))).toBe('$$\n\\sum_{i< n} x_i\n$$')
  })
})
