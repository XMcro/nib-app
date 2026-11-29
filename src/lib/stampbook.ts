/**
 * The stampbook: 425 stamps to collect, each with a number, a name and a line
 * of story, printed (components/StampArt) as one of lib/stampWords' drawings, in
 * an ink, on a ground, and finished by its rarity: 250 common, 100 rare, 50
 * unique, 15 legendary and 10 mythic. They come in packs, one a day (`packFor`).
 * A stamp's number is its own for good: new ones go on the end, so the first
 * 200 are 1 to 200, the hundred after them 201 to 300, and the five series
 * 301 to 425, whatever their rarity.
 */

/** Inks that read on paper and on the dark theme alike. */
export const STAMP_INKS = {
  red: '#d4573b',
  amber: '#e7a33e',
  green: '#5bb37a',
  blue: '#4f9bd9',
  rose: '#df5f86',
  violet: '#8b6fd6',
  teal: '#2ea597',
  umber: '#b47b4c',
  plum: '#b0508f',
  olive: '#8fa035',
  gold: '#c99a2e',
}
type Ink = keyof typeof STAMP_INKS

/** How hard a stamp is to come by, and how it's finished (components/StampArt): plain, patterned, framed, gold, shimmering. */
export const RARITIES = ['common', 'rare', 'unique', 'legendary', 'mythic'] as const
export type Rarity = (typeof RARITIES)[number]

/** The pattern printed behind a stamp's drawing; confetti is for Nib's birthday's alone. */
export const GROUNDS = ['plain', 'dots', 'lines', 'waves', 'checks', 'hatch', 'stars', 'rays', 'confetti'] as const
export type Ground = (typeof GROUNDS)[number]

/** The stampbook's stamps received, as `[day, number]`. */
export type Received = [string, number][]

/** Each rarity's name, as the writer sees it. */
export const RARITY_NAMES: Record<Rarity, string> = { common: 'Common', rare: 'Rare', unique: 'Unique', legendary: 'Legendary', mythic: 'Mythic' }

/** Each rarity's colour, wherever one is shown: a pack's dots, captions and glow, the market's names, and the Stampbook's bars. */
export const RARITY_INKS: Record<Rarity, string> = { common: '#a8a29a', rare: STAMP_INKS.blue, unique: STAMP_INKS.violet, legendary: '#c8961e', mythic: '#e0526e' }

export type Entry = {
  /** 1 to 425. */
  no: number
  name: string
  story: string
  /** What its drawing shows, as lib/stampWords' MOTIFS has it. */
  motif: string
  ink: string
  ground: Ground
  rarity: Rarity
  /** One of the five series' (301 to 425): which. */
  series?: Series
}

