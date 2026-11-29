import type { Answer } from '../search'

/** Keeping going: time, habits, doubt, deadlines, challenges and retreats, sharing, long projects, and hard times. */
export const UNSTUCK_MORE: Answer[] = [
  // Time
  {
    id: 'unstuck-carer',
    topic: 'unstuck',
    q: 'How do I write when I’m caring for someone?',
    also: ['writing as a carer', 'looking after an elderly relative and trying to write', 'caring for a family member with no time to write'],
    a: 'In small, protected pieces, and with a lot of kindness to yourself. Caring takes time and attention, and leaves you tired in a way that has little to do with hours. Aim low: a few lines while they sleep, notes on your phone in a waiting room, one longer session a week if someone can cover.\n\nKeep a note of where you are in the project, so any spare ten minutes goes straight to the work. And let the target bend with the weeks. In some seasons writing is what keeps you yourself; in others it waits, and that’s fine.',
    see: ['unstuck-ten-minutes', 'unstuck-hard-time'],
  },
  {
    id: 'unstuck-shifts',
    topic: 'unstuck',
    q: 'How do I write when my working hours keep changing?',
    also: ['shift work and writing', 'irregular hours and no writing routine', 'my rota changes every week'],
    a: 'Tie writing to something that happens every day whatever the hours, rather than to the clock: after you wake, before your first meal, on the journey home. The time moves; the moment stays.\n\nAt the start of each week, look at the rota and pencil in sessions where they fit, even short ones. Keep two kinds of work ready, one for when you’re fresh and one for tired days, like notes or rereading. Count sessions in a week rather than days in a row.',
    see: ['unstuck-habit-anchor', 'unstuck-routine'],
  },
  {
    id: 'unstuck-ten-minutes',
    topic: 'unstuck',
    q: 'What can I write in ten minutes?',
    also: ['only have ten minutes to write', 'writing in tiny gaps in the day', 'five spare minutes'],
    a: 'More than it seems, if you know beforehand what it’s for. Keep a list of small jobs:\n\n- the next few lines of a scene you’re in the middle of\n- a description of one place or face\n- three things that could happen next\n- a line of dialogue you overheard today\n- rereading yesterday’s page and fixing one thing\n\nTen minutes a day is over an hour a week. Leave a note of what’s next each time, so the following ten minutes start straight away.',
    see: ['unstuck-session-length', 'unstuck-stop-for-day'],
  },

  // A routine that lasts
  {
    id: 'unstuck-routine-lapse',
    topic: 'unstuck',
    q: 'Why does my writing routine keep falling apart?',
    also: ['can’t stick to a writing routine', 'my routine lasts a week then stops', 'keep breaking my routine'],
    a: 'Usually because it was built for a perfect week, and few weeks are. Look at where it broke: a time that kept being taken, a target that felt like a reproach, a session too long to face after a tiring day.\n\nThen shrink it to what you’d manage in a bad week, and add a fallback: “If I miss the morning, ten minutes before bed.” Decide now how you’ll restart after a holiday or an illness. A routine that bends survives; one that has to be perfect breaks.',
    see: ['unstuck-routine', 'unstuck-habit-anchor'],
  },
  {
    id: 'unstuck-habit-anchor',
    topic: 'unstuck',
    q: 'How do I tie writing to something I already do?',
    also: ['habit stacking', 'pairing it with my morning coffee', 'a cue to start writing'],
    a: 'Pick something you do every day without thinking, and put your session straight after it: the first coffee, the children’s bedtime, the train pulling out. The old routine becomes the cue, so you don’t have to decide each time.\n\nKeep the start tiny, a sentence or two, so it’s easy to keep, and set things up the night before: the file open, the notebook by the kettle. After a few weeks the coffee starts to feel like the signal to begin.',
    see: ['unstuck-routine', 'unstuck-ritual'],
  },

  // Distractions and putting it off
  {
    id: 'unstuck-offline',
    topic: 'unstuck',
    q: 'Should I turn off the internet while I write?',
    also: ['writing offline', 'disconnect from the internet for a session', 'wifi off for a writing session'],
    a: 'Many writers find it the single biggest help. Online, every question can be answered at once, and each answer leads to another; an hour goes and the scene hasn’t moved.\n\nTry it for a session: wifi off, phone elsewhere. When you need a fact, leave a marker in the text, like TK or [check], and look everything up later in one go. If you need the internet for the work itself, give it a set time at the end of the session, not the start.',
    see: ['unstuck-distracted', 'story-research-much'],
  },
  {
    id: 'unstuck-chores',
    topic: 'unstuck',
    q: 'How do I stop my to-do list pulling me away from writing?',
    also: ['chores distract me from writing', 'can’t write until the house is tidy', 'thinking about everything else I should be doing'],
    a: 'Write it down before you start. A quick list of everything nagging at you takes it out of your head, so it stops tapping you on the shoulder. It’ll still be there in an hour.\n\nThen let writing come first, before the house gets its chance. The dishes are never finished, so waiting for them means waiting for ever. If one thing really is urgent, do just that, and come straight back.',
    see: ['unstuck-distracted', 'unstuck-priority'],
  },
  {
    id: 'unstuck-avoid-love',
    topic: 'unstuck',
    q: 'Why do I avoid writing when I love it?',
    also: ['I want to write but never do', 'putting off the thing I care about most', 'love writing but always find excuses'],
    a: 'Because it matters. Something you care about can disappoint you; while it stays unwritten, it stays perfect in your head. So the mind finds jobs that feel useful, and the writing waits.\n\nIt helps to make the stakes smaller: this session is only practice, nobody will read it, it’s allowed to be dull. And to make the start smaller still: open the file and write one line. The fear is loudest just before you begin, and much quieter ten minutes in.',
    see: ['unstuck-procrastination', 'unstuck-perfectionism'],
  },
  {
    id: 'unstuck-overplanning',
    topic: 'unstuck',
    q: 'Am I planning too much instead of writing?',
    also: ['endless planning and no writing', 'worldbuilding instead of writing the book', 'outlining for ever and never starting'],
    a: 'Perhaps, if the plan keeps growing and the draft doesn’t start. Planning feels like progress and carries no risk: no sentence has to be good. But some questions can only be answered by writing.\n\nA test: could you write the first scene tomorrow? If so, start, and plan the rest as you go. Set a date when planning stops, or a rule that every hour of planning earns an hour of drafting. Your notes will still be there when the draft needs them.',
    see: ['story-research-much', 'unstuck-feel-like-it'],
  },
  {
    id: 'unstuck-advice-reading',
    topic: 'unstuck',
    q: 'Is reading about writing a way of avoiding it?',
    also: ['reading craft books instead of writing', 'too many books on how to write', 'writing podcasts and no writing'],
    a: 'It can be. Craft books, videos and podcasts are useful, and they feel like work, but they ask nothing of you: you learn about writing without the discomfort of doing it.\n\nA simple rule helps: write first, then read about it. And read with a question from your own draft in mind, like how to handle a flashback, rather than in general. Advice sticks far better when you have a page to try it on.',
    see: ['unstuck-advice', 'unstuck-avoid-love'],
  },

  // Perfectionism and doubt
  {
    id: 'unstuck-taste-gap',
    topic: 'unstuck',
    q: 'Why is my writing worse than the books I love?',
    also: ['my taste is better than my writing', 'I can tell my writing isn’t good enough yet', 'gap between what I want to write and what I write'],
    a: 'Because your taste got there first. Years of reading taught you to recognise good writing long before you could produce it, and that gap is uncomfortable. But it’s also why you can tell what to fix.\n\nThe way across is volume: write a lot, finish things, and let each piece get a little closer. And remember you’re comparing a draft with books that went through years of revision and an editor or two. They were rough once.',
    see: ['unstuck-hate-writing', 'unstuck-comparing'],
  },
  {
    id: 'unstuck-revise-forever',
    topic: 'unstuck',
    q: 'Am I revising for ever because I’m scared to finish?',
    also: ['afraid to send my book out', 'endless revising', 'can’t stop tinkering with my manuscript'],
    a: 'It’s worth asking. If your changes have become small, you swap words back and forth, and readers no longer find much to say, the book may be done and fear is what’s left. While it’s being revised, nobody can turn it down.\n\nSet a date to stop, tell someone, and decide what happens next: a reader, a submission, a drawer. You can keep growing as a writer without keeping this book open. The next one will get the benefit.',
    see: ['style-revise-finished', 'unstuck-perfectionism'],
  },
  {
    id: 'unstuck-who-am-i',
    topic: 'unstuck',
    q: 'Who am I to write about this subject?',
    also: ['not qualified to write about this', 'do I have the right to write about this', 'permission to write about a topic'],
    a: 'Someone who cares enough to do the work. You don’t need a qualification to write about a subject, only curiosity, honesty and care: read widely, ask those who know, and be clear about where your knowledge ends.\n\nIf the subject is someone else’s life or community, listen to those who live it, and think about what you can bring that they can’t. If it’s your own experience, you’re already the authority. The doubt often means you’re taking it seriously, which is a good start.',
    see: ['unstuck-fraud', 'story-sensitivity-reader'],
  },
  {
    id: 'unstuck-still-beginner',
    topic: 'unstuck',
    q: 'Why do I still feel like a beginner after years of writing?',
    also: ['writing for years and still not good', 'years of practice and no progress', 'stopped getting better'],
    a: 'Partly because the work keeps getting harder: as you improve, you take on more, and see more of what’s wrong. Feeling like a beginner can be a sign you’re stretching, not that you’re stuck.\n\nTo check, read something you wrote three or four years ago; most writers are surprised how far they’ve come. If you really have stalled, change how you practise: finish more, find honest readers, try a form you’ve never written, or study one writer closely.',
    see: ['unstuck-better', 'unstuck-old-work'],
  },

  // Comparing and envy
  {
    id: 'unstuck-friend-success',
    topic: 'unstuck',
    q: 'What if another writer’s success makes me jealous?',
    also: ['jealous of a writer I know', 'someone I know got published and I didn’t', 'hard to be happy for a friend’s book deal'],
    a: 'It’s normal, and it doesn’t make you a bad person. Envy is usually a sign of what you want, so look at it honestly: is it the book deal, the time they have, the confidence they write with?\n\nCongratulate them, and mean the part you can. Then take the energy back to your own work. Their success doesn’t take a place from you; a writer further along can share what they learned, and is proof that it can be done.',
    see: ['unstuck-comparing', 'unstuck-behind'],
  },
  {
    id: 'unstuck-social-feeds',
    topic: 'unstuck',
    q: 'Why does social media make me feel behind as a writer?',
    also: ['other writers’ word counts on my feed', 'book deal announcements make me feel bad', 'everyone else is writing more than me'],
    a: 'Because you’re seeing everyone’s best days at once: the deals, the finished drafts, the five-thousand-word Saturdays. Nobody posts the week they wrote nothing, and you’re setting all of that against your ordinary Tuesday.\n\nNotice how you feel after scrolling. If it’s worse, scroll less: mute words, unfollow kindly, keep writing time and feed time far apart. Follow writers who talk about the work itself, not only the wins.',
    see: ['unstuck-comparing', 'unstuck-distracted'],
  },
  {
    id: 'unstuck-behind',
    topic: 'unstuck',
    q: 'What if I’m behind where I hoped to be as a writer?',
    also: ['thought I’d have written a book by now', 'running out of time to be a writer', 'not where I expected to be with my writing'],
    a: 'Many writers are; plans made at twenty rarely survive a life. There’s no schedule, and plenty of writers published their first book in their forties, fifties or later.\n\nLet the old timetable go and set one for the next few months instead: a draft, a story finished, a habit kept. Looking back over that is more useful than staring at the gap. The years that took you elsewhere also gave you things to write about.',
    see: ['unstuck-too-old', 'unstuck-slow'],
  },

  // Motivation over a long project
  {
    id: 'unstuck-excitement-fades',
    topic: 'unstuck',
    q: 'Why does my excitement fade a few chapters in?',
    also: ['lose interest after the first few chapters', 'love starting a story, then it goes flat', 'the spark wears off my novel'],
    a: 'Because the opening is pure possibility, and by chapter four you’re making choices, which close doors. The book in your head was perfect; the one on the page is real, and real is harder. Nearly every writer hits this.\n\nTreat it as a stage, not a verdict. Write towards the next scene you’re looking forward to, and keep a note of what first excited you to reread on flat days. The second wind often comes once the story surprises you.',
    see: ['unstuck-middle', 'unstuck-lost-interest'],
  },
  {
    id: 'unstuck-years-long',
    topic: 'unstuck',
    q: 'How do I keep going on a book that takes years?',
    also: ['novel taking years to write', 'losing momentum on a long book', 'years on the same novel'],
    a: 'Break it into pieces you can finish in weeks: a part, a draft, a round of revision. Mark each one done. A book that takes years is a long string of shorter projects.\n\nLet the book change as you do. Over years your ideas move on; let the story keep up rather than staying faithful to the first plan. And keep something small on the side, a story or a poem, so you remember the feeling of finishing.',
    see: ['unstuck-big-project', 'unstuck-motivated'],
  },

  // Rest
  {
    id: 'unstuck-rest-or-push',
    topic: 'unstuck',
    q: 'How do I know if I need rest or just a push?',
    also: ['am I lazy or tired', 'should I force myself to write', 'rest or keep going with my writing'],
    a: 'Try starting. Give it ten honest minutes: if the work warms up and you’re glad you began, it was resistance, and pushing was right. If you’re still dragging, it’s often tiredness, and rest will do more.\n\nLook at the pattern, too. One reluctant day is normal. Weeks of dread, poor sleep, or no pleasure in things you used to enjoy is something else, and pushing makes it worse. Rest then, and talk to someone you trust, or a doctor, if it doesn’t lift.',
    see: ['unstuck-burnout', 'unstuck-feel-like-it'],
  },
  {
    id: 'unstuck-thinking-counts',
    topic: 'unstuck',
    q: 'Does thinking about my story count as writing?',
    also: ['daydreaming about my book', 'working on my story in my head', 'is planning in my head real work'],
    a: 'Yes, up to a point. Much of the work happens away from the page: on walks, in the bath, while the kettle boils. Turning a problem over, imagining a scene, noticing something you could use: all of that feeds the draft.\n\nBut it only counts if it reaches the page in the end. If weeks of thinking haven’t turned into words, the thinking may have become a way to wait. Write down where it’s got to, even as notes, and start.',
    see: ['unstuck-walk', 'unstuck-overplanning'],
  },
  {
    id: 'unstuck-busy-season',
    topic: 'unstuck',
    q: 'How do I keep a project alive through a busy month?',
    also: ['writing during a busy season', 'writing during exams or a crunch at work', 'keeping my book going when life is hectic'],
    a: 'Shrink it rather than stop. Decide on the smallest contact that keeps the story warm, like five minutes of notes most days or rereading a page at bedtime, and hold to that. It’s upkeep, not progress, and that’s enough for now.\n\nBefore the busy weeks begin, write down where you are: what happens next, what you were unsure about. And put a date in the diary for picking it up properly. A planned pause is far easier to come back from than a drift.',
    see: ['unstuck-ten-minutes', 'unstuck-after-break'],
  },

  // Deadlines and accountability
  {
    id: 'unstuck-own-deadline',
    topic: 'unstuck',
    q: 'How do I keep a deadline I set myself?',
    also: ['self-imposed deadline', 'my own deadline for finishing a draft', 'sticking to a personal writing deadline'],
    a: 'Make it feel real. A deadline only you know about is easy to move, so tell someone, and give it a reason: a reading, a competition, a friend expecting the draft. Break it into weekly steps, so you know by the second week if you’re slipping, not the last.\n\nAnd make it possible. If a date keeps sliding, it may be too tight for the life you have. Move it once, honestly, and keep the new one.',
    see: ['unstuck-missed-deadlines', 'unstuck-accountable'],
  },
  {
    id: 'unstuck-missed-deadlines',
    topic: 'unstuck',
    q: 'What if I keep missing my own deadlines?',
    also: ['missed my writing deadline again', 'always behind my own schedule', 'every deadline I set slips'],
    a: 'Look at the last few: how far over did each one go? If you always take about twice as long as you plan, that’s useful to know. Plan with it next time.\n\nThen ask what the deadline was for. If it was to push you, and you wrote a lot while missing it, it did its job. If it only made you feel bad, try shorter ones, a chapter by the end of the month rather than a book by spring, or count time spent instead of pages.',
    see: ['unstuck-own-deadline', 'unstuck-draft-time'],
  },
  {
    id: 'unstuck-draft-time',
    topic: 'unstuck',
    q: 'How long will my first draft take?',
    also: ['estimate how long to write a novel', 'how long does it take to write a book', 'time to finish a first draft'],
    a: 'Work it out from your own pace, not anyone else’s. Note what you actually produce in a few ordinary weeks, in words or scenes, and divide the length you’re aiming for by that. A first novel often takes longer than the sum suggests, because you stop to work out what happens.\n\nAdd a margin for life, and treat the result as a guess you’ll adjust. Some books take a few months, others several years, and both are normal.',
    see: ['unstuck-own-deadline', 'unstuck-words-a-day'],
  },
  {
    id: 'unstuck-coach',
    topic: 'unstuck',
    q: 'Should I pay for a writing coach?',
    also: ['writing coach', 'book coach', 'hiring someone to keep me writing'],
    a: 'It can help if what you need is structure and someone in your corner: regular check-ins, deadlines, help untangling a stuck plan. It’s less useful if what you need is detailed notes on the writing itself; that’s more an editor’s job.\n\nAsk what they’ve done, talk to writers they’ve worked with, and agree what you’ll get, how often and for how long, before paying. A writing group, or a friend you report to, can give some of the same for free.',
    see: ['unstuck-accountable', 'style-hire-editor'],
  },

  // Challenges
  {
    id: 'unstuck-challenge-kinds',
    topic: 'unstuck',
    q: 'What other writing challenges are there?',
    also: ['writing challenge ideas', 'a poem a day for a month', 'a story a week challenge'],
    a: 'Plenty, and many gentler than fifty thousand words in a month:\n\n- a poem a day for a month\n- a short story a week, or a very short piece a day\n- a set time each day for a hundred days\n- a page a day for a year\n- one essay drafted each month\n\nPick one that stretches you without breaking the rest of your life. You can also make your own with a friend or a small group, and choose the length and the rules.',
    see: ['unstuck-month-challenge', 'unstuck-challenge-behind'],
  },
  {
    id: 'unstuck-challenge-behind',
    topic: 'unstuck',
    q: 'What if I fall behind in a writing challenge?',
    also: ['behind on my word count for the challenge', 'can’t catch up in a writing challenge', 'losing a writing challenge'],
    a: 'Stop trying to catch up all at once. A huge day to close the gap usually leads to a day off after it. Go back to the daily pace, or lower it, and count everything you write.\n\nA challenge is a tool for getting words down, not a test. Ten thousand words you didn’t have last month is still a lot, even if the target was more. Plenty of writers finish short of the goal with a book they’d never have started otherwise.',
    see: ['unstuck-challenge-after', 'unstuck-missed-day'],
  },
  {
    id: 'unstuck-challenge-after',
    topic: 'unstuck',
    q: 'What do I do after a writing challenge ends?',
    also: ['after a month of writing every day', 'keeping going after a writing challenge', 'the draft from a writing challenge'],
    a: 'Rest for a few days first. Then decide about the rhythm and the draft separately. The rhythm: keep a smaller version, if writing daily helped. The draft: let it sit for a few weeks before you read it, then see what you have.\n\nA challenge draft is often rough and unfinished, with good scenes and gaps. Finishing it at a calmer pace is the next job. Don’t judge it by the speed it was written at.',
    see: ['unstuck-after-draft', 'unstuck-challenge-behind'],
  },

  // Retreats
  {
    id: 'unstuck-retreat-worth',
    topic: 'unstuck',
    q: 'Is a writing retreat worth it?',
    also: ['writing retreat', 'going away to write', 'writers’ retreat'],
    a: 'It can be, if you go with a clear aim. Days with no other demands can do weeks of work: finishing a draft, untangling a plot, a long push of revision. Some retreats add teaching and company; others give you a room and leave you alone. Pick the kind you need.\n\nThey vary widely in cost and quality, so read what’s included, talk to writers who’ve been, and check who runs it. If going away isn’t possible, a retreat at home can give you some of the same.',
    see: ['unstuck-retreat-most', 'unstuck-retreat-home'],
  },
  {
    id: 'unstuck-retreat-most',
    topic: 'unstuck',
    q: 'How do I make the most of a writing retreat?',
    also: ['plan for a writing retreat', 'what to take on a writing retreat', 'wasted my writing retreat'],
    a: 'Arrive knowing what you’re there to do: a draft of the last six chapters, say, or a full read-through. Bring the notes and files you need, and leave the rest of your work behind.\n\nSet a rough shape for each day, writing in your best hours and walking or reading in the rest. Sleep well the first night; tiredness eats retreats. And don’t try to cram a year into a week. One big piece of work, done, is a good retreat.',
    see: ['unstuck-retreat-worth', 'unstuck-offline'],
  },
  {
    id: 'unstuck-retreat-home',
    topic: 'unstuck',
    q: 'How do I make a writing retreat at home?',
    also: ['diy writing retreat', 'a writing weekend without going away', 'a weekend of writing at home'],
    a: 'Treat it like going away. Block out the days, tell everyone you’re not available, and set an out-of-office if you need one. Sort out food in advance, so nobody needs you for meals, and do the chores beforehand.\n\nChange the space a little: a different room, a clear desk, the internet off. Plan the days as you would away, with a clear aim and walks between sessions. A library or a borrowed room for a day can help it feel apart from ordinary life.',
    see: ['unstuck-retreat-most', 'unstuck-offline'],
  },
  {
    id: 'unstuck-residency',
    topic: 'unstuck',
    q: 'What is a writing residency?',
    also: ['writers’ residency', 'apply for a residency', 'artist residency for writers'],
    a: 'Time and a place to write, given by an organisation: often a room or a house, sometimes meals or a payment, for anything from a week to a few months. In return you may be asked to give a talk, a reading or a workshop.\n\nMost are applied for, and many are competitive, so you’ll usually send a sample of your writing and a short plan. Some charge a fee. Read carefully what’s offered and what’s asked, and check each one’s rules and deadlines.',
    see: ['unstuck-retreat-worth'],
  },

  // What people think, and showing work
  {
    id: 'unstuck-dark-story',
    topic: 'unstuck',
    q: 'What if people think my dark story is about me?',
    also: ['people will think my villain is me', 'judged for writing about violence', 'what will people think of what I write about'],
    a: 'Some will, and you can’t stop them. Readers often mix up writers with what they write, especially with first-person narrators or dark subjects. But writing a murderer no more makes you one than writing a pilot lets you fly.\n\nIf it comes up, a light answer works: “It’s fiction; that’s rather the point.” Don’t soften the story to manage what people might think. Write the book it needs to be, and decide later who you share it with.',
    see: ['story-narrator-not-me', 'unstuck-family-read'],
  },
  {
    id: 'unstuck-hand-over',
    topic: 'unstuck',
    q: 'What should I say when I give someone my writing to read?',
    also: ['what to say when sharing my writing for the first time', 'stop apologising before I share my work', 'how to ask someone to read my story'],
    a: 'Say what it is and what you’d like: “It’s a first draft of a short story. Could you tell me where you got bored or confused?” That gives them a job, and keeps them from proofreading when you need a reaction.\n\nResist apologising in advance (“it’s probably terrible”); it puts them in the position of reassuring you. Suggest a rough time (“no rush, within a fortnight?”), thank them, and then leave them to read in peace.',
    see: ['style-feedback-ask', 'unstuck-fear-read'],
  },
  {
    id: 'unstuck-share-silence',
    topic: 'unstuck',
    q: 'What if no one says anything after I share my writing?',
    also: ['shared my story and got no response', 'friend never mentioned my writing', 'silence after sending my work to someone'],
    a: 'It stings, and it usually means less than you fear. Friends get busy, forget, don’t know what to say, or worry their reaction won’t be clever enough. Silence is very often about them, not your work.\n\nAfter a reasonable time, ask once, lightly: “No pressure, but did you get a chance to look?” If they did, a specific question (“was the ending clear?”) is easier to answer than “what did you think?” And next time, give a time and a question when you share.',
    see: ['unstuck-hand-over', 'style-beta-silence'],
  },

  // Coming back, abandoned and set-aside projects
  {
    id: 'unstuck-gap-old-new',
    topic: 'unstuck',
    q: 'After a long gap, should I go back to my old project or start something new?',
    also: ['return to my unfinished novel or start fresh', 'old book or new one after time away', 'which project to pick up after a long gap'],
    a: 'Read the old one first, all the way, and notice how you feel. If something in it still pulls at you and you can see how to fix it, go back; the time away has probably sharpened your eye. If it belongs to who you were then, and reading it is a chore, start fresh and take the parts you love.\n\nEither way, start small. A short piece to warm up can make the bigger choice easier.',
    see: ['unstuck-after-break', 'unstuck-return'],
  },
  {
    id: 'unstuck-revive-abandoned',
    topic: 'unstuck',
    q: 'How do I bring an abandoned book back to life?',
    also: ['rescue an old novel', 'finishing a book I gave up on years ago', 'reviving an unfinished manuscript'],
    a: 'Start by finding out why you stopped. Read it through, then write a page to yourself: what still works, and where it went wrong, whether a plot you couldn’t solve, a character you never understood, or a life that got in the way.\n\nThen make a plan that fixes that one thing before you write more. You may need to rewrite from an earlier point, or change something big, like the narrator or the ending. Keep what still lives, and let the rest go.',
    see: ['unstuck-drawer', 'unstuck-gap-old-new'],
  },
  {
    id: 'unstuck-set-aside',
    topic: 'unstuck',
    q: 'Can I put a project away without giving up on it?',
    also: ['setting a book aside for now', 'shelving a novel for a while', 'pausing a project'],
    a: 'Yes. Setting something aside is a decision about now, not for ever. Sometimes a book needs you to grow before you can write it, or needs a skill, an experience or a different idea to finish it.\n\nPut it away properly: a note of where it stands, what wasn’t working and what you hoped it would be. Keep the files where you’ll find them. Then turn fully to the next thing, without guilt. Plenty of writers have gone back to a shelved book years later and finished it.',
    see: ['unstuck-give-up', 'unstuck-revive-abandoned'],
  },
  {
    id: 'unstuck-unpublished',
    topic: 'unstuck',
    q: 'Is a book wasted if it’s never published?',
    also: ['wrote a novel that won’t be published', 'my book didn’t sell', 'unpublished novel in a drawer'],
    a: 'No. Writing it made you a better writer, and nobody can take that away. Many writers’ first finished books stay unpublished, and the books that come later are built on them.\n\nIt can still have a life: some writers return to a first book with more skill, others reuse its characters or best scenes, and some share it with a few chosen readers. And it was worth doing for itself. You made a whole book, and that’s rarer than it sounds.',
    see: ['unstuck-drawer', 'unstuck-pointless'],
  },

  // Juggling
  {
    id: 'unstuck-work-writing',
    topic: 'unstuck',
    q: 'How do I write for myself when my job is writing?',
    also: ['writing all day at work with nothing left for my own', 'copywriter writing a novel', 'journalist with my own writing project'],
    a: 'Make your own writing feel different from the job. Write at another time of day, in another place, even with another tool: a notebook if work is a screen. Some find mornings before work best, while their words are still their own.\n\nExpect the job to cross over. Speed, clarity and meeting deadlines all help. But the work voice can creep in: the tidy summary, the safe phrase. Read your own pages aloud and listen for it.',
    see: ['unstuck-job', 'style-voice-find'],
  },

  // The middle of a novel
  {
    id: 'unstuck-whole-book-head',
    topic: 'unstuck',
    q: 'What if I can’t keep track of my whole novel while drafting?',
    also: ['can’t hold my whole book in my head', 'losing track of my own plot', 'forgot what happened earlier in my draft'],
    a: 'Few writers can hold a whole novel in their head, so keep it on paper instead. A running list of scenes, one line each, written as you go, is a map you can glance at: what happened, in which chapter, to whom.\n\nAdd a short page of loose threads: promises made, clues dropped, questions raised. Look at it before each session. When you finish the draft, it becomes a ready-made outline for revision.',
    see: ['unstuck-between-sessions', 'style-continuity'],
  },
  {
    id: 'unstuck-changed-midway',
    topic: 'unstuck',
    q: 'My story changed halfway through. Do I go back and fix the start?',
    also: ['story changed direction mid-draft', 'new idea halfway means the beginning is wrong', 'fix the beginning now or after the draft'],
    a: 'Usually not yet. Write a note at the top of the draft, “Tom is now her brother, not her friend”, and carry on as if the early chapters already said so. The rest of the draft will change your mind about more things, so fixing the start now means fixing it again later.\n\nThe exception is a change so big you can’t write forward without seeing it on the page. Then rewrite the start roughly, just enough to stand on, and keep going.',
    see: ['unstuck-restarting', 'style-revise-ripple'],
  },

  // Losing faith
  {
    id: 'unstuck-idea-silly',
    topic: 'unstuck',
    q: 'What if my idea seems silly now I’m halfway in?',
    also: ['my story idea feels stupid now', 'lost faith in my premise', 'my plot seems ridiculous'],
    a: 'Nearly every idea looks thin by the middle. You’ve lived with it for months, and familiarity makes anything seem obvious. Readers will meet it fresh.\n\nTry telling it to someone in two sentences and watch their face, or write the blurb for the back cover as if for a stranger. If it still interests you, that was tiredness talking. If not, ask what would make it interesting again: higher stakes, an odder angle, the secret you haven’t used yet.',
    see: ['unstuck-confidence', 'unstuck-excitement-fades'],
  },
  {
    id: 'unstuck-similar-book',
    topic: 'unstuck',
    q: 'What if a book like mine comes out while I’m writing?',
    also: ['someone just published a book like mine', 'a new novel with the same premise as mine', 'just saw a book with my plot'],
    a: 'It stings, but it’s less of a problem than it feels. Two books on the same idea are rarely the same book: different characters, voices, places and endings. Read it if you can bear to, and notice how different yours is.\n\nIt can even help: it shows there are readers for this kind of story. If they really are close, lean harder on what makes yours yours, rather than on what you share. Then keep going. There’s room for both.',
    see: ['unstuck-idea-done', 'unstuck-idea-silly'],
  },

  // When life is hard
  {
    id: 'unstuck-write-about-it',
    topic: 'unstuck',
    q: 'Should I write about what I’m going through?',
    also: ['writing about a hard time in my life', 'writing to cope', 'writing my feelings down during a difficult time'],
    a: 'If it helps, yes. Many find that putting a hard thing into words, just for themselves, makes it a little easier to hold. Write privately at first, with no thought of an audience, and stop if it stirs up more than it settles.\n\nWhether it ever becomes a piece for others is a separate question, best answered later, with some distance. And writing isn’t a substitute for support: talk to someone you trust too, or a doctor, if it’s more than you can carry.',
    see: ['unstuck-hard-time', 'unstuck-journal'],
  },
  {
    id: 'unstuck-cant-concentrate',
    topic: 'unstuck',
    q: 'What if I can’t concentrate enough to write?',
    also: ['my mind won’t settle to write', 'brain fog and writing', 'poor concentration for writing lately'],
    a: 'Ask for less of yourself. When concentration is poor, from worry, tiredness, grief or illness, long stretches of thinking get hard, but small, concrete jobs are often still possible: a list, a description of one object, reading a page back, a few lines by hand.\n\nShort sessions help, and so does the same quiet place each time. If poor concentration goes on for weeks or comes with other changes, it’s worth talking to a doctor. The writing will wait.',
    see: ['unstuck-ill-tired', 'unstuck-ten-minutes'],
  },
]
