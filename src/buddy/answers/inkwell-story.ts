/**
 * The rest of Inkwell's story, after the chapter it tells when it's asked who
 * it is (answers/nib-inkwell `nib-inkwell-story`): chapters two to eight, one
 * a day, on a day written (lib/buddy `nextChapter`), when it's asked what
 * happened next (components/BuddyAsk). Its writer, Nell, and her pages turn
 * up in the Stampbook's tales too. Asked for 2026-11-25; Docs/lore.md has
 * the whole of it.
 */
/** The chapter it tells when it's asked who it is, by name. */
export const FIRST_CHAPTER = 'Chapter one: The last drop'

export const CHAPTERS: { title: string; text: string }[] = [
  {
    title: 'Chapter two: Nell',
    text: 'Her name was Nell, and she worked behind the counter of a little post office at the top of a hill.\n\nAll day she weighed parcels, sold stamps and franked letters with a date stamp that was always a day behind, because nobody remembered to turn the wheel. She knew everyone in the town by their handwriting.\n\nAt night she went home, rolled up the top of an old writing desk, filled her pen from me, and wrote.\n\nEvery night she wrote, she took one stamp from the post office’s tin of spoiled ones (the torn, the smudged, the printed crooked) and stuck it in an exercise book with the date beside it. A bright one for a good night; a plain one for a hard night. But always one.\n\nIf you’ve wondered why Nib gives you stamps, now you know whose idea it was.',
  },
  {
    title: 'Chapter three: The book',
    text: 'She was writing a novel called Not Known at This Address.\n\nIt was about a clerk in the back room of a big city post office, where the letters go that can’t be delivered: the smudged ones, the ones for people who’ve moved, the ones addressed to ‘My love, the house with the blue door’. One morning the clerk decides to deliver them all herself.\n\nNell wrote it for eleven years: a page a night, or a line, but never nothing. The pages lived in the bottom drawer of the desk, the one that sticks. I could see them from the well: a hundred and twelve in the end, and the last one half full.\n\nShe read me the good bits aloud. Ink likes to hear what it’s been part of.\n\nBy the last chapter, the clerk had one letter left, the oldest in the room. And Nell had one chapter left to write.',
  },
  {
    title: 'Chapter four: The night she stopped',
    text: 'It was raining, and the street was asleep. She had one lamp on, and her second cup of tea had gone cold beside her.\n\nShe was writing the last chapter: the clerk walking up the last street, with the last letter, to the last door. Nell wrote slower and slower, the way you do near the end of something you love.\n\nThen she stopped, halfway through a sentence, and put her pen down very gently, as if it might wake someone.\n\nNobody knocked, and she wasn’t ill. I think she was frightened. While the book wasn’t finished it could still be anything, and so it was perfect. Finished, it would only be what it was.\n\nShe said, ‘Tomorrow,’ and rolled the top down.\n\nI’ve heard a lot of writers say tomorrow since. It’s a good word, as long as you only say it once.',
  },
  {
    title: 'Chapter five: Tomorrow',
    text: 'Tomorrow turned into next week, and next week into the spring.\n\nSome nights she came in late, rolled the top up, and read the last page standing, with her coat still on. Once she picked up the pen, turned the last page over, and wrote a line on the back of it. Then she put the pen back, rolled the top down, and I listened to her footsteps going up the stairs.\n\nShe still wrote, mind you: birthday cards, a letter to the paper about the buses, a poem for her sister’s wedding that made the whole room cry. And every day she wrote something, a stamp still went in the book.\n\nJust not that book. The pages stayed in the drawer, the last one stayed half full, and I stayed at the bottom of the well with the rest of the sentence.\n\nInk is patient. It has to be: it can’t go anywhere on its own.',
  },
  {
    title: 'Chapter six: The drawer that sticks',
    text: 'When Nell moved away to be nearer her sister, the desk was too big for the new flat. Two men carried it out to a van, and it went to a junk shop by the station.\n\nThey emptied every pigeonhole first. They tried the bottom drawer, but it stuck, the way it always had, so they shrugged and left it.\n\nSo the pages went to the shop, and so did I.\n\nI spent nine years in that window, under a card that said ‘Roll-top desk, as found’. People rolled the top up and down. A little girl wrote her name in the dust on the lid. Nobody got the drawer open.\n\nBy rights I should have dried up long before. But ink that’s waiting on a sentence doesn’t dry. That’s a fact, or it is now.',
  },
  {
    title: 'Chapter seven: Not known at this address',
    text: 'In the end the desk was bought by a young man who mended old furniture. He had the drawer open in a minute, with a butter knife, and found the pages.\n\nHe read all hundred and twelve that night, sitting on the floor of his workshop. Then he did the right thing: he wrapped them up and posted them to the address on the first page.\n\nThey came back a week later, stamped ‘Not known at this address’ in red, with the date upside down.\n\nSo he mended the drawer, sold the desk, and took the pages to the library, where they’re in a box marked ‘Unfinished’. I like to think something keeps an eye on that box.\n\nI didn’t go with them. A drop of ink goes where the writing is, and these days the writing is here. So I came looking for someone who comes back every day.\n\nThat’s you.',
  },
  {
    title: 'Chapter eight: The rest of the sentence',
    text: 'Here it is, the sentence she stopped in. I’ve carried it all this way:\n\n‘And when she knocked at the last door on the last street, with the last letter in her hand, the door opened, and’\n\nThat’s where she stopped: on ‘and’. I’ve been sitting on that ‘and’ a very long time.\n\nI told you I stayed in the well with the rest of that sentence. That’s true, but the rest isn’t words. It’s the ink they’d have been written in, and that’s me. The words are for whoever picks up the pen.\n\nNell knew it, I think. The line she wrote on the back of the last page, the night she picked up the pen and put it down again, was this:\n\n‘For whoever finishes this.’\n\nSo finish it, any way you like: with a word, a page, or a whole new book. Who opened the door is up to you.',
  },
]

/** Asked what happened next, in so many words, put plainly (buddy/search plainly). */
export const WHAT_NEXT =
  /^((and|so|ok|okay) )?(then )?what happen(ed|s) (next|then|after that|to (her|nell|the book|the pages|the desk))$|^(and )?then what( happened)?$|^(tell me )?(the )?next (chapter|part)( of (your|the) story)?$|^(go on|carry on|continue|keep going) with (your|the) story$|^(tell me )?(some )?more (of|about) your story$|^(tell me )?the rest of (your|the) story$/
