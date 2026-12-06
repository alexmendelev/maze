import * as THREE from './assets/three.module.js';
import { START, route, bonuses, exit, episodeEntrances, TILE, isPath, markerPosition, gateGeometry, canSee } from './maze.js';
import { buildLandscape, seededRandom } from './landscape.js';
import { makeWildlife, shelterFerns } from './wildlife.js';
import { drawWildlife2D, makeWildlifeModels, woodlandAtlas } from './wildlife-art.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const markerHeight = (stop) => stop.height ?? (stop === exit ? 1.85 : 0.46);
const projectVector = V(0, 0, 0);
const riddleStones = [...route, ...bonuses];
const stoneWidth = 0.78;
const stoneHeight = 0.44;
const stoneDepth = 0.62;

function fieldOfView(aspect) {
  if (aspect >= 1) return 59;
  const portraitFov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(24)) / aspect));
  return THREE.MathUtils.clamp(portraitFov, 75, 96);
}

function texture(draw, size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  draw(ctx, size);
  const result = new THREE.CanvasTexture(canvas);
  result.colorSpace = THREE.SRGBColorSpace;
  result.wrapS = result.wrapT = THREE.RepeatWrapping;
  result.anisotropy = 4;
  return result;
}

function lightTexture(inner, outer) {
  return texture((ctx, size) => {
    const color = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    color.addColorStop(0, inner);
    color.addColorStop(0.25, outer);
    color.addColorStop(1, '#ffffff00');
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, size, size);
  }, 64);
}

function contactShadowGradient(ctx, center, radius) {
  const gradient = ctx.createRadialGradient(center, center, 0, center, center, radius);
  gradient.addColorStop(0, '#140e09c7');
  gradient.addColorStop(0.42, '#140e0985');
  gradient.addColorStop(0.75, '#140e092b');
  gradient.addColorStop(1, '#140e0900');
  return gradient;
}

function makeStoneShadow() {
  const map = texture((ctx, size) => {
    ctx.fillStyle = contactShadowGradient(ctx, size / 2, size / 2);
    ctx.fillRect(0, 0, size, size);
  }, 64);
  return new THREE.Mesh(
    new THREE.PlaneGeometry(stoneWidth * 1.32, stoneDepth * 1.42).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }),
  );
}

function makeGate(scene, stop) {
  const { x, z, acrossX } = gateGeometry(stop.gate);
  const gate = new THREE.Group();
  gate.position.set(x, 0, z);
  if (!acrossX) gate.rotation.y = Math.PI / 2;
  const dark = new THREE.MeshStandardMaterial({ color: '#61543b', roughness: 0.74, metalness: 0.22 });
  const gold = new THREE.MeshStandardMaterial({ color: '#e1ad54', roughness: 0.46, metalness: 0.45, emissive: '#aa6016', emissiveIntensity: 0.28 });
  function bar(width, height, depth, x, y, material) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, y, 0);
    gate.add(mesh);
    return mesh;
  }
  for (let i = -5; i <= 5; i++) {
    const height = 2.18 + 0.48 * (1 - Math.abs(i) / 5);
    bar(i % 5 ? 0.052 : 0.14, height, 0.11, i * 0.315, height / 2, dark);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.094, 0.20, 4), gold);
    tip.position.set(i * 0.315, height + 0.10, 0);
    gate.add(tip);
  }
  bar(TILE - 0.12, 0.11, 0.14, 0, 0.30, dark);
  bar(TILE - 0.12, 0.10, 0.13, 0, 1.83, dark);
  const emblem = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.031, 7, 4), gold);
  emblem.position.set(0, 1.31, 0);
  gate.add(emblem);
  scene.add(gate);
  return gate;
}

