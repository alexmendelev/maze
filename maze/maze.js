export const SIZE = 17;
export const TILE = 3.35;
export const START = { x: 8.5 * TILE, z: 14.9 * TILE, yaw: 0, pitch: -0.065 };
export const REWARD = 10;
export const BONUS_REWARD = 5;
export const PLAYER_RADIUS = 0.24;
export const RIDDLE_REACH = 1.72;

export const route = [
  {
    x: 8, z: 14, ox: -0.88, oz: -1.04, zone: 'גן הלחישות',
    gate: [8, 13, 8, 12],
  },
  {
    x: 8, z: 10, ox: 0.95, oz: -0.95, zone: 'צומת העלים',
    gate: [7, 10, 6, 10],
  },
  {
    x: 4, z: 10, ox: -0.95, oz: -0.95, zone: 'שביל הגחליליות',
    gate: [4, 9, 4, 8],
  },
  {
    x: 4, z: 5, ox: -0.78, oz: -1.20, zone: 'קרחת השרכים',
    gate: [5, 5, 6, 5],
  },
];

export const bonuses = [
  { x: 8, z: 11, ox: 0.91, oz: 0.45 },
  { x: 11, z: 10, ox: 0.77, oz: -1.07 },
  { x: 2, z: 10, ox: -1.1, oz: 0.96 },
  { x: 9, z: 3, ox: -0.8, oz: -1.12 },
];
export const exit = { x: 12, z: 2, ox: 0, oz: -1.16, title: 'היציאה מהיער' };
export const episodeEntrances = [
  { x: 12, z: 1, ox: -0.88, oz: -0.48, height: 1.34, color: '#9edfe4' },
  { x: 12, z: 1, ox: 0.88, oz: -0.48, height: 1.34, color: '#e2bdff' },
];

export const grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(false));
const paths = [
  [[8, 15], [8, 10], [4, 10], [4, 5], [12, 5], [12, 2]],
  [[8, 10], [8, 8], [10, 8]],
  [[8, 10], [12, 10], [12, 12], [14, 12], [14, 14], [11, 14]],
  [[11, 10], [11, 9]],
  [[4, 10], [2, 10], [2, 12], [4, 12], [4, 14], [6, 14]],
  [[4, 7], [2, 7], [2, 4], [1, 4]],
  [[4, 5], [4, 3], [6, 3], [6, 1]],
  [[9, 5], [9, 3], [8, 3], [8, 2], [10, 2], [10, 1]],
  [[12, 5], [14, 5], [14, 7], [12, 7]],
  [[12, 3], [14, 3], [14, 2], [15, 2]],
  [[12, 2], [12, 1]],
];
for (const path of paths) {
  for (let i = 1; i < path.length; i++) {
    let [x, z] = path[i - 1];
    const [endX, endZ] = path[i];
    const dx = Math.sign(endX - x);
    const dz = Math.sign(endZ - z);
    grid[z][x] = true;
    while (x !== endX || z !== endZ) {
      x += dx;
      z += dz;
      grid[z][x] = true;
    }
  }
}
export function isPath(x, z) {
  return grid[z]?.[x] === true;
}

export function markerPosition({ x, z, ox, oz }) {
  return { x: (x + 0.5) * TILE + ox, z: (z + 0.5) * TILE + oz };
}

export function gateGeometry([x, z, nextX, nextZ]) {
  return { x: (x + nextX + 1) * TILE / 2, z: (z + nextZ + 1) * TILE / 2, acrossX: x === nextX };
}

export function blocked(x, z, solved, radius = 0) {
  if (!isPath(Math.floor((x - radius) / TILE), Math.floor((z - radius) / TILE)) ||
      !isPath(Math.floor((x + radius) / TILE), Math.floor((z - radius) / TILE)) ||
      !isPath(Math.floor((x - radius) / TILE), Math.floor((z + radius) / TILE)) ||
      !isPath(Math.floor((x + radius) / TILE), Math.floor((z + radius) / TILE))) return true;

  return route.some((stop, index) => {
    if (solved[index]) return false;
    const gate = gateGeometry(stop.gate);
    const across = gate.acrossX ? x - gate.x : z - gate.z;
    const depth = gate.acrossX ? z - gate.z : x - gate.x;
    return Math.abs(across) < TILE / 2 && Math.abs(depth) < radius + 0.13;
  });
}

export function canSee(x, z, targetX, targetZ, solved, radius = 0) {
  const samples = Math.ceil(Math.hypot(x - targetX, z - targetZ) / 0.22);
  for (let index = 1; index < samples; index++) {
    const fraction = index / samples;
    if (blocked(x + (targetX - x) * fraction, z + (targetZ - z) * fraction, solved, radius)) return false;
  }
  return true;
}

export function pathTo(destination, solved) {
  const cellCenter = (cell) => ({
    x: (cell % SIZE + 0.5) * TILE,
    z: (Math.floor(cell / SIZE) + 0.5) * TILE,
  });
  const goal = destination.z * SIZE + destination.x;
  const nextCell = new Int16Array(SIZE * SIZE).fill(-1);
  const exits = new Uint8Array(SIZE * SIZE);
  const queue = [goal];
  nextCell[goal] = goal;

  // Walk backwards from the goal to record a step toward it for each open cell.
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    const x = cell % SIZE;
    const z = Math.floor(cell / SIZE);
    const center = cellCenter(cell);
    for (const [dx, dz] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const neighbor = cell + dx + dz * SIZE;
      if (!isPath(x + dx, z + dz)) continue;
      if (blocked(center.x + dx * TILE / 2, center.z + dz * TILE / 2, solved, PLAYER_RADIUS)) continue;
      exits[cell]++;
      if (nextCell[neighbor] >= 0) continue;
      nextCell[neighbor] = cell;
      queue.push(neighbor);
    }
  }

  return (player) => {
    const cell = Math.floor(player.z / TILE) * SIZE + Math.floor(player.x / TILE);
    const step = nextCell[cell];
    if (!(step >= 0)) return null;
    if (cell === goal) return cellCenter(cell);

    // Stop a straight hint at the first junction, even when the route goes through it.
    let end = step;
    while (end !== goal && exits[end] < 3 && nextCell[end] - end === step - cell) end = nextCell[end];
    const reachable = (point) => canSee(player.x, player.z, point.x, point.z, solved, PLAYER_RADIUS);
    const stretch = cellCenter(end);
    const near = cellCenter(step);
    const waypoint = reachable(stretch) ? end : end !== step && reachable(near) ? step : cell;
    const point = cellCenter(waypoint);
    if (waypoint === goal || (waypoint !== cell && nextCell[waypoint] - waypoint === step - cell)) return point;

    // Describe the bend after the waypoint, relative to the direction used to approach it.
    const after = cellCenter(nextCell[waypoint]);
    const dx = point.x - player.x, dz = point.z - player.z;
    const cross = dx * (after.z - point.z) - dz * (after.x - point.x);
    if (Math.abs(cross) > 0.60 * Math.hypot(dx, dz) * TILE) {
      point.turn = Math.sign(cross); // Negative is left, positive is right.
      point.junction = exits[waypoint] >= 3;
    }
    return point;
  };
}
