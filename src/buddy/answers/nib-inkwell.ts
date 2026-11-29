import type { Answer } from '../search'

/** How to do things in Nib: Inkwell, the writing buddy. Each one checked against the app as it is: the words of its buttons and commands, where they are, and what's Nib Plus. */
export const NIB_INKWELL: Answer[] = [
  {
    id: 'nib-buddy-what',
    topic: 'nib',
    q: 'What can I ask Inkwell?',
    also: ['ask the buddy', 'writing buddy', 'what does the nib in the corner do', 'buddy topics', 'inkwell topics'],
    // "Help", said to it in a conversation (components/BuddyAsk), is answered by this too.
    when: /^(help|help me|what can (you|i) (do|ask)( you)?|what do you (do|know)( about)?|what (should|can) i ask( you)?|how does (this|it) work|what is this|what are you for)$/,
    a: 'Ask it about Nib, or about writing, in your own words, and send: it finds the written answer closest to what you asked, and offers a few to ask next. Its topics are Using Nib, Grammar, Punctuation, Word pairs, Style, Story, Kinds of writing, Poetry, Getting published and Getting unstuck: on a phone, from the button by where you type, and down the side on an iPad or a Mac. Ask it for a prompt for something to write from, and ask who it is for its story, then what happened next.',
    see: ['nib-buddy-ai'],
  },
  {
    id: 'nib-buddy-ai',
    topic: 'nib',
    q: 'Is Inkwell AI?',
    also: ['does the buddy use ai', 'chatbot', 'does the buddy send my questions anywhere', 'does inkwell send my questions anywhere'],
    a: 'No. Its answers are written ones, kept in the app, and what you ask is matched to them on your device. Nothing you ask leaves the device, and it doesn’t read your writing. It’s free.',
  },
  {
    id: 'nib-buddy-back',
    topic: 'nib',
    q: 'How do I bring Inkwell back?',
    also: ['where did the buddy go', 'turn the buddy on', 'buddy missing', 'where did inkwell go', 'turn inkwell on'],
    a: 'In Settings → Help & about, turn on Inkwell, and the nib comes back to its corner at the bottom left. It steps away in focus mode, and on an iPhone or iPad while you’re typing, then comes back. It’s on or off for each device.',
    see: ['nib-buddy-off'],
  },
  {
    id: 'nib-buddy-off',
    topic: 'nib',
    q: 'How do I turn Inkwell off?',
    also: ['hide the buddy', 'turn the writing buddy off', 'hide inkwell', 'get rid of the nib in the corner'],
    a: 'In Settings → Help & about, turn off Inkwell. It goes from its corner on this device, and you can turn it on again there whenever you like.',
  },
  // Inkwell's own story, in its own voice (asked for 2026-11-13: "The last drop"); its conversation's Who are you? opens it too (components/BuddyAsk).
  {
    id: 'nib-inkwell-story',
    topic: 'nib',
    q: 'Who are you?',
    also: ['what are you', 'where do you come from', 'what’s your story', 'tell me about yourself', 'who is inkwell', 'why are you called inkwell', 'inkwell’s backstory', 'how did inkwell start'],
    a: 'I was the last drop of ink in an old inkwell, on the desk of a writer who wrote every night.\n\nOne night she stopped in the middle of a sentence, put her pen down, and didn’t come back to it. Her story was never finished, and I stayed at the bottom of the well with the rest of that sentence.\n\nI kept the shape of her pen’s nib, and I learned to wait.\n\nNow I sit in the corner while you write. I won’t write your story for you; it’s yours. But I know a good deal about getting to the end of one, so ask me anything, about Nib or about writing.\n\nAnd if you stop in the middle of a sentence, I’ll be here when you come back.',
  },
  // Its conversation (asked for 2026-11-24: Inkwell as one).
  {
    id: 'nib-buddy-topics',
    topic: 'nib',
    q: 'Where are Inkwell’s topics?',
    also: ['inkwell topics', 'browse the topics', 'categories to look through'],
    a: 'It offers them when it greets you. After that, on an iPhone they’re under the button with four squares, beside where you type, and on an iPad or a Mac they run down the side. A topic opens into its parts, a few questions at a time, and Word pairs goes by letter.',
  },
  {
    id: 'nib-buddy-start-over',
    topic: 'nib',
    q: 'How do I start over with Inkwell?',
    also: ['new conversation', 'clear the conversation', 'start again', 'reset the chat'],
    a: 'Press Start over at the top, beside Done. It’s there once you’ve asked something. Inkwell greets you again, and what was said is forgotten. Closing Nib forgets it too.',
  },
  {
    id: 'nib-buddy-keeps',
    topic: 'nib',
    q: 'Does Inkwell keep what I ask it?',
    also: ['does it remember what I asked', 'is my conversation saved', 'chat history', 'where is our conversation kept'],
    a: 'Only while Nib is open, so you can close Inkwell and come back to where you were. It isn’t kept anywhere, not on this device and not anywhere else, and it’s gone when Nib closes or you press Start over.',
    see: ['nib-buddy-ai', 'nib-buddy-start-over'],
  },
  {
    id: 'nib-buddy-prompt',
    topic: 'nib',
    q: 'Can Inkwell give me something to write from?',
    also: ['writing prompt', 'give me a prompt', 'something to write about'],
    a: 'Yes. It greets you with one, and Another prompt gives you another. Ask it for a prompt whenever you like, or on an iPad or a Mac press Something to write from, down the side.',
  },
  {
    id: 'nib-buddy-not-found',
    topic: 'nib',
    q: 'Why didn’t Inkwell know my question?',
    also: ['it doesn’t understand me', 'wrong answer', 'it can’t answer my question'],
    a: 'It finds the nearest of the answers written for it by the words you use, so it only knows what’s in them: Nib, and writing. Try the words you’d look for, like semicolon, chapter or sync, or look through its topics. When nothing’s near, it says so, and offers the topics your words come up in.',
  },
  {
    id: 'nib-buddy-cheers',
    topic: 'nib',
    q: 'Why does Inkwell say things on its own?',
    also: ['speech bubble in the corner', 'cheers me on', 'message by the nib'],
    a: 'Now and then it cheers you on, by its corner: when you come back after three days or more away, meet the day’s goal, take a piece past 1,000 words (or 5,000, 10,000, 25,000, 50,000 or 100,000), or finish a sprint. Once a day at most, and only for what happens while Nib is open. It fades after a few seconds; tap it to open Inkwell.',
  },
  {
    id: 'nib-buddy-offline',
    topic: 'nib',
    q: 'Does Inkwell need the internet?',
    also: ['offline', 'without wifi', 'does it go online'],
    a: 'No. Its answers are in the app and it finds them on your device, so it works anywhere, and nothing is sent.',
  },
  {
    id: 'nib-buddy-story-how',
    topic: 'nib',
    q: 'How do I hear Inkwell’s story?',
    also: ['inkwell’s own story', 'hear its story again', 'the next chapter of inkwell’s story', 'why won’t inkwell tell me the next chapter'],
    a: 'Ask it who it is, or press Who are you? when it greets you; on an iPad or a Mac, it’s down the side too. The first time it tells it, it gives you a stamp of its own, kept with the keepsakes in the Stampbook.\n\nThat’s only the first of eight chapters. Ask it what happened next for the one after: it tells one a day, on a day you’ve written something in Nib. How far you’ve got is kept on this device, and the chapters already told can be heard again whenever the next one isn’t ready.',
    see: ['nib-inkwell-story'],
  },
  {
    id: 'nib-inkwell-delivered',
    topic: 'nib',
    q: 'What is the Delivered stamp?',
    also: ['finish her sentence', 'the end of inkwell’s story', 'delivered keepsake', 'nell’s sentence'],
    a: 'A keepsake for the end of Inkwell’s story. After its last chapter, press Finish her sentence: a new note, Not Known at This Address, begins with the sentence its writer stopped in, with the cursor after her last word. Once you’ve written on past it, the stamp is yours, with the keepsakes in the Stampbook, and Inkwell says so from its corner.\n\nIt’s kept on this device, as Inkwell’s own stamp is.',
    see: ['nib-buddy-story-how', 'nib-keepsakes'],
  },
]
