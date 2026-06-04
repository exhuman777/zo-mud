import { c } from "./ansi.ts";
import { handleCommand } from "./commands.ts";
import { mobAttack } from "./combat.ts";
import { describeRoom } from "./render.ts";
import {
  broadcastRoom, cleanupPlayerSocial, pushStatus, send, sendRaw,
} from "./social.ts";
import { mobs, nextPlayerId, players, ROOMS } from "./state.ts";
import type { Player } from "./types.ts";
import { ALL_CHANNELS } from "./types.ts";
import { lore } from "./world/lore.ts";
import { seedWorld } from "./world/seed.ts";
import { startAmbientLoop, startWeatherLoop } from "./world/weather.ts";
import { initQuests, pushQuests, questsText, sendTutorialStep } from "./quests.ts";
import { cleanupPlayerDuels } from "./arena.ts";
import { seedNpcs, startNpcWander } from "./npcs.ts";

const PORT = Number(process.env.PORT ?? 8080);

function sendIntro(p: Player) {
  const lines = [
    c("╔══════════════════════════════════════════════════════════════╗", "brightCyan"),
    c("║", "brightCyan") + "        " + c("⚔  W E L C O M E   T O   Z O · M U D  ⚔", "brightYellow") + "         " + c("║", "brightCyan"),
    c("║", "brightCyan") + "      " + c("an ephemeral world — no accounts, no saves", "dim") + "        " + c("║", "brightCyan"),
    c("╚══════════════════════════════════════════════════════════════╝", "brightCyan"),
    "",
    c(`You are ${p.name}. Use 'name <new>' to rename yourself.`, "yellow"),
    c(`Lore engine: ${lore.name}. ${players.size > 1 ? `${players.size - 1} other(s) online.` : "No AI key set — rooms use templated lore."}`, "dim"),
    "",
    c("┌─ BASIC CONTROLS ─────────────────────────────────────────────┐", "cyan"),
    c("│", "cyan") + "  " + c("look", "brightYellow") + "          describe the room you are in              " + c("│", "cyan"),
    c("│", "cyan") + "  " + c("n s e w u d", "brightYellow") + "   move (also: 'go north', etc.)              " + c("│", "cyan"),
    c("│", "cyan") + "  " + c("examine X", "brightYellow") + "     look closer at a thing in the room        " + c("│", "cyan"),
    c("│", "cyan") + "  " + c("attack X", "brightYellow") + "      strike a mob (alias: 'kill', 'k')          " + c("│", "cyan"),
    c("│", "cyan") + "  " + c("say HI", "brightYellow") + "        speak to others in this room               " + c("│", "cyan"),
    c("│", "cyan") + "  " + c("/global HI", "brightYellow") + "    shout across the whole world              " + c("│", "cyan"),
    c("│", "cyan") + "  " + c("up", "brightYellow") + "            climb to the Town Hall Arena (PvP duels)  " + c("│", "cyan"),
    c("│", "cyan") + "  " + c("map", "brightYellow") + "           print a small map of nearby rooms         " + c("│", "cyan"),
    c("│", "cyan") + "  " + c("quests", "brightYellow") + "        show your current tutorial quests         " + c("│", "cyan"),
    c("│", "cyan") + "  " + c("help", "brightYellow") + "          full command list                         " + c("│", "cyan"),
    c("└──────────────────────────────────────────────────────────────┘", "cyan"),
    "",
    c("Exits marked ", "dim") + c("(mist)", "brightMagenta") + c(" are frontiers — walking in unfolds a", "dim"),
    c("new place. The mist closes behind you. There is no return.", "dim"),
    "",
    c("Two starter quests await. Type 'quests' to see them:", "brightCyan"),
    questsText(p),
    "",
    c("─── the world is yours. start with 'look', or pick a direction and walk. ───", "brightCyan"),
    "",
  ];
  for (const l of lines) send(p, l);
}

seedWorld();
seedNpcs();
console.log(`zo-mud lore engine: ${lore.name}`);

