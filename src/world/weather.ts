import { c } from "../ansi.ts";
import { mobs, players, ROOMS, pick } from "../state.ts";
import type { Biome, Player } from "../types.ts";
import { send } from "../social.ts";

export type Weather = "clear" | "fog" | "rain" | "wind" | "storm" | "still";
const ALL_WEATHER: Weather[] = ["clear", "fog", "rain", "wind", "storm", "still"];

const OUTDOOR: Set<Biome> = new Set([
  "forest", "shore", "waste", "swamp", "mountain", "mire", "field",
]);

let current: Weather = "clear";
let lastChange: number = Date.now();

export function currentWeather(): Weather { return current; }

const CHANGE_LINES: Record<Weather, { outdoor: string; indoor: string }> = {
  clear:  { outdoor: "The sky clears. The horizon resharpens.",          indoor: "A change in the air outside. The light shifts." },
  fog:    { outdoor: "Fog rolls in from nowhere in particular.",          indoor: "Fog presses up against the cracks. The room dims." },
  rain:   { outdoor: "Rain begins, slow at first, then committed.",       indoor: "Rain finds the roof and tells you about it." },
  wind:   { outdoor: "Wind rises, dragging dust and intent.",             indoor: "Wind rattles something distant. Doors murmur." },
  storm:  { outdoor: "A storm breaks. Thunder argues with itself.",       indoor: "Thunder slips under the door, faintly muttering." },
  still:  { outdoor: "The wind drops dead. The world goes very quiet.",   indoor: "The world outside goes still in a way that listens." },
};

// Per-room lines override the generic biome lines for the seed world. Keep
// them short and specific — they are the cheap atmosphere that makes a place
// feel inhabited even when no one is typing.
const ROOM_AMBIENT: Record<string, string[]> = {
  square: [
    "A coin lands in the dry fountain. No one is near enough to have thrown it.",
    "Wind rises briefly, scatters a few brown leaves across the flagstones, dies.",
    "Far off, a bell rings once and stops, embarrassed.",
    "The faded ZO sign creaks on its hook, then settles.",
  ],
  tavern: [
    "The bard finishes a verse. No one claps. The bard does not seem to mind.",
    "Someone in a corner laughs once, very softly. You don't see who.",
    "The hearth pops. A spark drifts up and is gone before the rafters.",
    "The smell of bread thickens, briefly, as if a loaf has just opened somewhere.",
  ],
  loft: [
    "The candle gutters but does not go out.",
    "A floorboard creaks below, then is still.",
    "Dust settles slowly in the candlelight, like it has all night.",
  ],
  market: [
    "An awning flaps once in a wind that isn't there.",
    "A rat crosses the lane unhurried, stops at the gutter, decides against it, returns.",
    "Far down the lane, a chalk-board falls off its hook with a flat slap.",
  ],
  alley: [
    "Something small moves in the heap and is still.",
    "A piece of pottery shifts and clinks softly under its own weight.",
    "The wall warms briefly under the failing light. The graffiti seems to lean nearer.",
  ],
  forest: [
    "Sap drips, slow as honey, from a high branch.",
    "Pine needles whisper down. The air gets sharper for a moment.",
    "Something passes overhead, large enough to throw shade. You don't look up.",
  ],
  glade: [
    "The warm stone hums, faintly. The hum stops when you turn to it.",
    "Mist rises from the moss, knee-high, and folds down again like a sheet.",
    "A bird call, single and cold, from the direction of nothing.",
  ],
  graveyard: [
    "Earth settles between two graves with a small, definite sound.",
    "A yew branch sways once, twice, and is still.",
    "Cold deepens for a heartbeat. Your breath, briefly, is visible.",
  ],
  crypt: [
    "Something below the floor turns over once and resumes sleeping.",
    "Water touches stone, deep below, in a single solitary chord.",
    "The bones in the corner shift. They were not arranged that way a moment ago.",
  ],
  arena: [
    "A faint bell rings somewhere overhead. The sand resettles itself into rings.",
    "A banner shifts in a wind no one can feel, then hangs straight again.",
    "Old footprints in the sand fade as you watch. New ones do not appear.",
  ],
};

// Dungeons register their per-room ambient lines through here at load time.
// Lines are appended, so a dungeon can add to (never clobber) an existing room.
export function mergeRoomAmbient(extra: Record<string, string[]>) {
  for (const [roomId, lines] of Object.entries(extra)) {
    (ROOM_AMBIENT[roomId] ??= []).push(...lines);
  }
}

