import * as THREE from './assets/three.module.js';
import { hedgehogPaw } from './hedgehog-gait.js';

const wingColors = ['#ed973a', '#8fc4ed'];
export const woodlandAtlas = new URL('./assets/hedgehog-gait.webp', import.meta.url).href;
const frameWidth = 224;
const frameHeight = 192;
const hedgehogWidth = 0.70;
const hedgehogHeight = 0.60;
const pixelsPerMeter = frameWidth / hedgehogWidth;
const bodyDrop = 12;
const textureHip = { x: 13, y: 6 };
const textureToe = { x: 12, y: 31 };
const textureLength = Math.hypot(textureToe.x - textureHip.x, textureToe.y - textureHip.y);
const textureAngle = Math.atan2(textureToe.y - textureHip.y, textureToe.x - textureHip.x);
const paws = [
  { hipX: 55, hipY: 155, ground: 186, phase: 2, far: true },
  { hipX: 139, hipY: 155, ground: 186, phase: 4, far: true },
  { hipX: 49, hipY: 156, ground: 190, phase: 6, far: false },
  { hipX: 132, hipY: 154, ground: 190, phase: 0, far: false },
];
const wingbeat = (time) => 0.20 + 0.95 * (0.5 + 0.5 * Math.sin(time * 40));

function makeButterfly(ellipsoid) {
  const root = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0.008, -0.015);
  shape.bezierCurveTo(0.055, 0.057, 0.164, 0.160, 0.218, 0.118);
  shape.bezierCurveTo(0.263, 0.081, 0.184, 0.007, 0.143, -0.024);
  shape.bezierCurveTo(0.218, -0.033, 0.152, -0.134, 0.086, -0.129);
  shape.bezierCurveTo(0.040, -0.127, 0.014, -0.075, 0.008, -0.015);
  const wingGeometry = new THREE.ShapeGeometry(shape, 10);
  const trim = new THREE.MeshStandardMaterial({ color: '#432e26', side: THREE.DoubleSide, roughness: 0.82 });
  const color = new THREE.MeshStandardMaterial({ color: wingColors[0], side: THREE.DoubleSide, roughness: 0.64, emissive: '#592f11', emissiveIntensity: 0.13 });

  const wings = [-1, 1].map(side => {
    const pivot = new THREE.Group();
    const border = new THREE.Mesh(wingGeometry, trim);
    border.rotation.x = Math.PI / 2;
    const inner = new THREE.Mesh(wingGeometry, color);
    inner.rotation.x = Math.PI / 2;
    inner.scale.set(0.87, 0.83, 1);
    inner.position.y = 0.002;
    const underside = inner.clone();
    underside.position.y = -0.002;
    pivot.add(border, inner, underside);
    for (const y of [-0.004, 0.004]) {
      ellipsoid(pivot, '#fff3cd', 0.163, y, 0.085, 0.019, 0.003, 0.012);
      ellipsoid(pivot, '#62412e', 0.112, y, -0.078, 0.022, 0.003, 0.018);
      ellipsoid(pivot, '#ffefbc', 0.13, y, 0.064, 0.010, 0.003, 0.010);
    }
    pivot.scale.x = side;
    root.add(pivot);
    return pivot;
  });

  ellipsoid(root, '#31271c', 0, 0, 0, 0.019, 0.017, 0.096);
  ellipsoid(root, '#392c1f', 0, 0.005, 0.082, 0.021, 0.019, 0.022);
  for (const side of [-1, 1]) {
    const antenna = ellipsoid(root, '#392c1f', side * 0.023, 0.014, 0.107, 0.004, 0.004, 0.027);
    antenna.rotation.y = side * 0.48;
  }
  let lastVariant = 0;
  return {
    root,
    pose(actor) {
      if (actor.variant !== lastVariant) {
        lastVariant = actor.variant;
        color.color.set(wingColors[lastVariant]);
      }
      const flap = wingbeat(actor.phase);
      wings[0].rotation.z = -flap;
      wings[1].rotation.z = flap;
      root.rotation.z = Math.sin(actor.phase * 3.8) * 0.22;
    },
  };
}

export function paintHedgehog(ctx, atlas, distance) {
  for (const { hipX, hipY, ground, phase, far } of paws) {
    const { stride, lift } = hedgehogPaw(distance, phase);
    const dx = stride * pixelsPerMeter;
    const lowerHip = hipY + bodyDrop;
    const dy = ground - lowerHip - lift * pixelsPerMeter;
    ctx.save();
    ctx.translate(hipX, lowerHip);
    ctx.rotate(Math.atan2(dy, dx) - Math.PI / 2);
    ctx.scale(0.82, Math.hypot(dx, dy) / textureLength);
    ctx.rotate(Math.PI / 2 - textureAngle);
    ctx.drawImage(atlas, far ? 256 : 224, 0, 32, 36, -textureHip.x, -textureHip.y, 32, 36);
    ctx.restore();
  }
  ctx.drawImage(atlas, 0, 0, frameWidth, frameHeight, 0, bodyDrop, frameWidth, frameHeight);
}

