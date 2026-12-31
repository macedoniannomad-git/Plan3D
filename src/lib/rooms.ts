import type { Point, Room, Wall } from '../types';
import { DEFAULT_FLOORING_ID } from '../data/products';
import { dist } from './geometry';

export interface RawRoom {
  polygon: Point[];
  areaM2: number;
  centroid: Point;
}

function gridKey(x: number, y: number): string {
  return `${x},${y}`;
}

function simplifyLoop(loop: Point[]): Point[] {
  const n = loop.length;
  if (n < 3) return loop;
  const out: Point[] = [];
  for (let i = 0; i < n; i += 1) {
    const prev = loop[(i - 1 + n) % n];
    const cur = loop[i];
    const next = loop[(i + 1) % n];
    const cross = (cur.x - prev.x) * (next.y - cur.y) - (cur.y - prev.y) * (next.x - cur.x);
    if (Math.abs(cross) > 1e-9) out.push(cur);
  }
  return out;
}

function loopArea(loop: Point[]): number {
  let area = 0;
  for (let i = 0; i < loop.length; i += 1) {
    const a = loop[i];
    const b = loop[(i + 1) % loop.length];
    area += a.x * b.y - b.x * a.y;
  }
  return Math.abs(area) / 2;
}

/**
 * Finds enclosed rooms by rasterising the walls on a small grid and flood-filling.
 * Doors and windows count as part of the wall, so each room stays measurable.
 * Fences are ignored.
 */
export function detectRawRooms(walls: Wall[]): RawRoom[] {
  const realWalls = walls.filter((w) => w.kind === 'wall');
  if (realWalls.length < 3) return [];

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const w of realWalls) {
    minX = Math.min(minX, w.x1, w.x2);
    minY = Math.min(minY, w.y1, w.y2);
    maxX = Math.max(maxX, w.x1, w.x2);
    maxY = Math.max(maxY, w.y1, w.y2);
  }

  const pad = 45;
  const spanX = maxX - minX + pad * 2;
  const spanY = maxY - minY + pad * 2;
  let cell = 5;
  if (Math.max(spanX, spanY) / cell > 420) cell = 8;
  if (Math.max(spanX, spanY) / cell > 520) cell = 10;
  if (Math.max(spanX, spanY) / cell > 520) return [];

  const ox = minX - pad;
  const oy = minY - pad;
  const nx = Math.ceil(spanX / cell);
  const ny = Math.ceil(spanY / cell);
  const total = nx * ny;
  if (total > 420000) return [];

  // 0 = free, 1 = wall, 2 = outside, 3+ = room component
  const grid = new Uint8Array(total);
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= nx || y >= ny ? -1 : grid[y * nx + x]);

  for (const w of realWalls) {
    const radius = Math.max(w.thickness / 2 + 0.5, 3);
    const gx0 = Math.max(0, Math.floor((Math.min(w.x1, w.x2) - radius - ox) / cell));
    const gx1 = Math.min(nx - 1, Math.floor((Math.max(w.x1, w.x2) + radius - ox) / cell));
    const gy0 = Math.max(0, Math.floor((Math.min(w.y1, w.y2) - radius - oy) / cell));
    const gy1 = Math.min(ny - 1, Math.floor((Math.max(w.y1, w.y2) + radius - oy) / cell));
    const dx = w.x2 - w.x1;
    const dy = w.y2 - w.y1;
    const len2 = dx * dx + dy * dy || 1;
    for (let gy = gy0; gy <= gy1; gy += 1) {
      const py = oy + (gy + 0.5) * cell;
      for (let gx = gx0; gx <= gx1; gx += 1) {
        const px = ox + (gx + 0.5) * cell;
        let t = ((px - w.x1) * dx + (py - w.y1) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const qx = w.x1 + t * dx;
        const qy = w.y1 + t * dy;
        if (Math.hypot(px - qx, py - qy) <= radius) {
          grid[gy * nx + gx] = 1;
        }
      }
    }
  }

  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  const pushOutside = (index: number) => {
    if (grid[index] !== 1 && grid[index] !== 2) {
      grid[index] = 2;
      queue[tail++] = index;
    }
  };
  for (let x = 0; x < nx; x += 1) {
    pushOutside(x);
    pushOutside((ny - 1) * nx + x);
  }
  for (let y = 0; y < ny; y += 1) {
    pushOutside(y * nx);
    pushOutside(y * nx + nx - 1);
  }
  while (head < tail) {
    const index = queue[head++];
    const x = index % nx;
    const y = (index - x) / nx;
    if (x > 0) pushOutside(index - 1);
    if (x < nx - 1) pushOutside(index + 1);
    if (y > 0) pushOutside(index - nx);
    if (y < ny - 1) pushOutside(index + nx);
  }
  void at;

  const rawRooms: RawRoom[] = [];
  const cellAreaM2 = (cell * cell) / 10000;
  let cid = 3;

  for (let sy = 1; sy < ny - 1; sy += 1) {
    for (let sx = 1; sx < nx - 1; sx += 1) {
      const startIndex = sy * nx + sx;
      if (grid[startIndex] !== 0) continue;
      const currentId = cid;
      cid += 1;
      head = 0;
      tail = 0;
      grid[startIndex] = currentId;
      queue[tail++] = startIndex;
      const cells: number[] = [];
      while (head < tail) {
        const index = queue[head++];
        cells.push(index);
        const x = index % nx;
        const y = (index - x) / nx;
        const tryCell = (nx2: number, ny2: number) => {
          if (nx2 < 0 || ny2 < 0 || nx2 >= nx || ny2 >= ny) return;
          const ni = ny2 * nx + nx2;
          if (grid[ni] === 0) {
            grid[ni] = currentId;
            queue[tail++] = ni;
          }
        };
        tryCell(x - 1, y);
        tryCell(x + 1, y);
        tryCell(x, y - 1);
        tryCell(x, y + 1);
      }

      const areaM2 = cells.length * cellAreaM2;
      if (areaM2 < 0.9) continue;

      // Boundary edges, winding clockwise around each room in screen coordinates.
      const edges = new Map<string, Point[]>();
      const addEdge = (a: Point, b: Point) => {
        const key = gridKey(a.x, a.y);
        const list = edges.get(key);
        if (list) list.push(b);
        else edges.set(key, [b]);
      };
      for (const index of cells) {
        const x = index % nx;
        const y = (index - x) / nx;
        if (at(x, y - 1) !== currentId) addEdge({ x, y }, { x: x + 1, y });
        if (at(x + 1, y) !== currentId) addEdge({ x: x + 1, y }, { x: x + 1, y: y + 1 });
        if (at(x, y + 1) !== currentId) addEdge({ x: x + 1, y: y + 1 }, { x, y: y + 1 });
        if (at(x - 1, y) !== currentId) addEdge({ x, y: y + 1 }, { x, y });
      }
      const used = new Set<string>();
      let bestLoop: Point[] = [];
      let bestArea = 0;
      for (const [startKey, outs] of edges) {
        for (const first of outs) {
          const firstKey = `${startKey}>${gridKey(first.x, first.y)}`;
          if (used.has(firstKey)) continue;
          const [sxStr, syStr] = startKey.split(',');
          const start: Point = { x: Number(sxStr), y: Number(syStr) };
          const loop: Point[] = [start];
          let prevKey = startKey;
          let current = first;
          used.add(firstKey);
          let guard = 0;
          while (!(current.x === start.x && current.y === start.y) && guard < total + 10) {
            guard += 1;
            loop.push(current);
            const currentKey = gridKey(current.x, current.y);
            const nextList = edges.get(currentKey);
            if (!nextList) break;
            let next: Point | undefined;
            for (const candidate of nextList) {
              const key = `${currentKey}>${gridKey(candidate.x, candidate.y)}`;
              if (!used.has(key)) {
                used.add(key);
                next = candidate;
                break;
              }
            }
            if (!next) break;
            prevKey = currentKey;
            current = next;
          }
          void prevKey;
          if (loop.length >= 3) {
            const a = loopArea(loop);
            if (a > bestArea) {
              bestArea = a;
              bestLoop = loop;
            }
          }
        }
      }
      if (bestLoop.length < 3) continue;
      const simplified = simplifyLoop(bestLoop);
      if (simplified.length < 3) continue;

      const polygon = simplified.map((p) => ({
        x: ox + p.x * cell,
        y: oy + p.y * cell,
      }));
      let sumX = 0;
      let sumY = 0;
      for (const index of cells) {
        const x = index % nx;
        const y = (index - x) / nx;
        sumX += ox + (x + 0.5) * cell;
        sumY += oy + (y + 0.5) * cell;
      }
      rawRooms.push({
        polygon,
        areaM2,
        centroid: { x: sumX / cells.length, y: sumY / cells.length },
      });
    }
  }

  rawRooms.sort((a, b) => b.areaM2 - a.areaM2);
  return rawRooms;
}

