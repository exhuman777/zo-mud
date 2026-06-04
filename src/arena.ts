// Town Hall Arena — fast 1v1 PvP duels.
//
// Design:
// - Both players must be in room "arena" (a safe, mob-free room).
// - challenge <name>  -> sends a pending invite; "accept" / "decline" reply.
// - Pending challenges expire after 30s.
// - On accept, a Duel object is created with separate hpA/hpB pools (default 30).
//   The duel does NOT touch p.hp / p.maxHp — losing has no PvE consequence.
// - Each round both pick strike / parry / feint (RPS):
//     strike > feint, feint > parry, parry > strike.
//     Both same -> graze, small mutual damage.
// - 12s pick timer per round. Missing your pick costs 4 dmg flat.
// - Best to zero. Winner: +15 xp, +1 W, broadcast in arena. Loser: +1 L, full hp restore in arena.
// - Spectators in the arena room see each round's resolution.
//
// All state lives in module-local maps and resets with the world.

import { c } from "./ansi.ts";
import { send } from "./social.ts";
import { players } from "./state.ts";
import type { Player } from "./types.ts";

export const ARENA_ROOM = "arena";
const DUEL_HP = 30;
const PICK_MS = 12_000;
const CHALLENGE_TTL_MS = 30_000;
const XP_REWARD = 15;
const MAX_HISTORY = 20;

export type DuelMove = "strike" | "parry" | "feint";

export type Duel = {
  id: number;
  aId: number;
  bId: number;
  hpA: number;
  hpB: number;
  pickA: DuelMove | null;
  pickB: DuelMove | null;
  round: number;
  pickDeadline: number;
  timer: ReturnType<typeof setTimeout> | null;
};

type Pending = {
  fromId: number;
  toId: number;
  expiresAt: number;
  timer: ReturnType<typeof setTimeout>;
};

type Record = { wins: number; losses: number; lastSeen: string };
type Match = { winner: string; loser: string; rounds: number; ts: number };

let nextDuelId = 1;
const duels = new Map<number, Duel>();
const playerDuel = new Map<number, number>(); // playerId -> duelId
const pendingByTarget = new Map<number, Pending>(); // targetId -> challenge from
const records = new Map<string, Record>(); // by lowercased name
const history: Match[] = [];

// --- Helpers ---
export function isInDuel(p: Player): boolean {
  return playerDuel.has(p.id);
}

export function duelOf(p: Player): Duel | null {
  const id = playerDuel.get(p.id);
  if (id == null) return null;
  return duels.get(id) ?? null;
}

function findPlayerByName(name: string): Player | null {
  const q = name.toLowerCase();
  for (const p of players.values()) if (p.name.toLowerCase() === q) return p;
  return null;
}

function tellArena(line: string, fighters: Player[]) {
  for (const f of fighters) send(f, line);
  const exclude = new Set(fighters.map(f => f.id));
  for (const o of players.values()) {
    if (o.roomId === ARENA_ROOM && !exclude.has(o.id)) send(o, line);
  }
}

function recordOf(name: string): Record {
  const k = name.toLowerCase();
  let r = records.get(k);
  if (!r) {
    r = { wins: 0, losses: 0, lastSeen: name };
    records.set(k, r);
  } else {
    r.lastSeen = name;
  }
  return r;
}

