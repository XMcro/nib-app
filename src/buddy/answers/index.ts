import { CLIPPER_OUT } from '../../lib/clipperOut'
import type { Answer, Topic } from '../search'
import { GRAMMAR } from './grammar'
import { GRAMMAR_SENTENCES } from './grammar-sentences'
import { GRAMMAR_MORE } from './grammar-more'
import { GRAMMAR_WORDS } from './grammar-words'
import { NIB } from './nib'
import { NIB_BOOKS } from './nib-books'
import { NIB_DEVICES } from './nib-devices'
import { NIB_INKWELL } from './nib-inkwell'
import { NIB_ORGANISING } from './nib-organising'
import { NIB_STAMPS } from './nib-stamps'
import { NIB_WRITING } from './nib-writing'
import { POETRY } from './poetry'
import { POETRY_CRAFT } from './poetry-craft'
import { POETRY_MORE } from './poetry-more'
import { PUNCTUATION } from './punctuation'
import { FORMS_EVERYDAY } from './forms-everyday'
import { FORMS_FICTION } from './forms-fiction'
import { FORMS_LIFE } from './forms-life'
import { FORMS_NONFICTION } from './forms-nonfiction'
import { PUBLISHING_AGENTS } from './publishing-agents'
import { PUBLISHING_BUSINESS } from './publishing-business'
import { PUBLISHING_MAGAZINES } from './publishing-magazines'
import { PUBLISHING_SELF } from './publishing-self'
import { PUNCTUATION_MARKS } from './punctuation-marks'
import { PUNCTUATION_MORE } from './punctuation-more'
import { PUNCTUATION_PAUSES } from './punctuation-pauses'
import { PROMPTS_MORE } from './prompts-more'
import { PROMPTS_NEW } from './prompts-new'
import { PROMPTS as SEED_PROMPTS } from './prompts'
import { STORY } from './story'
import { STORY_GENRES } from './story-genres'
import { STORY_PEOPLE } from './story-people'
import { STORY_SHAPE } from './story-shape'
import { STORY_WORLD } from './story-world'
import { STYLE } from './style'
import { STYLE_EDITING } from './style-editing'
import { STYLE_SENTENCES } from './style-sentences'
import { STYLE_VOICE } from './style-voice'
import { TALK } from './talk'
import { UNSTUCK } from './unstuck'
import { UNSTUCK_HABITS } from './unstuck-habits'
import { UNSTUCK_MORE } from './unstuck-more'
import { USAGE } from './usage'
import { USAGE_A_C } from './usage-a-c'
import { USAGE_D_L } from './usage-d-l'
import { USAGE_M_Z } from './usage-m-z'
import { USAGE_MORE } from './usage-more'

/** Word pairs, in the order of the alphabet, to look through. */
const WORD_PAIRS = [...USAGE, ...USAGE_A_C, ...USAGE_D_L, ...USAGE_M_Z, ...USAGE_MORE].sort((a, b) => a.q.localeCompare(b.q))

/** Nib Web Clipper's answers, the extension's, and what names them: out of what Inkwell knows till it's in the browsers' stores (lib/clipperOut). */
const CLIPPER = (answer: Answer) => answer.id.startsWith('nib-clipper')
const held = (answers: Answer[]) =>
  CLIPPER_OUT ? answers : answers.filter((answer) => !CLIPPER(answer)).map((answer) => (answer.see?.some((id) => id.startsWith('nib-clipper')) ? { ...answer, see: answer.see.filter((id) => !id.startsWith('nib-clipper')) } : answer))

/** Everything the writing buddy knows, loaded only once it's opened (components/BuddyAsk). */
export const ANSWERS: Answer[] = held([
  ...NIB,
  ...NIB_WRITING,
  ...NIB_ORGANISING,
  ...NIB_BOOKS,
  ...NIB_DEVICES,
  ...NIB_STAMPS,
  ...NIB_INKWELL,
  ...WORD_PAIRS,
  ...GRAMMAR,
  ...GRAMMAR_WORDS,
  ...GRAMMAR_SENTENCES,
  ...GRAMMAR_MORE,
  ...PUNCTUATION,
  ...PUNCTUATION_PAUSES,
  ...PUNCTUATION_MARKS,
  ...PUNCTUATION_MORE,
  ...STYLE,
  ...STYLE_SENTENCES,
  ...STYLE_VOICE,
  ...STYLE_EDITING,
  ...STORY,
  ...STORY_PEOPLE,
  ...STORY_SHAPE,
  ...STORY_WORLD,
  ...STORY_GENRES,
  ...FORMS_LIFE,
  ...FORMS_NONFICTION,
  ...FORMS_EVERYDAY,
  ...FORMS_FICTION,
  ...POETRY,
  ...POETRY_CRAFT,
  ...POETRY_MORE,
  ...PUBLISHING_AGENTS,
  ...PUBLISHING_MAGAZINES,
  ...PUBLISHING_SELF,
  ...PUBLISHING_BUSINESS,
  ...UNSTUCK,
  ...UNSTUCK_HABITS,
  ...UNSTUCK_MORE,
  ...TALK,
])

