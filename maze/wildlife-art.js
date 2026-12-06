import * as THREE from './assets/three.module.js';

const wingColors = ['#ed973a', '#8fc4ed'];
export const woodlandAtlas = new URL('./assets/woodland-animals.webp', import.meta.url).href;
const frameWidth = 224;
const frameHeight = 192;
const species = {
  hare: { row: 0, width: 0.76, height: 0.66, stride: 12 },
  hedgehog: { row: 1, width: 0.70, height: 0.60, stride: 9 },
};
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

function animalPose(actor, cameraYaw) {
  const animal = species[actor.kind];
  const side = Math.sin(actor.yaw + cameraYaw);
  return {
    row: animal.row,
    frame: actor.resting ? 3 : Math.floor(actor.phase * animal.stride) % 3,
    facing: side < 0 ? -1 : 1,
    width: animal.width * (0.57 + Math.abs(side) * 0.43),
    height: animal.height,
  };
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
  const animals = {};
  for (const kind of Object.keys(species)) {
    const map = atlas.clone();
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map, color: '#e6d9c4', transparent: true, alphaTest: 0.12, toneMapped: false,
    }));
    sprite.center.set(0.5, 0);
    sprite.visible = false;
    const shadow = shadowTemplate.clone();
    shadow.visible = false;
    shadow.scale.set(0.50, 1, 0.86);
    scene.add(sprite, shadow);
    animals[kind] = { sprite, shadow, map };
  }

  return (actors, player) => {
    butterfly.root.visible = false;
    for (const { sprite, shadow } of Object.values(animals)) {
      sprite.visible = false;
      shadow.visible = false;
    }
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
      if (!atlas.image?.width) continue;
      const { sprite, shadow, map } = animals[actor.kind];
      const viewYaw = Math.atan2(actor.x - player.x, player.z - actor.z);
      const { row, frame, facing, width, height } = animalPose(actor, viewYaw);
      map.repeat.set(facing * 0.25, 0.5);
      map.offset.set((frame + Number(facing < 0)) * 0.25, (1 - row) * 0.5);
      sprite.visible = true;
      sprite.position.set(actor.x, actor.y - 0.01, actor.z);
      sprite.scale.set(width, height, 1);
      shadow.visible = true;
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

export function drawWildlife2D(ctx, actor, center, ground, scale, cameraYaw, atlas) {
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
  } else if (atlas.naturalWidth) {
    const { row, frame, facing, width, height } = animalPose(actor, cameraYaw);
    oval(ctx, '#25201577', 0, 0, width * 0.46, 0.036);
    ctx.scale(facing, 1);
    ctx.drawImage(atlas, frame * frameWidth, row * frameHeight, frameWidth, frameHeight,
      -width / 2, -height - actor.y, width, height);
  }
  ctx.restore();
}
