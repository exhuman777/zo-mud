import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { startServer, stopServer, TestClient, wsUrl } from "./helpers.ts";

let port = 0;
beforeAll(async () => {
  ({ port } = await startServer({
    ZOMUD_WEATHER_TICK_MS: "9999999",
    ZOMUD_AMBIENT_TICK_MS: "9999999",
    ZOMUD_BOSS_INTERVAL: "1",
  }));
});
afterAll(async () => { await stopServer(); });

async function freshClient(): Promise<TestClient> {
  const c = new TestClient(wsUrl(port));
  await c.connect();
  await c.waitFor(t => t.includes("Town Square"));
  c.clear();
  return c;
}

describe("interactive objects", () => {
  test("examine fountain returns flavor", async () => {
    const a = await freshClient();
    a.send("examine fountain");
    const got = await a.waitFor(t => t.includes("dry"));
    expect(got.toLowerCase()).toContain("fountain");
    a.close();
  });

  test("read sign returns ZO motto", async () => {
    const a = await freshClient();
    a.send("read sign");
    const got = await a.waitFor(t => t.includes("ZO"));
    expect(got).toContain("where the road ends");
    a.close();
  });

  test("notable shows in look output", async () => {
    const a = await freshClient();
    a.send("look");
    const got = await a.waitFor(t => t.includes("Notable:"));
    expect(got).toContain("fountain");
    a.close();
  });

  test("examine missing thing rejects", async () => {
    const a = await freshClient();
    a.send("examine dragon");
    const got = await a.waitFor(t => t.includes("don't see"));
    expect(got).toContain("don't see");
    a.close();
  });

  test("dig refuse in alley reveals coin", async () => {
    const a = await freshClient();
    a.send("east"); // Market
    await a.waitFor(t => t.includes("Market Lane"));
    a.send("east"); // Alley
    await a.waitFor(t => t.includes("Crooked Alley"));
    a.clear();
    a.send("examine coin");
    const beforeDig = await a.waitFor(t => t.includes("don't see") || t.includes("coin"));
    expect(beforeDig).toContain("don't see");
    a.clear();
    a.send("dig refuse");
    await a.waitFor(t => t.toLowerCase().includes("uncover"));
    a.clear();
    a.send("look");
    const after = await a.waitFor(t => t.includes("coin"));
    expect(after.toLowerCase()).toContain("coin");
    a.close();
  });
});

describe("weather", () => {
  test("weather command returns state", async () => {
    const a = await freshClient();
    a.send("weather");
    const got = await a.waitFor(t => t.includes("Weather:"));
    expect(got).toMatch(/Weather: (clear|fog|rain|wind|storm|still)/);
    expect(got).toMatch(/changed \d+s ago/);
    a.close();
  });
});

describe("frontier expansion", () => {
  test("walk into mist creates depth-1 boss room (interval=1)", async () => {
    const a = await freshClient();
    a.send("look");
    const square = await a.waitFor(t => t.includes("Exits:"));
    // find a frontier exit direction
    const m = square.match(/(\w+) \(mist\)/);
    expect(m).toBeTruthy();
    const dir = m![1]!;
    a.clear();
    a.send(dir);
    // server sends "shimmers" then arrival
    const got = await a.waitFor(t => t.includes("[depth 1]"), 5000);
    expect(got).toContain("[depth 1]");
    // boss interval=1 means depth 1 is a boss lair
    expect(got).toContain("BOSS LAIR");
    expect(got).toContain("[BOSS]");
    a.close();
  });

  test("road stays open: wanderer can retrace from generated room back to parent", async () => {
    const a = await freshClient();
    const reverse: Record<string, string> = {
      north: "south", south: "north", east: "west", west: "east", up: "down", down: "up",
    };
    // Hunt for any seed room that still has a mist frontier, by trying each
    // direction from Town Square in turn.
    const tries = ["south", "east", "west", "north"];
    let mistFromHere: string | null = null;
    let parentName = "";
    for (const seedDir of tries) {
      a.clear();
      a.send(seedDir);
      const moved = await a.waitFor(t => t.includes("Exits:"), 2000).catch(() => "");
      if (!moved || moved.includes("can't go")) continue;
      const m = moved.match(/(\w+) \(mist\)/);
      if (m) {
        mistFromHere = m[1]!;
        const nameLine = moved.split("\n").find(l => l.trim().length > 0);
        parentName = (nameLine ?? "").trim();
        break;
      }
      a.clear();
      a.send(reverse[seedDir]!);
      await a.waitFor(t => t.includes("Town Square"), 2000).catch(() => "");
    }
    expect(mistFromHere).toBeTruthy();
    a.clear();
    a.send(mistFromHere!);
    await a.waitFor(t => t.includes("[depth 1]"), 5000);
    a.clear();
    a.send(reverse[mistFromHere!]!);
    const back = await a.waitFor(t => t.includes(parentName), 4000);
    expect(back).toContain(parentName);
    a.close();
  });

  test("world command reports lore + counts", async () => {
    const a = await freshClient();
    a.send("world");
    const got = await a.waitFor(t => t.includes("Lore engine"));
    expect(got).toContain("local");
    expect(got).toContain("Rooms total:");
    expect(got).toContain("Deepest known:");
    a.close();
  });
});

describe("score and identity", () => {
  test("score reports HP, level, depth", async () => {
    const a = await freshClient();
    a.send("score");
    const got = await a.waitFor(t => t.includes("HP:"));
    expect(got).toMatch(/HP:\s+30\/30/);
    expect(got).toMatch(/Level:\s+1/);
    expect(got).toMatch(/Deepest reached: 0/);
    a.close();
  });

  test("name change updates and broadcasts", async () => {
    const a = await freshClient();
    a.send("name testdude");
    const got = await a.waitFor(t => t.toLowerCase().includes("testdude"));
    expect(got).toContain("now known as testdude");
    a.close();
  });

  test("name collision is rejected", async () => {
    const a = await freshClient();
    const b = await freshClient();
    a.send("name claimedname");
    await a.waitFor(t => t.includes("claimedname"));
    b.send("name claimedname");
    const got = await b.waitFor(t => t.includes("already wears"));
    expect(got).toContain("already wears");
    a.close();
    b.close();
  });
});

describe("help and unknown command", () => {
  test("help prints command list", async () => {
    const a = await freshClient();
    a.send("help");
    const got = await a.waitFor(t => t.includes("Commands"));
    expect(got).toContain("Movement");
    expect(got).toContain("Combat");
    expect(got).toContain("Social");
    expect(got).toContain("Party");
    a.close();
  });

  test("unknown command is rejected", async () => {
    const a = await freshClient();
    a.send("flarbnoz");
    const got = await a.waitFor(t => t.includes("Unknown"));
    expect(got).toContain("Unknown command");
    a.close();
  });
});
