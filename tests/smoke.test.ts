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

test("healthz reports ok with seed rooms", async () => {
  const r = await fetch(`http://localhost:${port}/healthz`);
  expect(r.ok).toBe(true);
  const j = await r.json();
  expect(j.ok).toBe(true);
  expect(j.rooms).toBeGreaterThanOrEqual(9);
  expect(j.lore).toContain("local");
});

test("client connects and sees Town Square in welcome", async () => {
  const a = new TestClient(wsUrl(port));
  await a.connect();
  await a.waitFor(t => t.includes("Town Square"));
  expect(a.text()).toContain("BASIC CONTROLS");
  expect(a.text()).toContain("wanderer");
  a.close();
});

test("look prints room name and exits", async () => {
  const a = new TestClient(wsUrl(port));
  await a.connect();
  await a.waitFor(t => t.includes("Town Square"));
  a.clear();
  a.send("look");
  const got = await a.waitFor(t => t.includes("Exits:"));
  expect(got).toContain("Town Square");
  expect(got).toContain("Exits:");
  a.close();
});

test("east moves to Market Lane", async () => {
  const a = new TestClient(wsUrl(port));
  await a.connect();
  await a.waitFor(t => t.includes("Town Square"));
  a.clear();
  a.send("east");
  await a.waitFor(t => t.includes("Market Lane"));
  expect(a.text()).toContain("Market Lane");
  a.close();
});
