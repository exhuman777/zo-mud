import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { startServer, stopServer, TestClient, wsUrl } from "./helpers.ts";

let port = 0;
beforeAll(async () => {
  ({ port } = await startServer({
    ZOMUD_WEATHER_TICK_MS: "9999999",
    ZOMUD_AMBIENT_TICK_MS: "9999999",
  }));
});
afterAll(async () => { await stopServer(); });

let nameCounter = 1;
async function namedClient(prefix: string): Promise<{ c: TestClient; name: string }> {
  const c = new TestClient(wsUrl(port));
  await c.connect();
  await c.waitFor(t => t.includes("Town Square"));
  const name = `${prefix}${nameCounter++}`;
  c.send(`name ${name}`);
  await c.waitFor(t => t.includes(`now known as ${name}`));
  c.clear();
  return { c, name };
}

async function inArena(prefix: string) {
  const { c, name } = await namedClient(prefix);
  c.send("up");
  await c.waitFor(t => t.includes("Town Hall Arena"));
  c.clear();
  return { c, name };
}

describe("arena room basics", () => {
  test("Town Square exposes 'up' to arena", async () => {
    const { c } = await namedClient("scout");
    c.send("look");
    const got = await c.waitFor(t => t.includes("Exits:"));
    expect(got).toContain("up");
    c.close();
  });

  test("walking up enters Town Hall Arena and shows PvP hint", async () => {
    const { c } = await namedClient("scout");
    c.send("up");
    const got = await c.waitFor(t => t.includes("Town Hall Arena"));
    expect(got).toContain("PvP");
    expect(got).toContain("challenge <name>");
    c.close();
  });

  test("arena has no mist exit", async () => {
    const { c } = await inArena("scout");
    c.send("look");
    const got = await c.waitFor(t => t.includes("Exits:"));
    expect(got).not.toContain("(mist)");
    c.close();
  });

  test("arena plaque is examinable", async () => {
    const { c } = await inArena("scout");
    c.send("examine plaque");
    const got = await c.waitFor(t => t.includes("First blood"));
    expect(got).toContain("strike");
    c.close();
  });
});

describe("challenge flow", () => {
  test("can't challenge from outside arena", async () => {
    const { c, name } = await namedClient("alice");
    const { c: b } = await namedClient("bob");
    c.send(`challenge ${name}_no_one`);
    // Just send any challenge, should be rejected by location check first.
    c.send("challenge anyone");
    const got = await c.waitFor(t => t.includes("Town Hall Arena"));
    expect(got).toContain("Walk 'up'");
    c.close(); b.close();
  });

  test("challenge then accept starts a duel", async () => {
    const { c: a, name: aliceName } = await inArena("alice");
    const { c: b, name: bobName } = await inArena("bob");
    a.send(`challenge ${bobName}`);
    const aGot = await a.waitFor(t => t.includes("First blood"));
    expect(aGot).toContain(bobName);
    const bGot = await b.waitFor(t => t.includes("challenges you"));
    expect(bGot).toContain(aliceName);
    b.clear();
    b.send("accept");
    const dGot = await b.waitFor(t => t.includes("DUEL BEGINS"));
    expect(dGot).toContain(aliceName);
    expect(dGot).toContain(bobName);
    a.close(); b.close();
  });

  test("decline ends the challenge cleanly", async () => {
    const { c: a } = await inArena("alice");
    const { c: b, name: bobName } = await inArena("bob");
    a.send(`challenge ${bobName}`);
    await b.waitFor(t => t.includes("challenges you"));
    b.clear();
    b.send("decline");
    const got = await a.waitFor(t => t.includes("declines"));
    expect(got).toContain("declines your challenge");
    a.close(); b.close();
  });
});

describe("duel resolution", () => {
  test("a duel can complete via repeated strike vs feint", async () => {
    const { c: a, name: aliceName } = await inArena("alice");
    const { c: b, name: bobName } = await inArena("bob");
    a.send(`challenge ${bobName}`);
    await b.waitFor(t => t.includes("challenges you"));
    b.send("accept");
    await a.waitFor(t => t.includes("DUEL BEGINS"));
    await b.waitFor(t => t.includes("DUEL BEGINS"));

    // alice always strikes, bob always feints — strike beats feint, alice should win in ≤5 rounds.
    let done = false;
    for (let i = 0; i < 8 && !done; i++) {
      a.send("strike");
      b.send("feint");
      // wait either end-of-duel or transition to next round
      const startedRound = i + 2;
      const result = await a.waitFor(
        t => t.includes("Victory") || t.includes("Defeat") || t.includes(`-- Round ${startedRound}`),
        4000
      );
      if (result.includes("Victory") || result.includes("Defeat")) done = true;
    }
    expect(done).toBe(true);
    expect(a.text()).toContain("Victory");
    expect(b.text()).toContain("Defeat");
    a.close(); b.close();
  }, 30000);

  test("yield forfeits the duel; opponent wins by default", async () => {
    const { c: a, name: aliceName } = await inArena("alice");
    const { c: b, name: bobName } = await inArena("bob");
    a.send(`challenge ${bobName}`);
    await b.waitFor(t => t.includes("challenges you"));
    b.send("accept");
    await b.waitFor(t => t.includes("DUEL BEGINS"));
    a.clear(); b.clear();
    a.send("yield");
    const aGot = await a.waitFor(t => t.includes("lower your blade") || t.includes("Defeat"));
    expect(aGot).toContain("blade");
    const bGot = await b.waitFor(t => t.includes("flees") || t.includes("Victory"));
    expect(bGot).toMatch(/flees|Victory/);
    a.close(); b.close();
  }, 10000);
});

describe("movement during duel", () => {
  test("can't leave arena while in a duel", async () => {
    const { c: a, name: aliceName } = await inArena("alice");
    const { c: b, name: bobName } = await inArena("bob");
    a.send(`challenge ${bobName}`);
    await b.waitFor(t => t.includes("challenges you"));
    b.send("accept");
    await a.waitFor(t => t.includes("DUEL BEGINS"));
    a.clear();
    a.send("down");
    const got = await a.waitFor(t => t.includes("see it through") || t.includes("duel"));
    expect(got).toContain("duel");
    a.close(); b.close();
  });
});

describe("arena leaderboard", () => {
  test("'arena top' is reachable and renders header", async () => {
    const { c } = await inArena("scout");
    c.send("arena top");
    const got = await c.waitFor(t => t.includes("Arena Leaderboard"));
    expect(got).toContain("Arena Leaderboard");
    c.close();
  });

  test("'arena' shows status", async () => {
    const { c } = await inArena("scout");
    c.send("arena");
    const got = await c.waitFor(t => t.includes("Town Hall Arena"));
    expect(got).toContain("Commands:");
    c.close();
  });
});

describe("examine without target", () => {
  test("bare 'examine' lists nouns in the room", async () => {
    const { c } = await namedClient("scout");
    c.send("examine");
    const got = await c.waitFor(t => t.includes("You can examine"));
    expect(got).toContain("fountain");
    expect(got).toContain("sign");
    c.close();
  });
});
