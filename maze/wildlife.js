import { TILE, grid, blocked, canSee, isPath } from './maze.js';

const crossingDepths = [3.2, 4.5, 2.55, 5.3];
const crossingOffsets = [0, 0.53, -0.53];
const halfWidth = 1.42;
const hedgehogHalfWidth = 1.37;
const clearance = 0.19;
const flightReach = 5.35;
const flightDuration = 17;
const dipWidth = 1.18;
const hedgeClearance = 3.25;
const hedgehogDuration = 4.7;
const smoothstep = (value) => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};

function hasHedgehogCover(x, z, acrossX, acrossZ) {
  return !isPath(x - acrossX, z - acrossZ) && !isPath(x + acrossX, z + acrossZ);
}

export const shelterFerns = [];
for (const [z, row] of grid.entries()) {
  for (const [x, open] of row.entries()) {
    if (!open) continue;
    for (const [acrossX, acrossZ] of [[1, 0], [0, 1]]) {
      if (!hasHedgehogCover(x, z, acrossX, acrossZ)) continue;
      for (const side of [-1, 1]) {
        for (const shift of [-1, 1]) {
          const offset = shift * 0.19;
          const height = shift > 0 ? 0.57 : 0.50;
          shelterFerns.push({
            x: (x + 0.5) * TILE + acrossX * side * 1.23 + acrossZ * offset,
            z: (z + 0.5) * TILE + acrossZ * side * 1.23 + acrossX * offset,
            height,
            width: height * 1.45,
          });
        }
      }
    }
  }
}

export function wildlifeCrossing(player, solved, random = Math.random, hedgehog = false) {
  const forwardX = Math.sin(player.yaw), forwardZ = -Math.cos(player.yaw);
  const alongX = Math.abs(forwardX) > Math.abs(forwardZ);
  const direction = random() < 0.5 ? -1 : 1;
  const acrossX = alongX ? 0 : direction;
  const acrossZ = alongX ? direction : 0;
  for (const distance of crossingDepths) {
    const cellX = Math.floor((player.x + distance * forwardX) / TILE);
    const cellZ = Math.floor((player.z + distance * forwardZ) / TILE);
    if (!isPath(cellX, cellZ) || (hedgehog && !hasHedgehogCover(cellX, cellZ, acrossX, acrossZ))) continue;
    for (const offset of hedgehog ? [0] : crossingOffsets) {
      const x = (cellX + 0.5) * TILE + (alongX ? offset : 0);
      const z = (cellZ + 0.5) * TILE + (alongX ? 0 : offset);
      const depth = (x - player.x) * forwardX + (z - player.z) * forwardZ;
      const side = (x - player.x) * -forwardZ + (z - player.z) * forwardX;
      if (depth < 2.30 || depth > 5.6 || Math.abs(side) > depth * 0.38) continue;
      if (!canSee(player.x, player.z, x, z, solved, clearance)) continue;

      const fromX = x - acrossX * halfWidth, toX = x + acrossX * halfWidth;
      const fromZ = z - acrossZ * halfWidth, toZ = z + acrossZ * halfWidth;
      if (blocked(fromX, fromZ, solved, clearance) || blocked(toX, toZ, solved, clearance)
        || !canSee(fromX, fromZ, toX, toZ, solved, clearance)) continue;
      return { x, z, acrossX, acrossZ, yaw: Math.atan2(acrossX, acrossZ) };
    }
  }
  return null;
}

function flightHeight(across, elapsed) {
  const distance = Math.abs(across);
  // Keep the whole butterfly clear of the crown of the hedge before dipping into the path.
  const dip = 1.84 * (1 - smoothstep(distance / dipWidth));
  const rise = 1.55 * smoothstep((distance - dipWidth) / (flightReach - dipWidth));
  return hedgeClearance + rise - dip + Math.sin(elapsed * 3.8) * 0.10;
}

function flightAcross(progress) {
  const centered = progress * 2 - 1;
  // Slow the crossing over the path, with room to gather speed above the hedges.
  return flightReach * (0.24 * centered + 0.76 * centered ** 3);
}

function flightDrift(progress) {
  return 0.20 * Math.sin(progress * Math.PI * 6) + 0.42 * Math.cos(progress * Math.PI * 2);
}

function followFlight(actor, elapsed) {
  const progress = elapsed / flightDuration;
  const across = flightAcross(progress);
  const drift = flightDrift(progress);
  const nextTime = elapsed + 0.05;
  const nextProgress = nextTime / flightDuration;
  const nextAcross = flightAcross(nextProgress);
  const acrossStep = nextAcross - across;
  const driftStep = flightDrift(nextProgress) - drift;
  const { x, z, acrossX, acrossZ, yaw } = actor.path;
  actor.x = x + acrossX * across + acrossZ * drift;
  actor.z = z + acrossZ * across - acrossX * drift;
  actor.y = flightHeight(across, elapsed);
  actor.pitch = -0.42 * Math.atan2(flightHeight(nextAcross, nextTime) - actor.y, Math.hypot(acrossStep, driftStep));
  actor.yaw = yaw + Math.atan2(driftStep, acrossStep);
  actor.phase = elapsed;
}

function followHedgehog(actor, elapsed) {
  const { x, z, acrossX, acrossZ } = actor.path;
  const distance = elapsed / actor.duration * hedgehogHalfWidth * 2;
  const across = distance - hedgehogHalfWidth;
  actor.x = x + acrossX * across;
  actor.z = z + acrossZ * across;
  actor.walkDistance = distance;
  actor.opacity = smoothstep((hedgehogHalfWidth - Math.abs(across)) / 0.38);
}

export function makeWildlife(random = Math.random) {
  let time = 0;
  const active = [];
  const events = [
    { butterfly: true, at: 2.4 + random() * 1.8 },
    { butterfly: false, at: 7.5 + random() * 4.2 },
  ];

  return {
    active,
    update(player, solved, delta) {
      time += delta;
      for (let index = active.length - 1; index >= 0; index--) {
        const actor = active[index];
        const elapsed = time - actor.born;
        if (elapsed >= actor.duration) active.splice(index, 1);
        else if (actor.kind === 'butterfly') followFlight(actor, elapsed);
        else followHedgehog(actor, elapsed);
      }

      for (const event of events) {
        if (time < event.at) continue;
        const path = wildlifeCrossing(player, solved, random, !event.butterfly);
        if (!path) {
          event.at = time + 0.7 + random() * 0.8;
          continue;
        }
        const kind = event.butterfly ? 'butterfly' : 'hedgehog';
        const actor = { kind, path, born: time };
        if (kind === 'butterfly') {
          actor.variant = Math.floor(random() * 2);
          actor.duration = flightDuration;
          followFlight(actor, 0);
        } else {
          actor.duration = hedgehogDuration;
          actor.y = 0;
          actor.yaw = path.yaw;
          // Keep a side profile for the entire crossing.
          const side = path.acrossX * Math.cos(player.yaw) + path.acrossZ * Math.sin(player.yaw);
          actor.facing = side < 0 ? -1 : 1;
          followHedgehog(actor, 0);
        }
        active.push(actor);
        event.at = time + (event.butterfly ? flightDuration + 5 + random() * 7 : 15 + random() * 12);
      }
      return active.length > 0;
    },
  };
}
