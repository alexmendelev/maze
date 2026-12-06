import { TILE, blocked, canSee, isPath } from './maze.js';

const crossingDepths = [3.2, 4.5, 2.55, 5.3];
const crossingOffsets = [0, 0.53, -0.53];
const halfWidth = 1.42;
const clearance = 0.19;
const flightReach = 5.35;
const flightDuration = 6.5;
const dipWidth = 1.18;
const hedgeClearance = 3.25;
const strides = { hare: 0.94, hedgehog: 1.49 };
const smoothstep = (value) => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};

export function wildlifeCrossing(player, solved, random = Math.random) {
  const forwardX = Math.sin(player.yaw), forwardZ = -Math.cos(player.yaw);
  const alongX = Math.abs(forwardX) > Math.abs(forwardZ);
  const direction = random() < 0.5 ? -1 : 1;
  const acrossX = alongX ? 0 : direction;
  const acrossZ = alongX ? direction : 0;
  for (const distance of crossingDepths) {
    const cellX = Math.floor((player.x + distance * forwardX) / TILE);
    const cellZ = Math.floor((player.z + distance * forwardZ) / TILE);
    if (!isPath(cellX, cellZ)) continue;
    for (const offset of crossingOffsets) {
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
  return hedgeClearance + rise - dip + Math.sin(elapsed * 5.5) * 0.10;
}

function followFlight(actor, elapsed) {
  const progress = elapsed / flightDuration;
  const across = (2 * progress - 1) * flightReach;
  const flutter = 0.20 * Math.sin(progress * Math.PI * 6) + 0.42 * Math.cos(progress * Math.PI * 2);
  const { x, z, acrossX, acrossZ, yaw } = actor.path;
  actor.x = x + acrossX * across + acrossZ * flutter;
  actor.z = z + acrossZ * across - acrossX * flutter;
  actor.y = flightHeight(across, elapsed);
  actor.pitch = -0.42 * Math.atan2(flightHeight(across + 0.08, elapsed + 0.05) - actor.y, 0.08);
  actor.yaw = yaw + Math.cos(progress * Math.PI * 6) * 0.37;
  actor.phase = elapsed;
}

function followAnimal(actor, elapsed) {
  const { x, z, acrossX, acrossZ, yaw } = actor.path;
  const run = strides[actor.kind];
  const turn = smoothstep((elapsed - run - actor.pause) / actor.turnTime);
  const leaving = Math.max(0, (elapsed - run - actor.pause - actor.turnTime) / run);
  const hare = actor.kind === 'hare';
  let reached;
  let pace;
  if (elapsed < run) {
    const progress = elapsed / run;
    reached = 1 - (1 - progress) ** 2;
    pace = 1 - progress;
    actor.phase = elapsed;
  } else {
    reached = 1 - leaving ** 2;
    pace = leaving;
    actor.phase = leaving * run;
  }
  const across = -halfWidth + reached * (halfWidth + actor.stop);
  actor.x = x + acrossX * across;
  actor.z = z + acrossZ * across;
  actor.y = Math.abs(Math.sin(actor.phase * (hare ? 19 : 26))) * pace * (hare ? 0.08 : 0.012);
  actor.yaw = yaw + Math.PI * turn;
  actor.resting = elapsed >= run && leaving === 0;
}

export function makeWildlife(random = Math.random) {
  let time = 0;
  const active = [];
  const events = [
    { butterfly: true, at: 2.4 + random() * 1.8 },
    { butterfly: false, at: 7.5 + random() * 4.2 },
  ];
  let nextAnimal = random() < 0.5 ? 'hare' : 'hedgehog';

  return {
    active,
    update(player, solved, delta) {
      time += delta;
      for (let index = active.length - 1; index >= 0; index--) {
        const actor = active[index];
        const elapsed = time - actor.born;
        if (elapsed >= actor.duration) active.splice(index, 1);
        else if (actor.kind === 'butterfly') followFlight(actor, elapsed);
        else followAnimal(actor, elapsed);
      }

      for (const event of events) {
        if (time < event.at) continue;
        const path = wildlifeCrossing(player, solved, random);
        if (!path) {
          event.at = time + 0.7 + random() * 0.8;
          continue;
        }
        const kind = event.butterfly ? 'butterfly' : nextAnimal;
        if (!event.butterfly) nextAnimal = nextAnimal === 'hare' ? 'hedgehog' : 'hare';
        const actor = { kind, path, born: time };
        if (kind === 'butterfly') {
          actor.variant = Math.floor(random() * 2);
          actor.duration = flightDuration;
          followFlight(actor, 0);
        } else {
          actor.pause = (kind === 'hare' ? 0.62 : 1.02) + random() * 0.52;
          actor.turnTime = kind === 'hare' ? 0.34 : 0.46;
          actor.stop = (random() - 0.5) * 0.50;
          actor.duration = strides[kind] * 2 + actor.pause + actor.turnTime;
          followAnimal(actor, 0);
        }
        active.push(actor);
        event.at = time + (event.butterfly ? 8 + random() * 7 : 15 + random() * 12);
      }
      return active.length > 0;
    },
  };
}
