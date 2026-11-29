import { useContext, useId } from 'react'
import { motion } from '../lib/motion'
import type { Stamp } from '../lib/rewards'
import { Stars } from '../lib/stars'
import { MOTIFS } from '../lib/stampWords'
import { STAMP_INKS, type Ground, type Rarity } from '../lib/stampbook'
import { shortDay } from '../lib/time'

/** Each motif in lib/stampWords' MOTIFS, in that order, drawn in a 28-unit square about the middle. */
const DRAWN: string[] = [
  // A nib, point down, with its slit and breather hole.
  'M0 13 L-7 0 Q-7 -7 -4 -13 H4 Q7 -7 7 0 Z M0 13 V1 M1.8 -2 a1.8 1.8 0 1 1 -3.6 0 a1.8 1.8 0 1 1 3.6 0',
  // An inkpot.
  'M-10 0 Q-10 -3 -7 -3 H7 Q10 -3 10 0 V9 Q10 12 7 12 H-7 Q-10 12 -10 9 Z M-4 -3 V-8 H4 V-3 M-5 -11 H5 V-8 H-5 Z',
  // A crescent moon.
  'M8.5 -11 A12 12 0 1 0 8.5 11 A12 12 0 0 1 8.5 -11 Z',
  // The sun.
  'M5 0 a5 5 0 1 1 -10 0 a5 5 0 1 1 10 0 M8 0 H12 M5.7 5.7 L8.5 8.5 M0 8 V12 M-5.7 5.7 L-8.5 8.5 M-8 0 H-12 M-5.7 -5.7 L-8.5 -8.5 M0 -8 V-12 M5.7 -5.7 L8.5 -8.5',
  // A leaf.
  'M-10 10 Q-11 -9 10 -10 Q9 11 -10 10 Z M-10 10 L5 -5',
  // Waves.
  'M-13 -4.5 q3.25 -5 6.5 0 t6.5 0 t6.5 0 t6.5 0 M-13 4.5 q3.25 -5 6.5 0 t6.5 0 t6.5 0 t6.5 0',
  // A star.
  'M0 -11 L2.94 -3.05 L11.41 -2.71 L4.76 2.55 L7.05 10.71 L0 6 L-7.05 10.71 L-4.76 2.55 L-11.41 -2.71 L-2.94 -3.05 Z',
  // Mountains.
  'M-13 8.5 L-4 -8.5 L2 1.5 L6 -3.5 L13 8.5 Z M-7 -3 L-4 -1.5 L-1.5 -3.5',
  // A cup of tea, steaming.
  'M-9.5 -3 H6.5 V2 A8 8 0 0 1 -9.5 2 Z M6.5 -1 H8.5 A3 3 0 0 1 8.5 5 H5.5 M-4.5 -7 q-1.5 -2 0 -4 M1.5 -7 q-1.5 -2 0 -4 M-11.5 11 H8.5',
  // An open book.
  'M0 -7 Q-6 -10 -12 -7 V9 Q-6 6 0 9 Q6 6 12 9 V-7 Q6 -10 0 -7 Z M0 -7 V9',
  // A feather.
  'M-10 12 L9 -11 M10 -12 C2 -11 -6 -4 -6 6 C2 6 9 -2 10 -12 Z',
  // A key.
  'M-2 0 a5 5 0 1 1 -10 0 a5 5 0 1 1 10 0 M-2 0 H12 M8 0 V4 M11 0 V3',

  // The doors, 1 to 24 December.
  // A snowflake.
  'M0 -12 V12 M-10.4 -6 L10.4 6 M-10.4 6 L10.4 -6 M-3 -10 L0 -7 L3 -10 M-3 10 L0 7 L3 10 M7.16 7.6 L6.06 3.5 L10.16 2.4 M-10.16 -2.4 L-6.06 -3.5 L-7.16 -7.6 M10.16 -2.4 L6.06 -3.5 L7.16 -7.6 M-7.16 7.6 L-6.06 3.5 L-10.16 2.4',
  // A bright star.
  'M0 -13 L3 -3 L13 0 L3 3 L0 13 L-3 3 L-13 0 L-3 -3 Z',
  // A bell.
  'M-9 8.5 Q-8 0.5 -6 -3.5 Q-4 -8.5 0 -8.5 Q4 -8.5 6 -3.5 Q8 0.5 9 8.5 Z M-11 8.5 H11 M-2 8.5 Q0 12.5 2 8.5 M0 -8.5 V-10.5',
  // A Christmas tree.
  'M0 -13 L-6 -5 H-3 L-9 3 H-5 L-11 10 H11 L5 3 H9 L3 -5 H6 Z M-2 10 V13 H2 V10',
  // A mitten.
  'M-3.5 12.5 V1.5 Q-9.5 -1.5 -7.5 -5.5 Q-5.5 -8.5 -2.5 -4.5 V-7.5 Q-2.5 -12.5 2.5 -12.5 Q8.5 -12.5 8.5 -6.5 V12.5 Z M-3.5 8.5 H8.5',
  // A candle.
  'M-4 -2 H4 V12 H-4 Z M0 -2 V-5 M0 -6 Q-3 -9 0 -13 Q3 -9 0 -6 Z',
  // A present.
  'M-10 -3 H10 V12 H-10 Z M-11 -7 H11 V-3 H-11 Z M0 -7 V12 M0 -7 Q-6 -14 -7 -9 Q-6 -7 0 -7 M0 -7 Q6 -14 7 -9 Q6 -7 0 -7',
  // Holly.
  'M0 4 Q-4 0 -12 2 Q-10 4 -11 7 Q-6 7 0 4 M0 4 Q4 0 12 2 Q10 4 11 7 Q6 7 0 4 M-0.5 -1 a2 2 0 1 1 -4 0 a2 2 0 1 1 4 0 M4.5 -1 a2 2 0 1 1 -4 0 a2 2 0 1 1 4 0 M2 -4.5 a2 2 0 1 1 -4 0 a2 2 0 1 1 4 0',
  // A snowman.
  'M4 -6 a4 4 0 1 1 -8 0 a4 4 0 1 1 8 0 M7 6 a7 7 0 1 1 -14 0 a7 7 0 1 1 14 0 M-4 -10 H4 M-2 -10 V-13 H2 V-10',
  // A stocking.
  'M-2 -11.5 H7 V3.5 Q7 11.5 -1 11.5 Q-8 11.5 -8 6.5 Q-8 2.5 -2 1.5 Z M-3 -7.5 H8',
  // A candy cane, striped.
  'M3 13.5 V-5.5 Q3 -9.5 0 -9.5 Q-3 -9.5 -3 -6.5 H-7 Q-7 -13.5 0 -13.5 Q7 -13.5 7 -5.5 V13.5 Z M3 -0.5 L7 -3.5 M3 5.5 L7 2.5 M3 11.5 L7 8.5 M-3 -8.5 L0 -12.5',
  // A wreath.
  'M10 -1.5 a10 10 0 1 1 -20 0 a10 10 0 1 1 20 0 M6 -1.5 a6 6 0 1 1 -12 0 a6 6 0 1 1 12 0 M0 6.5 L-4 11.5 M0 6.5 L4 11.5',
  // A gingerbread figure.
  'M4 -9 a4 4 0 1 1 -8 0 a4 4 0 1 1 8 0 M-3 -5 H3 L10 -2 L9 1 L4 0 L6 12 L2 12 L0 5 L-2 12 L-6 12 L-4 0 L-9 1 L-10 -2 Z',
  // A pine cone.
  'M0 -12 Q-8 -4 -6 6 Q-4 12 0 13 Q4 12 6 6 Q8 -4 0 -12 Z M-5 -2 L5 2 M-6 4 L6 8 M-3 -7 L4 -4',
  // A bauble.
  'M9 3 a9 9 0 1 1 -18 0 a9 9 0 1 1 18 0 M-3 -6 V-9 H3 V-6 M0 -9 V-12 M-9 3 Q0 7 9 3',
  // A robin.
  'M-8.5 0 Q-8.5 -10 0.5 -10 Q6.5 -10 8.5 -6 L12.5 -5 L8.5 -3 Q8.5 6 -0.5 6 Q-4.5 6 -8.5 0 Z M-8.5 0 L-12.5 4 M0.5 6 V10 M3.5 6 V10',
  // The moon and a star.
  'M-0.5 -10 A10 10 0 1 0 -0.5 10 A10 10 0 0 1 -0.5 -10 Z M6.5 -6 L7.5 -3 L10.5 -3 L8 -1 L9 2 L6.5 0 L4 2 L5 -1 L2.5 -3 L5.5 -3 Z',
  // A sled, with its rope.
  'M-12 7 H8 Q12 7 12 3 Q12 0 9 0 M-8 7 V3 M5 7 V3 M-11 3 H8 V0 H-11 Z M9 0 L13 -6',
  // A mug of cocoa.
  'M-9.5 -4 H4.5 V8 Q4.5 11 1.5 11 H-6.5 Q-9.5 11 -9.5 8 Z M4.5 -1 H6.5 Q9.5 -1 9.5 3 Q9.5 6 4.5 6 M-6.5 -4 V-7 H-3.5 V-4 M-1.5 -7 q-1.5 -2 0 -4',
  // A scarf: the loop round the neck, and its two fringed ends.
  'M-11 -10.5 Q0 -4.5 11 -10.5 V-6.5 Q0 -0.5 -11 -6.5 Z M-2 -3.5 L-5 8.5 H-1 L1 -3.5 M2 -3.5 L4 7.5 H8 L5 -4.5 M-5 8.5 V10.5 M-3 8.5 V10.5 M-1 8.5 V10.5 M4 7.5 V9.5 M6 7.5 V9.5 M8 7.5 V9.5',
  // A lantern.
  'M-6 -6 H6 V9 H-6 Z M-8 -6 H8 M-8 9 H8 M-3 -6 Q0 -12 3 -6 M0 0 Q-2 3 0 5 Q2 3 0 0 Z',
  // A house in winter.
  'M-11 -0.5 L0 -10.5 L11 -0.5 M-8 -3.5 V10.5 H8 V-3.5 M-3 10.5 V3.5 H3 V10.5 M4 -6.5 V-10.5 H7 V-3.5',
  // An ice skate.
  'M-10.5 -11 H-3.5 V-1 Q3.5 -1 8.5 3 V7 H-10.5 Z M-12.5 11 H10.5 Q12.5 11 12.5 9 M-7.5 7 V11 M5.5 7 V11',
  // A star over the hills.
  'M-13 12 Q-6 3 1 12 M-3 12 Q5 4 13 12 M0 -13 L1.5 -8.5 L6 -8 L2.5 -5 L3.5 -0.5 L0 -3 L-3.5 -0.5 L-2.5 -5 L-6 -8 L-1.5 -8.5 Z M-9 -8 V-6 M-10 -7 H-8 M9 -4 V-2 M8 -3 H10',

  // Christmas Day: a gold star, shining.
  'M0 -8 L2.9 -1.3 L10.3 -1.3 L4.4 3.3 L6.5 10.6 L0 6.2 L-6.5 10.6 L-4.4 3.3 L-10.3 -1.3 L-2.9 -1.3 Z M0 -12 V-10 M11.5 -7 L10 -6 M-11.5 -7 L-10 -6 M11 12 L9.5 11 M-11 12 L-9.5 11',

  // First steps: two footprints, the right one ahead: a narrow heel, a wide ball, and the toes, the big one inside.
  'M-5.5 12 C-7.6 12 -8.6 9.6 -8.4 6.4 C-8.2 2.6 -7.4 -0.4 -4.8 -0.4 C-2.4 -0.4 -1.8 2.4 -2.2 5.8 C-2.5 9.2 -3.3 12 -5.5 12 Z M-2.3 -2.7 a1.25 1.25 0 1 1 -2.5 0 a1.25 1.25 0 1 1 2.5 0 M-5.2 -3.3 a0.9 0.9 0 1 1 -1.8 0 a0.9 0.9 0 1 1 1.8 0 M-7.2 -2.6 a0.8 0.8 0 1 1 -1.6 0 a0.8 0.8 0 1 1 1.6 0 M-8.7 -1.2 a0.7 0.7 0 1 1 -1.4 0 a0.7 0.7 0 1 1 1.4 0 M5.5 4 C7.6 4 8.6 1.6 8.4 -1.6 C8.2 -5.4 7.4 -8.4 4.8 -8.4 C2.4 -8.4 1.8 -5.6 2.2 -2.2 C2.5 1.2 3.3 4 5.5 4 Z M4.8 -10.7 a1.25 1.25 0 1 1 -2.5 0 a1.25 1.25 0 1 1 2.5 0 M7 -11.3 a0.9 0.9 0 1 1 -1.8 0 a0.9 0.9 0 1 1 1.8 0 M8.8 -10.6 a0.8 0.8 0 1 1 -1.6 0 a0.8 0.8 0 1 1 1.6 0 M10.1 -9.2 a0.7 0.7 0 1 1 -1.4 0 a0.7 0.7 0 1 1 1.4 0',

  // The stampbook's drawings (lib/stampbook).
  // A pencil, point down to the left: its lead, the sharpened wood, a facet, the ferrule and a rubber.
  'M-11 11 L-9.2 5.7 L7.2 -10.8 A2.55 2.55 0 0 1 10.8 -7.2 L-5.7 9.2 Z M-9.2 5.7 L-5.7 9.2 M5.2 -8.8 L8.8 -5.2 M-7.45 7.45 L7 -7 M-10.4 9.4 L-9.4 10.4',
  // An envelope, from the back: its flap and folds.
  'M-12 -8 H12 V9 H-12 Z M-12 -8 L0 2 L12 -8 M-12 9 L-3.5 -0.9 M12 9 L3.5 -0.9',
  // A lighthouse: a striped tower, its gallery and lamp room, a door, and the beams.
  'M-6 12 L-4 -4 H4 L6 12 Z M-6.5 -4 H6.5 M-3 -4 V-9 H3 V-4 M-4.5 -9 L0 -13 L4.5 -9 Z M-5.4 7 H5.4 M-4.7 2 H4.7 M-1.5 12 V9 H1.5 V12 M-11 12 H-6 M6 12 H11 M5.5 -7.5 L12.5 -10 M5.5 -5.5 L12.5 -3 M-5.5 -7.5 L-12.5 -10 M-5.5 -5.5 L-12.5 -3',
  // A paper boat on the water.
  'M-12 0 H12 L7 7 H-7 Z M-8 0 L0 -12 L8 0 M0 -12 V0 M-12 11 q2 -2 4 0 t4 0 t4 0 t4 0 t4 0 t4 0',
  // A typewriter: a sheet in, written on, the carriage and its knobs, the keys and the space bar.
  'M-6 -3 V-12 H6 V-3 M-3.5 -9 H3.5 M-3.5 -6 H2 M-11 -3 H11 V0 H-11 Z M-13 -1.5 H-11 M11 -1.5 H13 M-10 0 H10 L13 12 H-13 Z M-8 4.5 h0.01 M-4 4.5 h0.01 M0 4.5 h0.01 M4 4.5 h0.01 M8 4.5 h0.01 M-6 7.5 h0.01 M-2 7.5 h0.01 M2 7.5 h0.01 M6 7.5 h0.01 M-4 10 H4',
  // A desk lamp: its base, a jointed arm, the shade, the bulb and its light.
  'M-12.5 11.5 H-0.5 Q-0.5 8.5 -6.5 8.5 Q-12.5 8.5 -12.5 11.5 Z M-6.5 8.5 L-10.5 -1.5 L-2 -10 M-9.1 -1.5 a1.4 1.4 0 1 1 -2.8 0 a1.4 1.4 0 1 1 2.8 0 M-2.56 -9.44 L-0.44 -11.56 L8.4 -7.6 L1.4 -0.6 Z M6.31 -5.51 A2 2 0 0 1 3.49 -2.69 M8.5 0 L10.5 2 M5 2.1 L5.9 4.7 M9.7 -3.7 L12.1 -3.1',
  // A rain cloud, and two rows of rain.
  'M-9 1 A4 4 0 0 1 -8 -7 A6 6 0 0 1 4 -8 A5 5 0 0 1 9 1 Z M-6 4.5 L-7.5 8 M-1 4.5 L-2.5 8 M4 4.5 L2.5 8 M-3.5 10.5 L-4.3 12.5 M1.5 10.5 L0.7 12.5 M6.5 10.5 L5.7 12.5',
  // An umbrella: a scalloped canopy, its ribs, and a crook handle.
  'M-12 0 A12 11 0 0 1 12 0 Q10 -2.5 8 0 Q6 -2.5 4 0 Q2 -2.5 0 0 Q-2 -2.5 -4 0 Q-6 -2.5 -8 0 Q-10 -2.5 -12 0 Z M0 -11 V-13 M0 0 V9 Q0 12 -3 12 Q-6 12 -6 9 M0 -11 Q-5 -7 -4 0 M0 -11 Q5 -7 4 0',
  // A bicycle: two wheels, the frame, a saddle, the handlebars and a pedal.
  'M-2 4 a5 5 0 1 1 -10 0 a5 5 0 1 1 10 0 M12 4 a5 5 0 1 1 -10 0 a5 5 0 1 1 10 0 M-7 4 H0 L-2.5 -4 Z M-2.5 -4 H4.5 L0 4 M4.5 -4 L7 4 M4.5 -4 L3.5 -7.5 H7 M-5 -5 H-0.5 M-1.5 2 L1.5 6',
  // A cat, sitting: ears, eyes, nose and whiskers, and its tail round its feet.
  'M-8 -4 L-8 -12 L-4 -8.5 H0 L4 -12 L4 -4 Q4 1 -2 1 Q-8 1 -8 -4 Z M-6 0.5 Q-11 4 -10 12 H6 Q7 4 2 0.5 M6 12 Q11 12 10.5 6 M-4.6 -4.5 h0.01 M0.6 -4.5 h0.01 M-2.8 -2.2 H-1.2 L-2 -1.3 Z M-6 -2 L-11 -3 M2 -2 L7 -3',
  // A swallow, from above: swept wings and a forked tail.
  'M0 -11 Q2 -11 2 -7 Q7 -8 13 -3 Q7 -4 2 -1 L1.5 4 L5 12 L0 6 L-5 12 L-1.5 4 L-2 -1 Q-7 -4 -13 -3 Q-7 -8 -2 -7 Q-2 -11 0 -11 Z M3 -5 L9 -4 M-3 -5 L-9 -4',
  // A fish: an eye, a gill, scales and fins.
  'M-11.5 2 Q-3.5 -7 5.5 2 Q-3.5 11 -11.5 2 Z M5.5 2 L11.5 -3 V7 Z M-6.5 0.8 h0.01 M-3.5 -1.5 Q-1.5 2 -3.5 5.5 M0.5 0 q1.5 2 0 4 M-2.5 -2.4 L0.5 -6.5 L3 -1.2',
  // A tree: a round crown, a trunk branching into it, and the ground.
  'M-3 6 Q-11 7 -10 0 Q-13 -6 -6 -8 Q-4 -13 1 -12 Q7 -13 8 -7 Q13 -4 10 1 Q11 7 3 6 Z M-2 6 L-2.5 12 H2.5 L2 6 M0 6 V2 L-3 -1 M0 3 L3 0 M-9 12 H9',
  // A tulip, with two leaves.
  'M-6 -10.5 L-3 -6.5 L0 -11.5 L3 -6.5 L6 -10.5 Q7 -0.5 0 0.5 Q-7 -0.5 -6 -10.5 Z M0 0.5 V11.5 M0 8.5 Q-8 7.5 -8 -0.5 Q-2 1.5 0 8.5 M0 6.5 Q7 5.5 8 -2.5 Q2 0.5 0 6.5',
  // A mushroom: a spotted cap on its stem.
  'M-12 0 Q-12 -11 0 -11 Q12 -11 12 0 Z M-4 0 Q-5 10 -4.5 12 H4.5 Q5 10 4 0 M-4.5 -5.5 a1.6 1.6 0 1 1 -3.2 0 a1.6 1.6 0 1 1 3.2 0 M3.6 -7 a1.8 1.8 0 1 1 -3.6 0 a1.8 1.8 0 1 1 3.6 0 M9.4 -3 a1.3 1.3 0 1 1 -2.6 0 a1.3 1.3 0 1 1 2.6 0 M-10 12 H10',
  // An alarm clock: its face and hands, two bells, a hammer and feet.
  'M9 1 a9 9 0 1 1 -18 0 a9 9 0 1 1 18 0 M0 1 V-4.5 M0 1 L4 3 M0 -6 V-5.2 M7 1 H6.2 M0 8 V7.2 M-7 1 H-6.2 M-10 -6 A4 4 0 0 1 -5 -11 Z M10 -6 A4 4 0 0 0 5 -11 Z M-6 8 L-8 12 M6 8 L8 12 M0 -8 V-10 M-2 -10 H2',
  // An hourglass, running: sand above, a thread falling, a heap below.
  'M-8 -12 H8 M-8 12 H8 M-6 -12 Q-6 -3 -1 0 Q-6 3 -6 12 M6 -12 Q6 -3 1 0 Q6 3 6 12 M-3.5 -5 H3.5 L0 -1.5 Z M0 1.5 V5 M-4.5 11 Q0 6.5 4.5 11 Z',
  // A compass rose in its ring, with the half points marked.
  'M12 0 a12 12 0 1 1 -24 0 a12 12 0 1 1 24 0 M0 -10 L2.5 -2.5 L10 0 L2.5 2.5 L0 10 L-2.5 2.5 L-10 0 L-2.5 -2.5 Z M8.5 -8.5 L7.1 -7.1 M-8.5 -8.5 L-7.1 -7.1 M8.5 8.5 L7.1 7.1 M-8.5 8.5 L-7.1 7.1 M0 0 h0.01',
  // A paper plane, its folds, and the air behind it.
  'M-13 0 L12 -10 L4 10 L-1 4 Z M12 -10 L-1 4 L-2 10 L1 6.4 M-13 7 H-8 M-12 11 H-6',
  // A hot-air balloon: its gores and band, the ropes and the basket.
  'M0 -13 C8 -13 10 -6 8 -1 C6.5 3 3 5 2.5 7 H-2.5 C-3 5 -6.5 3 -8 -1 C-10 -6 -8 -13 0 -13 Z M0 -13 C-4.5 -8 -4 2 -1.5 7 M0 -13 C4.5 -8 4 2 1.5 7 M-8.8 -3 Q0 -1 8.8 -3 M-2.5 7 V9.5 M2.5 7 V9.5 M-3.5 9.5 H3.5 L3 13 H-3 Z',
  // A sailboat: hull, mast, mainsail and jib, on the water.
  'M-11 5 H11 L8 10 H-8 Z M0 5 V-13 M1.5 -12 L10 3 H1.5 Z M-1.5 -10 L-9 3 H-1.5 Z M-12 13 q2 -2 4 0 t4 0 t4 0 t4 0 t4 0 t4 0',
  // An anchor: ring, stock, shank, arms and flukes.
  'M2 -10 a2 2 0 1 1 -4 0 a2 2 0 1 1 4 0 M0 -8 V11 M-5 -5 H5 M-10 3 Q-9 11 0 11 Q9 11 10 3 M-12.5 5.5 L-10 2.5 L-7.5 5 M12.5 5.5 L10 2.5 L7.5 5',
  // A spiral shell, ribbed: half turns, each wider than the last.
  'M-2 1 A2 2 0 0 1 2 1 A4 4 0 0 1 -6 1 A6 6 0 0 1 6 1 A8 8 0 0 1 -10 1 A10 10 0 0 1 10 1 M0 -5 V-9 M4.24 -3.24 L7.07 -6.07 M-4.24 -3.24 L-7.07 -6.07 M-2 5 V9 M0.83 3.83 L3.66 6.66 M-4.83 3.83 L-7.66 6.66',
  // A bee: head, eye and feelers, a striped body, wings and sting.
  'M-6 4 a3 3 0 1 1 -6 0 a3 3 0 1 1 6 0 M-6 4 Q-6 -1 2 -1 Q10 -1 11 4 Q10 9 2 9 Q-6 9 -6 4 Z M0 -0.8 V8.8 M4.5 -0.4 V8.4 M11 4 H13 M-1 -1 Q-6 -10 0 -10 Q3 -10 2 -1 M3 -1 Q4 -9 9 -8 Q12 -6 5 -0.5 M-10 1 Q-11 -3 -13 -4 M-8.5 1 Q-8 -3 -6 -4 M-10 3.5 h0.01',
  // A butterfly: body and feelers, four wings, and their spots.
  'M0 -4.5 V9.5 M0 -5.5 Q-1 -9.5 -4 -10.5 M0 -5.5 Q1 -9.5 4 -10.5 M-0.5 -1.5 C-3 -9.5 -12 -10.5 -12 -4.5 C-12 0.5 -5 1.5 -0.5 1.5 Z M0.5 -1.5 C3 -9.5 12 -10.5 12 -4.5 C12 0.5 5 1.5 0.5 1.5 Z M-0.5 2.5 C-6 2.5 -10 5.5 -8 9.5 C-6 12.5 -2 9.5 -0.5 5.5 Z M0.5 2.5 C6 2.5 10 5.5 8 9.5 C6 12.5 2 9.5 0.5 5.5 Z M-7 -4.5 h0.01 M7 -4.5 h0.01 M-5 6.5 h0.01 M5 6.5 h0.01',
  // An apple: its stalk, a leaf, and the light on it.
  'M0 -5 C-4 -8 -11 -7 -11 1 C-11 8 -5 12 -2 11 Q0 10 2 11 C5 12 11 8 11 1 C11 -7 4 -8 0 -5 Z M0 -5 Q0 -9 2 -11 M1 -8 Q5 -12 8 -10 Q5 -7 1 -8 Z M-7 -1 Q-7 -4 -4.5 -4.5',
  // A pair of glasses: two lenses catching the light, the bridge and the arms.
  'M11 0 a5 5 0 1 1 -10 0 a5 5 0 1 1 10 0 M-1 0 a5 5 0 1 1 -10 0 a5 5 0 1 1 10 0 M-1 -1 Q0 -2.5 1 -1 M-11 -1.5 L-13 -5 M11 -1.5 L13 -5 M-8.5 -2 Q-8 -3.4 -6.6 -3.8 M3.5 -2 Q4 -3.4 5.4 -3.8',
  // A stack of three books, spines and titles.
  'M-11 3 H9 V9 H-11 Z M-9 -3 H11 V3 H-9 Z M-10 -9 H8 V-3 H-10 Z M-8 3 V9 M8 -3 V3 M-7 -9 V-3 M-5 6 H4 M-4 0 H6 M-4 -6 H4',
  // A camera: body, lens, viewfinder, flash and shutter button.
  'M-10 -5 H10 Q12 -5 12 -3 V8 Q12 10 10 10 H-10 Q-12 10 -12 8 V-3 Q-12 -5 -10 -5 Z M-5 -5 L-3 -9 H3 L5 -5 M6 2.5 a6 6 0 1 1 -12 0 a6 6 0 1 1 12 0 M3 2.5 a3 3 0 1 1 -6 0 a3 3 0 1 1 6 0 M8 -2.5 H10 M-10 -7 H-7 V-5',
  // A wax seal: the wax spread in bumps round its edge, a ring, and an N.
  seal(),
  // A kite: its spars, and a tail with bows.
  'M0 -14 L8 -5 L0 4 L-8 -5 Z M0 -14 V4 M-8 -5 H8 M0 4 Q-4 7 0 9 Q4 11 1 13 M-3.5 5.5 L-0.8 7.5 M-3.5 7.5 L-0.8 5.5 M1.2 9.6 L3.8 11.4 M1.2 11.4 L3.8 9.6',
  // An owl: ear tufts, round eyes, a beak and a feathered breast.
  'M-8 12 Q-11 0 -8 -7 L-9 -12 L-4 -9 Q0 -10 4 -9 L9 -12 L8 -7 Q11 0 8 12 Z M-0.8 -3 a3 3 0 1 1 -6 0 a3 3 0 1 1 6 0 M6.8 -3 a3 3 0 1 1 -6 0 a3 3 0 1 1 6 0 M-3.8 -3 h0.01 M3.8 -3 h0.01 M-1 0.5 L0 3 L1 0.5 M-3 6 q1.5 1.5 3 0 q1.5 1.5 3 0 M-1.5 9 q1.5 1.5 3 0',
  // A snail: a spiral shell on its back, its foot, and its feelers up.
  'M1 -2 A1.5 1.5 0 0 1 4 -2 A3 3 0 0 1 -2 -2 A4.5 4.5 0 0 1 7 -2 A6 6 0 0 1 -5 -2 A7.5 7.5 0 0 1 10 -2 L10.5 4 M-6 4 Q-9 0 -10.5 0 Q-12 0 -11.5 4 Q-11 8 -7 8 H11 Q14 8 12 5 L9 4 Z M-11 0 L-12.5 -6 M-9.5 0 L-8 -6',
  // A cactus in a pot, with two arms.
  'M-3 7 V-9 Q-3 -12 0 -12 Q3 -12 3 -9 V7 M-3 1 H-6 Q-8 1 -8 -1 V-5 Q-8 -7 -6.5 -7 Q-5 -7 -5 -5 V-1 H-3 M3 -2 H5 V-5 Q5 -7 6.5 -7 Q8 -7 8 -5 V-2 Q8 2 5 2 H3 M0 -9 V5 M-7 7 H7 L6 13 H-6 Z',
  // A whale, spouting: its eye, mouth, belly and tail.
  'M-12.5 3.5 Q-12.5 -4.5 -3.5 -4.5 Q5.5 -4.5 7.5 2.5 L11.5 -2.5 Q10.5 1.5 10 3 Q11.5 4.5 12.5 7.5 L7.5 5.5 Q3.5 10.5 -4.5 9.5 Q-12.5 9.5 -12.5 3.5 Z M-5.5 -5.5 V-9.5 M-5.5 -8 Q-7.5 -10.5 -9.5 -10 M-5.5 -8 Q-3.5 -10.5 -1.5 -10 M-8.5 1.5 h0.01 M-12.5 5 Q-8.5 6 -4.5 4.5 M-8.5 7.5 Q-4.5 8.5 -0.5 8',
  // A ringed planet, tilted, and stars.
  'M7 0 a7 7 0 1 1 -14 0 a7 7 0 1 1 14 0 M-12.56 3.36 A13 4 -15 0 1 12.56 -3.36 A13 4 -15 0 1 -12.56 3.36 M-10 -9 h0.01 M10 8 h0.01 M11 -10 h0.01 M-11 9 h0.01',
  // An acorn: a scaled cup, its stalk, and the nut.
  'M-8 -2 Q-8 -9 0 -9 Q8 -9 8 -2 Z M0 -9 Q0 -12 2 -13 M-6.5 -2 Q-7 7 0 12 Q7 7 6.5 -2 M-5 -2.5 L-3 -7.5 M-1 -2.5 L1 -8.5 M3 -2.5 L5 -7 M-3.5 1 Q-3.5 5 -1.5 7.5',
  // A seedling in a pot: two leaves, their veins.
  'M-6 4 H6 L5 11 H-5 Z M-7 2 H7 V4 H-7 Z M0 2 V-4 M0 -4 Q-9 -4 -10 -11 Q-2 -12 0 -4 Z M0 -1 Q8 -1 10 -7 Q2 -8 0 -1 Z M-2 -6 L-7 -9.5 M2 -3 L7 -6',

  // Each legendary and mythic stamp's own.
  // A laurel wreath, tied with a bow.
  laurel(),
  // A crown: five points, a jewel on each of three, a band set with stones.
  'M-11 7 L-12 -4 L-6 2 L0 -8 L6 2 L12 -4 L11 7 Z M-11 7 H11 V11 H-11 Z M-10.6 -5.8 a1.4 1.4 0 1 1 -2.8 0 a1.4 1.4 0 1 1 2.8 0 M1.4 -9.8 a1.4 1.4 0 1 1 -2.8 0 a1.4 1.4 0 1 1 2.8 0 M13.4 -5.8 a1.4 1.4 0 1 1 -2.8 0 a1.4 1.4 0 1 1 2.8 0 M-6 9 h0.01 M0 9 h0.01 M6 9 h0.01 M0 -2 L1.8 1 L0 4 L-1.8 1 Z',
  // A trophy: a cup with a star on it, two handles, a stem and a stepped base.
  'M-8 -12 H8 V-6 Q8 3 0 3 Q-8 3 -8 -6 Z M-8 -9 H-11 Q-12 -9 -12 -7 Q-12 -2 -6.5 -0.5 M8 -9 H11 Q12 -9 12 -7 Q12 -2 6.5 -0.5 M-1.5 3 V7 M1.5 3 V7 M-5 7 H5 V9 H-5 Z M-7 9 H7 V12 H-7 Z M0 -9.5 L1 -7 L3.5 -6.8 L1.6 -5.2 L2.2 -2.8 L0 -4.1 L-2.2 -2.8 L-1.6 -5.2 L-3.5 -6.8 L-1 -7 Z',
  // A tall ship: two masts under full sail, pennants, portholes, and the sea.
  'M-13 3 H13 L10 9 H-10 Z M-5 3 V-14 M5 3 V-14 M-8.5 -10.5 Q-5 -9 -1.5 -10.5 L-1 -6.5 Q-5 -5 -9 -6.5 Z M-9.5 -4.5 Q-5 -3 -0.5 -4.5 L0 1 Q-5 2.5 -10 1 Z M1.5 -10.5 Q5 -9 8.5 -10.5 L9 -6.5 Q5 -5 1 -6.5 Z M0.5 -4.5 Q5 -3 9.5 -4.5 L10 1 Q5 2.5 0 1 Z M5 -14 L8.5 -13.2 L5 -12.4 M-5 -14 L-8.5 -13.2 L-5 -12.4 M-7 6 h0.01 M-3 6 h0.01 M1 6 h0.01 M5 6 h0.01 M-13 12 q2 -2 4 0 t4 0 t4 0 t4 0 t4 0 t4 0',
  // A treasure chest: a domed lid, iron bands, a lock, and a glint.
  'M-9.5 -0.5 V-4.5 Q-9.5 -10.5 1.5 -10.5 Q12.5 -10.5 12.5 -4.5 V-0.5 Z M-9.5 -0.5 H12.5 V12.5 H-9.5 Z M-5.5 -9.5 V12.5 M8.5 -9.5 V12.5 M-1 -2.5 H4 V3.5 H-1 Z M1.5 0 V1.5 M-9.5 5.5 H-5.5 M8.5 5.5 H12.5 M-9.5 -12.5 l0.7 1.8 l1.8 0.7 l-1.8 0.7 l-0.7 1.8 l-0.7 -1.8 l-1.8 -0.7 l1.8 -0.7 Z',
  // A castle: two towers and a keep, battlements, a gate, windows and a flag.
  'M-12 13 V-7 H-10 V-5 H-8 V-7 H-6 V-1 H-3 V-11 H-1 V-9 H1 V-11 H3 V-1 H6 V-7 H8 V-5 H10 V-7 H12 V13 Z M-3 13 V7 Q0 3 3 7 V13 M-9 -1 V2 M9 -1 V2 M0 -6 V-3 M0 -11 V-14 L3.5 -13 L0 -12',
  // A phoenix: wings raised, a crested head, and a tail of flame.
  'M0 -6 Q2.5 -3 2 2 Q1 5 0 6 Q-1 5 -2 2 Q-2.5 -3 0 -6 Z M1.8 -8 a1.8 1.8 0 1 1 -3.6 0 a1.8 1.8 0 1 1 3.6 0 M1.6 -8.7 L4 -8 L1.6 -7.3 M-0.6 -9.6 Q-1.6 -12 -3.6 -12.4 M0.2 -9.8 Q0.4 -12.6 -1 -14 M-1.5 -3 C-4 -8 -8 -11 -12 -13 C-11.5 -10 -12.5 -8.5 -13 -7.5 C-11.5 -7 -11.5 -5.5 -12.5 -3.5 C-10.5 -3.5 -10 -2 -10.5 -0.5 C-7.5 -1 -4 -0.5 -1.5 0 M-3 -2.5 L-10.5 -10 M-3 -1.5 L-11 -6 M-3 -0.7 L-9.5 -2.2 M1.5 -3 C4 -8 8 -11 12 -13 C11.5 -10 12.5 -8.5 13 -7.5 C11.5 -7 11.5 -5.5 12.5 -3.5 C10.5 -3.5 10 -2 10.5 -0.5 C7.5 -1 4 -0.5 1.5 0 M3 -2.5 L10.5 -10 M3 -1.5 L11 -6 M3 -0.7 L9.5 -2.2 M0 6 C-2 8 -5 9 -6 13 C-4 11.5 -2.5 11.5 -1.5 13 C-1 11 0 10 0 9 C0 10 1 11 1.5 13 C2.5 11.5 4 11.5 6 13 C5 9 2 8 0 6',
  // A unicorn's head: the twisted horn, an ear, eye and nostril, and a flowing mane.
  'M6 13.5 Q4 5.5 0 1.5 L-7 4.5 Q-10 6 -11.5 4 Q-13 1.5 -11 -0.5 L-4 -6.5 Q-2 -8.5 0 -8.5 Q7 -7.5 8 1.5 Q9 8.5 11 13.5 M-3.5 -8 L-8 -13.5 L-1.5 -9.3 M0 -8.5 L0.5 -12.5 L2.5 -8.1 M2 -8.1 Q7 -11.5 8.5 -6.5 Q11.5 -4.5 10 -0.5 Q12.5 2.5 11 5.5 Q13 8.5 11.5 11.5 M-5 -2.5 h0.01 M-10.3 2.1 h0.01 M-5.3 -10.5 L-4 -9.9 M-6.6 -11.9 L-5.4 -11.3',
  // A comet: a bright head, its long tail, and stars.
  'M10.5 -7 a3.5 3.5 0 1 1 -7 0 a3.5 3.5 0 1 1 7 0 M4.5 -9.5 Q-3 -5 -13 6 M4 -5 Q-2 1 -9 12 M3.6 -7.3 Q-4 -2 -12 10 M-7 -11 l0.6 1.6 l1.6 0.6 l-1.6 0.6 l-0.6 1.6 l-0.6 -1.6 l-1.6 -0.6 l1.6 -0.6 Z M9 5 l0.6 1.6 l1.6 0.6 l-1.6 0.6 l-0.6 1.6 l-0.6 -1.6 l-1.6 -0.6 l1.6 -0.6 Z M-1 -12 h0.01 M12 1 h0.01',
  // A winged nib: Nib's own nib, with a wing either side.
  'M0 9.5 L-4.5 1 Q-4.5 -3.5 -2.6 -7.5 H2.6 Q4.5 -3.5 4.5 1 Z M0 9.5 V1.5 M1.2 -0.5 a1.2 1.2 0 1 1 -2.4 0 a1.2 1.2 0 1 1 2.4 0 M-4.2 -3 Q-7 -9 -13 -10 Q-11 -8 -13 -6 Q-10 -5.5 -12.5 -2.5 Q-9 -2.5 -10.5 0.5 Q-7 0 -4.5 1 M-5 -2 L-10.5 -7.5 M-5 -0.5 L-10 -4 M4.2 -3 Q7 -9 13 -10 Q11 -8 13 -6 Q10 -5.5 12.5 -2.5 Q9 -2.5 10.5 0.5 Q7 0 4.5 1 M5 -2 L10.5 -7.5 M5 -0.5 L10 -4',

  // The holidays' (lib/holidays), and Nib's birthday.
  fireworks(),
  dove(),
  // A heart, an arrow through it.
  'M0 9 C-6 4 -11 1 -11 -4 C-11 -8 -8 -10 -5.5 -10 C-3 -10 -1 -8.5 0 -6.5 C1 -8.5 3 -10 5.5 -10 C8 -10 11 -8 11 -4 C11 1 6 4 0 9 Z M-13 8 L13 -9 M13 -9 L9 -8.5 M13 -9 L12 -5 M-13 8 L-12.6 11.2 M-13 8 L-9.8 8.4 M-11.3 6.9 L-10.9 10.1 M-11.3 6.9 L-8.1 7.3',
  // A hall with columns: a pediment and its flag, six columns, and steps.
  'M-12 -4 L0 -11 L12 -4 Z M-12 -4 H12 V-2 H-12 Z M-9 -2 V9 M-5.4 -2 V9 M-1.8 -2 V9 M1.8 -2 V9 M5.4 -2 V9 M9 -2 V9 M-12 9 H12 V11 H-12 Z M-13 11 H13 V13 H-13 Z M0 -11 V-14 L3 -13 L0 -12',
  shamrock(),
  // A painted egg: a zigzag band, a wavy one, and dots.
  'M0 -12 C6 -12 9 -2 9 3 C9 9 5 12 0 12 C-5 12 -9 9 -9 3 C-9 -2 -6 -12 0 -12 Z M-8.4 -1 L-6 -3.5 L-3 -1 L0 -3.5 L3 -1 L6 -3.5 L8.4 -1 M-9 5 Q-6 3 -3 5 T3 5 T9 5 M-3 -7.5 h0.01 M3 -7.5 h0.01 M0 -9.5 h0.01 M-4 9 h0.01 M0 9.5 h0.01 M4 9 h0.01',
  bouquet(),
  poppy(),
  // A necktie under a shirt collar, striped.
  'M-2.5 -12 H2.5 L1.8 -8 H-1.8 Z M-1.8 -8 L-4.5 7 L0 12 L4.5 7 L1.8 -8 M-2.5 -12 L-7.5 -13 L-5.5 -7.5 L-2 -10.5 M2.5 -12 L7.5 -13 L5.5 -7.5 L2 -10.5 M-2.3 -4.2 L2.5 -6.4 M-3.1 0.3 L3.3 -2.6 M-3.9 4.8 L4.1 1.4',
  juneteenth(),
  // A flag on its pole, waving: the canton with its stars, and stripes.
  'M-12 -13.5 V13 M-11 -11 Q-5 -14 0 -11 Q5 -8 11 -11 V3 Q5 6 0 3 Q-5 0 -11 3 Z M-11 -4 Q-6.5 -6.7 -2 -4.94 V-11.94 M-2 -8.44 Q-1 -8 0 -7.5 Q5 -4.5 11 -7.5 M-2 -4.94 Q-1 -4.5 0 -4 Q5 -1 11 -4 M-11 -0.5 Q-5 -3.5 0 -0.5 Q5 2.5 11 -0.5 M-8.6 -9 h0.01 M-5 -9.6 h0.01 M-7 -6.8 h0.01 M-3.8 -7.3 h0.01',
  // A hard hat: its dome, a ridge over it, and the brim.
  'M-10 5 Q-10 -8 0 -8 Q10 -8 10 5 Z M-13 5 H13 Q13 8 10 8 H-10 Q-13 8 -13 5 Z M-2 -7.8 Q-2.6 -1 -2 5 M2 -7.8 Q2.6 -1 2 5',
  // A globe: its lines of latitude and longitude, on a stand.
  'M10 -2.5 a9 9 0 1 1 -18 0 a9 9 0 1 1 18 0 M1 -11.5 A4.5 9 0 0 0 1 6.5 A4.5 9 0 0 0 1 -11.5 M1 -11.5 V6.5 M-8 -2.5 H10 M-6.8 -7 H8.8 M-6.8 2 H8.8 M-10 -2.5 A11 11 0 0 0 8.8 5.3 M1 8.5 V10.5 M-4 11.5 H6',
  // A jack-o'-lantern: its stem, ribs, three-cornered eyes and a toothy grin.
  'M0 -6 C-5 -8 -12 -6 -12 2 C-12 9 -6 12 0 11 C6 12 12 9 12 2 C12 -6 5 -8 0 -6 Z M-1 -6 Q-1 -10 2 -11 L3 -9.5 Q1 -9 1 -6 M-7 -6.5 Q-10 2 -7 10.5 M7 -6.5 Q10 2 7 10.5 M-6.5 0 L-4.5 -3.5 L-2.5 0 Z M2.5 0 L4.5 -3.5 L6.5 0 Z M-6.5 3.5 Q0 9.5 6.5 3.5 L4 4.6 L3 6.4 L1.5 5.2 L0 6.8 L-1.5 5.2 L-3 6.4 L-4 4.6 Z',
  medal(),
  turkey(),
  cake(),

  // Added with the stampbook's 300 (lib/stampbook): drawings for every day, then the new legendary and mythic stamps' own, then the keepsakes'.
  // A spiral notebook: its rings, and lines written.
  'M-8 -12 H10 Q11 -12 11 -11 V11 Q11 12 10 12 H-8 Z M-11 -8 H-5 M-11 -3 H-5 M-11 2 H-5 M-11 7 H-5 M-1.5 -6 H7 M-1.5 -1.5 H7 M-1.5 3 H4.5',
  // A paperclip, its wire turned three times.
  'M2 -4 V6 A2.5 2.5 0 0 1 -3 6 V-9 A4 4 0 0 1 5 -9 V8 A5.5 5.5 0 0 1 -6 8 V-3',
  // A pair of scissors, open: two finger loops, the blades crossing at the pivot.
  scissors(),
  // A teapot: its lid and knob, the spout, the handle and a band.
  'M-7 -4 C-10 -1 -9.5 7 -5 7.5 H5 C9.5 7 10 -1 7 -4 Z M-6.2 -4 Q0 -10.5 6.2 -4 M1.2 -8.6 a1.2 1.2 0 1 1 -2.4 0 a1.2 1.2 0 1 1 2.4 0 M-8.6 0 Q-11.5 -1 -13 -6.5 Q-10.5 -5.5 -8.4 -3.2 M8.3 -2 Q13 -3 12.5 1.5 Q12 5 7.6 5.2 M-8.8 2 H8.8 M-7 10 H7',
  // A light bulb, lit: its glass, the filament, the screw cap and the light.
  'M-4 7 C-4 4.5 -5 3.5 -6.5 2 C-10 -2 -9.5 -11 0 -11 C9.5 -11 10 -2 6.5 2 C5 3.5 4 4.5 4 7 Z M-4 7 H4 M-4 9.4 H4 M-3 11.6 H3 M-1.4 13.4 H1.4 M-2 7 V1 L-1 -2 L0 1 L1 -2 L2 1 V7 M-11.5 -3 H-13.5 M11.5 -3 H13.5 M-9.6 -10.6 L-11.2 -12.2 M9.6 -10.6 L11.2 -12.2',
  // A magnifying glass: the lens catching the light, and its handle.
  `${circle(7, -4.5, -4.5)} M-9.1 -5.1 A4.6 4.6 0 0 1 -5.1 -9.1 M0.45 0.45 L2.5 2.5 M3.77 1.23 L11.27 8.73 A1.8 1.8 0 0 1 8.73 11.27 L1.23 3.77 Z`,
  // A folded map: three panels, a way marked in dots, and a cross.
  'M-12 -9 L-4 -12 L4 -9 L12 -12 V9 L4 12 L-4 9 L-12 12 Z M-4 -12 V9 M4 -9 V12 M-9 6 h0.01 M-7 3.2 h0.01 M-4.5 1.6 h0.01 M-1.5 2.5 h0.01 M1.4 3 h0.01 M4 1.2 h0.01 M6.2 -1 h0.01 M7 -6.5 L10 -3.5 M10 -6.5 L7 -3.5',
  // A ticket: notched sides, a tear line, what it’s for, and a star.
  `M-12 -7 H12 V-2.5 A2.5 2.5 0 0 0 12 2.5 V7 H-12 V2.5 A2.5 2.5 0 0 0 -12 -2.5 Z M5 -5 h0.01 M5 -2.5 h0.01 M5 0 h0.01 M5 2.5 h0.01 M5 5 h0.01 M-8 -2.5 H1.5 M-8 1 H-1 M-8 4 H0.5 ${star(5, 2.3, 1, 8.6, 0)}`,
  // A rose: the bloom furled at its heart, two leaves and a thorn or two.
  `M-6 -9 C-7 -4 -3 -2 0 -2 C3 -2 7 -4 6 -9 C4 -7.4 2 -7.2 0 -8 C-2 -7.2 -4 -7.4 -6 -9 Z M-5.2 -8.4 C-5.6 -13 -1 -13.8 0 -11.2 C1 -13.8 5.6 -13 5.2 -8.4 M-2 -8.6 C-2.2 -11 2.2 -11 2 -8.8 C1.8 -7.6 0 -7.6 -0.4 -8.8 M0 -2 V13 ${leaf(0, 6, -Math.PI * 0.82, 7.5, 2.6)} ${leaf(0, 2.5, -Math.PI * 0.2, 6.5, 2.4)} M0 9.5 L-1.8 8.5 M0 -0.2 L1.6 -1.2`,
  // A rainbow, three bands, from cloud to cloud.
  'M-12 3.5 A12 12 0 0 1 12 3.5 M-8.5 3.5 A8.5 8.5 0 0 1 8.5 3.5 M-5 3.5 A5 5 0 0 1 5 3.5 M-13.5 8.5 Q-14 5.5 -11.5 5.5 Q-11 3 -8.2 3.9 Q-5.8 3.7 -5.8 6.1 Q-4.4 6.9 -5.2 8.5 Z M13.5 8.5 Q14 5.5 11.5 5.5 Q11 3 8.2 3.9 Q5.8 3.7 5.8 6.1 Q4.4 6.9 5.2 8.5 Z',
  // An armchair: a buttoned back, rolled arms, the cushion and its legs.
  'M-8 -1 V-9 Q-8 -12 -5 -12 H5 Q8 -12 8 -9 V-1 M-12 7 V-1 Q-12 -4 -10 -4 Q-8 -4 -8 -1 V7 Z M12 7 V-1 Q12 -4 10 -4 Q8 -4 8 -1 V7 Z M-8 2 Q0 0 8 2 V7 H-8 Z M-12 7 H12 V9 H-12 Z M-10.5 9 V12 M10.5 9 V12 M-3 -7.5 h0.01 M3 -7.5 h0.01 M0 -4.5 h0.01',
  // A fountain pen: the cap posted on the end, its clip, the grip and the nib.
  'M-4 -11.5 Q-4 -13.5 -1 -13.5 Q2 -13.5 2 -11.5 V-1.5 H-4 Z M2 -12 H3.8 V-3.5 Q3.8 -2.2 2.6 -2.2 M-4 -1.5 H2 V3 H-4 Z M-4 3 L-3.2 6.5 H1.2 L2 3 M-3.2 6.5 L-1 13 L1.2 6.5 M-1 13 V9.6 M-1 8.6 h0.01',
  // A telescope on its tripod, pointed at a star.
  telescope(),
  // A scroll on its two rollers, written, with a seal.
  'M-10 -13 H10 A2 2 0 0 1 10 -9 H-10 A2 2 0 0 1 -10 -13 Z M-8 -9 V9 M8 -9 V9 M-10 9 H10 A2 2 0 0 1 10 13 H-10 A2 2 0 0 1 -10 9 Z M-5 -5.5 H5 M-5 -2 H5 M-5 1.5 H3 M-5 5 H0 M5.2 5 a1.8 1.8 0 1 1 -3.6 0 a1.8 1.8 0 1 1 3.6 0',
  // A printing press: its frame, the screw and its bar, the platen, and a sheet on the bed.
  `M-11 -13 H11 V-10 H-11 Z M-9 -10 V12.5 M9 -10 V12.5 M-12.5 12.5 H12.5 M-1.2 -10 V-3 M1.2 -10 V-3 M-1.2 -8.6 L1.2 -7.6 M-1.2 -6.4 L1.2 -5.4 M1.2 -6.6 L12.2 -3.6 ${circle(1.3, 12.6, -3.5)} M-6 -3 H6 V-0.5 H-6 Z M-9 5 H9 V8 H-9 Z M-5 5 L-4.2 2.4 H4.2 L5 5 M-2.4 3.7 H2.4`,
  // A harp: its pillar, the curved neck, the soundboard and its strings.
  'M-9 12 Q-10.5 0 -8 -10 M-8 -10 Q-5 -14 -1 -10 Q4 -5 9 -8.5 Q11 -10 10 -11.5 M-7.6 12.4 L10 -9 M-5.4 12.8 L10.8 -7.2 M-11.5 12.5 H-4 M-5.6 -11.6 V9.8 M-2.6 -10.6 V6.3 M0.4 -8.2 V2.6 M3.4 -6.3 V-1.1 M-8 -10 h0.01',
  // A dragon: horned head, jaws open, its long neck, and a bat’s wing.
  `M-2 -4 Q0 -10 6 -9.5 L12.6 -6.4 Q13.4 -5.2 12.2 -4.4 L7.4 -3.8 L11.4 -1.4 Q11.4 0.4 9.4 0.6 Q4.4 0.8 1.2 1.4 Q-1.6 6 2 13 M-2 -4 Q-6 2 -5 13 M0.6 -8.6 Q-1.6 -13 -6.4 -13.6 Q-3.2 -11.4 -2.2 -6.8 M3 -9.6 Q2.6 -13.6 -0.6 -14 Q1 -12 0.8 -9.2 M5 -6.6 h0.01 M10.6 -6.2 h0.01 M-4 0.5 L-13 -9 Q-11.4 -6 -12.6 -3.4 Q-10 -3.6 -9.8 -0.6 Q-7.4 -1.2 -6.6 1.8 Q-5.6 2 -4.6 3 M-4 0.5 L-12.6 -3.4 M-4 0.5 L-9.8 -0.6`,
  // A kraken: its great head and eyes, and the arms curling.
  `M-6.5 -1 Q-8.5 -13 0 -13 Q8.5 -13 6.5 -1 Z ${circle(1.5, -2.8, -5.5)} ${circle(1.5, 2.8, -5.5)} M-2.8 -5.5 h0.01 M2.8 -5.5 h0.01 M-6.5 -1 Q-12.5 0 -12.5 5 Q-12.5 8.6 -9.6 8 Q-8 7.4 -9 5.8 M-4 0 Q-7.6 6 -5.4 10.4 Q-3.8 12.8 -2.2 11 M-1.2 0.4 Q-1.6 7 0 13 M1.2 0.4 Q3 6.4 1.8 9.6 Q1 11.6 2.8 11.8 M4 0 Q7.6 6 5.4 10.4 Q3.8 12.8 2.2 11 M6.5 -1 Q12.5 0 12.5 5 Q12.5 8.6 9.6 8 Q8 7.4 9 5.8`,
  // A book with a bookmark: its spine, the pages’ edge, a title and the ribbon out of the top.
  'M-9 -9 H8 V13 H-9 Q-11 13 -11 11 V-7 Q-11 -9 -9 -9 Z M-7.5 -9 V13 M8 -9 L10.5 -7.5 V11.5 L8 13 M2.5 -9 V-13.5 L4.5 -11.6 L6.5 -13.5 V-9 M-3.5 -4.5 H4.5 M-3.5 -1 H2.5 M-1.6 6 L0 4 L1.6 6 L0 8 Z',
  // A frog in mid-leap, from above: its eyes, and its legs flung out.
  `M0 -11 C4 -11 6 -8 5.5 -4 C5 1 4.5 5 0 6 C-4.5 5 -5 1 -5.5 -4 C-6 -8 -4 -11 0 -11 Z ${circle(1.8, -3.3, -9.4)} ${circle(1.8, 3.3, -9.4)} M-5.4 -4.5 L-9 -7 L-9.6 -11 M-9.6 -11 L-11.4 -11.6 M-9.6 -11 L-9.4 -13 M-9.6 -11 L-11.2 -9.6 M5.4 -4.5 L9 -7 L9.6 -11 M9.6 -11 L11.4 -11.6 M9.6 -11 L9.4 -13 M9.6 -11 L11.2 -9.6 M-4.2 4 L-7.6 8.4 L-8.6 12.2 M-8.6 12.2 L-10.8 11.6 M-8.6 12.2 L-6.8 12.6 M-8.6 12.2 L-9.8 10.2 M4.2 4 L7.6 8.4 L8.6 12.2 M8.6 12.2 L10.8 11.6 M8.6 12.2 L6.8 12.6 M8.6 12.2 L9.8 10.2 M-2 -6 Q0 -4.8 2 -6`,
  // A clock at midnight: both hands at twelve, and sparkles.
  clockAtMidnight(),
  // A tree stump: its rings, a crack, the bark and the roots.
  'M-10 -5 A10 4.5 0 1 1 10 -5 A10 4.5 0 1 1 -10 -5 M-6.5 -5 A6.5 2.8 0 1 1 6.5 -5 A6.5 2.8 0 1 1 -6.5 -5 M-3.2 -5 A3.2 1.3 0 1 1 3.2 -5 A3.2 1.3 0 1 1 -3.2 -5 M-10 -5 V5 Q-10.5 8 -13 9.5 M10 -5 V5 Q10.5 8 13 9.5 M-13 9.5 Q-6 8 -4 10 Q0 8 4 10 Q6 8 13 9.5 M-6 1 V6 M-1 2 V7.5 M5 1.5 V6.5 M0 -5 L2.5 -3.6',
  // A rosette: a ruffled ring round a star, and two ribbon tails.
  rosette(),
  // Inkwell (components/Buddy), its keepsake's: the nib of the app icon, with its two eyes and smile above the breather hole, the slit and the collar.
  'M0 -12.5 C2 -8 5 -4.5 8 -1 C6 2 4.8 5 4 9 H-4 C-4.8 5 -6 2 -8 -1 C-5 -4.5 -2 -8 0 -12.5 Z M-5.5 9.5 H5.5 V12.5 H-5.5 Z M1.4 1.5 a1.4 1.4 0 1 1 -2.8 0 a1.4 1.4 0 1 1 2.8 0 M0 2.9 V9 M-2.3 -5.2 h0.01 M2.3 -5.2 h0.01 M-1.7 -2.9 Q0 -1.6 1.7 -2.9',

  // Added with the stampbook's 425, its five series: for every day, then each new unique, legendary and mythic stamp's own.
  // A rubber stamp: its knob and neck, the block, the rubber, and what it printed.
  `${circle(3, 0, -10)} M-1.5 -7 V-3 M1.5 -7 V-3 M-9 -3 H9 Q10 -3 10 -2 V2 Q10 3 9 3 H-9 Q-10 3 -10 2 V-2 Q-10 -3 -9 -3 Z M-10.5 3 H10.5 V5.5 H-10.5 Z M-7 8.5 H7 V12.5 H-7 Z M-4.5 10.5 H4.5`,
  // An eraser, a block in two colours, and its crumbs.
  'M-11 3 H5 V10 H-11 Z M-11 3 L-6 -3 H10 L5 3 M10 -3 V4 L5 10 M-3 3 L2 -3 M-3 3 V10 M-9 -8 h0.01 M-4.5 -10.5 h0.01 M0.5 -8.5 h0.01',
  // A sticky note, its corner curling, a few lines on it.
  'M-10 -10 H10 V4 L4 10 H-10 Z M10 4 H5.5 Q4 4 4 5.5 V10 M-6.5 -5.5 H6.5 M-6.5 -1.5 H6.5 M-6.5 2.5 H1',
  // A blossom branch: three flowers open, a twig, and two leaves.
  blossom(),
  // A lightning bolt from a storm cloud, and the rain.
  'M-10 -2 Q-13 -2 -13 -5.5 Q-13 -9 -9.5 -9 Q-8.5 -13 -4 -13 Q0 -13 1 -10 Q2.5 -12 5.5 -11.5 Q9 -11 9 -8 Q13 -8 13 -5 Q13 -2 10 -2 Z M1 -2 L-4 5 H0 L-3 13 L6 3 H2 L5 -2 M-9 1 L-10 4 M9 1 L8 4 M-7 6 L-8 9',
  // A weathervane: a cockerel on the arrow, the pole, and the arms of the compass.
  weathervane(),
  // A starfish, the bumps along its arms.
  starfish(),
  // A crab: its shell, eyes on stalks, claws up, and its legs.
  crab(),
  // A message in a bottle, corked, on the waves.
  'M-9 -7 H3 Q5 -7 6 -4 H10 V0 H6 Q5 3 3 3 H-9 Q-11 3 -11 -2 Q-11 -7 -9 -7 Z M10 -3.8 H12.5 V-0.2 H10 M-6 -4.5 H1 V0.5 H-6 Z M-6 -4.5 Q-7.5 -2 -6 0.5 M-2.5 -4.5 V0.5 M-13 9 q2 -2 4 0 t4 0 t4 0 t4 0 t4 0 t4 0',
  // A constellation: its stars, and the lines between them.
  constellation(),
  // A shooting star, its trails behind it.
  `${star(5, 5.2, 2.2, 6, -6)} M2 -2.5 L-12 11 M4.6 -0.6 L-6.5 11.5 M0.5 -5 L-11 5.5 M-9 -9 h0.01 M12 5 h0.01 M3 9 h0.01`,
  // A rocket: its window, fins, nozzle and flame.
  `M0 -13 Q5 -8 5 2 H-5 Q-5 -8 0 -13 Z ${circle(2, 0, -4.5)} M-5 -2 L-9 5 H-5 V2 M5 -2 L9 5 H5 V2 M-3 2 H3 L2 5 H-2 Z M-2 5 Q-3 9 0 13 Q3 9 2 5 M-11 -9 h0.01 M10 -11 h0.01`,
  // A wizard's hat: its bent point, the band and brim, a star and a moon on it.
  `M-13 9 A13 3.5 0 1 0 13 9 A13 3.5 0 1 0 -13 9 M-8 8 L-2.5 -5 Q0 -12 6.5 -13 Q3.5 -10 4 -5.5 L8 8 M-7 5 Q0 7 7 5 ${star(5, 2.2, 0.9, -1, -0.5)} M3.5 -3 A2 2 0 1 0 3.5 1 A1.4 1.4 0 1 1 3.5 -3 Z`,
  // A potion bottle: a round flask, its cork, what's in it, and bubbles.
  `M-2.5 -9 V-4.5 Q-10 -2 -10 4.5 Q-10 12 0 12 Q10 12 10 4.5 Q10 -2 2.5 -4.5 V-9 M-3.5 -9 H3.5 V-12.5 H-3.5 Z M-9.6 2.5 Q-5 0.5 0 2.5 T9.6 2.5 ${circle(1.1, -3.5, 6.5)} ${circle(0.8, 2.5, 8.8)} ${circle(1.2, 4.5, 5.2)} M5.5 -12 h0.01 M8 -9.5 h0.01`,
  // A glass slipper: a pointed toe, the opening, a slender heel, and its sparkle.
  `M-12.5 7.5 Q-9 4.2 -4.5 3.2 Q-1 2.4 1.4 -0.6 Q3.6 -3.6 7.4 -4 Q10 -4.2 10 -1.4 L9.2 2.2 L9 12.5 H7.6 L7.2 4.4 Q2.4 4.6 -3 7.6 Q-8.6 10 -12.5 7.5 Z M1.4 -0.6 Q4.6 1 9.6 -0.6 M-9 5.6 Q-6 4.4 -3 4.6 ${sparkle(-6.5, -6.5, 2)} ${sparkle(3, -10, 1.2)} M-1.5 -10.5 h0.01`,

  // A roll-top desk: its hood, the pigeonholes, the desktop, two pedestals of drawers.
  'M-12 1 H12 V3 H-12 Z M-10.5 1 V-5 Q-10.5 -12 -3 -12 H10.5 V1 M-8 -6.5 H8 V1 M-8 -6.5 V1 M-2.7 -6.5 V1 M2.7 -6.5 V1 M-8 -2.8 H8 M-11 3 V13 H-4 V3 M4 3 V13 H11 V3 M-11 6.5 H-4 M-11 10 H-4 M4 6.5 H11 M4 10 H11 M-7.5 4.8 h0.01 M-7.5 8.3 h0.01 M7.5 4.8 h0.01 M7.5 8.3 h0.01',
  // A wastepaper basket of wire, full: crumpled pages over the rim, and a sheet half in.
  `M-10 -3.5 H10 L7.5 12 H-7.5 Z M-4.5 -3.5 L-3.5 12 M0 -3.5 V12 M4.5 -3.5 L3.5 12 M-9 4 H9 ${circle(3.2, -4, -7.5)} ${circle(2.8, 2.5, -8.5)} M-6.2 -8.5 L-4 -7 L-2.4 -9 M0.5 -9.4 L2.5 -7.6 L4.2 -9.6 M5.5 -3.5 L8.5 -12.5 L12 -11 L9.5 -3.5`,
  // A pair of bookends, rounded, with books between them, one leaning.
  'M-13 12 V-6 Q-13 -9 -10 -9 V12 M13 12 V-6 Q13 -9 10 -9 V12 M-13.5 12.5 H13.5 M-9 12 V-5 H-5 V12 M-5 12 V-8 H-1 V12 M-1 12 V-3 H3 V12 M3.3 12 L6.6 -6.4 L9.7 -5.8 L7.4 12 M-9 -1 H-5 M-5 -4 H-1 M-1 1 H3',
  // An inkstand: a tray, two pots, a quill in one, a domed lid on the other.
  'M-13 8 H13 L11 12 H-11 Z M-10 8 V2 Q-10 0 -8 0 H-3 Q-1 0 -1 2 V8 M-8 0 V-2 H-5 V0 M2 8 V2 Q2 0 4 0 H9 Q11 0 11 2 V8 M3.5 0 V-2 H9.5 V0 M3.5 -2 Q6.5 -6 9.5 -2 M6.5 -4.5 V-5.6 M-6.5 -2 L-1.5 -14 M-1.5 -14 C-7.5 -12 -8 -6.5 -6 -3.6 C-3.5 -5.8 -0.5 -10 -1.5 -14 Z M-4 6 h0.01 M7 6 h0.01',
  // A genie rising from an inkpot in a curl of smoke, arms folded, and sparkles.
  `M-6 13 V7 Q-6 5 -4 5 H4 Q6 5 6 7 V13 Z M-2.5 5 V3 H2.5 V5 M0 3 Q-3.5 0.5 -0.5 -1.5 Q3 -3.5 -1.5 -2 M-1.5 -2 Q-5 -4 -4.5 -8 M1.5 -2.6 Q5 -4 4.5 -8 M-5.5 -5.5 Q0 -3.5 5.5 -5.5 ${circle(2.4, 0, -10.5)} M0 -12.9 Q1.2 -14.6 2.8 -13.6 M-1 -10.6 h0.01 M1 -10.6 h0.01 ${sparkle(-9.5, -9, 1.6)} ${sparkle(9.5, -3.5, 1.4)}`,
  // A tree in four seasons: a crown in quarters, in blossom, leaf, gold and bare.
  fourSeasons(),
  // A snow globe: a cottage and a fir in the glass, snow falling, on its base.
  `${circle(9.5, 0, -3)} M-7 5.5 H7 L9 12 H-9 Z M-10 12.5 H10 M-4 3 V1.5 M-4 1.5 H-7 L-4 -5 L-1 1.5 Z M0.5 3 V-1 L3.5 -4 L6.5 -1 V3 M3 3 V0.5 H4 V3 M-6.5 -8 h0.01 M0 -9.5 h0.01 M5.5 -8 h0.01 M7.5 -3 h0.01 M-7.5 -3.5 h0.01 M2 -6.5 h0.01 M-6.6 -9.4 A8 8 0 0 1 -2.6 -11.8`,
  // A barometer, banjo-shaped: the thermometer in its neck, the dial and its hand.
  `M-3 -13 H3 V-5 Q9 -3.5 9 4 A9 9 0 1 1 -9 4 Q-9 -3.5 -3 -5 Z M0 -11.5 V-7.2 ${circle(1.1, 0, -6)} ${circle(6, 0, 4.5)} M0 4.5 L3.6 0.6 M-5 1 L-4 1.8 M-2.6 -0.9 L-2 0.1 M0 -1.5 V-0.5 M2.6 -0.9 L2 0.1 M5 1 L4 1.8 M0 4.5 h0.01`,
  // The sun and the moon in one: rays round the one half, a crescent the other, and stars.
  sunAndMoon(),
  // A lifebuoy: its four bands, and the rope looped round it.
  lifebuoy(),
  // A diving helmet: its faceplate and bars, the side ports, the valve and the bolted collar.
  `${circle(9, 0, -2.5)} ${circle(4.5, 0, -1.5)} M-4.5 -1.5 H4.5 M0 -6 V3 ${circle(1.6, -7, -4.5)} ${circle(1.6, 7, -4.5)} M2.5 -11 V-13.5 H5.5 M-11 7.5 Q0 4 11 7.5 L12 12.5 H-12 Z M-8 9.8 h0.01 M-3 9.2 h0.01 M3 9.2 h0.01 M8 9.8 h0.01`,
  // A narwhal: its long tusk twisted, flukes, a flipper, and its spots.
  'M-10.5 2 Q-6 -5.5 3 -4.5 Q9 -4 9 0.5 Q9 5 2 6 Q-5 6.5 -9 3.5 M-10.5 2.5 Q-12 -1 -14 -1.5 Q-12.5 2.5 -14 6 Q-12 6 -10 3.5 M8.4 -2.4 L14 -13 M9.4 -4.8 L10.7 -3.9 M10.6 -7.1 L11.9 -6.2 M11.8 -9.4 L13.1 -8.5 M4.5 -1.2 h0.01 M1 2.5 Q2 6.5 -1 8 M-4 -1.5 h0.01 M-1 -2.5 h0.01 M-6 1 h0.01',
  // A ship in a bottle: two sails on a little sea inside, the cork, and the stand.
  'M-10 -9 H4 Q7 -9 8 -5.5 H11 V-0.5 H8 Q7 3 4 3 H-10 Q-13 3 -13 -3 Q-13 -9 -10 -9 Z M11 -5 H13.5 V-1 H11 M-9 0.5 H2 L0.5 2.2 H-7.5 Z M-3.5 0.5 V-7.5 M-3.5 -7 L-8 -1 H-3.5 M-3 -7 L0.5 -1 H-3 M-3.5 -7.5 L-1.5 -7 L-3.5 -6.5 M-8 3 L-9 9 H-5 L-5.5 3 M1 3 L0.5 9 H4.5 L3.5 3 M-11 9 H7 V11.5 H-11 Z',
  // A mermaid's tail, scaled, its fluke up out of the waves, and sparkles.
  mermaidTail(),
  // An observatory: its dome, the slit open and the telescope out of it, the door, and stars.
  `M-11 13 V3 H11 V13 M-2 13 V8.5 Q0 6.5 2 8.5 V13 M-11 3 A11 11 0 0 1 11 3 M-1.5 -7.9 V3 M2 -7.8 V3 ${bar(0.2, -3, 7.6, -11.6, 2.6)} ${sparkle(-8.5, -10, 1.6)} M10.5 -6 h0.01 M-12 -4 h0.01`,
  // An astronaut's helmet: the visor and what's in it, the Earth and a glint, and the neck ring.
  `${circle(10, 0, -2.5)} M-7 -3 Q-7 -9.5 0 -9.5 Q7 -9.5 7 -3 Q7 3.5 0 3.5 Q-7 3.5 -7 -3 Z ${circle(2.2, 3, -5)} M1 -4 Q3 -6 5 -5 M-5 -4.5 Q-5 -7.5 -2.5 -8 M-8.5 6.5 Q0 9 8.5 6.5 V10.5 Q0 13 -8.5 10.5 Z M-13 -12 h0.01 M12.5 -11 h0.01`,
  // An orrery: the sun on its stand, two orbits, and the planets on their arms.
  orrery(),
  // A whale made of stars: a constellation in a whale's shape, its spout in stars.
  starWhale(),
  // A magic lamp: its lid and handle, the spout, smoke curling up, and a sparkle.
  `M-8 4 Q-9 -2 -1 -2 Q5 -2 7 1 Q10 0 13 -3 Q12 2 8 5 Q2 7 -3 6 Q-7 6 -8 4 Z M-4.5 -2 Q-1 -6.5 2.5 -2 ${circle(0.9, -1, -6.4)} M-8 1.5 Q-13 0.5 -12 4 Q-11 7 -7.2 5 M-3 6 L-4 9 H2 L1 6.5 M-6 9 H4 M13 -3 Q11 -7 13 -9 Q14.8 -11 12 -13.5 ${sparkle(-8, -9, 1.8)}`,
  // A beanstalk: its stem twisting up into a cloud, three leaves, and a tendril.
  `M-1 13 Q-7 6 -1 1 Q5 -4 -1 -8 Q-3.5 -10 -1 -11.5 ${leaf(-3.5, 7, -2.7, 6.5, 2.6)} ${leaf(1.5, -1.5, -0.35, 6.5, 2.6)} ${leaf(-1.5, -7, -2.6, 5.5, 2.2)} M2 3.5 q3 0 3 -2 q0 -2 -2 -1 M-4 -11 Q-4 -14 -1 -13.5 Q1 -15 3.5 -13 Q7 -13.5 7 -11 Z M-7 13 H6`,
  // A sword in a stone: the blade gone in, the crossguard, grip and pommel, and light about it.
  `M-12 13 L-10 6 L-6 3 L-1.5 4 L4 2 L9 4 L12 13 Z M-6 3 L-5 7 M4 2 L5 6.5 M-1.2 4 V-4 M1.2 4 V-4 M-6.5 -4 H6.5 V-6 H-6.5 Z M-1 -6 V-11 M1 -6 V-11 M-1 -8.5 L1 -7.5 ${circle(1.5, 0, -12.5)} M-5 -11 L-8 -13 M5 -11 L8 -13 M-6.5 -8.5 L-10.5 -9.5 M6.5 -8.5 L10.5 -9.5`,
  // A griffin: an eagle's head, hooked beak and ear tufts, a wing raised, and a lion's body and tail.
  griffin(),
  // So that no two stamps share a drawing: one of its own for every other new stamp, by series.
  // The Writer's Desk.
  // A page stamped approved: its corner turned, lines, and a round mark with a tick.
  `M-9 -12 H5 L10 -7 V12 H-9 Z M5 -12 V-7 H10 M-6 -7 H2 M-6 -3.5 H6 M-6 0 H4 ${circle(4.6, 3, 6.5)} M0.8 6.6 L2.4 8.4 L5.4 4.6`,
  // A school slate in its frame, half wiped, and the chalk.
  `M-12 -9 H12 V8 H-12 Z M-9.5 -6.5 H9.5 V5.5 H-9.5 Z M-6.5 -2.5 Q-3.5 -4.5 -0.5 -2.5 M-6.5 1.5 Q-2.5 -0.5 1.5 1.5 M4 -3 L7 0 ${bar(3, 11.5, 11, 10, 2)}`,
  // A finger with a string tied round it, in a bow.
  'M-4 13 V-6 Q-4 -11 0 -11 Q4 -11 4 -6 V13 M-2 -9.5 Q0 -11 2 -9.5 V-7 H-2 Z M-4 -1 H4 M-4 1 H4 M4 0 Q9 -5 10.5 -1.5 Q10 1.5 4 0 Q9 3.5 7.5 7 M4 0 Q7 5.5 3.5 8.5 M-2 6 H2',
  // A pencil in a sharpener, and the shavings curling off.
  `M-1 -5 H9 V5 H-1 Z M1 -5 L7 -1 ${circle(0.8, 7, 3)} M-13 -2 H-5 L-1 0 L-5 2 H-13 Z M-5 -2 V2 M-13 -2 V2 M-9 9 q2 -3 4 0 q2 3 4 0 M2 11 q2 -3 4 0 q1.5 2 3 0 M-12 12 h0.01`,
  // A tin of nibs, its lid up, three nibs inside.
  'M-11 -2 H11 V9 Q11 11 9 11 H-9 Q-11 11 -11 9 Z M-11 -2 L-9 -10 H9 L11 -2 M-4 -6.5 H4 M-6 8 L-7.6 3 Q-7.6 0.6 -6 0 Q-4.4 0.6 -4.4 3 Z M-6 8 V4 M0 8 L-1.6 3 Q-1.6 0.6 0 0 Q1.6 0.6 1.6 3 Z M0 8 V4 M6 8 L4.4 3 Q4.4 0.6 6 0 Q7.6 0.6 7.6 3 Z M6 8 V4',
  // An ink bottle, its label, and the dropper over it with a drop.
  'M-7 -1 H7 V12 H-7 Z M-4 -1 V-3.5 H4 V-1 M-5 3 H5 V8 H-5 Z M-3 5.5 H3 M-1.6 -10 V-12.4 Q-1.6 -14 0 -14 Q1.6 -14 1.6 -12.4 V-10 Z M-0.8 -10 L-0.5 -6.6 H0.5 L0.8 -10 M0 -5.4 h0.01',
  // A journal open: lines on one page, a sunrise drawn on the other.
  'M0 -7 Q-6 -10 -12 -7 V9 Q-6 6 0 9 Q6 6 12 9 V-7 Q6 -10 0 -7 Z M0 -7 V9 M-9.5 -4 H-2.5 M-9.5 -0.5 H-2.5 M-9.5 3 H-4.5 M3 3.5 A3.5 3.5 0 0 1 10 3.5 M2.4 3.5 H10.6 M6.5 -2 V-3.6 M3 -0.4 L2 -1.4 M10 -0.4 L11 -1.4',
  // A cafetière: its glass, the plunger and knob, the handle and spout, the coffee in it.
  'M-6 -7 H6 V11 H-6 Z M-7.5 11 H7.5 M6 -4 H8.5 Q10 -4 10 -2 V6 Q10 8 8.5 8 H6 M-7 -7 H7 V-9 H-7 Z M-7 -8 L-9.5 -10 M0 -9 V-12 M-2 -12.5 H2 M-6 1 Q0 -0.5 6 1 M-3.5 4 h0.01 M2.5 6 h0.01 M0 8.5 h0.01',
  // A desk tidy: a pencil, a ruler and a brush in a pot, and a paperclip on its rim.
  'M-7 0 H7 L6 12 H-6 Z M-5 0 V-9 L-4 -12 L-3 -9 V0 M-5 -9 H-3 M0 0 V-12 H3 V0 M0 -9 H1.5 M0 -6 H1.5 M0 -3 H1.5 M5 0 L6 -7 Q7.5 -11 7.5 -6.6 L6.6 0 M3 4 H8.5 A1 1 0 0 1 8.5 6 H3.5',
  // A second draft stapled to the first: two pages, the staple and the lines.
  'M-8 -9 H6 V12 H-8 Z M-5 -12 H9 V9 H6 M-5 -12 V-9 M-6.5 -7.5 L-3 -5.5 M-5 -2 H3 M-5 1.5 H3 M-5 5 H1 M-5 8.5 H2',
  // A date stamp: its bar to hold, the frame, the wheels, and the date printed.
  'M-8 -12 H8 V-9 H-8 Z M-6 -9 V2 M6 -9 V2 M-6 -4 H6 V2 H-6 Z M-2 -4 V2 M2 -4 V2 M-8 2 H8 V4.5 H-8 Z M-8 8 H8 V12 H-8 Z M-6 10 H-3 M-1.5 10 H1.5 M3 10 H6',
  // A crumpled page smoothed out, creased, a line scribbled through.
  'M-9 -11 L8 -12 L10 11 L-8 12 Z M-9 -11 L1 -1 L10 11 M8 -12 L1 -1 L-8 12 M-6 -5 q1.5 -2 3 0 t3 0 t3 0 M-5 6 H4',
  // A corkboard: three notes pinned, and the string running between the pins.
  `M-12 -10 H12 V10 H-12 Z M-10 -7 H-3 V-1 H-10 Z M1 -8 H9 V-1 H1 Z M-5 2 H3 V8 H-5 Z ${circle(0.9, -6.5, -7)} ${circle(0.9, 5, -8)} ${circle(0.9, -1, 2)} M-6.5 -6 L-1 1 L5 -7`,
  // A banker's lamp: its long shade on a curved arm, the base, its pull chain, the light, and the desk.
  'M-11 -4 L-9 -10 H9 L11 -4 Z M-9 -7 H9 M-1 -4 Q-3 2 2 6 M-6 6 H8 V9 H-6 Z M7 -4 V0 M7 0.8 h0.01 M-13 9 H13 M-9 -2 L-11.5 2.5 M9 -2 L11.5 2.5 M-11 -12.5 h0.01 M11.5 -13 h0.01',
  // A bundle of letters, three deep, tied with string in a bow.
  'M-11 -7 H11 V4 H-11 Z M-11 -7 L0 -1 L11 -7 M-10 4 V7 H12 V-4 H11 M-9 7 V9.5 H13 V-1 H12 M-11 -1.5 H11 M3 -7 V4 M3 -1.5 Q0 -5.5 -1 -2.5 Q0 -0.5 3 -1.5 Q6 -5.5 7 -2.5 Q6 -0.5 3 -1.5 M3 -1.5 L1 2.5 M3 -1.5 L5 2.5',
  // A nib at the end of the last line, on its full stop.
  `M-13 8 q2 -2 4 0 t4 0 t3 0 ${circle(1.2, 0, 8)} M1 6 L3 -3 Q6 -9 12 -12 Q10 -5 5 -1 Z M1 6 L7.5 -6.5 M6 -4 h0.01`,
  // A proof: lines marked with a caret, a loop to take out, and notes in the margin.
  'M-10 -12 H8 V12 H-10 Z M-7 -8 H5 M-7 -4 H1 M1 -4 L2.5 -6 L4 -4 M-7 0 H5 M-7 0 Q-4 -2 -1 0 M-7 4 H3 M10 -8.5 L13 -10 M10 4 Q12 1 13.5 3 Q14 5 12.5 6 M-7 8 H0',
  // A page of tallies: four and a fifth across, twice, and a line under.
  'M-10 -11 H10 V11 H-10 Z M-7 -6 V2 M-5 -6 V2 M-3 -6 V2 M-1 -6 V2 M-8 -0 L0 -4.5 M3 -6 V2 M5 -6 V2 M7 -6 V2 M-7 6.5 H7',

  // Seasons and Weather.
  // A single cherry blossom: five petals, each notched, and its stamens.
  cherryBlossom(),
  // A sunflower bowed in the rain, its leaf, and the rain coming down.
  `${bumps(12, 3.2, 5.8, 4, -5)} ${circle(2.6, 4, -5)} M2.5 0.6 Q-2 6 -1 13 ${leaf(-1.5, 7.5, -2.6, 5.5, 2.2)} M-10 -12 L-12 -7 M-6 -9 L-8 -4 M-11 -1 L-13 4 M11 4 L9 9 M-6 3 L-8 8`,
  // The west wind's face, cheeks puffed, blowing.
  `${circle(6.5, -6, 0)} M-5 -2 h0.01 M-6.6 -3.6 Q-5 -4.6 -3.4 -3.6 ${circle(1.1, 0.6, 1.4)} M-3.4 3 Q-1.6 4.2 -0.4 2.6 M-12 -3 q-2 -3 1 -4.5 M-10 -6.5 q-1 -3 2 -3.6 M-6 -6.5 q1 -3 3 -2 M2.5 0.4 Q7 -1.6 13 -1 M2.5 2.4 Q8 3.4 12.5 5.4 M2 -1.6 Q6 -6 11.5 -6.4`,
  // Icicles hanging from a gutter, one about to drip.
  'M-13 -11 H13 V-8 H-13 Z M-11 -8 L-9.5 4 L-8 -8 M-6 -8 L-4.8 -1 L-3.6 -8 M-2 -8 L0 9 L2 -8 M4 -8 L5.2 1 L6.4 -8 M8.5 -8 L10 5 L11.5 -8 M0 11.6 h0.01',
  // Frost on a window: its frame, and the ferns of ice across it.
  frostFern(),
  // An ice lolly melting in the sun: its drips, the stick, and drops falling.
  `M-5 -6 V2 Q-4 5 -3 2 Q-1.5 6 0 2 Q1.5 4.5 3 2 Q4 4 5 2 V-6 Q5 -11 0 -11 Q-5 -11 -5 -6 Z M-1.2 4.2 V11.5 Q0 12.8 1.2 11.5 V4.2 M-2.5 -7.5 V-2 M-3 7.5 h0.01 M3.5 8 h0.01 ${circle(2.4, 9.5, -9.5)} M9.5 -13.6 V-14.6 M13.6 -9.5 H14.6 M12.4 -12.4 L13.2 -13.2`,
  // A wellington boot, leaves kicked up round it.
  `M-6 -11 H2 V3 Q8 3 10 6 Q11 8 10 10 H-6 Z M-6 6 H10 M-6 -8 H2 ${leaf(-11, -6, -0.6, 4.4, 1.7)} ${leaf(7, -9, -2.2, 4.4, 1.7)} ${leaf(-12.5, 5, 0.4, 3.8, 1.5)} ${leaf(6, -3, 0.9, 3.4, 1.4)}`,
  // Rain on a window: its frame and bars, drops, and the trails they leave.
  raindrops(),
  // A bobble hat, knitted, with its fluffy bobble, and a scarf below with a fringe.
  `M-8.5 -1 Q-8.5 -9 0 -9 Q8.5 -9 8.5 -1 Z M-9.5 -1 H9.5 V3 H-9.5 Z M-6.5 -4.5 L-4.5 -6.5 L-2.5 -4.5 L-0.5 -6.5 L1.5 -4.5 L3.5 -6.5 L5.5 -4.5 M-6.5 -1 V3 M-3 -1 V3 M0.5 -1 V3 M4 -1 V3 M7.5 -1 V3 ${bumps(8, 1.8, 3, 0, -11)} M-12 5.5 H8 V9 H-12 Z M4 9 L5 13 H9 L8 9 M5.6 13 V14.4 M7.4 13 V14.4`,
  // An apple tree, apples in it, and a ladder against it.
  `${bumps(8, 6.4, 8.6, -3, -5)} ${circle(1.1, -6, -7)} ${circle(1.1, -1, -9)} ${circle(1.1, -4, -2)} ${circle(1.1, 1, -4)} M-4 3 V13 M-2 3 V13 M3 13 L9 -3 M6.5 13 L12.5 -3 M4.1 10 L7.6 10 M5.2 7 L8.7 7 M6.3 4 L9.8 4 M7.4 1 L10.9 1`,
  // A sundial from above: its round face and the hours, the gnomon, its shadow, and the sun.
  `${circle(10, 0, 1)} ${circle(7.6, 0, 1)} ${Array.from({ length: 12 }, (_, i) => `M${at(7.6, (i / 12) * Math.PI * 2, 0, 1)} L${at(10, (i / 12) * Math.PI * 2, 0, 1)}`).join(' ')} M0 1 L-2 -6.5 L2 -6.5 Z M0 1 L5.4 5.6 ${circle(2, -10.5, -11)}`,
  // Puddles ringed by the rain still falling into them.
  'M-12 6 A6.5 2.2 0 1 0 1 6 A6.5 2.2 0 1 0 -12 6 M-8.5 6 A3 1 0 1 0 -2.5 6 A3 1 0 1 0 -8.5 6 M3 10 A5 1.8 0 1 0 13 10 A5 1.8 0 1 0 3 10 M6 10 A2 0.7 0 1 0 10 10 A2 0.7 0 1 0 6 10 M-9 -12 L-10 -6 M-3 -10 L-4 -4 M3 -12 L2 -6 M9 -9 L8 -3 M-6 -3 L-7 2 M6 -2 L5 3',
  // A snow angel: head, the wings swept, the skirt, in the snow.
  `${circle(2.6, 0, -9)} M-2 -5.6 Q-13 -10 -12 -1 Q-8 0 -3 -1.4 M2 -5.6 Q13 -10 12 -1 Q8 0 3 -1.4 M-3 -2 L-8 11 Q0 13 8 11 L3 -2 M-12 7 h0.01 M12 6 h0.01 M-10 12 h0.01 M10 12.5 h0.01`,
  // Petals falling on the wind.
  `${leaf(-10, -9, 0.4, 4.2, 1.8)} ${leaf(-2, -12, 1.2, 4, 1.7)} ${leaf(6, -8, -0.3, 4.2, 1.8)} ${leaf(-7, -1, 2.2, 4, 1.7)} ${leaf(3, 1, 0.7, 4.2, 1.8)} ${leaf(-11, 8, -0.8, 3.8, 1.6)} ${leaf(8, 7, 1.8, 4, 1.7)} M-13 4 Q-5 -2 1 4 T13 2`,
  // A storm over the sea: the cloud's edge, forked lightning, and two rows of waves.
  'M-13 -11 Q-8 -13.5 -3 -11 Q2 -13.5 7 -11 Q11 -12.5 13 -11 M-1 -11 L-4 -3 L0 -4 L-3 4 M-2.6 -0.4 L1.6 3 M-13 6 q2 -2 4 0 t4 0 t4 0 t4 0 t4 0 t4 0 M-13 10.5 q2 -2 4 0 t4 0 t4 0 t4 0 t4 0 t4 0',
  // A deckchair from the front: its striped canvas slung between the rails, the legs, and the sun.
  `M-9 -10 H9 M-8 -10 L-9 12 M8 -10 L9 12 M-9 4 H9 M-7.5 4 L-11.5 12 M7.5 4 L11.5 12 M-7 -10 Q-6.5 -2 -6 4 M7 -10 Q6.5 -2 6 4 M-3.5 -10 Q-3 -2 -2.5 4 M0 -10 V4 M3.5 -10 Q3 -2 2.5 4 ${circle(2, 10.5, -12)}`,
  // A weather map: its edges, the isobars, a front with its teeth, and a sun.
  `M-12 -11 H12 V11 H-12 Z M-12 -2 Q-4 -8 4 -3 T12 -5 M-12 5 Q-2 -1 6 4 T12 3 M-8.6 -4.4 L-7.4 -6.6 L-6.4 -5 M-3 -6 L-1.6 -7.8 L-0.6 -5.6 ${circle(2, -6, 7)} M7 -8 Q6.5 -10 8.5 -10 Q9.5 -11.5 11 -10.2 Q12 -10 11.6 -8 Z`,
  // Treetops through the fog: three firs, and bands of mist across them.
  'M-10 -1 L-7 -10 L-4 -1 M-3 -3 L1 -13 L5 -3 M5 0 L8.5 -9 L12 0 M-13 0 H13 M-13 4 Q-6 2 0 4 T13 4 M-13 8 H13 M-11 12 H11',

  // The Sea.
  // A rock pool among the rocks, a starfish in it, and weed.
  `M-13 4 Q-12 -4 -6 -6 Q-2 -9 3 -7 Q10 -8 12 -2 Q14 4 9 8 Q2 12 -6 10 Q-12 9 -13 4 Z M-9 2 Q-8 -3 -2 -3 Q6 -4 8 1 Q8 6 0 6.5 Q-8 6.5 -9 2 Z ${star(5, 2.8, 1.2, -1.5, 1.5)} M4.5 5 q1 -2 0 -4 M6 5 q1.5 -2 0.5 -4`,
  // A hermit crab: its coiled shell, and out of it, its eyes on stalks, a big claw and its legs, on the sand.
  `${circle(6.4, 4, -2)} M4 -2 m2.6 0 a2.6 2.6 0 1 1 -2.6 -2.6 M4 -8.4 Q9.6 -6.6 10 -2 M-2 -1 L-6 -7 M0 -3 L-3 -9 ${circle(1, -6.4, -7.8)} ${circle(1, -3.4, -9.8)} M-2.4 1.6 Q-10 0 -11 4.6 Q-10.6 8 -7 7 L-9 5.6 M-7 7 Q-4 7.4 -2.4 4.6 M-1 4 L-4 10 M1 4.4 L-0.6 10.6 M3 4.4 L3.6 10.4 M-13 11.6 H13`,
  // A letter come ashore: unrolled on the sand, its corner curling.
  'M-8 -11 H8 V8 H-8 Z M8 -11 Q11 -11 11 -8 Q8 -8 8 -11 M-5 -7 H3 M-5 -3.5 H5 M-5 0 H5 M-5 3.5 H1 M-13 11 q3 -1.5 6 0 t6 0 t6 0 t6 0',
  // A breakwater's posts in the high water, the sea over them.
  'M-10 -2 V-10 H-7 V-2 M-4 -2 V-12 H-1 V-2 M2 -2 V-9 H5 V-2 M8 -2 V-11 H11 V-2 M-13 -2 q2 -2 4 0 t4 0 t4 0 t4 0 t4 0 t4 0 M-13 3 q2 -2 4 0 t4 0 t4 0 t4 0 t4 0 t4 0 M-13 8 q2 -2 4 0 t4 0 t4 0 t4 0 t4 0 t4 0 M-2.5 -14 h0.01 M6.5 -13 h0.01',
  // Beach huts in a row, striped, bunting strung over them, and the sand.
  'M-12.5 11 V1 L-9 -3 L-5.5 1 V11 M-10.5 11 V5 H-7.5 V11 M-3.5 11 V1 L0 -3 L3.5 1 V11 M-1.5 11 V5 H1.5 V11 M5.5 11 V1 L9 -3 L12.5 1 V11 M7.5 11 V5 H10.5 V11 M-12.5 2.6 H-5.5 M-3.5 2.6 H3.5 M5.5 2.6 H12.5 M-13 -9 Q0 -5 13 -9 M-8.6 -7.4 L-7.4 -5 L-6 -7 M-2.4 -6.2 L-1 -3.8 L0.4 -6 M3.8 -6.6 L5 -4.2 L6.4 -6.8 M-13 11 H13',
  // A harbour wall of stone, a rod bent over it, the line and its float.
  `M-13 13 V0 H2 V13 M-13 4 H2 M-13 8.5 H2 M-8 0 V4 M-3 4 V8.5 M-9 8.5 V13 M-4 8.5 V13 M-3 0 Q4 -12 12 -9 M12 -9 V5 ${circle(1.2, 12, 6.4)} M2 10 q2 -1.5 4 0 t4 0 t3 0`,
  // A rowing boat, its two oars out, and the water.
  `M-12 0 H12 Q10 7 4 7 H-6 Q-11 7 -12 0 Z M-12 0 Q0 2 12 0 M-8 -3 L-12 8 M7 -3 L11 8 ${leaf(-12, 8, 1.9, 3.6, 1.4)} ${leaf(11, 8, 1.2, 3.6, 1.4)} M12 0 Q13 -5 10 -8 M-13 11 q2 -1.5 4 0 t4 0 t4 0 t4 0 t4 0 t4 0`,
  // A whelk: its tall spire, the whorls, and the mouth.
  'M2 -13 L-5 3 Q-7 9 -2 11 Q4 13 7 7 Q8 3 6 0 Z M2 -13 L-1 -6 M-2.6 -2.5 Q1 -4.5 5.4 -3 M-4.6 2 Q1 -0.4 6.4 1.4 M1 3.4 Q-1 8 3 9 Q6 7 5 3.4',
  // A mackerel on the line, hooked, its stripes and fins and forked tail.
  'M0 -14 V-9.6 M0 -9.6 Q0 -7 -1.4 -7.4 M0 -7 Q4 -3 3.5 4 Q2.5 9 0 11 Q-2.5 9 -3.5 4 Q-4 -3 0 -7 Z M-2 -1 L0 0 L2 -1 M-2.6 2 L0 3 L2.6 2 M-2.6 5 L0 6 L2.6 5 M-1 -4 h0.01 M3.5 1 L6 3 M-3.5 1 L-6 3 M0 11 Q-3 12 -4 14 M0 11 Q3 12 4 14',
  // A humpback breaching, its long fin out, the grooves of its throat, and the splash.
  'M-10 10 Q-8 -2 2 -9 Q6 -12 9 -9 Q11 -6 7 -3 Q0 3 -4 12 M4 -7 L0 -3 M5.5 -5.5 L1.5 -1.5 M0 -3 Q-7 -2 -12 -6 Q-8 -1 -1 0 M5 -8 h0.01 M-13 11 Q-10 7 -8 11 Q-5 7 -2 11 M-6 6 h0.01 M-10 4 h0.01 M-13 13.5 H13',
  // A brittle star: a small disc, and five long arms curling.
  brittleStar(),
  // A lobster pot: its netted dome, the way in, and the rope to its buoy.
  `M-11 9 V0 Q-11 -9 0 -9 Q11 -9 11 0 V9 Z M-11 9 H11 M-5.5 9 V-7.4 M5.5 9 V-7.4 M-11 4 H11 M-11 -1 H11 ${circle(2.6, 0, 2)} M11 -1 Q13.5 -6 10.5 -10 ${circle(1.6, 9.6, -11.8)}`,
  // A desert island: one palm and its coconuts, the sand, and the sea round it.
  `M-9 8 Q0 1 9 8 M0 5 Q1 -2 -1 -8 M-1 -8 Q-7 -11 -11 -6 M-1 -8 Q-5 -13 -9 -12.5 M-1 -8 Q4 -13 9 -11 M-1 -8 Q5 -9 10 -4 M-1 -6.4 h0.01 M0.6 -7 h0.01 M-13 10.5 q2 -1.5 4 0 t4 0 t4 0 t4 0 t4 0 t4 0 ${circle(2, 10, 1)}`,
  // A lighthouse's lamp room: the dome, the glass and its lens, the gallery, and the beams.
  `M-5 -8 Q0 -13 5 -8 Z M0 -12.2 V-14 M-5 -8 H5 V2 H-5 Z ${circle(2.4, 0, -3)} ${circle(1, 0, -3)} M-8 2 H8 V4 H-8 Z M-8 2 V-1 H8 V2 M-5 4 L-6 13 M5 4 L6 13 M-5 -5 L-13 -9 M-5 -1 L-13 1 M5 -5 L13 -9 M5 -1 L13 1`,
  // Gale warning: two cones hoisted on the mast, its pennant, and the sea.
  'M0 13 V-13 M-7 -9 H7 M-3 -8 H3 L0 -2 Z M-3 -1 H3 L0 5 Z M0 -13 L5 -11.5 L0 -10 M-13 10 q2 -2 4 0 t4 0 t4 0 t4 0 t4 0 t4 0',
  // An oyster open, its pearl, and a sparkle.
  `M-12 2 Q-10 10 0 10 Q10 10 12 2 Q0 4 -12 2 Z M-12 1 Q-11 -9 0 -10 Q11 -9 12 1 Q0 -2 -12 1 Z M-6 -6 Q-4 -2 -3 0 M0 -8 V-1 M6 -6 Q4 -2 3 0 ${circle(2.4, 0, 5)} M-0.8 4.2 h0.01 ${sparkle(9.5, -11.5, 1.4)}`,
  // A shoal of small fish, turning together.
  shoal(),
  // A boat becalmed: its sail hanging, the sea dead flat, and the boat again in it, upside down.
  `M-7 0 H7 L5 3 H-5 Z M0 0 V-11 M0 -10.5 L6 -1.5 H0.4 M-13 3.4 H-8 M8 3.4 H13 M-5 4.6 H5 M-3 5.8 H3 M0 6.8 V7.6 M0 9 V9.8 M0 11.2 V12 M1.6 7.6 h0.01 M3 9.4 h0.01 M4.4 11.2 h0.01 ${circle(2, 9.5, -9.5)} M-12 -8 H-6 M-11 -5 H-7`,
  // The Night Sky.
  // Orion: his shoulders and feet in stars, and his belt of three.
  orion(),
  // A star caught in a jar, its lid tied, and the jar glowing.
  `M-6 -7 V9 Q-6 12 -3 12 H3 Q6 12 6 9 V-7 M-7 -10 H7 V-7 H-7 Z M7 -8.5 L10 -6 ${star(5, 4.2, 1.8, 0, 2.5)} M-3.6 -3.4 L-2.8 -2.6 M3.6 -3.4 L2.8 -2.6 M0 -5 V-4.2 M-11 -2 h0.01 M10.5 3 h0.01`,
  // A lunar lander on its four legs and pads, its window and antenna, on the Moon, the Earth above.
  `M-5 -6 H5 V1 H-5 Z M-3.5 -6 L-2 -9.6 H2 L3.5 -6 M-5 1 L-9 9 M5 1 L9 9 M-5 1 L-3 6 M5 1 L3 6 M-11 9 H-7 M7 9 H11 M0 -9.6 V-12.6 M-1.6 -12.6 H1.6 ${circle(1.4, 0, -2.6)} M-13 12 Q0 10 13 12 ${circle(1.8, 10.5, -10.5)}`,
  // A half moon: the disc with its line between, and craters on the lit side.
  `${circle(9)} M0 -9 V9 ${circle(1.5, 4.5, -3.5)} ${circle(1, 5.5, 4)} ${circle(0.8, 2.2, 1)} M-12 -10 h0.01 M12 9 h0.01`,
  // A window lit at night: its panes, the sill, the light out of it, a crescent and stars.
  'M-6 -5 H6 V7 H-6 Z M0 -5 V7 M-6 1 H6 M-8 7 H8 V9 H-8 Z M-8 -5 L-11 -8 M8 -5 L11 -8 M-8 1 H-11 M8 1 H11 M-8 -12 A3.4 3.4 0 1 0 -8 -5.2 A3.4 3.4 0 0 1 -8 -12 Z M6 -11 h0.01 M10 -13 h0.01 M-12 12 H12',
  // The morning star over the rooftops and their chimneys.
  `M-13 13 V3 L-7 -2 L-1 3 V13 M-1 5 L5 0 L11 5 V13 M-10.6 0 V-3 H-8.6 V-1.6 M7.4 1.6 V-2 H9.4 V3.2 M-4 8 H-2 M3 8 H5 ${star(4, 4, 1.2, 3, -9.5)} M-9 -10 h0.01 M10 -12 h0.01`,
  // A paper lantern on its stick, ribbed, lit, with a tassel.
  'M-13 -8 L6 -12 M2 -11.2 V-7.4 M-5 -6 H9 M-5 6 H9 M2 -7.4 Q10 -7.4 10 0 Q10 6 2 6 Q-6 6 -6 0 Q-6 -7.4 2 -7.4 Z M2 -7.4 Q-1 0 2 6 M2 -7.4 Q5 0 2 6 M2 6 V10 M1 10 L2 13 L3 10 M-9 2 h0.01 M12.5 2 h0.01',
  // A full moon, its craters, half behind a cloud.
  `M-5.6 -0.4 A8 8 0 1 1 9.8 1.4 ${circle(1.4, 2, -6)} ${circle(1, 6, -2)} M-12 8 Q-14 4 -10 3 Q-10 -1 -5 0 Q-3 -3 1 -1 Q5 -1 5 3 Q9 3 9 6 Q9 9 6 9 H-10 Q-12 9 -12 8 Z M-11 -9 h0.01 M12 -11 h0.01`,
  // A little round planet, a house and a tree on it, and stars about.
  `${circle(7.5, 0, 4.5)} M-2 -3 V-6.6 L0.6 -9.2 L3.2 -6.6 V-3 M0 -3 V-5 H1.4 V-3 M-5.2 -2.4 V-5 ${circle(1.6, -5.2, -6.4)} M-8 3 Q0 6 8 3 ${sparkle(-10, -10, 1.4)} M10 -9 h0.01 M12 2 h0.01`,
  // Meteors falling, many at once, over a hill and its firs.
  meteors(),
  // A star wheel: the sky in its window, and the days round its rim.
  starWheel(),
  // A rocket lifting off its tower in a cloud of smoke.
  'M-3 -2 V-9 Q-3 -12.6 0 -14 Q3 -12.6 3 -9 V-2 Z M-3 -4.4 L-5.6 0 H-3 M3 -4.4 L5.6 0 H3 M-1.6 -2 Q0 3 1.6 -2 M-12 10 Q-13 6 -9 6 Q-8 2 -4 4 Q-1 1 2 4 Q6 2 7 6 Q11 6 10 10 Z M8 13 V-8 M12 13 V-8 M8 -8 H12 M8 -4 L12 0 M12 -4 L8 0 M8 4 L12 8 M12 4 L8 8',
  // A big moon rising over the rooftops.
  `M-8.5 4 A8.5 8.5 0 1 1 8.5 4 ${circle(1.4, -3, -6)} ${circle(1, 3, -2)} M-13 13 V7 L-9 4 L-5 7 V5 H-2 V7 H2 L6 4 L10 7 H13 V13 M-9 9.5 h0.01 M6 9.5 h0.01`,
  // A pair of binoculars, their lenses catching the light, and stars.
  `M-9 -2 H-2 V9 Q-2 12 -5.5 12 Q-9 12 -9 9 Z M2 -2 H9 V9 Q9 12 5.5 12 Q2 12 2 9 Z M-8 -2 V-6 H-3 V-2 M3 -2 V-6 H8 V-2 M-2 2.5 H2 M-2 6 H2 M-7.5 9.6 Q-5.5 8 -3.5 9.6 M3.5 9.6 Q5.5 8 7.5 9.6 ${sparkle(0, -11, 1.6)} M-10 -11 h0.01 M10 -12 h0.01`,
  // A moth with its wings spread, over jasmine.
  `M0 -7 V3 M0 -5 Q-8 -11 -11 -5 Q-8 -1 0 -2 M0 -5 Q8 -11 11 -5 Q8 -1 0 -2 M0 -2 Q-7 0 -6 4 Q-3 4 0 1 M0 -2 Q7 0 6 4 Q3 4 0 1 M0 -7 Q-2 -10 -3.6 -10.6 M0 -7 Q2 -10 3.6 -10.6 ${circle(1, -6, -5.4)} ${circle(1, 6, -5.4)} ${bumps(5, 0.8, 2.2, -8, 9.5)} ${bumps(5, 0.8, 2.2, 7.5, 8.5)} M-8 11.6 Q-4 8 0 13 M7.5 10.6 L5 13`,
  // Sky lanterns, let go, rising and lit.
  skyLanterns(),
  // The northern lights in curtains over a row of pines.
  'M-12 -12 Q-8 -6 -10 0 M-7 -13 Q-3 -7 -5 -1 M-2 -12 Q2 -6 0 0 M3 -13 Q7 -7 5 -1 M8 -12 Q12 -6 10 0 M-13 -6 Q-6 -10 0 -6 T13 -6 M-11 12 L-8 2 L-5 12 Z M-4 12 L0 -0 L4 12 Z M5 12 L8.5 3 L12 12 Z M-13 12.5 H13',

  // Myth and Fable.
  // A broom, its bristles bound, and a sparkle of the magic in it.
  `M-11 -12 L4 3 M3 4.5 L8 1.5 M4 3 L2 6 L6 13 L13 9 L9 2 Z M4 6 L8 12 M6 4 L10.5 10 M7.5 2.5 L12 8 ${sparkle(-6, 4, 1.6)} M-9 -2 h0.01 M2 -9 h0.01`,
  // A heart-shaped bottle, stoppered, the potion in it, and bubbles.
  `M0 12 C-6 7 -11 3 -11 -2 C-11 -6 -8 -8 -5.5 -8 C-3 -8 -1.5 -6.5 -1.5 -6.5 V-9 H1.5 V-6.5 C1.5 -6.5 3 -8 5.5 -8 C8 -8 11 -6 11 -2 C11 3 6 7 0 12 Z M-2.2 -9 H2.2 V-12.6 H-2.2 Z M-10 1 Q-5 -1 0 1 T10 1 ${circle(0.9, -4, 5)} ${circle(0.7, 3, 6.5)} ${circle(0.8, 1, 3.5)}`,
  // A pumpkin coach: its ribs and window, the curling stem, and two wheels.
  `M-10 2 Q-11 -9 0 -9 Q11 -9 10 2 Q9 7 0 7 Q-9 7 -10 2 Z M-5 -8.6 Q-8 -1 -5 6.6 M5 -8.6 Q8 -1 5 6.6 M-3 -5 H3 V0 H-3 Z M0 -9 Q0 -11.6 2 -12.6 Q4 -13 4 -11 ${circle(3, -7, 10)} ${circle(3, 7, 10)} M-7 7 V13 M-10 10 H-4 M7 7 V13 M4 10 H10`,
  // A magic mirror: its frame and crown, a face in the glass, and its stand.
  `M0 -12.6 Q9 -11.6 9 -2 Q9 8 0 9 Q-9 8 -9 -2 Q-9 -11.6 0 -12.6 Z M0 -10.2 Q6.6 -9.6 6.6 -2 Q6.6 6 0 6.6 Q-6.6 6 -6.6 -2 Q-6.6 -9.6 0 -10.2 Z M-3 -12.2 L-2 -14 L0 -13 L2 -14 L3 -12.2 M0 9 V12 M-5 13 H5 M-2.6 -3 h0.01 M2.6 -3 h0.01 M-2 1 Q0 2.6 2 1 ${sparkle(4, -7, 1.2)}`,
  // A frog with a crown, sitting, its big eyes and wide mouth.
  `M-9 10 Q-11 2 -6 -1 Q0 -3 6 -1 Q11 2 9 10 Z ${circle(2.4, -4, -3)} ${circle(2.4, 4, -3)} M-4 -3 h0.01 M4 -3 h0.01 M-4 2 Q0 4.6 4 2 M-5 10 Q-7 12.6 -10 12.6 M5 10 Q7 12.6 10 12.6 M-2.6 -6 V-10 L-1 -8 L0 -10.6 L1 -8 L2.6 -10 V-6 Z`,
  // A toadstool house: its spotted cap, a door and window in the stem, and smoke from the top.
  `M-12 -1 Q-12 -12 0 -12 Q12 -12 12 -1 Q0 1 -12 -1 Z ${circle(1.5, -5, -7)} ${circle(1.2, 2, -9)} ${circle(1.6, 6, -4.6)} M-6 0 Q-7 8 -7 13 H7 Q7 8 6 0 M-2 13 V8 Q0 6 2 8 V13 ${circle(1.4, 4, 4)} M8 -10 Q10 -12 9 -14`,
  // A rose under a glass dome, a petal fallen.
  `M-7 10 V-5 Q-7 -13 0 -13 Q7 -13 7 -5 V10 M-10 10 H10 V13 H-10 Z M-2.6 -5 Q-3 -8 0 -8 Q3 -8 2.6 -5 Q0 -3 -2.6 -5 Z M-1 -7 Q0 -5 1 -7 M0 -3.6 V6 ${leaf(0, 2, -2.5, 3.6, 1.4)} ${leaf(0, 0, -0.6, 3.6, 1.4)} ${leaf(-3, 8, 0.4, 2.2, 1)} M4.6 -9 Q5.8 -6 5.8 -2`,
  // A little door, arched, with a golden key in its lock.
  `M-7 12 V-4 Q-7 -11 0 -11 Q7 -11 7 -4 V12 Z M-7 12 H7 M-2.4 -10.6 V12 M2.4 -10.6 V12 M-7 -3 H-4.6 M-7 7 H-4.6 M4 2 H6.8 ${circle(1.8, 8.6, 2)} ${sparkle(10.5, -9, 1.4)}`,
  // Puss in his boots and plumed hat, whiskered, his tail up.
  `${circle(4.5, 0, -3)} M-8 -6.5 Q0 -9.6 8 -6.5 M-4 -7.6 Q-4 -12 0 -12 Q4 -12 4 -7.6 M3 -11 Q9 -14 12 -9 Q8 -10 4 -9 M-1.8 -3.6 h0.01 M1.8 -3.6 h0.01 M-0.6 -2 L0 -1.2 L0.6 -2 Z M-2 -1.2 L-6 -1.8 M-2 -0.6 L-6 0.4 M2 -1.2 L6 -1.8 M2 -0.6 L6 0.4 M-4 1.6 Q-6 6 -5 9 H5 Q6 6 4 1.6 M-5 9 V13 H-1 V9 M1 9 V13 H5 V9 M-5.6 9 H-0.4 M0.4 9 H5.6 M5 7 Q11 6 9 0`,
  // A spellbook, closed with a clasp, a star on its cover in a ring, and corners bound.
  `M-9 -12 H9 Q10 -12 10 -11 V11 Q10 12 9 12 H-9 Z M-9 -12 Q-11 -12 -11 -10 V10 Q-11 12 -9 12 M10 -2 H13 V2 H10 ${circle(5.6, 0, 0)} ${star(5, 3.6, 1.5, 0, 0.4)} M-9 -9 L-6 -12 M-9 9 L-6 12 M7 -12 L10 -9 M7 12 L10 9`,
  // A chandelier: its chain, the curving arms and candles lit, and crystals hanging.
  'M0 -14 V-9 M-2 -9 H2 M0 -9 V5 M0 -3 Q-6 1 -10 -4 M0 -3 Q6 1 10 -4 M0 -1 Q-4 4 -6 0 M0 -1 Q4 4 6 0 M-11 -4 V-7 H-9 V-4 M9 -4 V-7 H11 V-4 M-7 0 V-3 H-5 V0 M5 0 V-3 H7 V0 M-10 -8.6 h0.01 M10 -8.6 h0.01 M-6 -4.6 h0.01 M6 -4.6 h0.01 M-8 -1 V2 M8 -1 V2 M-8 3 h0.01 M8 3 h0.01 M0 5 L-1 7.6 L0 10.6 L1 7.6 Z',
  // A phial on a chain, stoppered, its elixir glowing.
  `${Array.from({ length: 9 }, (_, i) => { const t = i / 8; return `M${n(-10 + 20 * t)} ${n(-12 + 12 * t * (1 - t) * 1.2)} h0.01` }).join(' ')} M0 -9 V-10.4 M-3 -6 H3 V-9 H-3 Z M-2.5 -6 V8 Q-2.5 11 0 11 Q2.5 11 2.5 8 V-6 M-2.5 2 Q0 1 2.5 2 ${sparkle(-7, 4, 1.6)} ${sparkle(7, 0, 1.4)} M6 9 h0.01`,
  // A wizard's staff, its crystal held in its claws, a ribbon, and sparkles.
  `M-4 13 L1 -4 M1.5 -14 L4.5 -9.5 L1.5 -5 L-1.5 -9.5 Z M-1.5 -9.5 H4.5 M1 -4 Q-3 -6 -2.6 -10 M1 -4 Q5 -5 5.6 -9 M-1.6 2 Q-5 3 -7 1 M-1.6 2 Q-3 5 -6 6 ${sparkle(9, -11, 1.6)} ${sparkle(-8, -9, 1.4)} M9 -2 h0.01`,
  // The hundredth door, left ajar, the light beyond it.
  'M-7 12 V-12 H7 V12 M-7 -12 L-2 -10 V10 L-7 12 M-3.6 1 h0.01 M0 -7 L6 -9.6 M0 0 H6.4 M0 7 L6 9.6 M-13 12 H13 M2 -14 H5',
  // A goose, and the golden egg beside her.
  `M-9 4 Q-10 -1 -5 -1 Q-1 -1 1 -4 Q2 -9 1 -11 Q3 -13 5 -11 L8 -10.5 L5 -9.5 Q4 -6 4 -2 Q9 0 10 5 Q8 9 1 9 H-5 Q-9 8 -9 4 Z M-6 2 Q0 0 6 4 Q0 7 -6 2 M-1 9 V12 L-3 13 M2 9 V12 L4 13 M3 -10.6 h0.01 M10 7 Q12.6 7 12.6 10.4 Q12.6 13 10 13 Q7.4 13 7.4 10.4 Q7.4 7 10 7 Z ${sparkle(12, 3.6, 1.1)}`,
  // A ring of toadstools, and the fairies' sparkle within it.
  fairyRing(),
  // A storybook open: a great first letter wound with a vine, the lines after it, and a ribbon.
  `M0 -7 Q-6 -10 -12 -7 V9 Q-6 6 0 9 Q6 6 12 9 V-7 Q6 -10 0 -7 Z M0 -7 V9 ${circle(2.6, -6.6, -2.6)} M-9.6 -0.4 Q-11 3 -8 3.6 Q-6 4 -6 6 M-4 -4.4 H-2 M-4 0 H-2 M-9.6 6 H-2 M2.6 -4.4 H9.6 M2.6 -1 H9.6 M2.6 2.4 H9.6 M2.6 5.8 H7 M2 9 V13 L3 12 L4 13 V8.6`,

  // So that no two of the first 300 share a drawing: one of its own for each stamp that shared one, the first of each kept as it was (lib/stampbook).
  // Blue-Black Nib: a nib with a drop of ink.
  `M0 6 L-6 -5 Q-6 -10 -3 -13 H3 Q6 -10 6 -5 Z M0 6 V-4 ${circle(1.5, 0, -6.5)} M0 8.5 Q2.2 11.5 0 13 Q-2.2 11.5 0 8.5 Z M-7 13 H-3.5 M3.5 13 H7`,
  // Steady Nib: a nib on a ruled line.
  `${place(nib(), 2.5, -4, 0.7, 0.62)} ${circle(1.2, ...pt(0, -2, 2.5, -4, 0.7, 0.62))} M-13 5.6 H13 M-13 10.5 H13 M-13 5.6 H-4.5`,
  // Engraved Nib: an engraved nib turned on its side, with scrollwork.
  `${place(nib(), -1, 0, 0.85, -Math.PI / 2)} ${circle(1.4, ...pt(0, -2, -1, 0, 0.85, -Math.PI / 2))} M-7 -3.6 q1.4 -1.8 2.8 0 q-1.2 1.4 -2.2 0.4 M-7 3.6 q1.4 1.8 2.8 0 q-1.2 -1.4 -2.2 -0.4 M-3 -4.4 q1 -1.4 2 0 M-3 4.4 q1 1.4 2 0`,
  // Golden Nib: a nib on a velvet cushion.
  `M-12 7 Q-12 2 -7 2 H7 Q12 2 12 7 Q12 12 7 12 H-7 Q-12 12 -12 7 Z M-12 8 L-14 11 M12 8 L14 11 M-7 12 L-8 14 M7 12 L8 14 ${place(nib(), 0, -4.5, 0.55, -0.9)} ${sparkle(-9, -9, 1.5)} ${sparkle(9, -11, 1.2)}`,
  // Desk Inkpot: a square inkwell on a pen tray.
  'M-13 9 H13 V12.5 H-13 Z M-6 9 V-1 H6 V9 M-6 -1 L-4 -4 H4 L6 -1 M-1.5 -4 V-6 H1.5 V-4 M-12 7 Q-10.5 5.5 -9 7 M9 7 Q10.5 5.5 12 7 M-13 6.5 H-8 M-3 3 H3',
  // Spilled Ink: a tipped inkpot and its spill.
  'M-12 -3 Q-12 -7 -9 -7 H1 V3 H-9 Q-12 3 -12 0 Z M1 -4 H4 V0 H1 M4 -2 Q8 -4 10 -1 Q14 1 11 4 Q8 7 4 5 Q-2 7 -6 5 Q-9 4 -6 3 M12 -4 h0.01 M-9 -4 H-2',
  // Midnight Ink: an ink bottle labelled with a moon.
  `M-6 12 V-2 Q-6 -5 -3 -6 V-10 H3 V-6 Q6 -5 6 -2 V12 Z M-4 -12.5 H4 V-10 H-4 Z M-4.5 1 H4.5 V9 H-4.5 Z M1.5 2.5 A3 3 0 1 0 1.5 7.5 A2.2 2.2 0 1 1 1.5 2.5 Z ${sparkle(-10.5, -6, 1.5)} M10 -9 h0.01 M11 3 h0.01`,
  // Fair Copy: a fair copy tied with ribbon.
  'M-10 -11 H9 V11 H-10 Z M-8 -13 H11 V9 H9 M-10 1 H9 M-1 -11 V11 M-1 1 Q-5 -3 -6 0 Q-5 2 -1 1 Q3 -3 4 0 Q3 2 -1 1 M-1 1 L-3 5 M-1 1 L1 5 M-7.5 -7.5 H-3.5 M2 -7.5 H6.5 M-7.5 -4.5 H-3.5 M2 -4.5 H6.5 M2 7 H6.5',
  // Carpenter’s Pencil: a flat pencil and a carpenter’s square.
  `M-11 -12 V11 H12 V7 H-7 V-12 Z M-11 -8 H-9 M-11 -4 H-9 M-11 0 H-9 M-11 4 H-9 M-3 11 V9 M1 11 V9 M5 11 V9 M9 11 V9 ${bar(-1, 3, 9, -9, 3.2)} M9 -9 L12 -12.5 M7.8 -7.6 L10.2 -10.4`,
  // Stub of Pencil: a stub of pencil and its shavings.
  'M-6 -3 H3 L8 0 L3 3 H-6 Z M3 -3 V3 M6.4 -0.9 L8 0 L6.4 0.9 M-6 -3 V3 M-9 -3 H-6 V3 H-9 Z M-7.5 -3 V3 M-8 8 q1.5 -2 3 0 q1.5 2 3 0 M3 9 q1.5 -2 3 0 M-10 -9 h0.01 M9 -8 h0.01',
  // Drafting Pencil: a pencil on squared paper with a set square.
  `M-12 -12 H12 V12 H-12 Z M-12 -6 H12 M-12 0 H12 M-12 6 H12 M-6 -12 V12 M0 -12 V12 M6 -12 V12 M-10 10 V-6 L6 10 Z ${bar(3, 5, 11, -8, 2.4)} M11 -8 L12.6 -10.6`,
  // Last Pencil: a row of pencils, each shorter than the last.
  `${[[-7.5, -8], [-2.5, -4], [2.5, 0], [7.5, 4]].map(([x, top]) => `M${x - 1.8} 12 V${top} L${x} ${top - 3.4} L${x + 1.8} ${top} V12 M${x - 1.8} ${top} H${x + 1.8} M${x - 0.6} ${top - 2.2} L${x} ${top - 3.4} L${x + 0.6} ${top - 2.2}`).join(' ')} M-12 12 H12`,
  // Library Book: a library book with its date card.
  'M-8 -12 H9 V12 H-8 Z M-6 -12 V12 M-3 1 H6 V10 H-3 Z M-2 -3 H5 V5 H-2 M-1 -1 H4 M-1 1.4 H4 M-2.4 -8.5 H6.4',
  // Book at Bedtime: a book open on a pillow under the moon.
  'M-12 6 Q-12 0 -7 1 H7 Q12 0 12 6 Q12 11 7 10 H-7 Q-12 11 -12 6 Z M-7 3.6 L0 -2.4 L7 3.6 M-5.6 3.6 L0 -0.6 L5.6 3.6 M9 -12.5 A4 4 0 1 0 9 -4.5 A3 3 0 1 1 9 -12.5 Z M-10 -9 h0.01 M-5 -12 h0.01',
  // Marginalia: a page with notes in its margin.
  'M-10 -12 H8 V12 H-10 Z M-7 -8 H2 M-7 -5 H2 M-7 -2 H2 M-7 1 H2 M-7 4 H2 M-7 7 H-1 M4 -8.5 q1 -1.5 2 0 t2 0 M4 -4 L6.5 -6 L5.4 -2.6 M3 1 Q6 -1 9.5 1.6 Q11 3.6 8.5 4.6 M-3.6 1 m-2 0 a2 1.4 0 1 0 4 0',
  // The End: a last page with a flourish.
  'M-9 -12 H9 V12 H-9 Z M-6 -8 H6 M-6 -5 H6 M-6 -2 H2 M-6 4 Q-3 1 0 4 Q3 7 6 4 M-2.4 6 Q0 8.4 2.4 6 M0 9.4 h0.01',
  // Goose Quill: a quill and a penknife.
  'M-10 12 L8 -10 M8 -11 C1 -10 -5 -4 -5 5 C2 5 8 -2 8 -11 Z M-2 -1 L-4 2 M1 -4 L-2 -1 M2 9 H12 Q13 9 13 10.5 Q13 12 12 12 H2 Z M2 9 L-3 10.5 L2 12',
  // Light Feather: a feather drifting down.
  'M-9 2 C-5 -4 4 -4 9 -2 C4 2 -4 4 -9 2 Z M-12 3.4 L9 -2 M-4 0.6 L-3 -2.6 M1 -0.6 L2 -3.2 M-6 -9 q3 -2 6 0 M2 -12 q2 -1.5 4 0 M-2 10 q3 1.5 6 0 M6 7 q2 1 4 0',
  // Peacock Quill: a peacock feather.
  `M0 13 V-4 M0 9 L-4 6 M0 9 L4 6 M0 5 L-5 1.5 M0 5 L5 1.5 M0 1 L-6 -2.5 M0 1 L6 -2.5 M0 -13 Q7 -9 0 -3 Q-7 -9 0 -13 Z ${circle(2, 0, -7.4)} M0 -9.4 V-11.2`,
  // Swan Feather: a swan on a lake.
  'M-10 5 Q-10 10 0 10 Q8 10 11 3 Q6 5 2 4 Q-1 -4 -2 -8 Q-3 -11 -6 -10.5 Q-8 -10 -7.6 -8 Q-5.4 -8.8 -4.8 -7 Q-3.2 -2 -4.5 3 M-7.6 -9.8 L-10.4 -8.8 L-7.7 -8.2 M-1 6.5 Q4 3 9 5 M-5.6 -9 h0.01 M-13 12.5 q2 -1.5 4 0 t4 0 t4 0 t4 0 t4 0 t4 0',
  // Airmail: an airmail envelope with its striped edge.
  `M-12 -7 H12 V7 H-12 Z ${[-10, -6, -2, 2, 6].map((x) => `M${x} -7 L${x + 2} -5 M${x} 7 L${x + 2} 5`).join(' ')} M6 -4 H10 V0 H6 Z M-8 -1.5 H1 M-8 1.5 H-2 M8 -2 h0.01`,
  // Letter Home: four pages of a letter, fanned out.
  `${[-0.36, -0.12, 0.12, 0.36].map((turn) => place([['M', -6, -22], ['L', 6, -22], ['L', 6, 0], ['L', -6, 0], ['Z']], 0, 11, 1, turn)).join(' ')} ${place([['M', -3.6, -18], ['L', 3.6, -18], ['M', -3.6, -15], ['L', 3.6, -15], ['M', -3.6, -12], ['L', 2, -12]], 0, 11, 1, 0.36)}`,
  // Special Delivery: a letterbox in a front door.
  `M-10 -13 H10 V13 H-10 Z M-7 -10 H7 V-4 H-7 Z M-7 6 H7 V11 H-7 Z M-6 -1 H6 V2.4 H-6 Z M-4 -1 L-3 -5.6 H5 L4 -1 ${circle(1.8, 0, -7)}`,
  // Portable: a typewriter in its carrying case.
  'M-12 -5 H12 V10 Q12 12 10 12 H-10 Q-12 12 -12 10 Z M-12 -1 H12 M-4 -5 V-8.5 H4 V-5 M-9 -2.4 V0.6 M9 -2.4 V0.6 M-12 8 H-9 M12 8 H9',
  // Carriage Return: a bell, ringing.
  'M-6 4 Q-6 -6 0 -6 Q6 -6 6 4 Z M-8 4 H8 V6 H-8 Z M0 -6 V-8.4 M0 6 V10 M-3.6 10 H3.6 M-9.4 -4 L-12.4 -6 M9.4 -4 L12.4 -6 M-10 0 H-13 M10 0 H13 M-9.4 4 L-12.4 5.6 M9.4 4 L12.4 5.6',
  // Newsroom: a newspaper with its headline and columns.
  'M-11 -11 H11 V11 H-11 Z M-8 -8 H8 M-8 -6 H8 M-8 -3 H-1 V3 H-8 Z M1 -3 H8 M1 0 H8 M1 3 H8 M-8 6 H8 M-8 8.5 H8',
  // The Manuscript: a stack of typed pages, numbered.
  'M-9 -11 H9 V10 H-9 Z M-8 10 V12 H10 V-10 H9 M-6 -7 H6 M-6 -4.5 H6 M-6 -2 H6 M-6 0.5 H6 M-6 3 H3 M-1.5 7 H1.5 M-3 7 h0.01 M3 7 h0.01',
  // Bedside Pile: a leaning tower of books.
  `${[[0, 9, 0], [1, 5.4, 0.05], [0.5, 1.8, -0.06], [2, -1.8, 0.1], [1.5, -5.4, -0.04], [3.5, -9, 0.16]].map(([x, y, turn]) => place([['M', -8, -1.6], ['L', 8, -1.6], ['L', 8, 1.6], ['L', -8, 1.6], ['Z'], ['M', -5, -1.6], ['L', -5, 1.6]], x, y + 2, 1, turn)).join(' ')} M-13 12.6 H13`,
  // Second-Hand Books: a crate of books for sale.
  'M-11 2 H11 V12 H-11 Z M-11 7 H11 M-9 2 V-8 H-6 V2 M-6 2 V-6 H-3 V2 M-3 2 V-9 H0 V2 M0 2 L3 -6 L6 -5 L3.4 2 M6.4 2 V-7 H9.4 V2 M6 -12 L11 -10 L10 -7.6 L5 -9.6 Z M7 -10.4 h0.01',
  // Library Stamp: a due-date card, stamped down its rows.
  `M-9 -12 H9 V12 H-9 Z M-9 -8 H9 M-2 -8 V12 M-9 -4 H9 M-9 0 H9 M-9 4 H9 M-9 8 H9 M-7.4 -6 H-3.6 M0 -6 H6.6 M-7.4 -2 H-3.6 M0 -2 H5.4 M-7.4 2 H-3.6 M0 2 H6.2 ${circle(3, 4, 7)} M2.4 7 H5.6`,
  // Reading Light: a clip-on light over an open book.
  'M0 2 Q-6 -1 -12 2 V12 Q-6 9 0 12 Q6 9 12 12 V2 Q6 -1 0 2 Z M0 2 V12 M8 1 V-2 Q8 -9 2 -10 M-1.6 -12.6 L4 -9.6 L2 -7 L-3.6 -10 Z M-1.6 -6.6 L-3.6 -2.6 M0.8 -5.8 L0.8 -1.8',
  // Night Shift: a flask and a mug of coffee.
  'M-11 12 V-6 Q-11 -8 -9 -8 H-4 Q-2 -8 -2 -6 V12 Z M-10 -8 V-11 H-5 V-8 M-11 -2 H-2 M2 0 H10 V12 H2 Z M10 3 H12 Q13 3 13 5 V8 Q13 10 11 10 H10 M4 -2.6 q-1.5 -2 0 -4 M8 -2.6 q-1.5 -2 0 -4 M-12 -13 h0.01',
  // Midnight Oil: an oil lamp, burning.
  'M-7 12 H7 V9 H-7 Z M-6 9 Q-7 4 -3 3 H3 Q7 4 6 9 M-3 3 Q-6 -3 -3 -7 V-11 H3 V-7 Q6 -3 3 3 M0 0.4 Q-2 -2.6 0 -6 Q2 -2.6 0 0.4 Z M7 6 Q11 6 10 2 M6 1.6 H9',
  // Plum Seal: a brass seal with its turned handle.
  `M-2 -13 Q-5 -13 -4 -9.5 Q-3 -6.6 -2 -5.6 V2.6 H2 V-5.6 Q3 -6.6 4 -9.5 Q5 -13 2 -13 Z M-5.4 2.6 H5.4 V6.6 H-5.4 Z M-4.4 6.6 H4.4 V8.6 H-4.4 Z ${bumps(10, 3, 3.9, 8, 9)} M8 9 h0.01`,
  // Green Seal: a stick of sealing wax and a candle.
  `${bar(-11, 8, 4, -4, 3.4)} M5 -5.4 q0.6 2 -0.4 3 M7 12 V4 H11 V12 Z M9 4 Q7.4 1 9 -2 Q10.6 1 9 4 Z M6 12 H12`,
  // Sealed Orders: a locked dispatch box.
  'M-12 -3 H12 V11 H-12 Z M-12 -3 L-10 -9 H10 L12 -3 M-3 -9 V-11 H3 V-9 M-8 -3 V11 M8 -3 V11 M-2 2.6 H2 V6.6 H-2 Z M-1.2 2.6 V1.2 Q0 -0.2 1.2 1.2 V2.6 M0 4.4 V5.2',
  // Seal of Approval: a certificate with a rosette seal.
  `M-12 -11 H12 V6 H-12 Z M-10 -9 H10 V4 H-10 Z M-7 -6 H7 M-7 -3 H7 M-7 0 H2 ${bumps(12, 2.6, 3.8, 6, 5)} ${circle(1.6, 6, 5)} M4.4 8.6 L3 13 L5 12 L6 13.6 M7.6 8.6 L9 13 L7 12`,
  // Mint Tea: a glass of mint tea.
  `M-5 -8 L-4 11 H4 L5 -8 Z M-5 -5 H5 M-4.8 -2 H4.8 M-3 11 V12.5 H3 V11 ${leaf(1, -8, -1.2, 5, 1.8)} ${leaf(-1, -8, -2, 4.4, 1.6)}`,
  // Morning Tea: a teacup on the sill at sunrise.
  'M-12 -12 V2 M12 -12 V2 M-12 -12 H12 M-9 2 A6 6 0 0 1 3 2 M-3 -6 V-8 M-8 -3.6 L-9.4 -5 M2 -3.6 L3.4 -5 M-13 2 H13 V4 H-13 Z M4 -3 H10 Q10 2 7 2 Q4 2 4 -3 Z M10 -2.4 Q12 -2.4 12 -1 Q12 0.6 10 0.4',
  // Tea Leaves: tea leaves in the bottom of a cup.
  `${circle(12)} ${circle(8.4)} M8.4 0 H12 ${leaf(-3, -2, -0.6, 3.6, 1.2)} ${leaf(1, 1, 0.8, 3.2, 1.1)} ${leaf(-1, 3, 2.6, 3, 1)} ${leaf(2, -4, -2.2, 3, 1)} M-4 4 h0.01 M4 4.4 h0.01`,
  // Tea at Four: a slice of cake and a cherry on top.
  `M-11 0 L8 -6 L11 -2 Z M-11 0 V7 L11 5 V-2 M-11 3.4 L11 1.4 ${circle(1.6, 7.4, -7.6)} M7.4 -9.2 Q8 -11.6 10 -12 M-13 9.6 Q0 12.6 13 7.6`,
  // Iron Key: a ring of old keys.
  `${circle(4.5, -4, -7)} ${circle(1.8, -4, -0.8)} M-4 1 V12 M-4 9 H-1.6 M-4 11 H-2 ${circle(1.8, 1.4, -2)} M2.6 -0.6 L9.6 8.6 M8 6.6 L9.8 5.2 M8.8 7.8 L10.4 6.6 ${circle(1.8, -9.6, -1.6)} M-10.4 0 L-12.4 10.6 M-12 8.4 L-10 8.8 M-12.2 9.8 L-10.4 10.2`,
  // Blue Key: a keyhole in its plate.
  'M-7 -11 H7 Q9 -11 9 -9 V9 Q9 11 7 11 H-7 Q-9 11 -9 9 V-9 Q-9 -11 -7 -11 Z M2.6 -2 a2.6 2.6 0 1 0 -5.2 0 a2.6 2.6 0 1 0 5.2 0 M-1.6 0 L-2.6 6 H2.6 L1.6 0 M-6 -8 h0.01 M6 -8 h0.01 M-6 8 h0.01 M6 8 h0.01',
  // Skeleton Key: a skeleton key with an ornate bow.
  `${bumps(4, 2.2, 4.6, -8, 0)} ${circle(1.4, -8, 0)} M-3.6 -1 H10 M-3.6 1 H10 M7 1 V5 H10 V1 M8.5 1 V3 M-2.4 -1 V1`,
  // New Moon: a new moon, all but dark.
  `${circle(8)} M-3 -7.4 A8 8 0 0 0 -3 7.4 A6.6 8 0 0 1 -3 -7.4 Z M-11 -10 h0.01 M10 -11 h0.01 M11 9 h0.01 M-10 10 h0.01`,
  // Harvest Moon: a harvest moon over a cornfield.
  `${circle(5, 5, -6)} M-13 6 Q0 3 13 6 M-13 9.5 Q0 6.5 13 9.5 M-13 13 Q0 10 13 13 M-10 6 Q-10 -2 -6 -2 Q-2 -2 -2 6 M-8.6 1 L-6 0 L-3.4 1 M-9.4 4 L-6 3 L-2.6 4`,
  // Moon on the Water: the moon and its reflection on a lake.
  `${circle(4.5, 0, -7)} M-13 0 H13 M-4 3 H4 M-3 5.6 H3 M-2 8.2 H2 M-1 10.8 H1 M-11 0 V-5 M-9.6 0 V-3.6 M-11 -5 L-11.8 -6.4`,
  // Blue Moon: a full moon with a face, winking.
  `${circle(10)} M-4 -2.4 h0.01 M2 -2.8 Q4 -1.2 6 -2.8 M-4 3 Q0 6.6 4 3 ${circle(1.2, -5, -6.4)} ${circle(0.8, 5, 6.6)}`,
  // Midsummer Sun: the sun high over a meadow.
  `${circle(4, 0, -7)} ${burst(8, 5.6, 8.4, 0, -7, false)} M-13 8 Q0 5 13 8 M-9 8 l-1 -3 M-9 8 l1 -3 M-2 6.6 l-1 -3 M-2 6.6 l1 -3 M6 7 l-1 -3 M6 7 l1 -3 ${circle(1, -5, 10.6)} ${circle(1, 2, 10.6)} ${circle(1, 9, 10.6)}`,
  // Pale Sun: a low winter sun behind bare trees.
  `${circle(5, 3, 1)} M-13 6 H13 M-8 6 V-6 M-8 -2 L-11 -6 M-8 0 L-5 -5 M-8 -4 L-6 -8 M9 6 V-3 M9 0 L12 -4 M9 -1 L7 -5 M-12 10 H-4 M2 10 H12`,
  // Sunburst: a sunburst, its rays long and short.
  `${circle(3.4)} ${Array.from({ length: 16 }, (_, i) => `M${at(4.8, (i / 16) * Math.PI * 2)} L${at(i % 2 ? 9 : 13, (i / 16) * Math.PI * 2)}`).join(' ')}`,
  // Eclipse: an eclipse: the dark disc and its corona.
  `${circle(6)} ${Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return `M${at(7.4, a)} Q${at(9.6, a + 0.12)} ${at(i % 2 ? 10.6 : 12.4, a)}` }).join(' ')} ${sparkle(4.6, -4.4, 1.4)}`,
  // Evening Star: the first star out over a lake.
  `${star(4, 3, 1, 4, -8)} M-13 2 Q-6 -2 0 2 T13 1 M-10 6 H-2 M2 6 H10 M-6 9.6 H6 M4 3.4 V4.6 M-9 -11 h0.01`,
  // Red Star: a star doodled in the margin, underlined.
  `M-12 -12 V12 M-7 -12 V12 M3 -9 L6.4 2.6 L-3 -4.6 H9 L-0.4 2.6 Z M-4 7 Q2 5 8 7 Q11 8 12 6.4 M-10.6 -4 h0.01 M-10.6 4 h0.01`,
  // Starfield: a field of stars.
  `${[[-8, -8, 2.6], [5, -10, 2], [9, -1, 2.8], [-3, -1, 1.6], [-9, 6, 2], [3, 8, 2.4], [-3, 11, 1.4]].map(([x, y, r]) => star(4, r, r * 0.34, x, y)).join(' ')} M0 -6 h0.01 M-12 -2 h0.01 M12 -9 h0.01 M6 3 h0.01 M-6 2 h0.01 M11 10 h0.01 M-11 12 h0.01`,
  // North Star: the Pole Star and the stars wheeling round it.
  `${star(4, 2.6, 0.8)} ${[4, 7, 10, 12.6].map((r, i) => `M${at(r, 0.3 + i)} A${r} ${r} 0 0 1 ${at(r, 1.9 + i)}`).join(' ')}`,
  // April Shower: a shower passing in front of the sun.
  `${circle(4, 5, -6)} M-10 2 Q-13 2 -13 -1.5 Q-13 -5 -9.5 -5 Q-8.5 -9 -4 -9 Q0 -9 1 -6 Q4 -7 6 -4 Q9 -4 9 -1 Q9 2 6 2 Z M11 -6 H13 M9.6 -10.4 L11 -11.8 M5 -11 V-13 M-8 5 L-9 8 M-4 5 L-5 8 M0 5 L-1 8 M-6 10 L-7 13`,
  // Grey Day: low cloud over the rooftops.
  'M-13 -8 Q-8 -12 -3 -8 Q2 -12 7 -8 Q11 -11 13 -8 M-13 -3 Q-6 -6 0 -3 Q6 -6 13 -3 M-13 13 V5 L-9 1 L-5 5 V13 M-5 7 H3 V13 M3 7 L7 3 L11 7 V13 H13 M-1 10 h0.01 M7 9 h0.01',
  // Downpour: rain bouncing off the pavement.
  `${[-11, -7, -3, 1, 5, 9].map((x, i) => `M${x + 2} -12 L${x} ${-2 + (i % 2) * 2}`).join(' ')} M-13 8 H13 ${[-9, -1, 7].map((x) => `M${x} 8 l-1.6 -2.4 M${x} 8 l1.6 -2.4 M${x} 8 V5.2`).join(' ')} M-5 11 h0.01 M3 11.6 h0.01 M11 11 h0.01`,
  // Note in Class: a folded note on a school desk.
  'M-13 3 H13 V6 H-13 Z M-11 6 V13 M11 6 V13 M-4 3 L-1 -4 L6 -2 L4 3 Z M-1 -4 L1 1 M0.4 -1.4 Q1 -2.6 2 -1.8 Q3 -2.6 3.4 -1.2 Q3 0 1.8 0.8 Q0.6 0 0.4 -1.4 Z',
  // Long Flight: a paper plane over the garden wall.
  `M-13 13 V4 H13 V13 M-13 7.4 H13 M-13 10.4 H13 M-8 4 V7.4 M-2 4 V7.4 M4 4 V7.4 M10 4 V7.4 M-5 7.4 V10.4 M1 7.4 V10.4 M7 7.4 V10.4 M2 -9 L12 -12 L6 -4 Z M2 -9 L6 -7 L6 -4 M6 -7 L12 -12 ${[[-12, 0], [-10, -3.4], [-7.6, -6], [-4.6, -8], [-1.4, -9]].map(([x, y]) => `M${x} ${y} h0.01`).join(' ')}`,
  // Folded Letter: a letter folded in three.
  'M-10 -10 L8 -12 L10 -4 L-8 -2 Z M-8 -2 L10 -4 L11 4 L-8 6 Z M-8 6 L11 4 L9 12 L-10 12 Z M-6 -6 L5 -7.4 M-5 1.6 L7 0.4 M-5 9.4 L5 8.4',
  // Dawn Flight: a balloon rising at sunrise.
  'M-6 -12 Q-12 -12 -12 -5 Q-12 0 -8 3 H-4 Q0 0 0 -5 Q0 -12 -6 -12 Z M-6 -12 V3 M-9.6 -10 Q-8 -4 -8 3 M-2.4 -10 Q-4 -4 -4 3 M-8 6 H-4 V9 H-8 Z M-8 3 V6 M-4 3 V6 M1 12 A6 6 0 0 1 13 12 M-13 12 H13 M7 4 V2 M2.6 6 L1.2 4.6 M11.4 6 L12.8 4.6',
  // Drifting: a toy balloon drifting on its string.
  'M0 -12 Q7 -12 7 -5 Q7 1 0 3 Q-7 1 -7 -5 Q-7 -12 0 -12 Z M-1 3 L0 4.6 L1 3 M0 4.6 Q-3 7 0 9 T0 13 M-4 -8 Q-4 -10 -2 -10.6 M8.6 2 H12 M9.6 6 H13',
  // Fair Weather: balloons over patchwork fields.
  `M-13 4 H13 M-13 8 H13 M-13 12 H13 M-6 4 L-8 12 M3 4 L5 12 M9 4 L10 8 ${balloon(-5, -6, 0.75)} ${balloon(6, -9, 0.5)}`,
  // Around the World: a globe and a balloon going round it.
  `${circle(8, -2, 2)} M-2 -6 Q-8 2 -2 10 M-2 -6 Q4 2 -2 10 M-10 2 H6 M-9 -2 H5 M-9 6 H5 ${balloon(9, -8, 0.42)} ${[[-12, -4], [-10, -7.4], [-7, -10], [-3.4, -11.6], [0.6, -11.8], [4, -10.8]].map(([x, y]) => `M${x} ${y} h0.01`).join(' ')}`,
  // High Tide: harbour steps going down into high water.
  'M-13 -8 H-7 V-4 H-1 V0 H5 V4 H13 M-13 2 q2 -2 4 0 t4 0 t4 0 t4 0 t4 0 t4 0 M-13 7 q2 -2 4 0 t4 0 t4 0 t4 0 t4 0 t4 0 M-11 -8 V-11 M-11 -11 a1.4 1.4 0 1 1 0.01 0',
  // Swell: a long swell rolling under a buoy.
  'M-13 4 Q-6 -3 0 4 T13 4 M-13 9 Q-6 3 0 9 T13 9 M-6.4 0 L-4.6 -9 L-2.8 0 Z M-7 0 H-2.2 M-4.6 -9 V-11 M-4.6 -12 h0.01 M-12 -10 h0.01',
  // Great Wave: a great wave curling over.
  'M-13 12 Q-12 -2 -2 -9 Q6 -13 11 -8 Q13 -5 10 -3 Q7 -1 6 -5 Q3 -3 4 1 Q6 6 13 7 M-8 12 Q-6 2 0 -3 M2 -11 l1 -2 M5 -12 l1 -2 M8 -11 l1.6 -1.6 M-13 13 H13',
  // Harbour Light: a harbour light at the end of the pier.
  'M-13 6 H5 M-13 8.4 H5 M-10 8.4 V13 M-4 8.4 V13 M2 8.4 V13 M5 8.4 V-5 H10 V8.4 Z M4.4 -5 H10.6 V-8.6 H4.4 Z M4 -8.6 L7.5 -12 L11 -8.6 M7.5 -12 V-13.4 M4.4 -7.6 L-3 -11 M4.4 -6.4 L-3 -3.6 M5 1 H10 M-13 12 q2 -1 4 0 t4 0 t4 0 M9 12 q2 -1 4 0',
  // North Light: a lightship at anchor.
  'M-12 4 H12 L10 9 H-10 Z M0 4 V-7 M-2.6 -7 H2.6 V-3 H-2.6 Z M-3 -7 L0 -10 L3 -7 M-3 -5 L-12 -8 M3 -5 L12 -8 M-7 6.4 H7 M-13 11.6 q2 -1.4 4 0 t4 0 t4 0 t4 0 t4 0 t4 0',
  // Storm Light: a lighthouse struck by a wave.
  'M-2 -8 L-4 12 H4 L2 -8 Z M-2.6 -12 H2.6 V-8 H-2.6 Z M0 -12 V-13.6 M-3.2 0 H3.2 M-13 12 Q-12 2 -6 -2 Q-3 -4 -2 -1 Q-4.6 0 -5 3 Q-6 7 -3.4 12 M-9 -6 h0.01 M-6 -8 h0.01 M-11 -3 h0.01 M8 -10 L6 -5 M11 -7 L9 -2 M10 3 L8 8',
  // Keeper’s Log: a logbook and a lantern.
  'M0 4 Q-6 2 -12 4 V12 Q-6 10 0 12 Q6 10 12 12 V4 Q6 2 0 4 Z M0 4 V12 M-9 6.6 H-3 M-9 9 H-4 M3 6.6 H9 M3 9 H8 M-4 -1 H4 V1 H-4 Z M-4 -1 V-10 H4 V-1 M-4 -10 L-2 -12 H2 L4 -10 M0 -12 V-13.6 M0 -3 Q-1.6 -5.6 0 -8 Q1.6 -5.6 0 -3 Z',
  // Newspaper Boat: a newspaper boat out on the open sea.
  'M-8 2 H8 L5 7 H-5 Z M-4 2 L0 -6 L4 2 M-5.6 4 H5.6 M-3.6 5.6 H3.6 M-1.4 -2 H1.4 M-13 9 q2 -1.6 4 0 t4 0 t4 0 t4 0 t4 0 t4 0 M6 -10 q1.6 -1.6 3 0 q1.6 -1.6 3 0',
  // Little Fleet: three paper boats in a row.
  `${[-8.5, 0, 8.5].map((x, i) => `M${x - 4} ${2 - i * 2} H${x + 4} L${x + 2.6} ${4.6 - i * 2} H${x - 2.6} Z M${x - 2} ${2 - i * 2} L${x} ${-2 - i * 2} L${x + 2} ${2 - i * 2}`).join(' ')} M-13 9 q2 -1.6 4 0 t4 0 t4 0 t4 0 t4 0 t4 0`,
  // Regatta: a chequered flag over a stream.
  'M-6 13 V-12 M-6 -12 H6 V-4 H-6 Z M-2 -12 V-4 M2 -12 V-4 M-6 -8 H6 M-13 6 q3 -2 6 0 t6 0 t6 0 t6 0 M-13 10.4 q3 -2 6 0 t6 0 t6 0 t6 0 M4 3 H10 L8.6 5 H5.4 Z M5.6 3 L7 0.4 L8.4 3',
  // Blue Ridge: ridges fading into the distance.
  'M-13 -2 Q-8 -7 -3 -3 Q2 -8 7 -4 Q10 -6 13 -4 M-13 3 Q-6 -2 0 2 Q6 -3 13 1 M-13 8 Q-4 4 2 7 Q8 4 13 6 M-13 12 Q-2 9 13 11',
  // Red Rock: a rock arch in the desert.
  `M-11 12 V-2 Q-11 -9 -3 -9 H3 Q11 -9 11 -2 V12 H6 V0 Q6 -4 0 -4 Q-6 -4 -6 0 V12 Z M-11 3 H-6 M6 3 H11 M-9 -5 Q0 -7 9 -5 M-13 12 H13 ${circle(2, 10, -12)}`,
  // Summit: a flag on the summit.
  'M-12 12 L0 -6 L12 12 M0 -6 V-13 M0 -13 L6 -11 L0 -9 M-6 12 L-3 7 L-6 4 L-2 -1 M-4 -2 L-2 0 M2 -2 L5 2 M-12 -9 Q-10 -11 -8 -9 Q-6 -10.6 -4.6 -9 Z',
  // Peak in Snow: a snowcapped peak.
  'M-13 12 L-2 -11 L13 12 M-6.6 -3 L-4.4 -1 L-2.4 -3.2 L-0.4 -1 L1.6 -3.6 L2.8 -5.6 M-13 12 H13 M-10 -8 h0.01 M8 -9 h0.01 M11 -2 h0.01 M-11 1 h0.01',
  // Autumn Leaf: a maple leaf.
  'M0 13 V3 M0 3 L-3 5 L-4 2 L-9 3 L-7 -1 L-11 -4 L-6 -5 L-7 -10 L-3 -7 L0 -13 L3 -7 L7 -10 L6 -5 L11 -4 L7 -1 L9 3 L4 2 L3 5 Z M0 3 V-9 M0 0 L-6 -4 M0 0 L6 -4',
  // Copper Leaf: a last leaf on a bare branch.
  `M-13 -6 Q-4 -4 4 -8 Q8 -10 13 -9 M-4 -4.6 L-6 -10 M4 -8 L5 -12 M8.6 -9.4 L10 -12 ${leaf(1, -6.4, 1.4, 9, 2.8)}`,
  // Fallen Leaves: a pile of fallen leaves and a rake.
  `M-12 12 Q-6 2 3 12 ${leaf(-8, 9, -0.5, 4, 1.6)} ${leaf(-4, 5.6, -1.6, 4, 1.6)} ${leaf(-1, 9.4, -2.6, 3.6, 1.4)} M12 -11 L3.4 9 M0 7.6 L6 10.4 M0.6 7.8 L-0.2 9.6 M2 8.5 L1.2 10.3 M3.5 9.2 L2.7 11 M5 9.9 L4.2 11.7 M-13 12 H1 M6 12 H13`,
  // Old Oak: an old oak with a swing.
  `${bumps(10, 7.2, 9, -1, -5)} M-4 13 Q-2.6 6 -4.4 2 M2 13 Q0.6 6 2.4 2 M2.6 2.6 L10 0 M7.6 0.8 V9 M10.6 0.2 V9 M6.6 9 H11.6 M-13 13 H13`,
  // Shade Tree: a tree with a hammock slung from it.
  `${bumps(9, 5, 6.6, -7, -5)} M-8 13 V1 M-6 13 V1 M11 13 V1 M-6 4 Q2 11 11 3 M-6 4 Q2 8 11 3 M-13 13 H13`,
  // Forest: birch trunks in a wood.
  `${[-10, -4.4, 1.4, 7.4].map((x) => `M${x} 13 V-13 M${x + 2} 13 V-13 M${x} -6 H${x + 1} M${x + 1} -1 H${x + 2} M${x} 5 H${x + 1}`).join(' ')} M-13 13 H13 M-12 -10 h0.01 M12 -12 h0.01`,
  // Tree of Stories: a heart carved into bark.
  'M-10 -13 Q-11 0 -10 13 M10 -13 Q11 0 10 13 M-6 -13 Q-7 -8 -6 -4 M6 6 Q7 10 6 13 M-6 9 V13 M5 -13 V-9 M0 7 C-4 4 -7 1 -7 -2 C-7 -5 -5 -6 -3.5 -6 C-2 -6 -0.6 -5 0 -4 C0.6 -5 2 -6 3.5 -6 C5 -6 7 -5 7 -2 C7 1 4 4 0 7 Z M-1 -1 V1 M-2 0 H0 M2 -1.4 V1.6',
  // Ginger Cat: a cat walking across a keyboard.
  'M-13 6 H13 V12 H-13 Z M-13 9 H13 M-9 6 V12 M-5 6 V12 M-1 6 V12 M3 6 V12 M7 6 V12 M11 6 V12 M-8 6 V-1 Q-8 -4 -4 -4 H3 L5 -8 L6 -6 L8 -8 L8.5 -4 Q9 -1 6 0 L5 6 M3 0 V6 M-5 0 V6 M-8 -1 Q-12 -3 -11 -8 M6.4 -4.6 h0.01',
  // Night Cat: a cat on a wall under the moon.
  `M-13 13 V5 H13 V13 M-13 9 H13 M-7 5 V9 M1 5 V9 M9 5 V9 M-3 9 V13 M5 9 V13 M-3 5 Q-5 0 -2 -3 Q-4 -6 -3 -9 L-1.6 -7.4 Q0 -8 1.6 -7.4 L3 -9 Q4 -6 2 -3 Q5 0 3 5 M3 5 Q7 5 6.6 9 ${circle(3, 8.6, -9)}`,
  // Cat on the Rug: a cat curled up asleep.
  'M-9 3 Q-10 -6 0 -7 Q9 -7 9 1 Q9 7 1 7 H-6 Q-9 7 -9 3 Z M-8 -1.4 L-9 -5.4 L-6 -3.4 M-5 -4 L-4 -7.4 L-2.6 -4.4 M-6.4 0 q1 1 2 0 M9 1 Q8.6 8.4 -2 8.6 M-13 10 Q0 13.6 13 10 M-11 11 V13 M-7 11.6 V13.6 M7 11.6 V13.6 M11 11 V13',
  // Library Cat: a cat asleep on a bookshelf.
  'M-13 2 H13 M-13 13 H13 M-12 2 V13 M-9 4 V13 M-6 2.6 V13 M-3 4 V13 M0 2.6 V13 M3 5 V13 M6 2.6 V13 M9 4 V13 M12 2 V13 M-9 2 Q-9 -4 -2 -4 H4 Q8 -4 8 0 V2 M-9 -1 L-10 -5 L-7 -3.6 M-5.4 -3.8 L-4.6 -7 L-3 -4.2 M-7.6 -0.6 q1 1 2 0 M8 0 Q11 2 10.4 8',
  // Saturn: saturn on its slow orbit round the sun.
  `${circle(3, -8, 6)} ${burst(8, 4, 5.6, -8, 6, false)} M-12 -2 A12 7 0 0 1 12 1 ${circle(2.6, 7, -6)} M2.6 -4.6 L11.4 -7.4`,
  // Night Sky: a garden gate under the stars.
  `M-9 13 V-2 M9 13 V-2 M-8 0 Q0 -5 8 0 V13 M-8 0 V13 M-4 -2 V13 M0 -2.6 V13 M4 -2 V13 M-13 6 H-9 M9 6 H13 ${star(4, 2, 0.7, -6, -10)} ${star(4, 1.6, 0.6, 7, -11)} M0 -12 h0.01 M-11 -6 h0.01 M11 -5 h0.01`,
  // Rings of Saturn: Saturn's rings close up, and one of its moons in front of them.
  `M-13 9 A16 7 0 0 1 13 9 M-13 5 A15 6 0 0 1 13 5 M-13 2 A14 5.4 0 0 1 13 2 M-13 -2 A13 5 0 0 1 13 -2 M-6 13 A6 6 0 0 1 6 13 ${circle(3.6, -6, -8.6)} M-7.4 -9.6 h0.01 M-4.6 -7.4 h0.01 M10 -10 h0.01 M4 -11.6 h0.01`,
  // Beach Kite: a kite over the dunes.
  'M-13 13 Q-6 4 0 9 Q6 3 13 8 M6 -13 L10 -8 L6 -2 L2 -8 Z M6 -13 V-2 M2 -8 H10 M6 -2 Q-2 2 -4 9 M5 0.4 L6.4 1.2 M2 2.4 L3.4 3.2 M-6 7 l-1 -3 M-6 7 l1 -3',
  // Paper Kite: a kite made of newspaper.
  'M0 -13 L9 -2 L0 9 L-9 -2 Z M0 -13 V9 M-9 -2 H9 M-5 -5.6 H-2 M2 -5.6 H5 M-4 -3.6 H-2 M2 -3.6 H4 M-5 1.6 H-2 M2 1.6 H5 M0 9 Q3 11 1 13 M1.6 10.6 L3.4 11.4',
  // Kite String: a spool of kite string.
  'M-9 -4 A3 6 0 1 0 -9 8 A3 6 0 1 0 -9 -4 M7 -4 A3 6 0 1 0 7 8 A3 6 0 1 0 7 -4 M-9 -4 H7 M-9 8 H7 M-6 -4 V8 M-2 -4 V8 M2 -4 V8 M7 -4 Q10 -10 13 -13 M-12 2 H-14',
  // Box Kite: a box kite in two cells.
  'M-6 -12 L4 -10 V-4 L-6 -6 Z M4 -10 L8 -12 V-6 L4 -4 M-6 2 L4 4 V10 L-6 8 Z M4 4 L8 2 V8 L4 10 M-6 -6 V2 M4 -4 V4 M8 -6 V2 M-6 8 L-12 13',
  // Kite Festival: kites of every kind in the sky.
  `M-10 -12 L-7 -8 L-10 -3 L-13 -8 Z M-10 -3 Q-9 2 -11 6 M4 -12 L10 -6 L4 -8 L-2 -6 Z M4 -8 Q3 -2 5 3 M-2 -1 H2 V3 H-2 Z M-2 3 Q-1 8 -3 13 M9 2 L12 5 L9 9 L6 5 Z M9 9 Q10 11 8 13 M-13 13 Q0 10 13 13`,
  // Weekend Sail: a little sail on a lake by the jetty.
  'M-13 4 H-2 M-13 6.4 H-2 M-11 6.4 V12 M-5 6.4 V12 M2 4 H11 L9 7 H4 Z M6.4 4 V-8 M6.4 -8 L11 2 H6.4 M-13 9 H-12 M0 9 q2 -1.4 4 0 t4 0 t4 0',
  // Trade Wind: a square sail full of wind.
  'M0 13 V-13 M-10 -9 H10 M-10 -9 Q-12.6 0 -9 8 H9 Q12.6 0 10 -9 M-9 8 H9 M-6 -9 Q-7.6 0 -6 8 M6 -9 Q7.6 0 6 8 M-13 -3 Q-11 -5 -9.4 -3',
  // Voyage: a ship’s wheel.
  `${circle(6)} ${circle(2)} ${Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return `M${at(2, a)} L${at(10.4, a)} ${circle(1.3, ...(at(11.6, a).split(' ').map(Number) as [number, number]))}` }).join(' ')}`,
  // Rusted Anchor: an anchor on the seabed among the weed.
  `M-8 -6 L6 8 ${circle(1.6, -9, -7.6)} M-1.4 0.6 L3 -4 M1 13 Q6 12.6 9 6 M-1 9 Q2.6 12.6 6.6 12 M-12 13 q-1 -3 1 -5 t-1 -5 M12 13 q1 -3 -1 -5 t1 -5 M-13 13 H13 ${circle(0.8, 3, -10)} ${circle(1.1, 6, -7)}`,
  // Ship’s Anchor: an anchor and its chain.
  `${Array.from({ length: 5 }, (_, i) => { const [x, y] = [-11 + i * 3.4, -11 + i * 3.4]; return i % 2 ? `M${x - 1.6} ${y - 1.6} L${x + 1.6} ${y + 1.6}` : `M${x + 1.4} ${y} a1.4 2.2 -45 1 1 -2.8 0 a1.4 2.2 -45 1 1 2.8 0` }).join(' ')} ${circle(1.4, 5.4, 4)} M5.4 5.4 V12.6 M2.6 7.4 H8.2 M1 10.6 Q5.4 14.4 9.8 10.6`,
  // Harbour Anchor: a boat moored on its anchor line.
  'M-9 -6 H5 L3 -2 H-7 Z M-2 -6 V-12 M-2 -12 L2 -8 H-2 M-13 -1 q2 -1.4 4 0 t4 0 t4 0 t4 0 t4 0 t4 0 M-7 -2.6 L5 9 M5 9 V6.4 M3.4 6.4 H6.6 M2 8.6 Q5 12.4 8 8.6 M-13 13 H13',
  // Holding Fast: a knot, tied fast.
  'M-13 4 Q-6 4 -3 0 Q0 -5 4 -3 Q7 -1 4 2 Q1 5 -2 1 Q-4 -2 0 -4.6 M4 2 Q8 5 13 4 M-13 6.6 Q-6 6.6 -2.6 3 M6 4.6 Q9 7 13 6.6 M-10 4 l0.8 2.6 M-6.6 3 l1.4 2.4 M8.6 4.6 l0.4 2.2 M11.4 4.4 l0.4 2.2',
  // Spiral Shell: a nautilus shell, cut through.
  nautilus(),
  // Tide Pool: a sea anemone among the pebbles.
  'M-5 10 Q-6 4 -4 2 H4 Q6 4 5 10 Z M-4 2 q-2 -4 -1 -7 M-2 2 q-1 -5 0 -8 M0 2 q0 -5 1 -9 M2 2 q1 -5 0 -8 M4 2 q2 -4 1 -7 M-12 11 a2.4 1.6 0 1 0 4.8 0 a2.4 1.6 0 1 0 -4.8 0 M7 11 a2.8 1.8 0 1 0 5.6 0 a2.8 1.8 0 1 0 -5.6 0 M-13 -10 q2 -1.4 4 0 t4 0 t4 0 t4 0 t4 0 t4 0',
  // Cowrie: a cowrie shell.
  'M0 -11 Q8 -10 8 0 Q8 10 0 11 Q-8 10 -8 0 Q-8 -10 0 -11 Z M0 -9 Q1.6 0 0 9 M-0.4 -6 H-2 M0.4 -4 H2 M-0.4 -2 H-2 M0.4 0 H2 M-0.4 2 H-2 M0.4 4 H2 M-0.4 6 H-2 M-5 -4 h0.01 M5 3 h0.01 M-4.6 5 h0.01',
  // Grey Whale: a whale’s tail above the water.
  'M0 3 Q-1 -3 -3 -6 Q-8 -8 -12 -6 Q-8 -9.4 -4 -11 Q-1 -11 0 -8 Q1 -11 4 -11 Q8 -9.4 12 -6 Q8 -8 3 -6 Q1 -3 0 3 M-13 4 q2 -2 4 0 t4 0 t4 0 t4 0 t4 0 t4 0 M-11 -4 V-2 M11 -4 V-2 M-13 9 H-6 M2 9 H13',
  // Deep Water: an anglerfish in the deep.
  `M-8 2 Q-8 -7 2 -7 Q9 -7 9 0 Q9 6 2 7 Q-6 8 -8 2 Z M9 1 L0 3 L9 4.6 M1 3 L2 1.6 L3 3 L4 1.6 L5 3 M2 -7 Q2 -12 7 -12 ${circle(1.4, 8.4, -12)} M10.4 -12 H12 M8.4 -14 V-14.6 M-8 2 L-12 -2 V6 Z ${circle(1, 3, -3)} M-10 -9 h0.01 M-6 -12 h0.01`,
  // Whale Song: a whale and the rings of its song.
  'M-11 8 Q-6 2 2 3 Q8 4 8 8 Q6 11 -3 10 Q-8 10 -11 8 Z M-11 8 L-13 5 M-11 8 L-13 11 M3 6 h0.01 M5 2 A4 4 0 0 1 10 -1 M4 -1 A7 7 0 0 1 12 -5 M3 -4 A10 10 0 0 1 13 -9.6',
  // Goldfish: a goldfish in its bowl.
  `M-7 -9 H7 M-7 -9 Q-12 -4 -11 3 Q-9 11 0 11 Q9 11 11 3 Q12 -4 7 -9 M-10.4 -4 Q0 -6 10.4 -4 M3 2 Q0 -1 -3 2 Q0 5 3 2 Z M-3 2 L-5.4 0.4 V3.6 Z ${circle(0.8, 4.6, -1.6)} M5.6 -3 h0.01 M-6 9 h0.01 M-2 10 h0.01 M3 9.6 h0.01`,
  // River Fish: a salmon leaping up a waterfall.
  `M-13 0 H-3 V13 M-3 0 Q0 3 0 13 M-1 2 Q1.6 6 1.4 13 M2 -6 Q6 -11.6 11.6 -8.4 Q8 -4 2 -6 Z M2 -6 L-1.4 -9.4 L-0.4 -4 Z M8.6 -8.4 h0.01 M0 11 q2 -1.4 4 0 t4 0 t4 0 M-12 3 H-4`,
  // Minnow: a minnow darting under a lily pad.
  'M-12 -6 A7 3 0 1 0 2 -6 A7 3 0 1 0 -12 -6 M-5 -6 L-2 -8.4 M-9 -11 Q-7 -13 -5 -11 M8 4 Q3 1 -4 4 Q3 6.6 8 4 Z M-4 4 L-7 2 V6 Z M5 3.6 h0.01 M-9 4 H-12 M-8.4 1.6 H-11 M-8.4 6.4 H-11 M-13 11 q2 -1.4 4 0 t4 0 t4 0 t4 0 t4 0 t4 0',
  // Coral Reef: branching coral and a fish.
  `M-4 13 V4 M-4 8 Q-8 6 -9 0 M-4 6 Q-1 2 -2 -3 M-2 0 Q2 -2 2 -6 M-9 0 Q-11 -3 -10 -6 M2 13 Q2 6 7.4 6 Q13 6 13 13 M4 10 q1.4 -1.6 2.8 0 t2.8 0 M5 8 q1 -1 2 0 t2 0 M6 -6 Q3 -8 0 -6 Q3 -4 6 -6 Z M0 -6 L-2 -7.6 V-4.4 Z ${circle(0.8, 9, -9)} ${circle(0.6, 11, -12)}`,
  // Pink Tulip: a tulip bulb, sprouting.
  `M0 1 Q-6 2 -6 7 Q-6 11 0 11 Q6 11 6 7 Q6 2 0 1 Z M0 1 Q-3 4 -2.4 11 M0 1 Q3 4 2.4 11 M0 1 V-3 ${leaf(0, -3, -2.3, 7, 2.2)} ${leaf(0, -3, -0.9, 6.4, 2)} M-3 11 L-4 13.6 M0 11 V14 M3 11 L4 13.6`,
  // Tulip Field: rows of tulips to the horizon.
  `M-13 -2 H13 M-13 11 L-2 -2 M-6 13 L-0.6 -2 M2 13 L0.6 -2 M9 13 L2 -2 M13 8 L3.4 -2 ${[[-9, 7, 1.2], [-3, 8.6, 1.2], [4, 9, 1.2], [-6, 3, 0.8], [1, 3.4, 0.8], [6, 3, 0.8]].map(([x, y, s]) => `M${n(x - 1.6 * s)} ${n(y)} Q${n(x - 1.7 * s)} ${n(y - 3 * s)} ${n(x)} ${n(y - 2 * s)} Q${n(x + 1.7 * s)} ${n(y - 3 * s)} ${n(x + 1.6 * s)} ${n(y)} Q${n(x)} ${n(y + 1.6 * s)} ${n(x - 1.6 * s)} ${n(y)} Z`).join(' ')} ${circle(2.4, 8, -9)}`,
  // White Tulip: tulips wrapped in paper.
  `M-7 -2 L0 13 L7 -2 Z M-7 -2 L2 1.4 M-2.6 6 H2.6 M-3 -2 V-5 M0 -2 V-8 M3 -2 V-4 ${[[-3, -5], [0, -8], [3, -4]].map(([x, y]) => `M${x - 1.8} ${y} Q${x - 2} ${y - 3.4} ${x} ${y - 2.2} Q${x + 2} ${y - 3.4} ${x + 1.8} ${y} Q${x} ${y + 1.8} ${x - 1.8} ${y} Z`).join(' ')}`,
  // Field Mushroom: a basket of mushrooms.
  'M-11 1 H11 L8 12 H-8 Z M-11 1 Q0 -14 11 1 M-10.4 5 H10.4 M-9.4 8.6 H9.4 M-4 1 V12 M4 1 V12 M-7.4 1 Q-7.4 -4 -3.4 -4 Q0.6 -4 0.6 1 M1 1 Q1 -3 4.4 -3 Q7.8 -3 7.8 1',
  // Fairy Ring: mushrooms in a ring, seen from above.
  `${Array.from({ length: 9 }, (_, i) => { const [x, y] = at(8.6, (i / 9) * Math.PI * 2).split(' ').map(Number); return `${circle(2, x, y)} M${n(x)} ${n(y)} h0.01` }).join(' ')} M-2 -2 l-1 -2 M2 1 l1 -2 M0 3 l-1 -2 M-3 2 l1 -2`,
  // Morel: a morel.
  'M0 -12 Q7 -10 6 2 H-6 Q-7 -10 0 -12 Z M-3 -10 Q-5 -4 -4 2 M0 -12 V2 M3 -10 Q5 -4 4 2 M-5.6 -6 H5.6 M-6 -2 H6 M-3 2 Q-3.6 9 -4 12 H4 Q3.6 9 3 2 M-13 12.6 H13',
  // Mushroom Wood: mushrooms on a mossy log.
  'M-12 4 H9 M-12 10 H9 M9 4 A2.4 3 0 1 1 9 10 M-12 4 A2.4 3 0 1 0 -12 10 M9 6 a0.8 1 0 1 1 0.01 0 M-6 4 Q-4 0 -1 4 M2 4 Q5 -1 8 4 M-9 4 V1 M-10.8 1 Q-9 -1.8 -7.2 1 Z M-13 12.6 H13 M-5 7 h0.01 M3 7.6 h0.01',
  // Green Acorn: an oak sprig with green acorns.
  'M-2 2 Q-6 0 -7 -3 Q-9 -2 -9 -5 Q-11 -6 -9 -8 Q-10 -11 -7 -10 Q-6 -13 -3 -11 Q-2 -6 -2 2 Z M-2 2 L-6 -7 M-2 2 L5 -1 M3 -1 Q3 -4 6 -4 Q9 -4 9 -1 Z M3.6 -1 Q4 4 6 5 Q8 4 8.4 -1 M5 6 Q5 4 7.4 4 Q9.8 4 9.8 6 Z M5.6 6 Q6 9.6 7.4 10.4 Q8.8 9.6 9.2 6 M-2 2 Q-2 8 -4 12',
  // Oak to Be: an acorn sprouting.
  `M-4 2 Q-4 -3 0 -3 Q4 -3 4 2 Q4 6 0 6 Q-4 6 -4 2 Z M-4.4 0 Q0 -5 4.4 0 M0 6 Q-1.4 10 1 13 M0 -3 Q-1 -8 2 -11 ${leaf(2, -11, -0.6, 4.2, 1.6)} ${leaf(1, -8.6, -2.6, 4, 1.6)} M-13 4 H-6 M6 4 H13`,
  // Squirrel’s Store: a squirrel with an acorn.
  'M-6 12 Q-8 4 -4 0 Q-6 -4 -3 -6 L-2 -9 L0 -6 Q3 -6 3 -2 Q3 1 1 2 Q4 6 2 12 Z M-6 12 Q-14 8 -12 -2 Q-11 -8 -6 -6 Q-9 -2 -8 4 M3 1 Q3 -1 5 -1 Q7 -1 7 1 Z M3.4 1 Q4 4 5 4.4 Q6 4 6.6 1 M0.4 -3.6 h0.01 M-13 12.6 H13',
  // Windowsill Sprout: a sprout in a jar on the windowsill.
  `M-4 12 V2 Q-4 0 -2 0 H2 Q4 0 4 2 V12 Z M-4.6 0 H4.6 V-1.6 H-4.6 Z M0 -1.6 V-7 ${leaf(0, -7, -2.4, 4.6, 1.8)} ${leaf(0, -6, -0.7, 4.6, 1.8)} M-13 12 H13 V13.6 H-13 Z ${circle(2.4, 8.6, -9)} M-12 -13 Q-8.6 -2 -12 10`,
  // Spring Planting: rows sown, and the trowel.
  'M-13 4 Q-10 1 -7 4 Q-4 1 -1 4 Q2 1 5 4 Q8 1 11 4 M-13 9 Q-10 6 -7 9 Q-4 6 -1 9 Q2 6 5 9 Q8 6 11 9 M-10 2.4 V0 M-4 2.4 V0 M2 2.4 V0 M8 2.4 V0 M4 -12 Q9 -12 10 -8 Q8 -5 4 -6 Z M3.6 -7 L-3 -2 M-11 -12 H-5 V-4 H-11 Z M-8 -9 h0.01',
  // First Shoot: a shoot breaking through the ground.
  `M-13 4 H-3 L-1 2 L1 4 L3 2 L5 4 H13 M0 4 Q-1 -2 1 -6 Q3 -9 0 -10 Q-2 -10 -2 -8 M-8 7 h0.01 M-4 9 h0.01 M6 7.6 h0.01 M10 10 h0.01 ${sparkle(8, -9, 1.6)}`,
  // Desert Bloom: a barrel cactus in flower.
  `M-6 12 Q-9 4 -7 -2 Q-4 -6 0 -6 Q4 -6 7 -2 Q9 4 6 12 Z M-3 -5.6 Q-5 4 -3 12 M3 -5.6 Q5 4 3 12 M0 -6 V12 ${bumps(6, 1.2, 3.2, 0, -8.4)} M-13 12.6 H13`,
  // Window Cactus: a cactus in its pot by a watering can.
  'M-9 12 L-10 5 H-2 L-3 12 Z M-10.6 5 H-1.4 M-6 5 V-3 Q-6 -5 -5 -5 Q-4 -5 -4 -3 V5 M-6 0 H-8 V-3 M-4 -1 H-2 V-4 M2 12 V3 H10 V12 Z M2 5 L-1 1 M-1.6 0.4 L-0.4 1.6 M10 4 Q13 4 12 9 M-13 12.6 H13',
  // Prickly Pear: a prickly pear and its fruit.
  `${place([['M', 0, -6], ['Q', 4, -6, 4, 0], ['Q', 4, 6, 0, 6], ['Q', -4, 6, -4, 0], ['Q', -4, -6, 0, -6], ['Z']], 0, 7, 1, 0)} ${place([['M', 0, -5], ['Q', 3.4, -5, 3.4, 0], ['Q', 3.4, 5, 0, 5], ['Q', -3.4, 5, -3.4, 0], ['Q', -3.4, -5, 0, -5], ['Z']], -4, -3, 1, -0.5)} ${place([['M', 0, -5], ['Q', 3.4, -5, 3.4, 0], ['Q', 3.4, 5, 0, 5], ['Q', -3.4, 5, -3.4, 0], ['Q', -3.4, -5, 0, -5], ['Z']], 4.4, -4, 1, 0.5)} ${circle(1.4, -6.6, -9.6)} ${circle(1.4, 7.4, -10)} M-1 6 h0.01 M1.4 9 h0.01 M-4 -3 h0.01 M4.4 -4 h0.01 M-13 13 H13`,
  // Green Apple: an apple cut in half.
  `M0 -7 Q-9 -10 -10 -1 Q-10 9 0 10 Q10 9 10 -1 Q9 -10 0 -7 Z M0 -4 Q-4 0 0 5 Q4 0 0 -4 Z M-1 0 h0.01 M1 1.4 h0.01 M0 -7 V-11 ${leaf(0, -10, -0.4, 5, 1.8)}`,
  // Crab Apple: crab apples on a twig.
  `M-12 -10 Q-2 -6 11 -12 M-6 -8.4 V-2.4 M0 -7.6 V0.6 M6 -9.6 V-3.6 ${circle(2.4, -6, 0)} ${circle(2.4, 0, 3)} ${circle(2.2, 6, -1.4)} ${leaf(-2, -7.8, -2.2, 4, 1.4)} ${leaf(8, -10.6, -0.4, 4, 1.4)}`,
  // Windfall: apples fallen in the grass under the tree.
  `${bumps(8, 5, 7, -6, -8)} M-7 -2 V8 M-4.6 -2.4 V8 M-13 8 Q0 6 13 8 ${circle(2.4, 1, 5.6)} ${circle(2.4, 6.6, 6.2)} ${circle(2.2, 11, 5.2)} M1 3.2 V2 M6.6 3.8 V2.6 M11 3 V1.8 ${circle(2, 6, -4)} M6 -6 V-7.4 M6 -9.4 h0.01 M6 -11 h0.01`,
  // Golden Apple: a golden apple, shining, its leaf.
  `M0 -5 Q-8 -8 -9 0 Q-9 9 0 9 Q9 9 9 0 Q8 -8 0 -5 Z M0 -5 V-9 ${leaf(0, -8.4, -0.5, 5, 1.8)} ${sparkle(-9.6, -8, 1.8)} ${sparkle(10, -6, 1.4)} ${sparkle(9.4, 9.4, 1.2)} M-4 -1.6 Q-5 1 -3.4 3`,
  // Barn Owl: a barn owl in flight.
  'M0 -6 Q-3 -9 -4.4 -6 Q-4.4 -2 0 0 Q4.4 -2 4.4 -6 Q3 -9 0 -6 Z M-1.8 -4.6 h0.01 M1.8 -4.6 h0.01 M-3 -3 Q-9 -8 -13 -4 Q-9 -2 -10 1 Q-6 0 -3 2 M3 -3 Q9 -8 13 -4 Q9 -2 10 1 Q6 0 3 2 M-3 2 Q0 9 3 2 M-1.4 8 L0 11 L1.4 8',
  // Night Watch: an owl on a chimney at night.
  `M-5 13 V0 H5 V13 M-6 0 H6 V-2 H-6 Z M-5 4 H5 M-5 8 H5 M0 0 V4 M-2.4 4 V8 M2.4 4 V8 M-3 -2 Q-4 -8 0 -9 Q4 -8 3 -2 M-2 -8.6 L-2.6 -10.6 L-1 -9 M2 -8.6 L2.6 -10.6 L1 -9 ${circle(0.9, -1.2, -6.4)} ${circle(0.9, 1.2, -6.4)} M9 -12 A3.4 3.4 0 1 0 9 -5.2 A2.6 2.6 0 1 1 9 -12 Z M-10 -10 h0.01 M-7 -5 h0.01`,
  // Owl of Letters: an owl in spectacles reading.
  `M-6 10 Q-8 0 -5 -5 Q-6 -9 -4 -10 L-2 -7 H2 L4 -10 Q6 -9 5 -5 Q8 0 6 10 Z ${circle(1.8, -2.2, -4.6)} ${circle(1.8, 2.2, -4.6)} M-0.4 -4.6 H0.4 M0 -2 L-0.8 -1 H0.8 Z M0 6 Q-4 4 -8 6 V11 Q-4 9 0 11 Q4 9 8 11 V6 Q4 4 0 6 Z M0 6 V11`,
  // Swift: a swift, its wings like a sickle.
  'M0 -1 Q-7 -6.4 -13 -2 Q-7 -2.4 -1 2 M0 -1 Q7 -6.4 13 -2 Q7 -2.4 1 2 M0 -4 Q2 0 0 5 Q-2 0 0 -4 Z M-1 5 L-2.4 8.4 M1 5 L2.4 8.4 M-10 9 h0.01 M9 10 h0.01',
  // Migration: birds flying south in a V.
  `${[[0, -6, 1.2], [-3.4, -3, 1], [3.4, -3, 1], [-6.8, 0, 0.9], [6.8, 0, 0.9], [-10.2, 3, 0.8], [10.2, 3, 0.8]].map(([x, y, s]) => `M${n(x - 2 * s)} ${n(y)} Q${n(x - s)} ${n(y - 1.4 * s)} ${n(x)} ${n(y)} Q${n(x + s)} ${n(y - 1.4 * s)} ${n(x + 2 * s)} ${n(y)}`).join(' ')} M-13 12 Q-6 7 0 11 Q6 7 13 11`,
  // Homecoming: swallows’ nest under the eaves.
  'M-13 -7 L13 -11 M-13 -4.6 L13 -8.6 M-4.6 -5.4 Q-5.6 2 0 3.4 Q5.6 2 4.6 -6.6 M-3 -1 H3 M-2.4 1.4 H2.4 M-2.4 -5.8 L-1.4 -8.4 L-0.4 -6 M0.8 -6.2 L2 -8.8 L3 -6.4 M7 6 Q9.4 4 12 6 Q9.6 6 9.6 8 M9.4 5.4 L12.6 2',
  // Bumblebee: a bumblebee on a clover.
  `M-5 -7 Q-5 -12 0 -12 Q5 -12 5 -7 Q5 -3 0 -3 Q-5 -3 -5 -7 Z M-4.6 -9 H4.6 M-4.6 -6 H4.6 M-2 -11 Q-6 -15 -8 -11.6 Q-6 -9.6 -2 -11 M2 -11 Q6 -15 8 -11.6 Q6 -9.6 2 -11 ${bumps(9, 3, 4.6, 0, 4)} M0 8.6 V13 ${leaf(0, 11, -2.6, 4, 2)} ${leaf(0, 11, -0.5, 4, 2)}`,
  // Honeybee: a honeycomb dripping honey.
  `${[[-5.2, -6], [0, -9], [5.2, -6], [-5.2, 0], [0, -3], [5.2, 0], [0, 3]].map(([x, y]) => `M${Array.from({ length: 6 }, (_, i) => at(3, (i / 6) * Math.PI * 2 + Math.PI / 6, x, y)).join(' L')} Z`).join(' ')} M0 6 Q-1.6 9 0 10.6 Q1.6 9 0 6 M5.2 3 V5.4 M5.2 6.4 h0.01`,
  // Garden Bee: a bee over the lavender.
  `M-6 13 V-4 M0 13 V-7 M6 13 V-3 ${[[-6, -4], [0, -7], [6, -3]].map(([x, y]) => [0, 2, 4, 6].map((d) => `${leaf(x, y + d, -2.4, 2.4, 1)} ${leaf(x, y + d, -0.74, 2.4, 1)}`).join(' ')).join(' ')} M9 -10 Q9 -12.6 11 -12.6 Q13 -12.6 13 -10 Q13 -8 11 -8 Q9 -8 9 -10 Z M9.6 -11 H12.4 M10.6 -12.4 Q9.6 -14.6 8.4 -13.4 ${[[7, -9], [4.6, -10.6], [2.4, -11]].map(([x, y]) => `M${x} ${y} h0.01`).join(' ')}`,
  // Queen Bee: a beehive skep, and the queen.
  'M-10 10 Q-10 -6 0 -7 Q10 -6 10 10 Z M-9.6 5 H9.6 M-8.6 0 H8.6 M-6.6 -4 H6.6 M-2 10 Q0 7 2 10 M-12 10 H12 V12 H-12 Z M-2 -12 Q-2 -14.4 0 -14.4 Q2 -14.4 2 -12 Q2 -10 0 -10 Q-2 -10 -2 -12 Z M-1.6 -14 L-1.6 -15.6 L-0.8 -14.8 L0 -15.8 L0.8 -14.8 L1.6 -15.6 L1.6 -14',
  // Blue Butterfly: a butterfly on a flower, its wings closed.
  `M0 2 Q-1 -10 6 -11 Q7 -4 0 2 Z ${circle(1.2, 3.4, -6)} M0 2 Q-1 -6 -3 -8 M-3 -8 L-4.6 -11 M-3 -8 L-5 -9.6 ${bumps(6, 1.4, 3.6, 0, 6)} M0 9.6 V13`,
  // Meadow: wildflowers in the long grass.
  `M-13 13 Q0 11 13 13 M-11 13 Q-12 6 -10 2 M-7 13 V4 M-2 13 Q-1 6 -3 0 M3 13 V3 M8 13 Q9 6 7 1 M11 13 Q12 8 13 5 ${bumps(5, 1, 2.4, -7, 2)} ${bumps(5, 1, 2.4, 3, 1)} ${circle(1.4, -3, -1.4)} ${bumps(6, 1, 2.2, 7, -1)} M-10 2 l-1.4 -2 M-10 2 l1.4 -2 M-5 -10 Q-3 -13 -1 -10 Q-3 -9 -5 -10 Z M-1 -10 Q1 -13 3 -10 Q1 -9 -1 -10 Z`,
  // Emperor: a caterpillar, and the chrysalis it will be.
  `M-12 -11 Q0 -8 12 -12 M3 -9.4 V-7 M3 -7 Q0.4 -3 3 1 Q5.6 -3 3 -7 Z M3 -5 H4.4 M3 -2.6 H4.6 M-12 9 Q0 5 13 10 ${[-9, -6.4, -3.8, -1.2, 1.4].map((x, i) => circle(1.5, x, 4.6 - i * 0.6 - (i % 2) * 0.6)).join(' ')} M2.4 1.6 L3.4 -0.6 M0.6 2 L1 -0.4`,
  // Garden Snail: a snail on an upturned flowerpot.
  `M-9 12 L-7 0 H7 L9 12 Z M-8 0 H8 V-2 H-8 Z ${snail(1, -6.6, 0.8)} M-13 12.6 H13`,
  // Slow Snail: a snail, and the line its trail has written.
  `${snail(6, 4, 0.9)} M-13 7.6 q1.6 -3 3 0 q1.6 3 3 0 q1.6 -3 3 0 q1.4 2.6 3 0.4`,
  // Rain Snail: a snail sheltering under a leaf in the rain.
  `${leaf(-11, -2, -0.15, 22, 5)} M-11 -2 L4 -3.6 ${snail(-2, 6, 0.9)} M-12 4 L-13 7 M10 2 L9 5 M12 -9 L11 -6 M6 -12 L5 -9 M-6 -12 L-7 -9 M-13 12.6 H13`,
  // Moonlit Snail: a snail on the garden path under the moon.
  `${circle(3.4, 8, -9)} M-13 12 Q0 9 13 12 M-11 10 a2 1 0 1 0 4 0 a2 1 0 1 0 -4 0 M2 10.6 a2 1 0 1 0 4 0 a2 1 0 1 0 -4 0 ${snail(-4, 2, 0.9)} M-13 6 q4 -2 8 0 M-10 -6 h0.01 M-4 -10 h0.01`,
  // Borrowed Umbrella: a furled umbrella with a name tag.
  'M0 -13 V-10 M0 -10 L-2.4 6 L0 8 L2.4 6 Z M-1.6 0 H1.6 M0 8 V10 Q0 13 -3 13 Q-5 13 -5 11 M2 2 L6 4 L7 10 H11 V4 L6 4 M9 6.4 h0.01',
  // Lost Umbrella: an umbrella left on a train seat.
  'M-13 6 H13 V9 H-13 Z M-12 9 V12 M12 9 V12 M-12 6 V-4 Q-12 -6 -10 -6 H10 Q12 -6 12 -4 V6 M-10 4.4 L8 -2 L9.2 0 L-9.2 5.6 Z M-10 4.4 L-11.6 5.4 M8 -2 L10 -4.4 M9.2 0 Q12.4 0.6 11.4 3.4 Q10.6 5 9.4 4 M-5 3 L-3.6 1.4 M0 1.4 L1.4 -0.2',
  // Big Umbrella: one big umbrella over two.
  `M-13 -2 Q-13 -12 0 -12 Q13 -12 13 -2 Q10 -4 6.5 -2 Q3.2 -4 0 -2 Q-3.2 -4 -6.5 -2 Q-10 -4 -13 -2 Z M0 -12 V-13.6 M0 -2 V8 ${circle(2.2, -4.6, 2)} ${circle(2.2, 4.6, 2)} M-8 13 Q-8 5.6 -4.6 5.6 Q-1.4 5.6 -1.4 13 M1.4 13 Q1.4 5.6 4.6 5.6 Q8 5.6 8 13 M-11 6 L-12 9 M11 6 L12 9`,
  // Red Bicycle: a bicycle’s handlebars, bell and basket.
  `M-12 -8 Q-8 -10 -4 -7 H4 Q8 -10 12 -8 M0 -7 V-2 M-12 -8 V-6 M12 -8 V-6 ${circle(1.6, -6, -10.4)} M-6 -8.8 V-7 M-8 -2 H8 L6 9 H-6 Z M-7.4 2 H7.4 M-6.8 5.6 H6.8 M-3 -2 L-2.4 9 M3 -2 L2.4 9`,
  // Grand Tour: a road winding over the hills.
  'M-13 0 Q-6 -8 1 -3 Q7 -9 13 -2 M-10 13 Q-4 8 -3 4 Q-2 0 1 -3 M4 13 Q3 8 2 4 Q1.6 0 3 -3 M-2.6 11.6 L-2 9.4 M-0.8 6.8 L-0.4 5 M0.8 2.4 L1.2 1 M-11 6 V2 M-12.4 2 H-9.6 V4.6 H-12.4 Z M8 -11 h0.01 M-6 -10 h0.01',
  // Tandem: a bicycle made for two, and the two riding it.
  `${circle(4.2, -8.6, 8)} ${circle(4.2, 8.6, 8)} M-8.6 8 L-4.4 1.4 H4.4 L8.6 8 M-4.4 1.4 L-2 8 L1.6 1.4 M1.6 1.4 L6 8 M-5 -0.6 H-3 M1 -0.6 H3 M4.4 1.4 L5.4 -1.4 H7.4 M-4 -0.6 L-5 -6 L-1.6 -2.6 M2 -0.6 L1 -6 L4.6 -2.6 M-1.6 -2.6 L1.6 -2.6 ${circle(1.6, -5.4, -8.2)} ${circle(1.6, 0.6, -8.2)} M-2 8 H6`,
  // Kitchen Clock: a round kitchen clock on the wall.
  `${circle(10, 0, 1)} ${circle(8.4, 0, 1)} M0 -12 V-9 ${Array.from({ length: 12 }, (_, i) => `M${at(7.2, (i / 12) * Math.PI * 2, 0, 1)} h0.01`).join(' ')} M0 1 V-4.6 M0 1 L3.6 2.4 M0 -13.4 h0.01`,
  // Small Hours: a bedside clock showing three in the morning.
  'M-12 -6 H12 V8 H-12 Z M-10 8 V11 M10 8 V11 M-9 -3 H-5 V0.8 H-9 M-5 0.8 V4.6 H-9 M-2.4 -1 h0.01 M-2.4 2.6 h0.01 M0 -3 H4 V4.6 H0 Z M6.4 -3 H10.4 V4.6 H6.4 Z M8 -11 A3 3 0 1 0 8 -6.6 A2.2 2.2 0 1 1 8 -11 Z',
  // Wind-Up Clock: a mantel clock and its winding key.
  `M-9 12 V-2 Q-9 -10 0 -10 Q9 -10 9 -2 V12 Z M-11 12 H11 ${circle(5.4, 0, -1)} M0 -1 V-4.6 M0 -1 L3 0.6 M-3 8 h0.01 M3 8 h0.01 ${circle(1.6, 11.4, -9.6)} M11.4 -8 V-3 M11.4 -4 H12.6 M11.4 -5.6 H12.6`,
  // Sand Glass: an hourglass being turned over.
  `${place([['M', -5, -9], ['L', 5, -9], ['Q', 5, -3, 0, 0], ['Q', 5, 3, 5, 9], ['L', -5, 9], ['Q', -5, 3, 0, 0], ['Q', -5, -3, -5, -9], ['Z'], ['M', -6.6, -9], ['L', 6.6, -9], ['M', -6.6, 9], ['L', 6.6, 9], ['M', -3.4, 6.6], ['Q', 0, 4, 3.4, 6.6]], 0, 0, 1, 0.5)} M-11 -6 A12 12 0 0 1 -6 -11 M-6 -11 L-9 -11.6 M-6 -11 L-6.6 -8 M11 6 A12 12 0 0 1 6 11 M6 11 L9 11.6 M6 11 L6.6 8`,
  // Last Grains: a stopwatch at zero.
  `${circle(9.6, 0, 2)} ${circle(8, 0, 2)} M0 -7.6 V-10 M-2 -11.6 H2 V-10 H-2 Z M7 -6 L8.6 -7.6 M0 2 V-4 ${Array.from({ length: 12 }, (_, i) => `M${at(6.6, (i / 12) * Math.PI * 2, 0, 2)} L${at(7.4, (i / 12) * Math.PI * 2, 0, 2)}`).join(' ')} M0 2 h0.01`,
  // Time Well Spent: a pocket watch on its chain.
  `${circle(7.4, -2, 3)} ${circle(6, -2, 3)} M-2 -4.4 V-6.6 ${circle(1.4, -2, -8)} M-2 3 V-0.6 M-2 3 L1 4.4 M-0.6 -8.4 Q4 -12 8 -9 ${[[9.4, -7.4], [10.6, -5.4], [11.4, -3], [11.6, -0.6]].map(([x, y]) => circle(0.7, x, y)).join(' ')}`,
  // Pocket Compass: a compass rose.
  `${star(4, 12.4, 2.8)} ${place([['M', 0, -7], ['L', 1.6, -1.6], ['L', 7, 0], ['L', 1.6, 1.6], ['L', 0, 7], ['L', -1.6, 1.6], ['L', -7, 0], ['L', -1.6, -1.6], ['Z']], 0, 0, 1, Math.PI / 4)} ${circle(1.2)} M-1.4 -13.4 L0 -15 L1.4 -13.4`,
  // Chart: a sea chart and a pair of dividers.
  `M-12 -11 H12 V11 H-12 Z M-12 -2 Q-6 -6 -2 -2 Q2 2 6 -1 Q9 -3 12 -1 M-9 5 h0.01 M-5 7 h0.01 M3 6 h0.01 M8 4 h0.01 M2 -11 L-4 7 M2 -11 L8 7 ${circle(1.2, 2, -11)} M-4 7 L-4.6 9 M8 7 L8.6 9`,
  // True North: a signpost pointing north.
  'M-1 13 V-12 M1 13 V-12 M-1 -11 H8 L11 -8.6 L8 -6.2 H-1 M1 -3 H-8 L-11 -0.6 L-8 1.8 H1 M1 4 H7 L9.4 6 L7 8 H1 M3 -8.6 H6 M-7.4 -0.6 H-4 M-4 13 H4',
  // Round Glasses: round glasses, folded.
  `${circle(4.6, -5, 2)} ${circle(4.6, 5, 2)} M-1.6 0.4 Q0 -1 1.6 0.4 M-9.6 1 L-4 -6 L9 -4 M9.6 1 L4 -7 L-8 -5`,
  // Spectacles: pince-nez on a chain.
  `${circle(4, -5.4, -4)} ${circle(4, 5.4, -4)} M-1.4 -4 Q0 -6.6 1.4 -4 M-9.4 -4 Q-12 2 -9 6 Q-5 11 2 9 Q8 8 11 12 ${[[-9.6, 2], [-8.4, 5], [-6, 7.6], [-2.6, 8.8], [1, 9], [4.6, 9.2], [8, 10.4]].map(([x, y]) => `M${x} ${y} h0.01`).join(' ')}`,
  // Sunglasses: sunglasses, the sun in them.
  `M-12 -2 H-1.6 Q-2 6 -6.6 6 Q-11.4 6 -12 -2 Z M1.6 -2 H12 Q11.4 6 6.6 6 Q2 6 1.6 -2 Z M-1.6 -1 H1.6 M-12 -2 L-13 -4 M12 -2 L13 -4 ${circle(1.6, -7, 1.6)} ${circle(1.6, 6, 1.6)} ${burst(8, 6, 8.6, 0, -9, false)} ${circle(3, 0, -9)}`,
  // Old Camera: a bellows camera on its tripod.
  'M-10 -9 H-4 V1 H-10 Z M-4 -7.6 L4 -6 V-0.6 L-4 1 M-1.4 -7.1 V0.4 M1.4 -6.6 V-0.2 M4 -6 H7 V-0.6 H4 M7 -3.4 a1.6 1.6 0 1 0 0.01 0 M-7 1 L-11 13 M-7 1 V13 M-7 1 L-3 13 M-8.4 -11 H-5.6 V-9 H-8.4 Z',
  // Instant Camera: an instant photograph, developing.
  `M-9 -11 H9 V11 H-9 Z M-7 -9 H7 V5 H-7 Z M-7 1 L-3 -3 L0 0 L3 -4 L7 1 ${circle(1.6, -3.4, -5.6)} M-4 8 H4`,
  // Holiday Snaps: a strip of film.
  `${place([['M', -14, -6], ['L', 14, -6], ['L', 14, 6], ['L', -14, 6], ['Z'], ['M', -10, -3], ['L', -2, -3], ['L', -2, 3], ['L', -10, 3], ['Z'], ['M', 2, -3], ['L', 10, -3], ['L', 10, 3], ['L', 2, 3], ['Z']], 0, 0, 1, -0.3)} ${[-12, -8, -4, 0, 4, 8, 12].map((x) => { const [a, b] = pt(x, -4.6, 0, 0, 1, -0.3); const [c, d] = pt(x, 4.6, 0, 0, 1, -0.3); return `M${n(a)} ${n(b)} h0.01 M${n(c)} ${n(d)} h0.01` }).join(' ')}`,
  // Darkroom: prints hanging on a line to dry.
  'M-13 -9 Q0 -6 13 -9 M-11 -8.4 H-3 V2 H-11 Z M-9 -9.4 V-7 M-5 -9.4 V-7 M1 -7.6 H9 V2.4 H1 Z M3 -8.4 V-6 M7 -8.4 V-6 M-9.6 0 L-7 -3 L-4.4 0 M2.4 0.4 L5 -3 L7.6 0.4 M-13 12 H13 M-4 12 V7 H4 V12',
  // Pocket Notebook: a notebook with its elastic band and pencil.
  `M-8 -12 H8 Q9 -12 9 -11 V11 Q9 12 8 12 H-8 Z M-6 -12 V12 M5 -12 V12 ${bar(-11, 9, 2, -10, 1.8)} M2.6 -10.8 L3.6 -13`,
  // Back Pages: a shopping list on the back page.
  'M-9 -12 H9 V12 H-9 Z M-6 -8 L-5 -7 L-3 -9.4 M-1 -8 H6 M-6 -3 L-5 -2 L-3 -4.4 M-1 -3 H5 M-6 2 H-3 V5 H-6 Z M-1 3.4 H6 M-6 7 H-3 V10 H-6 Z M-1 8.4 H4',
  // Field Notes: a bird sketched in a field notebook.
  'M0 -10 Q-6 -13 -12 -10 V10 Q-6 7 0 10 Q6 7 12 10 V-10 Q6 -13 0 -10 Z M0 -10 V10 M-10 1 Q-9 -5 -5 -5 Q-3 -7 -1.6 -5.6 L-1 -4.6 L-2.4 -4.6 Q-2 -1 -4 1 Z M-6 1 L-7 4 M-4.6 1 L-4.6 4 M-10 1 L-11.6 3 M3 -6 H10 M3 -3 H10 M3 0 H8 M3 4 H9',
  // Commonplace Book: a book stuffed with cuttings and notes.
  'M-9 -10 H9 V12 H-9 Z M-7 -10 V12 M-4 -10 V-13 H-1 V-10 M2 -10 L4 -13 L7 -12 L5.6 -10 M9 -6 H12 V-2 H9 M9 2 L12 3 L11 6 L9 5.4 M-9 4 H-12 V8 H-9 M-3 -4 H6 M-3 -1 H6 M-3 2 H4',
  // Bent Paperclip: a paperclip bent out of shape.
  'M-11 8 L-6 8 Q-3 8 -3 5 Q-3 2 -6 2 Q-9 2 -9 -1 Q-9 -4 -5 -4 H3 Q7 -4 7 -8 Q7 -11 4 -11 Q1 -11 1 -8 V2 Q1 6 5 6 H12',
  // Clipped Notes: pages held by a bulldog clip.
  'M-9 -8 H9 V12 H-9 Z M-8 -9 H10 V11 M-6 -12 H6 V-6 H-6 Z M-3 -12 Q-3 -15 0 -15 Q3 -15 3 -12 M-6 -1 H6 M-6 2 H6 M-6 5 H6 M-6 8 H2',
  // Bound Draft: a draft held with a brass split pin.
  `M-9 -11 H9 V11 H-9 Z M-8 -12.4 H10 V10 H9 ${circle(1.8, -5, -7.6)} M-5 -5.8 L-6.6 0 M-5 -5.8 L-3.4 0 M-1 -6 H6 M-1 -3 H6 M-6 3 H6 M-6 6 H6 M-6 9 H2`,
  // Paper Scissors: a string of paper dolls.
  `${[-9, -3, 3, 9].map((x) => `${circle(1.6, x, -6)} M${x - 1} -4.4 L${x - 3} -2 M${x + 1} -4.4 L${x + 3} -2 M${x - 1} -4.4 L${x - 1.6} 4 L${x - 2.4} 8 M${x + 1} -4.4 L${x + 1.6} 4 L${x + 2.4} 8 M${x - 1.6} 4 H${x + 1.6}`).join(' ')} M-12 -2 H12`,
  // Cut and Paste: a pot of glue and its brush.
  'M-8 12 V0 Q-8 -2 -6 -2 H6 Q8 -2 8 0 V12 Z M-8 3 H8 M-5 6 H5 V10 H-5 Z M3 -2 L9 -13 M7.4 -10 L10.6 -9 M9 -13 L10 -14.4',
  // Tailor’s Shears: a tape measure, uncoiled.
  `${circle(5.6, -5, -4)} ${circle(1.6, -5, -4)} M0.6 -4 H10 Q13 -4 13 -1 V9 Q13 12 10 12 H-12 V8 H9 V0 H0.6 ${[-9, -6, -3, 0, 3, 6].map((x) => `M${x} 12 V10.4`).join(' ')} M11 -2 V-0.6 M11 3 V4.4`,
  // The Final Cut: a reel of film.
  `${circle(10, -1, -1)} ${circle(2, -1, -1)} ${Array.from({ length: 5 }, (_, i) => circle(2.4, ...(at(6, (i / 5) * Math.PI * 2 - Math.PI / 2, -1, -1).split(' ').map(Number) as [number, number]))).join(' ')} M9 -1 V13 M5 13 H13`,
  // Brown Teapot: a teapot in a knitted cosy.
  'M-10 9 Q-11 -6 0 -8 Q11 -6 10 9 Z M-10 9 H10 M-8 4 H8 M-9 0 H9 M-8 -4 H8 M0 -8 V-11 M-1.6 -12.4 Q0 -14.4 1.6 -12.4 Q0 -10.4 -1.6 -12.4 Z M10 2 L13 -1 M-10 4 Q-13 4 -12 0 M-11.4 11 H11.4',
  // Pot for One: a cup with its tea bag.
  'M-8 -3 H6 V4 Q6 10 -1 10 Q-8 10 -8 4 Z M6 -1 H8 Q10 -1 10 2 Q10 5 6 5 M-11 12 H9 M-4 -3 Q-4 -10 2 -12 M2 -12 V-9 M0.6 -9 H3.4 V-6 H0.6 Z M-2 -1 V3 H1 V-1',
  // High Tea: a cake stand of three tiers.
  'M-11 9 H11 M-8 1 H8 M-5 -7 H5 M0 -7 V12 M-3 12 H3 M0 -7 V-10 M-1.4 -11 a1.4 1.4 0 1 0 2.8 0 a1.4 1.4 0 1 0 -2.8 0 M-8 9 Q-8 6 -5 6 Q-2 6 -2 9 M3 9 Q3 7 6 7 Q9 7 9 9 M-6 1 Q-6 -1.6 -3.4 -1.6 Q-1 -1.6 -1 1 M2 1 L4 -2 L6 1 M-3 -7 Q-3 -9 -1 -9',
  // Midnight Feast: toast in a rack, at three in the morning.
  'M-11 10 H11 M-10 10 V7 M10 10 V7 M-10 7 H10 M-7 7 V-1 Q-7 -5 -4 -5 Q-1 -5 -1 -1 V7 M1 7 V-1 Q1 -5 4 -5 Q7 -5 7 -1 V7 M-8.4 10 V-4 M0 10 V-4 M8.4 10 V-4 M9 -12 A3 3 0 1 0 9 -6.6 A2.2 2.2 0 1 1 9 -12 Z',
  // Bright Idea: a note scribbled on a receipt.
  'M-7 -13 H7 V11 L5 13 L3 11 L1 13 L-1 11 L-3 13 L-5 11 L-7 13 Z M-4 -9 H4 M-4 -6 H1 M-4 -3 H3 M2 -3 H4 M-4 1 Q-2 -0.6 0 1 T4 1 M-4 4 Q-2 2.4 0 4 T4 4 M-4 7 H0',
  // Last Light On: a street of dark houses, one window lit.
  'M-13 13 V0 L-9 -4 L-5 0 V13 M-5 2 L-1 -2 L3 2 V13 M3 0 L7 -4 L11 0 V13 H13 M-13 13 H13 M-11 4 H-7 V7 H-11 Z M-3 5 H1 V8 H-3 Z M5 4 H9 V7 H5 Z M-3 5 L-5 3 M1 5 L3 3 M-1 8 V10 M-6 -11 h0.01 M4 -10 h0.01',
  // Eureka: a bathtub on its claw feet.
  'M-12 -1 H12 V3 Q12 9 6 9 H-6 Q-12 9 -12 3 Z M-13 -1 H13 M-9 9 L-10 12 M9 9 L10 12 M8 -1 V-9 Q8 -11 6 -11 Q4 -11 4 -9 M-6 -3 a1.6 1.6 0 1 1 0.01 0 M-3 -4.4 a1.2 1.2 0 1 1 0.01 0 M0 -3 a2 2 0 1 1 0.01 0',
  // First Light: a match, struck.
  `${bar(-10, 10, 3, -3, 2)} M3 -3 Q1 -6 3 -10 Q5 -13 5.6 -9 Q8 -7 6 -4 Q5 -2 3 -3 Z M4.2 -5.4 Q3.6 -7 4.6 -8 ${burst(6, 7, 9, 4, -6, false)}`,
  // Close Reading: a reading loupe on the page.
  'M-12 -10 H12 V11 H-12 Z M-9 -6 H9 M-9 -3 H9 M-9 0 H-5 M5 0 H9 M-9 3 H-5 M5 3 H9 M-9 6 H9 M-5 -2 H5 V5 H-5 Z M-5 -2 L-4 -5 H4 L5 -2 M-3 1.4 H3',
  // Small Print: a contract, its small print, and a signature.
  'M-9 -12 H9 V12 H-9 Z M-6 -8 H6 M-6 -5.6 H6 M-6 -3.2 H6 M-6 2 H-2 M-0.6 2 H2 M3.4 2 H6 M-6 3.6 H-3 M-1.6 3.6 H6 M-6 5.2 H1 M-6 9.4 Q-4 7 -2.4 9.4 Q-1 11.6 0.6 8.6 Q2 7 3 9.6 H6',
  // The Clue: footprints, leading off.
  `${[[-8, 8, -0.3], [-4, 3, -0.2], [-6, -2, -0.3], [-1, -6, -0.1], [-3, -11, -0.2]].map(([x, y, t], i) => `${place([['M', 0, -2.6], ['Q', 1.6, -2.6, 1.4, 0], ['Q', 1.2, 2.4, 0, 2.4], ['Q', -1.2, 2.4, -1.2, 0], ['Q', -1.4, -2.6, 0, -2.6], ['Z']], x + (i % 2 ? 4 : 0), y, 1, t)}`).join(' ')} ${circle(4, 8, 4)} M10.8 6.8 L13 9`,
  // The Detective: a deerstalker and a pipe.
  'M-9 0 Q-9 -9 0 -9 Q9 -9 9 0 Z M-12 0 H12 Q11 3 9 3 H-9 Q-11 3 -12 0 Z M0 -9 V-11 M-9 0 L-12 -4 M9 0 L12 -4 M-3 8 H3 Q4 8 4 9.6 Q4 12 1 12 Q-2 12 -2 9.6 Z M4 9 Q8 8 11 6 M-2 6 q-1 -2 0 -3',
  // Road Map: a road sign: the long way round.
  'M0 -13 L12 -1 L0 11 L-12 -1 Z M-3 6 V-2 Q-3 -6 1 -6 Q5 -6 5 -2 V1 M3 -1 L5 2 L7 -1 M0 11 V14',
  // Town Plan: a town plan, a cup where the café was.
  `M-12 -12 H12 V12 H-12 Z M-12 -4 H12 M-12 5 H12 M-4 -12 V12 M5 -12 V12 M-12 9 L-4 12 M5 -12 L12 -8 M0.4 -1.4 H3.4 V1 Q3.4 2.6 1.9 2.6 Q0.4 2.6 0.4 1 Z M3.4 -0.6 H4 V0.4 H3.4 M-1 -2.6 L4.6 3.6 M4.6 -2.6 L-1 3.6`,
  // Treasure Map: a spade and an X in the sand.
  'M-13 10 Q0 7 13 10 M-4 6 L0 2 M-4 2 L0 6 M4 9 L11 -9 M10 -10 L12 -9 M3 7 Q2 11 5 12 Q8 11.4 7 7.4 Z M-11 -6 h0.01 M-7 -10 h0.01 M-9 -2 h0.01 M-5 -4 h0.01',
  // Uncharted: the map’s edge, and a sea serpent off it.
  'M-12 -12 H6 V12 H-12 Z M-12 -2 Q-8 -6 -4 -2 Q0 2 4 -2 M-8 6 h0.01 M-3 8 h0.01 M2 5 h0.01 M6 -12 L13 -12 M6 12 L13 12 M6 4 Q8 0 10 4 Q12 0 13 2 M7.6 4 V8 M11 3.4 V7 M6 6 q1.4 -1 2.8 0 t2.8 0 t1.4 0',
  // Return Ticket: a suitcase with travel labels.
  'M-11 -4 H11 V11 H-11 Z M-4 -4 V-8 H4 V-4 M-11 3 H11 M-8 -4 V11 M8 -4 V11 M-6 -2 L-2 -3 L-1 1 L-5 2 Z M2 5 L7 4 L7.6 8 L2.6 9 Z M-9 11 V13 M9 11 V13',
  // Matinee: theatre curtains, opening.
  'M-13 -12 H13 M-13 -12 V13 M13 -12 V13 M-13 -10 Q-9 -8 -5 -10 Q-1 -8 3 -10 Q7 -8 11 -10 M-12 -10 Q-9 2 -4 6 Q-8 9 -10 13 M12 -10 Q9 2 4 6 Q8 9 10 13 M-9 -9 Q-7 0 -4 6 M9 -9 Q7 0 4 6 M-13 13 H13',
  // Night Train: a night train, its windows lit.
  `M-12 -2 H10 Q13 -2 13 2 V6 H-12 Z M-12 6 V8 M13 6 V8 M-10 1 H-6 V4 H-10 Z M-4 1 H0 V4 H-4 Z M2 1 H6 V4 H2 Z M8 1 H11 V4 H8 ${circle(1.6, -8, 9)} ${circle(1.6, -2, 9)} ${circle(1.6, 4, 9)} ${circle(1.6, 10, 9)} M-13 11 H13 M8 -11 A3 3 0 1 0 8 -6.6 A2.2 2.2 0 1 1 8 -11 Z M-9 -9 h0.01 M-2 -11 h0.01`,
  // Last Train Home: a station clock over the platform.
  `${circle(6, 0, -5)} ${circle(4.8, 0, -5)} M0 -5 V-8.4 M0 -5 L1.4 -8 M0 -13 V-11 M-2 -13 H2 M-13 6 H13 M-13 9 H13 M-11 6 V13 M11 6 V13 M-6 9 V13 M6 9 V13 M-2.6 12 H2.6`,
  // Pressed Rose: a rose pressed in an open book.
  `M0 -7 Q-6 -10 -12 -7 V9 Q-6 6 0 9 Q6 6 12 9 V-7 Q6 -10 0 -7 Z M0 -7 V9 ${bumps(6, 1.6, 3, 6, -2)} ${circle(1, 6, -2)} M6 1 Q6 4 5 6 ${leaf(5.6, 3.6, 2.6, 3.4, 1.2)} M-9 -3 H-3 M-9 0 H-3 M-9 3 H-4`,
  // Climbing Rose: roses climbing a trellis.
  `M-10 13 V-12 M0 13 V-12 M10 13 V-12 M-10 -6 H10 M-10 2 H10 M-10 10 H10 M-4 13 Q-8 6 -2 2 Q4 -2 -2 -8 Q-5 -11 -1 -13 ${bumps(6, 1.2, 2.6, -2, 2)} ${bumps(6, 1.2, 2.6, 2, -6)} ${bumps(6, 1, 2.2, -4, 9)} ${leaf(-1, 5, 0.3, 3, 1.2)} ${leaf(0, -3, -2.6, 3, 1.2)}`,
  // Rose Garden: an arch of roses over a bench.
  `M-10 13 V-2 Q-10 -12 0 -12 Q10 -12 10 -2 V13 M-8 13 V-2 Q-8 -10 0 -10 Q8 -10 8 -2 V13 ${bumps(6, 1, 2.4, -9, -4)} ${bumps(6, 1, 2.4, -4, -11)} ${bumps(6, 1, 2.4, 4, -11)} ${bumps(6, 1, 2.4, 9, -4)} M-5 6 H5 V8 H-5 Z M-4 8 V12 M4 8 V12 M-5 6 V2 H5 V6`,
  // Rose Window: a rose window and its tracery.
  `${circle(12)} ${circle(4)} ${Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return `M${at(4, a)} L${at(12, a)} ${circle(2.6, ...(at(8, a + Math.PI / 8).split(' ').map(Number) as [number, number]))}` }).join(' ')}`,
  // After the Rain: washing drying on the line after the rain.
  `M-13 -6 Q0 -2 13 -6 M-11 -5.4 V3 H-5 V-4.4 M-3 -4 L-3.4 5 L1 5.6 L1.4 -3.6 M4 -3.6 V-1 H6 V2 H8 V-1 H10 V-4.4 ${circle(2.6, 10, -11)} M-13 12 H13 M-8 12 q1 -2 2 0 M4 12 q1 -2 2 0`,
  // Double Rainbow: two rainbows over the hills and the lake.
  `M-12 2 A12 12 0 0 1 12 2 M-9.6 2 A9.6 9.6 0 0 1 9.6 2 M-12.4 -4.6 A13 10 0 0 1 12.4 -4.6 M-13 4 Q-8 -1 -3 4 Q2 0 7 4 Q10 2 13 4 M-13 4 H13 M-10 7.4 H-4 M0 7.4 H8 M-6 10.4 H4 M-6 4 V1 ${circle(1.6, -6, -0.6)}`,
  // Sun Shower: a fox under a sun shower.
  `${circle(3, 7, -9)} ${burst(8, 4.4, 6.2, 7, -9, false)} M-12 -12 L-13 -9 M-7 -10 L-8 -7 M-2 -12 L-3 -9 M-10 -4 L-11 -1 M-4 -5 L-5 -2 M-9 12 Q-10 6 -5 4 L-3 0 L-1.4 2.6 L0.4 0 L1 4 Q4 6 6 10 Q10 8 12 11 Q9 13.6 4 12 H-9 Z M-1.4 3.6 h0.01`,
  // End of the Rainbow: a pot of gold.
  'M-9 -1 H9 Q9 11 0 11 Q-9 11 -9 -1 Z M-10 -1 H10 V-3 H-10 Z M-8 -3 Q-6 -7 -3 -5 Q0 -9 3 -5 Q6 -7 8 -3 M-5 -6 a1.4 1 0 1 0 0.01 0 M1 -7.4 a1.4 1 0 1 0 0.01 0 M-12 -13 A16 16 0 0 1 -6 -5 M-9 -13 A13 13 0 0 1 -4 -6 M-4 11 L-5 13 M4 11 L5 13',
  // Reading Chair: a kettle on the hob.
  'M-9 10 Q-10 -1 -4 -3 H4 Q10 -1 9 10 Z M-4 -3 Q-4 -7 0 -7 Q4 -7 4 -3 M0 -7 V-8.6 M-1.4 -9 H1.4 M9 3 Q12.6 1 13 -4 L11 -3 M-9 6 Q-13 6 -12 1 Q-11.6 -1 -9 -1 M-12 10 H12 M-10 12 H10 M12 -8 q1.4 -2 0 -4 M9.6 -9 q1.4 -2 0 -4',
  // Fireside: a fire in the grate.
  'M-12 13 V-6 H12 V13 M-13 -6 H13 V-9 H-13 Z M-8 13 V-2 H8 V13 M-6 13 H6 M-4 10 Q-6 6 -3 3 Q-2 6 0 4 Q0 0 3 -1 Q2 3 4 5 Q6 8 4 10 Z M-1 10 Q-2 8 0 7 Q1 8.4 1 10',
  // Wingback: a wingback chair.
  'M-6 -2 V-10 Q-6 -13 0 -13 Q6 -13 6 -10 V-2 M-6 -8 Q-11 -8 -11 -3 V4 Q-11 6 -9 6 M6 -8 Q11 -8 11 -3 V4 Q11 6 9 6 M-9 6 V-1 Q-9 -3 -6 -2 H6 Q9 -3 9 -1 V6 M-9 6 H9 V9 H-9 Z M-8 9 L-9 13 M8 9 L9 13 M-6 2 H6',
  // Author’s Chair: a lectern with a book and a microphone.
  'M-7 -2 L7 -2 L5 2 H-5 Z M-1.6 2 V12 M1.6 2 V12 M-5 12 H5 M-6 -2 Q-3 -5 0 -3 Q3 -5 6 -2 M0 -3 V-2 M7 -2 L10 -9 M9 -11 a1.6 2.2 20 1 0 2.6 1 a1.6 2.2 20 1 0 -2.6 -1 M-13 12.6 H13',
  // School Pen: a pencil case, unzipped.
  `M-12 -2 Q-12 -6 -8 -6 H8 Q12 -6 12 -2 V7 Q12 11 8 11 H-8 Q-12 11 -12 7 Z M-12 -2 H12 ${[-10, -7, -4, -1, 2, 5, 8].map((x) => `M${x} -2.6 V-1.4`).join(' ')} M12 -2 L13.6 0 ${bar(-9, -4, 3, -12, 1.8)} ${bar(-4, -4, 9, -10, 2)} M3.4 -12.4 L4.4 -13.6`,
  // Borrowed Pen: a pen on a chain at the counter.
  `M-13 4 H13 M-13 7 H13 M-6 4 V1 H0 V4 M-3 1 V-2 ${[[-1, -3], [1, -4.4], [3, -5.6], [5, -6.6]].map(([x, y]) => circle(0.6, x, y)).join(' ')} ${bar(6, -7, 12, 2, 1.8)} M11.6 1.6 L12.6 3.6`,
  // Gold-Nibbed Pen: a pen in a gift box with a bow.
  `M-11 -2 H11 V12 H-11 Z M-12 -5 H12 V-2 H-12 Z M0 -5 V12 M0 -5 Q-6 -12 -7 -7 Q-6 -5 0 -5 M0 -5 Q6 -12 7 -7 Q6 -5 0 -5 ${bar(-9, 9, 9, 1, 1.6)} M8.8 1.2 L10.6 0.2`,
  // Signature Pen: a signature on the title page.
  'M-9 -12 H9 V12 H-9 Z M-5 -8 H5 M-3 -5.6 H3 M-7 4 Q-6 0 -4 3 Q-3 6 -1 2 Q0 -1 1 3 Q2 6 4 2 Q5 0 7 2 M-7 7 H7',
  // Delivered, a keepsake's: an envelope's face, a stamp in its corner with the postmark's waves across it, and the address.
  'M-12.5 -8.5 H12.5 V8.5 H-12.5 Z M5.5 -6 H10 V-0.5 H5.5 Z M-4 -5 q1.5 -1.4 3 0 t3 0 t3 0 t3 0 M-4 -2 q1.5 -1.4 3 0 t3 0 t3 0 t3 0 M-8.5 2.5 H4 M-8.5 5.5 H1',
]