startWeatherLoop(Number(process.env.ZOMUD_WEATHER_TICK_MS ?? 120_000));
startAmbientLoop(Number(process.env.ZOMUD_AMBIENT_TICK_MS ?? 45_000));
startNpcWander(Number(process.env.ZOMUD_NPC_WANDER_MS ?? 90_000));

const TICK_MS = 2500;
setInterval(() => {
  const now = Date.now();
  for (const m of mobs.values()) {
    if (!m.alive && now >= m.respawnAt) {
      const room = ROOMS[m.roomId];
      // Generated rooms: don't auto-respawn — except for boss kills.
      if (room?.generated && !m.bossKill) continue;
      m.hp = m.maxHp;
      m.alive = true;
      m.engagedBy.clear();
      broadcastRoom(m.roomId, c(`${m.template.name} appears.`, "dim"));
    }
  }
  for (const m of mobs.values()) {
    if (m.alive && m.engagedBy.size > 0) mobAttack(m);
  }
  for (const p of players.values()) {
    if (p.hp < p.maxHp && !p.target) {
      p.hp = Math.min(p.maxHp, p.hp + 2);
    }
    // Periodic status frame so the client status bar stays fresh.
    pushStatus(p);
  }
}, TICK_MS);

const server = Bun.serve({
  port: PORT,
  hostname: "0.0.0.0",
  fetch(req, server) {
    const url = new URL(req.url);
    const corsHeaders = {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET, OPTIONS",
      "access-control-allow-headers": "*",
    };
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }
    if (url.pathname === "/healthz") {
      return new Response(JSON.stringify({
        ok: true,
        players: players.size,
        mobs: [...mobs.values()].filter(m => m.alive).length,
        rooms: Object.keys(ROOMS).length,
        generated: Object.values(ROOMS).filter(r => r.generated).length,
        lore: lore.name,
      }), { headers: { "content-type": "application/json", ...corsHeaders } });
    }
    if (url.pathname === "/ws" || url.pathname === "/") {
      const ok = server.upgrade(req);
      if (ok) return undefined;
      return new Response("zo-mud: connect via WebSocket", { status: 200, headers: corsHeaders });
    }
    return new Response("not found", { status: 404, headers: corsHeaders });
  },
  websocket: {
    open(ws) {
      const id = nextPlayerId();
      const name = `wanderer-${String(id).padStart(3, "0")}`;
      const player: Player = {
        id, name, ws,
        roomId: "square",
        hp: 30, maxHp: 30,
        damage: [3, 6],
        xp: 0, level: 1,
        target: null,
        joinedAt: Date.now(),
        generating: false,
        deepest: 0,
        channels: new Set(ALL_CHANNELS),
      };
      player.quests = initQuests();
      players.set(id, player);
      (ws as any).playerId = id;
      sendRaw(player, "\x1b[2J\x1b[H");
      sendIntro(player);
      send(player, "");
      send(player, describeRoom(player));
      broadcastRoom(player.roomId, c(`${name} appears in a shimmer of light.`, "magenta"), id);
      pushStatus(player);
      pushQuests(player);
      sendTutorialStep(player);
    },
    message(ws, message) {
      const id = (ws as any).playerId as number;
      const p = players.get(id);
      if (!p) return;
      const text = typeof message === "string" ? message : new TextDecoder().decode(message);
      for (const line of text.split(/\r?\n/)) {
        const trimmed = line.replace(/\x00+$/g, "").trim();
        if (trimmed) {
          handleCommand(p, trimmed);
          pushStatus(p);
        }
      }
    },
    close(ws) {
      const id = (ws as any).playerId as number;
      const p = players.get(id);
      if (!p) return;
      cleanupPlayerDuels(p);
      players.delete(id);
      cleanupPlayerSocial(p);
      broadcastRoom(p.roomId, c(`${p.name} fades from view.`, "dim"));
    },
  },
});

console.log(`zo-mud listening on :${server.port}`);