// --- Challenges ---
export function challenge(from: Player, targetName: string): void {
  if (from.roomId !== ARENA_ROOM) {
    return send(from, c("Duels happen in the Town Hall Arena. Walk 'up' from the square.", "red"));
  }
  if (isInDuel(from)) {
    return send(from, c("You're already locked in a duel.", "red"));
  }
  if (!targetName) {
    return send(from, c("Challenge whom? Try 'who' to see names.", "red"));
  }
  const to = findPlayerByName(targetName);
  if (!to) return send(from, c(`No one named '${targetName}' is here.`, "red"));
  if (to.id === from.id) return send(from, c("You cannot challenge yourself.", "red"));
  if (to.roomId !== ARENA_ROOM) {
    return send(from, c(`${to.name} is not in the arena.`, "red"));
  }
  if (isInDuel(to)) return send(from, c(`${to.name} is already dueling.`, "red"));
  if (pendingByTarget.has(to.id)) {
    const existing = pendingByTarget.get(to.id)!;
    if (existing.fromId === from.id) {
      return send(from, c("You've already challenged them. Waiting for accept.", "yellow"));
    }
    return send(from, c(`${to.name} has another challenge pending.`, "red"));
  }

  const timer = setTimeout(() => {
    const cur = pendingByTarget.get(to.id);
    if (!cur || cur.fromId !== from.id) return;
    pendingByTarget.delete(to.id);
    send(from, c(`${to.name} did not accept your challenge.`, "dim"));
    send(to, c(`The challenge from ${from.name} fades.`, "dim"));
  }, CHALLENGE_TTL_MS);

  pendingByTarget.set(to.id, {
    fromId: from.id,
    toId: to.id,
    expiresAt: Date.now() + CHALLENGE_TTL_MS,
    timer,
  });

  send(from, c(`You raise a hand toward ${to.name} and call: "First blood, by your leave?"`, "brightYellow"));
  send(to, c(`*** ${from.name} challenges you to a duel! ***`, "brightYellow"));
  send(to, c("    Type 'accept' to fight, 'decline' to refuse.", "yellow"));
  // Spectators only — fighters already got direct messages.
  for (const o of players.values()) {
    if (o.roomId === ARENA_ROOM && o.id !== from.id && o.id !== to.id) {
      send(o, c(`${from.name} challenges ${to.name} to a duel.`, "magenta"));
    }
  }
}

export function acceptChallenge(p: Player): boolean {
  const pending = pendingByTarget.get(p.id);
  if (!pending) return false;
  pendingByTarget.delete(p.id);
  clearTimeout(pending.timer);
  const from = players.get(pending.fromId);
  if (!from) {
    send(p, c("Your challenger has left.", "red"));
    return true;
  }
  if (from.roomId !== ARENA_ROOM || p.roomId !== ARENA_ROOM) {
    send(p, c("Both fighters must be in the arena.", "red"));
    send(from, c("The duel cannot start — someone left the arena.", "red"));
    return true;
  }
  startDuel(from, p);
  return true;
}

export function declineChallenge(p: Player): boolean {
  const pending = pendingByTarget.get(p.id);
  if (!pending) return false;
  pendingByTarget.delete(p.id);
  clearTimeout(pending.timer);
  const from = players.get(pending.fromId);
  send(p, c("You decline the challenge.", "yellow"));
  if (from) send(from, c(`${p.name} declines your challenge.`, "yellow"));
  return true;
}

export function hasPendingChallenge(p: Player): boolean {
  return pendingByTarget.has(p.id);
}

// --- Duel lifecycle ---
function startDuel(a: Player, b: Player): void {
  const id = nextDuelId++;
  const duel: Duel = {
    id,
    aId: a.id,
    bId: b.id,
    hpA: DUEL_HP,
    hpB: DUEL_HP,
    pickA: null,
    pickB: null,
    round: 1,
    pickDeadline: 0,
    timer: null,
  };
  duels.set(id, duel);
  playerDuel.set(a.id, id);
  playerDuel.set(b.id, id);
  send(a, "");
  send(b, "");
  send(a, banner(a, b));
  send(b, banner(b, a));
  tellArena(c(`>> ${a.name} vs ${b.name} — DUEL BEGINS <<`, "brightMagenta"), [a, b]);
  startRound(duel);
}

function banner(self: Player, other: Player): string {
  return [
    c("     ___________________________________________", "brightYellow"),
    c("    /                                           \\", "brightYellow"),
    c("   |  ", "brightYellow") + c("⚔  D U E L  ⚔", "brightRed") + c("                              |", "brightYellow"),
    c("    \\___________________________________________/", "brightYellow"),
    c(`    ${self.name}  vs  ${other.name}`, "yellow"),
    c(`    HP ${DUEL_HP} each.  Best to zero.`, "dim"),
    c("    Each round, type one of:", "dim"),
    c("      strike   ", "brightYellow") + c(" — beats feint", "dim"),
    c("      parry    ", "brightCyan") + c(" — beats strike", "dim"),
    c("      feint    ", "brightMagenta") + c(" — beats parry", "dim"),
    c("    (12 seconds per pick. Missing one costs 4 hp.)", "dim"),
  ].join("\r\n");
}

