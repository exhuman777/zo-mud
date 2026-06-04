# Zo MUD Deepening — World + Social Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add interactive objects, weather, depth bosses, secrets (C — world) plus whispers, channels, parties, /who bios, leaderboards (B — social) to Zo MUD, with e2e tests covering both subsystems.

**Architecture:** Decompose the monolithic `server.ts` into focused modules under `src/`. Keep all state in-memory (no persistence). Add a tick-driven weather/event system. Spawn a depth boss every 10 depths via the frontier expander. Parties share XP and broadcast to a private channel. Tests use `bun:test` with a real WS server on a random port and a small in-process WS client harness.

**Tech Stack:** Bun + WebSocket + TypeScript (no new deps). `bun:test` for tests.

---

## File Structure

```
zo-mud/
  src/
    ansi.ts          # color helpers (extracted from server.ts)
    types.ts         # shared types: Direction, Room, Mob, Player, Party, Channel...
    state.ts         # global mutable state singletons + accessors
    world/
      biomes.ts      # biome banks, drift graph (was BIOMES const)
      seed.ts        # seed rooms, frontiers, mob spawns
      lore.ts        # LoreGen interface + Local/OpenRouter/Hybrid
      frontier.ts    # expandFrontier, depth-boss insertion
      objects.ts     # interactive objects per biome/seed-room
      weather.ts     # weather state machine + ambient ticks
      bosses.ts      # boss templates and depth triggers
    social.ts        # parties, channels, whispers, bios, leaderboard
    combat.ts        # combat math, party XP split
    commands.ts      # command dispatch + handlers
    server.ts        # WS + HTTP bootstrap (entry point)
  tests/
    helpers.ts       # WS test client + server bootstrap
    world.test.ts    # interactive objects, weather, frontier, bosses
    social.test.ts   # whispers, channels, /who bios, parties, leaderboard
    e2e.test.ts      # multi-player end-to-end scenarios
  package.json       # add `test` script: `bun test`
```

The current `server.ts` becomes `src/server.ts` after Task 1 splits it.

---

## Task 1: Decompose `server.ts` into modules (no behavior change)

**Files:**
- Create: `src/ansi.ts`, `src/types.ts`, `src/state.ts`, `src/world/biomes.ts`, `src/world/seed.ts`, `src/world/lore.ts`, `src/world/frontier.ts`, `src/combat.ts`, `src/commands.ts`, `src/server.ts`
- Modify: `index.ts` to re-export the new entry, `package.json` (add `test` script and `main`)
- Delete (after verifying parity): root `server.ts`

- [ ] **Step 1.1: Move ANSI helpers**

Create `src/ansi.ts` exporting `C`, `c`, `stripAnsi` (lines 14-28 of current `server.ts`).

- [ ] **Step 1.2: Move types**

Create `src/types.ts` exporting `Direction`, `DIR_ALIAS`, `ALL_DIRS`, `REVERSE_DIR`, `Biome`, `Room`, `MobTemplate`, `Mob`, `Player` (lines 31-96).

- [ ] **Step 1.3: Move state singletons**

Create `src/state.ts` exporting:

```ts
import type { Mob, Player, Room } from "./types.ts";
export const ROOMS: Record<string, Room> = {};
export const players = new Map<number, Player>();
export const mobs = new Map<number, Mob>();
export const ids = { player: 1, mob: 1, gen: 1 };
export function nextPlayerId() { return ids.player++; }
export function nextMobId() { return ids.mob++; }
export function nextGenId() { return ids.gen++; }
```

- [ ] **Step 1.4: Move biomes / lore / seed / frontier**

- `src/world/biomes.ts` — `ALL_BIOMES`, `BIOMES` (lines 277-417)
- `src/world/seed.ts` — `MOB_TEMPLATES`, `MOB_BY_KEY`, `SPAWN_RULES`, seed `ROOMS` data, `initSpawns()`, `initFrontiers()`, `RESPAWN_MS`, plus helpers `pick`, `shuffled`, `makeMob`, `scaleMob`. Mutate the `ROOMS` from `state.ts` (so `seed.ts` populates it on import via an explicit `seedWorld()` function called once in `server.ts`).
- `src/world/lore.ts` — `GeneratedRoom`, `LoreGen`, `LocalLoreGen`, `OpenRouterLoreGen`, `HybridLoreGen`, `lore` singleton.
- `src/world/frontier.ts` — `expandFrontier`, `generationLocks`.

