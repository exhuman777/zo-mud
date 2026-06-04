# LLM.md — Zo MUD for machines

A dense, accurate map of this codebase for an LLM or agent that needs to
understand, modify, or play it. Pair with [AGENTS.md](AGENTS.md) (how to
operate) and [CONTRIBUTING.md](CONTRIBUTING.md) (step-by-step recipes).

## What this is

A multiplayer text MUD. Runtime: **Bun + TypeScript, zero runtime
dependencies**. Server is a single `Bun.serve()` exposing HTTP `/healthz` and a
WebSocket at `/ws` (and `/`). All state is **in-memory** and **ephemeral** —
restart = fresh world. No DB, no auth, no files written at runtime.

Boot path: `index.ts` → imports `src/server.ts`, which at module-eval time calls
`seedWorld()` + `seedNpcs()`, starts the timers (weather/ambient/NPC + a 2.5s
game tick), and starts `Bun.serve()`.

## The world model (`src/types.ts`, `src/state.ts`)

`src/state.ts` holds the entire world in module-level singletons — this is the
single source of truth:

- `ROOMS: Record<string, Room>` — every room, keyed by id.
- `players: Map<number, Player>` — connected players.
- `mobs: Map<number, Mob>` — all mobs (alive or awaiting respawn).
- `parties: Map<number, Party>`.
- id allocators: `nextPlayerId()`, `nextMobId()`, `nextGenId()`, `nextPartyId()`.
- `pick(arr)`, `shuffled(arr)` random helpers.

Key types (`src/types.ts`):

```ts
type Direction = "north" | "south" | "east" | "west" | "up" | "down";
// REVERSE_DIR maps each to its opposite; ALL_DIRS lists all six;
// DIR_ALIAS maps "n","north","s",… → Direction.

type Biome = "forest" | "ruin" | "cave" | "shore" | "waste"
           | "swamp" | "mountain" | "vault" | "mire" | "field"; // ALL_BIOMES

type Room = {
  id: string;
  name: string;
  desc: string;                              // may contain ANSI via c()
  exits: Partial<Record<Direction, string>>; // dir → target room id
  frontiers?: Set<Direction>;                // "mist" exits that generate on entry
  depth?: number;                            // difficulty / progression
  biome?: Biome;
  generated?: boolean;                       // true if frontier-generated (not hand-authored)
  objects?: InteractiveObject[];             // examine/read/touch/sit/dig targets
  bossLair?: boolean;                        // dramatic boss room; client reads this
  pvp?: boolean;                             // duels allowed (the Arena)
  noFrontier?: boolean;                      // never sprout procedural mist exits
};

type MobTemplate = {
  key: string; name: string;
  hp: number; damage: [number, number]; xp: number;
  flavor: string; boss?: boolean;
};

type InteractiveObject = {
  key: string; aliases?: string[]; shortDesc: string;
  actions: Partial<Record<ObjectAction, string | (() => string)>>; // examine|read|sit|touch|dig
  hidden?: boolean; reveal?: { onAction: ObjectAction; targetKey: string };
};
```

## Request lifecycle

1. **Connect** (`server.ts` `websocket.open`): a `Player` is created at
   `roomId: "square"`, hp 30/30, level 1, given starter quests, sent the intro,
   the room description, a status frame, a quests frame, and the first tutorial
   step.
2. **Message** (`websocket.message`): text is split on newlines; each non-empty
   line → `handleCommand(p, line)` (`src/commands.ts`), then a fresh status
   frame is pushed.
3. **Tick** (every `TICK_MS = 2500`): respawn eligible mobs, mobs with
   `engagedBy.size > 0` attack, players regen +2 hp when not in combat, push a
   status frame to everyone.
4. **Close**: clean up duels, party, social, broadcast departure.

## Commands (`src/commands.ts`)

`handleCommand` is the single dispatcher. Highlights:

- Movement: `DIR_ALIAS` shortcuts (`n`/`north`/…), `go <dir>`. `doGo` blocks
  movement while in a duel or in combat. If the exit is a **frontier**, it calls
  `expandFrontier(room, dir)` to generate the destination on the fly.
- Sight/interaction: `look`, `examine|ex`, `read`, `touch`, `sit`, `dig`,
  `actions|what|cmds` (context list).
- Combat: `attack|kill|k|a`, `flee|run`.
- PvP (Arena, `src/arena.ts`): `challenge|duel`, `accept`, `decline`,
  `strike|parry|feint`, `yield`, `arena [top]`.
- Social (`src/social.ts`): `say|'`, `shout`, `emote|:`, quick reactions
  (`cheer|bow|nod|…`), `whisper|tell|w`, `reply|r`, `bio`, `who`,
  `leaderboard|top`, channels `/global /trade /lfg`, `mute|unmute`, parties
  (`party form|invite|accept|leave`, `p <msg>`), `talk` (NPCs, `src/npcs.ts`).
- Meta: `map`, `score|stats`, `world`, `quests`, `weather`, `name`, `help|?`,
  `quit`.

## Wire protocol (client ↔ server)

Two interleaved streams over the same WebSocket:

1. **Game text** — plain UTF-8 lines terminated `\r\n`, colored with xterm ANSI
   SGR escapes (`src/ansi.ts`, helper `c(text, color)`). A dumb client can just
   print these. `stripAnsi()` removes the color.
