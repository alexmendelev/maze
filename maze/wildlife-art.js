import * as THREE from './assets/three.module.js';

const wingColors = ['#ed973a', '#8fc4ed'];
const furColors = {
  hare: { coat: '#896a50', light: '#d5bd9b', dark: '#614331' },
  hedgehog: { coat: '#554135', light: '#bb9673', dark: '#382b25' },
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

function makeAnimal(kind, ellipsoid, material) {
  const hare = kind === 'hare';
  const root = new THREE.Group();
  const { coat, light, dark } = furColors[kind];
  ellipsoid(root, coat, 0, hare ? 0.22 : 0.13, -0.035, hare ? 0.145 : 0.183, hare ? 0.158 : 0.147, hare ? 0.278 : 0.250);
  ellipsoid(root, light, 0, hare ? 0.22 : 0.115, 0.142, hare ? 0.112 : 0.128, hare ? 0.12 : 0.075, 0.14);
  ellipsoid(root, hare ? coat : light, 0, hare ? 0.325 : 0.137, hare ? 0.222 : 0.197, hare ? 0.102 : 0.115, hare ? 0.105 : 0.087, 0.117);
  ellipsoid(root, light, 0, hare ? 0.273 : 0.113, 0.290, 0.072, 0.051, 0.076);
  ellipsoid(root, '#302622', 0, hare ? 0.285 : 0.118, 0.355, 0.024, 0.018, 0.019);

  if (hare) {
    ellipsoid(root, '#eee1c9', 0, 0.194, -0.306, 0.064, 0.066, 0.075);
  } else {
    const spikes = new THREE.InstancedMesh(new THREE.ConeGeometry(0.025, 0.107, 5), material('#66503b'), 112);
    const tip = new THREE.Object3D();
    const up = new THREE.Vector3(0, 1, 0);
    const normal = new THREE.Vector3();
    const tint = new THREE.Color();
    for (let index = 0; index < spikes.count; index++) {
      const y = (index + 2) / (spikes.count + 2);
      const angle = index * 2.39996;
      const width = Math.sqrt(1 - y * y);
      const x = Math.sin(angle) * width, z = Math.cos(angle) * width;
      tip.position.set(x * 0.181, 0.135 + y * 0.151, -0.042 + z * 0.249);
      normal.set(x, y + 0.20, z - 0.19).normalize();
      tip.quaternion.setFromUnitVectors(up, normal);
      tip.scale.setScalar(0.76 + 0.25 * Math.sin(index * 2.09) ** 2);
      tip.updateMatrix();
      spikes.setMatrixAt(index, tip.matrix);
      spikes.setColorAt(index, tint.set(index % 4 ? '#d2af8d' : '#8e705d'));
    }
    root.add(spikes);
  }

  for (const side of [-1, 1]) {
    const ears = new THREE.Group();
    ears.position.set(side * 0.055, hare ? 0.404 : 0.176, hare ? 0.20 : 0.127);
    ears.rotation.set(hare ? -0.29 : 0, 0, -side * 0.16);
    const earHeight = hare ? 0.115 : 0.034;
    ellipsoid(ears, dark, 0, earHeight * 0.74, 0, hare ? 0.032 : 0.040, earHeight, 0.026);
    ellipsoid(ears, hare ? '#bd8a74' : light, 0, earHeight * 0.77, 0.019, hare ? 0.019 : 0.025, earHeight * 0.73, 0.009);
    root.add(ears);
    ellipsoid(root, '#271e18', side * (hare ? 0.086 : 0.10), hare ? 0.348 : 0.164, 0.268, 0.025, 0.025, 0.022);
    ellipsoid(root, '#fff1d3', side * (hare ? 0.101 : 0.115), hare ? 0.356 : 0.171, 0.277, 0.007, 0.007, 0.007);
  }

  const feet = [];
  for (const side of [-1, 1]) {
    for (const front of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(side * (front === 1 ? 0.072 : 0.106), hare ? 0.13 : 0.071, front === 1 ? 0.135 : -0.18);
      ellipsoid(leg, dark, 0, hare ? -0.055 : -0.030, 0.022, hare ? 0.039 : 0.027, hare ? 0.062 : 0.033, hare ? 0.079 : 0.049);
      feet.push({ leg, side, front });
      root.add(leg);
    }
  }
  return {
    root,
    pose(actor) {
      const stride = Math.sin(actor.phase * (hare ? 19 : 26));
      root.rotation.x = stride * (hare ? 0.16 : 0.034);
      for (const { leg, side, front } of feet) {
        leg.rotation.x = stride * front * (hare ? 0.65 : side * 0.46);
      }
    },
  };
}

export function makeWildlifeModels(scene, shadowTemplate) {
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

  const models = {
    butterfly: makeButterfly(ellipsoid),
    hare: makeAnimal('hare', ellipsoid, material),
    hedgehog: makeAnimal('hedgehog', ellipsoid, material),
  };
  for (const [kind, model] of Object.entries(models)) {
    model.root.visible = false;
    scene.add(model.root);
    if (kind === 'butterfly') continue;
    model.shadow = shadowTemplate.clone();
    model.shadow.visible = false;
    scene.add(model.shadow);
  }

  return (actors) => {
    for (const model of Object.values(models)) {
      model.root.visible = false;
      if (model.shadow) model.shadow.visible = false;
    }
    for (const actor of actors) {
      const { root, shadow, pose } = models[actor.kind];
      root.visible = true;
      root.position.set(actor.x, actor.y, actor.z);
      root.rotation.y = actor.yaw;
      root.scale.setScalar(actor.scale);
      pose(actor);
      if (shadow) {
        shadow.visible = true;
        shadow.position.set(actor.x + 0.018, -0.009, actor.z + 0.02);
        shadow.rotation.y = actor.yaw;
        shadow.scale.set(0.52 * actor.scale, 1, 0.89 * actor.scale);
      }
    }
  };
}

function oval(ctx, color, x, y, width, height, rotation = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, width, height, rotation, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

export function drawWildlife2D(ctx, actor, center, ground, size, facing) {
  ctx.save();
  ctx.translate(center, ground);
  ctx.scale(size * facing, size);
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
  } else {
    const hare = actor.kind === 'hare';
    const { coat, light, dark } = furColors[actor.kind];
    const stride = Math.sin(actor.phase * (hare ? 19 : 26));
    const height = hare ? 0.25 : 0.17;
    oval(ctx, '#25201577', 0, 0, 0.36, 0.047);
    ctx.translate(0, -actor.y);
    oval(ctx, dark, -0.15 + 0.064 * stride, -0.040, 0.081, 0.038);
    oval(ctx, dark, 0.13 - 0.064 * stride, -0.038, 0.067, 0.035);
    if (hare) oval(ctx, '#eee1c9', -0.29, -0.215, 0.068, 0.065);
    oval(ctx, coat, -0.052, -height, 0.253, hare ? 0.146 : 0.134);
    if (hare) {
      oval(ctx, dark, 0.16, -0.473, 0.041, 0.116, -0.28);
      oval(ctx, '#c0917b', 0.204, -0.495, 0.033, 0.111, -0.09);
    } else {
      for (let index = 0; index < 18; index++) {
        oval(ctx, index % 3 ? '#8f6b4b' : '#49372b', -0.26 + (index % 9) * 0.051, -0.262 + Math.floor(index / 9) * 0.074, 0.014, 0.032, 0.72);
      }
    }
    oval(ctx, hare ? coat : light, 0.195, hare ? -0.327 : -0.145, 0.114, 0.085);
    oval(ctx, light, 0.268, hare ? -0.296 : -0.122, 0.089, 0.052);
    oval(ctx, '#302622', 0.235, hare ? -0.350 : -0.170, 0.022, 0.019);
    oval(ctx, '#302622', 0.348, hare ? -0.304 : -0.130, 0.018, 0.017);
  }
  ctx.restore();
}