/** Printed plain: name, drawing, ink, story. */
const COMMON: [string, string, Ink, string][] = [
  ['First Nib', 'A nib', 'red', 'For the first word of anything.'],
  ['Blue-Black Nib', 'A nib with a drop of ink', 'blue', 'For letters signed in ink that won’t fade.'],
  ['Steady Nib', 'A nib on a ruled line', 'olive', 'For the sentence cut down to what it needed.'],
  ['Inkpot', 'An inkpot', 'violet', 'Full to the brim, and nowhere to be yet.'],
  ['Desk Inkpot', 'A square inkwell on a pen tray', 'amber', 'It has outlived three desks and one office.'],
  ['Spilled Ink', 'A tipped inkpot and its spill', 'teal', 'The best page of the day had a blot on it.'],
  ['Pencil', 'A pencil', 'amber', 'Soft enough to rub out, sure enough to start.'],
  ['Carpenter’s Pencil', 'A flat pencil and a carpenter’s square', 'umber', 'Sharpened with a knife, kept behind one ear.'],
  ['Stub of Pencil', 'A stub of pencil and its shavings', 'rose', 'Too short to hold, too good to throw away.'],
  ['Open Book', 'An open book', 'green', 'Left face down at the good part.'],
  ['Library Book', 'A library book with its date card', 'blue', 'Three weeks, and renewed twice.'],
  ['Book at Bedtime', 'A book open on a pillow under the moon', 'plum', 'One more chapter, said every night.'],
  ['Feather', 'A feather', 'teal', 'Found on the path and kept in a book.'],
  ['Goose Quill', 'A quill and a penknife', 'umber', 'Cut at a slant, the way they used to.'],
  ['Light Feather', 'A feather drifting down', 'rose', 'For a page that came easily, for once.'],
  ['Envelope', 'An envelope', 'red', 'Sealed, stamped, and very nearly sent.'],
  ['Airmail', 'An airmail envelope with its striped edge', 'blue', 'Thin paper, a long way, worth the wait.'],
  ['Letter Home', 'Four pages of a letter, fanned out', 'green', 'Nothing much happened, in four pages.'],
  ['Typewriter', 'A typewriter', 'olive', 'Each key a small decision, made out loud.'],
  ['Portable', 'A typewriter in its carrying case', 'red', 'It came in a case, and went everywhere.'],
  ['Carriage Return', 'A bell, ringing', 'violet', 'Ding, and on to the next line.'],
  ['Stack of Books', 'A stack of books', 'plum', 'To be read, someday, every one.'],
  ['Bedside Pile', 'A leaning tower of books', 'amber', 'Leaning a little further every month.'],
  ['Second-Hand Books', 'A crate of books for sale', 'teal', 'With someone else’s name inside the cover.'],
  ['Desk Lamp', 'A desk lamp', 'amber', 'Pulled close for the last page of the night.'],
  ['Reading Light', 'A clip-on light over an open book', 'teal', 'A circle of light, and the rest dark.'],
  ['Night Shift', 'A flask and a mug of coffee', 'blue', 'Still on at two, for a good reason.'],
  ['Wax Seal', 'A wax seal', 'red', 'Pressed while warm, and not to be broken.'],
  ['Plum Seal', 'A brass seal with its turned handle', 'plum', 'For a secret kept well.'],
  ['Green Seal', 'A stick of sealing wax and a candle', 'green', 'For news that travelled by hand.'],
  ['Cup of Tea', 'A cup of tea', 'umber', 'Gone cold beside a paragraph that didn’t.'],
  ['Mint Tea', 'A glass of mint tea', 'green', 'For a slow afternoon.'],
  ['Morning Tea', 'A teacup on the sill at sunrise', 'amber', 'Before anyone else is up.'],
  ['Key', 'A key', 'amber', 'For a drawer of old notebooks.'],
  ['Iron Key', 'A ring of old keys', 'umber', 'It opens nothing now, and stays on the ring.'],
  ['Blue Key', 'A keyhole in its plate', 'blue', 'For the word that unlocked the chapter.'],
  ['Crescent Moon', 'A crescent moon', 'blue', 'For writing after dark.'],
  ['New Moon', 'A new moon, all but dark', 'violet', 'For something just beginning.'],
  ['Harvest Moon', 'A harvest moon over a cornfield', 'amber', 'Low and orange over the last field.'],
  ['Sun', 'The sun', 'amber', 'For a morning that went well.'],
  ['Midsummer Sun', 'The sun high over a meadow', 'red', 'The longest day, and a long page to match.'],
  ['Pale Sun', 'A low winter sun behind bare trees', 'olive', 'January light, thin and welcome.'],
  ['Star', 'A star', 'amber', 'For a day you showed up.'],
  ['Evening Star', 'The first star out over a lake', 'violet', 'The first one out, before the rest.'],
  ['Red Star', 'A star doodled in the margin, underlined', 'red', 'For the line you’d underline.'],
  ['Rain Cloud', 'A rain cloud', 'blue', 'Good writing weather.'],
  ['April Shower', 'A shower passing in front of the sun', 'green', 'Here and gone, the street still shining.'],
  ['Grey Day', 'Low cloud over the rooftops', 'teal', 'Nothing to do but stay in and write.'],
  ['Paper Plane', 'A paper plane', 'blue', 'Folded from a draft that didn’t make it.'],
  ['Note in Class', 'A folded note on a school desk', 'rose', 'Passed along three rows, and never caught.'],
  ['Long Flight', 'A paper plane over the garden wall', 'olive', 'It cleared the garden wall.'],
  ['Balloon', 'A hot-air balloon', 'red', 'For an idea that lifted off.'],
  ['Dawn Flight', 'A balloon rising at sunrise', 'amber', 'Up before the wind.'],
  ['Drifting', 'A toy balloon drifting on its string', 'teal', 'Going wherever the air goes.'],
  ['Waves', 'Waves', 'blue', 'For words that came in and kept coming.'],
  ['High Tide', 'Harbour steps going down into high water', 'teal', 'Everything at once, then calm.'],
  ['Swell', 'A long swell rolling under a buoy', 'violet', 'Far out, and rolling in slowly.'],
  ['Lighthouse', 'A lighthouse', 'red', 'For finding the way through a draft.'],
  ['Harbour Light', 'A harbour light at the end of the pier', 'amber', 'Home, at the end of a long piece.'],
  ['North Light', 'A lightship at anchor', 'blue', 'Steady, every night, without fail.'],
  ['Paper Boat', 'A paper boat', 'teal', 'Sent down the gutter after the rain.'],
  ['Newspaper Boat', 'A newspaper boat out on the open sea', 'umber', 'Yesterday’s news, out to sea.'],
  ['Little Fleet', 'Three paper boats in a row', 'rose', 'Folded in a row on a rainy afternoon.'],
  ['Mountains', 'Mountains', 'green', 'For a long piece, a step at a time.'],
  ['Blue Ridge', 'Ridges fading into the distance', 'blue', 'Fold after fold into the distance.'],
  ['Red Rock', 'A rock arch in the desert', 'red', 'Bare, warm, and very old.'],
  ['Leaf', 'A leaf', 'green', 'Pressed between the pages of a diary.'],
  ['Autumn Leaf', 'A maple leaf', 'amber', 'The year turning, a little.'],
  ['Copper Leaf', 'A last leaf on a bare branch', 'umber', 'Last on the branch, and then not.'],
  ['Tree', 'A tree', 'green', 'For something that grew slowly.'],
  ['Old Oak', 'An old oak with a swing', 'umber', 'It was here before the house.'],
  ['Shade Tree', 'A tree with a hammock slung from it', 'olive', 'A good place to read in August.'],
  ['Cat', 'A cat', 'umber', 'Asleep on the notes you needed.'],
  ['Ginger Cat', 'A cat walking across a keyboard', 'amber', 'Walked across the keyboard, mid-sentence.'],
  ['Night Cat', 'A cat on a wall under the moon', 'violet', 'Out until morning, home for breakfast.'],
  ['Ringed Planet', 'A ringed planet', 'violet', 'Seen once, through a borrowed telescope.'],
  ['Saturn', 'Saturn on its slow orbit round the sun', 'amber', 'Far off, and taking its time.'],
  ['Kite', 'A kite', 'red', 'All string, and then all sky.'],
  ['Beach Kite', 'A kite over the dunes', 'teal', 'Pulling hard in a sea wind.'],
  ['Sailboat', 'A sailboat', 'blue', 'For a piece that found its wind.'],
  ['Weekend Sail', 'A little sail on a lake by the jetty', 'rose', 'Nowhere in particular, all afternoon.'],
  ['Anchor', 'An anchor', 'blue', 'For holding fast to a habit.'],
  ['Rusted Anchor', 'An anchor on the seabed among the weed', 'umber', 'It has been down there a long time.'],
  ['Shell', 'A spiral shell', 'rose', 'Held to the ear, the sea still in it.'],
  ['Spiral Shell', 'A nautilus shell, cut through', 'amber', 'Each turn a little wider than the last.'],
  ['Whale', 'A whale', 'blue', 'Something big, under the surface.'],
  ['Grey Whale', 'A whale’s tail above the water', 'teal', 'Passing the headland, once a year.'],
  ['Fish', 'A fish', 'teal', 'The one that got away, in a story.'],
  ['Goldfish', 'A goldfish in its bowl', 'amber', 'Round and round, thinking it over.'],
  ['Tulip', 'A tulip', 'red', 'For the first warm week.'],
  ['Pink Tulip', 'A tulip bulb, sprouting', 'rose', 'From a bulb planted and forgotten.'],
  ['Toadstool', 'A mushroom', 'red', 'Up overnight, out of nowhere, like an idea.'],
  ['Field Mushroom', 'A basket of mushrooms', 'umber', 'Found early, before anyone else.'],
  ['Acorn', 'An acorn', 'umber', 'Small now. Wait and see.'],
  ['Green Acorn', 'An oak sprig with green acorns', 'olive', 'Not quite ready to drop.'],
  ['Seedling', 'A seedling', 'green', 'For a new habit, two leaves in.'],
  ['Windowsill Sprout', 'A sprout in a jar on the windowsill', 'olive', 'Turned to the light every morning.'],
  ['Cactus', 'A cactus', 'green', 'Thrives on very little.'],
  ['Desert Bloom', 'A barrel cactus in flower', 'rose', 'Flowers once a year, and it’s worth it.'],
  ['Apple', 'An apple', 'red', 'For the teacher who said keep going.'],
  ['Green Apple', 'An apple cut in half', 'green', 'Sharp, and good for you.'],
  ['Owl', 'An owl', 'umber', 'Up late, and wise about it.'],
  ['Barn Owl', 'A barn owl in flight', 'amber', 'A pale shape over the field at dusk.'],
  ['Swallow', 'A swallow', 'blue', 'Back again, so summer is too.'],
  ['Swift', 'A swift, its wings like a sickle', 'violet', 'Never lands, and never tires.'],
  ['Bee', 'A bee', 'amber', 'Busy, and all the better for it.'],
  ['Bumblebee', 'A bumblebee on a clover', 'olive', 'Too heavy to fly, and flying anyway.'],
  ['Butterfly', 'A butterfly', 'rose', 'For something that changed.'],
  ['Blue Butterfly', 'A butterfly on a flower, its wings closed', 'blue', 'Gone before you could say so.'],
  ['Snail', 'A snail', 'olive', 'Slow, and gets there.'],
  ['Garden Snail', 'A snail on an upturned flowerpot', 'umber', 'Out after the rain, with a silver trail.'],
  ['Umbrella', 'An umbrella', 'red', 'For writing through the bad weather.'],
  ['Borrowed Umbrella', 'A furled umbrella with a name tag', 'violet', 'Never given back.'],
  ['Bicycle', 'A bicycle', 'teal', 'Learned once, never forgotten.'],
  ['Red Bicycle', 'A bicycle’s handlebars, bell and basket', 'red', 'A bell, a basket, and the long way home.'],
  ['Alarm Clock', 'An alarm clock', 'amber', 'Set early, to write before work.'],
  ['Kitchen Clock', 'A round kitchen clock on the wall', 'teal', 'Five minutes fast, for years.'],
  ['Hourglass', 'An hourglass', 'amber', 'For a sprint, start to finish.'],
  ['Sand Glass', 'An hourglass being turned over', 'umber', 'Turned over, and begun again.'],
  ['Compass', 'A compass', 'red', 'For knowing where the story goes.'],
  ['Pocket Compass', 'A compass rose', 'green', 'North, roughly. Close enough.'],
  ['Reading Glasses', 'A pair of glasses', 'umber', 'Pushed up into the hair, and looked for.'],
  ['Round Glasses', 'Round glasses, folded', 'violet', 'For seeing the small things.'],
  ['Camera', 'A camera', 'blue', 'For a scene caught in words instead.'],
  ['Old Camera', 'A bellows camera on its tripod', 'umber', 'Twenty-four pictures, then wait a week.'],
]

