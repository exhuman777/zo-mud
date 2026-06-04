import { pick } from "../state.ts";
import type { Biome, MobTemplate } from "../types.ts";

type BossDef = { key: string; name: string; flavor: string };

const BOSSES_BY_BIOME: Record<Biome, BossDef[]> = {
  forest: [
    { key: "antlered", name: "the Antlered Witness", flavor: "stands too still, watching with too many eyes" },
    { key: "thornking", name: "the Thorn King", flavor: "wears a crown that grows downward into the soil" },
  ],
  ruin: [
    { key: "lichlord", name: "the Lich Bound in Iron", flavor: "drags chains that have not been chains for a long time" },
    { key: "lastwarden", name: "the Last Warden", flavor: "salutes you with a hand that is mostly bone" },
  ],
  cave: [
    { key: "echoeater", name: "the Echo-Eater", flavor: "swallows every sound you make and saves them" },
    { key: "stonemother", name: "the Stone Mother", flavor: "births new dark from her own slow breath" },
  ],
  shore: [
    { key: "drowned", name: "the Drowned Captain", flavor: "still sails the boat that killed him" },
    { key: "tidewight", name: "the Tide-Wight", flavor: "is patient as the sea, and as cold" },
  ],
  waste: [
    { key: "saltking", name: "the Salt King", flavor: "rules a kingdom that has forgotten his name" },
    { key: "ashherald", name: "the Ash Herald", flavor: "carries news no one will live long enough to hear" },
  ],
  swamp: [
    { key: "fenmother", name: "the Fen Mother", flavor: "smiles, and her smile is wider than her face" },
    { key: "willmaster", name: "the Master of Wisps", flavor: "leads the lights from somewhere just out of sight" },
  ],
  mountain: [
    { key: "stormbound", name: "the Storm-Bound Hermit", flavor: "has been waiting on this peak longer than the peak has stood" },
    { key: "cloudreaver", name: "the Cloud-Reaver", flavor: "has wings the colour of weather" },
  ],
  vault: [
    { key: "sleepingone", name: "the Sleeping One", flavor: "is not asleep, but is not awake either" },
    { key: "namestealer", name: "the Name-Stealer", flavor: "knows what to call you, and that is the danger" },
  ],
  mire: [
    { key: "blackwater", name: "the Black-Water Queen", flavor: "rises from the reflection that is not yours" },
  ],
  field: [
    { key: "scarecrow", name: "the Scarecrow King", flavor: "is mostly straw, except where it counts" },
  ],
};

export function makeBossTemplate(biome: Biome, depth: number): MobTemplate {
  const def = pick(BOSSES_BY_BIOME[biome] ?? BOSSES_BY_BIOME.ruin);
  const tier = Math.max(1, Math.floor(depth / 5));
  const baseHp = 80 + depth * 8;
  const baseDamage: [number, number] = [6 + tier, 12 + tier * 2];
  const baseXp = 200 + depth * 30;
  return {
    key: `boss-${def.key}`,
    name: def.name,
    flavor: def.flavor,
    hp: baseHp,
    damage: baseDamage,
    xp: baseXp,
    boss: true,
  };
}

export const BOSS_RESPAWN_MS = 5 * 60 * 1000;
