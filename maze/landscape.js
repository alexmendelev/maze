import * as THREE from './assets/three.module.js';
import { SIZE, TILE, grid, isPath } from './maze.js';
import { shelterFerns } from './wildlife.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const edges = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const up = V(0, 1, 0);

export function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function repeatTexture(loader, name, anisotropy) {
  const texture = loader.load('./assets/' + name + '.webp');
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = anisotropy;
  return texture;
}

function canopyShadows() {
  const size = 256;
  const random = seededRandom(9214);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#d5d5d5';
  ctx.fillRect(0, 0, size, size);
  // Wrap the foliage silhouettes across the tile so the shadow has no seams.
  for (let i = 0; i < 52; i++) {
    const x = random() * size;
    const y = random() * size;
    const length = 12 + random() * 31;
    const shape = Array.from({ length: 18 }, () => ({
      x: (random() - 0.5) * length * 1.65,
      y: (random() - 0.5) * length,
      w: 2.5 + random() * 9,
      h: 1.5 + random() * 4,
      angle: random() * Math.PI,
    }));
    for (const shiftX of [-size, 0, size]) for (const shiftY of [-size, 0, size]) {
      const cx = x + shiftX, cy = y + shiftY;
      if (cx < -length || cy < -length || cx > size + length || cy > size + length) continue;
      const shadow = ctx.createRadialGradient(cx, cy, 0, cx, cy, length * 0.63);
      shadow.addColorStop(0, '#222222d0');
      shadow.addColorStop(1, '#22222200');
      ctx.fillStyle = shadow;
      ctx.fillRect(cx - length, cy - length, length * 2, length * 2);
      ctx.fillStyle = '#24242486';
      for (const leaf of shape) {
        ctx.beginPath();
        ctx.ellipse(cx + leaf.x, cy + leaf.y, leaf.w, leaf.h, leaf.angle, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
}

function trailMask() {
  const pixels = 32;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE * pixels;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#fff';
  ctx.filter = 'blur(3px)';
  ctx.beginPath();
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    if (!isPath(x, z)) continue;
    const west = isPath(x - 1, z) ? 0 : 5;
    const east = isPath(x + 1, z) ? 0 : 5;
    const north = isPath(x, z - 1) ? 0 : 5;
    const south = isPath(x, z + 1) ? 0 : 5;
    ctx.rect(x * pixels + west, z * pixels + north, pixels - west - east, pixels - north - south);
  }
  ctx.fill();
  return new THREE.CanvasTexture(canvas);
}

function forestMaterial(material, shadows, options = {}) {
  const { ground, wind } = options;
  material.customProgramCacheKey = () => ground ? 'forest-floor' : wind ? 'forest-breeze' : 'forest-shade';
  material.onBeforeCompile = shader => {
    shader.uniforms.forestShadows = { value: shadows };
    shader.vertexShader = 'varying vec3 vForestPosition;\n' + shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
       vec4 forestPosition = vec4(transformed, 1.0);
       #ifdef USE_INSTANCING
         forestPosition = instanceMatrix * forestPosition;
       #endif
       vForestPosition = (modelMatrix * forestPosition).xyz;`,
    );
    if (wind) {
      shader.uniforms.forestTime = wind;
      shader.vertexShader = 'uniform float forestTime;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec3 base = instanceMatrix[3].xyz;
         float gust = sin(forestTime * 1.40 + base.x * 0.39 + base.z * 0.31);
         float tremor = sin(forestTime * 2.60 + base.z * 0.66);
         float tip = position.y * position.y;
         transformed.x += (gust * 0.090 + tremor * 0.024) * tip;
         transformed.z += gust * 0.054 * tip;`,
      );
    }
    let mapFragment = '#include <map_fragment>';
    if (ground) {
      shader.uniforms.mossMap = { value: ground.moss };
      shader.uniforms.trailMask = { value: ground.mask };
      shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vBumpMapUv *= 27.0;');
      shader.fragmentShader = 'uniform sampler2D mossMap;\nuniform sampler2D trailMask;\n' + shader.fragmentShader;
      mapFragment = `
        vec2 floorUV = vMapUv * 27.0;
        vec3 soil = texture2D(map, floorUV).rgb;
        vec3 moss = texture2D(mossMap, floorUV * 0.91).rgb;
        float track = texture2D(trailMask, vMapUv).r;
        float breakup = sin(floorUV.x * 15.0 + sin(floorUV.y * 10.0)) *
          sin(floorUV.y * 11.0 + sin(floorUV.x * 9.0));
        diffuseColor.rgb *= mix(moss, soil, smoothstep(0.13, 0.87, track + breakup * 0.16));`;
    }
    shader.fragmentShader = 'varying vec3 vForestPosition;\nuniform sampler2D forestShadows;\n'
      + shader.fragmentShader.replace('#include <map_fragment>', `${mapFragment}
        vec2 sunUV = (vForestPosition.xz + vForestPosition.y * vec2(0.72, 0.61)) * 0.117;
        float sunlight = smoothstep(0.14, 0.80, texture2D(forestShadows, sunUV).r);
        vec3 shade = mix(vec3(0.56, 0.66, 0.59), vec3(1.20, 1.04, 0.85), sunlight);
        diffuseColor.rgb *= shade;`);
  };
  return material;
}

function batches(scene, geometry, material, items) {
  // Group instances by region so the camera can skip parts of the maze it cannot see.
  const regions = new Map();
  for (const item of items) {
    const { x, z } = item.position;
    const key = Math.floor(x / (TILE * 5)) + ':' + Math.floor(z / (TILE * 5));
    if (!regions.has(key)) regions.set(key, []);
    regions.get(key).push(item);
  }
  const transform = new THREE.Object3D();
  const identity = new THREE.Quaternion();
  for (const region of regions.values()) {
    const mesh = new THREE.InstancedMesh(geometry, material, region.length);
    for (const [index, { position, scale, rotation, color }] of region.entries()) {
      transform.position.copy(position);
      transform.scale.copy(scale);
      transform.quaternion.copy(rotation || identity);
      transform.updateMatrix();
      mesh.setMatrixAt(index, transform.matrix);
      if (color) mesh.setColorAt(index, color);
    }
    mesh.computeBoundingSphere();
    scene.add(mesh);
  }
}

function rotationY(angle) {
  return new THREE.Quaternion().setFromAxisAngle(up, angle);
}

function branch(strokes, a, b, width, color) {
  const direction = b.clone().sub(a);
  const rotation = new THREE.Quaternion().setFromUnitVectors(up, direction.clone().normalize());
  strokes.push({ position: a.clone().lerp(b, 0.5), scale: V(width, direction.length() * 1.08, width), rotation, color });
}

function hedgeGeometry() {
  const geometry = new THREE.BoxGeometry(1, 1, 1, 8, 7, 8);
  const points = geometry.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i), y = points.getY(i), z = points.getZ(i);
    const rim = Math.max(0, y - 0.31);
    const ripples = Math.sin(37 * x + 13 * y) * Math.cos(31 * z - 22 * y);
    const wave = Math.sin(16 * x + 11 * z) * Math.cos(19 * y + 19 * z);
    const width = 1 - rim * 0.22 + wave * 0.022 + ripples * 0.013;
    const crest = Math.min(y + 0.50, 1) * (wave * 0.020 + ripples * 0.012);
    points.setXYZ(i, width * x, y + crest, width * z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function plantGeometry() {
  const geometry = new THREE.PlaneGeometry(1, 1, 1, 3).translate(0, 0.5, 0);
  const positions = geometry.attributes.position;
  const normals = geometry.attributes.normal;
  for (let i = 0; i < positions.count; i++) {
    const y = positions.getY(i);
    positions.setZ(i, y * y * 0.12);
    normals.setXYZ(i, 0, 0.52, 0.85);
  }
  return geometry;
}

function makeFloor(scene, soil, moss, shadows) {
  const side = SIZE * TILE;
  const material = forestMaterial(new THREE.MeshStandardMaterial({
    map: soil, bumpMap: soil, bumpScale: 0.025, roughness: 0.99, color: '#fff1df',
  }), shadows, { ground: { moss, mask: trailMask() } });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(side, side).rotateX(-Math.PI / 2), material);
  mesh.position.set(side / 2, -0.018, side / 2);
  scene.add(mesh);
}

function addTree(branches, crowns, cx, cz, random, choose, leaves, bark) {
  const height = 4.9 + random() * 3.8;
  const root = V(cx + random() - 0.5, -0.10, cz + random() - 0.5);
  const trunk = root.clone().add(V(random() * 1.0 - 0.50, height * 0.36, random() - 0.50));
  const shoulder = trunk.clone().add(V(random() * 1.15 - 0.60, height * 0.24, random() - 0.50));
  const tip = shoulder.clone().add(V(random() * 1.85 - 0.90, height * 0.27, random() * 1.40 - 0.70));
  const radius = 0.29 + random() * 0.38;
  branch(branches, root, trunk, radius, choose(bark));
  branch(branches, trunk, shoulder, radius * 0.73, choose(bark));
  branch(branches, shoulder, tip, radius * 0.47, choose(bark));
  for (let i = 0; i < 7; i++) {
    const angle = (i + random() * 0.4) * Math.PI * 2 / 7;
    const direction = V(Math.cos(angle), 0, Math.sin(angle));
    const fork = trunk.clone().lerp(shoulder, 0.36 + random() * 0.62);
    const elbow = fork.clone().addScaledVector(direction, 1.1 + random() * 1.20).add(V(0, 0.6 + random() * 1.34, 0));
    const end = elbow.clone().addScaledVector(direction, 0.65 + random() * 1.84).add(V(0, 0.65 + random(), 0));
    branch(branches, fork, elbow, radius * (0.28 + random() * 0.15), choose(bark));
    branch(branches, elbow, end, radius * 0.19, choose(bark));
    for (let n = 0; n < 6; n++) {
      const pos = end.clone().add(V((random() - 0.5) * 2.6, (random() - 0.20) * 1.3, (random() - 0.5) * 2.6));
      crowns.push({
        position: pos, scale: V(0.63 + random() * 1.08, 0.44 + random() * 0.63, 0.71 + random() * 1.10),
        rotation: rotationY(random() * Math.PI * 2), color: choose(leaves),
      });
    }
  }
}

export function buildLandscape(scene, onLoaded, anisotropy) {
  const random = seededRandom(181);
  const manager = new THREE.LoadingManager(onLoaded);
  const loader = new THREE.TextureLoader(manager);
  const hedge = repeatTexture(loader, 'hedge', anisotropy);
  const soil = repeatTexture(loader, 'soil', anisotropy);
  const moss = repeatTexture(loader, 'moss', anisotropy);
  const bark = repeatTexture(loader, 'bark', anisotropy);
  const shadows = canopyShadows();
  const wind = { value: 0 };

  makeFloor(scene, soil, moss, shadows);
  const wallMaterial = forestMaterial(new THREE.MeshStandardMaterial({
    map: hedge, bumpMap: hedge, bumpScale: 0.041, roughness: 0.72, color: '#edf7df',
  }), shadows);
  const crownMaterial = forestMaterial(new THREE.MeshStandardMaterial({
    map: hedge, roughness: 0.86, color: '#d7e2b4',
  }), shadows);
  const barkMaterial = forestMaterial(new THREE.MeshStandardMaterial({
    map: bark, bumpMap: bark, bumpScale: 0.063, roughness: 0.98,
  }), shadows);
  const stoneMaterial = forestMaterial(new THREE.MeshStandardMaterial({
    map: moss, bumpMap: moss, bumpScale: 0.026, roughness: 0.94, color: '#c8c4a3',
  }), shadows);
  const leafMaterial = forestMaterial(new THREE.MeshStandardMaterial({
    color: '#ffffff', roughness: 0.88, side: THREE.DoubleSide,
  }), shadows);

  const walls = [], twigs = [], foliage = [], stones = [], litter = [], branches = [], crowns = [];
  const species = [
    { file: 'fern', ratio: 1.3, low: 0.32, high: 0.77, items: [] },
    { file: 'foxglove', ratio: 0.68, low: 0.54, high: 1.11, items: [] },
    { file: 'daisies', ratio: 1.30, low: 0.24, high: 0.57, items: [] },
    { file: 'grass', ratio: 1.48, low: 0.14, high: 0.46, items: [] },
  ];
  const colors = ['#eff4dc', '#e3ead1', '#e1e8c7', '#f4f7dd', '#d5e2bc'].map(color => new THREE.Color(color));
  const leaves = ['#c6e6a7', '#cde3a2', '#daebad', '#e4f3c2', '#dbe5b1', '#aed5a6'].map(color => new THREE.Color(color));
  const barkTints = ['#fff3dd', '#ece0c3', '#f3edda', '#e5d1b4'].map(color => new THREE.Color(color));
  const autumn = ['#a96530', '#9b7a47', '#80743e', '#9f6335', '#b3834b', '#c19355'].map(color => new THREE.Color(color));
  const choose = values => values[Math.floor(random() * values.length)];

  function plant(kind, x, z, size = 1) {
    const h = (kind.low + random() * (kind.high - kind.low)) * size;
    const w = h * kind.ratio * (0.86 + random() * 0.32);
    const angle = random() * Math.PI;
    const tint = choose(colors);
    for (let n = 0; n < 2; n++) {
      kind.items.push({
        position: V(x, -0.027, z), scale: V(w, h, w),
        rotation: rotationY(angle + n * Math.PI / 2), color: tint,
      });
    }
  }

  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    const cx = (x + 0.5) * TILE, cz = (z + 0.5) * TILE;
    if (grid[z][x]) {
      for (const [dx, dz] of edges) {
        if (isPath(x + dx, z + dz)) continue;
        const flowerPatch = random();
        for (let i = 0; i < 11; i++) {
          const along = -1.49 + i * 0.30 + (random() - 0.5) * 0.37;
          const side = TILE / 2 - 0.13 - random() * 0.49;
          const px = cx + dx * side + dz * along;
          const pz = cz + dz * side + dx * along;
          const pick = random();
          const kind = pick < 0.25 ? species[0] : pick < 0.49 ? species[flowerPatch < 0.49 ? 1 : 2] : species[3];
          plant(kind, px, pz, 0.87 + random() * 0.29);
          if (i % 3 === 0) {
            const forward = 0.20 + random() * 0.24;
            plant(species[random() < 0.62 ? 3 : 2], px - dx * forward, pz - dz * forward, 0.68 + random() * 0.20);
          }
          if (random() < 0.12) {
            const scale = 0.085 + random() * 0.18;
            stones.push({ position: V(px, scale * 0.24, pz), scale: V(scale, scale * 0.61, scale * 0.87), rotation: rotationY(random() * 6.3), color: choose(colors) });
          }
        }
      }
      for (let i = 0; i < 19; i++) {
        const px = cx + (random() - 0.5) * TILE * 0.97;
        const pz = cz + (random() - 0.5) * TILE * 0.97;
        const scale = 0.029 + random() * 0.097;
        if (i < 8) {
          stones.push({ position: V(px, scale * 0.16, pz), scale: V(scale, scale * 0.35, scale * 0.69), rotation: rotationY(random() * 6.3), color: choose(colors) });
        } else {
          litter.push({ position: V(px, 0.008, pz), scale: V(scale, scale * 0.45, scale * 0.62), rotation: rotationY(random() * 6.3), color: choose(autumn) });
          if (i % 6 === 0) {
            branch(twigs, V(px, 0.005, pz), V(px + random() * 0.17, 0.032, pz - 0.1 - random() * 0.12), 0.011, choose(barkTints));
          }
        }
      }
      continue;
    }

    if (edges.some(([dx, dz]) => isPath(x + dx, z + dz))) {
      const height = 2.27 + random() * 0.31;
      walls.push({ position: V(cx, height * 0.5, cz), scale: V(TILE * 1.024, height, TILE * 1.024), rotation: rotationY(Math.floor(random() * 4) * Math.PI / 2), color: choose(colors) });
      for (const [dx, dz] of edges) {
        if (!isPath(x + dx, z + dz)) continue;
        for (let i = 0; i < 20; i++) {
          const along = -1.57 + (i % 10) * 0.35 + (random() - 0.5) * 0.25;
          const depth = TILE / 2 - (0.06 + random() * 0.09);
          const y = i < 10 ? height - random() * 0.16 : 0.48 + random() * (height * 0.79);
          foliage.push({
            position: V(cx + dx * depth + dz * along, y, cz + dz * depth + dx * along),
            scale: V(0.08 + random() * 0.15, 0.095 + random() * 0.15, 0.08 + random() * 0.15),
            rotation: rotationY(random() * Math.PI * 2), color: choose(leaves),
          });
        }
      }
    }
    if (random() < 0.135 || (z >= 11 && z <= 14 && (x === 6 || x === 10))) {
      addTree(branches, crowns, cx, cz, random, choose, leaves, barkTints);
    }
  }

  const leafShape = new THREE.BufferGeometry();
  leafShape.setAttribute('position', new THREE.Float32BufferAttribute([
    -1, 0, 0, -0.31, 0, 0.48, 0.54, 0, 0.48, 1, 0, 0, 0.24, 0, -0.46, -0.48, 0, -0.37, 0, 0.14, 0,
  ], 3));
  leafShape.setIndex([0, 6, 1, 1, 6, 2, 2, 6, 3, 3, 6, 4, 4, 6, 5, 5, 6, 0]);
  leafShape.computeVertexNormals();

  const leafClusters = new THREE.IcosahedronGeometry(1, 1);
  const uv = leafClusters.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.32 + uv.getX(i) * 0.28, 0.31 + uv.getY(i) * 0.31);
  const trunk = new THREE.CylinderGeometry(0.72, 1, 1, 10, 3);
  batches(scene, hedgeGeometry(), wallMaterial, walls);
  batches(scene, leafClusters, crownMaterial, foliage);
  batches(scene, new THREE.IcosahedronGeometry(1, 1), crownMaterial, crowns);
  batches(scene, trunk, barkMaterial, branches);
  batches(scene, new THREE.CylinderGeometry(0.58, 1, 1, 5), barkMaterial, twigs);
  batches(scene, new THREE.IcosahedronGeometry(1, 0), stoneMaterial, stones);
  batches(scene, leafShape, leafMaterial, litter);

  const plantMesh = plantGeometry();
  for (const { x, z, height, width } of shelterFerns) {
    const angle = random() * Math.PI;
    const tint = choose(colors);
    for (const spread of [0, Math.PI / 2]) {
      species[0].items.push({
        position: V(x, -0.027, z), scale: V(width, height, width),
        rotation: rotationY(angle + spread), color: tint,
      });
    }
  }
  for (const kind of species) {
    const map = repeatTexture(loader, kind.file, anisotropy);
    map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
    const material = forestMaterial(new THREE.MeshStandardMaterial({
      map, side: THREE.DoubleSide, alphaTest: 0.34, alphaToCoverage: true,
      color: '#f3f9e0', emissive: '#27341b', emissiveIntensity: 0.20, roughness: 0.90,
    }), shadows, { wind });
    batches(scene, plantMesh, material, kind.items);
  }

  return wind;
}
