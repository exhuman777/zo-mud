import { c } from "./ansi.ts";
import { mobs, players, ROOMS } from "./state.ts";
import type { Direction, ObjectAction, Player } from "./types.ts";
import { npcsInRoom } from "./npcs.ts";

export function describeRoom(p: Player): string {
  const room = ROOMS[p.roomId];
  if (!room) return c("You stand nowhere in particular.", "red");

  const lines: string[] = [];
  let title = room.depth && room.depth > 0
    ? `${room.name} ${c(`[depth ${room.depth}]`, "dim")}`
    : room.name;
  if (room.bossLair) title = title + " " + c("[BOSS LAIR]", "brightRed");

  lines.push(c(title, "brightYellow"));
  lines.push(c(room.desc, "gray"));

  const exits = Object.keys(room.exits) as Direction[];
  const frontiers = room.frontiers ? [...room.frontiers] : [];
  const exitParts: string[] = [
    ...exits.map(d => c(d, "brightBlue")),
    ...frontiers.map(d => c(d, "brightBlue") + " " + c("(mist)", "brightMagenta")),
  ];
  if (exitParts.length === 0) {
    lines.push(c("Exits: ", "blue") + c("none. The world has folded shut here.", "dim"));
  } else {
    lines.push(c("Exits: ", "blue") + exitParts.join(c(", ", "dim")));
  }

  let visibleObjects: { key: string; verbs: ObjectAction[] }[] = [];
  if (room.objects && room.objects.length > 0) {
    const visible = room.objects.filter(o => !o.hidden);
    if (visible.length > 0) {
      lines.push(c("Notable: ", "brightCyan") + c(visible.map(o => o.shortDesc).join(" "), "cyan"));
      visibleObjects = visible.map(o => ({
        key: o.key,
        verbs: (Object.keys(o.actions) as ObjectAction[]),
      }));
    }
  }

  const here = [...mobs.values()].filter(m => m.alive && m.roomId === room.id);
  if (here.length) {
    for (const m of here) {
      const hpFrac = m.hp / m.maxHp;
      const tag = hpFrac < 0.4 ? c(" [bloodied]", "brightRed")
        : hpFrac < 0.8 ? c(" [hurt]", "yellow") : "";
      const bossTag = m.template.boss ? c(" [BOSS]", "brightRed") : "";
      lines.push(c("> ", "brightRed") + c(m.template.name, "red") + bossTag + tag + c(` (${m.template.flavor})`, "dim"));
    }
  }
  const others = [...players.values()].filter(o => o.roomId === room.id && o.id !== p.id);
  if (others.length) {
    lines.push(c("Also here: ", "brightMagenta") + c(others.map(o => o.name).join(", "), "magenta"));
  }
  const npcs = npcsInRoom(room.id);
  if (npcs.length) {
    for (const n of npcs) {
      lines.push(c("· ", "brightMagenta") + c(n.shortDesc, "magenta") + c(` (talk ${n.key})`, "dim"));
    }
  }

  // Discoverability: list actionable verbs for every interactive thing in view.
  const actionGroups: string[] = [];
  for (const o of visibleObjects) {
    if (o.verbs.length === 0) continue;
    actionGroups.push(c(o.key, "brightYellow") + c(" (", "dim") + o.verbs.join(", ") + c(")", "dim"));
  }
  if (actionGroups.length > 0) {
    lines.push(c("You can: ", "yellow") + actionGroups.join(c("  ·  ", "dim")));
  }
  if (here.length) {
    const targets = here.map(m => c(m.template.key, "brightRed")).join(c(", ", "dim"));
    lines.push(c("Targets: ", "yellow") + targets + c("  — 'attack <name>'", "dim"));
  }
  if (others.length) {
    const names = others.map(o => c(o.name, "brightMagenta")).join(c(", ", "dim"));
    lines.push(c("Players: ", "yellow") + names + c("  — 'whisper <name> ...' or 'say ...'", "dim"));
  }
  if (npcs.length) {
    const names = npcs.map(n => c(n.key, "brightMagenta")).join(c(", ", "dim"));
    lines.push(c("Talk to: ", "yellow") + names + c("  — 'talk <name>'", "dim"));
  }
  if (room.pvp) {
    lines.push("");
    lines.push(c("⚔  PvP arena. ", "brightRed") +
      c("challenge <name>", "brightYellow") + c(" to duel. ", "dim") +
      c("'arena top'", "brightYellow") + c(" for the leaderboard.", "dim"));
    if (others.length === 0) {
      lines.push(c("   You stand alone on the sand. Wait for a foe, or 'who' to find one.", "dim"));
    }
  }
  return lines.join("\r\n");
}