export function makeWildlifeModels(scene, shadowTemplate, atlas) {
  const sphere = new THREE.SphereGeometry(1, 12, 10);
  const materials = new Map();
  function material(color) {
    if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.89 }));
    return materials.get(color);
  }
  function ellipsoid(parent, color, x, y, z, width, height, length) {
    const mesh = new THREE.Mesh(sphere, material(color));
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, length);
    parent.add(mesh);
    return mesh;
  }

  const butterfly = makeButterfly(ellipsoid);
  butterfly.root.visible = false;
  scene.add(butterfly.root);
  const hedgehogCanvas = document.createElement('canvas');
  hedgehogCanvas.width = frameWidth;
  hedgehogCanvas.height = frameHeight;
  const ctx = hedgehogCanvas.getContext('2d');
  const map = new THREE.CanvasTexture(hedgehogCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map, color: '#e6d9c4', transparent: true, alphaTest: 0.10, toneMapped: false,
  }));
  sprite.center.set(0.5, 0);
  sprite.scale.set(hedgehogWidth, hedgehogHeight, 1);
  sprite.visible = false;
  const shadow = shadowTemplate.clone();
  shadow.material = shadow.material.clone();
  shadow.visible = false;
  shadow.scale.set(0.50, 1, 0.86);
  scene.add(sprite, shadow);
  let paintedDistance = -1;

  return (actors) => {
    butterfly.root.visible = false;
    sprite.visible = false;
    shadow.visible = false;
    for (const actor of actors) {
      if (actor.kind === 'butterfly') {
        const { root, pose } = butterfly;
        root.visible = true;
        root.position.set(actor.x, actor.y, actor.z);
        root.rotation.x = actor.pitch;
        root.rotation.y = actor.yaw;
        pose(actor);
        continue;
      }
      if (!atlas.naturalWidth || actor.opacity < 0.02) continue;
      if (paintedDistance !== actor.walkDistance) {
        ctx.clearRect(0, 0, frameWidth, frameHeight);
        paintHedgehog(ctx, atlas, actor.walkDistance);
        map.needsUpdate = true;
        paintedDistance = actor.walkDistance;
      }
      map.repeat.x = actor.facing;
      map.offset.x = Number(actor.facing < 0);
      sprite.material.opacity = actor.opacity;
      sprite.visible = true;
      sprite.position.set(actor.x, actor.y - 0.01, actor.z);
      shadow.visible = true;
      shadow.material.opacity = actor.opacity;
      shadow.position.set(actor.x + 0.018, -0.009, actor.z + 0.02);
      shadow.rotation.y = actor.yaw;
    }
  };
}

function oval(ctx, color, x, y, width, height, rotation = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, width, height, rotation, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

export function drawWildlife2D(ctx, actor, center, ground, scale, atlas) {
  ctx.save();
  ctx.translate(center, ground);
  ctx.scale(scale, scale);
  if (actor.kind === 'butterfly') {
    ctx.translate(0, -actor.y);
    const width = 0.064 + 0.048 * Math.cos(wingbeat(actor.phase));
    for (const side of [-1, 1]) {
      oval(ctx, '#493226', side * 0.086, -0.057, width, 0.103, side * 0.62);
      oval(ctx, wingColors[actor.variant], side * 0.083, -0.057, width * 0.79, 0.082, side * 0.62);
      oval(ctx, wingColors[actor.variant], side * 0.072, 0.055, width * 0.73, 0.061, -side * 0.48);
      oval(ctx, '#fff0c2', side * 0.113, -0.104, 0.016, 0.020);
    }
    oval(ctx, '#433127', 0, 0, 0.019, 0.095);
  } else if (atlas.naturalWidth && actor.opacity >= 0.02) {
    ctx.globalAlpha *= actor.opacity;
    oval(ctx, '#25201577', 0, 0, hedgehogWidth * 0.46, 0.036);
    ctx.scale(actor.facing, 1);
    ctx.translate(-hedgehogWidth / 2, -hedgehogHeight);
    ctx.scale(1 / pixelsPerMeter, 1 / pixelsPerMeter);
    paintHedgehog(ctx, atlas, actor.walkDistance);
  }
  ctx.restore();
}
