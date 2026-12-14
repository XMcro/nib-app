import { useEffect, useRef, useState } from 'react'
import type { Node } from '@tiptap/pm/model'
import { type Editor, useEditorState } from '@tiptap/react'
import { deviceKind, touchApp } from '../lib/platform'
import { scrollerOf } from './scroller'

type Entry = { level: number; text: string }

/**
 * Read straight from the rendered document rather than resolving stored
 * positions: an edit anywhere above a heading shifts its position, and a
 * captured list goes stale the moment the user types.
 */
function headingElements(editor: Editor): HTMLElement[] {
  return [...editor.view.dom.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6')].filter(
    (el) => el.textContent?.trim(),
  )
}

/** Each heading that has words, in order, with where it is. */
function headingsOf(doc: Node, each: (node: Node, pos: number) => void) {
  doc.descendants((node, pos) => {
    if (node.type.name === 'heading' && node.textContent.trim()) each(node, pos)
    return !node.isTextblock
  })
}

export function OutlineRail({ editor }: { editor: Editor }) {
  // An iPhone's gutter beside the text is never wide enough for the rail (the
  // container query below hides it), so there it isn't made at all.
  return touchApp && deviceKind() === 'iphone' ? null : <Rail editor={editor} />
}

function Rail({ editor }: { editor: Editor }) {
  // Only what's shown: with where each heading is, a key above them all made every entry anew.
  const headings = useEditorState({
    editor,
    selector: ({ editor }) => {
      const found: Entry[] = []
      headingsOf(editor.state.doc, (node) => found.push({ level: node.attrs.level as number, text: node.textContent }))
      return found
    },
  })

  const [activeIndex, setActiveIndex] = useState(0)
  const rail = useRef<HTMLDivElement>(null)

  // A long outline scrolls in its box: the entry for where the reader is kept in it. Not by scrollIntoView,
  // which would scroll the page too.
  useEffect(() => {
    const box = rail.current
    const entry = box?.children[activeIndex] as HTMLElement | undefined
    if (!box || !entry) return
    if (entry.offsetTop < box.scrollTop) box.scrollTop = entry.offsetTop
    else if (entry.offsetTop + entry.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = entry.offsetTop + entry.offsetHeight - box.clientHeight
  }, [activeIndex, headings])

  useEffect(() => {
    const scroller = scrollerOf(editor)
    if (!scroller) return

    // Once a frame at most, when the page is laid out anyway, however many scroll events come in it.
    let frame = 0
    function update() {
      frame = 0
      const threshold = scroller!.getBoundingClientRect().top + 24
      let index = 0
      headingElements(editor).forEach((el, i) => {
        // One folded out of sight (fold.ts) is nowhere, and would count as above everything.
        if (el.offsetParent !== null && el.getBoundingClientRect().top <= threshold) index = i
      })
      setActiveIndex(index)
    }
    const later = () => void (frame ||= requestAnimationFrame(update))

    later()
    scroller.addEventListener('scroll', later, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      scroller.removeEventListener('scroll', later)
    }
    // `headings` is a dependency so adding or renaming one re-runs update()
    // a frame on, rather than leaving the rail stale until the next scroll.
  }, [editor, headings])

  if (!headings?.length) return null

  return (
    // The outer box is the hover target: the whole left gutter, full height.
    // The inner box is the rail itself, so its rule only spans the entries.
    // The gutter is what is left of main beside the text, so a phone, an iPad,
    // or any narrow window can leave it too narrow to read, or
    // negative. The rail queries its own box, not the viewport, and steps aside.
    // The text is centred in main, or in its left half with a document beside (App).
    <div className="group @container absolute top-[calc(118px+var(--nib-tabs,0px))] right-[calc(var(--nib-centre,50%)_+_364px)] bottom-0 left-[22px]">
      {/* As tall as the box at most, and scrolling past it (the audit of 2026-12-12): `relative`, for where each entry is in it. */}
      <div
        ref={rail}
        className="nib-rail relative flex max-h-full flex-col @max-[96px]:hidden gap-[10px] overflow-y-auto border-l border-line pl-[11px] opacity-0 transition-opacity duration-[180ms] [scrollbar-width:none] group-focus-within:opacity-100 group-hover:opacity-100 [&::-webkit-scrollbar]:hidden"
      >
        {headings.map((heading, index) => (
          <button
            key={index}
            onClick={() => {
              // Where the heading is now, read as it's chosen: the entries don't keep it.
              let pos = -1
              let seen = 0
              headingsOf(editor.state.doc, (_, at) => {
                if (seen++ === index) pos = at
              })
              if (pos < 0) return
              editor.chain().focus().setTextSelection(pos + 1).run()
              // ProseMirror's own scrollIntoView scrolls minimally, which leaves
              // the heading pinned to the bottom edge with none of its section
              // visible. Put it at the top instead.
              headingElements(editor)[index]?.scrollIntoView({ block: 'start' })
            }}
            style={{ paddingLeft: (heading.level - 1) * 11 }}
            aria-current={index === activeIndex ? 'location' : undefined}
            className={`shrink-0 cursor-pointer truncate text-left text-[11px] leading-[1.35] ${
              index === activeIndex
                ? 'font-medium text-ink'
                : 'text-muted'
            }`}
          >
            {heading.text}
          </button>
        ))}
      </div>
    </div>
  )
}