/** Printed on a pattern: name, drawing, ink, ground, story. */
const RARE: [string, string, Ink, Ground, string][] = [
  ['Engraved Nib', 'An engraved nib turned on its side, with scrollwork', 'umber', 'hatch', 'Cut line by line, the way good drafts are.'],
  ['Midnight Ink', 'An ink bottle labelled with a moon', 'violet', 'stars', 'The pot you only open after dark.'],
  ['Drafting Pencil', 'A pencil on squared paper with a set square', 'blue', 'checks', 'For plans drawn on squared paper.'],
  ['Marginalia', 'A page with notes in its margin', 'red', 'lines', 'A book with notes in it is a better book.'],
  ['Peacock Quill', 'A peacock feather', 'teal', 'dots', 'Too fine to write with, and used anyway.'],
  ['Special Delivery', 'A letterbox in a front door', 'red', 'lines', 'Signed for at the door.'],
  ['Newsroom', 'A newspaper with its headline and columns', 'umber', 'checks', 'Forty keys going, and a deadline.'],
  ['Library Stamp', 'A due-date card, stamped down its rows', 'green', 'dots', 'Due back on the date below.'],
  ['Midnight Oil', 'An oil lamp, burning', 'amber', 'rays', 'For a night spent finishing it.'],
  ['Sealed Orders', 'A locked dispatch box', 'plum', 'hatch', 'To be opened only by the one it’s for.'],
  ['Tea Leaves', 'Tea leaves in the bottom of a cup', 'green', 'waves', 'Read at the bottom of the cup.'],
  ['Skeleton Key', 'A skeleton key with an ornate bow', 'umber', 'hatch', 'It fits a door no one remembers.'],
  ['Moon on the Water', 'The moon and its reflection on a lake', 'blue', 'waves', 'Two moons, one of them shaking.'],
  ['Sunburst', 'A sunburst, its rays long and short', 'amber', 'rays', 'For a day that went right from the start.'],
  ['Starfield', 'A field of stars', 'violet', 'stars', 'Too many to count, so you wrote instead.'],
  ['Downpour', 'Rain bouncing off the pavement', 'blue', 'lines', 'Rain on the window, words on the page.'],
  ['Night Sky', 'A garden gate under the stars', 'blue', 'stars', 'Seen from the garden, a long way off.'],
  ['Fair Weather', 'Balloons over patchwork fields', 'amber', 'dots', 'Up over the fields, slowly.'],
  ['Folded Letter', 'A letter folded in three', 'red', 'lines', 'A letter, sent the quick way.'],
  ['Great Wave', 'A great wave curling over', 'teal', 'waves', 'For the day it all came at once.'],
  ['Storm Light', 'A lighthouse struck by a wave', 'red', 'hatch', 'Still turning, in the worst of it.'],
  ['Regatta', 'A chequered flag over a stream', 'blue', 'checks', 'Folded boats, racing down the gutter.'],
  ['Trade Wind', 'A square sail full of wind', 'teal', 'waves', 'Steady, the whole way across.'],
  ['Tide Pool', 'A sea anemone among the pebbles', 'rose', 'dots', 'Small things, left when the sea went out.'],
  ['Deep Water', 'An anglerfish in the deep', 'blue', 'waves', 'Where the long thoughts live.'],
  ['River Fish', 'A salmon leaping up a waterfall', 'green', 'waves', 'Upstream every year, without a map.'],
  ['Summit', 'A flag on the summit', 'violet', 'rays', 'For reaching the end of something big.'],
  ['Fallen Leaves', 'A pile of fallen leaves and a rake', 'amber', 'dots', 'Ankle-deep, and loud to walk through.'],
  ['Forest', 'Birch trunks in a wood', 'green', 'hatch', 'For writing to lose yourself in.'],
  ['Tulip Field', 'Rows of tulips to the horizon', 'red', 'lines', 'Row after row, all one colour.'],
  ['Oak to Be', 'An acorn sprouting', 'olive', 'checks', 'Everything it will be, already inside.'],
  ['Spring Planting', 'Rows sown, and the trowel', 'green', 'lines', 'Rows sown, and now to wait.'],
  ['Cat on the Rug', 'A cat curled up asleep', 'amber', 'checks', 'Asleep in the one patch of sun.'],
  ['Night Watch', 'An owl on a chimney at night', 'violet', 'stars', 'Awake while the house sleeps.'],
  ['Migration', 'Birds flying south in a V', 'blue', 'lines', 'Thousands of miles, back to the same barn.'],
  ['Meadow', 'Wildflowers in the long grass', 'rose', 'dots', 'Wildflowers, and something always moving.'],
  ['Grand Tour', 'A road winding over the hills', 'red', 'checks', 'Every road of a summer, by bike.'],
  ['Small Hours', 'A bedside clock showing three in the morning', 'blue', 'stars', 'Three in the morning, and still going.'],
  ['Last Grains', 'A stopwatch at zero', 'amber', 'rays', 'Finished just as the time ran out.'],
  ['Chart', 'A sea chart and a pair of dividers', 'teal', 'checks', 'For mapping the way through a plot.'],
]