2. **Control frames** — a line beginning with the **Unit Separator byte
   `\x1f` (0x1F)**, followed by a JSON object, followed by `\n`. Emitted by
   `sendControl(p, payload)` in `src/social.ts`. Clients that don't understand
   them strip lines matching `/\x1f[^\n]*\n/` (see `tests/helpers.ts`
   `stripControl`).

Control-frame `type`s:

- `status` — HUD state, pushed on connect, after each command, and every tick:
  `{ type, name, hp, max_hp, level, xp, xp_need, depth, deepest, room, biome,
  boss_lair, in_combat, party, online, mobs_alive }`.
- `map` — mini-map (`src/world/map.ts` `buildMap`): `{ type:"map", w, h,
  origin:{x,y}, cells:[…|null], edges:[{x,y,dir}] }`. Pushed alongside status.
- `log` — routed comms for side panes: `{ type:"log", kind, from, msg, ts }`
  where `kind` is a channel name / `"whisper"` / `"party"`.
- `quests` — `{ type:"quests", list:[…] }`, pushed on connect and on progress.

The reference web client (xterm.js + React) lives **outside this repo** as a
zo.space page route; this repo is the server and game logic only.

## Frontier generation (`src/world/frontier.ts`, `src/world/lore.ts`)

Rooms that aren't `noFrontier` get one or more `frontiers` (mist exits) assigned
at seed time (`initFrontiers`). Walking into one calls `expandFrontier`, which
asks the active **`lore` engine** for a `{ name, desc, biome, mobKeys }`, mints
a new generated room (`generated: true`), links it both ways, and may itself
sprout further frontiers — so the dungeon is effectively endless and deeper
rooms are harder (`scaleMob`, boss every N depths).

`lore` (`src/world/lore.ts`) is chosen at boot:
- no `OPENROUTER_API_KEY` → `LocalLoreGen` (`name: "local"`), pure templates from `src/world/biomes.ts`.
- with a key → `HybridLoreGen` (`name: "openrouter+local"`): try the model, fall back to local on any error/timeout.

Tests assert `lore` **contains** `"local"` so they pass with or without a key.

## Combat & respawn (`src/combat.ts`, tick in `server.ts`)

Players engage by `attack`; the mob's `engagedBy` set drives its tick attacks.
On mob death: XP awarded, level-ups checked. Bosses (`template.boss`) broadcast
worldwide on death and respawn after 5 min; non-boss mobs in **hand-authored**
rooms respawn after 30s; mobs in **generated** rooms do not respawn (except boss
kills). Player death → respawn at `square`, ~25% XP lost.

## Dungeons — the contributor API (`src/world/dungeons/`)

This is the supported extension point. **One new file + one array entry.**

- `types.ts` — the `Dungeon` shape and `defineDungeon(d)` (identity helper for
  typing):
  ```ts
  type DungeonEntrance = { from: string; dir: Direction; to: string };
  type DungeonSpawn = string | MobTemplate;  // bestiary key, or inline template
  type Dungeon = {
    id: string; name: string; author?: string; blurb?: string;
    rooms: Room[];
    entrances: DungeonEntrance[];                 // graft onto existing rooms
    spawns?: Record<string, DungeonSpawn[]>;      // roomId → mobs
    ambient?: Record<string, string[]>;           // roomId → flavor lines
  };
  ```
- `index.ts` — `DUNGEONS: Dungeon[]` registry + `loadDungeons()`. Called by
  `seedWorld()` **after** seed rooms exist but **before** `initFrontiers()`, so a
  dungeon entrance claims its direction before the frontier pass could hand it to
  a mist exit. The loader:
  1. registers rooms (hard error on id collision — prefix ids with your dungeon id);
  2. wires each entrance `from.exits[dir] = to` and auto-adds the reverse exit;
  3. spawns mobs — a `string` resolves via `MOB_BY_KEY` and is `scaleMob`'d to
     the room's depth; an inline `MobTemplate` is placed verbatim (custom bosses
     keep authored stats);
  4. merges `ambient` into the weather loop via `mergeRoomAmbient` (`src/world/weather.ts`).
- `the-honest-deep.ts` — the fully-commented reference dungeon (four rooms below
  the Sunken Crypt, an inline boss "the Wing-Smith"). **Copy this to start.**

The shared bestiary keys for string spawns are in `src/world/seed.ts`
`MOB_TEMPLATES`: `rat, goblin, wolf, skeleton, ghoul, bandit, sprite`.

## Invariants (do not break these)

- **No runtime dependencies.** Bun built-ins only (`Bun.serve`, `bun:test`,
  `WebSocket`). `package.json` has only dev `@types/bun` and a `typescript` peer.
- **World stays in-memory & ephemeral.** No persistence, no writing files at
  runtime, no accounts.
- **All player-visible color goes through `c()`** (`src/ansi.ts`), never raw
  escape codes inline.
- **Room ids are globally unique.** Prefix dungeon room ids with the dungeon id.
- **Author exits both ways** between your own rooms. The loader only auto-wires
  the single entrance reverse exit.
- **`bun test` must stay green** and not depend on env (no real network, lore
  asserted via `.toContain("local")`).

## Tests (`tests/`)

`bun test` spins up a real server subprocess (`tests/helpers.ts` `startServer`,
random port, weather/ambient ticks disabled) and drives a `TestClient`
WebSocket. Suites: `smoke`, `intro`, `world`, `social`, `arena`, `e2e`, and
`dungeons` (walks square→graveyard→crypt→into the example dungeon→boss, and
checks the auto-wired reverse exit). Model new content tests on `dungeons.test.ts`.
