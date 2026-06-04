import { mobs, ROOMS } from "../state.ts";
import { REVERSE_DIR, type Direction, type Player, type Room } from "../types.ts";

// Server builds a small grid centered on the player and ships it as a control
// frame. The client renders it as a glyph grid in the top-right pane.

const DXY: Record<Direction, [number, number]> = {
  north: [0, -1],
  south: [0, 1],
  east: [1, 0],
  west: [-1, 0],
  up: [0, 0],
  down: [0, 0],
};

const RADIUS = 4; // cells out from center
const GRID_W = RADIUS * 2 + 1;
const GRID_H = RADIUS * 2 + 1;

export type MapCell = {
  id: string;
  name: string;
  biome: string | null;
  depth: number;
  current: boolean;
  hasMob: boolean;
  hasMist: boolean;
  hasUp: boolean;
  hasDown: boolean;
  bossLair: boolean;
  visited?: boolean; // a memory of a room we already passed through
};

export type MapEdge = {
  x: number;
  y: number;
  dir: "n" | "s" | "e" | "w";
  kind?: "memory"; // path we walked but cannot retrace
};

export type MapPayload = {
  type: "map";
  w: number;
  h: number;
  origin: { x: number; y: number };
  cells: (MapCell | null)[];
  edges: MapEdge[];
};

function shortDir(dir: Direction): "n" | "s" | "e" | "w" | null {
  if (dir === "north") return "n";
  if (dir === "south") return "s";
  if (dir === "east") return "e";
  if (dir === "west") return "w";
  return null;
}

export function buildMap(p: Player): MapPayload {
  const room = ROOMS[p.roomId];
  if (!room) {
    return { type: "map", w: GRID_W, h: GRID_H, origin: { x: RADIUS, y: RADIUS }, cells: [], edges: [] };
  }
  const cells: (MapCell | null)[] = Array(GRID_W * GRID_H).fill(null);
  const edges: MapEdge[] = [];

  // BFS from player's room placing horizontal neighbours on a grid.
  const queue: { id: string; gx: number; gy: number }[] = [
    { id: room.id, gx: RADIUS, gy: RADIUS },
  ];
  const seen = new Map<string, [number, number]>();
  seen.set(room.id, [RADIUS, RADIUS]);

  while (queue.length) {
    const { id, gx, gy } = queue.shift()!;
    const r = ROOMS[id];
    if (!r) continue;
    if (gx < 0 || gx >= GRID_W || gy < 0 || gy >= GRID_H) continue;
    cells[gy * GRID_W + gx] = roomToCell(r, id === p.roomId);

    for (const [dirRaw, neighbour] of Object.entries(r.exits)) {
      const dir = dirRaw as Direction;
      if (dir === "up" || dir === "down") continue;
      const [dx, dy] = DXY[dir];
      const nx = gx + dx;
      const ny = gy + dy;
      // record edge from this cell toward the neighbour direction
      const short = shortDir(dir);
      if (short) edges.push({ x: gx, y: gy, dir: short });
      if (!neighbour) continue;
      if (seen.has(neighbour)) continue;
      const dist = Math.max(Math.abs(nx - RADIUS), Math.abs(ny - RADIUS));
      if (dist > RADIUS) continue;
      seen.set(neighbour, [nx, ny]);
      queue.push({ id: neighbour, gx: nx, gy: ny });
    }
    // Frontiers also draw an edge (mist) but no neighbour cell yet.
    if (r.frontiers) {
      for (const dir of r.frontiers) {
        const short = shortDir(dir);
        if (short) edges.push({ x: gx, y: gy, dir: short });
      }
    }
  }

  // Walk the player's trail backwards, laying out each prior room behind
  // them on the grid so the journey is visible even after mist closes.
  if (p.trail && p.trail.length > 0) {
    let cx = RADIUS;
    let cy = RADIUS;
    for (let i = p.trail.length - 1; i >= 0; i--) {
      const t = p.trail[i]!;
      const back = REVERSE_DIR[t.leftDir];
      const [dx, dy] = DXY[back];
      const px = cx + dx;
      const py = cy + dy;
      if (px < 0 || px >= GRID_W || py < 0 || py >= GRID_H) break;

      // The path between this trail room and the next-in-trail (cx,cy).
      // We always add this memory edge so the dotted line shows the route.
      const fromShort = shortDir(t.leftDir);
      if (fromShort) edges.push({ x: px, y: py, dir: fromShort, kind: "memory" });

      const idx = py * GRID_W + px;
      if (!cells[idx]) {
        const r = ROOMS[t.roomId];
        if (r) {
          const cell = roomToCell(r, false);
          cell.visited = true;
          cells[idx] = cell;
        }
      } else if (cells[idx] && !cells[idx]!.current) {
        // Already on the map via BFS — also mark it visited so the client
        // can dim it or otherwise show it as memory.
        cells[idx]!.visited = true;
      }
      cx = px;
      cy = py;
    }
  }

  return {
    type: "map",
    w: GRID_W,
    h: GRID_H,
    origin: { x: RADIUS, y: RADIUS },
    cells,
    edges: dedupeEdges(edges),
  };
}

function roomToCell(r: Room, current: boolean): MapCell {
  const hasMob = [...mobs.values()].some(m => m.alive && m.roomId === r.id);
  const hasMist = !!r.frontiers && r.frontiers.size > 0;
  const hasUp = !!r.exits.up;
  const hasDown = !!r.exits.down;
  return {
    id: r.id,
    name: r.name,
    biome: r.biome ?? null,
    depth: r.depth ?? 0,
    current,
    hasMob,
    hasMist,
    hasUp,
    hasDown,
    bossLair: !!r.bossLair,
  };
}

function dedupeEdges(edges: MapEdge[]) {
  // Prefer non-memory edges over memory ones at the same coord/direction:
  // if a real corridor exists between two rooms, draw that, not the dotted
  // memory line.
  const byKey = new Map<string, MapEdge>();
  for (const e of edges) {
    const k = `${e.x},${e.y},${e.dir}`;
    const prev = byKey.get(k);
    if (!prev) {
      byKey.set(k, e);
    } else if (prev.kind === "memory" && !e.kind) {
      byKey.set(k, e);
    }
  }
  return [...byKey.values()];
}