/** Framed twice, on a pattern: name, drawing, ink, ground, story. */
const UNIQUE: [string, string, Ink, Ground, string][] = [
  ['Golden Nib', 'A nib on a velvet cushion', 'amber', 'rays', 'Given for a lifetime of letters.'],
  ['Fair Copy', 'A fair copy tied with ribbon', 'blue', 'hatch', 'For the version that goes out into the world.'],
  ['Last Pencil', 'A row of pencils, each shorter than the last', 'red', 'stars', 'Worn down to a stub over one whole book.'],
  ['The End', 'A last page with a flourish', 'violet', 'rays', 'Written at last, at the foot of the page.'],
  ['Swan Feather', 'A swan on a lake', 'teal', 'waves', 'From the lake, the morning it all began.'],
  ['The Manuscript', 'A stack of typed pages, numbered', 'umber', 'lines', 'Typed clean, every page numbered.'],
  ['Seal of Approval', 'A certificate with a rosette seal', 'red', 'dots', 'For a page you’d stand behind.'],
  ['Tea at Four', 'A slice of cake and a cherry on top', 'rose', 'checks', 'With cake, and nobody in a hurry.'],
  ['Blue Moon', 'A full moon with a face, winking', 'blue', 'stars', 'Once in a while, and worth staying up for.'],
  ['Eclipse', 'An eclipse: the dark disc and its corona', 'violet', 'rays', 'Dark at noon, and everyone looking up.'],
  ['North Star', 'The Pole Star and the stars wheeling round it', 'blue', 'rays', 'For the reason you write at all.'],
  ['Rings of Saturn', 'Saturn’s rings close up, and one of its moons', 'amber', 'stars', 'Far out, and keeping its own orbit.'],
  ['Around the World', 'A globe and a balloon going round it', 'red', 'checks', 'Eighty days, and a notebook for each.'],
  ['Keeper’s Log', 'A logbook and a lantern', 'teal', 'lines', 'Every night written down, for forty years.'],
  ['Voyage', 'A ship’s wheel', 'blue', 'waves', 'Out past where the maps end.'],
  ['Whale Song', 'A whale and the rings of its song', 'violet', 'waves', 'Heard for miles, and nobody knows why.'],
  ['Peak in Snow', 'A snowcapped peak', 'blue', 'hatch', 'White all year, and hardly ever climbed.'],
  ['Tree of Stories', 'A heart carved into bark', 'green', 'dots', 'Initials in the bark, and a story for each.'],
  ['First Shoot', 'A shoot breaking through the ground', 'olive', 'rays', 'Proof that something took.'],
  ['Library Cat', 'A cat asleep on a bookshelf', 'plum', 'checks', 'Belongs to everyone, sleeps on the dictionaries.'],
  ['Owl of Letters', 'An owl in spectacles reading', 'amber', 'hatch', 'Wise, and up all night over it.'],
  ['Homecoming', 'Swallows’ nest under the eaves', 'rose', 'rays', 'Back to the eaves where it was born.'],
  ['Emperor', 'A caterpillar, and the chrysalis it will be', 'plum', 'stars', 'Rarely seen, and never forgotten.'],
  ['Time Well Spent', 'A pocket watch on its chain', 'teal', 'dots', 'For an hour that went into the page.'],
  ['True North', 'A signpost pointing north', 'red', 'stars', 'For writing that knows where it’s going.'],
]

/** The rarest, each its own drawing: name, drawing, ink, ground, story. */
const LEGENDARY: [string, string, Ink, Ground, string][] = [
  ['Laurels', 'A laurel wreath', 'gold', 'rays', 'For a page you were proud of.'],
  ['The Crown', 'A crown', 'gold', 'rays', 'For the writer in charge of every word.'],
  ['The Cup', 'A trophy', 'gold', 'rays', 'Raised for a draft finished at last.'],
  ['The Tall Ship', 'A tall ship', 'gold', 'waves', 'Under full sail, and a long way out.'],
  ['Treasure', 'A treasure chest', 'gold', 'dots', 'Found where the map said nothing.'],
  ['The Castle', 'A castle', 'gold', 'checks', 'Built a line at a time, and still standing.'],
]
const MYTHIC: [string, string, Ink, Ground, string][] = [
  ['The Phoenix', 'A phoenix', 'red', 'rays', 'For the draft that rose out of an old one.'],
  ['The Unicorn', 'A unicorn', 'violet', 'stars', 'Everyone has heard of one. Hardly anyone has seen one.'],
  ['The Comet', 'A comet', 'blue', 'stars', 'Once in a lifetime, across the whole sky.'],
  ['The Winged Nib', 'A winged nib', 'teal', 'rays', 'Nib’s own, and the rarest stamp of all.'],
]

