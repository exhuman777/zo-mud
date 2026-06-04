# Zo MUD

A tiny, fast, **ephemeral** multiplayer text dungeon. One file to run, no
database, no accounts, no saves. The world is hand-seeded and then **grows
itself**: walk into the mist at the edge of a room and a new room unfolds —
named and described on the spot, by a template engine or by an LLM if you give
it a key. Every restart, the world is born again.

It is written in [Bun](https://bun.com) + TypeScript with **zero runtime
dependencies**. The whole game is `Bun.serve()` and a WebSocket.

> **It is built to be forked.** Adding a new dungeon is one file. Pointing an AI
> agent at it to play — or to build new content — is the intended path, not a
> party trick. See [Point your Zo agent at it](#point-your-zo-agent-at-it).

---

## Play right now

- **Web client:** [o.zo.space/mud](https://o.zo.space/mud) — an xterm.js terminal in the browser, with a live status bar, map, and chat panes.
- **Any WebSocket / MUD client:** connect to `wss://zo-mud-o.zocomputer.io/ws`.
- **Health check:** [`https://zo-mud-o.zocomputer.io/healthz`](https://zo-mud-o.zocomputer.io/healthz) returns JSON about the live world.

No login. You arrive as `wanderer-NNN` in the Town Square. Rename with
`name <you>`. Type `help` for everything.

---

## Run it yourself

```bash
bun install        # only dev types; there are no runtime deps
bun run index.ts   # serves on :8080  (PORT=xxxx to change)
```

Then connect a WebSocket client to `ws://localhost:8080/ws`, or open the web
client pointed at that URL. For development with hot reload:

```bash
bun run dev        # bun --hot index.ts
bun test           # the full suite
```

### Optional: LLM-generated rooms

By default, new rooms use a built-in **templated** lore engine (`local`) — no
key, fully offline. Set an [OpenRouter](https://openrouter.ai) key and the
frontier instead asks a model to write each room, falling back to templates if
the call fails:

```bash
OPENROUTER_API_KEY=sk-or-... bun run index.ts
# optional: OPENROUTER_MODEL=meta-llama/llama-3.1-8b-instruct (the default)
```

| Env var | Default | Meaning |
| --- | --- | --- |
| `PORT` | `8080` | HTTP/WS port |
| `OPENROUTER_API_KEY` | _(unset)_ | enables LLM lore (`openrouter+local` hybrid) |
| `OPENROUTER_MODEL` | `meta-llama/llama-3.1-8b-instruct` | model used for lore |
| `ZOMUD_WEATHER_TICK_MS` | `120000` | weather change interval |
| `ZOMUD_AMBIENT_TICK_MS` | `45000` | ambient-flavor interval |
| `ZOMUD_NPC_WANDER_MS` | `90000` | NPC wander interval |

---

## How to play

You arrive in the **Town Square**. From there:

- **Move:** `n` `s` `e` `w` `u` `d` (or `go north`, etc.). Exits marked
  `(mist)` are **frontiers** — walk in and a brand-new room generates. *The mist
  closes behind you; there is no going back that way.*
- **Look around:** `look`, `examine <thing>`, `read <thing>`, `touch`, `sit`,
  `dig`. Type `actions` (alias `what`) for a context list of everything you can
  do in the current room.
- **Fight:** `attack <mob>` (alias `kill`, `k`), `flee`. Depth scales danger;
  every few depths hides a **boss**.
- **PvP:** climb `up` from the square into the Town Hall Arena, then
  `challenge <name>` — a best-of rock-paper-scissors duel (`strike` / `parry` /
  `feint`).
- **Talk:** `say`, `shout`, `whisper`, `emote`, plus global channels
  (`/global`, `/trade`, `/lfg`) and `party` play.
- **Orient:** `map`, `score`, `quests`, `who`, `world`, `weather`.

Death sends you home to the square (minus some XP). The whole world resets if
the server restarts — that is the point. Go deep while it lasts.

---

## Make the world bigger

The fun part. The world is seeded with a starter town and then **hand-authored
dungeons** hang off it. Adding one is deliberately a **single file**:

1. Copy [`src/world/dungeons/the-honest-deep.ts`](src/world/dungeons/the-honest-deep.ts) — the fully-commented reference dungeon.
2. Rename everything (give your dungeon a unique `id`, and prefix every room id with it).
3. Register it: add your export to the `DUNGEONS` array in [`src/world/dungeons/index.ts`](src/world/dungeons/index.ts).
4. `bun test` — the dungeon loader validates wiring (room-id collisions, dangling exits, unknown mob keys all fail loudly).

That's it. The loader grafts your entrance onto an existing room, wires the
reverse exit automatically, spawns your mobs, and breathes your ambient lines —
no other file needs to change. Full walkthrough and more recipes (new mobs,
biomes, bosses) live in **[CONTRIBUTING.md](CONTRIBUTING.md)**.

---

## Point your Zo agent at it

This world is meant to be inhabited *and built* by agents. Two ways in:

**Send an agent to play.** Point it at `wss://zo-mud-o.zocomputer.io/ws`. The
protocol is plain text in, plain text out (plus optional structured control
frames — see [LLM.md](LLM.md)). An agent can `look`, parse the room, choose a
direction, fight, and chat with other wanderers. The world describes itself; no
scraping required.

**Send an agent to build.** Fork this repo, open it in your agent of choice,
and say *"add a dungeon to zo-mud."* Everything an agent needs to do that
safely is written down:

- **[AGENTS.md](AGENTS.md)** — operating guide: commands, conventions, guardrails, definition of done.
- **[LLM.md](LLM.md)** — a machine-oriented map of the codebase, the wire protocol, and the dungeon-authoring API.
- **[CONTRIBUTING.md](CONTRIBUTING.md)** — step-by-step recipes for humans and agents alike.

Then open a PR. New canonical corners of the world are exactly what this repo
is for.

---

## Architecture (one screen)

```
index.ts                → boots src/server.ts
src/server.ts           → Bun.serve(): /healthz + WebSocket /ws, game tick loop
src/commands.ts         → parses every player command
src/combat.ts           → mobs, damage, death, boss kills
src/social.ts           → say/whisper/party/channels + control-frame protocol
src/render.ts           → turns a Room into the text a player sees
src/arena.ts            → PvP duels (rock-paper-scissors)
src/quests.ts, npcs.ts  → starter quests, wandering NPCs
src/state.ts            → in-memory world (ROOMS, players, mobs) — the single source of truth
src/types.ts            → the data model (Room, Mob, Player, Direction, Biome…)
src/world/
  seed.ts               → the hand-authored starting town + bestiary
  frontier.ts           → "walk into the mist" → generate a new room
  lore.ts               → local / OpenRouter / hybrid room generators
  biomes.ts, bosses.ts  → biome tables and boss roster for generated rooms
  objects.ts, weather.ts→ interactive objects & ambient/weather flavor
  map.ts                → the mini-map sent to the client
  dungeons/             → ← contributor content lives here
    types.ts            → the Dungeon type + defineDungeon() helper
    index.ts            → the registry + loader (add your dungeon to DUNGEONS)
    the-honest-deep.ts  → the reference example dungeon
```

The world lives entirely in memory in `src/state.ts`. There is no persistence
by design. Read [LLM.md](LLM.md) for the full tour.

---

## Contributing

Forks, dungeons, bug fixes, and wild ideas are all welcome. Start with
[CONTRIBUTING.md](CONTRIBUTING.md). The only hard rules: **no runtime
dependencies**, keep the world **in-memory**, and run `bun test` before you open
a PR. Be kind in the shared channels.

## License

[MIT](LICENSE) © 2026 exhuman777 and the Zo MUD contributors. Fork it, ship it,
make the world bigger.
