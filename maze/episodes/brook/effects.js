import { makeFrogDrawing } from './frog.js';
import { makeGateDrawing } from './gates.js';

const SIZE = 1254;
const WATER_STEP = 4;
const fork = [624, 822];
const dam = { x: 622, y: 684, angle: -.31 };

const routes = {
  trunk: [[645,590],[637,631],[629,672],[624,720],[622,770],[623,800],fork],
  left: [fork,[578,826],[532,825],[493,819],[450,810],[402,796],[358,777],[310,756],[266,731],[231,706],[222,683],[232,657]],
  right: [fork,[681,827],[729,827],[776,817],[823,806],[875,787],[923,764],[960,739],[983,710],[981,688],[969,674]],
};

// The inner edges of the stonework, measured against the clearing artwork.
// The two smaller contours keep the wooden faces of the gates above the water.
const channelBed = `M 616 593 Q 641 584 674 596
  C 664 620 655 649 653 676 C 649 714 653 768 658 795
  Q 661 821 682 819 Q 702 811 725 806
  C 757 801 805 800 841 783 C 873 773 903 760 931 739
  Q 949 725 950 705 Q 950 692 936 686
  Q 961 665 998 674 Q 1023 681 1029 703
  C 1027 729 1008 756 982 773 C 944 796 901 812 850 829
  C 804 842 758 846 723 849 C 674 852 629 855 585 849
  Q 528 848 494 841 C 443 831 388 819 344 796
  C 299 779 258 754 218 732 Q 189 714 181 696
  Q 188 678 207 666 Q 226 653 249 651
  Q 273 659 278 678 Q 265 689 262 702
  Q 265 720 291 735 C 332 757 371 775 410 784
  C 446 795 474 803 507 804 Q 550 809 567 828
  Q 579 817 580 791 C 584 750 594 706 601 672
  Q 611 634 616 593 Z
  M 460 797 Q 496 808 536 806 L 537 852 L 460 847 Z
  M 699 803 Q 738 808 777 800 L 778 848 L 698 853 Z`;

export const scenePoints = {
  log: { x: dam.x / SIZE, y: dam.y / SIZE, angle: dam.angle },
  left: { x: 502 / SIZE, y: 796 / SIZE },
  right: { x: 744 / SIZE, y: 796 / SIZE },
  leftFlowers: { x: 236 / SIZE, y: 606 / SIZE },
  rightFlowers: { x: 1003 / SIZE, y: 611 / SIZE },
};

function samplePath(points) {
  const path = [];
  for (let i = 0; i < points.length - 1; i++) {
    const left = points[i];
    const right = points[i+1];
    const before = points[Math.max(0, i-1)];
    const after = points[Math.min(i+2, points.length-1)];
    for (let s = 0; s < 10; s++) {
      const t = s / 10, u = t * t, v = t * u;
      path.push(left.map((n, k) => 0.5 * (2*n + (-before[k]+right[k])*t
        + (2*before[k]-5*n+4*right[k]-after[k])*u
        + (-before[k]+3*n-3*right[k]+after[k])*v)));
    }
  }
  path.push(points.at(-1));

  // Equal spacing keeps the foam moving at a steady speed through bends.
  const samples = [path[0]];
  let remainder = 0;
  for (let i = 1; i < path.length; i++) {
    const [x, y] = path[i-1];
    const [nextX, nextY] = path[i];
    const dx = nextX - x;
    const dy = nextY - y;
    const distance = Math.hypot(dx, dy);
    for (let offset = WATER_STEP - remainder; offset <= distance; offset += WATER_STEP) {
      samples.push([x + dx * offset / distance, y + dy * offset / distance]);
    }
    remainder = (remainder + distance) % WATER_STEP;
  }
  return samples;
}
const trails = Object.fromEntries(Object.entries(routes).map(([key, points]) => [key, samplePath(points)]));
const extentAt = (path, reached) => path.findIndex(reached) / (path.length - 1);
const damExtent = extentAt(trails.trunk, ([, y]) => y >= dam.y);
const gateExtent = {
  left: extentAt(trails.left, ([x]) => x <= 525),
  right: extentAt(trails.right, ([x]) => x >= 725),
};
const motes = [
  [.19,.32,.71],[.28,.46,.13],[.61,.28,.60],[.7,.37,.10],[.81,.33,.37],
  [.27,.57,.86],[.80,.64,.67],[.62,.70,.44],[.13,.63,.31],[.91,.46,.91],
  [.42,.43,.25],[.33,.77,.51],[.73,.76,.18],[.52,.24,.96],
];