/**
 * How far each of the drawings that sat off its stamp's middle is moved onto
 * it: 170 of those from 127 on (the five series' and the first 300's own),
 * as StampArt.browser.test measured them. A drawing added is drawn about its
 * own middle instead.
 */
const CENTRED: [number, number, number][] = [
  [135, 0.25, -1.5], [141, 1.25, -0.41], [143, -1, 0.25], [144, 0, -1.75], [145, 0, 1], [147, 1, 0], [153, 0, 2.5], [154, -0.25, -1.25], [155, 0.02, 1.32],
  [158, 0.86, -1.4], [159, 0.5, 2.35], [160, -0.77, 2.25], [161, 0.88, 0.57], [163, -1.4, 0.5], [165, 0, -1.74], [166, -3.25, -1], [167, 2, -3.5], [169, 0, 1],
  [172, -1.25, 0], [177, 0, 2], [178, -1, -1.25], [179, 0.5, 1.4], [180, -1.81, 0], [182, 0, -0.85], [183, 1, -0.5], [184, -0.1, 1.8], [187, -4.8, 1.23], [188, 1, 1.28],
  [190, 1.25, -0.61], [191, -1.31, -0.56], [192, 1.25, 1], [197, -0.5, 1], [200, 0.21, -1.43], [202, 1, -0.38], [203, 1, 2.5], [204, 0, -1], [205, -0.1, -1.7],
  [206, 0.45, -1.88], [207, -0.88, 0.75], [209, 0, -1.5], [210, -1.07, -0.14], [211, -0.57, 2.2], [214, 1, 0], [215, 0, 1.73], [219, 0.24, -1], [223, 1, 0.25],
  [225, 0.33, 1], [230, 0, -2.8], [232, 0, -1.2], [235, -1, -0.5], [239, 0, -1], [242, -2.73, -0.5], [243, -2, -0.44], [244, -1, 0], [245, 0, 1.7], [248, 0, 1],
  [249, -2.19, -0.5], [250, 0, 1.3], [251, 0, -2.25], [253, 0, 1.26], [254, 1, 0], [256, 0, -3.25], [258, 0.8, 0.25], [259, -0.5, 1], [265, 0, 1.17], [268, -1.5, -0.5],
  [269, 1, 1], [271, 1, -1.34], [275, 0, -1.75], [276, 0, -0.8], [279, 0, -1.38], [284, -1.6, -0.5], [285, -2.99, 0.37], [286, 0.03, -3.3], [288, 0, -1.3], [290, 0, 4],
  [293, 1, -0.25], [295, 0.23, -1.27], [297, 0, -1], [300, 0, 1.9], [301, 0, -1], [307, 4.31, 2.57], [309, 0, -1.5], [311, 0, -4.5], [315, -3, -0.5], [317, 0.03, 0.9],
  [318, 0, 2.9], [322, 0.5, -1.15], [323, 1, 0.8], [324, 0, 0.8], [326, 0.25, -1.9], [327, 1, -0.5], [328, 0, -3.11], [329, 0, 1], [333, 0, 4.76], [336, 0, -1.3],
  [339, 0, -2], [341, 0, -3.1], [342, 0, -3], [343, 0.66, -1.5], [348, 0.5, 2.5], [349, 2, -0.5], [351, 0.5, -2], [352, 0.95, 0], [354, 0, -1.1], [355, 1.73, 0.62],
  [357, 0, -1.1], [358, -2.09, -2.76], [359, 0.2, -1.05], [361, 0, 1], [362, 0, 3.73], [364, 0, -1], [365, 0.5, -1.72], [366, 1, 0.15], [367, -1.33, -0.2], [368, 0, -2.89],
  [369, 0, -0.8], [370, 0, -1.24], [371, 0, -2.75], [374, 0.7, -6.1], [377, 0, -1.8], [379, 1, 1.5], [381, 0, -1.17], [382, 0, -3.8], [383, 0, -0.8], [384, 0, 1.04],
  [385, 0.16, 3.43], [386, -0.1, 2.45], [388, 0, -1.75], [391, 0, -3], [392, 0, -2.58], [393, 0, 1.5], [396, -2.62, 0.41], [397, 0, 1.9], [398, -0.56, -1], [400, -0.5, 1],
  [401, 0, -1.64], [402, 0.44, -5.02], [405, -3, 0], [406, 0, -3], [408, 0, 1.5], [409, 0, -1], [410, 0, -1.2], [411, 0, 1.2], [413, -1, -0.4], [416, -1.45, -0.02],
  [417, 0, 1.3], [421, -0.2, -2], [422, 0, 5.8], [423, 1.2, -1], [426, 0, -1.3], [427, 1.37, 0.5], [431, -0.5, 1.5], [432, -0.5, 1.5], [435, -1.3, 1.2], [436, -0.5, -1.2],
  [437, -1, -1], [438, -0.38, 1.2], [441, 0, 1.15], [443, 0, -1], [445, -1.15, 1.54], [448, -1.72, 1.62], [452, 0, -1], [454, 0, -2.5], [462, 0, 0.8], [464, -0.1, 1.3],
  [465, 1, 0], [467, 0, -2], [470, -0.8, 1.3], [472, 0, -1.46],
]
for (const [motif, dx, dy] of CENTRED) DRAWN[motif] = moved(DRAWN[motif], dx, dy)

