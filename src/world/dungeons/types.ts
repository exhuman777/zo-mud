import type { Direction, InteractiveObject, MobTemplate, Room } from "../../types.ts";

// A Dungeon is a self-contained bundle of hand-authored content that the world
// loads at boot. This is the front door for contributors: drop a new file in
// this folder, export a `Dungeon`, register it in `index.ts`, and the world
// grows. No other file needs to change.
//
// See CONTRIBUTING.md → "Add a dungeon" for a step-by-step walkthrough, and
// `the-honest-deep.ts` for a complete, commented example you can copy.

// Where a dungeon attaches to the existing world. The loader opens an exit
// `dir` from an already-existing room (`from`) into your dungeon's entrance
// room (`to`), and wires the reverse exit back automatically so wanderers can
// always retrace their steps.
export type DungeonEntrance = {
  from: string; // id of an existing room (e.g. "crypt", "square", "glade")
  dir: Direction; // direction of the new exit out of `from`
  to: string; // id of one of this dungeon's rooms
};

// A mob to place in a room: either a key from the shared bestiary
// (MOB_TEMPLATES in src/world/seed.ts — "rat", "goblin", "wolf", "skeleton",
// "ghoul", "bandit", "sprite") or a full custom template defined inline.
export type DungeonSpawn = string | MobTemplate;

export type Dungeon = {
  // Unique slug for your dungeon. Prefix every room id with it (e.g.
  // "honest-deep-stair") so ids never collide with another author's dungeon.
  id: string;
  // Human-readable name, shown in docs/credits. Not displayed in-game.
  name: string;
  // Optional: your handle, so the credits know who grew this corner of the world.
  author?: string;
  // Optional: one-line pitch for humans browsing the registry.
  blurb?: string;

  // The rooms that make up your dungeon. Author exits between your own rooms
  // explicitly (both directions). Interactive objects live inline on each room
  // via `room.objects`. Set `bossLair: true` for a dramatic boss room, and
  // `noFrontier: true` on any room that should NOT sprout procedural mist exits.
  rooms: Room[];

  // How the dungeon connects to the rest of the world. At least one entrance is
  // required, or no one can reach your dungeon.
  entrances: DungeonEntrance[];

  // Optional: mobs to spawn, keyed by room id.
  spawns?: Record<string, DungeonSpawn[]>;

  // Optional: ambient flavor lines, keyed by room id. The world prints one at
  // random on the ambient tick, the same way the seed town breathes.
  ambient?: Record<string, string[]>;
};

// Tiny helper so the example reads cleanly. Object identity-only; just returns
// what you pass, but documents intent and gives you a typed checkpoint.
export function defineDungeon(d: Dungeon): Dungeon {
  return d;
}