function makeRiddleStone(scene, stop, material, shadowTemplate, random) {
  const { x, z } = markerPosition(stop);
  const geometry = new THREE.SphereGeometry(1, 24, 16);
  const positions = geometry.attributes.position;
  const colors = [];
  const stone = new THREE.Color('#69685c');
  const moss = new THREE.Color('#585e35');
  const shade = new THREE.Color();
  const phase = random() * Math.PI * 2;
  for (let index = 0; index < positions.count; index++) {
    const px = positions.getX(index), py = positions.getY(index), pz = positions.getZ(index);
    const shape = 1 + 0.12 * Math.sin(px * 4 + pz * 2 + phase)
      + 0.075 * Math.sin(py * 5 - pz * 4 + phase);
    const texture = Math.sin(px * 11 + py * 5 + phase) * Math.sin(pz * 10 - py * 6);
    positions.setXYZ(index,
      (px * shape + py * 0.13) * stoneWidth / 2,
      (py * shape + 0.51) * stoneHeight * 0.58,
      (pz * shape + px * 0.12) * stoneDepth / 2);
    const coverage = THREE.MathUtils.clamp(0.22 + py * 0.24 + texture * 0.38, 0, 0.85);
    shade.copy(stone).lerp(moss, coverage).multiplyScalar(0.97 + texture * 0.16);
    colors.push(shade.r, shade.g, shade.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const rock = new THREE.Mesh(geometry, material);
  rock.rotation.y = phase;
  rock.position.set(x, 0, z);
  const shadow = shadowTemplate.clone();
  shadow.rotation.y = phase;
  // Keep the shadow just above the trail plane at y = -0.018.
  shadow.position.set(x + 0.045, -0.010, z + 0.035);
  scene.add(shadow, rock);
}

function makeExit(scene) {
  const { x, z } = markerPosition(exit);
  const rock = new THREE.Mesh(
    new THREE.DodecahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ color: '#65714d', roughness: 0.98, flatShading: true }),
  );
  rock.rotation.set(0.19, 1.28, -0.04);
  rock.scale.set(0.53, 1.44, 0.48);
  rock.position.set(x - 1.02, 1.12, z);
  const other = rock.clone();
  other.position.x = x + 1.02;
  const arch = new THREE.Mesh(
    new THREE.TorusGeometry(1.05, 0.15, 6, 18, Math.PI),
    new THREE.MeshStandardMaterial({ color: '#708d61', emissive: '#8cb452', emissiveIntensity: 0.32 }),
  );
  arch.position.set(x, 1.80, z);
  const veil = new THREE.Sprite(new THREE.SpriteMaterial({ map: lightTexture('#ddfba9dc', '#aee57e51'), color: '#e5ffbe', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  veil.position.set(x, 1.55, z - 0.13);
  veil.scale.set(2.55, 3.70, 1);
  scene.add(rock, other, arch, veil);
}

function makeEpisodeArch(scene, entrance) {
  const { x, z } = markerPosition(entrance);
  const material = new THREE.MeshStandardMaterial({
    color: entrance.color, roughness: 0.82, emissive: entrance.color, emissiveIntensity: 0.24,
  });
  const arch = new THREE.Mesh(new THREE.TorusGeometry(0.60, 0.087, 7, 24, Math.PI), material);
  arch.position.set(x, 1.03, z);
  scene.add(arch);
  const pillar = new THREE.CylinderGeometry(0.094, 0.14, 1.06, 7);
  for (const offset of [-0.60, 0.60]) {
    const post = new THREE.Mesh(pillar, material);
    post.position.set(x + offset, 0.51, z);
    scene.add(post);
  }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: lightTexture('#ffffffad', '#ffffff66'), color: entrance.color,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  glow.position.set(x, 1.02, z + 0.03);
  glow.scale.set(1.24, 1.94, 1);
  scene.add(glow);
}

function addSky(scene) {
  const size = 512;
  const sky = texture((ctx) => {
    const field = ctx.createLinearGradient(0, 0, 0, size);
    field.addColorStop(0, '#334d48');
    field.addColorStop(0.32, '#748d75');
    field.addColorStop(0.52, '#c0ba87');
    field.addColorStop(0.66, '#b6ad7a');
    field.addColorStop(1, '#5c6248');
    ctx.fillStyle = field;
    ctx.fillRect(0, 0, size, size);
    const sun = ctx.createRadialGradient(size * 0.29, size * 0.44, 0, size * 0.29, size * 0.44, size * 0.17);
    sun.addColorStop(0, '#fff6bd');
    sun.addColorStop(0.05, '#fff6bd');
    sun.addColorStop(0.17, '#f9dc8ac9');
    sun.addColorStop(1, '#ffdf8b00');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, size, size);
  }, size);
  sky.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = sky;
}

function createWebGL(container, onAssetsLoaded, wildlife, animalAtlas) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(1.4, window.devicePixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.19;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  addSky(scene);
  scene.fog = new THREE.FogExp2('#a6ac83', 0.037);
  scene.add(new THREE.HemisphereLight('#f1f5e1', '#807760', 2.0));
  const sunlight = new THREE.DirectionalLight('#ffe2a8', 2.22);
  sunlight.position.set(-9, 14, -7);
  scene.add(sunlight);
  const cool = new THREE.DirectionalLight('#a2bfc4', 0.32);
  cool.position.set(6, 7, 9);
  scene.add(cool);

  const camera = new THREE.PerspectiveCamera(63, 1, 0.035, 100);
  camera.rotation.order = 'YXZ';
  const breeze = buildLandscape(scene, onAssetsLoaded, Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  const gates = route.map(stop => makeGate(scene, stop));
  const random = seededRandom(33);
  const stoneMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.98 });
  const stoneShadow = makeStoneShadow();
  for (const stop of riddleStones) makeRiddleStone(scene, stop, stoneMaterial, stoneShadow, random);
  makeExit(scene);
  for (const entrance of episodeEntrances) makeEpisodeArch(scene, entrance);
  const drawWildlife = makeWildlifeModels(scene, stoneShadow, animalAtlas);

  let width = 0, height = 0;
  const gateMotion = [];
  const loweringTime = 640;
  return {
    animated: true,
    render(player, solved, time, animate) {
      breeze.value = animate ? time / 1000 : 0;
      if (width !== container.clientWidth || height !== container.clientHeight) {
        width = container.clientWidth;
        height = container.clientHeight;
        camera.aspect = width / Math.max(height, 1);
        camera.fov = fieldOfView(camera.aspect);
        camera.updateProjectionMatrix();
        renderer.setSize(width, height, false);
      }
      camera.position.set(player.x, 1.54 + Math.sin(time / 1000 * 9.6) * player.stride, player.z);
      camera.rotation.set(player.pitch, -player.yaw, Math.sin(time / 1000 * 4.8) * player.stride * 0.062);
      for (let index = 0; index < gates.length; index++) {
        const gate = gates[index];
        const target = solved[index] ? -3 : 0;
        if (!gateMotion[index] || !animate) {
          gateMotion[index] = { target, from: target, began: time };
        } else if (gateMotion[index].target !== target) {
          gateMotion[index] = { target, from: gate.position.y, began: time };
        }
        const { from, began } = gateMotion[index];
        const elapsed = Math.min((time - began) / loweringTime, 1);
        gate.position.y = THREE.MathUtils.lerp(from, target, 1 - (1 - elapsed) ** 3);
      }
      drawWildlife(animate ? wildlife.active : []);
      renderer.render(scene, camera);
    },
    project(x, z, stop) {
      projectVector.set(x, markerHeight(stop), z).project(camera);
      return { nx: (projectVector.x + 1) / 2, ny: (1 - projectVector.y) / 2, depth: projectVector.z < 1 };
    },
  };
}

function drawRiddleStone(ctx, x, y, scale, mirrored) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(stoneWidth * scale * mirrored, stoneHeight * scale);
  ctx.save();
  ctx.translate(0.04, 0.02);
  ctx.scale(0.64, 0.21);
  ctx.beginPath();
  ctx.ellipse(0, 0, 1, 1, 0, 0, Math.PI * 2);
  ctx.fillStyle = contactShadowGradient(ctx, 0, 1);
  ctx.fill();
  ctx.restore();
  const surface = ctx.createLinearGradient(-0.3, -0.9, 0.25, 0);
  surface.addColorStop(0, '#85866a');
  surface.addColorStop(0.4, '#6a6d51');
  surface.addColorStop(0.74, '#555343');
  surface.addColorStop(1, '#3d382e');
  ctx.beginPath();
  ctx.moveTo(-0.51, -0.13);
  ctx.bezierCurveTo(-0.47, -0.39, -0.38, -0.86, -0.16, -0.95);
  ctx.bezierCurveTo(-0.02, -1.04, 0.05, -0.83, 0.19, -0.83);
  ctx.bezierCurveTo(0.34, -0.79, 0.49, -0.42, 0.51, -0.20);
  ctx.bezierCurveTo(0.46, 0.08, -0.36, 0.12, -0.51, -0.13);
  ctx.fillStyle = surface;
  ctx.fill();
  ctx.restore();
}

