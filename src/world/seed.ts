import { c } from "../ansi.ts";
import { mobs, nextMobId, ROOMS, pick } from "../state.ts";
import { ALL_DIRS, type Direction, type Mob, type MobTemplate, type Room } from "../types.ts";
import { seedObjectsForRoom } from "./objects.ts";
import { loadDungeons } from "./dungeons/index.ts";

export const RESPAWN_MS = 30_000;

export const MOB_TEMPLATES: MobTemplate[] = [
  { key: "rat",      name: "a sewer rat",         hp: 8,  damage: [1, 3], xp: 5,  flavor: "twitches its whiskers" },
  { key: "goblin",   name: "a snarling goblin",   hp: 16, damage: [2, 5], xp: 12, flavor: "bares yellow teeth" },
  { key: "wolf",     name: "a grey wolf",         hp: 22, damage: [3, 6], xp: 18, flavor: "circles you, low growl" },
  { key: "skeleton", name: "a brittle skeleton",  hp: 18, damage: [3, 5], xp: 15, flavor: "rattles its jaw" },
  { key: "ghoul",    name: "a slavering ghoul",   hp: 30, damage: [4, 8], xp: 30, flavor: "drips black ichor" },
  { key: "bandit",   name: "a hooded bandit",     hp: 24, damage: [3, 7], xp: 22, flavor: "weighs a blade" },
  { key: "sprite",   name: "a flickering sprite", hp: 12, damage: [2, 4], xp: 10, flavor: "darts in spirals" },
];

export const MOB_BY_KEY: Record<string, MobTemplate> = Object.fromEntries(
  MOB_TEMPLATES.map(m => [m.key, m])
);

const SPAWN_RULES: Record<string, string[]> = {
  market: ["rat", "rat"],
  alley: ["rat", "bandit"],
  forest: ["wolf"],
  glade: ["sprite", "sprite"],
  graveyard: ["skeleton"],
  crypt: ["ghoul", "skeleton"],
};

const SEED_ROOMS: Room[] = [
  {
    id: "square",
    name: "Town Square",
    desc: "Cracked flagstones radiate from a dry fountain. A faded sign reads " +
      c("ZO", "cyan") + ". Paths lead in every direction. " +
      "A worn marble stair climbs " + c("up", "brightBlue") + " to the Town Hall.",
    exits: { north: "tavern", south: "graveyard", east: "market", west: "forest", up: "arena" },
    biome: "ruin",
    depth: 0,
  },
  {
    id: "arena",
    name: "Town Hall Arena",
    desc: "A round chamber under a vaulted dome. The floor is sand over stone, raked into circles. " +
      "Banners of forgotten houses hang from the rafters. A bronze plaque reads: " +
      c("'first blood, by leave — no death by mistake'", "dim") + ". " +
      "This is where wanderers settle their scores.",
    exits: { down: "square" },
    biome: "ruin",
    depth: 0,
    pvp: true,
    noFrontier: true,
  },
  {
    id: "tavern",
    name: "The Pegasus Tavern",
    desc: "Warm light, smell of bread and old wood. Patrons mutter into mugs. " +
      "A bard hums something about a winged horse.",
    exits: { south: "square", up: "loft" },
    biome: "ruin",
    depth: 0,
  },
  {
    id: "loft",
    name: "Tavern Loft",
    desc: "Dusty rafters, straw mattresses, a single candle. Someone left a journal here.",
    exits: { down: "tavern" },
    biome: "ruin",
    depth: 0,
  },
  {
    id: "market",
    name: "Market Lane",
    desc: "Empty stalls under tattered awnings. The merchants left long ago. " +
      "Rats rule the cobblestones now.",
    exits: { west: "square", east: "alley" },
    biome: "ruin",
    depth: 0,
  },
  {
    id: "alley",
    name: "Crooked Alley",
    desc: "Narrow walls press close. Something scuttles in the shadows.",
    exits: { west: "market" },
    biome: "ruin",
    depth: 0,
  },
  {
    id: "forest",
    name: "Whispering Forest",
    desc: "Tall pines whisper rumors of older days. The path forks deeper west.",
    exits: { east: "square", west: "glade" },
    biome: "forest",
    depth: 0,
  },
  {
    id: "glade",
    name: "Mossy Glade",
    desc: "A circle of standing stones, slick with moss. Mist clings to the ground.",
    exits: { east: "forest" },
    biome: "forest",
    depth: 0,
  },
  {
    id: "graveyard",
    name: "Old Graveyard",
    desc: "Crooked headstones, names worn smooth. The air bites cold even at noon.",
    exits: { north: "square", down: "crypt" },
    biome: "vault",
    depth: 0,
  },
  {
    id: "crypt",
    name: "Sunken Crypt",
    desc: "Stone steps slick with rot. Bones crunch underfoot. Something heavy breathes.",
    exits: { up: "graveyard" },
    biome: "vault",
    depth: 0,
  },
];

export function makeMob(template: MobTemplate, roomId: string): Mob {
  const id = nextMobId();
  return {
    id,
    template,
    roomId,
    hp: template.hp,
    maxHp: template.hp,
    alive: true,
    respawnAt: 0,
    engagedBy: new Set(),
  };
}

export function scaleMob(t: MobTemplate, depth: number): MobTemplate {
  if (depth <= 1) return t;
  const factor = 1 + (depth - 1) * 0.18;
  const namePrefix = depth >= 7 ? "an abyssal " : depth >= 4 ? "a deep-touched " : "";
  return {
    key: t.key,
    name: namePrefix ? namePrefix + t.name.replace(/^a |^an /, "") : t.name,
    hp: Math.max(t.hp, Math.floor(t.hp * factor)),
    damage: [Math.floor(t.damage[0] * factor), Math.floor(t.damage[1] * factor)],
    xp: Math.floor(t.xp * factor),
    flavor: t.flavor,
  };
}

function initSpawns() {
  for (const [roomId, keys] of Object.entries(SPAWN_RULES)) {
    for (const key of keys) {
      const t = MOB_BY_KEY[key];
      if (t) {
        const m = makeMob(t, roomId);
        mobs.set(m.id, m);
      }
    }
  }
}

function initFrontiers() {
  for (const room of Object.values(ROOMS)) {
    if (room.noFrontier) continue;
    const used = Object.keys(room.exits) as Direction[];
    const free = ALL_DIRS.filter(d => !used.includes(d));
    if (free.length === 0) continue;
    const horizontal = free.filter(d => d !== "up" && d !== "down");
    const candidates = horizontal.length ? horizontal : free;
    const dir = pick(candidates);
    (room.frontiers ??= new Set()).add(dir);
  }
}

export function seedWorld() {
  for (const r of SEED_ROOMS) {
    ROOMS[r.id] = { ...r, objects: seedObjectsForRoom(r.id) };
  }
  initSpawns();
  // Load contributor dungeons after the seed rooms exist but before frontiers,
  // so dungeon entrances claim their direction ahead of the procedural mist.
  loadDungeons();
  initFrontiers();
}