/** A drawing moved by (dx, dy): each point it goes to, its relative steps (lowercase) as they are. */
function moved(d: string, dx: number, dy: number): string {
  // Which of each group of a command's numbers are an x and which a y.
  const roles: Record<string, string> = { M: 'xy', L: 'xy', T: 'xy', H: 'x', V: 'y', C: 'xyxyxy', S: 'xyxy', Q: 'xyxy', A: '-----xy', Z: '' }
  const parts = d.match(/[a-zA-Z]|-?(?:\d*\.\d+|\d+\.?\d*)(?:e-?\d+)?/g) ?? []
  const out: string[] = []
  for (let i = 0; i < parts.length; ) {
    const k = parts[i++]
    const nums: number[] = []
    while (i < parts.length && !/[a-zA-Z]/.test(parts[i])) nums.push(Number(parts[i++]))
    // A path's first move is where it starts, even written lowercase; its other numbers are steps.
    const role = (j: number) => (k === 'm' && out.length === 0 ? (j < 2 ? 'xy'[j] : '') : (roles[k] ?? '').charAt(j % Math.max(1, (roles[k] ?? '').length)))
    out.push(k + nums.map((v, j) => (role(j) === 'x' ? n(v + dx) : role(j) === 'y' ? n(v + dy) : String(v))).join(' '))
  }
  return out.join(' ')
}

