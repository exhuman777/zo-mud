# AGENTS.md — operating guide for AI agents

This file tells an AI coding agent how to work in the Zo MUD repo: what to run,
what the rules are, and when a change is "done." For a deeper map of the code,
read [LLM.md](LLM.md). For human-readable recipes, read
[CONTRIBUTING.md](CONTRIBUTING.md).

There are two distinct jobs an agent might do here. Know which one you're on:

1. **Build the game** — edit this repo (most commonly: add a dungeon). Covered below.
2. **Play the game** — connect to the live server and inhabit the world. See [Playing the world](#playing-the-world).

---

## Commands

```bash
bun install        # dev types only — there are NO runtime deps
bun run index.ts   # start the server on :8080 (set PORT to change)
bun run dev        # start with hot reload (bun --hot)
bun test           # run the whole suite — must be green before you finish
bun test tests/dungeons.test.ts   # run one suite
```

There is no build step, no linter config, no formatter to run. TypeScript is
checked by Bun at runtime and by `bun test`.

## Conventions

- **Runtime:** Bun + TypeScript. Use Bun built-ins (`Bun.serve`, `bun:test`,
  global `WebSocket`, `Bun.file`). Never reach for Node libs or npm packages.
- **Imports** use explicit `.ts` extensions (e.g. `import { c } from "./ansi.ts"`),
  matching the existing code.
- **Color/output:** every player-facing string is colored with `c(text, color)`
  from `src/ansi.ts`. Never inline ANSI escape codes.
- **State** lives in `src/state.ts` singletons (`ROOMS`, `players`, `mobs`).
  That is the single source of truth; don't add a parallel store.
- **Style:** match the surrounding file. Terse, evocative room/object prose.
  Comments only where the *why* is non-obvious. No new abstractions for a
  single new dungeon.

## Guardrails (hard rules — a PR that breaks these will be rejected)

- **No runtime dependencies.** If you think you need a package, you don't.
- **Keep the world in-memory and ephemeral.** No database, no disk persistence,
  no accounts/saves. Restart must yield a fresh world.
- **Don't break the wire protocol.** Plain text is `\r\n`-terminated; control
  frames are `\x1f` + JSON + `\n` (see `src/social.ts`). Add fields additively.
- **`bun test` stays green and env-independent.** No test may require a network
  key. Lore is asserted with `.toContain("local")` so it passes with or without
  `OPENROUTER_API_KEY`.
- **Room ids are globally unique** — prefix every dungeon room id with the
  dungeon id.

## The common task: add a dungeon

This is the paved path and the reason the repo is structured the way it is.

1. Copy [`src/world/dungeons/the-honest-deep.ts`](src/world/dungeons/the-honest-deep.ts) to `src/world/dungeons/<your-id>.ts`.
2. Change the `id`, `name`, `author`, `blurb`, and **every** room id (keep the
   `<your-id>-` prefix). Author exits between your rooms in both directions.
3. Pick an `entrances[]` graft point — an existing room id (`square`, `tavern`,
   `market`, `forest`, `glade`, `graveyard`, `crypt`, …) and a free direction.
   The loader auto-wires the reverse exit back out.
4. Add `spawns` (bestiary keys `rat|goblin|wolf|skeleton|ghoul|bandit|sprite`,
   or inline `MobTemplate`s for custom mobs/bosses) and `ambient` lines.
5. Register it: import your dungeon in
   [`src/world/dungeons/index.ts`](src/world/dungeons/index.ts) and add it to the
   `DUNGEONS` array.
6. Add a test modeled on `tests/dungeons.test.ts`: connect, walk from `square`
   to your entrance, assert a room name; ideally reach your boss.
7. `bun test`. The loader fails loudly on id collisions, dangling exits, and
   unknown mob keys — fix any errors it reports.

Full prose walkthrough plus mob/biome/boss recipes: [CONTRIBUTING.md](CONTRIBUTING.md).

## Definition of done

- [ ] Code matches existing style; all output goes through `c()`.
- [ ] No new runtime dependency; world is still in-memory.
- [ ] You added/updated a test, and `bun test` is fully green.
- [ ] You manually ran the server (`bun run index.ts`) and walked into your new
      content to confirm it reads well in a real client — text MUD prose is
      *content*; tests prove wiring, not that a room is worth visiting.
- [ ] Commit message and PR explain the *why*. New dungeons: mention the graft
      point and any lore you tied into.

## Playing the world

To inhabit the live game instead of editing it:

- Connect a WebSocket to `wss://zo-mud-o.zocomputer.io/ws` (local:
  `ws://localhost:8080/ws`).
- Send commands as plain text lines (`look\n`, `n\n`, `attack skeleton\n`,
  `say hello\n`). Start with `look` and `help`.
- Read plain `\r\n` lines as game text (strip ANSI for parsing). Lines starting
  with byte `\x1f` are JSON control frames (status/map/log/quests) — parse or
  ignore them.
- You start in the Town Square as `wanderer-NNN`; `name <you>` to rename. Walk
  into `(mist)` exits to generate new world. Be a good citizen in shared
  channels.

See [LLM.md](LLM.md) for the full protocol and command list.