- [ ] **Step 1.5: Move messaging + combat + commands + server**

- Inline messaging helpers (`send`, `sendRaw`, `broadcastRoom`, `broadcastAll`) into `src/social.ts` (created empty in this task) so social features can extend them later. For Task 1 just put them in `src/social.ts` exported.
- `src/combat.ts` — `rollDmg`, `attackMob`, `levelCheck`, `mobAttack`, `handleDeath`. Imports `send`/`broadcastRoom` from `social.ts`.
- `src/commands.ts` — `findMobInRoom`, `HELP`, `handleCommand`, `doSay`, `doEmote`, `doGo`. Imports `describeRoom` (for now still here; will move to `world/render.ts` later if needed).
- `src/server.ts` — `Bun.serve` setup + tick loop + `console.log` calls. Keep `describeRoom` here for now.

- [ ] **Step 1.6: Update `index.ts` and `package.json`**

`index.ts`:
```ts
import "./src/server.ts";
```

`package.json` — add:
```json
"main": "index.ts",
"scripts": {
  "start": "bun index.ts",
  "dev": "bun --hot index.ts",
  "test": "bun test"
}
```

- [ ] **Step 1.7: Run server, verify parity**

```bash
cd /home/workspace/zo-mud && PORT=18080 bun index.ts &
sleep 1
curl -s http://localhost:18080/healthz | jq .
kill %1
```

Expected: `{"ok":true,"players":0,"mobs":>0,"rooms":9,...}`. Same as before.

- [ ] **Step 1.8: Delete the old root `server.ts`**

```bash
rm /home/workspace/zo-mud/server.ts
```

- [ ] **Step 1.9: Commit**

```bash
cd /home/workspace/zo-mud && git add -A && git commit -m "refactor: split server.ts into src/ modules"
```

---

## Task 2: Test harness (WS client + server bootstrap)

**Files:**
- Create: `tests/helpers.ts`, `tests/smoke.test.ts`

- [ ] **Step 2.1: Write the helper**

`tests/helpers.ts`:

```ts
import { spawn, type Subprocess } from "bun";

export type WSMessage = string;

export class TestClient {
  private ws!: WebSocket;
  public received: string[] = [];
  public ready: Promise<void>;
  private resolveReady!: () => void;

  constructor(private url: string) {
    this.ready = new Promise((r) => (this.resolveReady = r));
  }

  async connect(): Promise<void> {
    this.ws = new WebSocket(this.url);
    this.ws.addEventListener("message", (ev) => {
      this.received.push(String(ev.data));
    });
    await new Promise<void>((resolve, reject) => {
      this.ws.addEventListener("open", () => resolve(), { once: true });
      this.ws.addEventListener("error", (e) => reject(e), { once: true });
    });
    this.resolveReady();
  }

  send(line: string) {
    this.ws.send(line + "\n");
  }

  /** Wait until `predicate(stripAnsi(joined))` returns truthy or timeout (ms). */
  async waitFor(predicate: (text: string) => boolean, timeout = 2000): Promise<string> {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      const joined = this.received.join("");
      if (predicate(stripAnsi(joined))) return joined;
      await Bun.sleep(20);
    }
    throw new Error(`waitFor timeout. Got: ${stripAnsi(this.received.join("")).slice(-400)}`);
  }

  clear() { this.received = []; }
  close() { try { this.ws.close(); } catch {} }
}

export const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");

let proc: Subprocess | null = null;
let port = 0;

export async function startServer(env: Record<string, string> = {}): Promise<{ port: number }> {
  port = 19000 + Math.floor(Math.random() * 500);
  proc = spawn({
    cmd: ["bun", "index.ts"],
    cwd: "/home/workspace/zo-mud",
    env: { ...process.env, PORT: String(port), ...env },
    stdout: "pipe",
    stderr: "pipe",
  });
  // Wait for /healthz to respond
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`http://localhost:${port}/healthz`);
      if (r.ok) return { port };
    } catch {}
    await Bun.sleep(50);
  }
  throw new Error("server did not start");
}

export async function stopServer() {
  if (proc) { proc.kill(); await proc.exited; proc = null; }
}

export function wsUrl(p: number = port) { return `ws://localhost:${p}/ws`; }
```

- [ ] **Step 2.2: Write a smoke test**

`tests/smoke.test.ts`:

```ts
import { test, expect, beforeAll, afterAll } from "bun:test";
import { startServer, stopServer, TestClient, wsUrl } from "./helpers.ts";