/** A number as a path has it. */
function n(value: number): string {
  return value.toFixed(2)
}

/** A point `r` from (cx, cy) at `angle` radians, as a path's numbers. */
function at(r: number, angle: number, cx = 0, cy = 0): string {
  return `${n(cx + r * Math.cos(angle))} ${n(cy + r * Math.sin(angle))}`
}

/** A leaf, petal or feather from (x, y), `length` long toward `angle`, its sides bowed out `width`. */
function leaf(x: number, y: number, angle: number, length: number, width = 2.2): string {
  const [ux, uy] = [Math.cos(angle), Math.sin(angle)]
  const [mx, my] = [x + (ux * length) / 2, y + (uy * length) / 2]
  return `M${n(x)} ${n(y)} Q${n(mx - uy * width)} ${n(my + ux * width)} ${n(x + ux * length)} ${n(y + uy * length)} Q${n(mx + uy * width)} ${n(my - ux * width)} ${n(x)} ${n(y)}`
}

/** A ring of `count` bumps round (cx, cy), dipping to `r` between them: a wax seal's edge, or a flower's petals. */
function bumps(count: number, r: number, peak: number, cx = 0, cy = 0): string {
  const turn = (i: number) => (i / count) * Math.PI * 2 - Math.PI / 2
  const edge = Array.from({ length: count }, (_, i) => `Q${at(peak, turn(i + 0.5), cx, cy)} ${at(r, turn(i + 1), cx, cy)}`).join(' ')
  return `M${at(r, turn(0), cx, cy)} ${edge} Z`
}

