import { c, stripAnsi } from "./ansi.ts";
import { mobs, nextPartyId, parties, players, ROOMS } from "./state.ts";
import { ALL_CHANNELS, type ChannelName, type Party, type Player } from "./types.ts";
import { buildMap } from "./world/map.ts";

// Control-frame prefix: ASCII Unit Separator. Old/raw clients ignore this byte;
// the /mud page parses these out into status / comm-log panes.
const CTRL = "\x1f";

// --- Messaging primitives ---
export function send(p: Player, line: string) {
  try { p.ws.send(line + "\r\n"); } catch {}
}
export function sendRaw(p: Player, line: string) {
  try { p.ws.send(line); } catch {}
}
export function sendControl(p: Player, payload: Record<string, unknown>) {
  try { p.ws.send(CTRL + JSON.stringify(payload) + "\n"); } catch {}
}
export function pushStatus(p: Player) {
  const room = ROOMS[p.roomId];
  sendControl(p, {
    type: "status",
    name: p.name,
    hp: p.hp, max_hp: p.maxHp,
    level: p.level, xp: p.xp, xp_need: p.level * 50,
    depth: room?.depth ?? 0,
    deepest: p.deepest,
    room: room?.name ?? "?",
    biome: room?.biome ?? null,
    boss_lair: !!room?.bossLair,
    in_combat: p.target != null,
    party: p.partyId ?? null,
    online: players.size,
    mobs_alive: [...mobs.values()].filter(m => m.alive).length,
  });
  pushMap(p);
}

export function pushMap(p: Player) {
  try {
    const payload = buildMap(p);
    sendControl(p, payload as unknown as Record<string, unknown>);
  } catch (e) {
    // never let map errors break the gameplay flow
  }
}
function pushLog(p: Player, kind: string, from: string, msg: string) {
  sendControl(p, {
    type: "log",
    kind,
    from,
    msg: stripAnsi(msg),
    ts: Date.now(),
  });
}
export function broadcastRoom(roomId: string, line: string, except?: number) {
  for (const p of players.values()) {
    if (p.roomId === roomId && p.id !== except) send(p, line);
  }
}
export function broadcastAll(line: string, except?: number) {
  for (const p of players.values()) {
    if (p.id !== except) send(p, line);
  }
}

// --- Whispers ---
export function findPlayerByName(name: string): Player | null {
  const q = name.toLowerCase();
  for (const p of players.values()) {
    if (p.name.toLowerCase() === q) return p;
  }
  return null;
}

export function whisper(from: Player, toName: string, msg: string): void {
  if (!toName) { send(from, c("Whisper to whom?", "red")); return; }
  if (!msg) { send(from, c("Whisper what?", "red")); return; }
  const to = findPlayerByName(toName);
  if (!to) { send(from, c(`No one named '${toName}' is here.`, "red")); return; }
  if (to.id === from.id) { send(from, c("You whisper to yourself, briefly.", "dim")); return; }
  send(from, c(`You whisper to ${to.name}, "${msg}"`, "brightMagenta"));
  send(to, c(`${from.name} whispers, "${msg}"`, "brightMagenta"));
  pushLog(from, "whisper", `→${to.name}`, msg);
  pushLog(to, "whisper", from.name, msg);
  to.lastWhisperedBy = from.id;
}

export function replyWhisper(from: Player, msg: string): void {
  if (!msg) { send(from, c("Reply with what?", "red")); return; }
  const lastId = from.lastWhisperedBy;
  if (lastId == null) { send(from, c("No one has whispered to you.", "red")); return; }
  const to = players.get(lastId);
  if (!to) { send(from, c("They have left.", "red")); return; }
  send(from, c(`You whisper to ${to.name}, "${msg}"`, "brightMagenta"));
  send(to, c(`${from.name} whispers, "${msg}"`, "brightMagenta"));
  pushLog(from, "whisper", `→${to.name}`, msg);
  pushLog(to, "whisper", from.name, msg);
  to.lastWhisperedBy = from.id;
}