function waterPoint(path, step) {
  const index = Math.min(Math.floor(step), path.length - 2);
  const [x, y] = path[index];
  const [nextX, nextY] = path[index+1];
  const fraction = step - index;
  return [x + (nextX - x) * fraction, y + (nextY - y) * fraction];
}

function addWetArea(ctx, path, extent, radius) {
  if (extent <= 0) return;
  const end = (path.length - 1) * extent;
  const banks = [[], []];
  for (let step = 0; ; step = Math.min(step + 3, end)) {
    const [x, y] = waterPoint(path, step);
    const [previousX, previousY] = waterPoint(path, Math.max(0, step - 2));
    const [nextX, nextY] = waterPoint(path, Math.min(path.length - 1, step + 2));
    const span = Math.hypot(nextX - previousX, nextY - previousY);
    const dx = (previousY - nextY) * radius / span;
    const dy = (nextX - previousX) * radius / span;
    banks[0].push([x + dx, y + dy]);
    banks[1].push([x - dx, y - dy]);
    if (step === end) break;
  }
  ctx.moveTo(...banks[0][0]);
  for (let i = 1; i < banks[0].length; i++) ctx.lineTo(...banks[0][i]);
  for (let i = banks[1].length - 1; i >= 0; i--) ctx.lineTo(...banks[1][i]);
  ctx.closePath();
}

function waterReflection(ctx, path, strength, extent, travel, flowing) {
  if (extent <= 0) return;
  const length = path.length - 1;
  ctx.save();
  ctx.lineCap = 'round';
  const count = Math.ceil(length / 2);
  for (let j = 0; j < count; j++) {
    const position = (j * length / count + travel / WATER_STEP) % length;
    if (position < 2 || position > length * extent - 1) continue;
    const [x, y] = waterPoint(path, position);
    const [backX, backY] = waterPoint(path, position - 2);
    const span = Math.hypot(x - backX, y - backY);
    const tx = (x - backX) / span;
    const ty = (y - backY) / span;
    const offset = Math.sin(j * 2.4) * 27;
    const width = 3 + (j % 7) * (1.4 + strength * .9);
    const startX = x - ty * offset;
    const startY = y + tx * offset;
    const shimmer = Math.min(1, position / 6, (length * extent - position) / 4);
    ctx.globalAlpha = (flowing ? .18 + strength * .35 : .2) * shimmer * (.4 + .6 * Math.abs(Math.sin(j * 6.1)));
    ctx.strokeStyle = j % 4 ? '#77c8ca' : '#c7eed7';
    ctx.lineWidth = j % 5 ? 1 : 1.8;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.quadraticCurveTo(startX - ty * width / 2 + tx * 2, startY + tx * width / 2 + ty * 2,
      startX - ty * width + tx * 3, startY + tx * width + ty * 3);
    ctx.stroke();
  }
  ctx.restore();
}

