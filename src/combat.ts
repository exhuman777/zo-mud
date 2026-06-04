import { c, dmg, hpReadout } from "./ansi.ts";
import { mobs, players, ROOMS } from "./state.ts";
import type { Mob, Player } from "./types.ts";
import {
  broadcastAll, broadcastRoom, getParty, partyMembersInRoom,
  pushStatus, send,
} from "./social.ts";
import { describeRoom } from "./render.ts";
import { onMobKilled, advanceTutorial } from "./quests.ts";

export function rollDmg(d: [number, number]): number {
  return Math.floor(Math.random() * (d[1] - d[0] + 1)) + d[0];
}

// Damage-tier verb table — punctuates the combat log with feel.
function strikeVerb(damage: number, dmgMax: number): string {
  const ratio = dmgMax > 0 ? damage / dmgMax : 0;
  if (ratio <= 0.34) return "glance off";
  if (ratio <= 0.67) return "clip";
  if (ratio <= 0.95) return "carve into";
  return "crush";
}

function mobHitVerb(damage: number, dmgMax: number): string {
  const ratio = dmgMax > 0 ? damage / dmgMax : 0;
  if (ratio <= 0.34) return "scrapes";
  if (ratio <= 0.67) return "rakes";
  if (ratio <= 0.95) return "tears into";
  return "savages";
}

function awardXp(p: Player, amount: number) {
  p.xp += amount;
  send(p, c(`+${amount} xp `, "brightCyan") + c(`(total ${p.xp})`, "dim"));
  levelCheck(p);
  pushStatus(p);
}

export function attackMob(p: Player, mobId: number) {
  const m = mobs.get(mobId);
  if (!m || !m.alive) return;
  let damage = rollDmg(p.damage);
  // Crit when the wanderer is bloodied — desperation strike.
  let crit = false;
  if (p.hp / p.maxHp <= 0.3 && Math.random() < 0.25) {
    damage = Math.floor(damage * 1.75);
    crit = true;
  }
  m.hp -= damage;
  m.engagedBy.add(p.id);
  const verb = strikeVerb(damage, p.damage[1]);
  const critTag = crit ? c(" *CRIT*", "brightRed") : "";
  send(p,
    c(`You ${verb} `, "brightYellow") +
    c(m.template.name, "yellow") +
    c(` for `, "brightYellow") + dmg(damage) + critTag +
    c(` damage. `, "brightYellow") +
    c(`(${Math.max(0, m.hp)}/${m.maxHp})`, "dim")
  );
  broadcastRoom(p.roomId,
    c(`${p.name} `, "yellow") + c(`${verb}s `, "dim") + c(m.template.name, "yellow") + " " + dmg(damage) + critTag,
    p.id);
  if (m.hp <= 0) {
    m.alive = false;
    const respawnDelay = m.template.boss ? 5 * 60 * 1000 : 30_000;
    m.respawnAt = Date.now() + respawnDelay;
    p.target = null;
    p.kills = (p.kills ?? 0) + 1;
    broadcastRoom(p.roomId,
      c(`${m.template.name} `, "red") + c(`collapses. `, "dim") +
      c(`${p.name} `, "brightYellow") + c(`stands victorious.`, "brightGreen")
    );

    if (m.template.boss) {
      const depth = ROOMS[p.roomId]?.depth ?? 0;
      broadcastAll(c(`* Word travels: `, "brightMagenta") +
        c(`${p.name}`, "brightYellow") + c(` has felled `, "brightMagenta") +
        c(`${m.template.name}`, "brightRed") + c(` at depth ${depth}.`, "brightMagenta"));
    }

    const party = getParty(p);
    if (party) {
      const here = partyMembersInRoom(party, p.roomId);
      const share = Math.max(1, Math.floor(m.template.xp / here.length));
      for (const member of here) {
        awardXp(member, share);
        onMobKilled(member, m.template.key);
      }
    } else {
      awardXp(p, m.template.xp);
      onMobKilled(p, m.template.key);
    }

    for (const pid of m.engagedBy) {
      const op = players.get(pid);
      if (op && op.target === m.id) op.target = null;
    }
  }
  pushStatus(p);
}