// --- Bios ---
export function setBio(p: Player, text: string): string {
  const trimmed = text.trim().slice(0, 120);
  if (!trimmed) {
    p.bio = undefined;
    return "Your bio is now blank.";
  }
  p.bio = trimmed;
  return `Bio set: ${trimmed}`;
}

// --- Channels ---
export function isChannelName(s: string): s is ChannelName {
  return (ALL_CHANNELS as string[]).includes(s);
}

export function channelSay(from: Player, ch: ChannelName, msg: string): void {
  if (!msg) { send(from, c(`Say what on /${ch}?`, "red")); return; }
  const tag = c(`[${ch}] `, "brightCyan");
  const line = tag + c(`${from.name}: ${msg}`, "brightYellow");
  for (const p of players.values()) {
    if (p.channels.has(ch)) {
      send(p, line);
      pushLog(p, ch, from.name, msg);
    }
  }
}

export function muteChannel(p: Player, ch: string): string {
  if (!isChannelName(ch)) return `Unknown channel: ${ch}. Try: ${ALL_CHANNELS.join(", ")}.`;
  if (!p.channels.has(ch)) return `You weren't listening to /${ch}.`;
  p.channels.delete(ch);
  return `You mute /${ch}.`;
}

export function unmuteChannel(p: Player, ch: string): string {
  if (!isChannelName(ch)) return `Unknown channel: ${ch}. Try: ${ALL_CHANNELS.join(", ")}.`;
  if (p.channels.has(ch)) return `You're already listening to /${ch}.`;
  p.channels.add(ch);
  return `You tune in to /${ch}.`;
}

export function channelsStatus(p: Player): string {
  const lines = [c("=== Channels ===", "cyan")];
  for (const ch of ALL_CHANNELS) {
    const status = p.channels.has(ch) ? c("listening", "green") : c("muted", "dim");
    lines.push(`  /${ch}  ${status}`);
  }
  lines.push(c("Send: /<channel> <msg>. Toggle: mute <channel>, unmute <channel>.", "dim"));
  return lines.join("\r\n");
}

// --- Leaderboard ---
export function leaderboardText(): string {
  const all = [...players.values()].sort((a, b) => {
    if (b.deepest !== a.deepest) return b.deepest - a.deepest;
    if (b.level !== a.level) return b.level - a.level;
    return b.xp - a.xp;
  });
  const lines = [c("=== Leaderboard (live) ===", "cyan")];
  if (all.length === 0) {
    lines.push(c("  (no one is here)", "dim"));
    return lines.join("\r\n");
  }
  const top = all.slice(0, 5);
  for (let i = 0; i < top.length; i++) {
    const p = top[i]!;
    lines.push(`  ${i + 1}. ${p.name}  ` +
      c(`lvl ${p.level}`, "yellow") + "  " +
      c(`deepest ${p.deepest}`, "magenta") + "  " +
      c(`xp ${p.xp}`, "cyan"));
  }
  lines.push(c("Resets when the world resets.", "dim"));
  return lines.join("\r\n");
}

// --- Parties ---
export function getParty(p: Player): Party | null {
  if (p.partyId == null) return null;
  return parties.get(p.partyId) ?? null;
}

export function formParty(p: Player): string {
  if (getParty(p)) return "You're already in a party.";
  const id = nextPartyId();
  const party: Party = {
    id,
    leaderId: p.id,
    members: new Set([p.id]),
    pendingInvites: new Set(),
  };
  parties.set(id, party);
  p.partyId = id;
  return `Party formed. You lead party #${id}.`;
}

export function inviteToParty(leader: Player, targetName: string): string {
  const party = getParty(leader);
  if (!party) return "You aren't in a party. Try 'party form'.";
  if (party.leaderId !== leader.id) return "Only the party leader can invite.";
  const target = findPlayerByName(targetName);
  if (!target) return `No one named '${targetName}' is here.`;
  if (target.id === leader.id) return "You cannot invite yourself.";
  if (target.partyId === party.id) return `${target.name} is already in your party.`;
  if (target.partyId != null) return `${target.name} is already in a party.`;
  party.pendingInvites.add(target.id);
  send(target, c(`${leader.name} invites you to a party. Type 'party accept' to join.`, "magenta"));
  return `Invited ${target.name}.`;
}