/** A star of `points`, its tips `outer` from (cx, cy) and its notches `inner`, one tip up. */
function star(points: number, outer: number, inner: number, cx = 0, cy = 0): string {
  const corners = Array.from({ length: points * 2 }, (_, i) => at(i % 2 ? inner : outer, (i / points) * Math.PI - Math.PI / 2, cx, cy))
  return `M${corners.join(' L')} Z`
}

/** A firework's burst: `count` rays from `r0` to `r1` round (cx, cy), with a spark past each. */
function burst(count: number, r0: number, r1: number, cx: number, cy: number, sparks = true): string {
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2
    return `M${at(r0, angle, cx, cy)} L${at(r1, angle, cx, cy)}${sparks ? ` M${at(r1 + 1.8, angle, cx, cy)} h0.01` : ''}`
  }).join(' ')
}

/** A circle, as a path. */
function circle(r: number, cx = 0, cy = 0): string {
  return `M${n(cx + r)} ${n(cy)} a${r} ${r} 0 1 1 ${-2 * r} 0 a${r} ${r} 0 1 1 ${2 * r} 0`
}

/** A bar from (x0, y0) to (x1, y1), `width` across: a rectangle turned along it. */
function bar(x0: number, y0: number, x1: number, y1: number, width: number): string {
  const length = Math.hypot(x1 - x0, y1 - y0)
  const [px, py] = [(-(y1 - y0) / length) * (width / 2), ((x1 - x0) / length) * (width / 2)]
  return `M${n(x0 + px)} ${n(y0 + py)} L${n(x1 + px)} ${n(y1 + py)} L${n(x1 - px)} ${n(y1 - py)} L${n(x0 - px)} ${n(y0 - py)} Z`
}