const kept = (answers: Answer[]) => (CLIPPER_OUT ? answers : answers.filter((answer) => !CLIPPER(answer))).map((answer) => answer.id)

/**
 * A topic's answers in the parts they're filed in, to look through a part at
 * a time (components/BuddyAsk), each file's few general ones with the part
 * they lean to. Word pairs go by letter, so none of theirs are here.
 */
export const SECTIONS: { topic: Topic; name: string; ids: string[] }[] = [
  { topic: 'nib', name: 'Writing', ids: kept([...NIB, ...NIB_WRITING]) },
  { topic: 'nib', name: 'Organising', ids: kept(NIB_ORGANISING) },
  { topic: 'nib', name: 'Books, sharing and bringing in', ids: kept(NIB_BOOKS) },
  { topic: 'nib', name: 'Look, settings and sync', ids: kept(NIB_DEVICES) },
  { topic: 'nib', name: 'Stamps, coins and the market', ids: kept(NIB_STAMPS) },
  { topic: 'nib', name: 'Inkwell', ids: kept(NIB_INKWELL) },
  { topic: 'grammar', name: 'Verbs, tenses and words', ids: kept([...GRAMMAR_WORDS, ...GRAMMAR_MORE]) },
  { topic: 'grammar', name: 'Sentences', ids: kept([...GRAMMAR, ...GRAMMAR_SENTENCES]) },
  { topic: 'punctuation', name: 'Commas, colons and dashes', ids: kept([...PUNCTUATION, ...PUNCTUATION_PAUSES]) },
  { topic: 'punctuation', name: 'Apostrophes, quotes and the rest', ids: kept([...PUNCTUATION_MARKS, ...PUNCTUATION_MORE]) },
  { topic: 'style', name: 'Sentences and words', ids: kept([...STYLE, ...STYLE_SENTENCES]) },
  { topic: 'style', name: 'Voice, tone and editing', ids: kept(STYLE_VOICE) },
  { topic: 'style', name: 'Revising, editors and feedback', ids: kept(STYLE_EDITING) },
  { topic: 'story', name: 'Characters and dialogue', ids: kept(STORY_PEOPLE) },
  { topic: 'story', name: 'Plot and structure', ids: kept([...STORY, ...STORY_SHAPE]) },
  { topic: 'story', name: 'Narration and setting', ids: kept(STORY_WORLD) },
  { topic: 'story', name: 'Genres', ids: kept(STORY_GENRES) },
  { topic: 'forms', name: 'Essays, memoir and journals', ids: kept(FORMS_LIFE) },
  { topic: 'forms', name: 'Nonfiction', ids: kept(FORMS_NONFICTION) },
  { topic: 'forms', name: 'Blogs, letters, speeches and work', ids: kept(FORMS_EVERYDAY) },
  { topic: 'forms', name: 'Scripts, plays and other forms', ids: kept(FORMS_FICTION) },
  { topic: 'poetry', name: 'Craft and forms', ids: kept([...POETRY, ...POETRY_CRAFT]) },
  { topic: 'poetry', name: 'More forms and kinds of poem', ids: kept(POETRY_MORE) },
  { topic: 'publishing', name: 'Agents and queries', ids: kept(PUBLISHING_AGENTS) },
  { topic: 'publishing', name: 'Magazines and competitions', ids: kept(PUBLISHING_MAGAZINES) },
  { topic: 'publishing', name: 'Publishing it yourself', ids: kept(PUBLISHING_SELF) },
  { topic: 'publishing', name: 'Contracts, rights and readers', ids: kept(PUBLISHING_BUSINESS) },
  { topic: 'unstuck', name: 'Starting and keeping going', ids: kept([...UNSTUCK, ...UNSTUCK_HABITS]) },
  { topic: 'unstuck', name: 'Time, doubt and long projects', ids: kept(UNSTUCK_MORE) },
]

/** Something to write from, when one's asked for. */
export const PROMPTS: string[] = [...SEED_PROMPTS, ...PROMPTS_MORE, ...PROMPTS_NEW]

/** The rest of Inkwell's story, told a chapter a day (components/BuddyAsk). */
export { CHAPTERS, FIRST_CHAPTER, WHAT_NEXT } from './inkwell-story'