/** The hundred after the first 200, numbered 201 to 300 in this order: common, then rare, unique, legendary and mythic. */
const MORE_COMMON: [string, string, Ink, string][] = [
  ['Notebook', 'A spiral notebook', 'blue', 'Bought for one idea, and full of others.'],
  ['Pocket Notebook', 'A notebook with its elastic band and pencil', 'red', 'Small enough to go everywhere you do.'],
  ['Back Pages', 'A shopping list on the back page', 'olive', 'Where the shopping lists and the good lines meet.'],
  ['Paperclip', 'A paperclip', 'teal', 'Holding the pages that belong together.'],
  ['Bent Paperclip', 'A paperclip bent out of shape', 'violet', 'Straightened out in a long meeting.'],
  ['Clipped Notes', 'Pages held by a bulldog clip', 'amber', 'Three drafts, and the one on top is best.'],
  ['Scissors', 'A pair of scissors', 'red', 'For the paragraph that had to go.'],
  ['Paper Scissors', 'A string of paper dolls', 'blue', 'Snowflakes in winter, cuttings all year.'],
  ['Cut and Paste', 'A pot of glue and its brush', 'green', 'The old way of moving a scene.'],
  ['Teapot', 'A teapot', 'umber', 'Enough for two, and a second pot after.'],
  ['Brown Teapot', 'A teapot in a knitted cosy', 'red', 'Chipped at the spout, and pours the best.'],
  ['Pot for One', 'A cup with its tea bag', 'plum', 'For an afternoon with only the page.'],
  ['Light Bulb', 'A light bulb', 'amber', 'The idea that came in the shower.'],
  ['Bright Idea', 'A note scribbled on a receipt', 'olive', 'Written on the back of a receipt.'],
  ['Last Light On', 'A street of dark houses, one window lit', 'violet', 'The only window lit on the street.'],
  ['Magnifying Glass', 'A magnifying glass', 'teal', 'For the detail that makes a scene true.'],
  ['Close Reading', 'A reading loupe on the page', 'blue', 'Every word, and what it was doing there.'],
  ['Small Print', 'A contract, its small print, and a signature', 'umber', 'Read twice, and signed anyway.'],
  ['Folded Map', 'A folded map', 'green', 'Never folds back the way it came.'],
  ['Road Map', 'A road sign: the long way round', 'red', 'The long way round, on purpose.'],
  ['Town Plan', 'A town plan, a cup where the café was', 'amber', 'A cross where the café used to be.'],
  ['Ticket', 'A ticket', 'rose', 'Kept in a book as a bookmark.'],
  ['Return Ticket', 'A suitcase with travel labels', 'teal', 'There and back, with a story each way.'],
  ['Matinee', 'Theatre curtains, opening', 'violet', 'An afternoon show, and the street still light after.'],
  ['Rose', 'A rose', 'red', 'For something said well, and only once.'],
  ['Pressed Rose', 'A rose pressed in an open book', 'plum', 'Flat between two pages of a novel.'],
  ['Climbing Rose', 'Roses climbing a trellis', 'rose', 'Up the wall, a little higher every year.'],
  ['Rainbow', 'A rainbow', 'blue', 'Out the moment the rain gave up.'],
  ['After the Rain', 'Washing drying on the line after the rain', 'green', 'Everything washed, and starting again.'],
  ['Double Rainbow', 'Two rainbows over the hills', 'violet', 'Seen once, and told about for years.'],
  ['Armchair', 'An armchair', 'umber', 'The chair by the window, worn to your shape.'],
  ['Reading Chair', 'A kettle on the hob', 'green', 'One more page, and then the kettle.'],
  ['Fireside', 'A fire in the grate', 'red', 'Feet up, and the evening ahead.'],
  ['Fountain Pen', 'A fountain pen', 'blue', 'Filled from the bottle, slowly, on purpose.'],
  ['School Pen', 'A pencil case, unzipped', 'teal', 'Cartridges in the pencil case, and ink on the fingers.'],
  ['Borrowed Pen', 'A pen on a chain at the counter', 'olive', 'Never quite given back.'],
  ['Paper Kite', 'A kite made of newspaper', 'rose', 'Made from newspaper, and it flew.'],
  ['Kite String', 'A spool of kite string', 'olive', 'Let all the way out, and holding.'],
  ['Ship’s Anchor', 'An anchor and its chain', 'red', 'For the sentence everything else holds on to.'],
  ['Harbour Anchor', 'A boat moored on its anchor line', 'teal', 'Dropped in a quiet bay for the night.'],
  ['Fairy Ring', 'Mushrooms in a ring, seen from above', 'violet', 'Overnight, in a circle, in the grass.'],
  ['Morel', 'A morel', 'olive', 'Found by someone who knew where to look.'],
  ['Window Cactus', 'A cactus in its pot by a watering can', 'teal', 'Watered once a month, and thriving on it.'],
  ['Prickly Pear', 'A prickly pear and its fruit', 'plum', 'Sharp outside, sweet within.'],
  ['Crab Apple', 'Crab apples on a twig', 'rose', 'Too sour to eat, and too pretty to leave on the tree.'],
  ['Windfall', 'Apples fallen in the grass under the tree', 'amber', 'Fallen in the night, and free for the taking.'],
  ['Honeybee', 'A honeycomb dripping honey', 'umber', 'Busy all morning, and something to show for it.'],
  ['Garden Bee', 'A bee over the lavender', 'green', 'Lavender to lavender, all afternoon.'],
  ['Slow Snail', 'A snail, and the line its trail has written', 'teal', 'Getting there, a line at a time.'],
  ['Rain Snail', 'A snail sheltering under a leaf in the rain', 'green', 'Out after the shower, in no hurry at all.'],
  ['Lost Umbrella', 'An umbrella left on a train seat', 'plum', 'Left on the train, and missed for a week.'],
  ['Big Umbrella', 'One big umbrella over two', 'blue', 'Room under it for two and a conversation.'],
  ['Spectacles', 'Pince-nez on a chain', 'blue', 'On the end of the nose, over the top of the page.'],
  ['Sunglasses', 'Sunglasses, the sun in them', 'amber', 'For writing in the garden, in summer.'],
  ['Instant Camera', 'An instant photograph, developing', 'rose', 'Shaken, and waited for, and there you are.'],
  ['Holiday Snaps', 'A strip of film', 'teal', 'Two hundred pictures, and the best one blurred.'],
  ['Cowrie', 'A cowrie shell', 'plum', 'Held up to the ear, and the sea in it.'],
  ['Minnow', 'A minnow darting under a lily pad', 'blue', 'Quick, and gone the moment you looked.'],
  ['White Tulip', 'Tulips wrapped in paper', 'olive', 'Bought on the way home, for no reason.'],
  ['Squirrel’s Store', 'A squirrel with an acorn', 'amber', 'Buried in autumn, and forgotten by spring.'],
  ['Tandem', 'A bicycle made for two', 'blue', 'Two riders, and only one of them steering.'],
  ['Wind-Up Clock', 'A mantel clock and its winding key', 'green', 'Ticking on the shelf, and wound every Sunday.'],
]
const MORE_RARE: [string, string, Ink, Ground, string][] = [
  ['Field Notes', 'A bird sketched in a field notebook', 'green', 'checks', 'Every bird on the walk, and what it sang.'],
  ['Bound Draft', 'A draft held with a brass split pin', 'umber', 'hatch', 'Sixty pages, held by one bent wire.'],
  ['Tailor’s Shears', 'A tape measure, uncoiled', 'plum', 'lines', 'Measure twice, and cut the scene once.'],
  ['High Tea', 'A cake stand of three tiers', 'rose', 'dots', 'Three tiers, and the good china out.'],
  ['Eureka', 'A bathtub on its claw feet', 'amber', 'rays', 'Up out of the bath, and straight to the desk.'],
  ['The Clue', 'Footprints, leading off', 'violet', 'hatch', 'Hidden in plain sight, on page one.'],
  ['Treasure Map', 'A spade and an X in the sand', 'umber', 'waves', 'A cross where no one has dug yet.'],
  ['Night Train', 'A night train, its windows lit', 'blue', 'stars', 'A sleeper berth, and the dark going by.'],
  ['Rose Garden', 'An arch of roses over a bench', 'red', 'dots', 'Named, every one, by the person who planted it.'],
  ['Sun Shower', 'A fox under a sun shower', 'teal', 'rays', 'Rain and sun at once, and both of them welcome.'],
  ['Wingback', 'A wingback chair', 'plum', 'checks', 'High enough to hide in with a book.'],
  ['Gold-Nibbed Pen', 'A pen in a gift box with a bow', 'violet', 'lines', 'Given on a birthday, and used every day since.'],
  ['Box Kite', 'A box kite in two cells', 'red', 'checks', 'Built from a kit, and higher than the trees.'],
  ['Golden Apple', 'A golden apple, shining, its leaf', 'amber', 'rays', 'From a story older than anyone can say.'],
  ['Queen Bee', 'A beehive skep, and the queen', 'violet', 'hatch', 'The whole hive turning around one.'],
  ['Darkroom', 'Prints hanging on a line to dry', 'red', 'stars', 'A red light, and the picture coming up.'],
  ['Coral Reef', 'Branching coral and a fish', 'rose', 'waves', 'A whole city under the water.'],
  ['Moonlit Snail', 'A snail on the garden path under the moon', 'blue', 'stars', 'A silver line across the path by morning.'],
  ['Holding Fast', 'A knot, tied fast', 'teal', 'waves', 'The storm all night, and still there at dawn.'],
  ['Mushroom Wood', 'Mushrooms on a mossy log', 'olive', 'dots', 'Damp, and quiet, and full of small things.'],
]
const MORE_UNIQUE: [string, string, Ink, Ground, string][] = [
  ['Commonplace Book', 'A book stuffed with cuttings and notes', 'plum', 'rays', 'Every line worth keeping, for a whole life.'],
  ['The Final Cut', 'A reel of film', 'umber', 'stars', 'Shorter, and better for it.'],
  ['Midnight Feast', 'Toast in a rack, at three in the morning', 'violet', 'stars', 'Tea and toast at three, and the chapter done.'],
  ['First Light', 'A match, struck', 'teal', 'rays', 'The moment the whole plot made sense.'],
  ['The Detective', 'A deerstalker and a pipe', 'red', 'checks', 'Solved, in the last chapter, in the library.'],
  ['Uncharted', 'The map’s edge, and a sea serpent off it', 'blue', 'hatch', 'Blank at the edges, and that’s where you’re going.'],
  ['Last Train Home', 'A station clock over the platform', 'amber', 'lines', 'Caught with a minute to spare, and written about after.'],
  ['Rose Window', 'A rose window and its tracery', 'plum', 'rays', 'Light through glass, in every colour.'],
  ['End of the Rainbow', 'A pot of gold', 'amber', 'dots', 'Nobody has got there yet, and everyone keeps looking.'],
  ['Author’s Chair', 'A lectern with a book and a microphone', 'red', 'hatch', 'Where the reading happens, on the night of the book.'],
  ['Signature Pen', 'A signature on the title page', 'blue', 'stars', 'For signing the first copy.'],
  ['Kite Festival', 'Kites of every kind in the sky', 'teal', 'waves', 'A hundred kites, and a sky to hold them.'],
]
const MORE_LEGENDARY: [string, string, Ink, Ground, string][] = [
  ['The Telescope', 'A telescope', 'gold', 'stars', 'For seeing a long way, and further still.'],
  ['The Scroll', 'A scroll', 'gold', 'lines', 'Unrolled for the reading of something important.'],
  ['The Press', 'A printing press', 'gold', 'checks', 'For the day the words went out to everyone.'],
  ['The Harp', 'A harp', 'gold', 'waves', 'For words set to music, as the old poets did.'],
]
const MORE_MYTHIC: [string, string, Ink, Ground, string][] = [
  ['The Dragon', 'A dragon', 'green', 'rays', 'Asleep on a hoard of unfinished drafts.'],
  ['The Kraken', 'A kraken', 'plum', 'waves', 'From the deep, and bigger every time it’s told.'],
]

