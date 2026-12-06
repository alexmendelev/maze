import { TILE, PLAYER_RADIUS, RIDDLE_REACH, route, exit, markerPosition, blocked, canSee, pathTo } from './maze.js';

export function createRouteGuide() {
  let target = null;
  let nextWaypoint = null;

  return (player, solved, finished = false) => {
    const next = solved.indexOf(false);
    const destination = finished || next === 0 ? null : next === -1 ? exit : route[next];
    if (destination !== target) {
      target = destination;
      nextWaypoint = destination ? pathTo(destination, solved) : null;
    }
    if (!destination) return null;

    const atExit = destination === exit && Math.floor(player.x / TILE) === exit.x && Math.floor(player.z / TILE) === exit.z;
    const atRiddle = destination !== exit
      && Math.hypot(player.x - (destination.x + 0.5) * TILE, player.z - (destination.z + 0.5) * TILE) < RIDDLE_REACH;
    const point = atRiddle ? null : atExit ? markerPosition(exit) : nextWaypoint(player);
    if (!point) return null;

    const dx = point.x - player.x, dz = point.z - player.z;
    const relative = Math.atan2(dx, -dz) - player.yaw;
    const degrees = Math.atan2(Math.sin(relative), Math.cos(relative)) * 180 / Math.PI;
    const angle = Math.abs(degrees);
    const distance = Math.hypot(dx, dz);
    const forwardX = player.x + Math.sin(player.yaw) * distance;
    const forwardZ = player.z - Math.cos(player.yaw) * distance;
    const straightIsClear = angle < 27 && !blocked(forwardX, forwardZ, solved, PLAYER_RADIUS)
      && canSee(player.x, player.z, forwardX, forwardZ, solved, PLAYER_RADIUS);
    let arrow = 'arrow-up';
    let instruction;
    if (straightIsClear && point.turn) {
      const left = point.turn < 0;
      const place = point.junction ? 'הצומת' : 'הפנייה';
      instruction = 'ישר עד ' + place + ', ואז ' + (left ? 'שמאלה' : 'ימינה');
      arrow = left ? 'arrow-elbow-up-left' : 'arrow-elbow-up-right';
    } else if (straightIsClear) instruction = 'המשיכו ישר';
    else if (angle >= 150) instruction = 'הסתובבו לאחור';
    else if (angle < 62) instruction = degrees < 0 ? 'פנו מעט שמאלה' : 'פנו מעט ימינה';
    else instruction = degrees < 0 ? 'פנו שמאלה' : 'פנו ימינה';
    return { destination, degrees, arrow, instruction };
  };
}
