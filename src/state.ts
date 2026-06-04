import type { Mob, Party, Player, Room } from "./types.ts";

export const ROOMS: Record<string, Room> = {};
export const players = new Map<number, Player>();
export const mobs = new Map<number, Mob>();
export const parties = new Map<number, Party>();

const ids = { player: 1, mob: 1, gen: 1, party: 1 };
export function nextPlayerId() { return ids.player++; }
export function nextMobId() { return ids.mob++; }
export function nextGenId() { return ids.gen++; }
export function nextPartyId() { return ids.party++; }

export function pick<T>(arr: T[]): T {
  if (arr.length === 0) throw new Error("pick: empty array");
  return arr[Math.floor(Math.random() * arr.length)] as T;
}
export function shuffled<T>(arr: T[]): T[] { return [...arr].sort(() => Math.random() - 0.5); }
