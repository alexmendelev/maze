import { TILE, blocked, canSee, isPath } from './maze.js';

const crossingDepths = [3.2, 4.5, 2.55, 5.3];
const crossingOffsets = [0, 0.53, -0.53];
const halfWidth = 1.42;
const clearance = 0.19;
const durations = { butterfly: 4.4, hare: 1.26, hedgehog: 2.35 };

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

function followCrossing(actor, elapsed) {
  const progress = elapsed / durations[actor.kind];
  const across = (2 * progress - 1) * halfWidth;
  const envelope = Math.sin(Math.PI * progress);
  const flying = actor.kind === 'butterfly';
  const flutter = flying ? 0.13 * Math.sin(progress * Math.PI * 6) * envelope : 0;
  actor.x = actor.path.x + actor.path.acrossX * across + actor.path.acrossZ * flutter;
  actor.z = actor.path.z + actor.path.acrossZ * across - actor.path.acrossX * flutter;
  actor.phase = elapsed;
  actor.scale = Math.min(1, 0.45 + envelope * (flying ? 3.8 : 6.1));

  if (flying) {
    actor.y = 0.83 + envelope * (0.40 + Math.sin(elapsed * 4.2) * 0.14);
    actor.yaw = actor.path.yaw + Math.cos(progress * Math.PI * 6) * envelope * 0.53;
  } else {
    const stride = Math.sin(elapsed * (actor.kind === 'hare' ? 19 : 26));
    actor.y = Math.abs(stride) * (actor.kind === 'hare' ? 0.11 : 0.018) * envelope;
    actor.yaw = actor.path.yaw;
  }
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
        if (elapsed >= durations[actor.kind]) active.splice(index, 1);
        else followCrossing(actor, elapsed);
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
        const actor = { kind, path, born: time, variant: Math.floor(random() * 2) };
        followCrossing(actor, 0);
        active.push(actor);
        event.at = time + (event.butterfly ? 8 + random() * 7 : 15 + random() * 12);
      }
      return active.length > 0;
    },
  };
}
