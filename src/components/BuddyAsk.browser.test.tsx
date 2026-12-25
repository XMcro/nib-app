import { afterEach, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { cleanup, render, screen, within } from '@testing-library/react'
import '../index.css'
import { PROMPTS } from '../buddy/answers'
import { know } from '../buddy/search'
import { HER_SENTENCE, keepTalk } from '../lib/buddy'
import { localDay } from '../lib/time'
import { BuddyAsk } from './BuddyAsk'

// What it knows, watched as it's indexed, and otherwise as it is.
vi.mock('../buddy/search', async (importOriginal) => {
  const search = await importOriginal<typeof import('../buddy/search')>()
  return { ...search, know: vi.fn(search.know) }
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  // As if Nib had been closed: the conversation is kept only while it's open.
  keepTalk(null)
})

const field = () => screen.getByRole('textbox', { name: 'Ask Inkwell' })
const says = () => within(screen.getByRole('log', { name: 'What Inkwell says' }))
/** Inkwell's latest answer. */
const answer = async () => (await screen.findAllByRole('article')).at(-1)!
/** The writer's question, sent as Return sends it. */
async function send(question: string) {
  await userEvent.fill(field(), question)
  await userEvent.keyboard('{Enter}')
}
/** A paragraph Inkwell says, written out a word at a time, by the whole of it. */
const paragraph = (text: string | RegExp) => (_: string, element: Element | null) => element?.tagName === 'P' && (typeof text === 'string' ? element.textContent === text : text.test(element.textContent ?? ''))
/** The prompts shown, each written out a word at a time but whole in the page. */
const prompts = () => [...document.querySelectorAll('[role="log"] h3 + p.italic')].map((shown) => shown.textContent!)

describe('a conversation with the writing buddy', () => {
  it('answers what’s sent with the closest answer, under the question, and goes on to one it offers', async () => {
    render(<BuddyAsk />)
    await says().findByRole('group', { name: 'Topics' })
    await send('how do I lock a note')
    expect(says().getByText('how do I lock a note')).toBeTruthy()
    expect((field() as HTMLInputElement).value).toBe('')
    expect((await answer()).getAttribute('aria-label')).toBe('How do I lock a note?')
    expect((await answer()).textContent).toMatch(/choose Lock this note… in the ••• menu/)
    expect(says().getByText(/^Found among [\d,]+ written answers, on this device$/)).toBeTruthy()
    await userEvent.click(within(says().getByRole('group', { name: 'Ask next' })).getByRole('button', { name: 'How do I take the lock off a note?' }))
    expect((await answer()).getAttribute('aria-label')).toBe('How do I take the lock off a note?')
    // What to go on to is offered under the latest answer only.
    expect(says().getAllByRole('group', { name: 'Ask next' })).toHaveLength(1)
    expect(says().queryByRole('group', { name: 'Topics' })).toBeNull()
  })

  it('shows a list as a list, one that follows a line of its own too', async () => {
    render(<BuddyAsk />)
    await says().findByRole('group', { name: 'Topics' })
    await send('my notes disappeared')
    const shown = await answer()
    expect(shown.querySelector('p')!.textContent).toBe('Try these, in turn:')
    expect(within(shown).getAllByRole('listitem').length).toBeGreaterThanOrEqual(3)
    expect(shown.textContent).not.toMatch(/(^|\s)- /)
  })

  // Asked 2026-11-24: a topic looked through in its parts, Word pairs by letter.
  it('offers a topic’s parts, and a part’s questions a few at a time', async () => {
    render(<BuddyAsk />)
    await userEvent.click(await says().findByRole('button', { name: 'Story' }))
    expect(says().getByText(paragraph('Story has 376 answers, in four parts. Where shall we start?'))).toBeTruthy()
    const parts = within(says().getByRole('group', { name: 'Parts of Story' })).getAllByRole('button')
    expect(parts.map((button) => button.textContent)).toEqual(['Characters and dialogue108', 'Plot and structure111', 'Narration and setting110', 'Genres47'])
    await userEvent.click(parts[0])
    const first = within(says().getByRole('group', { name: 'Characters and dialogue' })).getAllByRole('button')
    expect(first.map((button) => button.textContent).slice(0, 2)).toEqual(['How do I create a character?', 'Why do my characters feel flat?'])
    expect(first).toHaveLength(7)
    await userEvent.click(first.at(-1)!)
    expect(says().getByText(paragraph('The next few of 108:'))).toBeTruthy()
    const later = within(says().getByRole('group', { name: 'Characters and dialogue' })).getAllByRole('button')[0]
    expect(first.map((button) => button.textContent)).not.toContain(later.textContent)
    await userEvent.click(later)
    expect((await answer()).getAttribute('aria-label')).toBe(later.textContent)
  })

  it('offers Word pairs by letter, every pair under one at once', async () => {
    render(<BuddyAsk />)
    await userEvent.click(await says().findByRole('button', { name: 'Word pairs' }))
    const letters = within(says().getByRole('group', { name: 'Letters' }))
      .getAllByRole('button')
      .map((button) => button.textContent)
    expect(letters.slice(0, 3)).toEqual(['A', 'B', 'C'])
    expect(letters).not.toContain('X')
    await userEvent.click(says().getByRole('button', { name: 'C' }))
    const pairs = within(says().getByRole('group', { name: 'Word pairs under C' })).getAllByRole('button')
    expect(pairs.length).toBeGreaterThan(20)
    for (const pair of pairs) expect(pair.textContent).toMatch(/^C/)
    expect(says().getByText(paragraph(`${pairs.length} word pairs under C:`))).toBeTruthy()
    await userEvent.click(says().getByRole('button', { name: 'Can or may?' }))
    expect((await answer()).getAttribute('aria-label')).toBe('Can or may?')
  })

  it('gives a part’s questions a few at a time, and the topics again once they’ve gone up', async () => {
    render(<BuddyAsk />)
    await userEvent.click(await says().findByRole('button', { name: 'Poetry' }))
    await userEvent.click(within(says().getByRole('group', { name: 'Parts of Poetry' })).getByRole('button', { name: /^More forms and kinds of poem/ }))
    expect(says().getByText(paragraph(/^More forms and kinds of poem has 34 answers\. Here are the first few:$/))).toBeTruthy()
    await userEvent.click(says().getByRole('button', { name: 'More of More forms and kinds of poem' }))
    expect(says().getByText(paragraph('The next few of 34:'))).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Topics' }))
    expect(within(says().getByRole('group', { name: 'Topics' })).getByRole('button', { name: 'Poetry' })).toBeTruthy()
  })

  it('has its topics down the side on a wider screen, the one being looked through marked, and not on a phone', async () => {
    await page.viewport(1280, 800)
    render(<BuddyAsk />)
    const side = await screen.findByRole('navigation', { name: 'Inkwell’s topics' })
    expect(screen.queryByRole('button', { name: 'Topics' })).toBeNull()
    await userEvent.click(within(side).getByRole('button', { name: /^Story/ }))
    expect(await says().findByRole('group', { name: 'Parts of Story' })).toBeTruthy()
    expect(within(side).getByRole('button', { name: /^Story/ }).getAttribute('aria-current')).toBe('true')
    await userEvent.click(within(side).getByRole('button', { name: 'Who are you?' }))
    expect((await answer()).getAttribute('aria-label')).toBe('Who are you?')
    cleanup()
    // A phone, Nib opened afresh.
    keepTalk(null)
    await page.viewport(390, 844)
    render(<BuddyAsk />)
    await says().findByRole('group', { name: 'Topics' })
    expect(screen.queryByRole('navigation', { name: 'Inkwell’s topics' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Topics' })).toBeTruthy()
  })

  it('says when it doesn’t know, and offers the topics', async () => {
    render(<BuddyAsk />)
    await says().findByRole('group', { name: 'Topics' })
    await send('banana smoothie recipe')
    expect(await says().findByText(paragraph(/^I don’t know that one yet/))).toBeTruthy()
    expect(within(says().getByRole('group', { name: 'Topics' })).getByRole('button', { name: 'Give me a prompt' })).toBeTruthy()
  })

  // Asked 2026-11-24: talked to as well as asked.
  it('answers small talk as said, without a question over it or where it was found', async () => {
    render(<BuddyAsk />)
    await says().findByRole('group', { name: 'Topics' })
    await send('thanks!')
    const shown = await answer()
    expect(shown.getAttribute('aria-label')).toBe('Thank you')
    expect(shown.querySelector('h3')).toBeNull()
    expect(shown.textContent).toBe('You’re welcome. Ask me anything else, whenever you like.')
    expect(says().queryByText(/^Found among/)).toBeNull()
    await send('are you a real person?')
    expect((await answer()).textContent).toMatch(/^No\. I’m a drop of ink/)
    expect(within(says().getByRole('group', { name: 'Ask next' })).getByRole('button', { name: 'Is Inkwell AI?' })).toBeTruthy()
  })

  it('offers the topics its words come up in, for what it can’t answer', async () => {
    render(<BuddyAsk />)
    await says().findByRole('group', { name: 'Topics' })
    await send('banana sonnet smoothie')
    expect(await says().findByText(paragraph(/^I don’t know that one yet\. Its words come up in these/))).toBeTruthy()
    const offered = within(says().getByRole('group', { name: 'Topics' }))
      .getAllByRole('button')
      .map((button) => button.textContent)
    expect(offered[0]).toBe('Poetry')
    expect(offered.slice(-2)).toEqual(['All topics', 'Give me a prompt'])
  })

  it('keeps the conversation while Nib is open, there as it was left, not said again', async () => {
    render(<BuddyAsk />)
    await says().findByRole('group', { name: 'Topics' })
    await send('how do I lock a note')
    await answer()
    cleanup()
    const head = vi.fn((talking: boolean) => <p>{`talking ${talking}`}</p>)
    render(<BuddyAsk head={head} />)
    expect((await says().findByText('how do I lock a note')).classList).toContain('nib-buddy-old')
    expect(getComputedStyle((await answer()).querySelector('.nib-buddy-word')!).animationName).toBe('none')
    expect(screen.getByText('talking true')).toBeTruthy()
    // Not greeted again, and what's said now is said as ever.
    await new Promise((done) => setTimeout(done, 300))
    expect(says().getAllByText(paragraph(/^Hello\./))).toHaveLength(1)
    await send('how do I unlock a note')
    expect(getComputedStyle((await answer()).querySelector('.nib-buddy-word')!).animationName).not.toBe('none')
  })

  // Opened again on a topic being looked through, it fell over: drawing the topic needs what it knows, still loading.
  // Opened again, it showed the conversation from its greeting: the scroll to the latest question ran before anything was drawn.
  it('comes back to where the conversation was left, the latest question in view', async () => {
    const framed = () => (
      <div style={{ height: 420, display: 'flex', flexDirection: 'column' }}>
        <BuddyAsk />
      </div>
    )
    render(framed())
    await says().findByRole('group', { name: 'Topics' })
    for (const question of ['how do I lock a note', 'how do I use a semicolon', 'what is a sonnet']) {
      await send(question)
      await answer()
    }
    cleanup()
    render(framed())
    const latest = await says().findByText('what is a sonnet')
    const log = screen.getByRole('log', { name: 'What Inkwell says' })
    await vi.waitFor(() => expect(log.scrollTop).toBeGreaterThan(0))
    expect(Math.abs(latest.offsetTop - log.scrollTop)).toBeLessThan(40)
  })

  // Docs/audit-2026-11-25.md, Low: its answers were indexed again at every open, 39–48 ms each time.
  it('indexes what it knows once, however often it’s opened, and closed again before it’s loaded', async () => {
    render(<BuddyAsk />)
    cleanup()
    render(<BuddyAsk />)
    await says().findByRole('group', { name: 'Topics' })
    cleanup()
    render(<BuddyAsk />)
    await says().findByRole('group', { name: 'Topics' })
    // Kept for as long as Nib is open, so once in all of this file's tests.
    expect(know).toHaveBeenCalledTimes(1)
  })

  it('comes back to a conversation that was looking through a topic', async () => {
    render(<BuddyAsk />)
    await userEvent.click(await says().findByRole('button', { name: 'Story' }))
    await says().findByRole('group', { name: 'Parts of Story' })
    cleanup()
    render(<BuddyAsk />)
    expect(await says().findByRole('group', { name: 'Parts of Story' })).toBeTruthy()
  })

  it('greets with something to write from, gives another, and one asked for', async () => {
    render(<BuddyAsk />)
    await says().findByRole('group', { name: 'Topics' })
    const [one] = prompts()
    expect(PROMPTS).toContain(one)
    await userEvent.click(says().getByRole('button', { name: 'Another prompt' }))
    const two = prompts().at(-1)!
    expect(PROMPTS).toContain(two)
    expect(two).not.toBe(one)
    await send('give me a writing prompt')
    expect(prompts()).toHaveLength(3)
    expect(says().getAllByText('Something to write from')).toHaveLength(2)
  })

  it('writes an answer out a word at a time, every word in the page from the start', async () => {
    render(<BuddyAsk />)
    await says().findByRole('group', { name: 'Topics' })
    await send('how do I lock a note')
    const shown = await answer()
    const words = [...shown.querySelectorAll<HTMLElement>('.nib-buddy-word')]
    expect(words.length).toBeGreaterThan(5)
    expect(words.map((word) => Number(word.style.getPropertyValue('--w')))).toEqual(words.map((_, index) => index))
    expect(shown.textContent).toMatch(/choose Lock this note… in the ••• menu/)
  })

  it('has the buddy think as a question’s typed, nod at an answer, and not at what it doesn’t know', async () => {
    const onMood = vi.fn()
    render(<BuddyAsk onMood={onMood} />)
    await says().findByRole('group', { name: 'Topics' })
    await userEvent.fill(field(), 'how do I lock a note')
    await vi.waitFor(() => expect(onMood).toHaveBeenLastCalledWith('think'))
    await userEvent.keyboard('{Enter}')
    expect(onMood).toHaveBeenLastCalledWith('nod')
    await send('banana smoothie recipe')
    expect(onMood).toHaveBeenLastCalledWith(null)
  })

  it('draws what’s above it larger till something’s asked', async () => {
    const head = vi.fn((talking: boolean, answers: number | null) => <p>{`${talking} ${answers}`}</p>)
    render(<BuddyAsk head={head} />)
    expect(await screen.findByText(/^false [\d,]+$/)).toBeTruthy()
    await send('how do I lock a note')
    expect(await screen.findByText(/^true [\d,]+$/)).toBeTruthy()
  })

  it('tells the rest of its story after who it is, a chapter a day on a day written, and those told again', async () => {
    render(<BuddyAsk wrote />)
    await says().findByRole('group', { name: 'Topics' })
    // Asked what happened next before it's said who it is: from the beginning.
    await send('what happened next?')
    expect((await answer()).getAttribute('aria-label')).toBe('Who are you?')
    await userEvent.click(within(says().getByRole('group', { name: 'Ask next' })).getByRole('button', { name: 'What happened next?' }))
    expect((await answer()).getAttribute('aria-label')).toBe('Chapter two: Nell')
    expect((await answer()).textContent).toMatch(/^Chapter two: NellHer name was Nell, and she worked behind the counter/)
    expect(JSON.parse(localStorage.getItem('nib-inkwell-chapter')!)).toEqual({ chapter: 2, day: localDay(Date.now()) })
    // One a day, and those told already to hear again.
    await send('tell me more of your story')
    expect(await says().findByText(paragraph('That’s enough of my story for one day. Write tomorrow, and ask me again then.'))).toBeTruthy()
    const told = says().getByRole('group', { name: 'The story so far' })
    expect(within(told).getAllByRole('button').map((button) => button.textContent)).toEqual(['Chapter one: The last drop', 'Chapter two: Nell'])
    await userEvent.click(within(told).getByRole('button', { name: 'Chapter two: Nell' }))
    expect((await answer()).getAttribute('aria-label')).toBe('Chapter two: Nell')
    expect(JSON.parse(localStorage.getItem('nib-inkwell-chapter')!)).toEqual({ chapter: 2, day: localDay(Date.now()) })
  })

  it('waits for something written today, then goes on to the last chapter, with her sentence to finish after it', async () => {
    localStorage.setItem('nib-inkwell-story', '2020-01-01')
    localStorage.setItem('nib-inkwell-chapter', JSON.stringify({ chapter: 7, day: '2020-01-02' }))
    const finish = vi.fn()
    const { rerender } = render(<BuddyAsk onFinish={finish} />)
    await says().findByRole('group', { name: 'Topics' })
    await send('What happened next?')
    expect(await says().findByText(paragraph('That’s a story for after you’ve written something. Write today (a line will do), and ask me again.'))).toBeTruthy()
    rerender(<BuddyAsk wrote onFinish={finish} />)
    await send('and then what?')
    expect((await answer()).getAttribute('aria-label')).toBe('Chapter eight: The rest of the sentence')
    expect((await answer()).textContent).toContain(`‘${HER_SENTENCE}’`)
    expect(within(says().getByRole('group', { name: 'Ask next' })).getAllByRole('button').map((button) => button.textContent)).toEqual(['Finish her sentence'])
    await userEvent.click(within(says().getByRole('group', { name: 'Ask next' })).getByRole('button', { name: 'Finish her sentence' }))
    expect(finish).toHaveBeenCalledTimes(1)
    await send('what happened next')
    expect(await says().findByText(paragraph('That’s all of it. The rest of the sentence is yours.'))).toBeTruthy()
    expect(within(says().getByRole('group', { name: 'Ask next' })).getByRole('button', { name: 'Finish her sentence' })).toBeTruthy()
    expect(within(says().getByRole('group', { name: 'The story so far' })).getAllByRole('button')).toHaveLength(8)
  })

  it('brings what was just asked to the top of the conversation, under whatever is above it', async () => {
    render(
      <div style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', height: 600 }}>
        <BuddyAsk wrote head={() => <div style={{ height: 160, flexShrink: 0 }}>Inkwell</div>} />
      </div>,
    )
    await says().findByRole('group', { name: 'Topics' })
    await send('who are you?')
    await answer()
    await send('what happened next?')
    expect((await answer()).getAttribute('aria-label')).toBe('Chapter two: Nell')
    const log = screen.getByRole('log', { name: 'What Inkwell says' })
    const asked = says().getByText('what happened next?')
    const below = () => asked.getBoundingClientRect().top - log.getBoundingClientRect().top
    // Once the smooth scroll has settled.
    await expect.poll(async () => {
      const at = below()
      await new Promise((done) => setTimeout(done, 150))
      return at === below() ? at : NaN
    }, { timeout: 3000 }).not.toBeNaN()
    expect(below()).toBeGreaterThanOrEqual(0)
    expect(below()).toBeLessThan(40)
  })
})

// Its field had autoFocus, which ran before the sheet could note what opened it, so closing left the focus on the page's body (the audit of 2026-11-29).
describe('Inkwell opened from the keyboard', () => {
  it('has the field ready, and gives the focus back to what opened it on closing', async () => {
    const { BuddyPanel } = await import('./Buddy')
    render(<button>Inkwell</button>)
    const opener = screen.getByRole('button', { name: 'Inkwell' })
    opener.focus()
    const panel = render(<BuddyPanel onClose={() => {}} />)
    await expect.poll(() => document.activeElement).toBe(field())
    panel.unmount()
    expect(document.activeElement).toBe(opener)
  })
})

// Its parts read as "Writing101" (the audit of 2026-11-29): the count is said as answers, as the topics down the side are.
describe('a topic’s parts', () => {
  it('are named with how many answers each holds', async () => {
    render(<BuddyAsk />)
    await userEvent.click(await screen.findByRole('button', { name: 'Using Nib' }))
    const parts = within(await screen.findByRole('group', { name: 'Parts of Using Nib' })).getAllByRole('button')
    expect(parts.length).toBeGreaterThan(1)
    for (const part of parts) expect(part.getAttribute('aria-label')).toMatch(/^.+, [\d,]+ answers$/)
  })
})
