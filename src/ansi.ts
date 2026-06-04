export const C = {
  reset: "\x1b[0m",
  dim: "\x1b[2m",
  bold: "\x1b[1m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  magenta: "\x1b[35m",
  cyan: "\x1b[36m",
  gray: "\x1b[90m",
  brightRed: "\x1b[91m",
  brightGreen: "\x1b[92m",
  brightYellow: "\x1b[93m",
  brightBlue: "\x1b[94m",
  brightMagenta: "\x1b[95m",
  brightCyan: "\x1b[96m",
  white: "\x1b[97m",
};
export type Color = keyof typeof C;
export const c = (s: string, color: Color) => `${C[color]}${s}${C.reset}`;
export const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");

// MUSHclient-style bracketed bright damage number, e.g. [ 24]
export function dmg(n: number): string {
  const s = String(n).padStart(3, " ");
  return `${C.bold}${C.brightCyan}[${s}]${C.reset}`;
}
// Heal/positive number, bright green
export function pos(n: number): string {
  const s = String(n).padStart(3, " ");
  return `${C.bold}${C.brightGreen}[+${s.trim()}]${C.reset}`;
}
// HP / fraction read-out, color by ratio
export function hpReadout(hp: number, max: number): string {
  const ratio = max > 0 ? hp / max : 0;
  const color: Color = ratio < 0.25 ? "brightRed" : ratio < 0.6 ? "brightYellow" : "brightGreen";
  return c(`${Math.max(0, hp)}/${max}`, color);
}
