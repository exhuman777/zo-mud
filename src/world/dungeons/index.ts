import { mobs, ROOMS } from "../../state.ts";
import { REVERSE_DIR, type Room } from "../../types.ts";
import { makeMob, MOB_BY_KEY, scaleMob } from "../seed.ts";
import { mergeRoomAmbient } from "../weather.ts";
import type { Dungeon } from "./types.ts";
import { theHonestDeep } from "./the-honest-deep.ts";

// ─────────────────────────────────────────────────────────────────────────────
//  THE DUNGEON REGISTRY
//
//  This array is the ONE place you edit to add a dungeon. Write your dungeon in
//  its own file (copy the-honest-deep.ts), import it here, and append it below.
//  The loader does the rest at boot: registers your rooms, opens the entrance
//  out of the existing world, spawns your mobs, and merges your ambient lines.
// ─────────────────────────────────────────────────────────────────────────────
export const DUNGEONS: Dungeon[] = [
  theHonestDeep,
  // ← add your dungeon here
];

// Defensive copy so loading a dungeon never mutates the imported module object
// (matters when the loader runs more than once, e.g. across tests).
function cloneRoom(r: Room): Room {
  return {
    ...r,
    exits: { ...r.exits },
    objects: r.objects?.map(o => ({
      ...o,
      aliases: o.aliases ? [...o.aliases] : undefined,
      actions: { ...o.actions },
    })),
  };
}

// Called once by seedWorld(), AFTER the seed rooms exist but BEFORE frontiers
// are assigned — so a dungeon entrance claims its direction before the frontier
// pass would have handed that direction to a procedural mist exit.
export function loadDungeons() {
  for (const d of DUNGEONS) registerDungeon(d);
}

function registerDungeon(d: Dungeon) {
  // 1) Register rooms. Ids are global, so collisions are a hard error — prefix
  //    every room id with your dungeon id to stay clear of other authors.
  for (const room of d.rooms) {
    if (ROOMS[room.id]) {
      throw new Error(
        `Dungeon "${d.id}": room id "${room.id}" collides with an existing room. ` +
        `Prefix all room ids with your dungeon id (e.g. "${d.id}-${room.id}").`,
      );
    }
    ROOMS[room.id] = cloneRoom(room);
  }

  // 2) Graft entrances onto the existing world, wiring the reverse exit so
  //    wanderers can always retrace their steps back out.
  for (const e of d.entrances) {
    const from = ROOMS[e.from];
    if (!from) throw new Error(`Dungeon "${d.id}": entrance "from" room "${e.from}" does not exist.`);
    const to = ROOMS[e.to];
    if (!to) throw new Error(`Dungeon "${d.id}": entrance "to" room "${e.to}" is not one of this dungeon's rooms.`);
    from.exits[e.dir] = e.to;
    const back = REVERSE_DIR[e.dir];
    if (!to.exits[back]) to.exits[back] = e.from;
  }

  // 3) Spawn mobs. A string resolves against the shared bestiary and is scaled
  //    to the room's depth (matching the procedural world); a full template is
  //    placed exactly as written (custom bosses keep their authored stats).
  if (d.spawns) {
    for (const [roomId, list] of Object.entries(d.spawns)) {
      if (!ROOMS[roomId]) {
        throw new Error(`Dungeon "${d.id}": spawn target room "${roomId}" does not exist.`);
      }
      const depth = ROOMS[roomId]?.depth ?? 1;
      for (const spec of list) {
        if (typeof spec === "string") {
          const template = MOB_BY_KEY[spec];
          if (!template) {
            throw new Error(`Dungeon "${d.id}": spawn "${spec}" in "${roomId}" is not a known bestiary key.`);
          }
          const m = makeMob(scaleMob(template, depth), roomId);
          mobs.set(m.id, m);
        } else {
          const m = makeMob(spec, roomId);
          mobs.set(m.id, m);
        }
      }
    }
  }

  // 4) Hand ambient flavor to the weather loop, which prints it on its tick.
  if (d.ambient) mergeRoomAmbient(d.ambient);
}
