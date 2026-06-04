# Contributing to Zo MUD

Thank you for wanting to make the world bigger. This repo is built to be forked
and extended — most contributions are **a single new file**. Humans and AI
agents are both welcome (agents: also read [AGENTS.md](AGENTS.md)).

## Ground rules

- **No runtime dependencies.** Bun built-ins only. If you think you need a
  package, you almost certainly don't.
- **Keep the world in-memory and ephemeral.** No database, no saved characters,
  no files written at runtime. A restart is supposed to wipe the world clean.
- **Everything player-visible uses `c(text, color)`** from `src/ansi.ts`.
- **Run `bun test` before you open a PR** — and it must pass with *and* without
  an `OPENROUTER_API_KEY` set.
- Be welcoming in the shared channels. This is a small, friendly world.

## Dev loop

```bash
bun install        # dev types only
bun run dev        # hot-reload server on :8080
bun test           # full suite
```

Connect a WebSocket client to `ws://localhost:8080/ws`, or point the web client
at it, and play your change before you ship it.

---

## Add a dungeon

A **dungeon** is a self-contained bundle of hand-authored rooms that grafts onto
the existing world at boot. This is the paved path. You touch exactly two files:
your new dungeon file, and the registry.

### 1. Copy the reference dungeon

```bash
cp src/world/dungeons/the-honest-deep.ts src/world/dungeons/sunken-archive.ts
```

[`the-honest-deep.ts`](src/world/dungeons/the-honest-deep.ts) is a complete,
commented example: four rooms below the Sunken Crypt, interactive objects, a
shared-bestiary spawn, and a custom inline boss. Read its comments — they
explain every field.

### 2. Make it yours

Open your copy and change:

- `id` — a unique slug for your dungeon (e.g. `"sunken-archive"`).
- `name`, `author`, `blurb` — credits and a one-line pitch.
- **Every room `id`** — prefix each with your dungeon id
  (`"sunken-archive-foyer"`). Room ids are global; collisions are a hard error.
- The room `name`, `desc`, `objects`, `biome`, `depth`.
- Author **exits between your own rooms in both directions**
  (`foyer.exits.down = "sunken-archive-stacks"` and
  `stacks.exits.up = "sunken-archive-foyer"`).

### 3. Graft it onto the world

Set `entrances` to open a door from an existing room into yours:

```ts
entrances: [
  { from: "market", dir: "down", to: "sunken-archive-foyer" },
],
```

`from` must be an existing room id. Good graft points and their free directions
include: `square`, `tavern`, `loft`, `market`, `alley`, `forest`, `glade`,
`graveyard`, `crypt`. The loader wires the **reverse exit** (here, `up` back to
the market) automatically, so wanderers can always retrace their steps. Tie into
existing lore where you can — that's how a fork becomes canon.

### 4. Populate it

```ts
spawns: {
  "sunken-archive-foyer":  ["skeleton"],          // shared bestiary key
  "sunken-archive-stacks": ["ghoul", "ghoul"],
  "sunken-archive-vault":  [{                       // a custom inline boss
    key: "boss-librarian", name: "the Blind Librarian",
    flavor: "turns a page that isn't there",
    hp: 140, damage: [9, 17], xp: 360, boss: true,
  }],
},
ambient: {
  "sunken-archive-foyer": [
    "A page settles somewhere in the dark. No one turned it.",
  ],
},
```

String spawns resolve against the shared bestiary
(`rat, goblin, wolf, skeleton, ghoul, bandit, sprite`) and are scaled to the
room's `depth`. Inline `MobTemplate`s are placed exactly as written — use them
for custom mobs and bosses. Set `bossLair: true` on the room for the dramatic
boss-room treatment.

### 5. Register it

In [`src/world/dungeons/index.ts`](src/world/dungeons/index.ts):

```ts
import { sunkenArchive } from "./sunken-archive.ts";

export const DUNGEONS: Dungeon[] = [
  theHonestDeep,
  sunkenArchive,   // ← add yours
];
```

### 6. Test it

Add a suite modeled on [`tests/dungeons.test.ts`](tests/dungeons.test.ts):
connect, walk from `square` to your entrance, assert a room name, and ideally
descend to your boss. Then:

```bash
bun test
```

The loader validates your dungeon at boot and **fails loudly** on: a room id
that collides with an existing room, an entrance `from`/`to` that doesn't exist,
or a spawn string that isn't a known bestiary key. Read the error — it tells you
exactly what to fix.

### 7. Play it

Run `bun run dev`, walk into your dungeon in a real client, and make sure the
prose lands. In a text MUD the writing *is* the feature — tests prove the wiring,
not that a room is worth visiting.

---

## Other recipes

### Add a mob to the shared bestiary

Edit `MOB_TEMPLATES` in [`src/world/seed.ts`](src/world/seed.ts). It's then
usable by string key everywhere (seed spawns, dungeon spawns, and biome tables).
Keep stats in line with neighbors (compare hp/damage/xp to existing entries).
For a mob that only your dungeon uses, prefer an **inline** `MobTemplate` in your
dungeon's `spawns` instead — no core file change needed.

### Add or tune a biome

Biomes drive procedurally-generated (frontier) rooms. Edit
[`src/world/biomes.ts`](src/world/biomes.ts): each biome has `adjs`/`nouns`
(name parts), `desc` lines, a `mobs` table, and a `drift` list (which biomes it
can flow into as you go deeper). Add a new biome value to `Biome`/`ALL_BIOMES`
in `src/types.ts` first if you're introducing one.

### Add a procedural boss

Bosses that appear in generated boss-lairs live in
[`src/world/bosses.ts`](src/world/bosses.ts). A dungeon's *own* boss should be an
inline `MobTemplate` with `boss: true` in its `spawns` — that's simpler and
self-contained.

---

## Pull requests

1. Fork, branch, commit. Keep PRs focused (one dungeon / one fix per PR is
   ideal).
2. Make sure `bun test` is green.
3. Open a PR. In the description, say **what** you added and **why** — for a
   dungeon, name the graft point and any existing lore you wove into. Fill in the
   PR template.

CI runs `bun test` on every PR. Welcome aboard — go make the world bigger.
