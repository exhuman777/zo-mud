import { pick } from "../state.ts";
import type { Biome, InteractiveObject } from "../types.ts";

const SEED_OBJECTS: Record<string, InteractiveObject[]> = {
  square: [
    {
      key: "fountain",
      aliases: ["water", "basin"],
      shortDesc: "A dry fountain stands in the center.",
      actions: {
        examine: "The fountain is dry, the basin cracked. Coins lie green at the bottom — none of them recent, all of them with a square hole. Stone fish stare upward with eyes worn smooth. A figure rears from the centre: a horse, mid-leap, its wings broken off at the second joint.",
        touch: "The stone is warm, despite the wind. You wish you hadn't touched it.",
        sit: "You sit on the fountain's lip. The cold of the basin reaches up through your clothes.",
      },
    },
    {
      key: "sign",
      aliases: ["faded sign", "letters"],
      shortDesc: "A faded sign reads ZO.",
      actions: {
        examine: "Two letters, painted carefully and then forgotten: Z O. Below them, smaller, almost lost: 'where the road ends, the world begins.' Beneath that, in a third hand, is a single date that has not yet arrived.",
        read: "ZO. And below: 'where the road ends, the world begins.'",
      },
    },
    {
      key: "flagstone",
      aliases: ["flagstones", "tile", "stones"],
      shortDesc: "Cracked flagstones radiate from the fountain like the spokes of a wheel.",
      actions: {
        examine: "Twelve spokes. Each ends in a small carved sigil — a horse, a wing, a coin, a tower, a wave, a yew, a hand, a bell, a cup, a bow, a star. The twelfth spoke is blank, polished by many feet stopping there.",
        touch: "The blank spoke is warmer than the others.",
        sit: "You crouch on the blank spoke. The square goes quiet — even the wind that wasn't there.",
      },
    },
    {
      key: "lampstand",
      aliases: ["lamp", "post"],
      shortDesc: "An iron lamp-post leans by the road, lit, oilless.",
      actions: {
        examine: "The flame is small, steady, and entirely uninterested in the wind. The reservoir has rusted shut. The ZO sigil is etched into the base.",
        touch: "The metal is room-cold. The flame, when you pass your hand near it, does not warm your skin.",
      },
    },
  ],
  arena: [
    {
      key: "plaque",
      aliases: ["bronze", "rules", "sign"],
      shortDesc: "A bronze plaque catches the light.",
      actions: {
        examine: "First blood, by leave. No death by mistake. The arena binds the blade — wounds taken here heal when the bell rings. Find a foe ('who'), call them out ('challenge <name>'), settle it in three motions: strike, parry, feint.",
        read: "FIRST BLOOD, BY LEAVE. STRIKE BEATS FEINT. FEINT BEATS PARRY. PARRY BEATS STRIKE. THE BELL HEALS WHAT THE STEEL OPENS.",
        touch: "The bronze is warm where many hands have steadied themselves before stepping onto the sand.",
      },
    },
    {
      key: "sand",
      aliases: ["floor", "ring"],
      shortDesc: "Raked sand circles the fighting floor.",
      actions: {
        examine: "Fine grey sand, raked into rings by someone who is never seen doing it. Old footprints overlap fresh ones in patterns no army would recognise.",
        sit: "You crouch on the edge of the ring. The sand is cool, patient, undefeated.",
        touch: "The sand runs through your fingers. A tiny chip of bronze rides the grains.",
      },
    },
    {
      key: "banners",
      aliases: ["banner", "flags"],
      shortDesc: "Banners of forgotten houses hang overhead.",
      actions: {
        examine: "Twelve banners, faded past color. The sigils suggest a horse, a fountain, a coin with a hole — and one banner that is just a dark square, hung lower than the rest.",
      },
    },
  ],
  tavern: [
    {
      key: "bard",
      aliases: ["singer", "musician"],
      shortDesc: "A bard hums by the hearth.",
      actions: {
        examine: "The bard is old, eyes far away. The tune is older than the bard. Three verses about a winged horse and a dry fountain. The fourth verse never quite arrives — the bard's mouth shapes it, then stops, then begins the song again.",
        touch: "The bard does not look up. The hum continues, untroubled.",
      },
    },
    {
      key: "bread",
      aliases: ["loaf"],
      shortDesc: "A loaf of bread sits on the counter.",
      actions: {
        examine: "Coarse, dark, still warm. Someone here is patient enough to wait for dough.",
        touch: "Warm. You don't take any. It feels like it would be rude.",
      },
    },
    {
      key: "mug",
      aliases: ["cup", "tankard"],
      shortDesc: "An empty mug sits abandoned.",
      actions: {
        examine: "The bottom of the mug holds a single ring of dried foam. You smell juniper, faintly.",
      },
    },
    {
      key: "hearth",
      aliases: ["fire", "fireplace"],
      shortDesc: "A wide hearth burns low under a soot-blackened mantel.",
      actions: {
        examine: "Carved into the lintel above: a horse, a wing, a coin with a square hole. The fire is small. It has been small for years; the wood beside it has been the same three logs for as long as Bel can remember.",
        touch: "The mantel is warm. The carving of the horse is colder than the wood around it.",
        sit: "You take the bench by the hearth. The wood is shaped to your back as if it expected you.",
      },
    },
    {
      key: "ledger",
      aliases: ["book", "tab"],
      shortDesc: "A ledger lies open on the bar, every line of debt unsettled.",
      actions: {
        examine: "Names and tallies, in many hands. Three names recur at the foot of every page: Hara — paid in advance. Bel — never charged. Tiv — owed.",
        read: "At the bottom, in the bard's hand: 'Tiv: one verse, fourth, when you can spare it.'",
      },
    },
  ],
  loft: [
    {
      key: "journal",
      aliases: ["book", "diary"],
      shortDesc: "A worn journal lies open on a mattress.",
      actions: {
        examine: "Hand-stitched binding. The pages are warped from damp. The handwriting changes voice every few entries.",
        read: "The last entry: 'I went west. I will not come back. The mist is honest about that. Tell whoever asks: the way down through the crypt is more honest than the road. — A.'",
      },
    },
    {
      key: "candle",
      aliases: ["flame", "wax"],
      shortDesc: "A single candle burns low.",
      actions: {
        examine: "The wax has run down in slow tongues, fixing the candle to its dish. The flame leans, though there is no draft.",
        touch: "The wax is soft. Your fingerprint stays.",
      },
    },
    {
      key: "mattress",
      aliases: ["bed", "straw"],
      shortDesc: "Straw mattresses line the floor.",
      actions: {
        sit: "You sit. The straw shifts and resettles in a long, unhurried sigh. For a moment you almost remember the road behind you.",
      },
    },
  ],
  market: [
    {
      key: "stalls",
      aliases: ["stall", "stand"],
      shortDesc: "Empty stalls under tattered awnings.",
      actions: {
        examine: "Each stall has a chalk-board still angled toward the lane. The prices are faded; the names of the goods are faded; only the names of the merchants remain.",
      },
    },
    {
      key: "awning",
      aliases: ["canvas", "cloth"],
      shortDesc: "Tattered awnings flap in a wind that isn't there.",
      actions: {
        examine: "Once-bright canvas, now the colour of wet paper. Small holes show the grey sky.",
        touch: "The cloth is brittle. A piece comes away in your hand and dissolves into thread.",
      },
    },
  ],
  alley: [
    {
      key: "refuse",
      aliases: ["heap", "rubbish", "trash"],
      shortDesc: "A heap of refuse blocks the far end.",
      actions: {
        examine: "Old crates, broken pottery, something that might once have been a doll. It does not smell as bad as it should.",
        dig: "You sift through the heap. Crates split, pottery scrapes. Something glints between two boards.",
      },
      reveal: { onAction: "dig", targetKey: "coin" },
    },
    {
      key: "coin",
      hidden: true,
      shortDesc: "A tarnished coin glints among the trash.",
      actions: {
        examine: "Square hole through the centre. A face on one side; on the other, a horse with wings. You pocket the thought, not the coin.",
        touch: "Warmer than it should be. You put it back, gently.",
      },
    },
    {
      key: "wall",
      aliases: ["bricks", "stone"],
      shortDesc: "The walls press close, scarred with old graffiti.",
      actions: {
        examine: "Names. Initials inside hearts. A child's drawing of the sun, painted at knee-height.",
        touch: "The bricks are cold and pitted. One moves a little under your hand. You leave it.",
      },
    },
  ],
  forest: [
    {
      key: "pine",
      aliases: ["tree", "trees", "pines"],
      shortDesc: "Tall pines lean inward.",
      actions: {
        examine: "Their trunks are scaled, almost reptilian. Sap runs in slow amber lines down the bark. The smell is sharp, clean, not quite friendly.",
        touch: "The bark is rough and warm. Sap clings to your fingers.",
      },
    },
    {
      key: "path",
      aliases: ["trail", "track"],
      shortDesc: "A narrow path forks deeper west.",
      actions: {
        examine: "Footprints — boots, paws, something with three toes — overlap and contradict. None of them lead back.",
      },
    },
  ],
  glade: [
    {
      key: "stones",
      aliases: ["standing stones", "stone circle", "stone"],
      shortDesc: "A circle of standing stones, slick with moss.",
      actions: {
        examine: "Seven stones, roughly waist-high. The carvings are weathered to suggestion. One stone is warm; the rest are cold.",
        touch: "The warm stone hums, faintly, against your palm.",
        sit: "You sit at the base of the warm stone. The hum settles into your bones. You feel watched, but not unkindly.",
        dig: "You scrape at the soil at the base of the warm stone. The earth gives easily, almost helpfully.",
      },
      reveal: { onAction: "dig", targetKey: "locket" },
    },
    {
      key: "locket",
      hidden: true,
      shortDesc: "A buried locket, half-revealed.",
      actions: {
        examine: "Tarnished silver. The clasp is broken. Inside, a strand of hair so pale it is almost white, and an inscription too small to read.",
        touch: "It is colder than the soil it came from. You bury it again.",
      },
    },
    {
      key: "moss",
      aliases: ["lichen"],
      shortDesc: "Moss carpets the stones.",
      actions: {
        touch: "The moss is wet, springy, far thicker than it looks. Your fingers come away faintly green.",
      },
    },
  ],
  graveyard: [
    {
      key: "headstone",
      aliases: ["headstones", "stone", "grave"],
      shortDesc: "Crooked headstones, names worn smooth.",
      actions: {
        examine: "Most names have been read by too many seasons. A few, sheltered by yew, remain: Hara, who walked into the mist; Bel, who came back wrong; Tiv, who is still owed a song.",
        read: () => {
          const epitaphs = [
            "'Here lies Hara, who walked into the mist and did not lie about why.'",
            "'Bel, who came back wrong. We loved them anyway.'",
            "'Tiv, who is still owed a song.'",
            "'No name. Only a horse, carved badly, and the date of a winter long past.'",
          ];
          return epitaphs[Math.floor(Math.random() * epitaphs.length)] ?? epitaphs[0]!;
        },
      },
    },
    {
      key: "earth",
      aliases: ["ground", "soil", "dirt"],
      shortDesc: "The earth between graves looks recently disturbed.",
      actions: {
        examine: "Something has been at the soil here. The disturbance is not animal. It is too tidy.",
        dig: "You dig a hand's depth. The soil is cold. Below it, a finger of bone, polite, not yet ready to come up. You pat the soil back into place.",
      },
    },
  ],
  crypt: [
    {
      key: "bones",
      aliases: ["skeleton", "remains"],
      shortDesc: "Bones lie tidied into a corner.",
      actions: {
        examine: "Whoever arranges the bones is methodical. Long bones with long bones, ribs with ribs. The skull at the top is small, perhaps a child's.",
        touch: "The bones are dry, smooth, very old. They do not feel reproachful.",
      },
    },
    {
      key: "inscription",
      aliases: ["script", "writing"],
      shortDesc: "An inscription wraps the wall.",
      actions: {
        examine: "The letters are not familiar. The longer you look, the more they seem to be facing the other way.",
        read: "You read aloud, badly. The room takes the syllables and gives them back, slower, fuller. Something below the floor turns over once and resumes sleeping.",
      },
    },
    {
      key: "effigy",
      aliases: ["horse", "statue", "carving"],
      shortDesc: "A small stone effigy of a horse rests on a low slab — one wing carved, the other unfinished.",
      actions: {
        examine: "The completed wing is meticulous, every feather accounted for. The other wing is sketched with a single line, and a chisel lies neatly across it. The chisel is dust-free.",
        touch: "The carved wing is warm. The unfinished side is cold. You take your hand back.",
      },
    },
    {
      key: "twelfth-niche",
      aliases: ["niche", "alcove", "banner"],
      shortDesc: "A high niche holds a folded square of dark cloth, alone among empty stone.",
      actions: {
        examine: "Eleven niches around it are empty. The twelfth is folded with the care of a flag taken down for the last time. The cloth is the colour of a sky that has not yet decided to rain.",
        touch: "You leave it folded. The instinct is so strong you do not remember choosing it.",
      },
    },
  ],
};