let port: number;
beforeAll(async () => { ({ port } = await startServer()); });
afterAll(async () => { await stopServer(); });

test("connect, see square, look", async () => {
  const a = new TestClient(wsUrl(port));
  await a.connect();
  await a.waitFor((t) => t.includes("Town Square"));
  a.send("look");
  await a.waitFor((t) => t.includes("Exits:"));
  a.close();
});
```

- [ ] **Step 2.3: Run tests**

```bash
cd /home/workspace/zo-mud && bun test tests/smoke.test.ts
```

Expected: 1 pass.

- [ ] **Step 2.4: Commit**

```bash
git add tests package.json && git commit -m "test: add ws test harness and smoke test"
```

---

## Task 3: Interactive objects (examine / read / sit / dig / touch)

**Files:**
- Create: `src/world/objects.ts`
- Modify: `src/types.ts` (add `Room.objects?`), `src/world/seed.ts` (attach objects to seed rooms), `src/commands.ts` (new commands), `src/world/frontier.ts` (sprinkle objects on generated rooms), tests

**Design:**

```ts
// src/world/objects.ts
export type ObjectAction = "examine" | "read" | "sit" | "touch" | "dig";
export interface InteractiveObject {
  key: string;            // "fountain", "sign", "journal", "headstone"
  aliases?: string[];     // ["sign", "stone"]
  shortDesc: string;      // shown in room footer: "A dry fountain stands here."
  actions: Partial<Record<ObjectAction, string | (() => string)>>;
  hidden?: boolean;       // not listed in room desc; only revealed via dig/examine
  reveal?: { onAction: ObjectAction; targetKey: string }; // dig at "soft earth" reveals "buried locket"
}
```

Rooms get an `objects?: InteractiveObject[]` field. New commands: `examine <thing>`, `read <thing>`, `sit`, `touch <thing>`, `dig <thing>`. They map to `actions[verb]` on the matched object. Generated rooms get 0-2 random biome-themed objects (e.g. a "carved stone" in vault, "driftwood" in shore).

- [ ] **Step 3.1: Write failing tests for objects**

`tests/objects.test.ts`:

```ts
import { test, expect, beforeAll, afterAll } from "bun:test";
import { startServer, stopServer, TestClient, wsUrl } from "./helpers.ts";

let port: number;
beforeAll(async () => { ({ port } = await startServer()); });
afterAll(async () => { await stopServer(); });

test("seed square has fountain; examine works", async () => {
  const a = new TestClient(wsUrl(port));
  await a.connect();
  await a.waitFor((t) => t.includes("Town Square"));
  a.clear();
  a.send("examine fountain");
  await a.waitFor((t) => t.toLowerCase().includes("fountain"));
  expect(a.received.join("")).toMatch(/dry|stone|water/i);
  a.close();
});

test("read journal in tavern loft", async () => {
  const a = new TestClient(wsUrl(port));
  await a.connect();
  await a.waitFor((t) => t.includes("Town Square"));
  a.send("north"); a.send("up");
  await a.waitFor((t) => t.includes("Loft"));
  a.clear();
  a.send("read journal");
  await a.waitFor((t) => /journal|entry|page/i.test(t));
  a.close();
});

