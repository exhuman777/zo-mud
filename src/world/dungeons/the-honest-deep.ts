import { c } from "../../ansi.ts";
import { defineDungeon } from "./types.ts";

// ─────────────────────────────────────────────────────────────────────────────
//  THE HONEST DEEP — the reference dungeon.
//
//  This is a complete, working example. Copy it, rename everything, and you
//  have your own dungeon. Four rooms hang beneath the Sunken Crypt — exactly
//  where the journal in the Tavern Loft says they should: "the way down through
//  the crypt is more honest than the road."
//
//  It threads the world's existing myth (the winged horse, the unfinished
//  second wing, the missing fourth note, the coins with square holes) so it
//  feels like it was always here. Yours can do anything you like — but tying
//  into the lore is how a fork becomes canon.
//
//  Everything a dungeon can do is demonstrated below:
//   • multiple linked rooms with hand-written exits
//   • an entrance that grafts onto an existing room (the crypt)
//   • inline interactive objects (examine / read / touch / sit / dig)
//   • shared-bestiary spawns AND a custom inline boss
//   • a boss lair (bossLair: true) and depth that the client reads
//   • ambient flavor lines that make the place breathe
// ─────────────────────────────────────────────────────────────────────────────

export const theHonestDeep = defineDungeon({
  id: "honest-deep",
  name: "The Honest Deep",
  author: "exhuman777",
  blurb: "A drowned workshop beneath the crypt, where a second wing was never finished.",

  entrances: [
    // Open a new 'down' exit out of the existing Sunken Crypt into our stair.
    // The loader wires the reverse ('up' back to the crypt) automatically.
    { from: "crypt", dir: "down", to: "honest-deep-stair" },
  ],

  rooms: [
    {
      id: "honest-deep-stair",
      name: "The Honest Stair",
      desc:
        "The steps go down further than the crypt has any right to. The air loses its rot and gains something colder and cleaner. " +
        c("Names are cut into the wall beside each step", "dim") +
        ", a new one every few stairs, all the way down into the dark.",
      exits: { up: "crypt", down: "honest-deep-landing" },
      biome: "vault",
      depth: 1,
      noFrontier: true,
      objects: [
        {
          key: "names",
          aliases: ["wall", "stair", "steps", "list"],
          shortDesc: "Names are cut into the wall beside the steps, one every few stairs.",
          actions: {
            examine:
              "Hara, near the top, the cut weathered soft. Then Bel, deeper, the strokes angrier. Then Tiv, deeper still, unfinished — the carver stopped mid-letter. The lowest name is only a colon, waiting for whoever comes next.",
            read: "...Hara. Bel. Tiv— and then, lowest of all, a single ':' with nothing yet before it.",
            touch: "The grooves are cold. The colon at the bottom is colder, and slightly damp, as if recently cut.",
          },
        },
      ],
    },
    {
      id: "honest-deep-landing",
      name: "Landing of the Fourth Note",
      desc:
        "The stair opens onto a flat landing of black stone. A bell hangs here from a beam, no rope, no clapper. " +
        "Three notes seem to hang in the air, sustained too long — and where the fourth should fall, there is only " +
        c("a listening kind of silence", "dim") + ". A passage continues down; a low door stands to the east.",
      exits: { up: "honest-deep-stair", down: "honest-deep-forge", east: "honest-deep-reliquary" },
      biome: "vault",
      depth: 2,
      noFrontier: true,
      objects: [
        {
          key: "bell",
          aliases: ["iron", "beam"],
          shortDesc: "A clapperless bell hangs from a beam.",
          actions: {
            examine:
              "Bell-cold even here. No clapper, no rope, no way to ring it — and yet three notes hang around it, the same three the bard hums upstairs, the same three the bog keeps. The fourth is missing here too. Everywhere, the fourth is missing.",
            read: "Around the rim, worn nearly smooth: 'the bell heals what the steel opens — when the fourth note is paid.'",
            touch: "Your hand on the bell is a question. It does not answer. Not yet. Not for you.",
          },
        },
      ],
    },
    {
      id: "honest-deep-reliquary",
      name: "The Coinless Reliquary",
      desc:
        "A small round room, every wall a honeycomb of empty niches. In the floor, twelve coins are set in a circle — " +
        "eleven of them, anyway. The twelfth space is the exact centre of the room, and " +
        c("standing on it is harder than it should be", "dim") + ".",
      exits: { west: "honest-deep-landing" },
      biome: "vault",
      depth: 2,
      noFrontier: true,
      objects: [
        {
          key: "circle",
          aliases: ["coins", "twelve", "floor"],
          shortDesc: "Twelve coins are set into the floor in a circle. One is missing.",
          actions: {
            examine:
              "The eleven coins bear the winged horse and the square hole. The twelfth space — the centre — has been empty so long the stone has forgotten the coin's shape. Whoever took it meant to come back.",
            sit: "You sit at the edge of the circle. The eleven coins lean, very faintly, toward the empty centre. So, you notice, are you.",
            dig: "You work a fingernail under one coin. It will not lift. None of them will. They are not here to be taken — only counted, and found one short.",
          },
        },
        {
          key: "niches",
          aliases: ["niche", "wall", "alcove"],
          shortDesc: "The walls are a honeycomb of empty niches.",
          actions: {
            examine: "Hundreds of them, every one empty, every one swept clean. A reliquary with nothing left to revere. The dust on the floor below them has not been disturbed in a very long time.",
            touch: "The stone gives, very slightly, under your palm, the way the wall in the crypt does. You take your hand back.",
          },
        },
      ],
    },
    {
      id: "honest-deep-forge",
      name: "The Wing-Smith's Forge",
      desc:
        "The bottom of the stair is a forge, cold now, its anvil green with age. On the anvil lies a horse of black iron, half-finished — " +
        "one wing meticulous, every feather struck true; the other only sketched, a single line, a chisel laid neatly across it. " +
        c("The chisel is free of dust.", "brightRed"),
      exits: { up: "honest-deep-landing" },
      biome: "cave",
      depth: 3,
      bossLair: true,
      noFrontier: true,
      objects: [
        {
          key: "anvil",
          aliases: ["horse", "effigy", "iron", "wing"],
          shortDesc: "A half-finished iron horse lies on the anvil — one wing done, one unbegun.",
          actions: {
            examine:
              "The finished wing is the best work you have ever seen. The other is one scratched line and an intention. Between them lies the difference between a thing that flies and a thing that waits. The chisel is warm.",
            touch: "The finished wing is warm. The unfinished side is cold enough to ache. You take your hand back, fast.",
          },
        },
        {
          key: "chisel",
          aliases: ["tool"],
          shortDesc: "A chisel lies across the unfinished wing, free of dust.",
          actions: {
            examine: "Dust covers everything in this room except the chisel. It has been set down recently — between one stroke and the next — by a hand that fully intends to pick it up again.",
            touch: "Body-warm. As if just put down. As if the smith stepped back into the dark only because you came in.",
          },
        },
      ],
    },
  ],

  spawns: {
    "honest-deep-stair": ["skeleton"],
    "honest-deep-landing": ["ghoul"],
    "honest-deep-reliquary": ["skeleton"],
    // A custom boss defined inline — no need to touch any other file. Because
    // this room is not procedurally generated, the boss respawns five minutes
    // after it falls, and felling it murmurs across the whole world.
    "honest-deep-forge": [
      {
        key: "boss-wingsmith",
        name: "the Wing-Smith",
        flavor: "lifts the chisel, and turns, and is not finished either",
        hp: 130,
        damage: [8, 16],
        xp: 340,
        boss: true,
      },
    ],
  },

  ambient: {
    "honest-deep-stair": [
      "A name finishes carving itself one step below you. No hand is near it.",
      "Cold air climbs the stair past you, going up, toward the rot it prefers.",
    ],
    "honest-deep-landing": [
      "The three notes swell, reach for the fourth, and let it go again.",
      "The bell shifts a hair on its beam, though nothing has touched it.",
    ],
    "honest-deep-reliquary": [
      "The eleven coins lean toward the empty centre, then sit back.",
      "Something in an empty niche settles, as if it had been holding its breath.",
    ],
    "honest-deep-forge": [
      "A single chisel-stroke rings out from somewhere just behind you. The wing is no further along.",
      "The forge is cold, but the iron horse is, briefly, warm all over — both wings — and then is not.",
    ],
  },
});
