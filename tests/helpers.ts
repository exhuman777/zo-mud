import { spawn, type Subprocess } from "bun";

export const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
// Strip server control frames: 0x1F + JSON + newline
export const stripControl = (s: string) => s.replace(/\x1f[^\n]*\n/g, "");
export const cleanText = (s: string) => stripControl(stripAnsi(s));

export class TestClient {
  private ws!: WebSocket;
  public received: string[] = [];

  constructor(private url: string) {}

  async connect(): Promise<void> {
    this.ws = new WebSocket(this.url);
    this.ws.addEventListener("message", (ev) => {
      this.received.push(String(ev.data));
    });
    await new Promise<void>((resolve, reject) => {
      const onOpen = () => { cleanup(); resolve(); };
      const onErr = (e: Event) => { cleanup(); reject(new Error("ws error: " + String(e))); };
      const cleanup = () => {
        this.ws.removeEventListener("open", onOpen);
        this.ws.removeEventListener("error", onErr);
      };
      this.ws.addEventListener("open", onOpen);
      this.ws.addEventListener("error", onErr);
    });
  }

  send(line: string) {
    this.ws.send(line + "\n");
  }

  async waitFor(predicate: (text: string) => boolean, timeout = 3000): Promise<string> {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      const joined = cleanText(this.received.join(""));
      if (predicate(joined)) return joined;
      await Bun.sleep(20);
    }
    throw new Error(
      `waitFor timeout. Got (last 600 chars): ` +
      cleanText(this.received.join("")).slice(-600)
    );
  }

  /** Wait for next batch of messages: at least one new chunk after current cursor. */
  async waitForChunk(timeout = 1500): Promise<string> {
    const before = this.received.length;
    const start = Date.now();
    while (Date.now() - start < timeout) {
      if (this.received.length > before) return cleanText(this.received.slice(before).join(""));
      await Bun.sleep(20);
    }
    return "";
  }

  text(): string { return cleanText(this.received.join("")); }
  raw(): string { return this.received.join(""); }
  clear() { this.received = []; }
  close() { try { this.ws.close(); } catch {} }
}

let proc: Subprocess | null = null;
let port = 0;

export async function startServer(env: Record<string, string> = {}): Promise<{ port: number }> {
  port = 19000 + Math.floor(Math.random() * 500);
  proc = spawn({
    cmd: [process.execPath, "index.ts"],
    cwd: new URL("..", import.meta.url).pathname,
    env: { ...process.env, PORT: String(port), ...env },
    stdout: "pipe",
    stderr: "pipe",
  });
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(`http://localhost:${port}/healthz`);
      if (r.ok) return { port };
    } catch {}
    await Bun.sleep(50);
  }
  throw new Error("server did not start within 4s");
}

export async function stopServer() {
  if (proc) {
    proc.kill();
    try { await proc.exited; } catch {}
    proc = null;
  }
}

export function wsUrl(p: number = port) { return `ws://localhost:${p}/ws`; }