/**
 * The five series after the first 300, numbered 301 to 425 in this order:
 * common, then rare, unique, legendary and mythic, each by series, its stamps
 * after its name. Every one has a drawing no other stamp has, and each
 * series a tale (lib/tales).
 */
export const SERIES = ['The Writer’s Desk', 'Seasons and Weather', 'The Sea', 'The Night Sky', 'Myth and Fable'] as const
export type Series = (typeof SERIES)[number]

/** A series list's stamps, each with the series whose name it comes after. */
function inSeries<T>(list: (Series | T)[]): [T, Series][] {
  let series: Series = SERIES[0]
  return list.flatMap((item): [T, Series][] => {
    if (typeof item !== 'string') return [[item as T, series]]
    series = item as Series
    return []
  })
}
const SERIES_COMMON: (Series | [string, string, Ink, string])[] = [
  'The Writer’s Desk',
  ['Rubber Stamp', 'A rubber stamp', 'red', 'Received, with thanks, and the date upside down.'],
  ['Approved', 'A sheet stamped with a tick', 'green', 'One word in green ink, and the week’s work is done.'],
  ['Pink Eraser', 'An eraser', 'rose', 'Worn to a nub by the third draft.'],
  ['Clean Slate', 'A school slate', 'teal', 'Every line rubbed out but the one that mattered.'],
  ['Sticky Note', 'A sticky note', 'amber', 'Stuck to the screen: call back, buy milk, finish chapter.'],
  ['Reminder', 'A string tied round a finger', 'olive', 'Found a year later, and still right.'],
  ['Freshly Sharpened', 'A pencil sharpener and its shavings', 'umber', 'The best smell in the stationery cupboard.'],
  ['Spare Nib', 'A tin of nibs', 'plum', 'Kept in a tin, for the day the old one splits.'],
  ['Refill', 'An ink bottle and dropper', 'blue', 'Topped up before the long chapter.'],
  ['Morning Pages', 'A journal with a sunrise on its page', 'violet', 'Three pages, before anything else.'],
  ['Second Cup', 'A cafetière', 'umber', 'Gone cold while the paragraph came right.'],
  ['Odds and Ends', 'A desk tidy full of things', 'olive', 'A drawer of things that might be useful one day.'],
  ['Draft Two', 'A stapled draft', 'teal', 'Better than the first, and not yet the last.'],
  'Seasons and Weather',
  ['Spring Blossom', 'A blossom branch', 'rose', 'Out on the bare branch before a single leaf.'],
  ['Cherry Blossom', 'A single cherry blossom', 'plum', 'Pink for a week, and then the pavement’s pink.'],
  ['Thunderclap', 'A lightning bolt', 'amber', 'Count the seconds, and it’s a mile away.'],
  ['Summer Storm', 'A sunflower bent in the rain', 'violet', 'The heat broken in an afternoon.'],
  ['Weathervane', 'A weathervane', 'umber', 'Pointing whichever way the wind decides.'],
  ['West Wind', 'A wind face blowing', 'teal', 'Rain by teatime, the vane says.'],
  ['Cold Snap', 'Icicles from a gutter', 'blue', 'Frost on the inside of the window.'],
  ['First Frost', 'A frost fern on a window', 'violet', 'The lawn gone white overnight.'],
  ['Heatwave', 'A melting ice lolly', 'red', 'Too hot to write, and writing anyway, in the shade.'],
  ['Kicking Leaves', 'A wellington boot in leaves', 'amber', 'Kicked through, all the way home.'],
  ['Drizzle', 'Raindrops on a window', 'olive', 'Not quite rain, and not quite worth an umbrella.'],
  ['Woolly Scarf', 'A bobble hat and scarf', 'red', 'Wound three times round, and still the wind gets in.'],
  ['Orchard', 'A ladder in an apple tree', 'green', 'Picked from the top branch, with a ladder.'],
  'The Sea',
  ['Starfish', 'A starfish', 'red', 'Left behind by the tide, and put back by a child.'],
  ['Rock Pool Star', 'A rock pool with a starfish in it', 'amber', 'Five arms, and in no hurry.'],
  ['Shore Crab', 'A crab', 'rose', 'Sideways, always, and never late.'],
  ['Hermit Crab', 'A hermit crab in a whelk shell', 'umber', 'Looking for a bigger shell, like everyone.'],
  ['Message in a Bottle', 'A message in a bottle', 'teal', 'Thrown in one summer, and found the next.'],
  ['Bottle Post', 'A letter unrolled on the sand', 'green', 'Dear whoever finds this.'],
  ['Spring Tide', 'A breakwater in high water', 'blue', 'The highest the sea comes all year.'],
  ['Sea Breeze', 'Beach huts', 'violet', 'Salt in the air, and the pages flapping.'],
  ['Harbour Wall', 'A harbour wall with a fishing rod', 'umber', 'Fishing lines off the end, all afternoon.'],
  ['Dinghy', 'A rowing boat with oars', 'red', 'Two oars, and a sail the size of a towel.'],
  ['Whelk', 'A whelk', 'plum', 'Held to the ear, and the sea’s still in it.'],
  ['Mackerel', 'A mackerel on a line', 'blue', 'Silver and striped, three to a line.'],
  ['Humpback', 'A humpback breaching', 'teal', 'Up, out, and back with a splash you hear on shore.'],
  'The Night Sky',
  ['The Plough', 'A constellation', 'blue', 'Seven stars, and the handle pointing north.'],
  ['Orion’s Belt', 'The hunter Orion in stars', 'violet', 'Three in a row, every winter.'],
  ['Shooting Star', 'A shooting star', 'amber', 'Gone before you could wish, so wish anyway.'],
  ['Wishing Star', 'A star caught in a jar', 'rose', 'One wish, and you can’t say what.'],
  ['Rocket', 'A rocket', 'red', 'Ten, nine, eight, and a page turned.'],
  ['Moonshot', 'A lunar lander', 'teal', 'Further than anyone thought, on paper first.'],
  ['Half Moon', 'A half moon', 'olive', 'Half lit, and enough to see the path.'],
  ['Night Owl', 'A lit window at night', 'plum', 'Awake at three, and the best ideas with it.'],
  ['Morning Star', 'A bright star over chimneys', 'red', 'Still out as the first bus goes by.'],
  ['Lantern Walk', 'A paper lantern on a stick', 'umber', 'Down the lane, with a lantern and no hurry.'],
  ['Moonlight', 'A full moon behind clouds', 'blue', 'Bright enough to read by, nearly.'],
  ['Little Planet', 'A small round planet with a house on it', 'green', 'Too far to see, and drawn anyway.'],
  'Myth and Fable',
  ['Wizard’s Hat', 'A wizard’s hat', 'violet', 'Pointed, starry, and a size too big.'],
  ['Apprentice', 'A broom', 'blue', 'Sweeping the tower, and learning the words.'],
  ['Potion', 'A potion bottle', 'green', 'Bubbling, and best not smelled.'],
  ['Love Potion', 'A heart-shaped bottle', 'rose', 'One sip, and the plot thickens.'],
  ['Glass Slipper', 'A glass slipper', 'teal', 'Left on the stairs at midnight.'],
  ['Pumpkin Coach', 'A pumpkin coach', 'plum', 'Back to a pumpkin on the stroke of twelve.'],
  ['Mirror, Mirror', 'A magic mirror', 'red', 'Asked every morning, and honest to a fault.'],
  ['Frog Prince', 'A frog with a crown', 'olive', 'Kiss him and see. Or don’t.'],
  ['Toadstool House', 'A toadstool house with a door', 'amber', 'A door in the stem, and smoke from the cap.'],
  ['Enchanted Rose', 'A rose under a glass dome', 'rose', 'The last petal falling, and time running out.'],
  ['Golden Key', 'A little door with a key in it', 'amber', 'Opens the little door behind the curtain.'],
  ['Puss in Boots', 'A cat in a feathered hat and boots', 'umber', 'Talked his way into a castle.'],
]
const SERIES_RARE: (Series | [string, string, Ink, Ground, string])[] = [
  'The Writer’s Desk',
  ['Date Stamp', 'A date stamp with its wheels', 'violet', 'dots', 'Every page marked with the day it was written.'],
  ['Rough Draft', 'A crumpled page smoothed out', 'umber', 'hatch', 'More rubbed out than left in, and better for it.'],
  ['Wall of Notes', 'A corkboard of notes and string', 'rose', 'checks', 'The whole plot, in yellow squares, on the wall.'],
  ['Night Desk', 'A banker’s lamp', 'amber', 'stars', 'One lamp on, and the street asleep.'],
  ['Fan Mail', 'A bundle of letters tied with string', 'red', 'dots', 'A letter from a reader, kept in the drawer.'],
  ['The Last Line', 'A pen nib on a full stop', 'blue', 'lines', 'Written slowly, to make it last.'],
  ['Proof Copy', 'A page marked up in proof marks', 'plum', 'checks', 'Red marks in every margin, and still a book.'],
  ['Word Count', 'A tally on a page', 'green', 'rays', 'Past the goal, and still going.'],
  'Seasons and Weather',
  ['Equinox', 'A sundial', 'teal', 'rays', 'Day and night the same length, for one day.'],
  ['Monsoon', 'Puddles with rain rings', 'green', 'waves', 'Weeks of rain, and everything growing.'],
  ['Snow Day', 'A snow angel', 'blue', 'dots', 'No school, no post, and a whole day to write.'],
  ['Blossom Rain', 'Falling petals', 'rose', 'dots', 'Petals coming down like snow in May.'],
  ['Lightning at Sea', 'A forked strike over the sea', 'violet', 'waves', 'Seen from the pier, too far off to hear.'],
  ['Late Summer', 'A deckchair', 'amber', 'rays', 'October, and warm enough to sit out.'],
  ['Weather Report', 'A weather map', 'red', 'lines', 'Fair, then rain, then fair again.'],
  ['Valley Fog', 'Treetops in fog', 'umber', 'hatch', 'The hills gone, and only the tops of the trees.'],
  'The Sea',
  ['Sea Star', 'A brittle star', 'violet', 'stars', 'Fallen from the sky, the old sailors said.'],
  ['Lobster Pot', 'A lobster pot', 'red', 'checks', 'Set at dawn, hauled at dusk, and empty by tradition.'],
  ['Castaway', 'A desert island with one palm', 'amber', 'waves', 'Seven words, and a map on the back.'],
  ['Lighthouse Keeper', 'The lamp room with its lens', 'red', 'rays', 'Up the hundred steps, every night, for forty years.'],
  ['Gale Warning', 'Gale flags on a mast', 'blue', 'lines', 'Read out at midnight, and slept to.'],
  ['Pearl Diver', 'An oyster with a pearl', 'rose', 'dots', 'One breath, and the whole bay below.'],
  ['Shoal', 'A shoal of small fish', 'teal', 'waves', 'A thousand fish, turning as one.'],
  ['Becalmed', 'A boat and its reflection', 'olive', 'lines', 'Not a breath of wind, and a good book aboard.'],
  'The Night Sky',
  ['Meteor Shower', 'Many meteors over a hill', 'violet', 'stars', 'A hundred an hour, lying on the lawn.'],
  ['Star Chart', 'A star wheel', 'blue', 'lines', 'Every star named, and some made up.'],
  ['Lift-Off', 'A launch tower and smoke', 'red', 'rays', 'Smoke, fire, and up it goes.'],
  ['Moonrise', 'A big moon over rooftops', 'amber', 'hatch', 'Orange and huge, over the rooftops.'],
  ['Stargazer', 'Binoculars', 'teal', 'dots', 'Up past bedtime, with a blanket and a flask.'],
  ['Night Garden', 'A moth on jasmine', 'green', 'dots', 'Moths, and jasmine, and one star over the wall.'],
  ['Lantern Festival', 'Sky lanterns rising', 'red', 'stars', 'A thousand paper lights, let go at once.'],
  ['Aurora', 'The northern lights over pines', 'green', 'waves', 'Green curtains over the hills, all night.'],
  'Myth and Fable',
  ['Spellbook', 'A spellbook with a clasp and stars', 'violet', 'stars', 'Every page a different spell, and some in pencil.'],
  ['Midnight Ball', 'A ballroom chandelier', 'blue', 'stars', 'The clock striking, and one shoe left behind.'],
  ['Elixir', 'A phial on a chain', 'teal', 'rays', 'One drop, and the story starts again.'],
  ['The Wizard', 'A wizard’s staff with a crystal', 'plum', 'stars', 'Older than the tower, and still learning.'],
  ['The Hundredth Door', 'A door ajar with light behind', 'red', 'checks', 'The one they told you not to open.'],
  ['The Golden Goose', 'A goose and its golden egg', 'amber', 'rays', 'One golden feather a day, and a long queue to touch it.'],
  ['Fairy Dance', 'A ring of toadstools', 'rose', 'dots', 'Step inside the ring, and a night is a hundred years.'],
  ['Once Upon a Time', 'A storybook with a curled first letter', 'blue', 'lines', 'The four best words to start with.'],
]
const SERIES_UNIQUE: (Series | [string, string, Ink, Ground, string])[] = [
  'The Writer’s Desk',
  ['The Writing Desk', 'A roll-top desk', 'umber', 'lines', 'Pigeonholes full, and one drawer that sticks.'],
  ['The Wastepaper Basket', 'A wastepaper basket', 'olive', 'hatch', 'Full of beginnings that led somewhere else.'],
  ['The Bookends', 'A pair of bookends', 'teal', 'checks', 'Holding up everything you’ve written so far.'],
  'Seasons and Weather',
  ['The Four Seasons', 'A tree in four seasons', 'green', 'checks', 'Blossom, leaf, gold and bare, all in one year.'],
  ['The Snow Globe', 'A snow globe', 'blue', 'stars', 'Shake it, and it’s winter all over again.'],
  ['The Barometer', 'A barometer', 'umber', 'lines', 'Tapped every morning, and believed half the time.'],
  'The Sea',
  ['The Lifebuoy', 'A lifebuoy', 'red', 'waves', 'Thrown from the quay, and caught.'],
  ['The Diving Helmet', 'A diving helmet', 'umber', 'hatch', 'Brass, round windows, and the deep coming up to meet it.'],
  ['The Narwhal', 'A narwhal', 'blue', 'stars', 'The sea’s own unicorn, under the ice.'],
  'The Night Sky',
  ['The Observatory', 'An observatory dome', 'blue', 'stars', 'The roof opens, and the night comes in.'],
  ['The Astronaut', 'An astronaut’s helmet', 'violet', 'stars', 'Floating, tethered, and the Earth out of the window.'],
  'Myth and Fable',
  ['The Magic Lamp', 'A magic lamp', 'amber', 'rays', 'Three wishes, and the small print.'],
  ['The Beanstalk', 'A beanstalk', 'green', 'hatch', 'Up past the clouds, overnight.'],
]
const SERIES_LEGENDARY: (Series | [string, string, Ink, Ground, string])[] = [
  'The Writer’s Desk',
  ['The Inkstand', 'An inkstand', 'gold', 'rays', 'Silver pots, a sand shaker, and a quill for state occasions.'],
  'Seasons and Weather',
  ['The Solstice', 'A sun and moon together', 'gold', 'rays', 'The longest day and the longest night, held in one.'],
  'The Sea',
  ['The Ship in a Bottle', 'A ship in a bottle', 'gold', 'waves', 'Built with tweezers, and raised with one pull of a string.'],
  'The Night Sky',
  ['The Orrery', 'An orrery', 'gold', 'stars', 'Brass planets, turned by hand, round a brass sun.'],
  'Myth and Fable',
  ['The Sword in the Stone', 'A sword in a stone', 'gold', 'rays', 'Pulled out by the one nobody expected.'],
]
const SERIES_MYTHIC: (Series | [string, string, Ink, Ground, string])[] = [
  'The Writer’s Desk',
  ['The Ink Spirit', 'A genie rising from an inkpot', 'plum', 'rays', 'Rub the inkpot, and it writes the next line for you. Once.'],
  'The Sea',
  ['The Mermaid', 'A mermaid’s tail', 'teal', 'waves', 'Sings the sailors home, if they’ll listen.'],
  'The Night Sky',
  ['The Star Whale', 'A whale made of stars', 'violet', 'stars', 'Swims the night, and sings the constellations into place.'],
  'Myth and Fable',
  ['The Griffin', 'A griffin', 'amber', 'rays', 'Half eagle, half lion, and keeper of every unfinished story.'],
]

