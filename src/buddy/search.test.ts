import { describe, expect, it } from 'vitest'
import { ANSWERS, PROMPTS, SECTIONS } from './answers'
import { ask, know, nearTopics, related, stem, TOPICS, wordsOf, type Answer } from './search'

const knowledge = know(ANSWERS)
const first = (question: string) => ask(knowledge, question)[0]?.id

describe('a question’s words', () => {
  it('lose the words that say nothing, come down to their stems, and are one with words that mean the same', () => {
    expect(wordsOf('How do I remove the password from my notes?')).toEqual(['delete', 'lock', 'note'])
    expect(wordsOf('Locking, locked, locks')).toEqual(['lock', 'lock', 'lock'])
    expect(wordsOf('A writer’s block')).toEqual(['writer', 'stuck'])
    expect(wordsOf('criticism or critique')).toEqual(['feedback', 'feedback'])
    // Not the small words word pairs are about.
    expect(wordsOf('it’s, its, their, there or they’re')).toEqual(['its', 'its', 'their', 'there', 'theyre'])
    expect(wordsOf('Cliché, naïve, rôle')).toEqual(wordsOf('cliche, naive, role'))
    // An e an ending took, given back to a short stem: not to a longer one, nor one that never had it.
    expect([stem('writing'), stem('shared'), stem('hiding'), stem('noted')]).toEqual([stem('write'), stem('share'), stem('hide'), stem('note')])
    expect([stem('editing'), stem('waited'), stem('fixing')]).toEqual(['edit', 'wait', 'fix'])
    expect(stem('stories')).toBe('story')
    expect(stem('bus')).toBe('bus')
  })
})

describe('what Inkwell says of Nib Plus', () => {
  // Copy draft §40: the marks in Settings → Features, said where the switches are.
  it('says what the Plus and Partly Plus marks on the switches mean', () => {
    expect(ANSWERS.find((answer) => answer.id === 'nib-features')?.a).toContain('A switch marked Plus is part of Nib Plus, and one marked Partly Plus is free, with more in Nib Plus.')
  })
})

