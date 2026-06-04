import { c } from "./ansi.ts";
import { attackMob } from "./combat.ts";
import { describeRoom } from "./render.ts";
import {
  acceptInvite, broadcastAll, broadcastRoom, channelSay, channelsStatus,
  cleanupPlayerSocial, formParty, getParty, inviteToParty, isChannelName,
  leaderboardText, leaveParty, muteChannel, partyChat, partyStatus,
  replyWhisper, send, setBio, unmuteChannel, whisper,
} from "./social.ts";
import { mobs, players, ROOMS } from "./state.ts";
import {
  ALL_DIRS, DIR_ALIAS, type Direction, type InteractiveObject,
  type ObjectAction, type Player,
} from "./types.ts";
import { expandFrontier } from "./world/frontier.ts";
import { lore } from "./world/lore.ts";
import { weatherDescription } from "./world/weather.ts";
import { advanceTutorial, onEnterRoom, onExamine, questsText, sendTutorialStep, skipTutorial } from "./quests.ts";
import { buildMap } from "./world/map.ts";
import {
  acceptChallenge, arenaCheer, arenaRecordOf, arenaStatus, arenaTop, challenge, cleanupPlayerDuels,
  declineChallenge, duelOf, isInDuel, submitMove,
} from "./arena.ts";
import { npcsInRoom, talkTo } from "./npcs.ts";

export function findMobInRoom(roomId: string, query: string) {
  const q = query.toLowerCase();
  for (const m of mobs.values()) {
    if (m.alive && m.roomId === roomId) {
      if (m.template.key === q || m.template.name.toLowerCase().includes(q)) return m;
    }
  }
  return null;
}

function findObjectInRoom(roomId: string, query: string): InteractiveObject | null {
  const q = query.toLowerCase();
  const room = ROOMS[roomId];
  if (!room?.objects) return null;
  for (const o of room.objects) {
    if (o.hidden) continue;
    if (o.key.toLowerCase() === q) return o;
    if (o.aliases?.some(a => a.toLowerCase() === q)) return o;
    if (o.shortDesc.toLowerCase().includes(q)) return o;
  }
  return null;
}

function findHiddenObjectByKey(roomId: string, key: string): InteractiveObject | null {
  const room = ROOMS[roomId];
  if (!room?.objects) return null;
  return room.objects.find(o => o.hidden && o.key === key) ?? null;
}

function performAction(p: Player, verb: ObjectAction, target: string | null) {
  if (verb === "sit" && !target) {
    const room = ROOMS[p.roomId];
    const sittable = room?.objects?.find(o => !o.hidden && o.actions.sit);
    if (sittable) return runActionOn(p, sittable, "sit");
    return send(p, c("You sit on the ground for a breath. The world goes on.", "dim"));
  }
  if (!target) {
    const room = ROOMS[p.roomId];
    const visible = room?.objects?.filter(o => !o.hidden) ?? [];
    const supports = verb === "examine"
      ? visible
      : visible.filter(o => o.actions[verb]);
    if (supports.length > 0) {
      const names = supports.map(o => c(o.key, "brightYellow")).join(c(", ", "dim"));
      send(p, c(`You can ${verb}: `, "yellow") + names);
      send(p, c(`Try '${verb} ${supports[0]!.key}'.`, "dim"));
      if (verb === "examine") advanceTutorial(p, "examine");
      return;
    }
    return send(p, c(`Nothing here to ${verb}.`, "red"));
  }
  const obj = findObjectInRoom(p.roomId, target);
  if (!obj) return send(p, c("You don't see that here.", "red"));
  runActionOn(p, obj, verb);
  if (verb === "examine") {
    onExamine(p);
    advanceTutorial(p, "examine");
  }
}