/** All 425, by number: the first 200's common, rare, unique, legendary and mythic, then the next hundred's, then the five series'. */
export const BOOK: Entry[] = [
  ...COMMON.map(([name, motif, ink, story]) => ({ name, motif, ink: STAMP_INKS[ink], ground: 'plain' as Ground, rarity: 'common' as Rarity, story })),
  ...RARE.map(([name, motif, ink, ground, story]) => ({ name, motif, ink: STAMP_INKS[ink], ground, rarity: 'rare' as Rarity, story })),
  ...UNIQUE.map(([name, motif, ink, ground, story]) => ({ name, motif, ink: STAMP_INKS[ink], ground, rarity: 'unique' as Rarity, story })),
  ...LEGENDARY.map(([name, motif, ink, ground, story]) => ({ name, motif, ink: STAMP_INKS[ink], ground, rarity: 'legendary' as Rarity, story })),
  ...MYTHIC.map(([name, motif, ink, ground, story]) => ({ name, motif, ink: STAMP_INKS[ink], ground, rarity: 'mythic' as Rarity, story })),
  ...MORE_COMMON.map(([name, motif, ink, story]) => ({ name, motif, ink: STAMP_INKS[ink], ground: 'plain' as Ground, rarity: 'common' as Rarity, story })),
  ...MORE_RARE.map(([name, motif, ink, ground, story]) => ({ name, motif, ink: STAMP_INKS[ink], ground, rarity: 'rare' as Rarity, story })),
  ...MORE_UNIQUE.map(([name, motif, ink, ground, story]) => ({ name, motif, ink: STAMP_INKS[ink], ground, rarity: 'unique' as Rarity, story })),
  ...MORE_LEGENDARY.map(([name, motif, ink, ground, story]) => ({ name, motif, ink: STAMP_INKS[ink], ground, rarity: 'legendary' as Rarity, story })),
  ...MORE_MYTHIC.map(([name, motif, ink, ground, story]) => ({ name, motif, ink: STAMP_INKS[ink], ground, rarity: 'mythic' as Rarity, story })),
  ...inSeries(SERIES_COMMON).map(([[name, motif, ink, story], series]) => ({ name, motif, ink: STAMP_INKS[ink], ground: 'plain' as Ground, rarity: 'common' as Rarity, story, series })),
  ...inSeries(SERIES_RARE).map(([[name, motif, ink, ground, story], series]) => ({ name, motif, ink: STAMP_INKS[ink], ground, rarity: 'rare' as Rarity, story, series })),
  ...inSeries(SERIES_UNIQUE).map(([[name, motif, ink, ground, story], series]) => ({ name, motif, ink: STAMP_INKS[ink], ground, rarity: 'unique' as Rarity, story, series })),
  ...inSeries(SERIES_LEGENDARY).map(([[name, motif, ink, ground, story], series]) => ({ name, motif, ink: STAMP_INKS[ink], ground, rarity: 'legendary' as Rarity, story, series })),
  ...inSeries(SERIES_MYTHIC).map(([[name, motif, ink, ground, story], series]) => ({ name, motif, ink: STAMP_INKS[ink], ground, rarity: 'mythic' as Rarity, story, series })),
].map((entry, i) => ({ ...entry, no: i + 1 }))