describe('asking', () => {
  it('finds the answer however it’s put', () => {
    expect(first('how do i lock a note')).toBe('nib-lock')
    expect(first('Can I password protect a page?')).toBe('nib-lock')
    expect(first('take a note out of the vault')).toBe('nib-unlock')
    expect(first('affect vs effect')).toBe('usage-affect-effect')
    expect(first('when do I use a semicolon')).toBe('punct-semicolon')
    expect(first('its or it’s')).toBe('usage-its')
    expect(first('who or whom')).toBe('usage-who-whom')
    expect(first('their or there')).toBe('usage-their')
    expect(first('oxford comma')).toBe('punct-oxford-comma')
    expect(first('I have writer’s block')).toBe('unstuck-blocked')
    expect(first('rename a character in every chapter of my book')).toBe('nib-book-find')
    expect(first('haiku')).toBe('poetry-haiku')
    // Since Getting published (2026-11-25), a question about agents finds them; Nib's own way to send pages is found by what it is.
    expect(first('send my novel to an agent')).toMatch(/^pub-agent-/)
    expect(first('standard manuscript format')).toBe('nib-manuscript-format')
    // Everyday ones, as they'd be typed.
    expect(first('how do i make a new folder')).toBe('nib-folder-new')
    expect(first('export to word')).toBe('nib-export-word')
    // One note, asked plainly: its own answer, which says where in the ••• menu, not the one for several or a group's (23 December).
    expect(first('how do I export a note')).toBe('nib-export-markdown')
    expect(first('export several notes')).toBe('nib-export-several')
    expect(first('how do I share a note')).toBe('nib-share-draft')
    expect(first('my notes disappeared')).toBe('nib-missing-note')
    expect(first('sync my iphone and mac')).toBe('nib-sync-on')
    expect(first('make the text bigger')).toBe('nib-text-size')
    expect(first('share with my editor')).toBe('nib-share-draft')
    // Writing groups (2026-11-27), as they'd be asked.
    // Starting one in life is the craft answer's, which points to Nib's.
    expect(first('how do I start a writing group')).toBe('unstuck-group-start')
    expect(first('make a writing group in nib')).toBe('nib-groups')
    expect(first('how do i join a writing group')).toBe('nib-groups-join')
    expect(first('share a piece with my group')).toBe('nib-groups-share')
    expect(first('group sprint')).toBe('nib-groups-sprint')
    expect(first('can nib read my group')).toBe('nib-groups-private')
    expect(first('block someone in my group')).toBe('nib-groups-safety')
    expect(first('writing group notifications')).toBe('nib-groups-notifications')
    expect(first('share nib with a friend')).toBe('nib-plus-share')
    expect(first('can I get plus free for telling a friend')).toBe('nib-plus-share')
    expect(first('how do I rate nib')).toBe('nib-rate')
    expect(first('review nib on the app store')).toBe('nib-rate')
    expect(first('give nib five stars')).toBe('nib-rate')
    expect(first('where can I rate the app')).toBe('nib-rate')
    // A review of a book or a film stays the craft answer's.
    expect(first('how do I write a review')).toBe('style-review')
    expect(first('free plus for feedback')).toBe('nib-plus-feedback')
    expect(first('how much is plus')).toBe('nib-plus-buy')
    expect(first('how many words is my book')).toBe('nib-book-length')
    expect(first('could of')).toBe('usage-could-have-could-of')
    expect(first('quotation marks inside or outside')).toBe('punct-full-stop-quotes')
    expect(first('how do I punctuate dialogue')).toBe('punct-dialogue')
    expect(first('is it ok to start a sentence with and')).toBe('grammar-and-but')
    expect(first('possessive of james')).toBe('punct-name-ending-s')
    expect(first('past perfect in a flashback')).toBe('grammar-flashback')
    // Word pairs of small words, set side by side.
    expect(first('which or that')).toBe('usage-that-which')
    expect(first('what or which')).toBe('usage-what-which')
    expect(first('who or that')).toBe('usage-that-who')
    expect(first('I or me')).toBe('usage-i-me')
    expect(first('between you and I')).toBe('usage-i-me')
    expect(first('a or an')).toBe('usage-a-an')
    expect(first('into or in to')).toBe('usage-in-to-into')
    expect(first('we’re or were')).toBe('usage-were-where')
    expect(first('lets or let’s')).toBe('usage-lets')
    expect(first('been or being')).toBe('usage-been-being')
    // The craft, as it'd be typed.
    expect(first('show don’t tell')).toBe('style-show-tell')
    expect(first('how do I write a villain')).toBe('story-villain')
    expect(first('my middle is boring')).toBe('story-middle-sag')
    expect(first('kill your darlings')).toBe('style-darlings')
    expect(first('unreliable narrator')).toBe('story-unreliable')
    expect(first('iambic pentameter')).toBe('poetry-pentameter')
    expect(first('what rhymes with orange')).toBe('poetry-rhyme-find')
    expect(first('how do I start writing a poem')).toBe('poetry-start')
    expect(first('how do I take criticism')).toBe('style-feedback-take')
    expect(first('i have no time to write')).toBe('unstuck-job')
    expect(first('how do I write a condolence note')).toBe('style-condolence')
  })

  // Inkwell's story (asked for 2026-11-13): asked of Inkwell itself, in words the rest can't place, or would place elsewhere.
  it('tells its own story when asked who it is, and only then', () => {
    for (const question of ['Who are you?', 'who r u', 'What are you?', 'Where do you come from?', 'What’s your story?', "what's your backstory", 'Tell me about yourself', 'What’s your name?', 'Who made you?']) {
      expect(first(question), question).toBe('nib-inkwell-story')
    }
    expect(first('What is a story?')).not.toBe('nib-inkwell-story')
    expect(first('who or whom')).not.toBe('nib-inkwell-story')
    expect(first('how do I write a backstory')).not.toBe('nib-inkwell-story')
    expect(first('how do I tell my story')).not.toBe('nib-inkwell-story')
  })

  it('finds by the beginning of the word still being typed', () => {
    expect(first('semic')).toBe('punct-semicolon')
    expect(first('how do I use a semic')).toBe('punct-semicolon')
  })

  it('takes only the word being typed as a beginning, not one before a small word', () => {
    const asked = ask(knowledge, 'is there a synonim for')
    expect(asked.map(({ id }) => id)).toEqual(ask(knowledge, 'is there a synonim for?').map(({ id }) => id))
    expect(asked.filter(({ q }) => /format/i.test(q))).toEqual([])
  })

  it('finds nothing for what it doesn’t know, nor for words that say nothing', () => {
    expect(ask(knowledge, 'banana smoothie recipe')).toEqual([])
    expect(ask(knowledge, 'how do I')).toEqual([])
    expect(ask(knowledge, '')).toEqual([])
  })
})

