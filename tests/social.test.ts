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

describe("whispers", () => {
  test("alice whispers bob; bob hears it", async () => {
    const { c: a, name: aliceName } = await namedClient("alice");
    const { c: b, name: bobName } = await namedClient("bob");
    a.send(`whisper ${bobName} hello there`);
    const aGot = await a.waitFor(t => t.includes("You whisper"));
    expect(aGot).toContain(`You whisper to ${bobName}, "hello there"`);
    const bGot = await b.waitFor(t => t.includes("whispers"));
    expect(bGot).toContain(`${aliceName} whispers, "hello there"`);
    a.close(); b.close();
  });

  test("reply uses last whisperer", async () => {
    const { c: a } = await namedClient("alice");
    const { c: b, name: bobName } = await namedClient("bob");
    a.send(`whisper ${bobName} hi`);
    await b.waitFor(t => t.includes("hi"));
    b.clear();
    b.send("reply hello back");
    const got = await a.waitFor(t => t.includes("hello back"));
    expect(got).toContain(`whispers, "hello back"`);
    a.close(); b.close();
  });

  test("whisper to nobody errors", async () => {
    const { c: a } = await namedClient("alice");
    a.send("whisper noone_xyz hi");
    const got = await a.waitFor(t => t.includes("No one named"));
    expect(got).toContain("No one named");
    a.close();
  });

  test("reply with no prior whisper errors", async () => {
    const { c: a } = await namedClient("alice");
    a.send("reply hi");
    const got = await a.waitFor(t => t.includes("No one has whispered"));
    expect(got).toContain("No one has whispered");
    a.close();
  });
});

describe("channels", () => {
  test("/global broadcasts to all listeners", async () => {
    const { c: a } = await namedClient("alice");
    const { c: b } = await namedClient("bob");
    a.send("/global hello world");
    const got = await b.waitFor(t => t.includes("hello world"));
    expect(got).toContain("[global]");
    expect(got).toContain("hello world");
    a.close(); b.close();
  });

  test("mute then /global doesn't reach", async () => {
    const { c: a } = await namedClient("alice");
    const { c: b } = await namedClient("bob");
    b.send("mute global");
    await b.waitFor(t => t.includes("mute /global"));
    b.clear();
    a.send("/global secret");
    await new Promise(r => setTimeout(r, 250));
    expect(b.text()).not.toContain("secret");
    b.send("unmute global");
    await b.waitFor(t => t.includes("tune in"));
    a.close(); b.close();
  });

  test("channels status lists all three", async () => {
    const { c: a } = await namedClient("alice");
    a.send("channels");
    const got = await a.waitFor(t => t.includes("Channels"));
    expect(got).toContain("/global");
    expect(got).toContain("/trade");
    expect(got).toContain("/lfg");
    a.close();
  });

  test("/badchannel returns unknown", async () => {
    const { c: a } = await namedClient("alice");
    a.send("/nope hi");
    const got = await a.waitFor(t => t.includes("Unknown channel"));
    expect(got).toContain("Unknown channel");
    a.close();
  });
});

describe("bio + who + leaderboard", () => {
  test("set bio and see in who", async () => {
    const { c: a } = await namedClient("alice");
    a.send("bio I am here briefly.");
    await a.waitFor(t => t.includes("Bio set"));
    a.clear();
    a.send("who");
    const got = await a.waitFor(t => t.includes("online"));
    expect(got).toContain("I am here briefly.");
    a.close();
  });

  test("bio without args shows current bio", async () => {
    const { c: a } = await namedClient("alice");
    a.send("bio");
    const got = await a.waitFor(t => t.includes("Bio:"));
    expect(got).toContain("(none)");
    a.close();
  });

  test("leaderboard lists current players", async () => {
    const { c: a } = await namedClient("alice");
    a.send("leaderboard");
    const got = await a.waitFor(t => t.includes("Leaderboard"));
    expect(got).toContain("Leaderboard");
    expect(got).toMatch(/lvl 1|deepest 0/);
    a.close();
  });
});

describe("parties", () => {
  test("form / invite / accept / chat / leave", async () => {
    const { c: a } = await namedClient("alice");
    const { c: b, name: bobName } = await namedClient("bob");

    a.send("party form");
    await a.waitFor(t => t.includes("Party formed"));

    a.send(`party invite ${bobName}`);
    await a.waitFor(t => t.includes(`Invited ${bobName}`));
    await b.waitFor(t => t.includes("invites you to a party"));

    b.send("party accept");
    await b.waitFor(t => t.includes("join"));
    await a.waitFor(t => t.includes("joins the party"));

    a.clear(); b.clear();
    a.send("/party hi team");
    const aGot = await a.waitFor(t => t.includes("hi team"));
    expect(aGot).toContain("[party]");
    const bGot = await b.waitFor(t => t.includes("hi team"));
    expect(bGot).toContain("[party]");

    b.clear();
    b.send("party");
    const status = await b.waitFor(t => t.includes("Party #"));
    expect(status).toContain("[leader]");

    b.clear();
    b.send("party leave");
    await b.waitFor(t => t.includes("leave"));

    a.close(); b.close();
  });

  test("invite without forming party errors", async () => {
    const { c: a } = await namedClient("alice");
    a.send("party invite nobody");
    const got = await a.waitFor(t => t.includes("aren't in a party"));
    expect(got).toContain("aren't in a party");
    a.close();
  });

  test("leader leaving disbands party", async () => {
    const { c: a } = await namedClient("alice");
    const { c: b, name: bobName } = await namedClient("bob");
    a.send("party form");
    await a.waitFor(t => t.includes("Party formed"));
    a.send(`party invite ${bobName}`);
    await b.waitFor(t => t.includes("invites you"));
    b.send("party accept");
    await b.waitFor(t => t.includes("join"));
    b.clear();
    a.send("party leave");
    const got = await b.waitFor(t => t.includes("disband"));
    expect(got).toContain("disband");
    a.close(); b.close();
  });
});