function createCanvasFallback(container, onAssetsLoaded, wildlife, animalAtlas) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  container.appendChild(canvas);
  const hedge = new Image();
  hedge.addEventListener('load', () => onAssetsLoaded?.(), { once: true });
  hedge.src = new URL('./assets/hedge.webp', import.meta.url).href;
  const fernImage = new Image();
  fernImage.src = new URL('./assets/fern.webp', import.meta.url).href;
  const gates = route.map((stop) => gateGeometry(stop.gate));
  let current = START;
  let horizon = 0;
  let width = 0;
  let height = 0;
  let lens = 0;
  let wallDepth, wallTop, gateDepth, gateTop;
  function cameraSpace(x, z) {
    const dx = x - current.x, dz = z - current.z;
    const sine = Math.sin(current.yaw), cosine = Math.cos(current.yaw);
    return { depth: dx * sine - dz * cosine, across: dx * cosine + dz * sine };
  }
  return {
    render(player, solved, time, animate) {
      current = player;
      const w = Math.max(1, Math.round(container.clientWidth / 2));
      const h = Math.max(1, Math.round(container.clientHeight / 2));
      if (width !== w || height !== h) {
        width = canvas.width = w;
        height = canvas.height = h;
        wallDepth = new Float32Array(width);
        wallTop = new Float32Array(width);
        gateDepth = new Float32Array(width);
        gateTop = new Float32Array(width);
      }
      lens = height / (2 * Math.tan(THREE.MathUtils.degToRad(fieldOfView(width / height) / 2)));
      horizon = height / 2 + Math.tan(player.pitch) * lens;
      const sky = ctx.createLinearGradient(0, 0, 0, Math.max(1, horizon));
      sky.addColorStop(0, '#243e30');
      sky.addColorStop(1, '#bcc68b');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);
      const floor = ctx.createLinearGradient(0, horizon, 0, height);
      floor.addColorStop(0, '#a99060');
      floor.addColorStop(1, '#665035');
      ctx.fillStyle = floor;
      ctx.fillRect(0, horizon, width, height - horizon);
      const closedGates = gates.filter((_, index) => !solved[index]);
      const hasFlight = animate && wildlife.active.some(actor => actor.kind === 'butterfly');
      for (let column = 0; column < width; column++) {
        const angle = player.yaw + Math.atan((column - width / 2) / lens);
        const dx = Math.sin(angle), dz = -Math.cos(angle);
        const correction = Math.cos(angle - player.yaw);
        let distance = 0.08;
        let hitX = player.x + dx * distance, hitZ = player.z + dz * distance;
        let previousX = player.x;
        while (distance < 32 && isPath(Math.floor(hitX / TILE), Math.floor(hitZ / TILE))) {
          previousX = hitX;
          distance += 0.09;
          hitX = player.x + dx * distance;
          hitZ = player.z + dz * distance;
        }
        const depth = Math.max(0.05, distance * correction);
        const wallHeight = lens * 2.65 / depth;
        const base = horizon - wallHeight * 0.43;
        if (hasFlight) {
          wallDepth[column] = depth;
          wallTop[column] = base;
          gateDepth[column] = Infinity;
        }
        if (hedge.naturalWidth) {
          const along = Math.floor(hitX / TILE) !== Math.floor(previousX / TILE) ? hitZ : hitX;
          const fraction = along / TILE - Math.floor(along / TILE);
          const stripe = Math.floor(fraction * hedge.naturalWidth);
          ctx.drawImage(hedge, stripe, 0, 1, hedge.naturalHeight, column, base, 1, wallHeight);
          ctx.fillStyle = 'rgba(135,153,103,' + Math.min(0.55, depth * 0.022) + ')';
        } else {
          ctx.fillStyle = '#3d5631';
        }
        ctx.fillRect(column, base, 1, wallHeight);

        let gateDistance = distance;
        let across = 0;
        for (const gate of closedGates) {
          const intercept = gate.acrossX ? (gate.z - player.z) / dz : (gate.x - player.x) / dx;
          if (!(intercept > 0.04 && intercept < gateDistance)) continue;
          const offset = gate.acrossX ? player.x + dx * intercept - gate.x : player.z + dz * intercept - gate.z;
          if (Math.abs(offset) >= TILE / 2 - 0.045) continue;
          gateDistance = intercept;
          across = offset;
        }
        if (gateDistance === distance) continue;

        const scale = lens / Math.max(0.05, gateDistance * correction);
        const ground = horizon + 1.54 * scale;
        const bar = Math.round(across / 0.315);
        const offset = Math.abs(across - bar * 0.315);
        const top = 2.18 + 0.48 * (1 - Math.abs(bar) / 5);
        if (hasFlight && Math.abs(bar) <= 5) {
          gateDepth[column] = gateDistance * correction;
          gateTop[column] = ground - (top + 0.20) * scale;
        }
        ctx.fillStyle = '#56462f';
        ctx.fillRect(column, ground - 1.88 * scale, 1, 0.10 * scale);
        ctx.fillRect(column, ground - 0.355 * scale, 1, 0.11 * scale);
        if (Math.abs(bar) <= 5 && offset < (bar % 5 === 0 ? 0.073 : 0.035)) {
          ctx.fillStyle = '#776042';
          ctx.fillRect(column, ground - top * scale, 1, top * scale);
        }
        if (Math.abs(bar) <= 5 && offset < 0.095) {
          const tip = 0.19 * (1 - offset / 0.095) * scale;
          ctx.fillStyle = '#d9af59';
          ctx.fillRect(column, ground - top * scale - tip, 1, tip);
        }
        if (Math.abs(across) < 0.28) {
          const rise = (0.28 - Math.abs(across)) * scale;
          ctx.fillStyle = '#d9af59';
          ctx.fillRect(column, ground - 1.32 * scale - rise, 1, 0.036 * scale);
          ctx.fillRect(column, ground - 1.32 * scale + rise, 1, 0.036 * scale);
        }
      }
      const objectsInView = [];
      for (const stop of riddleStones) {
        const { x, z } = markerPosition(stop);
        const { depth, across } = cameraSpace(x, z);
        if (depth < 0.18 || depth > 13 || !canSee(player.x, player.z, x, z, solved)) continue;
        const scale = lens / depth;
        const center = width / 2 + across * scale;
        const ground = horizon + 1.54 * scale;
        if (center + scale < 0 || center - scale > width || ground - stoneHeight * scale > height) continue;
        objectsInView.push({ center, ground, scale, mirrored: Math.sign(stop.ox), depth });
      }
      if (fernImage.naturalWidth) {
        for (const fern of shelterFerns) {
          const { depth, across } = cameraSpace(fern.x, fern.z);
          if (depth < 0.28 || depth > 9) continue;
          const scale = lens / depth;
          const center = width / 2 + across * scale;
          const ground = horizon + 1.54 * scale;
          if (center + scale < 0 || center - scale > width || ground - fern.height * scale > height) continue;
          if (!canSee(player.x, player.z, fern.x, fern.z, solved)) continue;
          objectsInView.push({ fern, center, ground, scale, depth });
        }
      }
      if (animate) {
        for (const actor of wildlife.active) {
          const { x, z } = actor;
          const { depth, across } = cameraSpace(x, z);
          const flying = actor.kind === 'butterfly';
          if (depth < 0.28 || depth > 13 || (!flying && !canSee(player.x, player.z, x, z, solved))) continue;
          const scale = lens / depth;
          const center = width / 2 + across * scale;
          const ground = horizon + 1.54 * scale;
          if (center + scale < 0 || center - scale > width || ground - (actor.y + 0.65) * scale > height) continue;
          objectsInView.push({ actor, center, ground, scale, depth });
        }
      }
      objectsInView.sort((first, second) => second.depth - first.depth);
      for (const { actor, fern, center, ground, scale, mirrored, depth } of objectsInView) {
        if (fern) {
          const fernWidth = fern.width * scale;
          const fernHeight = fern.height * scale;
          ctx.drawImage(fernImage, center - fernWidth / 2, ground - fernHeight, fernWidth, fernHeight);
          continue;
        }
        if (!actor) {
          drawRiddleStone(ctx, center, ground, scale, mirrored);
          continue;
        }
        if (actor.kind === 'butterfly') {
          // Clip a distant butterfly against the top of the nearer scenery, and let it show above the hedge.
          const left = Math.max(0, Math.floor(center - 0.27 * scale));
          const right = Math.min(width, Math.ceil(center + 0.27 * scale));
          ctx.save();
          ctx.beginPath();
          for (let column = left; column < right; column++) {
            const wall = wallDepth[column] < depth ? wallTop[column] : height;
            const gate = gateDepth[column] < depth ? gateTop[column] : height;
            ctx.rect(column, 0, 1, Math.max(0, Math.min(wall, gate)));
          }
          ctx.clip();
          drawWildlife2D(ctx, actor, center, ground, scale, animalAtlas);
          ctx.restore();
        } else drawWildlife2D(ctx, actor, center, ground, scale, animalAtlas);
      }
    },
    project(x, z, stop) {
      const { depth, across } = cameraSpace(x, z);
      return {
        nx: 0.5 + across / depth * lens / width,
        ny: (horizon + (1.54 - markerHeight(stop)) / depth * lens) / height,
        depth: depth > 0.05,
      };
    },
  };
}

export function makeWorld(container, onAssetsLoaded) {
  const wildlife = makeWildlife();
  const animalAtlas = new Image();
  animalAtlas.src = woodlandAtlas;
  let world;
  try {
    world = createWebGL(container, onAssetsLoaded, wildlife, animalAtlas);
  } catch (error) {
    container.replaceChildren();
    world = createCanvasFallback(container, onAssetsLoaded, wildlife, animalAtlas);
  }
  world.updateWildlife = wildlife.update;
  return world;
}

export function visibleMarker(world, player, stop, solved, range = 6.5) {
  const target = markerPosition(stop);
  const distance = Math.hypot(target.x - player.x, target.z - player.z);
  if (distance > range || !canSee(player.x, player.z, target.x, target.z, solved)) return null;
  const view = world.project(target.x, target.z, stop);
  if (!view.depth || view.nx < 0.025 || view.nx > 0.975 || view.ny < 0.09 || view.ny > 0.91) return null;
  return { ...view, distance };
}