function runActionOn(p: Player, obj: InteractiveObject, verb: ObjectAction) {
  const action = obj.actions[verb];
  if (!action) {
    return send(p, c(`You can't ${verb} that.`, "red"));
  }
  const text = typeof action === "function" ? action() : action;
  send(p, c(text, "yellow"));

  // Reveal mechanic
  if (obj.reveal && obj.reveal.onAction === verb) {
    const target = findHiddenObjectByKey(p.roomId, obj.reveal.targetKey);
    if (target && target.hidden) {
      target.hidden = false;
      send(p, c(`(You uncover something: ${target.shortDesc})`, "magenta"));
      broadcastRoom(p.roomId, c(`${p.name} uncovers something half-buried.`, "dim"), p.id);
    }
  }
}

const HELP = [
  c("=== Commands ===", "cyan"),
  c("Tip: type 'actions' (alias 'what') for a context list of everything you can do right here.", "dim"),
  "",
  c("Movement & sight", "yellow"),
  "  look (l)               — describe current room",
  "  actions (what / cmds)  — list every verb available right now",
  "  go <dir> | n/s/e/w/u/d — move (mist exits expand the world)",
  "  examine <thing>        — closer inspection (alone: lists what's notable)",
  "  read <thing>           — read written things",
  "  touch <thing>          — touch / handle",
  "  sit [<thing>]          — sit (or sit on a thing)",
  "  dig <thing>            — dig — sometimes reveals what was hidden",
  "  weather                — current weather",
  "  world                  — world status",
  "  score                  — your stats",
  "  quests                 — your active quests",
  "  map                    — print mini-map of nearby rooms",
  "",
  c("Combat", "yellow"),
  "  attack <mob> (kill, k) — engage a mob",
  "  flee                   — disengage",
  "",
  c("PvP / Arena (Town Hall, 'up' from the square)", "yellow"),
  "  challenge <name>       — call out a duel (both must be in the arena)",
  "  accept | decline       — answer a pending challenge",
  "  strike | parry | feint — pick your move each round (12s timer)",
  "  yield                  — forfeit the current duel",
  "  arena                  — who's in the arena, recent matches",
  "  arena top              — leaderboard",
  "  RPS rules: strike beats feint, feint beats parry, parry beats strike.",
  "",
  c("Social", "yellow"),
  "  say <msg> | '<msg>     — speak in this room",
  "  shout <msg>            — yell to everyone",
  "  emote <action> | :<action>",
  "  cheer/bow/nod/wave/clap/salute/smirk/shrug [<name>] — quick reactions",
  "  talk <name>            — talk to a named NPC (e.g. talk bel)",
  "  whisper <name> <msg>   — private (alias: tell, w)",
  "  reply <msg>            — reply to last whisper (alias: r)",
  "  bio [<text>]           — show / set your bio (max 120 chars)",
  "  who                    — list players online (with idle, arena W-L)",
  "  leaderboard            — top by depth / level (alias: top)",
  "",
  c("Channels", "yellow"),
  "  /global <msg>          — global chat",
  "  /trade <msg>           — trade chat",
  "  /lfg <msg>             — looking-for-group",
  "  channels               — show subscriptions",
  "  mute <ch> | unmute <ch>",
  "",
  c("Party", "yellow"),
  "  party form             — start a party",
  "  party invite <name>",
  "  party accept           — accept pending invite",
  "  party leave            — leave (leader leaving disbands)",
  "  party                  — show members",
  "  p <msg> | /party <msg> — party chat",
  "",
  c("Identity", "yellow"),
  "  name <new>             — change your name (1-16, letters/digits)",
  "",
  c("Other", "yellow"),
  "  tutorial               — replay the current tutorial prompt",
  "  skip-tutorial          — dismiss the tutorial",
  "  help (?)               — this menu",
  "  quit                   — disconnect",
  "",
  c("Exits marked (mist) are frontiers — walk in and a new place unfolds.", "magenta"),
  c("There is no return. Mist closes behind you.", "dim"),
  c("World resets if the server restarts. Death sends you home.", "dim"),
].join("\r\n");