function startRound(duel: Duel): void {
  duel.pickA = null;
  duel.pickB = null;
  duel.pickDeadline = Date.now() + PICK_MS;
  if (duel.timer) clearTimeout(duel.timer);
  duel.timer = setTimeout(() => onPickTimeout(duel), PICK_MS);
  const a = players.get(duel.aId);
  const b = players.get(duel.bId);
  if (a) {
    send(a, "");
    send(a, c(`-- Round ${duel.round} --   ` +
      `${a.name} ${duelHpBar(duel.hpA)}   vs   ${b?.name ?? "?"} ${duelHpBar(duel.hpB)}`, "cyan"));
    send(a, c("> strike / parry / feint?", "brightYellow"));
  }
  if (b) {
    send(b, "");
    send(b, c(`-- Round ${duel.round} --   ` +
      `${b.name} ${duelHpBar(duel.hpB)}   vs   ${a?.name ?? "?"} ${duelHpBar(duel.hpA)}`, "cyan"));
    send(b, c("> strike / parry / feint?", "brightYellow"));
  }
}

function duelHpBar(hp: number): string {
  const cells = 10;
  const filled = Math.max(0, Math.min(cells, Math.round((hp / DUEL_HP) * cells)));
  const bar = "█".repeat(filled) + "░".repeat(cells - filled);
  const color = hp > DUEL_HP * 0.6 ? "brightGreen" : hp > DUEL_HP * 0.3 ? "yellow" : "brightRed";
  return c(`[${bar}] ${hp}/${DUEL_HP}`, color);
}

export function submitMove(p: Player, move: DuelMove): boolean {
  const duel = duelOf(p);
  if (!duel) return false;
  const isA = duel.aId === p.id;
  if (isA && duel.pickA) {
    send(p, c(`You've already chosen ${duel.pickA}. Wait for your foe.`, "dim"));
    return true;
  }
  if (!isA && duel.pickB) {
    send(p, c(`You've already chosen ${duel.pickB}. Wait for your foe.`, "dim"));
    return true;
  }
  if (isA) duel.pickA = move; else duel.pickB = move;
  send(p, c(`You ready a ${move}.`, "dim"));
  if (duel.pickA && duel.pickB) {
    if (duel.timer) { clearTimeout(duel.timer); duel.timer = null; }
    resolveRound(duel);
  }
  return true;
}

function onPickTimeout(duel: Duel): void {
  const TIMEOUT_DMG = 4;
  const a = players.get(duel.aId);
  const b = players.get(duel.bId);
  const fighters = [a, b].filter((x): x is Player => !!x);
  let line = "";
  if (!duel.pickA && !duel.pickB) {
    duel.hpA -= TIMEOUT_DMG;
    duel.hpB -= TIMEOUT_DMG;
    line = c("Both hesitate. The crowd boos. (-4 hp each)", "dim");
  } else if (!duel.pickA) {
    duel.hpA -= TIMEOUT_DMG;
    line = c(`${a?.name} hesitates and takes the hit. (-4 hp)`, "dim");
  } else if (!duel.pickB) {
    duel.hpB -= TIMEOUT_DMG;
    line = c(`${b?.name} hesitates and takes the hit. (-4 hp)`, "dim");
  }
  if (line) tellArena(line, fighters);
  if (checkEnd(duel)) return;
  if (duel.pickA && duel.pickB) {
    resolveRound(duel);
  } else {
    duel.round += 1;
    startRound(duel);
  }
}

function rollDmg(): number {
  // 6-12
  return 6 + Math.floor(Math.random() * 7);
}