/** A four-pointed sparkle at (x, y). */
function sparkle(x: number, y: number, r = 1.6): string {
  const [long, short] = [r * 1.4, r * 0.35]
  return `M${n(x)} ${n(y - long)} L${n(x + short)} ${n(y - short)} L${n(x + long)} ${n(y)} L${n(x + short)} ${n(y + short)} L${n(x)} ${n(y + long)} L${n(x - short)} ${n(y + short)} L${n(x - long)} ${n(y)} L${n(x - short)} ${n(y - short)} Z`
}

/** A pair of scissors, open: two finger loops, and the blades, each a long leaf, crossing at the pivot. */
function scissors(): string {
  const blade = (x0: number, y0: number, x1: number, y1: number) => leaf(x0, y0, Math.atan2(y1 - y0, x1 - x0), Math.hypot(x1 - x0, y1 - y0), 1.9)
  return `${circle(3.3, -5.6, 8.6)} ${circle(3.3, 5.6, 8.6)} ${blade(-3.6, 6, 5.2, -13)} ${blade(3.6, 6, -5.2, -13)} ${circle(0.7, 0, -0.9)}`
}

/** A telescope on a tripod: its tube in three, wider to the lens, the legs, and the star it's pointed at. */
function telescope(): string {
  return `${bar(-1.5, -4.5, 10.5, -10.5, 6)} ${bar(-10, -0.3, -1.5, -4.5, 4)} ${bar(-12.6, 1, -10, -0.3, 2.6)} M10.5 -10.5 L12 -7.5 M10.5 -10.5 L9 -13.5 M-0.5 -2 L-7 13 M-0.5 -2 L0.5 13 M-0.5 -2 L7 13 ${sparkle(11.5, 3, 1.4)}`
}