function clipAtDam(ctx) {
  const slope = Math.tan(dam.angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(SIZE, 0);
  ctx.lineTo(SIZE, dam.y + (SIZE - dam.x) * slope);
  ctx.lineTo(0, dam.y - dam.x * slope);
  ctx.closePath();
  ctx.clip();
}

function damRipples(ctx, time) {
  ctx.save();
  ctx.translate(dam.x, dam.y);
  ctx.rotate(dam.angle);
  ctx.lineCap = 'round';
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#dcfff5';
  for (let i = 0; i < 3; i++) {
    const pulse = (Math.sin(time * 3.8 + i * 1.9) + 1) / 2;
    const y = -12 - i * 6 - pulse * 2;
    const start = i % 2 ? -10 : -18;
    ctx.globalAlpha = .26 + pulse * .45;
    ctx.beginPath();
    ctx.moveTo(start, y);
    ctx.quadraticCurveTo(start + 13, y - 3, start + 30, y);
    ctx.stroke();
  }
  ctx.restore();
}

function log(ctx) {
  ctx.save();
  ctx.translate(dam.x, dam.y);
  ctx.rotate(dam.angle);
  ctx.lineCap = 'round';
  ctx.shadowOffsetY = 5;
  ctx.shadowBlur = 8;
  ctx.shadowColor = '#030a09df';
  const wood = ctx.createLinearGradient(0,-15,0,13);
  wood.addColorStop(0,'#a08356');
  wood.addColorStop(.32,'#665438');
  wood.addColorStop(1,'#352b20');
  ctx.strokeStyle = wood;
  ctx.beginPath();
  ctx.lineWidth = 18;
  ctx.moveTo(-52,5);
  ctx.bezierCurveTo(-21,1,15,-5,48,-1);
  ctx.stroke();
  ctx.beginPath();
  ctx.lineWidth = 8;
  ctx.moveTo(6,0);
  ctx.quadraticCurveTo(24,-13,36,-33);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  for (let i=0; i<5; i++) {
    ctx.beginPath();
    ctx.strokeStyle = i % 2 ? '#8f805283' : '#3c3325a1';
    ctx.lineWidth = 1.3;
    ctx.moveTo(-46,i*2.9-5);
    ctx.quadraticCurveTo(9,i*2.4-11,42,i*2.1-6);
    ctx.stroke();
  }
  ctx.restore();
}

function glow(ctx,x,y,radius,alpha) {
  const halo = ctx.createRadialGradient(x,y,0,x,y,radius);
  halo.addColorStop(0,'rgba(255,242,180,'+alpha+')');
  halo.addColorStop(.21,'rgba(255,223,125,'+alpha*.24+')');
  halo.addColorStop(1,'rgba(255,216,102,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(x-radius,y-radius,2*radius,2*radius);
}

export function makeEffects(canvas, frame, background) {
  const ctx = canvas.getContext('2d');
  canvas.width = canvas.height = SIZE;
  const flowers = new Image();
  flowers.src = './assets/daisies.webp';
  const drawFrog = makeFrogDrawing();
  const drawGates = makeGateDrawing(background);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const visual = { trunk:0,left:0,right:0 };
  const extent = { trunk:0,left:0,right:0 };
  const travel = { trunk:0,left:0,right:0 };
  const bed = new Path2D(channelBed);
  const names = Object.keys(trails);
  const tint = ctx.createLinearGradient(0, 590, 0, 850);
  tint.addColorStop(0, '#2b919700');
  tint.addColorStop(.14, '#2f9398a6');
  tint.addColorStop(.45, '#28818dad');
  tint.addColorStop(1, '#226b78b8');
  const moon = ctx.createRadialGradient(642, 612, 3, 635, 638, 67);
  moon.addColorStop(0, '#a5f3e447');
  moon.addColorStop(1, '#87ded500');
  let blooming = 0;
  let previous = 0;

  function render(milliseconds) {
    const now = milliseconds/1000;
    if (previous && now-previous < .027) {
      requestAnimationFrame(render);
      return;
    }
    const delta = previous ? Math.min(.05,now-previous) : 1/60;
    previous = now;
    const time = motion.matches ? 0 : now;
    const { current, blocked, target, bloom, rescue, rescued, gates, frogMinRatio = 0 } = frame();
    const anyGateOpen = current.left > 0 || current.right > 0;
    ctx.clearRect(0,0,SIZE,SIZE);
    for (const name of names) {
      const isTrunk = name === 'trunk';
      if (blocked && !isTrunk) {
        visual[name] = 0;
        extent[name] = 0;
        continue;
      }
      const flowing = isTrunk ? blocked || anyGateOpen : current[name] > 0;
      const strength = current[name] || (isTrunk ? 1 : .64);
      const rate = motion.matches ? 1 : Math.min(1,delta*5);
      visual[name] += (strength-visual[name])*rate;
      if (isTrunk || extent.trunk >= 1) {
        const limit = blocked ? damExtent : isTrunk || flowing ? 1 : gateExtent[name];
        extent[name] = Math.min(limit,extent[name] + (motion.matches ? 1 : delta * (1.15 + strength * 1.65)));
      }
      if (!motion.matches && flowing) {
        const speed = 17 + 150 * visual[name] ** 2;
        const length = (trails[name].length - 1) * WATER_STEP;
        travel[name] = (travel[name] + speed * delta) % length;
      }
    }

    ctx.save();
    ctx.clip(bed, 'evenodd');
    if (blocked) clipAtDam(ctx);
    ctx.beginPath();
    for (const name of names) {
      const radius = name === 'trunk' ? 62 : 24 + visual[name] * 37;
      addWetArea(ctx, trails[name], extent[name], radius);
    }
    ctx.clip();
    ctx.fillStyle = tint;
    ctx.fillRect(160, 590, 890, 275);
    ctx.fillStyle = moon;
    ctx.fillRect(559, 590, 150, 114);
    ctx.strokeStyle = '#122e3480';
    ctx.lineWidth = 7;
    ctx.stroke(bed);
    for (const name of names) {
      const flowing = name === 'trunk' ? blocked || anyGateOpen : current[name] > 0;
      waterReflection(ctx, trails[name], visual[name], extent[name], motion.matches ? 0 : travel[name], flowing);
    }
    if (blocked && extent.trunk >= damExtent) damRipples(ctx, time);
    ctx.restore();
    if (blocked) {
      log(ctx);
    }
    drawGates(ctx, gates, current, time, motion.matches ? 1 : Math.min(1, delta * 15));
    const frogWidth = Math.max(91, Math.min(238, frogMinRatio * SIZE));
    drawFrog(ctx, { rescue, rescued, target, moving: anyGateOpen, delta, reduced: motion.matches, width: frogWidth });

    blooming += ((bloom ? 1 : 0)-blooming) * (motion.matches ? 1 : Math.min(1,delta*2.7));
    const flowerX = scenePoints[target === 'left' ? 'leftFlowers' : 'rightFlowers'].x * SIZE;
    if (blooming > .02) {
      ctx.save();
      ctx.globalAlpha=blooming;
      glow(ctx,flowerX,625,112,.69 + .24 * Math.sin(blooming * Math.PI));
      if (flowers.complete && flowers.naturalWidth) {
        ctx.drawImage(flowers,flowerX-86,536+(1-blooming)*20,174,156);
      }
      for(let i=0;i<10;i++){
        const x=flowerX+Math.sin(i*4.5+time*.9)*56;
        const y=634+(Math.cos(i*2.92+time*1.35)-1)*41;
        glow(ctx,x,y,9+3*Math.sin(i+time),.62);
      }
      ctx.restore();
    }
    for (const [x,y,seed] of motes) {
      const pulse=.37+.3*Math.sin(time*.75+seed*20);
      glow(ctx,x*SIZE+Math.sin(time*.42+seed*12)*12,y*SIZE+Math.cos(time*.61+seed*19)*10,8+pulse*6,pulse);
    }
    requestAnimationFrame(render);
  }
  requestAnimationFrame(render);
}
