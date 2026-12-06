import * as THREE from './assets/three.module.js';
import { START, route, bonuses, exit, TILE, isPath, markerPosition, gateGeometry, canSee } from './maze.js';
import { buildLandscape, seededRandom } from './landscape.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const markerHeight = (stop) => stop === exit ? 1.85 : 1.47;
const projectVector = V(0, 0, 0);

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

function makeShrine(scene, stop, tint, random) {
  const { x, z } = markerPosition(stop);
  const rock = new THREE.Mesh(
    new THREE.DodecahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ color: tint, roughness: 0.98, flatShading: true }),
  );
  rock.rotation.set(0.13 + random() * 0.17, random() * 2, 0.19 * (random() - 0.5));
  if (stop === exit) {
    rock.scale.set(0.53, 1.44, 0.48);
    rock.position.set(x - 1.02, 1.12, z);
    const other = rock.clone();
    other.position.x = x + 1.02;
    scene.add(other);
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(1.05, 0.15, 6, 18, Math.PI),
      new THREE.MeshStandardMaterial({ color: '#708d61', emissive: '#8cb452', emissiveIntensity: 0.32 }),
    );
    arch.position.set(x, 1.80, z);
    scene.add(arch);
    const veil = new THREE.Sprite(new THREE.SpriteMaterial({ map: lightTexture('#ddfba9dc', '#aee57e51'), color: '#e5ffbe', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    veil.position.set(x, 1.55, z - 0.13);
    veil.scale.set(2.55, 3.70, 1);
    scene.add(veil);
  } else {
    rock.scale.set(0.36, 0.92 + random() * 0.12, 0.32);
    rock.position.set(x, 0.78, z);
  }
  scene.add(rock);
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

function createWebGL(container, onAssetsLoaded) {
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
  for (const stop of route.slice(1)) makeShrine(scene, stop, '#615a3d', random);
  for (const stop of bonuses) makeShrine(scene, stop, '#635373', random);
  makeShrine(scene, exit, '#65714d', random);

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
        const portraitFov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(24)) / camera.aspect));
        camera.fov = width < height ? THREE.MathUtils.clamp(portraitFov, 75, 96) : 59;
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
      renderer.render(scene, camera);
    },
    project(x, z, stop) {
      projectVector.set(x, markerHeight(stop), z).project(camera);
      return { nx: (projectVector.x + 1) / 2, ny: (1 - projectVector.y) / 2, depth: projectVector.z < 1 };
    },
  };
}

function createCanvasFallback(container, onAssetsLoaded) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  container.appendChild(canvas);
  const hedge = new Image();
  hedge.addEventListener('load', () => onAssetsLoaded?.(), { once: true });
  hedge.src = new URL('./assets/hedge.webp', import.meta.url).href;
  const gates = route.map((stop) => gateGeometry(stop.gate));
  let current = START;
  let horizon = 0;
  let width = 0;
  let height = 0;
  let lens = 0;
  return {
    render(player, solved) {
      current = player;
      const w = Math.max(1, Math.round(container.clientWidth / 2));
      const h = Math.max(1, Math.round(container.clientHeight / 2));
      if (width !== w || height !== h) {
        width = canvas.width = w;
        height = canvas.height = h;
      }
      lens = width * 0.85;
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
    },
    project(x, z, stop) {
      const dx = x - current.x, dz = z - current.z;
      const depth = dx * Math.sin(current.yaw) - dz * Math.cos(current.yaw);
      const across = dx * Math.cos(current.yaw) + dz * Math.sin(current.yaw);
      return {
        nx: 0.5 + across / depth * lens / width,
        ny: (horizon + (1.54 - markerHeight(stop)) / depth * lens) / height,
        depth: depth > 0.05,
      };
    },
  };
}

export function makeWorld(container, onAssetsLoaded) {
  try {
    return createWebGL(container, onAssetsLoaded);
  } catch (error) {
    container.replaceChildren();
    return createCanvasFallback(container, onAssetsLoaded);
  }
}

export function visibleMarker(world, player, stop, solved, range = 6.5) {
  const target = markerPosition(stop);
  const distance = Math.hypot(target.x - player.x, target.z - player.z);
  if (distance > range || !canSee(player.x, player.z, target.x, target.z, solved)) return null;
  const view = world.project(target.x, target.z, stop);
  if (!view.depth || view.nx < 0.025 || view.nx > 0.975 || view.ny < 0.09 || view.ny > 0.91) return null;
  return { ...view, distance };
}