function doSay(p: Player, msg: string) {
  if (!msg) return send(p, c("Say what?", "red"));
  send(p, c(`You say, "${msg}"`, "green"));
  broadcastRoom(p.roomId, c(`${p.name} says, "${msg}"`, "green"), p.id);
}

function doEmote(p: Player, msg: string) {
  if (!msg) return send(p, c("Emote what?", "red"));
  const line = c(`* ${p.name} ${msg}`, "magenta");
  send(p, line);
  broadcastRoom(p.roomId, line, p.id);
}

async function doGo(p: Player, dir: Direction) {
  if (isInDuel(p)) {
    return send(p, c("You're in a duel — see it through. (strike / parry / feint)", "red"));
  }
  if (p.target) {
    const m = mobs.get(p.target);
    if (m && m.alive) return send(p, c("You're in combat! Type 'flee' first.", "red"));
  }
  const room = ROOMS[p.roomId];
  if (!room) return;
  let nextId = room.exits[dir];

  let crossingMist = false;
  if (!nextId && room.frontiers?.has(dir)) {
    crossingMist = true;
    p.generating = true;
    send(p, c(`The path ${dir} shimmers, unfolding before you...`, "magenta"));
    broadcastRoom(p.roomId, c(`${p.name} steps toward the mist ${dir}.`, "dim"), p.id);
    try {
      nextId = await expandFrontier(room, dir);
    } catch (e) {
      console.error("frontier gen failed:", e);
      send(p, c("The mist resists. The path closes without opening.", "red"));
      return;
    } finally {
      p.generating = false;
    }
  }

  if (!nextId) return send(p, c("You can't go that way.", "red"));

  broadcastRoom(p.roomId, c(`${p.name} leaves ${dir}.`, "dim"), p.id);
  // Record the trail (the room we are leaving + the direction we left it)
  // so the map can show our path even after mist closes behind us.
  p.trail ??= [];
  p.trail.push({ roomId: p.roomId, leftDir: dir });
  if (p.trail.length > 40) p.trail.shift();
  p.roomId = nextId;
  const arrived = ROOMS[nextId];
  if (arrived?.depth && arrived.depth > p.deepest) p.deepest = arrived.depth;
  const arriveLine = arrived?.generated
    ? c(`${p.name} arrives, mist closing behind.`, "dim")
    : c(`${p.name} arrives.`, "dim");
  broadcastRoom(p.roomId, arriveLine, p.id);
  send(p, "");
  if (crossingMist) {
    send(p, mistWhisperFor(arrived ?? null));
  }
  send(p, describeRoom(p));
  onEnterRoom(p, p.roomId);
}

const MIST_WHISPERS_BY_BIOME: Record<string, string[]> = {
  forest: [
    "you hear, very faintly: a hymn sung backward",
    "you hear, very faintly: bark cracking like ice",
    "you hear, very faintly: hooves, soft on moss",
  ],
  ruin: [
    "you hear, very faintly: coins counting themselves",
    "you hear, very faintly: a door that no longer exists, closing",
    "you hear, very faintly: a name you almost recognise",
  ],
  cave: [
    "you hear, very faintly: water finding new stone",
    "you hear, very faintly: bones tidying themselves",
    "you hear, very faintly: your own breath returned a beat late",
  ],
  shore: [
    "you hear, very faintly: a bell, far out at sea",
    "you hear, very faintly: salt eating something patient",
  ],
  waste: [
    "you hear, very faintly: dust deciding which way to fall",
    "you hear, very faintly: a flag flapping with no flagpole",
  ],
  swamp: [
    "you hear, very faintly: methane applauding politely",
    "you hear, very faintly: reeds whispering one true name",
  ],
  mountain: [
    "you hear, very faintly: a stone beginning a long fall",
    "you hear, very faintly: wind that had a destination",
  ],
  vault: [
    "you hear, very faintly: silence keeping inventory",
    "you hear, very faintly: a heartbeat one room over",
  ],
  mire: [
    "you hear, very faintly: a wisp humming a child's tune",
    "you hear, very faintly: the wet click of something breathing",
  ],
  field: [
    "you hear, very faintly: insects rasping a single chord",
    "you hear, very faintly: grass leaning toward someone walking by",
  ],
};