function resolveRound(duel: Duel): void {
  const a = players.get(duel.aId);
  const b = players.get(duel.bId);
  const pa = duel.pickA!;
  const pb = duel.pickB!;
  let line = "";

  if (pa === pb) {
    const d = 3;
    duel.hpA -= d;
    duel.hpB -= d;
    line = c(`Both ${pa}. Blades graze. (-${d} each)`, "yellow");
  } else if (beats(pa, pb)) {
    const d = rollDmg();
    duel.hpB -= d;
    line = c(`${a?.name}'s ${pa} ${verb(pa, pb)} ${b?.name}'s ${pb}. `, "brightYellow") +
      c(`${b?.name} -${d} hp.`, "brightRed");
  } else {
    const d = rollDmg();
    duel.hpA -= d;
    line = c(`${b?.name}'s ${pb} ${verb(pb, pa)} ${a?.name}'s ${pa}. `, "brightYellow") +
      c(`${a?.name} -${d} hp.`, "brightRed");
  }

  const fighters = [a, b].filter((x): x is Player => !!x);
  tellArena(line, fighters);

  if (checkEnd(duel)) return;
  duel.round += 1;
  startRound(duel);
}

function beats(x: DuelMove, y: DuelMove): boolean {
  // strike > feint, feint > parry, parry > strike
  if (x === "strike" && y === "feint") return true;
  if (x === "feint" && y === "parry") return true;
  if (x === "parry" && y === "strike") return true;
  return false;
}

function verb(winner: DuelMove, loser: DuelMove): string {
  if (winner === "strike" && loser === "feint") return "punishes";
  if (winner === "feint" && loser === "parry") return "slips past";
  if (winner === "parry" && loser === "strike") return "turns aside";
  return "meets";
}

function checkEnd(duel: Duel): boolean {
  if (duel.hpA > 0 && duel.hpB > 0) return false;
  endDuel(duel);
  return true;
}

function endDuel(duel: Duel): void {
  if (duel.timer) { clearTimeout(duel.timer); duel.timer = null; }
  duels.delete(duel.id);
  playerDuel.delete(duel.aId);
  playerDuel.delete(duel.bId);
  const a = players.get(duel.aId);
  const b = players.get(duel.bId);
  let winner: Player | null = null;
  let loser: Player | null = null;
  if (duel.hpA <= 0 && duel.hpB <= 0) {
    const fighters = [a, b].filter((x): x is Player => !!x);
    tellArena(c(`>> ${a?.name} vs ${b?.name}: DRAW — both fall together <<`, "magenta"), fighters);
    return;
  } else if (duel.hpA <= 0) {
    winner = b;
    loser = a;
  } else {
    winner = a;
    loser = b;
  }
  if (!winner || !loser) return;

  const wRec = recordOf(winner.name);
  const lRec = recordOf(loser.name);
  wRec.wins += 1;
  lRec.losses += 1;
  history.unshift({ winner: winner.name, loser: loser.name, rounds: duel.round, ts: Date.now() });
  if (history.length > MAX_HISTORY) history.pop();

  winner.xp += XP_REWARD;
  send(winner, "");
  send(winner, c(`*** Victory! You defeat ${loser.name} in ${duel.round} round(s). +${XP_REWARD} xp ***`, "brightGreen"));
  send(loser, "");
  send(loser, c(`*** Defeat. ${winner.name} bested you in ${duel.round} round(s). ***`, "brightRed"));
  send(loser, c("    You stand again, breathing. Try them again or yield the floor.", "dim"));
  // Spectators only.
  for (const o of players.values()) {
    if (o.roomId === ARENA_ROOM && o.id !== winner.id && o.id !== loser.id) {
      send(o, c(`>> ${winner.name} defeats ${loser.name} (${duel.round} rd) <<`, "brightMagenta"));
    }
  }
}