test("dig at glade reveals hidden object", async () => {
  const a = new TestClient(wsUrl(port));
  await a.connect();
  await a.waitFor((t) => t.includes("Town Square"));
  a.send("west"); a.send("west");
  await a.waitFor((t) => t.includes("Glade"));
  a.clear();
  a.send("dig stones");
  await a.waitFor((t) => /buried|coin|locket|reveal|find/i.test(t));
  a.close();
});
```

Run: `bun test tests/objects.test.ts` → expected fail.

- [ ] **Step 3.2: Implement `src/world/objects.ts`**

Define seed objects keyed by room id. Include at least:
- `square`: fountain (examine), sign (read)
- `tavern`: bard (examine), bread (touch), mug (examine)
- `loft`: journal (read — reveals lore about the world), candle (touch), mattress (sit)
- `market`: stalls (examine), awning (examine)
- `alley`: refuse (dig — reveals coin), wall (touch)
- `forest`: pine (examine), path (examine)
- `glade`: standing stones (examine + dig reveals "buried locket"), moss (touch)
- `graveyard`: headstone (read — random epitaph), earth (dig)
- `crypt`: bones (touch), inscription (read)

Plus a `randomObjectsForBiome(biome, count): InteractiveObject[]` factory used by frontier expansion. Objects produced for generated rooms are flavor-only (examine/touch/sit) — no game-affecting reveals — to keep balance simple.

Wire commands `examine`, `read`, `sit`, `touch`, `dig` in `src/commands.ts`. Render visible objects as a footer line in `describeRoom()` only when present:

```
Notable: a dry fountain, a faded sign.
```

- [ ] **Step 3.3: Run tests**

```bash
bun test tests/objects.test.ts
```

Expected: all pass.

- [ ] **Step 3.4: Commit**

```bash
git add -A && git commit -m "feat(world): interactive objects (examine/read/sit/touch/dig)"
```

---

## Task 4: Weather + ambient room ticks

**Files:**
- Create: `src/world/weather.ts`
- Modify: `src/server.ts` (tick loop), `src/types.ts` (add `Player.lastAmbient?`), `src/commands.ts` (add `weather` command), tests

**Design:**

A global weather state cycles slowly:

```ts
type Weather = "clear" | "fog" | "rain" | "wind" | "storm" | "still";
```

Outdoor biomes (`forest, shore, waste, swamp, mountain, mire, field`) feel weather; indoor (`ruin, cave, vault`) get muted variants. Weather changes every 90-180s. On change, broadcast a one-line ambient message to players in matching biomes. Independently, every ~45s, each player gets a 25% chance to receive a biome-specific ambient line ("a crow calls overhead", "stone grinds underfoot somewhere deeper"). New `weather` command shows current state.

- [ ] **Step 4.1: Write failing tests**

`tests/weather.test.ts`:

```ts
import { test, expect, beforeAll, afterAll } from "bun:test";
import { startServer, stopServer, TestClient, wsUrl } from "./helpers.ts";

let port: number;
beforeAll(async () => { ({ port } = await startServer({ ZOMUD_WEATHER_TICK_MS: "200" })); });
afterAll(async () => { await stopServer(); });

test("weather command shows state", async () => {
  const a = new TestClient(wsUrl(port));
  await a.connect();
  await a.waitFor((t) => t.includes("Town Square"));
  a.clear();
  a.send("weather");
  await a.waitFor((t) => /weather|clear|fog|rain|wind|storm|still/i.test(t));
  a.close();
});

test("weather changes broadcast ambient message", async () => {
  const a = new TestClient(wsUrl(port));
  await a.connect();
  await a.waitFor((t) => t.includes("Town Square"));
  a.clear();
  // With ZOMUD_WEATHER_TICK_MS=200 we should see a change line within 1s
  await a.waitFor(
    (t) => /fog|rain|wind|storm|clear|still|the air|the sky/i.test(t),
    1500
  );
  a.close();
});
```

Run → fail.

- [ ] **Step 4.2: Implement weather**

`src/world/weather.ts` — exported `currentWeather()`, `weatherCommandText(p)`, `startWeatherLoop(intervalMs)`, `startAmbientLoop(intervalMs)`. Use env override `ZOMUD_WEATHER_TICK_MS` (number, default 120_000) for tests.

Wire into `src/server.ts` after seed init:

```ts
import { startWeatherLoop, startAmbientLoop } from "./world/weather.ts";
startWeatherLoop(Number(process.env.ZOMUD_WEATHER_TICK_MS ?? 120_000));
startAmbientLoop(Number(process.env.ZOMUD_AMBIENT_TICK_MS ?? 45_000));
```

Add `weather` to `commands.ts` and `HELP`.

- [ ] **Step 4.3: Run tests**

```bash
bun test tests/weather.test.ts
```

Expected: pass.

- [ ] **Step 4.4: Commit**

```bash
git add -A && git commit -m "feat(world): weather and ambient ticks"
```

---

## Task 5: Depth bosses every 10 depths

**Files:**
- Create: `src/world/bosses.ts`
- Modify: `src/world/frontier.ts`, `src/types.ts` (add `MobTemplate.boss?: true`, `Mob.bossKill?: boolean`), tests

**Design:**

Boss templates (5-7 entries) keyed by biome — e.g. `vault → "Lich Bound in Iron"`, `cave → "Echo-Eater"`, `forest → "Antlered Witness"`. When `expandFrontier` produces a room with `depth % 10 === 0` AND `depth > 0`, instead of the random mobs spawn EXACTLY one boss scaled to depth, mark the room name with `† ` prefix, and add `kingdom-falls` flag so the room-render shows `[BOSS LAIR — depth N]`. Killing a boss broadcasts globally: "Word travels: <player> has felled <boss> at depth N." and gives 5x XP. Bosses **do** auto-respawn after 5 minutes (overriding the generated-room no-respawn rule) so other parties get a shot.

- [ ] **Step 5.1: Write failing test**

`tests/bosses.test.ts`:

```ts
import { test, expect, beforeAll, afterAll } from "bun:test";
import { startServer, stopServer, TestClient, wsUrl } from "./helpers.ts";

