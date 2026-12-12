// Maze generation and pathfinding for Emberwick.
//
// A maze is a grid of cells. Each cell knows its four walls; the renderer
// turns wall segments into hedges, and movement collides with the same
// segments, so what you see is exactly what blocks you.

export const DIRS = [
  { name: "north", dx: 0, dy: -1, wall: "n", opposite: "s" },
  { name: "east", dx: 1, dy: 0, wall: "e", opposite: "w" },
  { name: "south", dx: 0, dy: 1, wall: "s", opposite: "n" },
  { name: "west", dx: -1, dy: 0, wall: "w", opposite: "e" },
];

/** Deterministic PRNG (mulberry32) so a seed always grows the same garden. */
export function makeRng(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable 0..1 hash of a cell + salt, for decorating tiles without flicker. */
export function cellHash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export class Maze {
  constructor(cols, rows) {
    this.cols = cols;
    this.rows = rows;
    this.cells = [];
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        this.cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, visited: false });
      }
    }
  }

  cellAt(x, y) {
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return null;
    return this.cells[y * this.cols + x];
  }

  /** Open neighbours of a cell (no wall between), in DIRS order. */
  openNeighbours(cell) {
    const out = [];
    for (const dir of DIRS) {
      if (cell.walls[dir.wall]) continue;
      const next = this.cellAt(cell.x + dir.dx, cell.y + dir.dy);
      if (next) out.push({ cell: next, dir });
    }
    return out;
  }

  /** Breadth-first distances from a start cell; -1 where unreachable. */
  distancesFrom(start) {
    const dist = new Int32Array(this.cols * this.rows).fill(-1);
    const queue = [start];
    dist[start.y * this.cols + start.x] = 0;
    for (let head = 0; head < queue.length; head += 1) {
      const cell = queue[head];
      const d = dist[cell.y * this.cols + cell.x];
      for (const { cell: next } of this.openNeighbours(cell)) {
        const i = next.y * this.cols + next.x;
        if (dist[i] === -1) {
          dist[i] = d + 1;
          queue.push(next);
        }
      }
    }
    return dist;
  }

  /** Shortest cell path from start to goal (inclusive), or null. */
  findPath(start, goal) {
    if (!start || !goal) return null;
    const cameFrom = new Map();
    const seen = new Set([start.y * this.cols + start.x]);
    const queue = [start];
    for (let head = 0; head < queue.length; head += 1) {
      const cell = queue[head];
      if (cell === goal) {
        const path = [cell];
        let cursor = cell;
        while (cameFrom.has(cursor)) {
          cursor = cameFrom.get(cursor);
          path.push(cursor);
        }
        return path.reverse();
      }
      for (const { cell: next } of this.openNeighbours(cell)) {
        const i = next.y * this.cols + next.x;
        if (!seen.has(i)) {
          seen.add(i);
          cameFrom.set(next, cell);
          queue.push(next);
        }
      }
    }
    return null;
  }
}

/**
 * Grow a maze with an iterative recursive-backtracker, then knock out a few
 * extra walls so the garden has loops: dead ends stay interesting, but a
 * thorn sprite can never seal the only way through.
 */
export function generateMaze(cols, rows, rng, loopChance = 0.09) {
  const maze = new Maze(cols, rows);
  const start = maze.cellAt(0, 0);
  start.visited = true;
  const stack = [start];
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRS) {
      const next = maze.cellAt(current.x + dir.dx, current.y + dir.dy);
      if (next && !next.visited) options.push({ next, dir });
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const { next, dir } = options[Math.floor(rng() * options.length)];
    current.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    next.visited = true;
    stack.push(next);
  }

  // Braid in some loops.
  for (const cell of maze.cells) {
    for (const dir of [DIRS[1], DIRS[2]]) {
      const next = maze.cellAt(cell.x + dir.dx, cell.y + dir.dy);
      if (next && cell.walls[dir.wall] && rng() < loopChance) {
        cell.walls[dir.wall] = false;
        next.walls[dir.opposite] = false;
      }
    }
  }
  return maze;
}

/**
 * Pick spread-out landmark cells: the exit is the farthest cell from the
 * entrance, keys sit in far corners of the distance field, and gems and
 * hearts sprinkle the remaining floor without crowding the start.
 */
export function placeLandmarks(maze, rng, counts) {
  const entrance = maze.cellAt(0, maze.rows - 1);
  const dist = maze.distancesFrom(entrance);
  const taken = new Set([entrance.y * maze.cols + entrance.x]);
  const keyOf = (cell) => cell.y * maze.cols + cell.x;

  let exit = entrance;
  for (const cell of maze.cells) {
    if (dist[keyOf(cell)] > dist[keyOf(exit)]) exit = cell;
  }
  taken.add(keyOf(exit));

  const farFirst = [...maze.cells]
    .filter(
      (cell) =>
        !taken.has(keyOf(cell)) &&
        dist[keyOf(cell)] >= 6 &&
        // Keys never hug the gate: finding one should still leave a walk.
        Math.abs(cell.x - exit.x) + Math.abs(cell.y - exit.y) >= 3,
    )
    .sort((a, b) => dist[keyOf(b)] - dist[keyOf(a)]);

  const keys = [];
  for (const cell of farFirst) {
    if (keys.length >= counts.keys) break;
    const tooClose = keys.some((k) => Math.abs(k.x - cell.x) + Math.abs(k.y - cell.y) < 5);
    if (!tooClose && rng() < 0.75) {
      keys.push(cell);
      taken.add(keyOf(cell));
    }
  }
  for (const cell of farFirst) {
    if (keys.length >= counts.keys) break;
    if (!taken.has(keyOf(cell))) {
      keys.push(cell);
      taken.add(keyOf(cell));
    }
  }

  const sprinkle = (wanted, minDist) => {
    const spots = [];
    const pool = maze.cells.filter(
      (cell) => !taken.has(keyOf(cell)) && dist[keyOf(cell)] >= minDist,
    );
    while (spots.length < wanted && pool.length > 0) {
      const index = Math.floor(rng() * pool.length);
      const [cell] = pool.splice(index, 1);
      spots.push(cell);
      taken.add(keyOf(cell));
    }
    return spots;
  };

  return {
    entrance,
    exit,
    keys,
    gems: sprinkle(counts.gems, 3),
    hearts: sprinkle(counts.hearts, 8),
    spriteSpawns: sprinkle(counts.sprites, 9),
    distFromEntrance: dist,
  };
}
