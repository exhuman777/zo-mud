export type Direction = "north" | "south" | "east" | "west" | "up" | "down";

export const DIR_ALIAS: Record<string, Direction> = {
  n: "north", north: "north",
  s: "south", south: "south",
  e: "east", east: "east",
  w: "west", west: "west",
  u: "up", up: "up",
  d: "down", down: "down",
};

export const ALL_DIRS: Direction[] = ["north", "south", "east", "west", "up", "down"];

export const REVERSE_DIR: Record<Direction, Direction> = {
  north: "south", south: "north",
  east: "west", west: "east",
  up: "down", down: "up",
};

export type Biome =
  | "forest" | "ruin" | "cave" | "shore" | "waste"
  | "swamp" | "mountain" | "vault" | "mire" | "field";

export const ALL_BIOMES: Biome[] = [
  "forest", "ruin", "cave", "shore", "waste",
  "swamp", "mountain", "vault", "mire", "field",
];

export type ObjectAction = "examine" | "read" | "sit" | "touch" | "dig";

export interface InteractiveObject {
  key: string;
  aliases?: string[];
  shortDesc: string;
  actions: Partial<Record<ObjectAction, string | (() => string)>>;
  hidden?: boolean;
  reveal?: { onAction: ObjectAction; targetKey: string };
}

export type Room = {
  id: string;
  name: string;
  desc: string;
  exits: Partial<Record<Direction, string>>;
  frontiers?: Set<Direction>;
  depth?: number;
  biome?: Biome;
  generated?: boolean;
  objects?: InteractiveObject[];
  bossLair?: boolean;
  pvp?: boolean;
  noFrontier?: boolean;
};

export type MobTemplate = {
  key: string;
  name: string;
  hp: number;
  damage: [number, number];
  xp: number;
  flavor: string;
  boss?: boolean;
};

export type Mob = {
  id: number;
  template: MobTemplate;
  roomId: string;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnAt: number;
  engagedBy: Set<number>;
  bossKill?: boolean;
};

export type ChannelName = "global" | "trade" | "lfg";
export const ALL_CHANNELS: ChannelName[] = ["global", "trade", "lfg"];

export type Player = {
  id: number;
  name: string;
  ws: any;
  roomId: string;
  hp: number;
  maxHp: number;
  damage: [number, number];
  xp: number;
  level: number;
  target: number | null;
  joinedAt: number;
  generating: boolean;
  deepest: number;
  bio?: string;
  lastWhisperedBy?: number;
  channels: Set<ChannelName>;
  partyId?: number;
  quests?: import("./quests.ts").PlayerQuests;
  introDone?: boolean;
  trail?: { roomId: string; leftDir: Direction }[];
  kills?: number;
  lastActivityAt?: number;
  tutorialStep?: number;
};

export type Party = {
  id: number;
  leaderId: number;
  members: Set<number>;
  pendingInvites: Set<number>;
};
