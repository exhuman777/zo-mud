// Named NPCs — the three from the graveyard lore made flesh. They wander
// among the seed rooms, drift one step every minute or so, and answer
// 'talk <name>' with a rotating one-liner. They are not combatants. They
// are atmosphere with names.

import { c } from "./ansi.ts";
import { broadcastRoom, send } from "./social.ts";
import { players, ROOMS, pick } from "./state.ts";
import type { Direction, Player } from "./types.ts";
import { ALL_DIRS, DIR_ALIAS } from "./types.ts";

export type NPC = {
  key: string;       // lowercase id used by 'talk'
  name: string;      // display name
  shortDesc: string; // one-line presence note
  roomId: string;
  lines: string[];   // rotating 'talk' replies
  homeRooms: string[]; // they only wander among these
  lastMoveAt: number;
};

export const NPCS: Map<string, NPC> = new Map();

const SEED_NPCS: NPC[] = [
  {
    key: "bel",
    name: "Bel",
    shortDesc: "Bel stands a little apart, watching the corners.",
    roomId: "tavern",
    lines: [
      "I came back wrong, they say. They're not lying. I just don't agree which part.",
      "Don't go down through the crypt at night. Or do. The mist tells the truth either way.",
      "If you see a horse with wings, salute it. Costs nothing.",
      "I lost a coin to that fountain in the square. It was the wrong year for that coin.",
      "When the bell rings once, listen. When it rings twice, don't.",
    ],
    homeRooms: ["tavern", "loft", "square"],
    lastMoveAt: 0,
  },
  {
    key: "hara",
    name: "Hara",
    shortDesc: "Hara leans on a staff, eyes lost in some far horizon.",
    roomId: "forest",
    lines: [
      "I walked into the mist on a Tuesday. It is still Tuesday somewhere.",
      "The road back grew longer every step. So I stopped counting.",
      "There is a glade with one warm stone. Don't sit on it. Don't not sit on it.",
      "If a wolf greets you by name, leave the name behind and run.",
      "Depth is honest. The square is not. Both have their uses.",
    ],
    homeRooms: ["forest", "glade", "square"],
    lastMoveAt: 0,
  },
  {
    key: "tiv",
    name: "Tiv",
    shortDesc: "Tiv hums a half-remembered tune, fingers tapping a phantom string.",
    roomId: "square",
    lines: [
      "I am still owed a song. From whom? That's the question, isn't it.",
      "The bard at the tavern knows three of my verses and refuses the fourth.",
      "Sing in the graveyard once. Just once. Quietly. They prefer it.",
      "Every mist I've crossed cost me a chord. I have eleven left.",
      "If you find a locket in the glade, leave it. It's holding something in.",
    ],
    homeRooms: ["square", "market", "graveyard"],
    lastMoveAt: 0,
  },
];

export function seedNpcs() {
  NPCS.clear();
  for (const n of SEED_NPCS) NPCS.set(n.key, { ...n, lastMoveAt: Date.now() });
}

export function npcsInRoom(roomId: string): NPC[] {
  const out: NPC[] = [];
  for (const n of NPCS.values()) if (n.roomId === roomId) out.push(n);
  return out;
}

export function findNpcInRoom(roomId: string, query: string): NPC | null {
  const q = query.toLowerCase();
  for (const n of npcsInRoom(roomId)) {
    if (n.key === q || n.name.toLowerCase() === q) return n;
  }
  return null;
}

const npcLineCursor = new Map<string, number>();
export function talkTo(p: Player, query: string): boolean {
  if (!query) {
    const here = npcsInRoom(p.roomId);
    if (here.length === 0) {
      send(p, c("No one to talk to here.", "yellow"));
      return true;
    }
    const names = here.map(n => c(n.name, "brightMagenta")).join(c(", ", "dim"));
    send(p, c("Talk to whom? Here: ", "yellow") + names);
    send(p, c(`Try 'talk ${here[0]!.key}'.`, "dim"));
    return true;
  }
  const npc = findNpcInRoom(p.roomId, query);
  if (!npc) {
    // Maybe the player meant another player — let the caller handle that.
    return false;
  }
  const cursor = npcLineCursor.get(npc.key) ?? 0;
  const line = npc.lines[cursor % npc.lines.length] ?? "...";
  npcLineCursor.set(npc.key, cursor + 1);
  send(p, c(`${npc.name} says, `, "brightMagenta") + c(`"${line}"`, "magenta"));
  broadcastRoom(p.roomId,
    c(`${p.name} speaks with ${npc.name}.`, "dim"), p.id);
  return true;
}

// Wandering — moves one NPC at a time when called.
export function startNpcWander(intervalMs: number) {
  setInterval(() => {
    for (const npc of NPCS.values()) {
      if (Math.random() > 0.35) continue;
      const here = ROOMS[npc.roomId];
      if (!here) continue;
      // Pick an adjacent home room.
      const choices: { dir: Direction; toId: string }[] = [];
      for (const d of ALL_DIRS) {
        const toId = here.exits[d];
        if (toId && npc.homeRooms.includes(toId)) choices.push({ dir: d, toId });
      }
      if (!choices.length) continue;
      const choice = pick(choices);
      const fromId = npc.roomId;
      npc.roomId = choice.toId;
      npc.lastMoveAt = Date.now();
      broadcastRoom(fromId, c(`${npc.name} wanders ${choice.dir}.`, "dim"));
      const reverse: Record<Direction, Direction> = {
        north: "south", south: "north", east: "west", west: "east", up: "down", down: "up",
      };
      broadcastRoom(choice.toId, c(`${npc.name} arrives from the ${reverse[choice.dir]}.`, "dim"));
    }
  }, Math.max(5_000, intervalMs));
}

// Match a query against an NPC anywhere — used by 'examine' etc.
export function findNpcAnywhereByName(name: string): NPC | null {
  const q = name.toLowerCase();
  for (const n of NPCS.values()) {
    if (n.key === q || n.name.toLowerCase() === q) return n;
  }
  return null;
}

// Prevent unused import warnings.
void DIR_ALIAS;