let port: number;
beforeAll(async () => { ({ port } = await startServer({ ZOMUD_BOSS_INTERVAL: "2" })); });  // every 2 depths for testing
afterAll(async () => { await stopServer(); });

test("descending past boss interval reveals a boss room", async () => {
  const a = new TestClient(wsUrl(port));
  await a.connect();
  await a.waitFor((t) => t.includes("Town Square"));
  // Walk into mist repeatedly. Each seed has at least one frontier.
  // We don't know which dir is mist, so probe.
  const dirs = ["north","south","east","west","up","down"];
  for (let depth = 0; depth < 5; depth++) {
    for (const d of dirs) { a.send(d); }
    await Bun.sleep(400);
  }
  const all = a.received.join("");
  expect(all).toMatch(/BOSS LAIR|†/);
  a.close();
});
```

Run → fail.

- [ ] **Step 5.2: Implement bosses**

Make boss interval configurable via env `ZOMUD_BOSS_INTERVAL` (default 10). In `frontier.ts`, after computing `depth`, if `depth % interval === 0 && depth > 0` call `bosses.makeBossFor(biome, depth)` and skip random mobs. In `combat.ts`, on boss kill: 5x XP, broadcast global, schedule respawn at `now + 5*60*1000`. Adjust the tick loop in `server.ts` to allow respawn for `bossKill` mobs.

- [ ] **Step 5.3: Run tests**

```bash
bun test tests/bosses.test.ts
```

Expected: pass.

- [ ] **Step 5.4: Commit**

```bash
git add -A && git commit -m "feat(world): depth bosses every N depths"
```

---

## Task 6: Whispers + bios + leaderboard

**Files:**
- Modify: `src/social.ts` (whisper, bios, leaderboard data), `src/commands.ts` (`whisper`/`tell`/`reply`, `bio`, `leaderboard`), `src/types.ts` (add `Player.bio?`, `Player.lastWhisperedBy?`)
- Create: tests

**Design:**

- `whisper <name> <msg>` and alias `tell` / `w`: deliver privately; record `lastWhisperedBy` on recipient for `reply <msg>`.
- `bio` (no args): show your bio. `bio <text>`: set, capped 120 chars.
- `who` already exists — extend output: include bio (truncated) when set.
- `leaderboard` / `top`: show top 5 players online by `deepest`, then by `level`. Always live (no persistence).

- [ ] **Step 6.1: Write failing tests**

`tests/social_basic.test.ts`:

```ts
import { test, expect, beforeAll, afterAll } from "bun:test";
import { startServer, stopServer, TestClient, wsUrl } from "./helpers.ts";

let port: number;
beforeAll(async () => { ({ port } = await startServer()); });
afterAll(async () => { await stopServer(); });

test("whisper delivers privately and reply works", async () => {
  const a = new TestClient(wsUrl(port));
  const b = new TestClient(wsUrl(port));
  await a.connect(); await b.connect();
  await a.waitFor((t) => t.includes("Town Square"));
  await b.waitFor((t) => t.includes("Town Square"));
  a.send("name alice"); b.send("name bob");
  await Bun.sleep(150);
  a.clear(); b.clear();
  a.send("whisper bob hi there");
  await b.waitFor((t) => t.includes("alice whispers") && t.includes("hi there"));
  // a should NOT see bob's whisper text echoed back as a public message
  expect(stripAnsiSafe(a.received.join(""))).not.toMatch(/bob says/i);
  b.send("reply got it");
  await a.waitFor((t) => t.includes("bob whispers") && t.includes("got it"));
  a.close(); b.close();
});

