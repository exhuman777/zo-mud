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

describe("multi-player scene awareness", () => {
  test("player A sees player B in same room via 'look'", async () => {
    const { c: a, name: an } = await namedClient("aa");
    const { c: b } = await namedClient("bb");
    // Both spawn in square. A looks → should mention B.
    a.send("look");
    const got = await a.waitFor(t => t.includes("Also here:"));
    expect(got).toContain("Also here:");
    expect(got).not.toContain(an); // A is not "also here" to itself
    a.close(); b.close();
  });

  test("when B says, A in same room hears it", async () => {
    const { c: a } = await namedClient("aa");
    const { c: b, name: bn } = await namedClient("bb");
    b.send(`say hello room`);
    const got = await a.waitFor(t => t.includes("hello room"));
    expect(got).toContain(`${bn} says, "hello room"`);
    a.close(); b.close();
  });

  test("when B walks east, A sees 'leaves east'", async () => {
    const { c: a } = await namedClient("aa");
    const { c: b, name: bn } = await namedClient("bb");
    b.send("east");
    const got = await a.waitFor(t => t.includes("leaves east"));
    expect(got).toContain(`${bn} leaves east`);
    a.close(); b.close();
  });

  test("shout reaches everyone, even in different rooms", async () => {
    const { c: a, name: an } = await namedClient("aa");
    const { c: b } = await namedClient("bb");
    b.send("east");
    await b.waitFor(t => t.includes("Market Lane"));
    a.send("shout HELP");
    const got = await b.waitFor(t => t.includes("HELP"));
    expect(got).toContain(`${an} shouts: HELP`);
    a.close(); b.close();
  });
});

describe("combat", () => {
  test("attacking a rat in market deals damage", async () => {
    const { c: a } = await namedClient("aa");
    a.send("east"); // market has 2 rats
    await a.waitFor(t => t.includes("Market Lane"));
    a.clear();
    a.send("attack rat");
    const got = await a.waitFor(t => /damage/.test(t));
    expect(got.toLowerCase()).toMatch(/damage/);
    a.close();
  });

  test("flee with no target says 'aren't fighting'", async () => {
    const { c: a } = await namedClient("aa");
    a.send("flee");
    const got = await a.waitFor(t => t.includes("aren't fighting"));
    expect(got).toContain("aren't fighting");
    a.close();
  });

  test("attack non-existent mob errors", async () => {
    const { c: a } = await namedClient("aa");
    a.send("attack dragon");
    const got = await a.waitFor(t => t.includes("don't see"));
    expect(got).toContain("don't see");
    a.close();
  });
});

describe("disconnection cleanup", () => {
  test("player B disconnect — A sees 'fades from view'", async () => {
    const { c: a } = await namedClient("aa");
    const { c: b, name: bn } = await namedClient("bb");
    b.close();
    const got = await a.waitFor(t => t.includes("fades from view"));
    expect(got).toContain(`${bn} fades from view`);
    a.close();
  });
});

describe("emote", () => {
  test("emote broadcasts to room", async () => {
    const { c: a, name: an } = await namedClient("aa");
    const { c: b } = await namedClient("bb");
    a.send("emote bows deeply.");
    const got = await b.waitFor(t => t.includes("bows"));
    expect(got).toContain(`* ${an} bows deeply.`);
    a.close(); b.close();
  });

  test("colon shortcut works", async () => {
    const { c: a, name: an } = await namedClient("aa");
    const { c: b } = await namedClient("bb");
    a.send(":waves a hand.");
    const got = await b.waitFor(t => t.includes("waves a hand"));
    expect(got).toContain(`* ${an} waves a hand.`);
    a.close(); b.close();
  });
});

describe("frontier collision (concurrent travellers)", () => {
  test("two players walking the same mist arrive in the same generated room", async () => {
    const { c: a } = await namedClient("aa");
    const { c: b } = await namedClient("bb");

    // Determine the seed-square mist direction by looking from A
    a.send("look");
    const square = await a.waitFor(t => t.includes("Exits:"));
    const m = square.match(/(\w+) \(mist\)/);
    expect(m).toBeTruthy();
    const dir = m![1]!;

    a.clear();
    b.clear();
    a.send(dir);
    b.send(dir);
    await a.waitFor(t => t.includes("[depth 1]"), 6000);
    await b.waitFor(t => t.includes("[depth 1]"), 6000);

    // Both should now be in the same generated room (each sees the other "Also here").
    a.clear();
    a.send("look");
    const aRoom = await a.waitFor(t => t.includes("Also here:"));
    expect(aRoom).toContain("Also here:");
    a.close(); b.close();
  });
});