let roomSequence = 0;

function nextRoomId(): string {
  roomSequence += 1;
  return `room-${Date.now().toString(36)}-${roomSequence.toString(36)}`;
}

/**
 * Keeps room names and floor choices when walls move. A room is matched to the
 * nearest room from the previous layout.
 */
export function reconcileRooms(prevRooms: Room[], rawRooms: RawRoom[]): Room[] {
  const unused = new Set(prevRooms.map((r) => r.id));
  const prevById = new Map(prevRooms.map((r) => [r.id, r]));

  let highestNumber = prevRooms.length;
  for (const room of prevRooms) {
    const match = /^Room (\d+)$/.exec(room.name);
    if (match) highestNumber = Math.max(highestNumber, Number(match[1]));
  }
  let nextNumber = highestNumber + 1;

  return rawRooms.map((raw) => {
    let best: Room | null = null;
    let bestDistance = Infinity;
    for (const id of unused) {
      const candidate = prevById.get(id);
      if (!candidate) continue;
      const distance = dist(candidate.centroid, raw.centroid);
      const limit = Math.max(140, Math.sqrt(raw.areaM2) * 32);
      if (distance < bestDistance && distance <= limit) {
        bestDistance = distance;
        best = candidate;
      }
    }
    if (best) {
      unused.delete(best.id);
      return {
        ...raw,
        id: best.id,
        name: best.name,
        flooringId: best.flooringId,
      };
    }
    const name = `Room ${nextNumber}`;
    nextNumber += 1;
    return {
      ...raw,
      id: nextRoomId(),
      name,
      flooringId: DEFAULT_FLOORING_ID,
    };
  });
}

export function totalRoomAreaM2(rooms: Room[]): number {
  return rooms.reduce((sum, room) => sum + room.areaM2, 0);
}