/** A blossom branch: three five-petalled flowers, open, along it and a twig, with two leaves. */
function blossom(): string {
  const flower = (cx: number, cy: number, r: number) => `${bumps(5, r * 0.36, r, cx, cy)} M${n(cx)} ${n(cy)} h0.01`
  return `M-12.5 12.5 Q-7 7 -2.8 3.4 M5.6 -4.2 Q7 -5.6 8 -7 M-6 5.2 Q-7.4 0 -7.8 -4 ${flower(-8, -7.6, 3.8)} ${flower(1.6, 0.4, 4.4)} ${flower(9.8, -9.8, 3.4)} ${leaf(-9.5, 9.6, -Math.PI * 0.8, 4.8, 1.7)} ${leaf(5.4, 5.6, Math.PI * 0.15, 5, 1.7)}`
}

/** A weathervane: a cockerel standing on the arrow, the pole, and the cross of its arms with a ball at each end. */
function weathervane(): string {
  const cockerel = `${circle(1.6, -3, -9.8)} M-4.6 -10 L-6.4 -9.4 L-4.5 -9 M-3.8 -11.3 Q-3.6 -12.9 -2.6 -12 Q-2 -13.2 -1.3 -11.5 M-2 -4 Q-4.2 -6 -3.6 -8.3 M-1.6 -8.7 Q1 -7.4 3.5 -8 Q5 -12 7.2 -12.5 Q7.6 -8 5 -4.2 H-2 M0.4 -4.2 V-3 M3 -4.2 V-3`
  return `${cockerel} M-12 -3 H12 M12 -3 L8.6 -5.6 M12 -3 L8.6 -0.4 M-12 -3 L-9.6 -5.8 M-12 -3 L-9.6 -0.2 M-10 -3 L-7.6 -5.8 M-10 -3 L-7.6 -0.2 M0 -3 V13 M-6 6 H6 ${circle(1, -7, 6)} ${circle(1, 7, 6)} M-3 13 H3`
}

/** A starfish: five arms, a row of bumps along each, and its middle. */
function starfish(): string {
  const arms = Array.from({ length: 5 }, (_, i) => (i / 5) * Math.PI * 2 - Math.PI / 2)
  const bumpsAlong = arms.flatMap((angle) => [3.6, 6.4, 9].map((r) => `M${at(r, angle, 0, 1)} h0.01`)).join(' ')
  return `${star(5, 12.6, 5.4, 0, 1)} ${bumpsAlong} ${circle(1.6, 0, 1)}`
}

/** A crab: its shell, eyes on their stalks, two claws raised, and three legs a side. */
function crab(): string {
  const side = (s: number) =>
    `M${-6.6 * s} -1 Q${-10 * s} -2.6 ${-10.4 * s} -6.6 M${-10.4 * s} -6.6 Q${-13.6 * s} -8.6 ${-12.2 * s} -12.6 L${-10.6 * s} -9.8 L${-8.4 * s} -12.4 Q${-7.6 * s} -8.6 ${-10.4 * s} -6.6 Z M${-6.6 * s} 2 L${-11 * s} 1 L${-13 * s} 4.2 M${-6.2 * s} 4 L${-10 * s} 5.2 L${-11.4 * s} 8.6 M${-4.6 * s} 5.6 L${-7 * s} 8.2 L${-7.4 * s} 11.6`
  return `M-7 2 Q-7 -4 0 -4 Q7 -4 7 2 Q7 6.2 0 6.2 Q-7 6.2 -7 2 Z M-2 -4 V-7 M2 -4 V-7 ${circle(0.9, -2, -7.9)} ${circle(0.9, 2, -7.9)} ${side(1)} ${side(-1)} M-2.5 1.5 Q0 3 2.5 1.5`
}

/** A constellation: seven stars, the lines between them, and two faint ones besides. */
function constellation(): string {
  const stars: [number, number][] = [
    [-12, -6],
    [-7, -8.5],
    [-2, -6],
    [2.5, -2.5],
    [3, 5],
    [10.5, 6],
    [11.5, -1.5],
  ]
  const line = `M${stars.map(([x, y]) => `${x} ${y}`).join(' L')} L2.5 -2.5`
  return `${line} ${stars.map(([x, y], i) => star(4, i % 3 ? 1.8 : 2.4, 0.7, x, y)).join(' ')} M-8 6 h0.01 M6 -11 h0.01 M-3 11 h0.01`
}

/** A tree in its four seasons: a crown in quarters, blossom, leaves, a gold leaf falling and bare twigs, on its trunk. */
function fourSeasons(): string {
  const crown = `${circle(9.5, 0, -3.5)} M0 -13 V6 M-9.5 -3.5 H9.5`
  const blossom = `${circle(1.1, -5.5, -8.5)} ${circle(1.1, -2.6, -6)} ${circle(1.1, -6.2, -5.2)}`
  const leaves = `${leaf(2.4, -5.4, -0.9, 4.4, 1.6)} ${leaf(4.8, -6.2, -0.2, 4, 1.4)}`
  const bare = `M2 -1.6 L6.5 1.6 M4.6 0.2 L5.4 -1.6 M3.2 -0.6 L3.2 2`
  const gold = `M-6 -1.5 h0.01 M-3.6 0.6 h0.01 ${leaf(-11.5, 8.5, -0.7, 3.8, 1.5)}`
  return `${crown} ${blossom} ${leaves} ${bare} ${gold} M-1.5 13 V6 M1.5 13 V6 M-5 13 H5`
}

/** The sun and the moon as one: a disc, rays round its left half, a crescent cut into its right, two stars, and an eye each. */
function sunAndMoon(): string {
  const rays = Array.from({ length: 7 }, (_, i) => {
    const angle = Math.PI / 2 + ((i + 0.5) / 7) * Math.PI
    return `M${at(8.4, angle)} L${at(12.4, angle)}`
  }).join(' ')
  return `${circle(6.6)} M0 -6.6 A4.6 6.6 0 0 0 0 6.6 ${rays} ${star(4, 2.2, 0.7, 10, -8.5)} ${star(4, 1.6, 0.55, 11.5, 5.5)} M-3.4 -1.2 h0.01 M2.4 -1.6 h0.01 M-4.4 2.2 Q-3.2 3.2 -2 2.2`
}

/** A lifebuoy: the ring, four bands across it, and the rope looped between them. */
function lifebuoy(): string {
  const turns = [0.25, 0.75, 1.25, 1.75].map((t) => t * Math.PI)
  const bands = turns.map((a) => `M${at(5.6, a - 0.28)} L${at(11, a - 0.2)} M${at(5.6, a + 0.28)} L${at(11, a + 0.2)}`).join(' ')
  const rope = turns.map((a) => `M${at(11, a + 0.2)} Q${at(13.8, a + Math.PI / 4)} ${at(11, a + Math.PI / 2 - 0.2)}`).join(' ')
  return `${circle(11)} ${circle(5.6)} ${bands} ${rope}`
}

/** A mermaid's tail: up out of the waves, scaled, its fluke spread, with sparkles and a splash. */
function mermaidTail(): string {
  const scales = [
    [-3.2, 5.6],
    [-0.6, 5.6],
    [-2.6, 2.4],
    [0, 2.4],
    [-1.4, -0.8],
    [1.2, -0.8],
  ]
    .map(([x, y]) => `M${x} ${y} q1.3 1.4 2.6 0`)
    .join(' ')
  return `M-4.5 9 Q-6.5 2 -2.5 -3.5 Q0.5 -7.2 3.6 -8.4 M4 9 Q2 3 4.5 -1.5 Q6.2 -4.6 6.6 -7.6 M3.6 -8.4 Q-0.4 -11.6 -3.6 -13.6 Q1.8 -14 5 -10.6 Q7 -14 12.2 -13.4 Q9.2 -11 6.6 -7.6 ${scales} M-13 10 q2 -2 4 0 t4 0 t4 0 t4 0 t4 0 t4 0 M-8 6 h0.01 M8.5 5.5 h0.01 ${sparkle(-9.5, -7, 1.8)} ${sparkle(11, -2.5, 1.4)}`
}

/** An orrery: a brass sun on its stand, two orbits about it, a planet on each and a ringed one, on their arms. */
function orrery(): string {
  const on = (rx: number, ry: number, t: number): [number, number] => [rx * Math.cos(t), -4 + ry * Math.sin(t)]
  const [ax, ay] = on(12, 6, -0.5)
  const [bx, by] = on(7.5, 3.8, 2.3)
  const [cx, cy] = on(12, 6, 2.7)
  return `M-12 -4 A12 6 0 1 0 12 -4 A12 6 0 1 0 -12 -4 M-7.5 -4 A7.5 3.8 0 1 0 7.5 -4 A7.5 3.8 0 1 0 -7.5 -4 ${circle(2.8, 0, -4)} M0 -1.2 V9.5 M-3 9.5 H3 L4.5 13 H-4.5 Z M0 -4 L${n(ax)} ${n(ay)} M0 -4 L${n(bx)} ${n(by)} M0 -4 L${n(cx)} ${n(cy)} ${circle(2, ax, ay)} ${circle(1.5, bx, by)} ${circle(1.7, cx, cy)} M${n(cx - 3.4)} ${n(cy + 1)} L${n(cx + 3.4)} ${n(cy - 1)} M0 -8.4 V-10.2 M-3.4 -7 L-4.6 -8.2 M3.4 -7 L4.6 -8.2`
}

/** A whale made of stars: a constellation in a whale's shape, flukes and all, an eye, and its spout in stars. */
function starWhale(): string {
  const body: [number, number][] = [
    [-8, 0.5],
    [-3, -5.5],
    [4, -6.5],
    [10, -3.5],
    [12, 1.5],
    [8, 5.5],
    [0, 6.5],
    [-6, 3.5],
  ]
  const flukes = 'M-8 0.5 L-13 -5 L-10.5 1.2 L-13 6.5 L-8 0.5'
  const outline = `M${body.map(([x, y]) => `${x} ${y}`).join(' L')} Z`
  const stars = [...body, [-13, -5] as [number, number], [-13, 6.5] as [number, number]].map(([x, y], i) => star(4, i % 2 ? 1.6 : 2.2, 0.6, x, y)).join(' ')
  return `${outline} ${flukes} ${stars} M6 -1.5 h0.01 ${sparkle(8, -10, 1.3)} ${sparkle(11.5, -12, 1)} M5 -12 h0.01`
}

/** A griffin: an eagle's head with its hooked beak and ear tufts, a wing raised behind, the lion's body, a leg and its tail. */
function griffin(): string {
  const head = 'M-6 -8.5 Q-10.5 -9 -11 -5 Q-10 -6.5 -8 -5.5 L-6 -5.5 M-6 -8.5 Q-4 -12 0 -11.5 Q3 -11 4 -8 M0 -11.5 L1 -14 L2.4 -11.2 M2.4 -11.2 L4.4 -13 L4 -9.6 M-3.4 -8.6 h0.01'
  const chest = 'M-6 -5.5 Q-4.8 -1 -6 3 Q-7 8 -4.5 13 H-1.5 Q-1 9 2 7.5 M4 -8 Q5 -3 3 1 M-5.4 -3 L-4 -2.4 M-5.5 0 L-4.1 0.6'
  const wing = 'M3 0 Q7 -6 13 -11.5 Q12 -7.5 13.2 -5.5 Q10 -5 11.6 -1.5 Q8 -1.5 9.2 2 Q6 1.2 3 3 M4.4 -1.2 L11 -8.8 M5.2 0.8 L10.6 -3.4'
  const body = 'M3 3 Q8 4 10 8.5 L11 13 M8 13 L7.4 9.6 M10 8.5 Q14 8 13.2 4 Q12.8 2.4 13.8 1.8'
  return `${head} ${chest} ${wing} ${body}`
}

/** A cherry blossom: five petals, a notch in each tip, and its stamens about the middle. */
function cherryBlossom(): string {
  const turn = (i: number) => (i / 5) * Math.PI * 2 - Math.PI / 2
  const notches = Array.from({ length: 5 }, (_, i) => `M${at(12.4, turn(i + 0.5) - 0.09)} L${at(10.6, turn(i + 0.5))} L${at(12.4, turn(i + 0.5) + 0.09)}`).join(' ')
  const stamens = Array.from({ length: 5 }, (_, i) => `M${at(2, turn(i))} L${at(5.4, turn(i))} M${at(6.2, turn(i))} h0.01`).join(' ')
  return `${bumps(5, 4.4, 12.8)} ${notches} ${circle(2)} ${stamens}`
}

/** Frost on a window: its frame and bar, and a fern of ice across the pane, frond by frond. */
function frostFern(): string {
  const point = (t: number): [number, number] => [-9 + 18 * t - 3 * t * (1 - t), 9 - 18 * t - 6 * t * (1 - t)]
  const fronds = [0.15, 0.3, 0.45, 0.6, 0.75, 0.88]
    .map((t) => {
      const [x, y] = point(t)
      const length = 4.4 * (1 - t * 0.55)
      return `M${n(x)} ${n(y)} L${n(x - length * 0.9)} ${n(y - length * 0.5)} M${n(x)} ${n(y)} L${n(x + length * 0.45)} ${n(y + length * 0.9)}`
    })
    .join(' ')
  const stem = `M${point(0).map(n).join(' ')} ${[0.25, 0.5, 0.75, 1].map((t) => `L${point(t).map(n).join(' ')}`).join(' ')}`
  return `M-12 -12 H12 V12 H-12 Z M-12 -12 V12 ${stem} ${fronds} M5 6 L8 8 M6.5 4.5 L9.5 6.5 M8 9.5 h0.01`
}

/** Rain on a window: its frame and bars, the drops, and the trails behind them. */
function raindrops(): string {
  const drop = (x: number, y: number, trail: number) => `M${x} ${y - 2} Q${x + 1.6} ${y + 0.6} ${x} ${y + 1.4} Q${x - 1.6} ${y + 0.6} ${x} ${y - 2} Z M${x} ${y - 2.4} V${y - 2.4 - trail}`
  return `M-12 -12 H12 V12 H-12 Z M0 -12 V12 M-12 0 H12 ${drop(-7, -4, 3)} ${drop(-4, 7, 4)} ${drop(5, -6, 2)} ${drop(7.5, 6, 5)} ${drop(-8, 8.5, 1)} M3 3 h0.01 M-3 -8 h0.01`
}

/** A brittle star: a small disc, and five long arms curling the same way. */
function brittleStar(): string {
  const arms = Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2
    return `M${at(3, a)} Q${at(9, a - 0.35)} ${at(12.6, a + 0.35)}`
  }).join(' ')
  return `${circle(3)} ${bumps(5, 1.2, 2.2)} ${arms}`
}

/** A shoal: seven small fish on a curve, all facing the same way. */
function shoal(): string {
  const fish = (x: number, y: number, s: number) =>
    `M${n(x + 3 * s)} ${n(y)} Q${n(x)} ${n(y - 1.8 * s)} ${n(x - 3 * s)} ${n(y)} Q${n(x)} ${n(y + 1.8 * s)} ${n(x + 3 * s)} ${n(y)} Z M${n(x - 3 * s)} ${n(y)} L${n(x - 4.6 * s)} ${n(y - 1.4 * s)} V${n(y + 1.4 * s)} Z M${n(x + 1.6 * s)} ${n(y - 0.3 * s)} h0.01`
  return [
    [-7, -9, 1],
    [1, -10, 1.1],
    [8.5, -6.5, 1],
    [-3, -3, 1.2],
    [5, 0, 1],
    [-8, 4, 1],
    [1, 6, 1.1],
    [8, 9.5, 0.9],
  ]
    .map(([x, y, s]) => fish(x, y, s))
    .join(' ')
}

/** Orion: his shoulders, his belt of three, his feet and his sword, in stars, and the lines between. */
function orion(): string {
  const stars: [number, number, number][] = [
    [-6, -11, 2.4],
    [6, -10, 2],
    [-2.4, 0.4, 1.5],
    [0, -0.2, 1.5],
    [2.4, -0.8, 1.5],
    [-7, 11, 2.2],
    [7, 10, 2],
  ]
  return `M-6 -11 L-2.4 0.4 L0 -0.2 L2.4 -0.8 L6 -10 M-2.4 0.4 L-7 11 M2.4 -0.8 L7 10 M-6 -11 L6 -10 M0 1.6 V6 ${stars.map(([x, y, r]) => star(4, r, r * 0.36, x, y)).join(' ')} M-11 -4 h0.01 M11 3 h0.01 M0 -13 h0.01`
}

/** Meteors: many at once, each a streak and its bright head, over a hill with two firs. */
function meteors(): string {
  const streaks = [
    [-10, -12, -4, -6],
    [-2, -13, 4, -7],
    [6, -11, 11, -6],
    [-12, -4, -7, 1],
    [1, -4, 6, 1],
  ]
    .map(([x0, y0, x1, y1]) => `M${x0} ${y0} L${x1} ${y1} ${circle(0.9, x1, y1)}`)
    .join(' ')
  return `${streaks} M-13 12 Q-4 4 13 10 M5 8.6 L7 4 L9 8.4 M8.6 8.8 L10.4 5.4 L12 9.4`
}

/** A star wheel: its disc, an oval window on the sky with stars in it, and the days round its rim. */
function starWheel(): string {
  const ticks = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2
    return `M${at(11, a)} L${at(i % 6 ? 12.2 : 13.2, a)}`
  }).join(' ')
  return `${circle(11)} M-7.5 -1 A7.5 5.4 0 1 0 7.5 -1 A7.5 5.4 0 1 0 -7.5 -1 ${ticks} ${star(4, 1.8, 0.6, -3, -2)} ${star(4, 1.4, 0.5, 3, 0.5)} M0 -4 h0.01 M4.4 -3 h0.01 M-4 2 h0.01 M0 6.5 h0.01`
}

