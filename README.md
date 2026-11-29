```text
 _____   ____     __  _____  ______
/__  /  / __ \   /  |/  / / / / __ \
  / /  / / / /  / /|_/ / / / / / / /
 / /__/ /_/ /  / /  / / /_/ / /_/ /
/____/\____/  /_/  /_/\____/_____/

```

<p align="center"><b>A tiny, fast, ephemeral multiplayer text MUD.</b><br>Bun + TypeScript. Zero dependencies. The world grows itself.</p>

<p align="center">
  <a href="https://o.zo.space/mud">Play in the browser</a> ·
  <a href="CONTRIBUTING.md">Add a dungeon</a> ·
  <a href="LLM.md">LLM.md</a> ·
  <a href="LICENSE">MIT</a>
</p>

---

## What it is

A multiplayer text dungeon in one `Bun.serve()` and a WebSocket. No database, no accounts, no saves. The starter town is hand-seeded. Past the edge of a room, mist marks a frontier: walk in and a new room generates on the spot. A template engine writes it, or an LLM if you set a key. Restart the server and the world starts over.

## Why

Small enough to read in an afternoon. Built to be forked: a new dungeon is one file, and agents can play it or extend it.

## Play now

- **Web client:** [o.zo.space/mud](https://o.zo.space/mud), a terminal in the browser with status bar, map and chat.
- **Any WebSocket or MUD client:** `wss://zo-mud-o.zocomputer.io/ws`
- **Health check:** [zo-mud-o.zocomputer.io/healthz](https://zo-mud-o.zocomputer.io/healthz) returns JSON about the live world.

No login. You arrive as `wanderer-NNN` in the Town Square. Rename with `name <you>`. Type `help`.

## Run it yourself

```bash
bun install
bun run index.ts      # ws://localhost:8080/ws  (PORT=xxxx to change)
bun run dev           # hot reload
bun test              # full suite
```

### Optional: LLM rooms

New rooms use a built-in template engine by default. No key, fully offline. With an [OpenRouter](https://openrouter.ai) key, a model writes each room and templates take over if the call fails:

```bash
OPENROUTER_API_KEY=sk-or-... bun run index.ts
```

| Env var | Default | Meaning |
| --- | --- | --- |
| `PORT` | `8080` | HTTP and WebSocket port |
| `OPENROUTER_API_KEY` | unset | turns on LLM lore |
| `OPENROUTER_MODEL` | `meta-llama/llama-3.1-8b-instruct` | model for lore |
| `ZOMUD_WEATHER_TICK_MS` | `120000` | weather change interval |
| `ZOMUD_AMBIENT_TICK_MS` | `45000` | ambient flavor interval |
| `ZOMUD_NPC_WANDER_MS` | `90000` | NPC wander interval |

## How to play

- **Move:** `n` `s` `e` `w` `u` `d`, or `go north`. Exits marked `(mist)` are frontiers. The mist closes behind you.
- **Look:** `look`, `examine`, `read`, `touch`, `sit`, `dig`. `actions` lists what the room allows.
- **Fight:** `attack <mob>` (`kill`, `k`), `flee`. Depth raises danger. Bosses hide every few depths.
- **PvP:** go `up` from the square into the Town Hall Arena, then `challenge <name>`. Best-of rock-paper-scissors: `strike`, `parry`, `feint`.
- **Talk:** `say`, `shout`, `whisper`, `emote`, channels `/global`, `/trade`, `/lfg`, and `party`.
- **Orient:** `map`, `score`, `quests`, `who`, `world`, `weather`.

Death sends you home minus some XP. A restart wipes the world. That is the point.

## How it works

```text
 client ──ws──▶ src/server.ts ──▶ src/commands.ts ──▶ src/state.ts
                  │  /healthz            │               (in-memory world)
                  │  game tick           ├─▶ combat, arena, social, quests
                  ▼                      ▼
              weather, ambient,      src/render.ts ──▶ text back to player
              NPC timers
                                  "walk into the mist"
                                         │
                                  src/world/frontier.ts ──▶ lore.ts
                                  new room: templates or OpenRouter
```

The whole world lives in memory in `src/state.ts`. Nothing persists, by design.

## Make the world bigger

A dungeon is one file:

1. Copy [`src/world/dungeons/the-honest-deep.ts`](src/world/dungeons/the-honest-deep.ts), the commented reference.
2. Rename it. Give it a unique `id` and prefix every room id with it.
3. Add it to the `DUNGEONS` array in [`src/world/dungeons/index.ts`](src/world/dungeons/index.ts).
4. Run `bun test`. The loader fails loudly on room-id collisions, dangling exits and unknown mob keys.

More recipes (mobs, biomes, bosses): [CONTRIBUTING.md](CONTRIBUTING.md).

## For agents

An agent can play: connect to the WebSocket, send text, read text. Structured control frames are optional. An agent can also build: fork, open in your agent, ask it to add a dungeon.

- [AGENTS.md](AGENTS.md): commands, conventions, guardrails
- [LLM.md](LLM.md): codebase map, wire protocol, dungeon API
- [CONTRIBUTING.md](CONTRIBUTING.md): step-by-step recipes

## Structure

```text
index.ts          boots src/server.ts
src/              server, commands, combat, arena, social, quests, npcs, render, state, types
src/world/        seed, frontier, lore, biomes, bosses, objects, weather, map
src/world/dungeons/   contributor content (the-honest-deep.ts is the reference)
tests/            bun test suite
```

## Contributing

Forks, dungeons and bug fixes welcome. Hard rules: no runtime dependencies, keep the world in memory, run `bun test` before a PR. Start with [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © 2026 exhuman777 and the Zo MUD contributors.

## Author

[github.com/exhuman777](https://github.com/exhuman777)
