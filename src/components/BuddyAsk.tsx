import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode, type RefObject } from 'react'
import { ask, know, MY_STORY, nearTopics, plainly, related, TOPICS, wordsOf, type Answer, type Knowledge, type Topic } from '../buddy/search'
import { keepChapter, keepInkwell, keepTalk, keptTalk, nextChapter, readChapter } from '../lib/buddy'
import { inkwellStamp } from '../lib/keepsakes'
import { touchApp } from '../lib/platform'
import { localDay } from '../lib/time'
import { StampArt } from './StampArt'
import type { Mood } from './Buddy'

type Section = { topic: Topic; name: string; ids: string[] }

/** How many of a part's questions come at a time. */
const PAGE = 6
const PARTS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven']
/** The letter a word pair goes under: "‘Who’ or ‘whom’?" under W. */
const letterOf = (answer: Answer) => answer.q.replace(/^[^a-z]+/i, '')[0]?.toUpperCase() ?? ''

/** What's been said, in turn: the writer's words, and Inkwell's answers to them. `old`: said before Inkwell was last closed, so not said again. */
type Said = { old?: boolean } & (
  | { id: number; by: 'me'; text: string }
  | { id: number; by: 'inkwell'; kind: 'hello' }
  | { id: number; by: 'inkwell'; kind: 'menu' }
  | { id: number; by: 'inkwell'; kind: 'prompt'; text: string; first?: boolean }
  | { id: number; by: 'inkwell'; kind: 'answer'; answer: Answer; next: Answer[]; gift: string | null }
  | { id: number; by: 'inkwell'; kind: 'unknown'; near: Topic[] }
  | { id: number; by: 'inkwell'; kind: 'topic'; topic: Topic }
  | { id: number; by: 'inkwell'; kind: 'list'; topic: Topic; name: string; ids: string[]; from: number }
  | { id: number; by: 'inkwell'; kind: 'letter'; letter: string }
  | { id: number; by: 'inkwell'; kind: 'chapter'; chapter: number }
  | { id: number; by: 'inkwell'; kind: 'wait'; why: 'tomorrow' | 'write' | 'end'; told: number }
)

/** Why the next chapter of its story isn't told yet (lib/buddy nextChapter). */
const WAITS = {
  write: 'That’s a story for after you’ve written something. Write today (a line will do), and ask me again.',
  tomorrow: 'That’s enough of my story for one day. Write tomorrow, and ask me again then.',
  end: 'That’s all of it. The rest of the sentence is yours.',
}

/** What Inkwell says, before it has its place in the conversation. */
type Saying = Said extends infer One ? (One extends { by: 'inkwell' } ? Omit<One, 'id' | 'by'> : never) : never

const reply = 'nib-tap cursor-pointer rounded-full border border-accent/40 bg-paper px-3 py-1.5 text-left text-[13.5px] leading-snug font-medium text-accent hover:bg-item-hover pointer-coarse:min-h-9'
const said = 'nib-buddy-said max-w-[86%] self-start rounded-[18px] rounded-bl-[5px] bg-item-active px-3.5 py-2.5 text-[15px] leading-[1.5] text-ink'

const nameOf = (topic: Topic) => TOPICS.find((one) => one.topic === topic)!.name

type Known = { knowledge: Knowledge; prompts: string[]; sections: Section[]; chapters: { title: string; text: string }[]; first: string; whatNext: RegExp }

/**
 * What it knows, loaded and indexed the first time it's opened and kept for
 * every open after: indexing its answers takes 40 ms or so, too long to do
 * again each time (Docs/audit-2026-11-25.md). Loaded again if that failed.
 */
let knowing: Promise<Known> | undefined
const knowAll = () =>
  (knowing ??= import('../buddy/answers').then(
    ({ ANSWERS, PROMPTS, SECTIONS, CHAPTERS, FIRST_CHAPTER, WHAT_NEXT }) => ({ knowledge: know(ANSWERS), prompts: PROMPTS, sections: SECTIONS, chapters: CHAPTERS, first: FIRST_CHAPTER, whatNext: WHAT_NEXT }),
    (error) => {
      knowing = undefined
      throw error
    },
  ))