/**
 * How answers are weighed, on a few made up for it: so what the bank holds,
 * and how its answers are worded, can't change these, nor these how it's written.
 */
describe('weighing answers', () => {
  const answer = (id: string, q: string, a: string, see?: string[]): Answer => ({ id, topic: 'nib', q, a, see })
  const made = know([
    // First, so a tie would put it first: it has "start" only in its text.
    answer('template', 'How do I make a template?', 'Begin with any note, and start from it whenever you like.'),
    answer('folder', 'Can a folder start from a template?', 'Choose one for it in Edit.'),
    answer('both', 'Where do I pick a look?', 'Open Customize, then choose a look.'),
    answer('then', 'Then or than?', 'Than compares, and that is all.'),
    answer('lock', 'How do I lock a note?', 'Use the vault.', ['apart']),
    answer('unlock', 'How do I unlock a note?', 'Open the vault.'),
    answer('mention', 'Where are my notes kept?', 'On this device, every note of them.'),
    answer('apart', 'What is a passcode?', 'Four digits or more.'),
    answer('haiku', 'How do I write a haiku?', 'Three lines.'),
    answer('who-whom', 'Who or whom?', 'Whom has something done to it.'),
    answer('who-that', 'Who or that?', 'For people.'),
    answer('which', 'Which or that?', 'That defines.'),
    answer('a-an', 'A or an?', 'By the sound.'),
  ])
  const ids = (found: Answer[]) => found.map((one) => one.id)

  it('counts a word in an answer’s question over one in its text', () => {
    expect(ids(ask(made, 'start'))[0]).toBe('folder')
  })

  it('counts most of what was asked over one word of it, however rare', () => {
    expect(ids(ask(made, 'then choose'))[0]).toBe('both')
  })

  it('needs at least half the question’s words', () => {
    expect(ask(made, 'banana smoothie haiku recipe')).toEqual([])
    expect(ids(ask(made, 'haiku recipe'))).toEqual(['haiku'])
  })

  it('reads the small words a word pair is about, in a question that sets them side by side', () => {
    expect(ids(ask(made, 'which or that'))).toEqual(['which'])
    expect(ids(ask(made, 'a or an'))[0]).toBe('a-an')
    expect(ids(ask(made, 'who or that'))[0]).toBe('who-that')
    expect(ids(ask(made, 'who or whom'))[0]).toBe('who-whom')
    // Not otherwise: these say nothing yet.
    expect(ask(made, 'how do I')).toEqual([])
    expect(ask(made, 'which one')).toEqual([])
  })

  it('offers next what an answer names, then those near the best, not those sharing a word in passing', () => {
    const found = ask(made, 'how do I lock a note')
    expect(ids(found)[0]).toBe('lock')
    expect(ids(found)).not.toContain('mention')
    const next = related(made, found[0], found)
    expect(ids(next)).toEqual(['apart', 'unlock'])
    expect(ids(ask(made, 'lock note'))).not.toContain('apart')
  })
})