// --- Status helpers ---
export function arenaStatus(p: Player): string {
  const lines: string[] = [c("=== Town Hall Arena ===", "cyan")];
  const here = [...players.values()].filter(o => o.roomId === ARENA_ROOM);
  lines.push(c(`  In arena now: ${here.length}`, "yellow"));
  if (here.length > 0) {
    lines.push(c("  " + here.map(o => o.name + (isInDuel(o) ? " [dueling]" : "")).join(", "), "dim"));
  }
  if (history.length > 0) {
    lines.push("");
    lines.push(c("  Recent matches:", "yellow"));
    for (const m of history.slice(0, 5)) {
      const ago = Math.max(1, Math.round((Date.now() - m.ts) / 1000));
      lines.push(c(`    ${m.winner} > ${m.loser}  (${m.rounds}r, ${ago}s ago)`, "dim"));
    }
  }
  lines.push("");
  lines.push(c("  Commands: challenge <name> / accept / decline / strike / parry / feint", "dim"));
  lines.push(c("            arena top — leaderboard", "dim"));
  return lines.join("\r\n");
}

export function arenaRecordOf(name: string): { wins: number; losses: number } | null {
  const r = records.get(name.toLowerCase());
  if (!r) return null;
  return { wins: r.wins, losses: r.losses };
}

export function arenaTop(): string {
  const all = [...records.entries()].map(([_, r]) => r)
    .filter(r => r.wins > 0 || r.losses > 0)
    .sort((a, b) => {
      const ar = a.wins - a.losses;
      const br = b.wins - b.losses;
      if (br !== ar) return br - ar;
      return b.wins - a.wins;
    });
  const lines = [c("=== Arena Leaderboard ===", "cyan")];
  if (all.length === 0) {
    lines.push(c("  No duels yet. Be the first.", "dim"));
    return lines.join("\r\n");
  }
  for (let i = 0; i < Math.min(10, all.length); i++) {
    const r = all[i]!;
    const wr = r.wins + r.losses === 0 ? 0 : Math.round(100 * r.wins / (r.wins + r.losses));
    lines.push(`  ${i + 1}. ${r.lastSeen}  ` +
      c(`W ${r.wins}`, "brightGreen") + " / " +
      c(`L ${r.losses}`, "brightRed") + "   " +
      c(`(${wr}%)`, "dim"));
  }
  lines.push(c("Resets when the world resets.", "dim"));
  return lines.join("\r\n");
}

// Spectator cheer — only fires inside the arena room. Returns true if the
// cheer was directed at a real fighter (i.e. handled here); the caller can
// fall through to the generic in-room emote otherwise.
export function arenaCheer(p: Player, target: string): boolean {
  if (p.roomId !== ARENA_ROOM) return false;
  if (!target) return false;
  const tp = findPlayerByName(target);
  if (!tp) return false;
  if (!isInDuel(tp)) return false;
  // Don't spam if cheering yourself in a duel.
  if (tp.id === p.id) return false;
  const line = c(`* ${p.name} cheers for ${tp.name}!`, "brightMagenta");
  // Tell the cheerer privately, then everyone in arena (including fighters).
  send(p, c(`* You cheer for ${tp.name}.`, "magenta"));
  for (const o of players.values()) {
    if (o.roomId !== ARENA_ROOM) continue;
    if (o.id === p.id) continue;
    send(o, line);
  }
  return true;
}

// Cleanup on disconnect
export function cleanupPlayerDuels(p: Player): void {
  // Remove pending challenges from/to this player
  for (const [tid, pend] of pendingByTarget.entries()) {
    if (pend.fromId === p.id || pend.toId === p.id) {
      clearTimeout(pend.timer);
      pendingByTarget.delete(tid);
    }
  }
  const did = playerDuel.get(p.id);
  if (did != null) {
    const duel = duels.get(did);
    if (duel) {
      // Forfeit: opponent wins
      const otherId = duel.aId === p.id ? duel.bId : duel.aId;
      if (duel.aId === p.id) duel.hpA = 0; else duel.hpB = 0;
      const other = players.get(otherId);
      if (other) send(other, c(`${p.name} flees the arena. You win by default.`, "brightYellow"));
      endDuel(duel);
    }
    playerDuel.delete(p.id);
  }
}