export function levelCheck(p: Player) {
  const need = p.level * 50;
  if (p.xp >= need) {
    p.xp -= need;
    p.level += 1;
    p.maxHp += 5;
    p.hp = p.maxHp;
    p.damage = [p.damage[0] + 1, p.damage[1] + 1];
    send(p, c(`*** You reach level ${p.level}! HP and damage increased. ***`, "brightMagenta"));
    broadcastAll(c(`${p.name} grows stronger (level ${p.level}).`, "magenta"), p.id);
  }
}

export function mobAttack(m: Mob) {
  const candidates = [...m.engagedBy]
    .map(pid => players.get(pid))
    .filter((p): p is Player => !!p && p.roomId === m.roomId && p.hp > 0);
  if (!candidates.length) return;
  const idx = Math.floor(Math.random() * candidates.length);
  const target = candidates[idx]!;
  const damage = rollDmg(m.template.damage);
  target.hp -= damage;
  const verb = mobHitVerb(damage, m.template.damage[1]);
  // Color flash when the wanderer is near-death.
  const ratio = target.hp / target.maxHp;
  const warn = ratio <= 0 ? "" : ratio < 0.15
    ? "  " + c("*** YOU ARE DYING ***", "brightRed")
    : ratio < 0.3 ? "  " + c("(near death)", "brightRed") : "";
  send(target,
    c(`${m.template.name} `, "red") +
    c(`${verb} you for `, "brightRed") + dmg(damage) +
    c(` damage. `, "brightRed") +
    hpReadout(target.hp, target.maxHp) + warn
  );
  broadcastRoom(target.roomId,
    c(`${m.template.name} `, "red") + c(`${verb} `, "dim") + c(target.name, "yellow") + " " + dmg(damage),
    target.id);
  if (target.hp <= 0) {
    handleDeath(target, m);
  }
  pushStatus(target);
}

function eulogyLine(p: Player, killer: Mob | null): string {
  const depth = ROOMS[p.roomId]?.depth ?? 0;
  const kills = p.kills ?? 0;
  if (killer?.template.boss) {
    return `${p.name} stood against ${killer.template.name} at depth ${depth}, and was answered.`;
  }
  if (depth >= 5) {
    return `${p.name} walked deeper than wisdom (depth ${depth}). The mist remembers them.`;
  }
  if (kills >= 5) {
    return `${p.name} fell short. ${kills} kills behind them, the road ahead now closed.`;
  }
  if (kills === 0) {
    return `${p.name} died unblooded. The world will not even pause.`;
  }
  return `${p.name} fell. ${kills} kill${kills === 1 ? "" : "s"} carved into a name no one will repeat.`;
}

export function handleDeath(p: Player, killer: Mob | null = null) {
  const depth = ROOMS[p.roomId]?.depth ?? 0;
  const kills = p.kills ?? 0;
  const eulogy = eulogyLine(p, killer);

  // Personal tombstone (only the dying player sees this).
  const stone = [
    "",
    c("              .-=========-.", "brightYellow"),
    c("              |  R · I · P  |", "brightYellow"),
    c("              |             |", "brightYellow"),
    c(`              |  ${(p.name).padEnd(11).slice(0, 11)}|`, "brightYellow"),
    c(`              | depth ${String(depth).padEnd(5)} |`, "yellow"),
    c(`              | kills ${String(kills).padEnd(5)} |`, "yellow"),
    c("              |             |", "brightYellow"),
    c("              '-=========-'", "brightYellow"),
    c("                |||     |||", "dim"),
    c("              ~~~~~~~~~~~~~~~", "dim"),
    "",
    c(`  "${eulogy}"`, "brightMagenta"),
    "",
    c("  -25% xp.  You wake in Town Square, breath returning slow.", "magenta"),
    "",
  ];
  for (const line of stone) send(p, line);

  // Spectator broadcast.
  broadcastRoom(p.roomId,
    c(`${p.name} falls. The body fades; the soul drifts toward the square.`, "brightMagenta"),
    p.id);
  // Notable kills (boss / deep / many) get a global murmur.
  if (killer?.template.boss || depth >= 5 || kills >= 10) {
    broadcastAll(c(`* The bell rings once: ${eulogy}`, "magenta"), p.id);
  }

  p.xp = Math.floor(p.xp * 0.75);
  p.hp = p.maxHp;
  p.target = null;
  for (const m of mobs.values()) m.engagedBy.delete(p.id);
  p.roomId = "square";
  broadcastRoom("square", c(`${p.name} materializes by the fountain.`, "magenta"), p.id);
  send(p, "");
  send(p, describeRoom(p));
  pushStatus(p);
}