describe('what the buddy knows', () => {
  it('has each answer once, every one it names, and something under every topic', () => {
    const ids = ANSWERS.map((answer) => answer.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const answer of ANSWERS) for (const id of answer.see ?? []) expect(knowledge.byId.has(id), `${answer.id} names ${id}`).toBe(true)
    for (const { topic } of TOPICS) expect(ANSWERS.some((answer) => answer.topic === topic), topic).toBe(true)
    expect(PROMPTS.length).toBeGreaterThan(0)
    expect(new Set(PROMPTS).size).toBe(PROMPTS.length)
  })

  it('finds each answer first by its own question, and near the top by each other way it’s asked', () => {
    for (const answer of ANSWERS) {
      expect(first(answer.q), answer.q).toBe(answer.id)
      for (const also of answer.also ?? []) expect(ask(knowledge, also).slice(0, 3).map((one) => one.id), `${answer.id}: ${also}`).toContain(answer.id)
    }
    // Every question in the bank, some seven thousand: a couple of seconds alone, longer beside the rest of the suite.
  }, 60_000)

  it('is written as Nib writes: curly apostrophes and quotes, no straight ones', () => {
    for (const answer of ANSWERS) for (const text of [answer.q, answer.a, ...(answer.also ?? [])]) expect(text, answer.id).not.toMatch(/['"]/)
    for (const prompt of PROMPTS) expect(prompt).not.toMatch(/['"]/)
  })

  // Asked 2026-11-24: its topics looked through in the parts they're filed in.
  it('sends no one to Settings → Writing for the text’s size, width, spacing, fonts, paragraphs or edges: they are in Look, under Text (the review of 16 December)', () => {
    const stale = ANSWERS.filter((answer) => /Settings → Writing, under Text|font you chose in Settings → Writing/.test(answer.a)).map((answer) => answer.id)
    expect(stale).toEqual([])
    expect(ANSWERS.filter((answer) => answer.a.includes('In Settings → Look, under Text,'))).toHaveLength(6)
  })

  it('has every answer of a topic in parts in one of them, once, and none elsewhere', () => {
    for (const topic of new Set(SECTIONS.map((section) => section.topic))) {
      const filed = SECTIONS.filter((section) => section.topic === topic).flatMap((section) => section.ids)
      expect(new Set(filed).size, topic).toBe(filed.length)
      expect([...filed].sort(), topic).toEqual(ANSWERS.filter((answer) => answer.topic === topic).map((answer) => answer.id).sort())
    }
    expect(SECTIONS.some((section) => section.topic === 'usage')).toBe(false)
  })

  // Asked 2026-11-24: Inkwell as a conversation, and so talked to as well as asked.
  it('answers small talk said as a whole, however it’s put, and only then', () => {
    const said: [string, string][] = [
      ['hi', 'talk-hello'],
      ['Hello, Inkwell!', 'talk-hello'],
      ['Good morning', 'talk-hello'],
      ['how are you?', 'talk-how'],
      ['Thanks so much', 'talk-thanks'],
      ['thank you!!', 'talk-thanks'],
      ['That’s great, thanks', 'talk-thanks'],
      ['bye', 'talk-bye'],
      ['Good night', 'talk-bye'],
      ['Are you a real person?', 'talk-real'],
      ['can you write my essay for me', 'talk-write-for-me'],
      ['Write me a poem about the sea', 'talk-write-for-me'],
      ['help', 'nib-buddy-what'],
      ['What can you do?', 'nib-buddy-what'],
      ['ok', 'talk-ok'],
      ['never mind', 'talk-no'],
      ['tell me a joke', 'talk-joke'],
      ['I finished my novel!', 'talk-finished'],
      ['I don’t feel like writing today', 'talk-not-today'],
      ['do you remember what I said', 'talk-remember'],
    ]
    for (const [words, id] of said) expect(first(words), words).toBe(id)
    // Not in passing: a question with small talk in it is still the question.
    expect(ask(knowledge, 'thanks, how do I lock a note').map((answer) => answer.id)).toContain('nib-lock')
    expect(first('thanks, how do I lock a note')).not.toMatch(/^talk-/)
    expect(first('can you write in bold')).not.toBe('talk-write-for-me')
    // And never by its words.
    for (const words of ['how do I look through the topics', 'what is a good joke in a speech', 'when should I say sorry in a letter']) expect(ask(knowledge, words).some((answer) => answer.topic === 'talk'), words).toBe(false)
    expect(ANSWERS.filter((answer) => answer.topic === 'talk').every((answer) => answer.when)).toBe(true)
  })

  it('offers the topics a question’s words come up in, for what it can’t answer', () => {
    expect(ask(knowledge, 'banana sonnet smoothie')).toEqual([])
    expect(nearTopics(knowledge, 'banana sonnet smoothie')[0]).toBe('poetry')
    expect(nearTopics(knowledge, 'qwxz zzvq')).toEqual([])
    expect(nearTopics(knowledge, 'how do I talk to them')).not.toContain('talk')
  })
})