/** A stamp in a pack, how likely each rarity is out of 100, as collectible games publish them. */
export const LUCKY: Record<Rarity, number> = { mythic: 0.5, legendary: 1.5, unique: 5, rare: 23, common: 70 }

/** A number from 0 to just under 1 for `seed`, the same on every device: FNV-1a, then mixed so seeds a letter apart land far apart. */
function chance(seed: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < seed.length; i++) hash = Math.imul(hash ^ seed.charCodeAt(i), 0x01000193)
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b)
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35)
  return ((hash ^ (hash >>> 16)) >>> 0) / 2 ** 32
}

/**
 * A stamp drawn for `seed`, by number: at the odds, the day's (LUCKY) or a
 * pack's of its own (lib/market RARITY_PACKS), only of the rarities they
 * give, the same for the same seed on every device, and nothing else to tip
 * them. It's any stamp of its rarity, as in a pack of cards, so repeats come
 * along with new ones.
 */
export function drawStamp(seed: string, odds: Partial<Record<Rarity, number>> = LUCKY): number {
  // Rarest first, as LUCKY's: at the day's odds, out of 100, as every draw so far has been.
  const kinds = (Object.keys(LUCKY) as Rarity[]).filter((one) => (odds[one] ?? 0) > 0)
  let roll = chance(`${seed}:lucky`) * kinds.reduce((sum, one) => sum + odds[one]!, 0)
  const rarity = kinds.find((one) => (roll -= odds[one]!) < 0) ?? kinds[kinds.length - 1]
  const choices = BOOK.filter((entry) => entry.rarity === rarity)
  return choices[Math.floor(chance(`${seed}:stamp`) * choices.length)].no
}

/** The day's pack, by number: one stamp, the day's draw. */
export function packFor(day: string): number[] {
  return [drawStamp(day)]
}

/** The stamps from the book received (lib/rewards), by number: the days each came, oldest first. */
export function foundIn(received: [string, number][]): Map<number, string[]> {
  const found = new Map<number, string[]>()
  for (const [day, no] of [...received].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) found.set(no, [...(found.get(no) ?? []), day])
  return found
}
