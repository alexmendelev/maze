const middle = { x: 625, y: 736 };
const banks = { left: { x: 531, y: 735 }, right: { x: 720, y: 733 } };
const jumpDuration = .62;

function drawLeaf(ctx, x, y, tilt, wake) {
  ctx.save();
  ctx.translate(x, y);
  if (wake) {
    ctx.strokeStyle = '#a2e8df69';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-28, 3);
    ctx.quadraticCurveTo(-14, 23, 0, 14);
    ctx.moveTo(28, 1);
    ctx.quadraticCurveTo(17, 20, 9, 14);
    ctx.stroke();
  }
  ctx.rotate(tilt);
  const leaf = ctx.createLinearGradient(0, -18, 0, 17);
  leaf.addColorStop(0, '#99ac46');
  leaf.addColorStop(.52, '#597624');
  leaf.addColorStop(1, '#314e23');
  ctx.fillStyle = leaf;
  ctx.strokeStyle = '#233a1e';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-33, -2);
  ctx.bezierCurveTo(-13, -22, 10, -18, 35, -4);
  ctx.bezierCurveTo(14, 17, -10, 23, -33, -2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#b0c77691';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-34, -2);
  ctx.quadraticCurveTo(-6, 5, 31, -4);
  for (const point of [-21, -9, 4, 15]) {
    ctx.moveTo(point, 1);
    ctx.quadraticCurveTo(point + 3, -6, point + 8, -11);
    ctx.moveTo(point, 1);
    ctx.quadraticCurveTo(point + 5, 6, point + 10, 11);
  }
  ctx.stroke();
  ctx.restore();
}

export function makeFrogDrawing() {
  const frog = new Image();
  frog.src = './assets/frog.webp';
  let inScene = false;
  let phase = 0;
  let leafX = middle.x;
  let leafY = middle.y;
  let jump = 0;

  return function drawFrog(ctx, { rescue, rescued, target, moving, delta, reduced, width = 91 }) {
    if (!rescue) {
      inScene = false;
      return;
    }
    if (!inScene || (jump > 0 && !rescued)) {
      phase = 0;
      leafX = middle.x;
      leafY = middle.y;
      jump = rescued ? 1 : 0;
      inScene = true;
    }
    if (!rescued) {
      if (!reduced && moving) phase += delta;
      leafX = middle.x + Math.sin(phase * 2.2) * 6;
      leafY = middle.y + Math.sin(phase * 1.5) * 16 + Math.sin(phase * 3.7) * 3;
    } else {
      jump = reduced ? 1 : Math.min(1, jump + delta / jumpDuration);
    }

    drawLeaf(ctx, leafX, leafY, Math.sin(phase * 3) * .12 - .08, moving);
    if (!frog.complete || !frog.naturalWidth) return;

    const bank = banks[target];
    const x = leafX + (bank.x - leafX) * jump;
    const y = leafY + (bank.y - leafY) * jump;
    const hop = 152 * jump * (1 - jump);
    const height = width * frog.naturalHeight / frog.naturalWidth;
    ctx.save();
    ctx.fillStyle = '#07151377';
    ctx.beginPath();
    ctx.ellipse(x, y + 2, width * .30 - hop * .25, 6 - hop * .065, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(x, y - hop);
    if (rescued && target === 'right') ctx.scale(-1, 1);
    ctx.drawImage(frog, -width / 2, -height + 6, width, height);
    ctx.restore();
  };
}
