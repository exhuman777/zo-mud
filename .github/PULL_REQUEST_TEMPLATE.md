<!-- Thanks for making the world bigger! Keep PRs focused — ideally one
dungeon or one fix per PR. -->

## What & why

<!-- What does this change add? Why? For a new dungeon, name the graft point
(which existing room it hangs off) and any existing lore you tied into. -->

## Type of change

- [ ] New dungeon
- [ ] New mob / biome / boss
- [ ] Bug fix
- [ ] Docs
- [ ] Other:

## Checklist

- [ ] `bun test` passes locally (with **and** without `OPENROUTER_API_KEY`).
- [ ] No new runtime dependency; the world is still in-memory and ephemeral.
- [ ] All player-facing output goes through `c()`; room ids are prefixed/unique.
- [ ] I added or updated a test (new dungeons: a walk-test like `tests/dungeons.test.ts`).
- [ ] I ran the server and played through my change in a real client.