function mistWhisperFor(room: { biome?: string; bossLair?: boolean } | null): string {
  if (room?.bossLair) {
    return c("you hear, very faintly: something large ceasing to move", "brightMagenta");
  }
  const biome = room?.biome ?? "ruin";
  const lines = MIST_WHISPERS_BY_BIOME[biome] ?? MIST_WHISPERS_BY_BIOME.ruin!;
  return c(lines[Math.floor(Math.random() * lines.length)] ?? lines[0]!, "brightMagenta");
}

function asciiMap(p: Player): string {
  const m = buildMap(p);
  const cellW = 5;
  const cellH = 1;
  const rows: string[] = [c("=== Map ===", "cyan")];
  for (let y = 0; y < m.h; y++) {
    let mainLine = "";
    let edgeLine = "";
    for (let x = 0; x < m.w; x++) {
      const cell = m.cells[y * m.w + x];
      if (!cell) {
        mainLine += "     ";
      } else {
        let glyph = "[ ]";
        if (cell.current) glyph = "[" + c("@", "brightYellow") + "]";
        else if (cell.bossLair) glyph = "[" + c("B", "brightRed") + "]";
        else if (cell.hasMob) glyph = "[" + c("m", "red") + "]";
        else if (cell.hasMist) glyph = "[" + c("~", "brightMagenta") + "]";
        else glyph = "[" + c("·", "dim") + "]";
        // east edge
        const eastEdge = m.edges.some(e => e.x === x && e.y === y && e.dir === "e");
        const sep = eastEdge ? c("─", "blue") : " ";
        mainLine += glyph + sep + " ";
      }
      // south edge under this cell
      const southEdge = m.edges.some(e => e.x === x && e.y === y && e.dir === "s");
      edgeLine += (southEdge ? "  " + c("│", "blue") + "  " : "     ");
    }
    rows.push(mainLine.trimEnd());
    if (y < m.h - 1) rows.push(edgeLine.trimEnd());
  }
  rows.push(c("@ you   m mob   B boss   ~ mist   · room", "dim"));
  return rows.join("\r\n");
}

function showActions(p: Player): string {
  const room = ROOMS[p.roomId];
  if (!room) return c("You stand nowhere.", "red");
  const lines: string[] = [c("=== What you can do here ===", "cyan")];

  // Movement
  const exits = Object.keys(room.exits) as Direction[];
  const fronts = room.frontiers ? [...room.frontiers] : [];
  const dirParts = [
    ...exits.map(d => c(d, "brightBlue")),
    ...fronts.map(d => c(d, "brightBlue") + c(" (mist)", "brightMagenta")),
  ];
  if (dirParts.length > 0) {
    lines.push(c("  Move: ", "yellow") + dirParts.join(c(", ", "dim")));
  } else {
    lines.push(c("  Move: ", "yellow") + c("nowhere — the world has folded shut.", "dim"));
  }

  // Object interactions, grouped by verb
  const visible = (room.objects ?? []).filter(o => !o.hidden);
  const byVerb: Record<ObjectAction, string[]> = {
    examine: [], read: [], touch: [], sit: [], dig: [],
  };
  for (const o of visible) {
    byVerb.examine.push(o.key);
    for (const v of ["read", "touch", "sit", "dig"] as ObjectAction[]) {
      if (o.actions[v]) byVerb[v].push(o.key);
    }
  }
  for (const v of ["examine", "read", "touch", "sit", "dig"] as ObjectAction[]) {
    if (byVerb[v].length === 0) continue;
    const names = byVerb[v].map(k => c(k, "brightYellow")).join(c(", ", "dim"));
    lines.push(c(`  ${v.padEnd(8)} `, "yellow") + names);
  }

  // Mobs
  const here = [...mobs.values()].filter(m => m.alive && m.roomId === p.roomId);
  if (here.length > 0) {
    const names = here.map(m => c(m.template.key, "brightRed")).join(c(", ", "dim"));
    lines.push(c("  attack    ", "yellow") + names);
  }

  // Other players
  const otherPlayers = [...players.values()].filter(o => o.roomId === p.roomId && o.id !== p.id);
  if (otherPlayers.length > 0) {
    const names = otherPlayers.map(o => c(o.name, "brightMagenta")).join(c(", ", "dim"));
    lines.push(c("  say / whisper / emote  ", "yellow") + c("with: ", "dim") + names);
  }

  // PvP arena specific
  if (room.pvp) {
    lines.push(c("  duel: ", "yellow") + c("challenge <name> · accept · strike/parry/feint · arena top", "brightYellow"));
  }

  // Always-available
  lines.push("");
  lines.push(c("  Always: ", "yellow") + c("look · map · score · who · quests · weather · world · help", "dim"));
  return lines.join("\r\n");
}