/**
 * A conversation with the writing buddy (buddy/search): a question in your
 * own words, sent, and the written answer it's closest to, with a few to go on
 * to; its topics to look through; something to write from; its own story.
 * What it knows is loaded as it's opened, so none of it is in the way before.
 * Each thing said comes in under the last, and an answer writes itself out
 * (index.css .nib-buddy-said, .nib-buddy-word). `onMood` has the buddy think
 * as a question's typed, and nod at an answer; `head` draws what's above the
 * conversation, larger before anything's asked. `wrote`: something's been
 * written today, for the next chapter of its story; `onFinish` puts Nell's
 * sentence, at the end of it, in a note to finish.
 */
export function BuddyAsk({ onMood, head, wrote = false, onFinish, field: given }: { onMood?: (mood: Mood) => void; head?: (talking: boolean, answers: number | null, startOver: () => void) => ReactNode; wrote?: boolean; onFinish?: () => void; field?: RefObject<HTMLInputElement | null> }) {
  const [known, setKnown] = useState<Known | null>(null)
  useEffect(() => {
    let live = true
    void knowAll().then((loaded) => live && setKnown(loaded))
    return () => {
      live = false
    }
  }, [])

  // What was said before, while Nib has been open (lib/buddy keptTalk), there as it was left.
  const next = useRef(keptTalk<{ next: number }>()?.next ?? 0)
  const [thread, setThread] = useState<Said[]>(() => keptTalk<{ thread: Said[] }>()?.thread.map((one) => ({ ...one, old: true })) ?? [])
  useEffect(() => keepTalk(thread.length > 0 ? { thread, next: next.current } : null), [thread])
  const [question, setQuestion] = useState('')
  // Its sheet's to focus (components/Buddy), once it has noted what opened it.
  const own = useRef<HTMLInputElement>(null)
  const field = given ?? own

  /** Something to write from, other than the one before. */
  const promptAfter = (before?: string) => {
    const others = known!.prompts.filter((one) => one !== before)
    return others[Math.floor(Math.random() * others.length)] ?? known!.prompts[0]
  }

  /** Its greeting, and something to write from. */
  const greeting = (): Said[] => [
    { id: next.current++, by: 'inkwell', kind: 'hello' },
    { id: next.current++, by: 'inkwell', kind: 'prompt', text: promptAfter(), first: true },
  ]
  // Said once what it knows is in, unless there's a conversation to come back to.
  useEffect(() => {
    if (known) setThread((was) => (was.length > 0 ? was : greeting()))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- said once, as it opens
  }, [known])
  function startOver() {
    if (!known) return
    onMood?.('perk')
    setThread(greeting())
  }

  /** The writer's words, and what Inkwell says back. */
  function turn(text: string, answer: Saying) {
    setThread((was) => [...was, { id: next.current++, by: 'me', text }, { id: next.current++, by: 'inkwell', ...answer } as Said])
  }

  /** An answer, given: its keepsake with it the first time Inkwell tells its story (lib/keepsakes). */
  function answering(answer: Answer, found: Answer[] = []): Saying {
    const day = localDay(Date.now())
    const gift = answer.id === MY_STORY && keepInkwell(day) ? day : null
    return { kind: 'answer', answer, next: related(known!.knowledge, answer, found), gift }
  }

  function send(event: FormEvent) {
    event.preventDefault()
    const text = question.trim()
    if (!known || !text) return
    setQuestion('')
    // On an iPhone or iPad the keyboard goes, so the answer can be read.
    if (touchApp) field.current?.blur()
    if (wordsOf(text).includes('prompt')) {
      onMood?.('nod')
      return turn(text, { kind: 'prompt', text: promptAfter() })
    }
    if (known.whatNext.test(plainly(text))) return whatNext(text)
    const found = ask(known.knowledge, text)
    onMood?.(found.length > 0 ? 'nod' : null)
    turn(text, found[0] ? answering(found[0], found) : { kind: 'unknown', near: nearTopics(known.knowledge, text) })
  }
  function choose(answer: Answer) {
    onMood?.('nod')
    turn(answer.q, answering(answer))
  }
  function another(before: string) {
    onMood?.('nod')
    turn('Another prompt', { kind: 'prompt', text: promptAfter(before) })
  }
  function story() {
    const mine = known?.knowledge.byId.get(MY_STORY)
    if (mine) choose(mine)
  }
  /** The next chapter of its story, one a day on a day written (lib/buddy nextChapter), or why not yet. */
  function whatNext(text = 'What happened next?') {
    const told = readChapter()
    const day = localDay(Date.now())
    const next = nextChapter(told, day, wrote, known!.chapters.length + 1)
    onMood?.('nod')
    if (next === 1) return turn(text, answering(known!.knowledge.byId.get(MY_STORY)!))
    if (next === 'tomorrow' || next === 'write' || next === 'end') return turn(text, { kind: 'wait', why: next, told: told.chapter })
    keepChapter(next, day)
    turn(text, { kind: 'chapter', chapter: next })
  }
  /** A chapter told before, again. */
  function again(chapter: number) {
    if (chapter === 1) return story()
    onMood?.('nod')
    turn(known!.chapters[chapter - 2].title, { kind: 'chapter', chapter })
  }
  function menu() {
    onMood?.('nod')
    turn('Topics', { kind: 'menu' })
  }
  function open(topic: Topic) {
    onMood?.('nod')
    turn(nameOf(topic), { kind: 'topic', topic })
  }
  /** A part of a topic, or a topic of one part, a few questions at a time. */
  function part(topic: Topic, name: string, ids: string[], from = 0) {
    onMood?.('nod')
    turn(from ? `More of ${name}` : name, { kind: 'list', topic, name, ids, from })
  }
  function letter(of: string) {
    onMood?.('nod')
    turn(of, { kind: 'letter', letter: of })
  }

  // Thinking while a question's typed, and resting once it's put down.
  useEffect(() => {
    if (!known || !question.trim()) return
    onMood?.('think')
    const timer = setTimeout(() => onMood?.(null), 900)
    return () => clearTimeout(timer)
  }, [known, question, onMood])

  // What was just asked, brought to the top, with Inkwell's answer under it.
  const log = useRef<HTMLDivElement>(null)
  const asked = thread.findLastIndex((one) => one.by === 'me')
  // Drawn only once what it knows is in, so a conversation come back to is found then, and gone to at once.
  // Measured from the conversation itself (it's `relative`), not the sheet around it and what's above it.
  useLayoutEffect(() => {
    if (asked < 0 || !log.current || !known) return
    const mine = log.current.querySelector<HTMLElement>(`[data-said="${thread[asked].id}"]`)
    log.current.scrollTo({ top: (mine?.offsetTop ?? 0) - 12, behavior: thread[asked].old || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [asked, thread, known])

  // The topic being looked through, marked down the side.
  const looking = thread.findLast((one) => one.by === 'inkwell' && (one.kind === 'topic' || one.kind === 'list' || one.kind === 'letter'))
  const lookingAt = looking?.by === 'inkwell' && (looking.kind === 'letter' ? 'usage' : 'topic' in looking ? looking.topic : null)
  // At the end of its story: Nell's sentence, to finish in a note.
  const finish = onFinish && <Replies label="Ask next" items={[['Finish her sentence', onFinish]]} />
  const side = 'nib-tap flex w-full cursor-pointer items-baseline justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[14px] text-ink hover:bg-item-hover'

  return (
    <div className="flex min-h-0 flex-1">
      {/* On an iPad or a Mac, the topics down the side; on a phone, from the button by the field. */}
      {known && (
        <nav aria-label="Inkwell’s topics" className="flex w-[210px] shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-line px-2 py-3 phone:hidden">
          <h3 className="px-2.5 pb-1 text-[12px] font-semibold text-muted">Topics</h3>
          {TOPICS.map(({ topic, name }) => {
            const count = known.knowledge.answers.filter((answer) => answer.topic === topic).length
            return (
              <button key={topic} onClick={() => open(topic)} aria-label={`${name}, ${count} answers`} aria-current={lookingAt === topic || undefined} className={`${side} ${lookingAt === topic ? 'bg-item-active font-semibold' : ''}`}>
                {name}
                <span className="text-[12px] font-normal text-muted">{count}</span>
              </button>
            )
          })}
          <h3 className="mt-3 px-2.5 pb-1 text-[12px] font-semibold text-muted">And</h3>
          <button onClick={() => another('')} className={side}>
            Something to write from
          </button>
          <button onClick={story} className={side}>
            Who are you?
          </button>
        </nav>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        {head?.(asked >= 0, known ? known.knowledge.answers.length : null, startOver)}
        <div ref={log} role="log" aria-label="What Inkwell says" className="relative flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain px-4 pt-4 pb-6">
          {!known && <p className="text-[13px] text-muted">One moment…</p>}
          {/* Drawn once what it knows is in, a conversation kept from before too. */}
          {known &&
            thread.map((one, index) => {
              // What to go on to is offered under Inkwell's latest words only.
              const latest = index > asked
              if (one.by === 'me')
                return (
                  <p key={one.id} data-said={one.id} className={`nib-buddy-said ${one.old ? 'nib-buddy-old' : ''} max-w-[80%] self-end rounded-[18px] rounded-br-[5px] bg-accent px-3.5 py-2 text-[15px] leading-[1.45] break-words text-paper`}>
                    <span className="sr-only">You: </span>
                    {one.text}
                  </p>
                )
              if (one.kind === 'hello')
                return (
                  <Turn key={one.id} old={one.old} after={0} replies={latest && <Replies label="Topics" items={TOPICS.map(({ topic, name }) => [name, () => open(topic)])} />}>
                    <Written text="Hello. Ask me about Nib, or about writing, in your own words. Or start with one of these:" />
                  </Turn>
                )
              if (one.kind === 'menu')
                return (
                  <Turn key={one.id} old={one.old} replies={latest && <Replies label="Topics" items={[...TOPICS.map(({ topic, name }) => [name, () => open(topic)] as const), ['Give me a prompt', () => another('')] as const, ['Who are you?', story] as const]} />}>
                    <Written text="Here’s what I know about:" />
                  </Turn>
                )
              if (one.kind === 'prompt')
                return (
                  <Turn key={one.id} old={one.old} after={one.first ? 900 : undefined} replies={latest && <Replies label="More" items={[['Another prompt', () => another(one.text)], ...(one.first ? [['Who are you?', story] as const] : [])]} />}>
                    <h3 className="text-[13px] font-semibold text-muted">{one.first ? 'Or something to write from' : 'Something to write from'}</h3>
                    <Written text={one.text} className="mt-1 font-[family-name:var(--nib-serif)] text-[16px] italic" />
                  </Turn>
                )
              if (one.kind === 'answer') {
                // After its story, the rest of it, first.
                const items = [...(one.answer.id === MY_STORY ? [['What happened next?', () => whatNext()] as const] : []), ...one.next.map((answer) => [answer.q, () => choose(answer)] as const)]
                return <Shown key={one.id} old={one.old} said={one} answers={known?.knowledge.answers.length ?? 0} replies={latest && items.length > 0 && <Replies label="Ask next" items={items} />} />
              }
              if (one.kind === 'chapter') {
                const { title, text } = known!.chapters[one.chapter - 2]
                return (
                  <Turn
                    key={one.id}
                    old={one.old}
                    label={title}
                    replies={latest && (one.chapter <= known!.chapters.length ? <Replies label="Ask next" items={[['What happened next?', () => whatNext()]]} /> : finish)}
                  >
                    <h3 className="text-[13px] font-semibold text-muted">{title}</h3>
                    <AnswerText text={text} />
                  </Turn>
                )
              }
              if (one.kind === 'wait')
                return (
                  <Turn
                    key={one.id}
                    old={one.old}
                    replies={
                      latest && (
                        <>
                          {one.why === 'end' && finish}
                          <Replies label="The story so far" column items={Array.from({ length: one.told }, (_, at) => [at === 0 ? known!.first : known!.chapters[at - 1].title, () => again(at + 1)] as const)} />
                        </>
                      )
                    }
                  >
                    <Written text={WAITS[one.why]} />
                  </Turn>
                )
              if (one.kind === 'unknown')
                return (
                  <Turn
                    key={one.id}
                    old={one.old}
                    replies={
                      latest && (
                        <Replies
                          label="Topics"
                          items={[...(one.near.length > 0 ? one.near : TOPICS.map(({ topic }) => topic)).map((topic) => [nameOf(topic), () => open(topic)] as const), ...(one.near.length > 0 ? [['All topics', menu] as const] : []), ['Give me a prompt', () => another('')] as const]}
                        />
                      )
                    }
                  >
                    <Written text={one.near.length > 0 ? 'I don’t know that one yet. Its words come up in these, or you could put it another way:' : 'I don’t know that one yet. I know about Nib and about writing: try other words, or look through these:'} />
                  </Turn>
                )
              if (one.kind === 'letter') {
                const pairs = known!.knowledge.answers.filter((answer) => answer.topic === 'usage' && letterOf(answer) === one.letter)
                return (
                  <Turn key={one.id} old={one.old} replies={latest && <Replies label={`Word pairs under ${one.letter}`} items={pairs.map((answer) => [answer.q, () => choose(answer)] as const)} />}>
                    <Written text={`${pairs.length} word pairs under ${one.letter}:`} />
                  </Turn>
                )
              }
              const name = one.kind === 'list' ? one.name : nameOf(one.topic)
              const all = one.kind === 'list' ? one.ids.map((id) => known!.knowledge.byId.get(id)!).filter(Boolean) : known!.knowledge.answers.filter((answer) => answer.topic === one.topic)
              if (one.kind === 'topic' && one.topic === 'usage') {
                const letters = [...new Set(all.map(letterOf))].sort()
                return (
                  <Turn key={one.id} old={one.old} replies={latest && <Replies label="Letters" letters items={letters.map((of) => [of, () => letter(of)] as const)} />}>
                    <Written text={`${all.length} word pairs. Which letter?`} />
                  </Turn>
                )
              }
              const parts = one.kind === 'topic' ? known!.sections.filter((section) => section.topic === one.topic) : []
              if (parts.length > 0)
                return (
                  <Turn key={one.id} old={one.old} replies={latest && <Replies label={`Parts of ${name}`} column items={parts.map((section) => [section.name, () => part(one.topic, section.name, section.ids), section.ids.length.toLocaleString()] as const)} />}>
                    <Written text={`${name} has ${all.length.toLocaleString()} answers, in ${PARTS[parts.length]} parts. Where shall we start?`} />
                  </Turn>
                )
              const from = one.kind === 'list' ? one.from : 0
              const ids = all.map((answer) => answer.id)
              const page = all.slice(from, from + PAGE)
              return (
                <Turn key={one.id} old={one.old} replies={latest && <Replies label={name} column items={[...page.map((answer) => [answer.q, () => choose(answer)] as const), ...(from + PAGE < all.length ? [[`More of ${name}`, () => part(one.topic, name, ids, from + PAGE)] as const] : [])]} />}>
                  <Written text={from ? `The next few of ${all.length.toLocaleString()}:` : `${name} has ${all.length.toLocaleString()} answers. Here are the first few:`} />
                </Turn>
              )
            })}
        </div>
        <form onSubmit={send} className="flex shrink-0 items-center gap-2 border-t border-line bg-paper px-3 py-2.5">
          {/* The topics again, once the greeting's offer of them has gone up the conversation. */}
          <button type="button" aria-label="Topics" onClick={menu} disabled={!known} className="nib-tap hidden size-10 phone:grid shrink-0 cursor-pointer place-items-center rounded-full text-muted hover:bg-item-hover hover:text-ink disabled:opacity-40">
            <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
              <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
              <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
              <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
            </svg>
          </button>
          <label className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full bg-item-active px-3.5 text-muted">
            <svg aria-hidden width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <circle cx="11" cy="11" r="6" />
              <path d="M20 20l-4.5-4.5" />
            </svg>
            <input
              ref={field}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              aria-label="Ask Inkwell"
              placeholder="Ask Inkwell"
              autoCapitalize="sentences"
              enterKeyHint="send"
              className="min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-muted pointer-coarse:text-[16px]"
            />
          </label>
          <button type="submit" aria-label="Ask" disabled={!known || !question.trim()} className="nib-tap grid size-10 shrink-0 cursor-pointer place-items-center rounded-full bg-accent text-paper disabled:cursor-default disabled:opacity-40">
            <svg aria-hidden width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 19V5M6 11l6-6 6 6" />
            </svg>
          </button>
        </form>
      </div>
    </div>
  )
}

/**
 * One thing Inkwell says, and under it what to go on to, each coming in
 * `after` so long (index.css .nib-buddy-said): a moment after what it
 * answers, or once the one before it has been written out. With a `label`,
 * a piece of its own, as an answer is.
 */
function Turn({ after = 200, old = false, label, replies, children }: { after?: number; old?: boolean; label?: string; replies?: ReactNode; children: ReactNode }) {
  return (
    <div className={`contents ${old ? 'nib-buddy-old' : ''}`} style={{ '--after': `${after}ms` } as CSSProperties}>
      {label ? (
        <article aria-label={label} className={said}>
          {children}
        </article>
      ) : (
        <div className={said}>{children}</div>
      )}
      {replies}
    </div>
  )
}

/**
 * What to go on to, as buttons: in a row; one under another for questions,
 * with how many each holds when it's a part; or square, for letters.
 */
function Replies({ label, items, column = false, letters = false }: { label: string; items: (readonly [string, () => void, string?])[]; column?: boolean; letters?: boolean }) {
  return (
    <div role="group" aria-label={label} className={`nib-buddy-said nib-buddy-replies flex max-w-full gap-1.5 self-start ${column ? 'flex-col items-start' : 'flex-wrap'} ${letters ? 'max-w-[320px]' : ''}`}>
      {items.map(([name, onClick, count]) => (
        // With its count, named as the topics down the side are: it read as "Writing101" (the audit of 2026-11-29).
        <button key={name} onClick={onClick} aria-label={count ? `${name}, ${count} answers` : undefined} className={letters ? `${reply} grid size-10 place-items-center px-0 text-[15px]` : reply}>
          {name}
          {count && <span className="ml-2 font-normal text-muted">{count}</span>}
        </button>
      ))}
    </div>
  )
}

/** An answer, under what asked it: with the question it found, and where it was found. Small talk is just said. */
function Shown({ said: { answer, gift }, answers, old = false, replies }: { said: Extract<Said, { kind: 'answer' }>; answers: number; old?: boolean; replies: ReactNode }) {
  const talk = answer.topic === 'talk'
  return (
    <div className={`contents ${old ? 'nib-buddy-old' : ''}`} style={{ '--after': '200ms' } as CSSProperties}>
      <article aria-label={answer.q} className={said}>
        {!talk && <h3 className="text-[13px] font-semibold text-muted">{answer.q}</h3>}
        <AnswerText text={answer.a} />
        {/* Its keepsake, handed over once the story's told (index.css .nib-buddy-gift). */}
        {gift && (
          <div role="note" className="nib-buddy-gift mt-3 flex items-center gap-3 rounded-xl bg-paper p-2.5">
            <StampArt stamp={inkwellStamp(gift)} width={48} />
            <p className="text-[13px] leading-[1.5] text-muted">For listening, my own stamp. It’s with the keepsakes in the Stampbook.</p>
          </div>
        )}
      </article>
      {/* Not made up as it's asked: found among those written beforehand, here. */}
      {!talk && <p className="nib-buddy-said nib-buddy-replies -mt-1 ml-1.5 self-start text-[11.5px] text-muted">Found among {answers.toLocaleString()} written answers, on this device</p>}
      {replies}
    </div>
  )
}

/**
 * Words that come one after another, as if being written (index.css
 * .nib-buddy-word), all of it in the page at once for a screen reader. Each
 * a `step` after the last, the whole of it in about a second however long.
 */
function written(text: string) {
  const total = text.split(/\s+/).filter(Boolean).length
  let at = 0
  return {
    style: { '--step': `${Math.min(30, 1100 / Math.max(1, total))}ms` } as CSSProperties,
    words: (line: string) =>
      line.split(/(\s+)/).map((part, index) =>
        part.trim() ? (
          <span key={index} className="nib-buddy-word" style={{ '--w': at++ } as CSSProperties}>
            {part}
          </span>
        ) : (
          part
        ),
      ),
  }
}

function Written({ text, className = '' }: { text: string; className?: string }) {
  const { style, words } = written(text)
  return (
    <p style={style} className={className}>
      {words(text)}
    </p>
  )
}

/** An answer's paragraphs; in one, a run of lines starting "- " is a list, and any other line words of its own. Written out. */
function AnswerText({ text }: { text: string }) {
  const runs = text.split('\n\n').flatMap((paragraph) =>
    paragraph.split('\n').reduce<{ listed: boolean; lines: string[] }[]>((all, line) => {
      const listed = line.startsWith('- ')
      const last = all.at(-1)
      if (last && listed && last.listed) last.lines.push(line.slice(2))
      else all.push({ listed, lines: [listed ? line.slice(2) : line] })
      return all
    }, []),
  )
  const { style, words } = written(text)
  return (
    <div style={style}>
      {runs.map((run, index) =>
        run.listed ? (
          <ul key={index} className="mt-1.5 list-disc pl-5">
            {run.lines.map((line) => (
              <li key={line} className="mt-1">
                {words(line)}
              </li>
            ))}
          </ul>
        ) : (
          <p key={index} className="mt-1.5">
            {words(run.lines[0])}
          </p>
        ),
      )}
    </div>
  )
}