const AMBIENT: Partial<Record<Biome, string[]>> = {
  forest: [
    "A bird calls once, far off, and is not answered.",
    "Something heavy moves through the canopy and is gone.",
    "Sap drips, slow as honey, somewhere unseen.",
  ],
  ruin: [
    "A piece of mortar gives up and falls.",
    "Old stone shifts, settling into a shape it had given up on.",
    "Dust drifts in a column of light no one is watching.",
  ],
  cave: [
    "Water touches stone, deep below, in a single solitary chord.",
    "Something tidies bones in the dark and resumes its silence.",
    "The cave breathes inward. You feel the draft on your back.",
  ],
  shore: [
    "Waves work the stones for the millionth time.",
    "Salt fog drifts in like a long, unhurried exhalation.",
    "A bell rings, very far out. There is no bell.",
  ],
  waste: [
    "Wind drags grit across nothing. Nothing answers.",
    "A vulture circles, decides against you, drifts on.",
  ],
  swamp: [
    "Methane breaks the surface in slow, soft applause.",
    "Reeds part for nothing, then close.",
  ],
  mountain: [
    "The wind shifts an octave lower.",
    "A stone falls a long way and lands without an echo.",
  ],
  vault: [
    "The silence here is the kind that listens.",
    "Cold deepens, briefly, as if a door opened nearby.",
  ],
  mire: [
    "A wisp drifts past at knee height. It does not greet you.",
    "The water shows you a reflection that is not yours, then forgets.",
  ],
  field: [
    "Insects rasp a single chord that does not pause.",
    "The grass leans hard one way, then resettles.",
  ],
};

function pickNext(curr: Weather): Weather {
  const others = ALL_WEATHER.filter(w => w !== curr);
  return pick(others);
}

function broadcastChange(prev: Weather, next: Weather) {
  for (const p of players.values()) {
    const room = ROOMS[p.roomId];
    const biome = room?.biome ?? "ruin";
    const where = OUTDOOR.has(biome as Biome) ? "outdoor" : "indoor";
    send(p, c(CHANGE_LINES[next][where], "blue"));
  }
}

let weatherTimer: ReturnType<typeof setInterval> | null = null;
let ambientTimer: ReturnType<typeof setInterval> | null = null;

export function startWeatherLoop(intervalMs: number) {
  if (weatherTimer) clearInterval(weatherTimer);
  weatherTimer = setInterval(() => {
    const next = pickNext(current);
    const prev = current;
    current = next;
    lastChange = Date.now();
    broadcastChange(prev, next);
  }, Math.max(200, intervalMs));
}

function pickAmbientFor(roomId: string): string | null {
  const room = ROOMS[roomId];
  if (!room) return null;
  // Mob-aware line: if the room has live mobs, occasionally surface them.
  const liveMob = [...mobs.values()].find(m => m.alive && m.roomId === roomId);
  if (liveMob && Math.random() < 0.35) {
    return `You hear ${liveMob.template.name} ${liveMob.template.flavor}, somewhere close.`;
  }
  // Per-seed-room flavor wins over biome flavor.
  const seed = ROOM_AMBIENT[roomId];
  if (seed && seed.length) return pick(seed);
  const biome = (room.biome ?? "ruin") as Biome;
  const lines = AMBIENT[biome];
  if (!lines || !lines.length) return null;
  return pick(lines);
}

export function startAmbientLoop(intervalMs: number) {
  if (ambientTimer) clearInterval(ambientTimer);
  ambientTimer = setInterval(() => {
    for (const p of players.values()) {
      if (Math.random() > 0.25) continue;
      const line = pickAmbientFor(p.roomId);
      if (!line) continue;
      send(p, c(line, "gray"));
    }
  }, Math.max(200, intervalMs));
}

export function weatherDescription(p: Player): string {
  const room = ROOMS[p.roomId];
  const biome = (room?.biome ?? "ruin") as Biome;
  const where = OUTDOOR.has(biome) ? "outdoor" : "indoor";
  const sinceMs = Date.now() - lastChange;
  const seconds = Math.floor(sinceMs / 1000);
  return [
    c(`Weather: ${current}`, "cyan"),
    c(`  ${CHANGE_LINES[current][where]}`, "gray"),
    c(`  (changed ${seconds}s ago)`, "dim"),
  ].join("\r\n");
}
