import { describe, expect, test } from "bun:test";
import { randomObjectsForBiome } from "../src/world/objects.ts";
import { ALL_BIOMES } from "../src/types.ts";

describe("randomObjectsForBiome", () => {
  test("returns no duplicate keys at requested count", () => {
    for (let i = 0; i < 200; i++) {
      for (const biome of ALL_BIOMES) {
        const got = randomObjectsForBiome(biome, 2);
        const keys = got.map(o => o.key);
        expect(new Set(keys).size).toBe(keys.length);
      }
    }
  });

  test("caps at the biome's factory count", () => {
    const got = randomObjectsForBiome("vault", 999);
    const keys = got.map(o => o.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.length).toBeLessThanOrEqual(5);
  });

  test("returns empty for count <= 0", () => {
    expect(randomObjectsForBiome("forest", 0)).toEqual([]);
    expect(randomObjectsForBiome("forest", -1)).toEqual([]);
  });
});
