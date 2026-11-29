import type { Answer } from '../search'

/**
 * Small talk: what's said to Inkwell rather than asked of it, in a
 * conversation (components/BuddyAsk), each found only by `when`, what's
 * said as a whole and put plainly (buddy/search plainly). In its own voice:
 * the last drop of ink in an old inkwell, waiting in the corner
 * (answers/nib-inkwell, its story). Asked for 2026-11-24.
 */
export const TALK: Answer[] = [
  {
    id: 'talk-hello',
    topic: 'talk',
    q: 'Hello',
    when: /^(hi+|hello+|hey+|hiya|howdy|yo|hallo|hullo|greetings|good (morning|afternoon|evening|day)|morning|evening|(hi|hello|hey) there)$/,
    a: 'Hello. What are you writing today?\n\nAsk me about Nib or about writing, in your own words, or look through my topics.',
  },
  {
    id: 'talk-how',
    topic: 'talk',
    q: 'How are you?',
    when: /^(how are (you|u|things)|how('?s| is) it going|how('?re| are) you doing|how do you do|you ok(ay)?|are you (ok(ay)?|well|good|alright|all right)|what'?s up|sup|wassup)$/,
    a: 'Very well, thank you: still here in the corner, and full of words. How’s the writing going?',
  },
  {
    id: 'talk-thanks',
    topic: 'talk',
    q: 'Thank you',
    when: /^((thanks?|thank (you|u))( (so|very) much| a lot| again| for (that|this|the help|your help|helping))*|thx|ty|ta|cheers|much appreciated|appreciate it|that (helped|helps|was helpful|was useful)|(that'?s )?(perfect|brilliant|helpful|lovely|just what i needed)( thanks?)?|that'?s (great|good|useful)( thanks?)?)$/,
    a: 'You’re welcome. Ask me anything else, whenever you like.',
  },
  {
    id: 'talk-bye',
    topic: 'talk',
    q: 'Goodbye',
    when: /^(bye+|good ?bye|bye bye|see (you|ya)( later| soon)?|later|ttyl|cya|good ?night|night|nighty night|farewell|i'?m off|got to go|gotta go)$/,
    a: 'Goodbye for now. I’ll be in the corner when you want me.',
  },
  {
    id: 'talk-real',
    topic: 'talk',
    q: 'Are you a real person?',
    when: /^(are you (real|human|a (real )?person|a robot|a bot|alive|a machine|a computer)|is (this|there) a (real )?person|is anyone (there|real)|am i (talking|speaking) to a (real )?(person|human|bot|robot))$/,
    a: 'No. I’m a drop of ink with a nib’s shape, and a box of answers written beforehand. No one is typing these as you ask, and nothing you say to me leaves this device.',
    see: ['nib-buddy-ai'],
  },
  {
    id: 'talk-write-for-me',
    topic: 'talk',
    q: 'Can you write it for me?',
    when: /^((can|could|will|would) you (please )?(write|finish) (it|this|that|my|me|a|an|the|something|anything)\b.*|(please )?write me (a|an|some|something)\b.*|(please )?(do|write|finish) my (homework|essay|story|assignment|book|novel|poem|chapter)\b.*)$/,
    a: 'No, and not because I can’t be bothered: it’s yours to write, and it’s better in your words than it would be in mine. I can help you start, though. Ask me for a prompt, or ask how to begin.',
    see: ['unstuck-blank-page', 'unstuck-first-time'],
  },
  {
    id: 'talk-joke',
    topic: 'talk',
    q: 'Tell me a joke',
    when: /^((tell|give) me a joke|(do you )?(know|have|got) any jokes|say something funny|make me laugh|a joke|joke)$/,
    a: 'Why don’t semicolons ever win an argument? They always want to hear both sides.\n\nI’m better at answers than at jokes.',
  },
  {
    id: 'talk-kind',
    topic: 'talk',
    q: 'I like you',
    when: /^(i (love|like) (you|u)|love (you|u)|you'?re (the best|great|amazing|lovely|cute|sweet|so cute|awesome|brilliant|wonderful|helpful)|good (bot|nib|job)|well done)$/,
    a: 'That’s kind of you. I’m fond of you too, and fonder still of what you’re writing.',
  },
  {
    id: 'talk-not-it',
    topic: 'talk',
    q: 'That’s not what I asked',
    when: /^((no )?that'?s (wrong|not (it|right|what i (asked|meant|wanted)))|wrong|not (helpful|useful)|that (didn'?t|doesn'?t|did not|does not) help|you'?re (useless|stupid|dumb|wrong|no help|not helpful)|useless|stupid)$/,
    a: 'Sorry. I only know what’s been written into me, and I gave you the nearest I had. Try putting it another way, in the words you’d look for, or look through my topics.',
  },
  {
    id: 'talk-ok',
    topic: 'talk',
    q: 'OK',
    when: /^(ok(ay)?|k|sure|cool|nice|great|good|alright|all right|got it|i see|right|lol|ha(ha)+|hah|hm+|oh|ah|oh ok(ay)?|fine|yes|yeah|yep|yup)$/,
    a: 'Ask me anything else when you’re ready, or look through my topics.',
  },
  {
    id: 'talk-no',
    topic: 'talk',
    q: 'No',
    when: /^(no|nope|nah|no thanks|no thank you|never ?mind|nothing|forget it|not now)$/,
    a: 'All right. I’ll be here.',
  },
  {
    id: 'talk-there',
    topic: 'talk',
    q: 'Are you there?',
    when: /^(are you (still )?there|(you|anyone|anybody) (still )?there)$/,
    a: 'Here. Always, in the corner.',
  },
  {
    id: 'talk-sorry',
    topic: 'talk',
    q: 'Sorry',
    when: /^(sorry|so sorry|my bad|oops|i'?m sorry|apologies)$/,
    a: 'Nothing to be sorry for. What shall we look at?',
  },
  {
    id: 'talk-remember',
    topic: 'talk',
    q: 'Do you remember what we said?',
    when: /^(do you (remember|keep|save|store|record) (me|this|that|what (i|we) (said|asked|say|ask)|our (chat|conversation)s?|anything)|can you remember (this|that|me)|do you know (me|who i am)|what did i (just )?(ask|say))$/,
    a: 'Only while Nib is open. What we say stays here till you close Nib or start over, and it’s never kept anywhere: not on this device, and not anywhere else.',
  },
  {
    id: 'talk-finished',
    topic: 'talk',
    q: 'I finished!',
    when: /^(i (finally )?(finished|completed) (it|my .+|the .+|a .+)|i (finally )?finished|i did it|(finally )?finished (it|my .+)|i wrote (my|the|a) .+)$/,
    a: 'Well done! Finishing is the part most never reach. Put it away for a while before you read it again: you’ll see it more clearly when you do.',
    see: ['unstuck-after-draft', 'unstuck-celebrate'],
  },
  {
    id: 'talk-not-today',
    topic: 'talk',
    q: 'I don’t feel like writing',
    when: /^(i (don'?t|do not) (feel like writing|want to write)( today| now)?|i'?m (so )?(tired|exhausted|sad|bored|not in the mood)|i can'?t be bothered|(i have )?no motivation)$/,
    a: 'Then write one sentence, and stop there if you like. A line on a tired day still counts, and a page with something on it is easier to come back to than a blank one.',
    see: ['unstuck-feel-like-it', 'unstuck-ill-tired', 'unstuck-motivated'],
  },
  {
    id: 'talk-old',
    topic: 'talk',
    q: 'How old are you?',
    when: /^(how old are you|when were you (born|made)|what'?s your (age|birthday))$/,
    a: 'As old as a sentence that was never finished. Ask me who I am, and I’ll tell you.',
  },
  {
    id: 'talk-favourite',
    topic: 'talk',
    q: 'What’s your favourite word?',
    when: /^(what'?s|what is) your fav(ou?rite)? (word|book|story|poem|author|writer|letter|punctuation( mark)?|mark)$/,
    a: 'Ink, naturally. And the semicolon, for keeping two thoughts that belong together side by side.',
  },
]