export function seedObjectsForRoom(roomId: string): InteractiveObject[] | undefined {
  const objs = SEED_OBJECTS[roomId];
  return objs ? objs.map(o => ({ ...o })) : undefined;
}

const BIOME_OBJECTS: Record<Biome, Array<() => InteractiveObject>> = {
  forest: [
    () => ({ key: "branch", shortDesc: "A fallen branch lies across the way.", actions: {
      examine: "Hardwood, snapped clean. Rot has not begun. Whatever broke it was strong.",
      touch: "The wood is cold and faintly damp.",
    } }),
    () => ({ key: "root", aliases: ["roots"], shortDesc: "Pale roots break the soil.", actions: {
      examine: "Roots the colour of old bone, knee-thick, woven into a knot that does not seem to belong to any single tree.",
    } }),
    () => ({ key: "ribbon", aliases: ["cloth", "tie"], shortDesc: "A faded ribbon is tied around a low branch at eye height.", actions: {
      examine: "Once red, now the colour of old blood. The knot is old; the cloth has not weathered the way old cloth should.",
      touch: "The ribbon is warm. You leave the knot alone.",
    } }),
    () => ({ key: "antlers", aliases: ["antler", "horns"], shortDesc: "Antlers hang from a low tree, polished, in a circle facing inward.", actions: {
      examine: "Twelve sets, of varying ages. None show the marks of a saw. The smallest are placed nearest the trunk.",
      touch: "The antlers chime, faintly, against each other. The note hangs.",
    } }),
    () => ({ key: "hoofprint", aliases: ["track", "print"], shortDesc: "A single hoofprint sits in the moss.", actions: {
      examine: "Larger than a horse's. Deeper on one side, as if the hoof was carrying weight that wasn't there.",
    } }),
  ],
  ruin: [
    () => ({ key: "shard", aliases: ["pottery"], shortDesc: "Pottery shards litter the ground.", actions: {
      examine: "Glaze the colour of slate. The break edges are sharp and clean — fresh in the way only old things can be.",
      touch: "Cold, sharp. You cut a finger. It does not bleed for a long moment.",
    } }),
    () => ({ key: "sigil", aliases: ["zo", "mark", "scratch"], shortDesc: "The ZO sigil is scratched into a column at chest height.", actions: {
      examine: "Two letters, drawn carefully and without pressure: Z O. Below them, smaller, in a different hand: 'still here.'",
      touch: "The grooves are warm. The stone around them is not.",
      read: "ZO. And, smaller: 'still here.'",
    } }),
    () => ({ key: "coins", aliases: ["coin", "money"], shortDesc: "Coins lie scattered in a corner, each with a square hole.", actions: {
      examine: "None of the dates are recent; none are from the same year. On every reverse, the same horse, the same wing, the same patient sun.",
      touch: "Warm, every one of them. You leave them where they are.",
    } }),
    () => ({ key: "niche", aliases: ["niches", "alcove", "cloth"], shortDesc: "Twelve niches line the wall — eleven empty, the twelfth holding a small dark square of cloth.", actions: {
      examine: "The cloth is folded with a discipline that suggests ceremony. The niche above it is the highest. Eleven banners would sit below it, if banners were here.",
      touch: "You do not touch it. Neither, you sense, has anyone for a long time.",
    } }),
  ],
  cave: [
    () => ({ key: "stalactite", aliases: ["stone", "drip"], shortDesc: "A stalactite drips slowly.", actions: {
      examine: "A tongue of stone, growing one slow drop at a time. Patience as architecture.",
      touch: "The water on your fingertip tastes of iron and time.",
    } }),
    () => ({ key: "handprint", aliases: ["hand", "mark"], shortDesc: "A handprint stains the wall, larger than your own.", actions: {
      examine: "In something darker than rust. The fingers are too long; the thumb is in the wrong place. Whoever pressed here pressed gently.",
      touch: "The mark is cold. Your own hand, beside it, is the smaller study.",
    } }),
    () => ({ key: "shells", aliases: ["snails", "constellation"], shortDesc: "Pale snail-shells dot the ceiling like a constellation.", actions: {
      examine: "Hundreds of them, fixed in a pattern that almost makes a familiar shape — a wing, perhaps, or a long-jawed horse.",
      touch: "They are fused to the rock. None will come away.",
    } }),
    () => ({ key: "name-line", aliases: ["names", "scratch", "list"], shortDesc: "A line of names is scratched into the wall.", actions: {
      examine: "Twenty-three names, in twenty-three hands. The last is recent enough that the dust has not settled into its grooves.",
      read: "...Hara. Bel. Tiv. A. ...And, last, in a hand you almost recognise: a single empty space, with the colon already cut.",
    } }),
  ],
  shore: [
    () => ({ key: "driftwood", aliases: ["wood"], shortDesc: "A piece of driftwood, silver with salt.", actions: {
      examine: "Carved in places, by patient hands or patient water. You cannot tell which.",
      sit: "You sit on the driftwood. It bears your weight. It has borne worse.",
    } }),
    () => ({ key: "horse-wood", aliases: ["horse", "shape"], shortDesc: "Driftwood in the shape of a horse lies above the tide line.", actions: {
      examine: "The grain runs the right way for a horse. A red ribbon, sea-faded, is tied around what would be its neck.",
      touch: "The wood is dry, sunwarm. The ribbon is wet.",
    } }),
    () => ({ key: "cairns", aliases: ["cairn", "surf-stones"], shortDesc: "Small cairns stand in the surf, refusing to fall.", actions: {
      examine: "Each cairn is twelve stones high. The sea throws itself against them and parts politely.",
      touch: "The waves around your wrist go suddenly still, then carry on.",
    } }),
    () => ({ key: "bottles", aliases: ["bottle", "glass"], shortDesc: "Bottles lie in the sand, mouths down.", actions: {
      examine: "All facing inland. None contain a message you can see from above. Lifting one would feel like an admission.",
      touch: "You leave them in their formation.",
    } }),
  ],
  waste: [
    () => ({ key: "bone", aliases: ["skull", "bones"], shortDesc: "A weathered bone juts from the dust.", actions: {
      examine: "Bleached white. Larger than any animal you would name. Older than the path you came in on.",
    } }),
    () => ({ key: "horseshoe", aliases: ["shoe", "iron"], shortDesc: "A horseshoe lies half-buried — the wrong shape, the wrong size.", actions: {
      examine: "Heavier than iron should be. The curve is too long. Whatever wore this was not built for ground.",
      touch: "The metal is warm even in the shade.",
      dig: "Beneath the horseshoe, a coin with a square hole. You leave both as you found them.",
    } }),
    () => ({ key: "stake", aliases: ["post", "wood"], shortDesc: "A lone stake stands in the middle distance.", actions: {
      examine: "Driven deep, weathered to silver. The notch on its top suggests something was tied here, once. The rope is gone. The intent is not.",
    } }),
    () => ({ key: "shadow", aliases: ["dark", "patch"], shortDesc: "A shadow lies on the dust without a body to throw it.", actions: {
      examine: "It is the shadow of a long-eared, long-jawed thing. It has the patience of a cat watching a hole.",
      touch: "Your hand reaches for it and stops, of its own accord, an inch above the ground.",
    } }),
  ],
  swamp: [
    () => ({ key: "reeds", aliases: ["reed", "grass"], shortDesc: "Black reeds whisper.", actions: {
      examine: "Reeds the colour of wet ink. They lean in a wind you cannot feel.",
      touch: "The reeds part for you. They do not seem inclined to part back.",
    } }),
    () => ({ key: "lantern", aliases: ["light", "lamp"], shortDesc: "A lantern hangs from a willow, lit, oilless.", actions: {
      examine: "The flame is small and steady. There is no oil in the reservoir. There is no reservoir.",
      touch: "The lantern is cold. The flame is colder.",
    } }),
    () => ({ key: "boat", aliases: ["vessel", "skiff"], shortDesc: "An old boat rests in the reeds, full of rainfall.", actions: {
      examine: "The prow points to the water. The hull holds rain to the gunwale and somehow does not sink. A single oar lies across the seat, unworn.",
      sit: "You step into the boat. It does not move. The rain inside it does not splash. You step back out.",
    } }),
    () => ({ key: "song", aliases: ["voice"], shortDesc: "A three-note song threads the fen.", actions: {
      examine: "Always three notes. The fourth is missing. The bog is patient about the fourth.",
      read: "You almost have it. Almost. The fourth note steps back as you reach for it.",
    } }),
  ],
  mountain: [
    () => ({ key: "cairn", aliases: ["stones"], shortDesc: "A cairn of stones marks the way.", actions: {
      examine: "Twelve stones, balanced impossibly. You add nothing. You take nothing.",
      touch: "The top stone shifts. You leave very quickly.",
    } }),
    () => ({ key: "bell", aliases: ["iron"], shortDesc: "An iron bell hangs in a cleft, no rope, no clapper.", actions: {
      examine: "The metal is bell-cold even at noon. There is no clapper, and no place for a rope. It still rings, sometimes, when the wind asks.",
      touch: "Your hand on the bell is the wind asking. It does not ring. Not yet.",
      read: "Around the rim, a single line: 'first blood, by leave — the bell heals what the steel opens.'",
    } }),
    () => ({ key: "horse-ridge", aliases: ["horse", "rider"], shortDesc: "A black horse stands on a ridge that should not bear weight.", actions: {
      examine: "Riderless. Tall. Wings folded too neatly to be wings. It is not looking at you. It does not need to.",
      touch: "You do not approach it. It does not approach you. This is the agreement.",
    } }),
    () => ({ key: "name-stone", aliases: ["chisel", "engraving"], shortDesc: "A name has been chiselled into the stone face.", actions: {
      examine: "'A.' — and below it a date, and above it nothing at all. The grooves are clean. Whoever cut this is not very far away.",
      read: "A.  — — / 'walked further than the road.'",
    } }),
  ],
  vault: [
    () => ({ key: "carving", aliases: ["sigil", "mark"], shortDesc: "A carving spirals across the wall.", actions: {
      examine: "The spiral has no centre, or its centre is somewhere this stone is not.",
      read: "The carving is a name. You will not say it aloud.",
    } }),
    () => ({ key: "effigy", aliases: ["statue", "horse"], shortDesc: "An effigy of a horse lies on a slab — one wing carved, one wing unfinished.", actions: {
      examine: "The completed wing is meticulous, every feather accounted for. The other is sketched with a single line. The chisel that did this is laid neatly across the unfinished side.",
      touch: "The carved wing is warm. The other is cold. You take your hand back.",
    } }),
    () => ({ key: "circle", aliases: ["coins", "twelve"], shortDesc: "Twelve coins are set into the floor in a circle. One is missing.", actions: {
      examine: "The eleven that remain bear the winged horse and the square hole. The twelfth space is the room's exact centre. Standing on it is harder than it should be.",
      sit: "You sit at the edge of the circle. The coins, very faintly, lean toward you. You stand up.",
    } }),
    () => ({ key: "footprints", aliases: ["children", "tracks"], shortDesc: "Children's footprints cross the dust to a wall and stop there.", actions: {
      examine: "Bare feet. Three sets, walking abreast. The wall they meet is unmarked. The dust on the wall side has not been disturbed.",
      touch: "The wall is cold, and gives, very slightly, under your palm. You take your hand away.",
    } }),
    () => ({ key: "banner-cloth", aliases: ["dark", "square"], shortDesc: "A small dark square of cloth is folded in a niche.", actions: {
      examine: "The way a dead house remembers a banner. The cloth is the colour of a sky that has not yet decided to rain. You do not unfold it.",
      touch: "Folded edges, very precise. You sense it is one corner of something much larger, kept elsewhere.",
    } }),
  ],
  mire: [
    () => ({ key: "wisp", aliases: ["light"], shortDesc: "A wisp drifts at knee height.", actions: {
      examine: "A pale flame, no warmth, no source. It moves when you look away.",
      touch: "Your hand passes through it. It feels like cold honey.",
    } }),
    () => ({ key: "wisp-pair", aliases: ["pair", "couple"], shortDesc: "Two wisps drift parallel, the way an old couple does.", actions: {
      examine: "They turn together when you turn. They do not approach. They do not retreat. They wait, patiently, for a question they have heard before.",
    } }),
    () => ({ key: "boots", aliases: ["pair", "footwear"], shortDesc: "A pair of boots, half-sunk and neat, stand abandoned on the path.", actions: {
      examine: "Worn smooth at the heel. The laces are tied. Whatever wore them has stopped wearing them.",
      touch: "The leather is cold and dry, despite the bog. They are not yours to take.",
    } }),
    () => ({ key: "reed-coin", aliases: ["coin", "reed"], shortDesc: "A coin lies on a flat reed, square hole upward.", actions: {
      examine: "The reed bows under its weight but does not break. The coin is recent enough to be polished, old enough to be wrong.",
      touch: "Lifting the coin would unmake the balance. You do not.",
    } }),
  ],
  field: [
    () => ({ key: "scarecrow", aliases: ["figure"], shortDesc: "A scarecrow tilts in the distance.", actions: {
      examine: "Sackcloth face, button eyes long since stolen by birds. Its arm points one way today; tomorrow, perhaps another.",
    } }),
    () => ({ key: "circle", aliases: ["grass", "ring"], shortDesc: "A circle of grass leans inward, untouched by wind.", actions: {
      examine: "The shape it remembers is the shape of a horse, lying down. The grass has been folded that way long enough to take the bend permanently.",
      sit: "You sit at the centre of the circle. The grass does not push back. You feel watched, but not unkindly.",
      touch: "The blades are warm at the bend. The wind does not enter the ring.",
    } }),
    () => ({ key: "fencepost", aliases: ["post", "fence"], shortDesc: "A long fence runs east to west and ends at a single post.", actions: {
      examine: "The post is unmarked. There is nothing tied to it. It is, somehow, still being used. The grass around its base is worn.",
      touch: "The wood is splintered where many hands have rested.",
    } }),
    () => ({ key: "flag-pole", aliases: ["pole", "flag"], shortDesc: "A long flagpole stands in the field, the cloth long gone.", actions: {
      examine: "The rope is fresh. The cleat is oiled. Someone changes the rope, and is waiting for the right cloth.",
      touch: "The pole is warm. The cleat moves silently when you nudge it.",
    } }),
  ],
};

export function randomObjectsForBiome(biome: Biome, count: number): InteractiveObject[] {
  const factories = BIOME_OBJECTS[biome] ?? [];
  const take = Math.min(count, factories.length);
  if (take <= 0) return [];
  const pool = [...factories];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  return pool.slice(0, take).map(f => f());
}
