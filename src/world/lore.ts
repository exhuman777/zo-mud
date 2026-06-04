import { stripAnsi } from "../ansi.ts";
import { pick } from "../state.ts";
import { ALL_BIOMES, type Biome, type Direction, type Room } from "../types.ts";
import { BIOMES } from "./biomes.ts";
import { MOB_BY_KEY } from "./seed.ts";

export type GeneratedRoom = {
  name: string;
  desc: string;
  biome: Biome;
  mobKeys: string[];
};

export interface LoreGen {
  readonly name: string;
  generateRoom(parent: Room, dir: Direction, depth: number): Promise<GeneratedRoom>;
}

const usedNames = new Set<string>();

export class LocalLoreGen implements LoreGen {
  readonly name = "local";
  async generateRoom(parent: Room, _dir: Direction, depth: number): Promise<GeneratedRoom> {
    const parentBiome = (parent.biome ?? "ruin") as Biome;
    let biome: Biome = parentBiome;
    if (Math.random() < 0.45) {
      const drifts = BIOMES[parentBiome]?.drift ?? [];
      if (drifts.length) biome = pick(drifts);
    }
    const b = BIOMES[biome];
    let nm = "";
    for (let i = 0; i < 8; i++) {
      const candidate = `${pick(b.adjs)} ${pick(b.nouns)}`;
      if (!usedNames.has(candidate)) { nm = candidate; break; }
    }
    if (!nm) nm = `${pick(b.adjs)} ${pick(b.nouns)} ${depth}`;
    usedNames.add(nm);

    const sentenceCount = 1 + (Math.random() < 0.3 ? 1 : 0);
    const sentences = new Set<string>();
    let guard = 0;
    while (sentences.size < Math.min(sentenceCount, b.desc.length) && guard++ < 20) {
      sentences.add(pick(b.desc));
    }
    const desc = [...sentences].join(" ");

    const mobCount = depth >= 6 ? (Math.random() < 0.55 ? 2 : 1)
      : depth >= 3 ? (Math.random() < 0.5 ? 1 : Math.random() < 0.3 ? 2 : 0)
      : depth >= 1 ? (Math.random() < 0.4 ? 1 : 0)
      : 0;
    const mobKeys: string[] = [];
    for (let i = 0; i < mobCount; i++) mobKeys.push(pick(b.mobs));

    return { name: nm, desc, biome, mobKeys };
  }
}

export class OpenRouterLoreGen implements LoreGen {
  readonly name = "openrouter";
  constructor(private apiKey: string, private model: string) {}

  async generateRoom(parent: Room, dir: Direction, depth: number): Promise<GeneratedRoom> {
    const parentDesc = stripAnsi(parent.desc).slice(0, 400);
    const prompt =
      `You are the loremaster of a fast-paced, mystical text MUD called Zo MUD. ` +
      `A wanderer leaves "${parent.name}" heading ${dir}. Parent: "${parentDesc}". ` +
      `Generate the NEW room they discover.\n\n` +
      `Reply with ONLY valid JSON, no prose, no markdown fences:\n` +
      `{"name":"2-4 word evocative title","desc":"1-2 short, punchy sentences. Sensory. Third-person, no 'you'. Drop the reader into the action.","biome":"forest|ruin|cave|shore|waste|swamp|mountain|vault|mire|field","mobs":["rat"|"goblin"|"wolf"|"skeleton"|"ghoul"|"bandit"|"sprite"]}\n\n` +
      `Constraints:\n` +
      `- Depth ${depth}. Higher depth = stranger, colder, more dangerous, fewer comforts.\n` +
      `- 0-2 mobs total. Match biome. Empty array is valid.\n` +
      `- The road stays open behind the wanderer — they can always walk back the way they came.\n` +
      `- Tone: spare, kinetic, slightly ominous. No epic/fantasy clichés. No long meditations.`;

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        signal: ctrl.signal,
        headers: {
          "authorization": `Bearer ${this.apiKey}`,
          "content-type": "application/json",
          "http-referer": "https://o.zo.space/mud",
          "x-title": "Zo MUD",
        },
        body: JSON.stringify({
          model: this.model,
          messages: [{ role: "user", content: prompt }],
          response_format: { type: "json_object" },
          temperature: 0.95,
          max_tokens: 180,
        }),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`openrouter ${res.status}: ${body.slice(0, 200)}`);
      }
      const data: any = await res.json();
      const content = data?.choices?.[0]?.message?.content;
      if (!content) throw new Error("openrouter: empty content");
      const parsed = JSON.parse(content);
      const biome: Biome = ALL_BIOMES.includes(parsed.biome) ? parsed.biome : (parent.biome ?? "ruin");
      const name = String(parsed.name ?? "Nameless Place").slice(0, 60);
      const desc = String(parsed.desc ?? "Mist hides everything you might have seen.").slice(0, 500);
      const mobKeys: string[] = Array.isArray(parsed.mobs)
        ? parsed.mobs.filter((m: any) => typeof m === "string" && MOB_BY_KEY[m]).slice(0, 2)
        : [];
      return { name, desc, biome, mobKeys };
    } finally {
      clearTimeout(timer);
    }
  }
}

export class HybridLoreGen implements LoreGen {
  readonly name: string;
  constructor(private primary: LoreGen, private fallback: LoreGen) {
    this.name = `${primary.name}+${fallback.name}`;
  }
  async generateRoom(parent: Room, dir: Direction, depth: number): Promise<GeneratedRoom> {
    try {
      return await this.primary.generateRoom(parent, dir, depth);
    } catch (e) {
      console.warn(`lore: ${this.primary.name} failed (${(e as any)?.message ?? e}); using ${this.fallback.name}`);
      return this.fallback.generateRoom(parent, dir, depth);
    }
  }
}

const localLore = new LocalLoreGen();
export const lore: LoreGen = process.env.OPENROUTER_API_KEY
  ? new HybridLoreGen(
      new OpenRouterLoreGen(
        process.env.OPENROUTER_API_KEY,
        process.env.OPENROUTER_MODEL ?? "meta-llama/llama-3.1-8b-instruct",
      ),
      localLore,
    )
  : localLore;