function fmtIdle(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}h${m % 60}m`;
}

function showWho(p: Player) {
  const now = Date.now();
  const list = [...players.values()].map(o => {
    const room = ROOMS[o.roomId];
    const idle = fmtIdle(now - (o.lastActivityAt ?? o.joinedAt));
    const rec = arenaRecordOf(o.name);
    const wl = rec ? c(` arena ${rec.wins}-${rec.losses}`, "brightMagenta") : "";
    const baseLine = `  ${o.name} (lvl ${o.level}, depth ${room?.depth ?? 0}, idle ${idle})${wl} — ${room?.name ?? "?"}`;
    const bioLine = o.bio ? `\r\n     "${o.bio.slice(0, 80)}"` : "";
    return baseLine + bioLine;
  });
  send(p, c(`=== ${players.size} online ===`, "cyan") + "\r\n" + list.join("\r\n"));
}

export async function handleCommand(p: Player, raw: string) {
  if (p.generating) {
    return send(p, c("(the mist holds you fast — wait)", "dim"));
  }
  const line = raw.trim();
  if (!line) return;
  p.lastActivityAt = Date.now();
  if (line.startsWith("'")) return doSay(p, line.slice(1).trim());
  if (line.startsWith(":")) return doEmote(p, line.slice(1).trim());

  // Channel commands: /global /trade /lfg /party
  if (line.startsWith("/")) {
    const space = line.indexOf(" ");
    const head = (space === -1 ? line : line.slice(0, space)).slice(1).toLowerCase();
    const rest = space === -1 ? "" : line.slice(space + 1).trim();
    if (head === "party") return partyChat(p, rest);
    if (isChannelName(head)) return channelSay(p, head, rest);
    return send(p, c(`Unknown channel: /${head}.`, "red"));
  }

  const parts = line.split(/\s+/);
  const cmd = (parts[0] ?? "").toLowerCase();
  const rest = line.slice((parts[0] ?? "").length).trim();

  if (DIR_ALIAS[cmd]) {
    advanceTutorial(p, "go");
    return doGo(p, DIR_ALIAS[cmd]!);
  }

  switch (cmd) {
    case "skip-tutorial":
    case "skiptutorial":
      return skipTutorial(p);
    case "tutorial":
      return sendTutorialStep(p);
    case "l":
    case "look":
      send(p, describeRoom(p));
      advanceTutorial(p, "look");
      return;
    case "go":
    case "move": {
      const dir = DIR_ALIAS[rest.toLowerCase()];
      if (dir) advanceTutorial(p, "go");
      if (!dir) {
        const room = ROOMS[p.roomId];
        const exits = room ? Object.keys(room.exits) as Direction[] : [];
        const fronts = room?.frontiers ? [...room.frontiers] : [];
        const parts = [
          ...exits.map(d => c(d, "brightBlue")),
          ...fronts.map(d => c(d, "brightBlue") + c(" (mist)", "brightMagenta")),
        ];
        if (parts.length === 0) return send(p, c("No way out from here.", "red"));
        send(p, c("Go where? Exits: ", "yellow") + parts.join(c(", ", "dim")));
        send(p, c(`Try 'go ${exits[0] ?? fronts[0]}' or just '${(exits[0] ?? fronts[0])![0]}'.`, "dim"));
        return;
      }
      return doGo(p, dir);
    }
    case "say":
      doSay(p, rest);
      if (rest) advanceTutorial(p, "say");
      return;
    case "shout":
    case "yell":
      if (!rest) return send(p, c("Shout what?", "red"));
      broadcastAll(c(`${p.name} shouts: ${rest}`, "magenta"));
      return;
    case "emote":
      return doEmote(p, rest);
    case "k":
    case "kill":
    case "attack":
    case "a": {
      if (!rest) {
        const here = [...mobs.values()].filter(m => m.alive && m.roomId === p.roomId);
        if (here.length === 0) return send(p, c("Nothing here to attack.", "yellow"));
        const names = here.map(m => c(m.template.key, "brightRed")).join(c(", ", "dim"));
        send(p, c("You can attack: ", "yellow") + names);
        send(p, c(`Try 'attack ${here[0]!.template.key}'.`, "dim"));
        return;
      }
      const m = findMobInRoom(p.roomId, rest);
      if (!m) {
        const here = [...mobs.values()].filter(o => o.alive && o.roomId === p.roomId);
        if (here.length === 0) return send(p, c("You don't see that here. (Nothing alive nearby.)", "red"));
        const names = here.map(o => c(o.template.key, "brightRed")).join(c(", ", "dim"));
        send(p, c("You don't see that. Targets here: ", "red") + names);
        return;
      }
      p.target = m.id;
      return attackMob(p, m.id);
    }
    case "flee":
    case "run": {
      if (!p.target) return send(p, c("You aren't fighting anything.", "yellow"));
      const m = mobs.get(p.target);
      if (m) m.engagedBy.delete(p.id);
      p.target = null;
      send(p, c("You break off and step back, breathing hard.", "yellow"));
      broadcastRoom(p.roomId, c(`${p.name} disengages.`, "dim"), p.id);
      return;
    }
    // Object interactions
    case "examine":
    case "ex":
    case "look_at":
      return performAction(p, "examine", rest || null);
    case "read":
      return performAction(p, "read", rest || null);
    case "touch":
      return performAction(p, "touch", rest || null);
    case "sit":
      return performAction(p, "sit", rest || null);
    case "dig":
      return performAction(p, "dig", rest || null);
    case "talk":
    case "speak":
    case "greet": {
      if (talkTo(p, rest)) return;
      // Fall through: maybe they meant a player.
      if (rest) return send(p, c(`No one named '${rest}' here. Try 'talk' alone for the list.`, "red"));
      return;
    }
    case "cheer":
    case "bow":
    case "nod":
    case "wave":
    case "clap":
    case "salute":
    case "smirk":
    case "shrug": {
      // First check arena cheer (in arena, with target = a fighter).
      if (cmd === "cheer" && arenaCheer(p, rest)) return;
      const target = rest.trim();
      if (target) {
        const tp = [...players.values()].find(o => o.id !== p.id && o.name.toLowerCase() === target.toLowerCase());
        if (tp && tp.roomId === p.roomId) {
          const map: Record<string, [string, string]> = {
            cheer:  [`cheer ${tp.name}.`,           `cheers for ${tp.name}.`],
            bow:    [`bow to ${tp.name}.`,          `bows to ${tp.name}.`],
            nod:    [`nod to ${tp.name}.`,          `nods to ${tp.name}.`],
            wave:   [`wave at ${tp.name}.`,         `waves at ${tp.name}.`],
            clap:   [`clap for ${tp.name}.`,        `claps for ${tp.name}.`],
            salute: [`salute ${tp.name}.`,          `salutes ${tp.name}.`],
            smirk:  [`smirk at ${tp.name}.`,        `smirks at ${tp.name}.`],
            shrug:  [`shrug at ${tp.name}.`,        `shrugs at ${tp.name}.`],
          };
          const [self, others] = map[cmd]!;
          send(p, c(`* You ${self}`, "magenta"));
          send(tp, c(`* ${p.name} ${others}`, "brightMagenta"));
          broadcastRoom(p.roomId, c(`* ${p.name} ${others}`, "magenta"), p.id);
          if (tp.id !== p.id) broadcastRoom(p.roomId, "", tp.id); // no-op spacer
          return;
        }
        return send(p, c(`No one named '${target}' here.`, "red"));
      }
      // Untargeted emote.
      const lines: Record<string, [string, string]> = {
        cheer:  ["cheer.",        "cheers."],
        bow:    ["bow.",          "bows."],
        nod:    ["nod.",          "nods."],
        wave:   ["wave.",         "waves."],
        clap:   ["clap.",         "claps."],
        salute: ["salute.",       "salutes."],
        smirk:  ["smirk.",        "smirks."],
        shrug:  ["shrug.",        "shrugs."],
      };
      const [self, others] = lines[cmd]!;
      send(p, c(`* You ${self}`, "magenta"));
      broadcastRoom(p.roomId, c(`* ${p.name} ${others}`, "magenta"), p.id);
      return;
    }
    case "weather":
      return send(p, weatherDescription(p));
    case "actions":
    case "cmds":
    case "verbs":
    case "what":
      return send(p, showActions(p));
    case "quests":
      return send(p, questsText(p));
    case "map":
      return send(p, asciiMap(p));
    case "who":
      return showWho(p);
    case "score":
    case "stat":
    case "stats": {
      const room = ROOMS[p.roomId];
      return send(p, [
        c(`=== ${p.name} ===`, "cyan"),
        `  HP:     ${p.hp}/${p.maxHp}`,
        `  Level:  ${p.level}    XP: ${p.xp}/${p.level * 50}`,
        `  Damage: ${p.damage[0]}-${p.damage[1]}`,
        `  Room:   ${room?.name ?? "?"}    Depth: ${room?.depth ?? 0}`,
        `  Deepest reached: ${p.deepest}`,
        `  Bio: ${p.bio ?? "(none)"}`,
      ].join("\r\n"));
    }
    case "world": {
      const total = Object.keys(ROOMS).length;
      const generated = Object.values(ROOMS).filter(r => r.generated).length;
      const maxDepth = Math.max(...Object.values(ROOMS).map(r => r.depth ?? 0));
      return send(p, [
        c("=== World ===", "cyan"),
        `  Lore engine:   ${lore.name}`,
        `  Rooms total:   ${total}  (seed ${total - generated} + generated ${generated})`,
        `  Deepest known: ${maxDepth}`,
        `  Mobs alive:    ${[...mobs.values()].filter(m => m.alive).length}`,
        c("  The world expands as travellers walk into the mist.", "dim"),
      ].join("\r\n"));
    }
    case "name": {
      const newName = rest.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 16);
      if (!newName) return send(p, c("Pick a name (letters/digits, max 16).", "red"));
      if ([...players.values()].some(o => o.id !== p.id && o.name.toLowerCase() === newName.toLowerCase())) {
        return send(p, c("Someone already wears that name.", "red"));
      }
      const old = p.name;
      p.name = newName;
      send(p, c(`You are now known as ${newName}.`, "green"));
      broadcastAll(c(`${old} is now known as ${newName}.`, "dim"), p.id);
      return;
    }
    case "whisper":
    case "tell":
    case "w": {
      const sp = rest.indexOf(" ");
      if (sp === -1) {
        const others = [...players.values()].filter(o => o.id !== p.id);
        if (others.length === 0) return send(p, c("No one else is online.", "yellow"));
        const names = others.map(o => c(o.name, "brightMagenta")).join(c(", ", "dim"));
        send(p, c("Whisper to whom? Online: ", "yellow") + names);
        send(p, c(`Try 'whisper ${others[0]!.name} hi'.`, "dim"));
        return;
      }
      return whisper(p, rest.slice(0, sp), rest.slice(sp + 1).trim());
    }
    case "reply":
    case "r":
      return replyWhisper(p, rest);
    case "bio": {
      if (!rest) {
        return send(p, c(`Bio: ${p.bio ?? "(none)"}`, "cyan"));
      }
      return send(p, c(setBio(p, rest), "green"));
    }
    case "leaderboard":
    case "top":
      return send(p, leaderboardText());
    case "channels":
      return send(p, channelsStatus(p));
    case "mute":
      return send(p, c(muteChannel(p, rest.toLowerCase()), "yellow"));
    case "unmute":
      return send(p, c(unmuteChannel(p, rest.toLowerCase()), "green"));
    case "party": {
      const sub = rest.split(/\s+/)[0]?.toLowerCase() ?? "";
      const subRest = rest.slice(sub.length).trim();
      if (sub === "" ) return send(p, partyStatus(p));
      if (sub === "form" || sub === "create") return send(p, c(formParty(p), "magenta"));
      if (sub === "invite") return send(p, c(inviteToParty(p, subRest), "magenta"));
      if (sub === "accept") {
        const result = acceptInvite(p);
        if (result) return send(p, c(result, "yellow"));
        return;
      }
      if (sub === "leave" || sub === "disband") return send(p, c(leaveParty(p), "magenta"));
      if (sub === "status") return send(p, partyStatus(p));
      return send(p, c("party: form / invite <name> / accept / leave / (no arg = status)", "yellow"));
    }
    case "p": {
      // Solo "p" with no args -> party status; "p <msg>" -> party chat
      if (!rest) return send(p, partyStatus(p));
      return partyChat(p, rest);
    }
    case "challenge":
    case "duel":
      return challenge(p, rest);
    case "accept": {
      if (acceptChallenge(p)) return;
      return send(p, c("Nothing to accept. (For party invites, use 'party accept'.)", "yellow"));
    }
    case "decline":
    case "refuse": {
      if (declineChallenge(p)) return;
      return send(p, c("Nothing to decline.", "yellow"));
    }
    case "strike":
    case "parry":
    case "feint": {
      if (!isInDuel(p)) {
        return send(p, c("You're not in a duel. Step into the Town Hall Arena and 'challenge <name>'.", "red"));
      }
      submitMove(p, cmd);
      return;
    }
    case "arena": {
      const sub = rest.split(/\s+/)[0]?.toLowerCase() ?? "";
      if (sub === "top" || sub === "leaderboard") return send(p, arenaTop());
      return send(p, arenaStatus(p));
    }
    case "yield":
    case "forfeit": {
      const d = duelOf(p);
      if (!d) return send(p, c("You're not in a duel.", "yellow"));
      send(p, c("You lower your blade. The duel ends.", "yellow"));
      cleanupPlayerDuels(p);
      return;
    }
    case "help":
    case "?":
      return send(p, HELP);
    case "quit":
    case "logout":
      send(p, c("Farewell, traveller.", "cyan"));
      try { p.ws.close(); } catch {}
      return;
    default:
      return send(p, c(`Unknown command: ${cmd}. Type 'help'.`, "red"));
  }
}

export { cleanupPlayerSocial, ALL_DIRS };
