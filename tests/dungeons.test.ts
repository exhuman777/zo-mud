import { afterAll, beforeAll, expect, test } from "bun:test";
import { startServer, stopServer, TestClient, wsUrl } from "./helpers.ts";

let port = 0;
beforeAll(async () => {
  ({ port } = await startServer({
    ZOMUD_WEATHER_TICK_MS: "9999999",
    ZOMUD_AMBIENT_TICK_MS: "9999999",
  }));
});
afterAll(async () => { await stopServer(); });

// The example dungeon (the-honest-deep.ts) grafts a `down` exit onto the
// existing Sunken Crypt. If a contributor's dungeon loads correctly, a player
// can walk straight in from the seed world and reach the boss lair.
test("the example dungeon grafts onto the crypt and is walkable to its boss", async () => {
  const a = new TestClient(wsUrl(port));
  await a.connect();
  await a.waitFor(t => t.includes("Town Square"));

  // square → graveyard → crypt → into the dungeon.
  a.send("south");
  await a.waitFor(t => t.includes("Old Graveyard"));
  a.send("down");
  await a.waitFor(t => t.includes("Sunken Crypt"));

  a.clear();
  a.send("down");
  const stair = await a.waitFor(t => t.includes("The Honest Stair"));
  expect(stair).toContain("The Honest Stair");

  // Descend to the forge and confirm the inline custom boss is present.
  a.send("down");
  await a.waitFor(t => t.includes("Landing of the Fourth Note"));
  a.clear();
  a.send("down");
  const forge = await a.waitFor(t => t.includes("Wing-Smith's Forge"));
  expect(forge).toContain("lifts the chisel"); // the boss's flavor line

  a.close();
});

test("the dungeon entrance wires a reverse exit back out of the crypt", async () => {
  const a = new TestClient(wsUrl(port));
  await a.connect();
  await a.waitFor(t => t.includes("Town Square"));

  a.send("south");
  await a.waitFor(t => t.includes("Old Graveyard"));
  a.send("down");
  await a.waitFor(t => t.includes("Sunken Crypt"));
  a.send("down");
  await a.waitFor(t => t.includes("The Honest Stair"));

  // The loader auto-wires 'up' back to the crypt even though the entrance only
  // declared a 'down'.
  a.clear();
  a.send("up");
  const back = await a.waitFor(t => t.includes("Sunken Crypt"));
  expect(back).toContain("Sunken Crypt");

  a.close();
});