test("bio set, who shows bio", async () => {
  const a = new TestClient(wsUrl(port));
  await a.connect();
  await a.waitFor((t) => t.includes("Town Square"));
  a.send("name carol");
  await Bun.sleep(100);
  a.send("bio just a wandering soul");
  await Bun.sleep(100);
  a.clear();
  a.send("who");
  await a.waitFor((t) => t.includes("carol") && t.includes("wandering soul"));
  a.close();
});

test("leaderboard shows online players", async () => {
  const a = new TestClient(wsUrl(port));
  await a.connect();
  await a.waitFor((t) => t.includes("Town Square"));
  a.clear();
  a.send("leaderboard");
  await a.waitFor((t) => /top|leaderboard/i.test(t));
  a.close();
});

function stripAnsiSafe(s: string) { return s.replace(/\x1b\[[0-9;]*m/g, ""); }
```

Run → fail.

- [ ] **Step 6.2: Implement**

Add to `src/social.ts`:
- `whisper(from, toName, msg)`, `replyWhisper(from, msg)`
- `setBio(p, text)`, `getBio(p)`
- `leaderboardText()`

Wire to commands.

- [ ] **Step 6.3: Run tests**

```bash
bun test tests/social_basic.test.ts
```

Expected: pass.

- [ ] **Step 6.4: Commit**

```bash
git add -A && git commit -m "feat(social): whispers, bios, leaderboard"
```

---

## Task 7: Channels (global, trade, lfg)

**Files:**
- Modify: `src/social.ts` (channel state per player), `src/commands.ts` (`/global`, `/trade`, `/lfg`, `channels`, `mute <ch>`, `unmute <ch>`)
- Create: test

**Design:**

Three named channels: `global`, `trade`, `lfg`. Players auto-listen to all. `/global hi all` sends to all listeners. `mute trade` removes you from that channel. `channels` lists state.

- [ ] **Step 7.1: Write failing test**

`tests/channels.test.ts`:

```ts
import { test, expect, beforeAll, afterAll } from "bun:test";
import { startServer, stopServer, TestClient, wsUrl } from "./helpers.ts";

let port: number;
beforeAll(async () => { ({ port } = await startServer()); });
afterAll(async () => { await stopServer(); });

test("global channel reaches another player in another room", async () => {
  const a = new TestClient(wsUrl(port));
  const b = new TestClient(wsUrl(port));
  await a.connect(); await b.connect();
  await a.waitFor((t) => t.includes("Town Square"));
  await b.waitFor((t) => t.includes("Town Square"));
  a.send("name dave"); b.send("name eve");
  await Bun.sleep(100);
  b.send("east");  // move to market
  await b.waitFor((t) => t.includes("Market"));
  b.clear();
  a.send("/global hello everyone");
  await b.waitFor((t) => t.includes("[global]") && t.includes("hello everyone"));
  a.close(); b.close();
});

test("mute trade silences trade for muter only", async () => {
  const a = new TestClient(wsUrl(port));
  const b = new TestClient(wsUrl(port));
  await a.connect(); await b.connect();
  await a.waitFor((t) => t.includes("Town Square"));
  await b.waitFor((t) => t.includes("Town Square"));
  a.send("name frank"); b.send("name grace");
  await Bun.sleep(100);
  a.send("mute trade");
  await Bun.sleep(50);
  a.clear();
  b.send("/trade WTS sword");
  await Bun.sleep(200);
  expect(a.received.join("")).not.toMatch(/WTS sword/);
  // unmute and re-broadcast
  a.send("unmute trade");
  await Bun.sleep(50);
  b.send("/trade WTB shield");
  await a.waitFor((t) => t.includes("WTB shield"));
  a.close(); b.close();
});
```

- [ ] **Step 7.2: Implement**

Channel state: `Set<channelName>` per player initialized to `{global, trade, lfg}`. `/<channel> <msg>` sends colored line `[<channel>] <name>: <msg>` to all players whose set includes the channel. `mute`/`unmute` mutate the set. Ensure command parser matches `/global`, `/trade`, `/lfg` (and only these — not direction strings, which use `n/s/e/w` aliases not slashes).

- [ ] **Step 7.3: Run tests**

```bash
bun test tests/channels.test.ts
```

Expected: pass.

- [ ] **Step 7.4: Commit**

```bash
git add -A && git commit -m "feat(social): named channels with mute/unmute"
```

---

## Task 8: Parties (form, join, leave, share XP, party chat)

**Files:**
- Modify: `src/social.ts` (party data), `src/types.ts` (`Party`, `Player.partyId?`), `src/combat.ts` (split XP among party members in same room), `src/commands.ts` (`party form`, `party invite <name>`, `party accept`, `party leave`, `party`, `/party <msg>` or `p <msg>`)
- Create: test

**Design:**

```ts
type Party = { id: number; leaderId: number; members: Set<number>; pendingInvites: Set<number>; };
```

- `party form` → creates a single-leader party.
- `party invite <name>` → adds to `pendingInvites`. Recipient sees: "<leader> invites you. Type 'party accept' to join."
- `party accept` → joins. `party leave` → exit. If leader leaves, party disbands (members notified).
- On mob kill, if killer is in a party, split XP: every party member in **the same room** gets `floor(xp / inRoom.length)`. The killer always gets at least the share. Solo behavior unchanged.
- `party` (no args) → list members + their rooms.
- `p <msg>` or `/party <msg>` → broadcast to party.

- [ ] **Step 8.1: Write failing test**

`tests/parties.test.ts`:

```ts
import { test, expect, beforeAll, afterAll } from "bun:test";
import { startServer, stopServer, TestClient, wsUrl } from "./helpers.ts";

let port: number;
beforeAll(async () => { ({ port } = await startServer()); });
afterAll(async () => { await stopServer(); });

test("form, invite, accept, party chat reaches members", async () => {
  const a = new TestClient(wsUrl(port));
  const b = new TestClient(wsUrl(port));
  await a.connect(); await b.connect();
  await a.waitFor((t) => t.includes("Town Square"));
  await b.waitFor((t) => t.includes("Town Square"));
  a.send("name hera"); b.send("name iris");
  await Bun.sleep(100);
  a.send("party form");
  await a.waitFor((t) => /party formed|founded/i.test(t));
  a.send("party invite iris");
  await b.waitFor((t) => /hera invites/i.test(t));
  b.send("party accept");
  await a.waitFor((t) => /iris (joined|joins) the party/i.test(t));
  b.clear();
  a.send("p ready up");
  await b.waitFor((t) => t.includes("[party]") && t.includes("ready up"));
  a.close(); b.close();
});

test("party in same room splits xp on mob kill", async () => {
  // Use rats in market (8hp, 5xp). After kill in solo mode killer gets 5xp.
  // In party of 2 in same room, each gets floor(5/2)=2 (and killer gets share too -> 2)
  const a = new TestClient(wsUrl(port));
  const b = new TestClient(wsUrl(port));
  await a.connect(); await b.connect();
  await a.waitFor((t) => t.includes("Town Square"));
  await b.waitFor((t) => t.includes("Town Square"));
  a.send("name jack"); b.send("name kim");
  await Bun.sleep(100);
  a.send("party form");
  await Bun.sleep(50);
  a.send("party invite kim");
  await Bun.sleep(80);
  b.send("party accept");
  await Bun.sleep(80);
  a.send("east"); b.send("east");
  await a.waitFor((t) => t.includes("Market"));
  await b.waitFor((t) => t.includes("Market"));
  b.clear();
  // Attack until rat dies. Player damage 3-6, rat hp 8.
  for (let i = 0; i < 8; i++) { a.send("attack rat"); await Bun.sleep(100); }
  // Kim (in same room, party member) should see an xp share message
  await b.waitFor((t) => /\+\d+ xp/i.test(t));
  a.close(); b.close();
});
```

- [ ] **Step 8.2: Implement**

Add `parties: Map<number, Party>` to `state.ts`. Implement `formParty`, `invite`, `accept`, `leaveParty`, `partyMembersInRoom(roomId, partyId)`. Update `combat.attackMob`: when mob dies and killer has a partyId, compute members in same room, split XP, send each their share. Make sure level checks run for each member.

- [ ] **Step 8.3: Run tests**

```bash
bun test tests/parties.test.ts
```

Expected: pass.

- [ ] **Step 8.4: Commit**

```bash
git add -A && git commit -m "feat(social): parties with shared xp and party chat"
```

---

## Task 9: Update `/mud` page client (commands list)

**Files:**
- Modify: `o.zo.space` route `/mud` (via `edit_space_route`)

The current page references commands like `look`, `say`, `attack`. Update it to reflect:
- New: `examine`, `read`, `sit`, `touch`, `dig`
- New: `whisper`, `reply`, `bio`, `leaderboard`, `weather`
- New: `/global`, `/trade`, `/lfg`, `mute`, `unmute`
- New: `party form`, `party invite`, `party accept`, `party leave`, `p`, `/party`
- Boss-room mention in the lore blurb.

Keep the visual style.

- [ ] **Step 9.1: Read current route**

```bash
# in chat, run get_space_route("/mud")
```

- [ ] **Step 9.2: Edit (using edit_space_route)**

Surgically update the help-text section and the small "what's there" sidebar/blurb.

- [ ] **Step 9.3: Verify rendered page via agent-browser**

```bash
agent-browser open http://localhost:3099/mud
sleep 3
agent-browser screenshot /tmp/mud-preview.png --full-page
```

Read the screenshot, confirm the commands list looks right.

- [ ] **Step 9.4: Commit (no git change here — zo.space routes are not files; record in conversation)**

---

## Task 10: Multi-player end-to-end scenario

**Files:**
- Create: `tests/e2e_full.test.ts`

A single test that exercises the whole stack: 3 clients, party formation, channel chat, walk into mist (find generated room), party kill a mob, leaderboard reflects depth.

- [ ] **Step 10.1: Write the test**

```ts
import { test, expect, beforeAll, afterAll } from "bun:test";
import { startServer, stopServer, TestClient, wsUrl } from "./helpers.ts";

let port: number;
beforeAll(async () => { ({ port } = await startServer()); });
afterAll(async () => { await stopServer(); });

test("3-player saga: party + channel + mist + kill + leaderboard", async () => {
  const a = new TestClient(wsUrl(port));
  const b = new TestClient(wsUrl(port));
  const c = new TestClient(wsUrl(port));
  for (const x of [a, b, c]) await x.connect();
  for (const x of [a, b, c]) await x.waitFor((t) => t.includes("Town Square"));
  a.send("name luna"); b.send("name milo"); c.send("name nova");
  await Bun.sleep(100);
  a.send("/global gather!");
  await b.waitFor((t) => t.includes("[global]") && t.includes("gather"));
  await c.waitFor((t) => t.includes("[global]") && t.includes("gather"));
  a.send("party form");
  await Bun.sleep(50);
  a.send("party invite milo");
  await Bun.sleep(80);
  b.send("party accept");
  await Bun.sleep(80);
  // Walk into the mist together: try every direction
  for (const x of [a, b]) {
    for (const d of ["north","south","east","west","up","down"]) {
      x.send(d); await Bun.sleep(60);
    }
  }
  await Bun.sleep(800);
  // Leaderboard should be returnable
  a.clear();
  a.send("leaderboard");
  await a.waitFor((t) => /luna|milo|nova/i.test(t));
  for (const x of [a, b, c]) x.close();
});
```

- [ ] **Step 10.2: Run all tests**

```bash
bun test
```

Expected: all suites pass.

- [ ] **Step 10.3: Commit**

```bash
git add -A && git commit -m "test: 3-player end-to-end saga"
```

---

## Task 11: Deploy + manual smoke

**Files:**
- None (operational)

- [ ] **Step 11.1: Update prod service**

Use `update_user_service(service_id="zo-mud")` to pick up new code (the entrypoint runs `bun index.ts` which now imports from `src/server.ts`).

- [ ] **Step 11.2: Verify healthz**

```bash
curl -s https://zo-mud-o.zocomputer.io/healthz | jq .
```

Expected: ok, lore reported, rooms still 9 seed.

- [ ] **Step 11.3: Browse `/mud` via agent-browser**

Connect, walk into mist, examine an object, whisper a fake name (should error gracefully), `/global hi`, `weather`. Confirm visually.

- [ ] **Step 11.4: Final report**

Tell the user: live URL, summary of new commands, test counts.

---

## Done state

- 9 modules in `src/`, 1 entry `index.ts`, 8+ test files in `tests/`
- All `bun test` suites green
- New commands: `examine`, `read`, `sit`, `touch`, `dig`, `weather`, `whisper`/`tell`/`reply`, `bio`, `leaderboard`, `/global`, `/trade`, `/lfg`, `mute`, `unmute`, `party form`, `party invite`, `party accept`, `party leave`, `party`, `p`, `/party`
- Boss rooms appear at depth multiples of 10
- Weather and ambient ticks broadcast lore
- `/mud` zo.space page reflects new commands
- Live deployment verified