/** Sky lanterns, let go: four at their heights, each lit within. */
function skyLanterns(): string {
  const lantern = (x: number, y: number, s: number) =>
    `M${n(x - 2 * s)} ${n(y + 3 * s)} H${n(x + 2 * s)} L${n(x + 2.6 * s)} ${n(y - 3 * s)} Q${n(x)} ${n(y - 4.4 * s)} ${n(x - 2.6 * s)} ${n(y - 3 * s)} Z M${n(x)} ${n(y + 1.6 * s)} V${n(y + 0.6 * s)} M${n(x)} ${n(y + 4.4 * s)} h0.01`
  return `${lantern(-6.5, 5, 1.2)} ${lantern(5, -2, 1.3)} ${lantern(-2.5, -9.6, 0.9)} ${lantern(9.5, 8.6, 0.8)} M-12 -12 h0.01 M12 -12 h0.01`
}

/** A fairy ring: toadstools round in a ring, the far ones smaller, and sparkles inside it. */
function fairyRing(): string {
  const toadstool = (x: number, y: number, s: number) => `M${n(x - 2.6 * s)} ${n(y - 1.6 * s)} Q${n(x)} ${n(y - 5.4 * s)} ${n(x + 2.6 * s)} ${n(y - 1.6 * s)} Z M${n(x - 0.9 * s)} ${n(y - 1.6 * s)} V${n(y)} H${n(x + 0.9 * s)} V${n(y - 1.6 * s)}`
  const ring = Array.from({ length: 7 }, (_, i) => {
    const a = (i / 7) * Math.PI * 2 + Math.PI / 2
    const [x, y] = [10 * Math.cos(a), 4 + 4.4 * Math.sin(a)]
    return toadstool(x, y, 0.75 + 0.35 * ((Math.sin(a) + 1) / 2))
  }).join(' ')
  return `${ring} ${sparkle(0, -4, 1.8)} ${sparkle(-4, 1, 1.1)} ${sparkle(4.5, 0, 1.1)} M0 -11 h0.01`
}

/** A drawing's commands, each a letter and its points, for `place`. */
type Cmd = [string, ...number[]]

/** A point of a drawing moved to (dx, dy), scaled by `s` and turned by `turn` radians about its own middle. */
function pt(x: number, y: number, dx = 0, dy = 0, s = 1, turn = 0): [number, number] {
  return [dx + s * (x * Math.cos(turn) - y * Math.sin(turn)), dy + s * (x * Math.sin(turn) + y * Math.cos(turn))]
}

/** A drawing of straight lines and curves, placed: moved, scaled and turned (pt). */
function place(cmds: Cmd[], dx = 0, dy = 0, s = 1, turn = 0): string {
  return cmds.map(([k, ...v]) => (k === 'Z' ? 'Z' : `${k}${Array.from({ length: v.length / 2 }, (_, i) => pt(v[2 * i], v[2 * i + 1], dx, dy, s, turn).map(n).join(' ')).join(' ')}`)).join(' ')
}

/** The nib, Nib's first drawing, to place: point down, its slit up to where the breather hole goes (0, -2). */
function nib(): Cmd[] {
  return [['M', 0, 13], ['L', -7, 0], ['Q', -7, -7, -4, -13], ['L', 4, -13], ['Q', 7, -7, 7, 0], ['Z'], ['M', 0, 13], ['L', 0, 1]]
}

/** A hot-air balloon at (x, y), `s` its size: the envelope and its seam, the ropes and the basket. */
function balloon(x: number, y: number, s: number): string {
  return place([['M', 0, -8], ['Q', -7, -8, -7, -1], ['Q', -7, 4, -2.4, 7], ['L', 2.4, 7], ['Q', 7, 4, 7, -1], ['Q', 7, -8, 0, -8], ['Z'], ['M', 0, -8], ['L', 0, 7], ['M', -2.4, 7], ['L', -2, 10], ['M', 2.4, 7], ['L', 2, 10], ['M', -2.4, 10], ['L', 2.4, 10], ['L', 2.4, 12.6], ['L', -2.4, 12.6], ['Z']], x, y, s)
}

/** A nautilus shell cut through: its spiral, and the walls of its chambers. */
function nautilus(): string {
  const r = (t: number) => 1.2 * Math.exp(0.18 * t)
  const end = Math.PI * 4.2
  const spiral = Array.from({ length: 61 }, (_, i) => at(r((i / 60) * end), (i / 60) * end + 1))
  const walls = Array.from({ length: 9 }, (_, i) => {
    const t = Math.PI * 2 + (i / 8) * (end - Math.PI * 2)
    return `M${at(r(t - Math.PI * 2), t + 1)} Q${at((r(t) + r(t - Math.PI * 2)) / 2 + 0.6, t + 1.15)} ${at(r(t), t + 1)}`
  }).join(' ')
  return `M${spiral.join(' L')} L${at(r(end - Math.PI * 2), end + 1)} ${walls}`
}

/** A snail at (x, y), `s` its size: its shell and the curl in it, its foot, and its two horns. */
function snail(x: number, y: number, s: number): string {
  const p = (px: number, py: number) => `${n(x + px * s)} ${n(y + py * s)}`
  return `${circle(3.4 * s, x, y)} M${p(0, 0)} Q${p(1.6, -0.4)} ${p(1.4, 1.2)} Q${p(0.6, 2.4)} ${p(-1, 1.6)} M${p(-4, 3.4)} L${p(5.4, 3.4)} Q${p(7, 3.4)} ${p(6.4, 1.4)} L${p(5, 0.4)} M${p(5.8, 1)} L${p(6.8, -2.4)} M${p(4.8, 0.8)} L${p(5, -2.2)}`
}

/** A rosette: a ruffled ring round a star, and two ribbon tails with a notch in each. */
function rosette(): string {
  return `${bumps(14, 7.6, 9.6, 0, -4.5)} ${circle(5.2, 0, -4.5)} ${star(5, 3, 1.25, 0, -4.5)} M-3.5 2.6 L-6.5 12 L-4 10.6 L-2.4 12.6 L-0.8 4.6 M3.5 2.6 L6.5 12 L4 10.6 L2.4 12.6 L0.8 4.6`
}

/** A clock at midnight: its face and the twelve hours marked, both hands at twelve, and sparkles about it. */
function clockAtMidnight(): string {
  const ticks = Array.from({ length: 12 }, (_, i) => {
    const angle = (i / 12) * Math.PI * 2 - Math.PI / 2
    return `M${at(i % 3 ? 7.6 : 6.6, angle, 0, 2)} L${at(8.4, angle, 0, 2)}`
  }).join(' ')
  return `${circle(10, 0, 2)} ${ticks} M0 2 L-1.3 -1 L0 -4.2 L1.3 -1 Z M0 2 V-6 ${sparkle(-11, -10.5)} ${sparkle(10.5, -11.5, 1.3)} ${sparkle(12, -5.5, 0.9)}`
}

/** A wax seal: twelve bumps round its edge, as the wax spreads under the seal, then a ring and an N. */
function seal(): string {
  return `${bumps(12, 10.5, 13.2)} ${circle(7)} M-3 3.5 V-3.5 L3 3.5 V-3.5`
}

/** A laurel wreath: two branches rising from a bow, a pair of leaves along each and one at its tip. */
function laurel(): string {
  const parts: string[] = []
  for (const side of [-1, 1]) {
    // Each branch curves out and up from the bow, then in at the top: a quadratic, mirrored for the right.
    const [x0, y0, x1, y1, x2, y2] = [side, 11, side * 13, 4, side * 5, -11]
    parts.push(`M${x0} ${y0} Q${x1} ${y1} ${x2} ${y2}`)
    // A leaf at `t` along the branch, turned out to one side or the other.
    const along = (t: number, turn: number, length: number) => {
      const x = (1 - t) ** 2 * x0 + 2 * t * (1 - t) * x1 + t ** 2 * x2
      const y = (1 - t) ** 2 * y0 + 2 * t * (1 - t) * y1 + t ** 2 * y2
      const angle = Math.atan2(2 * (1 - t) * (y1 - y0) + 2 * t * (y2 - y1), 2 * (1 - t) * (x1 - x0) + 2 * t * (x2 - x1))
      parts.push(leaf(x, y, angle + turn, length))
    }
    for (const t of [0.2, 0.38, 0.56, 0.74]) {
      along(t, 0.7, 4.4)
      along(t + 0.05, -0.7, 4.4)
    }
    along(1, 0, 3.6)
  }
  // The bow.
  parts.push('M0 11 L-3.5 9 V13 Z M0 11 L3.5 9 V13 Z')
  return parts.join(' ')
}

/** New Year's fireworks: a big burst, a small one, and sparks. */
function fireworks(): string {
  return `${burst(12, 2.5, 7.6, -2.5, -3.5)} ${burst(8, 1.2, 3.6, 8, 8, false)} M8 2.4 h0.01 M-11 9 h0.01 M-6 11.5 h0.01 M11 -11 h0.01`
}

/** A dove in flight with an olive branch in its beak. */
function dove(): string {
  const bird =
    'M-10.5 1.5 L-8 0.3 Q-7 -2.5 -4 -2 Q-0.5 -1 3.5 1 Q7.5 1.5 13.5 -2.5 Q12 1 14 3.5 Q9.5 4.5 6 6 Q1.5 9.5 -3.5 7 Q-6.5 5.5 -7.5 2.7 Z M-1.5 -0.5 Q-2.5 -7.5 3.5 -10.5 Q3.5 -7 5.5 -5.5 Q4 -3.5 6 -1.5 Q3.5 -0.5 2.5 0.5 M0.5 -2 L3 -7.5 M2.5 -1 L4.5 -4.5 M-5.9 -0.3 h0.01'
  return `${bird} M-10 1.7 Q-11 5.5 -8 9.5 ${leaf(-10.5, 4, Math.PI * 0.9, 4, 1.8)} ${leaf(-9.7, 6.5, Math.PI * 0.15, 4, 1.8)} ${leaf(-8.7, 8.5, Math.PI * 0.85, 3.6, 1.7)}`
}

/** A shamrock: three heart-shaped leaves round a stem. */
function shamrock(): string {
  // A leaf pointing up from its tip at the middle, as points for one move and four curves.
  const heart = [0, 0, -2, -2, -6, -4, -5, -8, -4, -11, -1, -10, 0, -8, 1, -10, 4, -11, 5, -8, 6, -4, 2, -2, 0, 0]
  const leaves = [0, 120, 240].map((degrees) => {
    const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)]
    const points = Array.from({ length: heart.length / 2 }, (_, i) => {
      const [x, y] = [heart[i * 2] * 0.9, heart[i * 2 + 1] * 0.9]
      return `${n(x * c - y * s)} ${n(x * s + y * c - 3)}`
    })
    return `M${points[0]} C${points.slice(1, 4).join(' ')} C${points.slice(4, 7).join(' ')} C${points.slice(7, 10).join(' ')} C${points.slice(10, 13).join(' ')} Z`
  })
  return `${leaves.join(' ')} M0 -3 Q1 5 5 11.5`
}

/** A bouquet: three flowers on their stems, leaves, a paper wrap and a bow. */
function bouquet(): string {
  const flowers = [
    [-5.5, -5.5],
    [5.5, -5.5],
    [0, -9.5],
  ]
    .map(([x, y]) => `${bumps(5, 2.2, 4.4, x, y)} ${circle(1, x, y)}`)
    .join(' ')
  return `${flowers} M-4.5 -2.5 L-1 5 M4.5 -2.5 L1 5 M0 -6 V5 ${leaf(-1.5, 1, Math.PI * 1.15, 5, 1.8)} ${leaf(1.5, 1, -Math.PI * 0.15, 5, 1.8)} M-6.5 1 L-2 13 H2 L6.5 1 M0 7 L-3.5 5 V9 Z M0 7 L3.5 5 V9 Z`
}

/** A poppy: four round petals, a dark heart ringed with seeds, and its stem and leaf. */
function poppy(): string {
  const seeds = Array.from({ length: 8 }, (_, i) => `M${at(4.2, (i / 8) * Math.PI * 2, 0, -5)} h0.01`).join(' ')
  return `${bumps(4, 6, 13.5, 0, -5)} ${circle(2.3, 0, -5)} ${seeds} M0 4 Q1 8 -1 11.5 ${leaf(0.2, 8.5, -0.45, 5.5, 2)}`
}

/** Juneteenth's: a star, the burst round it, and the horizon. */
function juneteenth(): string {
  return `${star(12, 9.5, 6.5, 0, -1)} ${star(5, 4.4, 1.8, 0, -1)} M-13 11 Q0 3 13 11`
}

/** A medal: a striped ribbon, its ring, and the medal with a star on it. */
function medal(): string {
  return `M-6 -12 H6 L3 -3 H-3 Z M-2 -12 L-1 -3 M2 -12 L1 -3 M-2 -3 V-1 M2 -3 V-1 ${circle(6.5, 0, 5.5)} ${star(5, 3.8, 1.6, 0, 5.8)}`
}

/** A turkey, from the side: its tail fanned behind, a round body with a wing, the neck, head, beak and wattle, and legs. */
function turkey(): string {
  const tail = Array.from({ length: 7 }, (_, i) => {
    const angle = -Math.PI * 0.97 + (Math.PI * 0.75 * i) / 6
    return leaf(-1 + Math.cos(angle) * 4.5, 1 + Math.sin(angle) * 4.5, angle, 8, 2.4)
  }).join(' ')
  return `${tail} M9 2 a7 5.5 0 1 1 -14 0 a7 5.5 0 1 1 14 0 M-1 1.5 Q3 -1 6.5 2 Q3 5.5 -1 1.5 Z M6.5 -2 Q8.5 -5 8 -8 ${circle(2, 9, -9.5)} M11 -10 L13.3 -9.2 L11 -8.6 M11 -8.4 Q12.2 -6 10.4 -5 M9.4 -10.1 h0.01 M1 7.3 V11 M4.5 7.3 V11 M-0.5 11 H2.5 M3 11 H6`
}

/** A birthday cake: two tiers with icing dripping over each, sprinkles, three candles lit, on a plate. */
function cake(): string {
  // Icing along a tier's top: a scallop every 2.2 across.
  const drips = (left: number, right: number, y: number) => {
    const count = Math.round((right - left) / 2.2)
    const step = (right - left) / count
    return `M${left} ${y} ${Array.from({ length: count }, (_, i) => `Q${n(left + step * (i + 0.5))} ${y + 2.6} ${n(left + step * (i + 1))} ${y}`).join(' ')}`
  }
  const candles = [-4, 0, 4].map((x, i) => {
    const top = i === 1 ? -9.5 : -8.5
    return `M${x} -4 V${top} M${x} ${top - 1} Q${x - 1.1} ${top - 2.4} ${x} ${top - 3.8} Q${x + 1.1} ${top - 2.4} ${x} ${top - 1} Z`
  })
  return `M-11 3 H11 V12 H-11 Z ${drips(-11, 11, 5.2)} M-7 -4 H7 V3 H-7 Z ${drips(-7, 7, -1.8)} ${candles.join(' ')} M-8 9.5 h0.01 M-4 8.5 h0.01 M0 10 h0.01 M4 8.5 h0.01 M8 9.5 h0.01 M-13 12.5 H13`
}

const WIDTH = 60
const HEIGHT = 72
/** The perforations: a bite every 6 units along each edge. */
const HOLES = [
  ...Array.from({ length: WIDTH / 6 + 1 }, (_, i) => [i * 6, 0]),
  ...Array.from({ length: WIDTH / 6 + 1 }, (_, i) => [i * 6, HEIGHT]),
  ...Array.from({ length: HEIGHT / 6 - 1 }, (_, i) => [0, (i + 1) * 6]),
  ...Array.from({ length: HEIGHT / 6 - 1 }, (_, i) => [WIDTH, (i + 1) * 6]),
]
/** The holes as one path: a stamp a day in a calendar, or 200 in the Stampbook, is far fewer elements to draw than a circle each. */
const PERFORATIONS = HOLES.map(([x, y]) => `M${x + 2.2} ${y} a2.2 2.2 0 1 0 -4.4 0 a2.2 2.2 0 1 0 4.4 0`).join(' ')

/** The value printed in a stamp's corner, by rarity. */
const VALUE: Record<Rarity, string> = { common: '5', rare: '12', unique: '25', legendary: '50', mythic: '∞' }

/** Each ground, as a tile of a pattern in the stamp's own units; rays are drawn whole. */
function Tile({ ground, ink }: { ground: Ground; ink: string }) {
  const line = { stroke: ink, strokeWidth: 0.45, fill: 'none' }
  switch (ground) {
    case 'dots':
      return <circle cx={2} cy={2} r={0.55} style={{ fill: ink }} />
    case 'lines':
      return <path d="M-1 1 L1 -1 M0 4 L4 0 M3 5 L5 3" style={line} />
    case 'hatch':
      return <path d="M-1 1 L1 -1 M0 4 L4 0 M3 5 L5 3 M-1 3 L1 5 M0 0 L4 4 M3 -1 L5 1" style={line} />
    case 'waves':
      return <path d="M0 2 Q2 0.6 4 2 T8 2" style={line} />
    case 'checks':
      return <path d="M0 0 H3 V3 H0 Z M3 3 H6 V6 H3 Z" style={{ fill: ink }} />
    case 'stars':
      return <path d="M5 3.4 L5.5 4.5 L6.6 5 L5.5 5.5 L5 6.6 L4.5 5.5 L3.4 5 L4.5 4.5 Z" style={{ fill: ink }} />
    case 'confetti':
      // Its own colours, whatever the ink.
      return CONFETTI.map(([x, y, turn, colour]) => <rect key={`${x},${y}`} x={x} y={y} width={2} height={0.9} rx={0.3} transform={`rotate(${turn} ${x} ${y})`} style={{ fill: colour }} />)
    default:
      return null
  }
}
const TILE: Record<Ground, number> = { plain: 4, dots: 4, lines: 4, hatch: 4, waves: 8, checks: 6, stars: 10, rays: 4, confetti: 12 }

/** Confetti, scattered over a tile: where, turned how far, and in what colour. */
const CONFETTI: [number, number, number, string][] = [
  [1, 2, 30, STAMP_INKS.red],
  [6, 1, -20, STAMP_INKS.blue],
  [9.5, 5, 60, STAMP_INKS.amber],
  [3, 7, -50, STAMP_INKS.green],
  [7, 9.5, 15, STAMP_INKS.violet],
  [0.5, 10.5, 75, STAMP_INKS.rose],
]

/** A ground's pattern on its own, filling the box it's in, a little larger than on a stamp: a Christmas calendar door's face. */
export function GroundFill({ ground, ink }: { ground: Ground; ink: string }) {
  const id = `nib-fill-${useId().replace(/[^\w-]/g, '')}`
  if (ground === 'plain' || ground === 'rays') return null
  return (
    <svg aria-hidden className="absolute inset-0 h-full w-full">
      <defs>
        <pattern id={id} width={TILE[ground]} height={TILE[ground]} patternUnits="userSpaceOnUse" patternTransform="scale(2.5)">
          <Tile ground={ground} ink={ink} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" style={{ fill: `url(#${id})`, opacity: 0.35 }} />
    </svg>
  )
}

/** The sunburst ground: rays from behind the drawing to the frame. */
const RAYS = Array.from({ length: 28 }, (_, i) => {
  const angle = (i / 28) * Math.PI * 2
  return `M${(30 + Math.cos(angle) * 9).toFixed(2)} ${(31 + Math.sin(angle) * 9).toFixed(2)} L${(30 + Math.cos(angle) * 46).toFixed(2)} ${(31 + Math.sin(angle) * 46).toFixed(2)}`
}).join(' ')

/** The corner diamonds of a unique, legendary or mythic stamp's inner frame. */
const CORNERS = [
  [9.5, 9.5],
  [50.5, 9.5],
  [9.5, 62.5],
  [50.5, 62.5],
]
  .map(([x, y]) => `M${x - 1.7} ${y} L${x} ${y - 1.7} L${x + 1.7} ${y} L${x} ${y + 1.7} Z`)
  .join(' ')

/**
 * A starred stamp's frame, a hair inside the panel's own: at one star dotted,
 * from two an engraved band, two waves crossing as on a banknote.
 */
const DOTTED = 'M7.8 7.8 H52.2 V64.2 H7.8 Z'
const GUILLOCHE = [0, Math.PI].map((phase) => {
  const wave = (from: [number, number], to: [number, number]) => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    const [ux, uy] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length]
    return Array.from({ length: Math.round(length / 0.8) + 1 }, (_, i) => {
      const d = (i * length) / Math.round(length / 0.8)
      const off = 0.55 * Math.sin((d / 2.4) * Math.PI * 2 + phase)
      return `${(from[0] + ux * d - uy * off).toFixed(2)} ${(from[1] + uy * d + ux * off).toFixed(2)}`
    })
  }
  const corners: [number, number][] = [[8, 8], [52, 8], [52, 64], [8, 64], [8, 8]]
  return `M${corners.slice(0, 4).flatMap((corner, i) => wave(corner, corners[i + 1])).join(' L')} Z`
}).join(' ')
/** From two stars, a rosette in each corner; from three, a fan of rays there too. */
const ROSETTES = [[8, 8], [52, 8], [8, 64], [52, 64]].map(([x, y]) => `${bumps(6, 0.7, 1.5, x, y)}`).join(' ')
const FANS = [[8, 8, 0], [52, 8, Math.PI / 2], [52, 64, Math.PI], [8, 64, -Math.PI / 2]]
  .map(([x, y, turn]) => Array.from({ length: 4 }, (_, i) => {
    const a = turn + ((i + 0.5) / 4) * (Math.PI / 2)
    return `M${at(1.2, a, x, y)} L${at(2.9, a, x, y)}`
  }).join(' '))
  .join(' ')
/** From three stars, a halo round the drawing: a ring, and rays out from it. */
const HALO = `${circle(17, 30, 31)} ${Array.from({ length: 24 }, (_, i) => `M${at(17.8, (i / 24) * Math.PI * 2, 30, 31)} L${at(i % 2 ? 19 : 19.8, (i / 24) * Math.PI * 2, 30, 31)}`).join(' ')}`
/** At four, sparkles going round the drawing. */
const ORBIT = [0, 2.1, 4.2].map((a) => sparkle(...(at(18.4, a, 30, 31).split(' ').map(Number) as [number, number]), 1.2)).join(' ')
/** The stars on a starred stamp's badge, each level's own, along the foot of the stamp. */
const BADGE: Record<1 | 2 | 3 | 4, { xs: number[]; r: number }> = {
  1: { xs: [30], r: 2.5 },
  2: { xs: [26.6, 33.4], r: 2.2 },
  3: { xs: [23.4, 30, 36.6], r: 2.2 },
  4: { xs: [19.8, 26.6, 33.4, 40.2], r: 2.2 },
}

/** A mythic stamp's three sparkles. */
const SPARKLES = [
  [15, 21],
  [46, 44],
  [43, 18],
].map(([x, y]) => `M${x} ${y - 2.4} L${x + 0.6} ${y - 0.6} L${x + 2.4} ${y} L${x + 0.6} ${y + 0.6} L${x} ${y + 2.4} L${x - 0.6} ${y + 0.6} L${x - 2.4} ${y} L${x - 0.6} ${y - 0.6} Z`)

/** At four stars, a laurel round the drawing, as on a medal. */
const LAUREL_ROUND = laurel()

/**
 * A starred stamp's badge, along its foot: one star on a disc in its ink;
 * two on a silver plaque; three on a gold ribbon, its ends cut; four on a
 * banner in the foil of every colour, turning.
 */
function StarBadge({ stars, ink, paint }: { stars: 1 | 2 | 3 | 4; ink: string; paint: string }) {
  const { xs, r } = BADGE[stars]
  const plate =
    stars === 1
      ? circle(4.2, 30, 66)
      : stars === 2
        ? 'M24 62.4 H36 A3.6 3.6 0 0 1 36 69.6 H24 A3.6 3.6 0 0 1 24 62.4 Z'
        : stars === 3
          ? 'M19 62 H41 V70 H19 Z M19 63.4 H14.4 L16.4 66 L14.4 68.6 H19 M41 63.4 H45.6 L43.6 66 L45.6 68.6 H41'
          : 'M15.6 61.8 H44.4 V70.2 H15.6 Z M15.6 63.2 H11 L13 66 L11 68.8 H15.6 M44.4 63.2 H49 L47 66 L49 68.8 H44.4'
  return (
    <g>
      <path d={plate} style={{ fill: stars === 1 ? 'color-mix(in srgb, #fff 82%, transparent)' : paint, stroke: stars === 1 ? ink : stars === 2 ? '#6f7988' : stars === 3 ? '#8f6216' : '#ffffff', strokeWidth: 0.7 }} />
      <path d={xs.map((x) => star(5, r, r * 0.45, x, 66.2)).join(' ')} style={{ fill: stars === 1 ? ink : stars === 2 ? '#4b5464' : '#fffaf0', stroke: stars === 3 ? '#8f6216' : stars === 4 ? '#3b2a5a' : 'none', strokeWidth: 0.45, strokeLinejoin: 'round' }} />
    </g>
  )
}

/**
 * A postage stamp: the motif in its ink, printed twice over as an engraving
 * is, on its ground, with the value in the corner and the date below. Its
 * finish tells its rarity:
 * - common is plain
 * - rare is printed on a pattern
 * - unique is framed twice, with diamonds in the corners
 * - legendary is in gold foil
 * - mythic is in a rainbow foil that shimmers, with sparkles, while Motion
 *   allows it
 * Below 40 wide the fine print and the ground give way, too small to read.
 * `print`: for a file, away from the app's colours and Motion setting (a
 * compiled manuscript's cover, components/stampCover). `still`: drawn small
 * where the eye is on something else, a library card or the writing, so a
 * mythic's shimmer and a four-star's turning sheen keep still, as every frame
 * of them is painted again for as long as they're on the screen
 * (Docs/audit-2026-11-25.md M10). They move in the Pack, the Stampbook, the
 * Forge and on a stamp's own page.
 */
export function StampArt({ stamp, width, print = false, still = false }: { stamp: Stamp; width: number; print?: boolean; still?: boolean }) {
  // React's ids carry characters a url(#…) reference can't.
  const id = useId().replace(/[^\w-]/g, '')
  const mask = `nib-perforated-${id}`
  const shadow = `nib-stamp-shadow-${id}`
  const pattern = `nib-ground-${id}`
  const foil = `nib-foil-${id}`
  const when = shortDay(stamp.day)
  const rarity = stamp.rarity ?? 'common'
  const ground = stamp.ground ?? 'plain'
  const fine = width >= 40
  const framed = rarity === 'unique' || rarity === 'legendary' || rarity === 'mythic'
  const foiled = rarity === 'legendary' || rarity === 'mythic'
  // Stars from its repeats, 0 to 4, each level adding to the last: as many as it says, or a stamp of the book's own (lib/stars).
  const owned = useContext(Stars)
  const stars = Math.max(0, Math.min(4, Math.floor(stamp.stars ?? (stamp.no !== undefined ? (owned.get(stamp.no) ?? 0) : 0)))) as 0 | 1 | 2 | 3 | 4
  // Read once a drawing: SVG's own animation knows nothing of the Motion setting.
  const moving = (rarity === 'mythic' || stars === 4) && !print && !still && motion() > 0
  const paint = foiled ? `url(#${foil})` : stamp.ink
  return (
    <svg
      role="img"
      aria-label={`${MOTIFS[stamp.motif]}, ${when}${stars ? `, ${stars === 1 ? '1 star' : `${stars} stars`}` : ''}`}
      data-rarity={rarity}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      width={width}
      height={(width * HEIGHT) / WIDTH}
      className="block overflow-visible"
      style={print ? { fontFamily: '-apple-system, system-ui, sans-serif' } : undefined}
    >
      <defs>
        <mask id={mask}>
          <rect width={WIDTH} height={HEIGHT} fill="white" />
          <path d={PERFORATIONS} fill="black" />
        </mask>
        <filter id={shadow} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx={0} dy={1} stdDeviation={1.2} floodColor="#000" floodOpacity={0.25} />
        </filter>
        {fine && ground !== 'plain' && ground !== 'rays' && (
          <pattern id={pattern} width={TILE[ground]} height={TILE[ground]} patternUnits="userSpaceOnUse">
            <Tile ground={ground} ink={stamp.ink} />
          </pattern>
        )}
        {rarity === 'legendary' && (
          <linearGradient id={foil} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#9c6b1c" />
            <stop offset="0.3" stopColor="#f6dc86" />
            <stop offset="0.55" stopColor="#b8862b" />
            <stop offset="0.8" stopColor="#f2d27a" />
            <stop offset="1" stopColor="#8f6216" />
          </linearGradient>
        )}
        {stars >= 2 && (
          <linearGradient id={`${foil}-star`} x1="0" y1="0" x2="1" y2="1">
            {stars === 2 && [['0', '#7d8796'], ['0.45', '#eef1f5'], ['1', '#8f99a8']].map(([offset, color]) => <stop key={offset} offset={offset} stopColor={color} />)}
            {stars === 3 && [['0', '#9c6b1c'], ['0.35', '#f6dc86'], ['0.65', '#c8961e'], ['1', '#f2d27a']].map(([offset, color]) => <stop key={offset} offset={offset} stopColor={color} />)}
            {stars === 4 && [['0', '#e0526e'], ['0.2', '#e9a23b'], ['0.4', '#7cc36a'], ['0.6', '#3fb4c9'], ['0.8', '#6f74e0'], ['1', '#c45bd6']].map(([offset, color]) => <stop key={offset} offset={offset} stopColor={color} />)}
            {stars === 4 && moving && <animateTransform attributeName="gradientTransform" type="rotate" from="0 0.5 0.5" to="360 0.5 0.5" dur="6s" repeatCount="indefinite" />}
          </linearGradient>
        )}
        {rarity === 'mythic' && (
          <linearGradient id={foil} x1="0" y1="0" x2="1" y2="1" spreadMethod="reflect">
            <stop offset="0" stopColor="#e0526e" />
            <stop offset="0.2" stopColor="#e9a23b" />
            <stop offset="0.4" stopColor="#7cc36a" />
            <stop offset="0.6" stopColor="#3fb4c9" />
            <stop offset="0.8" stopColor="#6f74e0" />
            <stop offset="1" stopColor="#c45bd6" />
            {moving && <animateTransform attributeName="gradientTransform" type="translate" from="-1 -1" to="1 1" dur="7s" repeatCount="indefinite" />}
          </linearGradient>
        )}
      </defs>
      {/* The shadow on the perforated shape, not on the whole rectangle the mask cuts. */}
      <g filter={`url(#${shadow})`}>
        <rect width={WIDTH} height={HEIGHT} mask={`url(#${mask})`} style={{ fill: print ? '#f6f4ef' : 'color-mix(in srgb, var(--color-ink) 5%, var(--color-paper))' }} />
      </g>
      <rect x={6} y={6} width={WIDTH - 12} height={HEIGHT - 12} rx={1} style={{ fill: stamp.ink, fillOpacity: foiled ? 0.2 : 0.13 }} />
      {/* The ground, printed faint behind the drawing. */}
      {/* Rays drawn whole, held inside the panel by an svg of its own, which clips to itself. */}
      {fine && ground === 'rays' && (
        <svg x={6} y={6} width={WIDTH - 12} height={HEIGHT - 12} viewBox="6 6 48 60">
          <path d={RAYS} style={{ stroke: stamp.ink, strokeWidth: 0.7, strokeOpacity: 0.28 }} />
        </svg>
      )}
      {fine && ground !== 'plain' && ground !== 'rays' && <rect x={6} y={6} width={WIDTH - 12} height={HEIGHT - 12} style={{ fill: `url(#${pattern})`, opacity: ground === 'confetti' ? 0.75 : 0.22 }} />}
      <rect x={6} y={6} width={WIDTH - 12} height={HEIGHT - 12} rx={1} style={{ fill: 'none', stroke: paint, strokeWidth: foiled ? 2 : 1.2 }} />
      {framed && (
        <>
          <rect x={9.5} y={9.5} width={WIDTH - 19} height={HEIGHT - 19} rx={0.5} style={{ fill: 'none', stroke: paint, strokeWidth: 0.6 }} />
          <path d={CORNERS} style={{ fill: paint }} />
        </>
      )}
      {/* Stars' layers, each level's added to the last's: a dotted frame, then an engraved band and rosettes, then a halo and fans, then a laurel. */}
      {stars === 1 && <path d={DOTTED} style={{ fill: 'none', stroke: stamp.ink, strokeWidth: 0.7, strokeDasharray: '0.01 1.6', strokeLinecap: 'round' }} />}
      {stars >= 2 && fine && (
        <>
          <path d={GUILLOCHE} style={{ fill: 'none', stroke: `url(#${foil}-star)`, strokeWidth: 0.45 }} />
          <path d={ROSETTES} style={{ fill: `url(#${foil}-star)`, stroke: stamp.ink, strokeWidth: 0.25 }} />
        </>
      )}
      {stars >= 3 && fine && (
        <>
          <path d={FANS} style={{ stroke: `url(#${foil}-star)`, strokeWidth: 0.7, strokeLinecap: 'round' }} />
          <path d={HALO} style={{ fill: 'none', stroke: `url(#${foil}-star)`, strokeWidth: 0.6, strokeOpacity: 0.85 }} />
        </>
      )}
      {stars === 4 && fine && <path d={LAUREL_ROUND} transform="translate(30 32) scale(1.45)" style={{ fill: `url(#${foil}-star)`, fillOpacity: 0.3, stroke: `url(#${foil}-star)`, strokeWidth: 0.45 }} />}
      {/* A wash of ink inside the drawing's shapes, then the drawing printed twice, the second a hair off and faint, as an engraving is. */}
      <path d={DRAWN[stamp.motif]} transform="translate(30 31)" style={{ fill: stamp.ink, fillOpacity: 0.16, fillRule: 'evenodd' }} />
      <path
        d={DRAWN[stamp.motif]}
        transform="translate(30.9 31.9)"
        style={{ fill: 'none', stroke: stamp.ink, strokeOpacity: 0.28, strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }}
      />
      <path
        d={DRAWN[stamp.motif]}
        transform="translate(30 31)"
        style={{ fill: 'none', stroke: stamp.ink, strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }}
      />
      {/* At four stars, a sheen over it all, turning, and sparkles going round. */}
      {stars === 4 && (
        <>
          <rect x={6} y={6} width={WIDTH - 12} height={HEIGHT - 12} rx={1} style={{ fill: `url(#${foil}-star)`, opacity: 0.16 }} />
          <path d={ORBIT} style={{ fill: `url(#${foil}-star)` }}>
            {moving && <animateTransform attributeName="transform" type="rotate" from="0 30 31" to="360 30 31" dur="9s" repeatCount="indefinite" />}
          </path>
        </>
      )}
      {rarity === 'mythic' &&
        SPARKLES.map((d, i) => (
          <path key={i} d={d} style={{ fill: paint }}>
            {moving && <animate attributeName="opacity" values="0.25;1;0.25" dur={`${1.6 + i * 0.5}s`} repeatCount="indefinite" />}
          </path>
        ))}
      {fine && (
        <>
          <text x={framed ? 13 : 10} y={framed ? 16.5 : 14} style={{ fill: rarity === 'legendary' ? '#b8862b' : stamp.ink, fontSize: 6.5, fontWeight: 700 }}>
            {VALUE[rarity]}
          </text>
          <text x={framed ? 47 : 50} y={framed ? 16 : 13.5} textAnchor="end" style={{ fill: stamp.ink, fillOpacity: 0.7, fontSize: 4.4, fontWeight: 600, letterSpacing: 0.8 }}>
            NIB
          </text>
        </>
      )}
      <text x={30} y={framed ? 56.5 : 58} textAnchor="middle" style={{ fill: stamp.ink, fontSize: 7, fontWeight: 600, letterSpacing: 0.6 }}>
        {when.toUpperCase()}
      </text>
      {stars > 0 && <StarBadge stars={stars as 1 | 2 | 3 | 4} ink={stamp.ink} paint={`url(#${foil}-star)`} />}
    </svg>
  )
}
