import { c } from "./ansi.ts";
import { send, sendControl } from "./social.ts";
import type { Player } from "./types.ts";

// Tiny in-memory tutorial quest system. Quests reset with the world. Two
// starter quests are auto-assigned on connect to teach: movement, examine,
// combat. They never fail — only complete or stay open.

export type QuestId = "first-steps" | "first-blood";

export type QuestState = {
  id: QuestId;
  title: string;
  steps: { key: string; text: string; done: boolean }[];
  completed: boolean;
  reward: { xp: number; flavor: string };
};

export type PlayerQuests = Map<QuestId, QuestState>;

export function initQuests(): PlayerQuests {
  const m: PlayerQuests = new Map();
  m.set("first-steps", {
    id: "first-steps",
    title: "First Steps",
    steps: [
      { key: "enter-tavern", text: "Enter The Pegasus Tavern (north of the square).", done: false },
      { key: "examine-anything", text: "Look closer at something. (In any room: 'examine' alone lists what's notable; then 'examine <name>'.)", done: false },
      { key: "return-square", text: "Return to Town Square.", done: false },
    ],
    completed: false,
    reward: { xp: 25, flavor: "The bard nods. The world seems wider already." },
  });
  m.set("first-blood", {
    id: "first-blood",
    title: "First Blood",
    steps: [
      { key: "enter-market", text: "Walk east to Market Lane.", done: false },
      { key: "kill-rat", text: "Kill a sewer rat. ('attack rat' — repeat until it falls.)", done: false },
    ],
    completed: false,
    reward: { xp: 30, flavor: "Cobblestones are quieter now. Something in you is tuned." },
  });
  return m;
}

function activeStep(q: QuestState): { key: string; text: string } | null {
  for (const s of q.steps) if (!s.done) return s;
  return null;
}

export function pushQuests(p: Player) {
  if (!p.quests) return;
  const list: any[] = [];
  for (const q of p.quests.values()) {
    list.push({
      id: q.id,
      title: q.title,
      completed: q.completed,
      steps: q.steps.map(s => ({ key: s.key, text: s.text, done: s.done })),
    });
  }
  sendControl(p, { type: "quests", list });
}

export function questsText(p: Player): string {
  if (!p.quests || p.quests.size === 0) return c("No active quests.", "dim");
  const lines: string[] = [c("=== Quests ===", "cyan")];
  for (const q of p.quests.values()) {
    const head = q.completed
      ? c(`  [✓] ${q.title}`, "brightGreen")
      : c(`  [ ] ${q.title}`, "brightYellow");
    lines.push(head);
    if (q.completed) {
      lines.push(c(`      ${q.reward.flavor}`, "dim"));
      continue;
    }
    for (const s of q.steps) {
      const mark = s.done ? c("✓", "brightGreen") : c("·", "dim");
      const text = s.done ? c(s.text, "dim") : c(s.text, "yellow");
      lines.push(`      ${mark} ${text}`);
    }
  }
  lines.push(c("Type 'quests' anytime to see this list.", "dim"));
  return lines.join("\r\n");
}

function completeIfDone(p: Player, q: QuestState) {
  if (q.completed) return;
  if (q.steps.some(s => !s.done)) return;
  q.completed = true;
  send(p, "");
  send(p, c(`*** Quest complete: ${q.title}! ***`, "brightMagenta"));
  send(p, c(`    ${q.reward.flavor}`, "magenta"));
  send(p, c(`    +${q.reward.xp} xp`, "brightCyan"));
  p.xp += q.reward.xp;
}

function markStep(p: Player, qid: QuestId, key: string, announce = true) {
  if (!p.quests) return;
  const q = p.quests.get(qid);
  if (!q || q.completed) return;
  const step = q.steps.find(s => s.key === key);
  if (!step || step.done) return;
  step.done = true;
  if (announce) {
    send(p, c(`  ✓ ${q.title}: ${step.text}`, "brightGreen"));
  }
  completeIfDone(p, q);
  pushQuests(p);
}

// ── 4-step first-connect tutorial ─────────────────────────────────────────
// Lightweight, pulse-prompt tutorial separate from the named quests above.
// Steps: look → examine → go → say. Each typed action advances by one;
// 'skip-tutorial' skips it.

const TUTORIAL_STEPS = [
  {
    title: "Step 1 of 4 — LOOK",
    body: "Type 'look' to describe the room. Anywhere, anytime.",
  },
  {
    title: "Step 2 of 4 — EXAMINE",
    body: "Now type 'examine' to see what's notable here, then 'examine <name>' for a closer look.",
  },
  {
    title: "Step 3 of 4 — MOVE",
    body: "Walk a direction: try 'east' or 'go east'. Single letters work too: n s e w u d.",
  },
  {
    title: "Step 4 of 4 — SAY",
    body: "Type 'say hello' to speak in your room. Others here will see it.",
  },
];

export function sendTutorialStep(p: Player) {
  const i = p.tutorialStep ?? 0;
  if (i >= TUTORIAL_STEPS.length) return;
  const step = TUTORIAL_STEPS[i]!;
  send(p, "");
  send(p, c(`▸ ${step.title}`, "brightCyan"));
  send(p, c(`  ${step.body}`, "cyan"));
  if (i === 0) send(p, c("  ('skip-tutorial' skips these prompts.)", "dim"));
}

export function advanceTutorial(p: Player, gate: "look" | "examine" | "go" | "say") {
  const i = p.tutorialStep ?? 0;
  if (i >= TUTORIAL_STEPS.length) return;
  const expected: Record<number, typeof gate> = { 0: "look", 1: "examine", 2: "go", 3: "say" };
  if (expected[i] !== gate) return;
  p.tutorialStep = i + 1;
  send(p, c(`  ✓ ${TUTORIAL_STEPS[i]!.title.split(" — ")[1] ?? "step"} learned.`, "brightGreen"));
  if ((p.tutorialStep ?? 0) >= TUTORIAL_STEPS.length) {
    send(p, "");
    send(p, c("▸ Tutorial complete. The world is yours. Try 'help' for everything else.", "brightCyan"));
    return;
  }
  sendTutorialStep(p);
}

export function skipTutorial(p: Player) {
  p.tutorialStep = TUTORIAL_STEPS.length;
  send(p, c("Tutorial skipped. Type 'help' anytime.", "dim"));
}

// --- Hooks called from elsewhere ---
export function onEnterRoom(p: Player, roomId: string) {
  if (!p.quests) return;
  if (roomId === "tavern") markStep(p, "first-steps", "enter-tavern");
  if (roomId === "market") markStep(p, "first-blood", "enter-market");
  // Returning to square only counts after we've left it at least once.
  if (roomId === "square") {
    const q = p.quests.get("first-steps");
    if (q && !q.completed) {
      const enteredTavern = q.steps.find(s => s.key === "enter-tavern")?.done;
      if (enteredTavern) markStep(p, "first-steps", "return-square");
    }
  }
}

export function onExamine(p: Player) {
  markStep(p, "first-steps", "examine-anything");
}

export function onMobKilled(p: Player, mobKey: string) {
  if (mobKey === "rat") markStep(p, "first-blood", "kill-rat");
}