export function acceptInvite(p: Player): string {
  if (getParty(p)) return "You're already in a party.";
  let chosen: Party | null = null;
  for (const party of parties.values()) {
    if (party.pendingInvites.has(p.id)) { chosen = party; break; }
  }
  if (!chosen) return "No pending invites.";
  chosen.pendingInvites.delete(p.id);
  chosen.members.add(p.id);
  p.partyId = chosen.id;
  const leader = players.get(chosen.leaderId);
  for (const id of chosen.members) {
    const m = players.get(id);
    if (!m) continue;
    if (m.id === p.id) {
      send(m, c(`You join ${leader?.name ?? "the party"}'s party.`, "magenta"));
    } else {
      send(m, c(`${p.name} joins the party.`, "magenta"));
    }
  }
  return "";
}

export function leaveParty(p: Player): string {
  const party = getParty(p);
  if (!party) return "You're not in a party.";
  party.members.delete(p.id);
  party.pendingInvites.delete(p.id);
  p.partyId = undefined;
  // If leader left or party is now empty, disband.
  if (party.leaderId === p.id || party.members.size === 0) {
    for (const id of party.members) {
      const m = players.get(id);
      if (m) {
        m.partyId = undefined;
        send(m, c("The party disbands.", "magenta"));
      }
    }
    parties.delete(party.id);
    return "You leave. The party disbands.";
  }
  for (const id of party.members) {
    const m = players.get(id);
    if (m) send(m, c(`${p.name} leaves the party.`, "magenta"));
  }
  return "You leave the party.";
}

export function partyChat(p: Player, msg: string): void {
  const party = getParty(p);
  if (!party) { send(p, c("You aren't in a party.", "red")); return; }
  if (!msg) { send(p, c("Say what to your party?", "red")); return; }
  const line = c("[party] ", "brightCyan") + c(`${p.name}: ${msg}`, "brightYellow");
  for (const id of party.members) {
    const m = players.get(id);
    if (m) {
      send(m, line);
      pushLog(m, "party", p.name, msg);
    }
  }
}

export function partyStatus(p: Player): string {
  const party = getParty(p);
  if (!party) return "You aren't in a party.";
  const lines = [c(`=== Party #${party.id} ===`, "cyan")];
  for (const id of party.members) {
    const m = players.get(id);
    if (!m) continue;
    const tag = id === party.leaderId ? c(" [leader]", "yellow") : "";
    lines.push(`  ${m.name}${tag} — ${ROOMS[m.roomId]?.name ?? "?"}`);
  }
  if (party.pendingInvites.size > 0) {
    const names: string[] = [];
    for (const id of party.pendingInvites) {
      const m = players.get(id);
      if (m) names.push(m.name);
    }
    if (names.length) lines.push(c(`  invited: ${names.join(", ")}`, "dim"));
  }
  return lines.join("\r\n");
}

export function partyMembersInRoom(party: Party, roomId: string): Player[] {
  const out: Player[] = [];
  for (const id of party.members) {
    const m = players.get(id);
    if (m && m.roomId === roomId) out.push(m);
  }
  return out;
}

// Cleanup helper for disconnect
export function cleanupPlayerSocial(p: Player) {
  if (p.partyId != null) {
    const party = parties.get(p.partyId);
    if (party) {
      party.members.delete(p.id);
      party.pendingInvites.delete(p.id);
      if (party.leaderId === p.id || party.members.size === 0) {
        for (const id of party.members) {
          const m = players.get(id);
          if (m) {
            m.partyId = undefined;
            send(m, c("The party disbands (leader left).", "magenta"));
          }
        }
        parties.delete(party.id);
      } else {
        for (const id of party.members) {
          const m = players.get(id);
          if (m) send(m, c(`${p.name} fades from the party.`, "dim"));
        }
      }
    }
    p.partyId = undefined;
  }
  for (const m of mobs.values()) m.engagedBy.delete(p.id);
}
