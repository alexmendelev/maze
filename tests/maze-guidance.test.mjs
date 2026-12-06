import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from '../maze/assets/three.module.js';
import { START, TILE, PLAYER_RADIUS, route, exit, blocked, canSee, pathTo } from '../maze/maze.js';
import { createRouteGuide } from '../maze/route-guide.js';
import { visibleMarker } from '../maze/world.js';

const twoSolved = [true, true, false, false];
const position = (x, z, yaw = 0) => ({ x: (x + 0.5) * TILE, z: (z + 0.5) * TILE, yaw });
const southApproach = { ...position(8, 11), z: 11.22 * TILE };

test('the junction after the second riddle gives advance warning of the left turn', () => {
  const guide = createRouteGuide();
  const before = guide(southApproach, twoSolved);
  assert.equal(before.destination, route[2]);
  assert.equal(before.instruction, 'ישר עד הצומת, ואז שמאלה');
  assert.equal(before.arrow, 'arrow-elbow-up-left');

  const atJunction = guide(position(8, 10), twoSolved);
  assert.equal(atJunction.instruction, 'פנו שמאלה');
  assert.equal(atJunction.arrow, 'arrow-up');
  assert.equal(Math.round(atJunction.degrees), -90);
});

test('turning in place changes left, right and about-face instructions', () => {
  const guide = createRouteGuide();
  for (const [yaw, degrees, instruction] of [
    [Math.PI / 2, -90, 'פנו שמאלה'],
    [-Math.PI / 2, 90, 'פנו ימינה'],
    [Math.PI, 180, 'הסתובבו לאחור'],
  ]) {
    const hint = guide({ ...southApproach, yaw }, twoSolved);
    assert.equal(hint.destination, route[2]);
    assert.equal(hint.instruction, instruction);
    assert.equal(Math.round(degrees === 180 ? Math.abs(hint.degrees) : hint.degrees), degrees);
  }
});

test('from the wrong branch the same stone is reached by turning right at the junction', () => {
  const guide = createRouteGuide();
  const fromBranch = guide(position(8, 9, Math.PI), twoSolved);
  assert.equal(fromBranch.destination, route[2]);
  assert.equal(fromBranch.instruction, 'ישר עד הצומת, ואז ימינה');
  assert.equal(fromBranch.arrow, 'arrow-elbow-up-right');
  assert.equal(Math.round(guide(position(8, 10, Math.PI), twoSolved).degrees), 90);
});

test('a small change of heading calls for correction when the hedge blocks the way', () => {
  const guide = createRouteGuide();
  const hint = guide(position(8, 12, Math.PI / 9), twoSolved);
  assert.equal(Math.round(hint.degrees), -20);
  assert.equal(hint.instruction, 'פנו מעט שמאלה');
  assert.equal(hint.arrow, 'arrow-up');
});

test('solving riddles updates the target and reaching the stone clears the arrow', () => {
  const guide = createRouteGuide();
  assert.equal(guide(START, [false, false, false, false]), null);
  assert.equal(guide(southApproach, [true, false, false, false]).destination, route[1]);
  assert.equal(guide(southApproach, twoSolved).destination, route[2]);
  assert.equal(guide(position(4, 10), twoSolved), null);
  assert.equal(guide(position(4, 10), [true, true, true, false]).destination, route[3]);
  assert.equal(guide(position(4, 5), [true, true, true, true]).destination, exit);
  assert.equal(guide(position(4, 5), [true, true, true, true], true), null);
});

test('waypoints lead to the next stone through walkable ground from either branch', () => {
  const next = pathTo(route[2], twoSolved);
  const destination = position(4, 10);
  for (const start of [southApproach, position(8, 9), position(10, 10), { ...position(8, 10), x: 9 * TILE - PLAYER_RADIUS }]) {
    let player = start;
    let steps = 0;
    while (Math.hypot(player.x - destination.x, player.z - destination.z) > 0.01) {
      assert(steps++ < 20, 'following the route reaches the riddle');
      const waypoint = next(player);
      assert(waypoint);
      assert(!blocked(waypoint.x, waypoint.z, twoSolved, PLAYER_RADIUS));
      assert(canSee(player.x, player.z, waypoint.x, waypoint.z, twoSolved, PLAYER_RADIUS));
      assert(Math.hypot(waypoint.x - player.x, waypoint.z - player.z) > 0.01);
      player = waypoint;
    }
  }
});

function viewFrom(player) {
  const camera = new PerspectiveCamera(60, 1.5, 0.035, 100);
  camera.position.set(player.x, 1.54, player.z);
  camera.rotation.set(-0.065, -player.yaw, 0, 'YXZ');
  camera.updateMatrixWorld();
  return {
    project(x, z) {
      const point = new Vector3(x, 0.46, z).project(camera);
      return { nx: (point.x + 1) / 2, ny: (1 - point.y) / 2, depth: point.z < 1 };
    },
  };
}

test('the stone marker moves across the screen with the player and hides behind them', () => {
  const stone = route[2];
  const south = position(5, 10, -Math.PI / 2);
  const north = { ...south, z: 10.15 * TILE };
  const facingAway = { ...south, yaw: Math.PI / 2 };

  assert(visibleMarker(viewFrom(south), south, stone, twoSolved).nx > 0.5);
  assert(visibleMarker(viewFrom(north), north, stone, twoSolved).nx < 0.5);
  assert.equal(visibleMarker(viewFrom(facingAway), facingAway, stone, twoSolved), null);
});

test('a closed gate hides the stone even when it projects inside the screen', () => {
  const player = position(7, 10, -Math.PI / 2);
  const world = viewFrom(player);
  const stone = route[2];
  assert(visibleMarker(world, player, stone, twoSolved, 20));
  assert.equal(visibleMarker(world, player, stone, [true, false, false, false], 20), null);
});
