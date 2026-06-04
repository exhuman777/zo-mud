import { mobs, nextGenId, ROOMS, shuffled } from "../state.ts";
import { ALL_DIRS, type Direction, type Room, REVERSE_DIR } from "../types.ts";
import { makeBossTemplate } from "./bosses.ts";
import { lore } from "./lore.ts";
import { randomObjectsForBiome } from "./objects.ts";
import { makeMob, MOB_BY_KEY, scaleMob } from "./seed.ts";

const generationLocks = new Map<string, Promise<string>>();

function bossInterval(): number {
  const v = Number(process.env.ZOMUD_BOSS_INTERVAL ?? 10);
  return Number.isFinite(v) && v >= 1 ? Math.floor(v) : 10;
}

export async function expandFrontier(parent: Room, dir: Direction): Promise<string> {
  const key = `${parent.id}:${dir}`;
  const inflight = generationLocks.get(key);
  if (inflight) return inflight;
  const already = parent.exits[dir];
  if (already) return already;

  const promise = (async (): Promise<string> => {
    const depth = (parent.depth ?? 0) + 1;
    const generated = await lore.generateRoom(parent, dir, depth);
    const newId = `gen-${nextGenId()}`;
    const incoming = REVERSE_DIR[dir];
    const interval = bossInterval();
    const isBossRoom = depth > 0 && depth % interval === 0;

    const objCount = isBossRoom ? 0 : (Math.random() < 0.6 ? 1 : Math.random() < 0.5 ? 2 : 0);
    const objects = randomObjectsForBiome(generated.biome, objCount);

    const newRoom: Room = {
      id: newId,
      name: isBossRoom ? `† ${generated.name}` : generated.name,
      desc: generated.desc,
      biome: generated.biome,
      depth,
      // Road stays open both ways — the wanderer can always retrace.
      exits: { [incoming]: parent.id },
      frontiers: new Set(),
      generated: true,
      objects: objects.length ? objects : undefined,
      bossLair: isBossRoom,
    };
    const candidates = ALL_DIRS.filter(d => d !== incoming);
    const wantTwo = !isBossRoom && depth >= 3 && Math.random() < 0.4;
    const count = wantTwo ? 2 : 1;
    for (const d of shuffled(candidates).slice(0, count)) {
      newRoom.frontiers!.add(d);
    }

    if (isBossRoom) {
      const bossT = makeBossTemplate(generated.biome, depth);
      const m = makeMob(bossT, newId);
      m.bossKill = true;
      mobs.set(m.id, m);
    } else {
      for (const k of generated.mobKeys) {
        const t = MOB_BY_KEY[k];
        if (!t) continue;
        const scaled = scaleMob(t, depth);
        const m = makeMob(scaled, newId);
        mobs.set(m.id, m);
      }
    }

    ROOMS[newId] = newRoom;
    parent.exits[dir] = newId;
    parent.frontiers?.delete(dir);
    return newId;
  })();

  generationLocks.set(key, promise);
  try {
    return await promise;
  } finally {
    generationLocks.delete(key);
  }
}
