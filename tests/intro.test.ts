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

test("intro shows basic-controls box and starter quests", async () => {
  const a = new TestClient(wsUrl(port));
  await a.connect();
  await a.waitFor(t => t.includes("Town Square"));
  const t = a.text();
  expect(t).toContain("BASIC CONTROLS");
  expect(t).toContain("First Steps");
  expect(t).toContain("First Blood");
  expect(t).toContain("Enter The Pegasus Tavern");
  a.close();
});

test("server pushes a map control frame on connect", async () => {
  const a = new TestClient(wsUrl(port));
  await a.connect();
  await a.waitFor(t => t.includes("Town Square"));
  const raw = a.raw();
  // control frames begin with 0x1f and contain JSON
  const mapFrames = raw.split("\x1f").filter(s => s.includes('"type":"map"'));
  expect(mapFrames.length).toBeGreaterThan(0);
  const json = JSON.parse(mapFrames[0]!.split("\n")[0]!);
  expect(json.type).toBe("map");
  expect(json.cells).toBeDefined();
  // origin cell should be the player's room (current=true)
  const origin = json.cells[json.origin.y * json.w + json.origin.x];
  expect(origin).toBeTruthy();
  expect(origin.current).toBe(true);
  expect(origin.id).toBe("square");
  a.close();
});

test("first-steps quest progresses on entering tavern", async () => {
  const a = new TestClient(wsUrl(port));
  await a.connect();
  await a.waitFor(t => t.includes("Town Square"));
  a.clear();
  a.send("north");
  await a.waitFor(t => t.includes("Pegasus Tavern"));
  await a.waitFor(t => t.includes("First Steps:") && t.includes("Enter The Pegasus Tavern"));
  a.close();
});

test("first-blood quest completes after killing rats in market", async () => {
  const a = new TestClient(wsUrl(port));
  await a.connect();
  await a.waitFor(t => t.includes("Town Square"));
  a.clear();
  a.send("east");
  await a.waitFor(t => t.includes("Market Lane"));
  await a.waitFor(t => t.includes("First Blood:") && t.includes("Walk east"));
  a.clear();
  // Spam attack until at least one rat is dead. Rats cap at 8 hp; player damage 3-6.
  for (let i = 0; i < 30; i++) {
    a.send("attack rat");
    await Bun.sleep(50);
    const t = a.text();
    if (t.includes("Quest complete: First Blood")) break;
  }
  expect(a.text()).toContain("Quest complete: First Blood");
  a.close();
});

test("'map' command renders an ASCII grid", async () => {
  const a = new TestClient(wsUrl(port));
  await a.connect();
  await a.waitFor(t => t.includes("Town Square"));
  a.clear();
  a.send("map");
  const got = await a.waitFor(t => t.includes("=== Map ==="));
  expect(got).toContain("@");
  a.close();
});
