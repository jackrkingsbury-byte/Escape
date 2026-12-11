/*
 * src/fn01/world.js — fn01 "What's Behind the Wall?" 3D WORLD: the Barrier Bay diorama, the wall (+ crack/fall and eye
 * variants), the land beyond under fog, Wallside Watch, sky, moods and lights. Built ONCE by sets.js (buildWorld).
 * Every animated piece exposes setters that are pure functions of their arguments (set them every frame; kit.world()
 * sets the timeline defaults in set.update before shot.update, shots override afterwards).
 *
 * Coordinates (metres = "map units", Y up). North = −Z, east = +X. The map spans x −50…50, z −70…70.
 *   MAP.WALL_X 50 (wall centre line), wall z −64…62, height 14, bay face of the slabs x 48.55, ribs protrude to 47.9.
 *   Land plains y ≈ 0.3, sea level y −0.32. Beyond the wall: flat ground y 0.2 from x 51.45 east, fog thickens from
 *   x ≈ 60 and is total by x ≈ 95. Nothing but fog, glow and a vague dark mass ever stands back there.
 *   Wallside Watch: x 40.5–47.8, z −1…13 (centre WATCH). The eye sits on the bay face at EYE (z 4, y 9.2).
 *   The falling section: z −21.5…−10.5 (SECTION). The cross-section diagram cuts at SECTION_Z (24).
 *
 * Determinism: all geometry from rng(seed); all animation from setter arguments / t. No clocks, no Math.random.
 */
import * as THREE from 'three';
import { rng, clamp, lerp, smooth, hash, noise1 } from '../lib/util.js';
import { getNoiseTex, getPBR } from '../real/textures.js';
import { RU } from '../real/materials.js';

export const MAP = {
  X0: -50, X1: 50, Z0: -70, Z1: 70,
  WALL_X: 50, WALL_Z0: -64, WALL_Z1: 62, WALL_H: 14,
  FACE_X: 48.55,          // bay face of the slabs
  RIB_X: 47.9,            // front of the bay-side ribs
  CORE: [49.0, 51.0], SLAB_D: 0.45, FOG_FACE_X: 51.45,
  SEA_Y: -0.32, LAND_Y: 0.3, BEYOND_Y: 0.2,
  SECTION: { z0: -21.5, z1: -10.5 }, SECTION_Z: 24,
  EYE: new THREE.Vector3(47.85, 9.2, 4), EYE_A: 6.2, EYE_H: 1.55,
  WATCH: new THREE.Vector3(44.5, 0.3, 6),
  BEAM: new THREE.Vector3(185, 0.2, -10),
  LAKE: [-12, -6, 9.5],
  TOWNS: [[-24, -24], [6, 30], [-30, 34]],
  BAY: new THREE.Vector3(-4, 0.4, 4),       // label point "BARRIER BAY" / "US"
};
const TAU = Math.PI * 2;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const C = (h) => new THREE.Color(h);

// ═════════════════════════════════════════════ terrain function ═══════════════════════════════════════════════════
export function coastW(z) { return -44 + 3.5 * Math.sin(z * 0.071 + 0.4) + 2.2 * Math.sin(z * 0.19 + 1.3) + 1.1 * Math.sin(z * 0.41); }
export function coastS(x) { return 61 + 2.6 * Math.sin(x * 0.083 + 0.7) + 1.6 * Math.sin(x * 0.21 + 2.1); }
export function coastN(x) { return -71.5 + 1.5 * Math.sin(x * 0.13) + 0.8 * Math.sin(x * 0.37); }
const vn = (x, z, s) => {   // smooth 2D value noise in [-1, 1] from util.noise1 (separable-ish)
  return 0.5 * (noise1(x * s + 13.1 * Math.sin(z * s * 0.7), 3) + noise1(z * s + 7.3 * Math.cos(x * s * 0.6), 5));
};
export function landDist(x, z) { return Math.min(x - coastW(z), coastS(x) - z, z - coastN(x)); }
export function heightAt(x, z) {
  const d = landDist(x, z);
  let h;
  if (d < 0) h = lerp(-0.55, -2.6, smooth(-d / 9));
  else {
    const north = z < -56;
    h = north ? lerp(-0.55, 0.35, smooth(d / 1.6)) : lerp(-0.5, MAP.LAND_Y, smooth(d / 4.8));
    h += 0.16 * vn(x, z, 0.21) * smooth(d / 6);
  }
  // north snowy ridge (runs into the wall's north end)
  const kN = smooth((-49 - z) / 13);
  if (kN > 0) h += kN * (3.6 + 2.6 * (0.5 + 0.5 * vn(x, z, 0.16)) + 1.4 * Math.max(0, Math.sin(x * 0.21 + 1.1)));
  // south-east snowy ridge (the wall's south end)
  const rSE = Math.hypot((x - 44) * 0.9, z - 55);
  const kSE = smooth((21 - rSE) / 13);
  if (kSE > 0) h += kSE * (3.2 + 3.0 * (0.5 + 0.5 * vn(x + 40, z, 0.18)));
  // low hills in the middle-west
  const rH = Math.hypot(x + 34, z + 2);
  h += 1.1 * smooth((14 - rH) / 10) * (0.6 + 0.4 * vn(x, z, 0.3));
  // lake
  const [lx, lz, lr] = MAP.LAKE;
  const rl = Math.hypot((x - lx) * 0.85, z - lz);
  if (rl < lr + 4) h = lerp(-0.75, h, smooth((rl - lr + 1.5) / 4));
  // flatten the towns, Wallside Watch and the strip along the wall
  for (const [tx, tz] of MAP.TOWNS) { const r = Math.hypot(x - tx, z - tz); if (r < 11) h = lerp(MAP.LAND_Y + 0.05, h, smooth((r - 7) / 4)); }
  if (x > 36 && z > -6 && z < 20) h = lerp(h, MAP.LAND_Y, smooth((x - 36) / 4) * smooth((20 - z) / 4) * smooth((z + 6) / 4));
  return h;
}

// ═════════════════════════════════════════════ small helpers ═════════════════════════════════════════════════════
const _mats = new Map();
function cmat(key, make) { let m = _mats.get(key); if (!m) { m = make(); _mats.set(key, m); } return m; }
function canvasTex(w, h, draw, { srgb = true, repeat = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  return t;
}
export { canvasTex };
const CLIP_V = '#include <clipping_planes_pars_vertex>';
const CLIP_F = '#include <clipping_planes_pars_fragment>';

// ═════════════════════════════════════════════ terrain + sea ═════════════════════════════════════════════════════
const FARM = ['#d9c35a', '#b8cf5c', '#8cbf55', '#e5d070', '#6cad4e', '#a5c968', '#c9b24c', '#7fb85a'];
function terrainColor(x, z, h, slope, d) {
  if (d < 0 || h < -0.15) {
    const u = smooth(-d / 7);
    return C('#40c9c4').lerp(C('#178a96'), u).lerp(C('#0c4d5a'), smooth((-d - 5) / 6));
  }
  if (h > 3.3 + 0.4 * vn(x, z, 0.5)) return C('#eef2f7').lerp(C('#cfd8e6'), clamp(slope * 0.6, 0, 0.5));
  if (slope > 0.55 || h > 2.4) return C('#7c7f87').lerp(C('#5e6169'), hash(x * 3.1 + z * 7.7) * 0.6);
  if (d < 3.6 && z > -56 && h < 0.5) return C('#ead7a2').lerp(C('#d9c38a'), hash(x * 1.3 + z * 2.1) * 0.5);
  for (const [tx, tz] of MAP.TOWNS) if (Math.hypot(x - tx, z - tz) < 7.5) return C('#a9a98a').lerp(C('#8f9a72'), hash(x + z * 3) * 0.4);
  if (x > 37 && z > -5 && z < 19) return C('#8b8f7a').lerp(C('#767b68'), hash(x * 2 + z) * 0.5);
  const farm = x > -36 && x < 38 && z > -44 && z < 50 && Math.hypot(x + 34, z + 2) > 12;
  if (farm) {
    const cx = Math.floor((x + 2.5 * Math.sin(z * 0.11)) / 8.5), cz = Math.floor((z + 2 * Math.sin(x * 0.09)) / 7.5);
    const c = C(FARM[Math.floor(hash(cx * 17.3 + cz * 5.9) * FARM.length)]);
    return c.multiplyScalar(0.93 + 0.1 * hash(cx * 3.3 + cz * 9.1));
  }
  return C('#5f9e4c').lerp(C('#4d8a44'), 0.5 + 0.5 * vn(x, z, 0.25));
}
function buildTerrain() {
  const X0 = -64, X1 = 54, Z0 = -84, Z1 = 78, S = 1.5;
  const nx = Math.round((X1 - X0) / S), nz = Math.round((Z1 - Z0) / S);
  const H = new Float32Array((nx + 1) * (nz + 1));
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    // tiny deterministic jitter breaks the grid (low-poly facets)
    const x = X0 + i * S, z = Z0 + j * S;
    H[j * (nx + 1) + i] = heightAt(x, z);
  }
  const jit = (i, j) => [(hash(i * 12.9 + j * 78.2) - 0.5) * S * 0.5, (hash(i * 39.3 + j * 11.7) - 0.5) * S * 0.5];
  const P = (i, j) => { const [dx, dz] = (i > 0 && i < nx && j > 0 && j < nz) ? jit(i, j) : [0, 0]; const x = X0 + i * S + dx, z = Z0 + j * S + dz; return [x, heightAt(x, z), z]; };
  const pts = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) pts.push(P(i, j));
  const pos = [], col = [];
  const tri = (a, b, c) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const ny = uz * vx - ux * vz, nxx = uy * vz - uz * vy, nzz = ux * vy - uy * vx;
    const slope = Math.sqrt(nxx * nxx + nzz * nzz) / Math.max(1e-6, Math.abs(ny));
    const cx = (a[0] + b[0] + c[0]) / 3, cy = (a[1] + b[1] + c[1]) / 3, cz = (a[2] + b[2] + c[2]) / 3;
    const k = terrainColor(cx, cz, cy, slope, landDist(cx, cz));
    for (const p of [a, b, c]) { pos.push(p[0], p[1], p[2]); col.push(k.r, k.g, k.b); }
  };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = pts[j * (nx + 1) + i], b = pts[j * (nx + 1) + i + 1], c = pts[(j + 1) * (nx + 1) + i], d = pts[(j + 1) * (nx + 1) + i + 1];
    if ((i + j) % 2) { tri(a, c, b); tri(b, c, d); } else { tri(a, c, d); tri(a, d, b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0, flatShading: true });
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.castShadow = true; mesh.name = 'terrain';
  return mesh;
}
function buildSea() {
  const root = new THREE.Group(); root.name = 'sea';
  const deep = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ color: '#06262e', roughness: 0.9 }));
  deep.rotation.x = -Math.PI / 2; deep.position.y = -2.7; deep.receiveShadow = true;
  // surface: transparent teal with a soft moving sheen (shader patch on a standard material for lighting + specular)
  const surfMat = new THREE.MeshStandardMaterial({ color: '#0f5a66', roughness: 0.22, metalness: 0.0, transparent: true, opacity: 0.62, depthWrite: false });
  const nt = getNoiseTex(4, 256); nt.wrapS = nt.wrapT = THREE.RepeatWrapping;
  surfMat.onBeforeCompile = (sh) => {
    sh.uniforms.tN = { value: nt }; sh.uniforms.uTime = RU.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSW;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvSW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSW; uniform sampler2D tN; uniform float uTime;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 q = vSW.xz * 0.045 + vec2(uTime * 0.006, uTime * 0.004);
          float a = texture2D(tN, q).r, b = texture2D(tN, q * 2.7 + 0.3 - uTime * 0.003).g;
          vec3 pn = normalize(vec3((a - 0.5) * 0.35 + (b - 0.5) * 0.2, 1.0, (b - 0.5) * 0.35));
          normal = normalize((viewMatrix * vec4(pn, 0.0)).xyz); }`);
  };
  surfMat.customProgramCacheKey = () => 'fn01sea';
  const surf = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800), surfMat);
  surf.rotation.x = -Math.PI / 2; surf.position.y = MAP.SEA_Y; surf.renderOrder = 1;
  root.add(deep, surf);
  return root;
}

// ═════════════════════════════════════════════ sky ═══════════════════════════════════════════════════════════════
const SKY_V = `varying vec3 vD; void main(){ vD = normalize((modelMatrix * vec4(position, 0.0)).xyz); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
const SKY_F = `precision highp float; varying vec3 vD; uniform vec3 uZen, uHor, uGlow, uCloud, uGlowDir; uniform float uGlowPow, uCloudAmt, uTime; uniform sampler2D tN;
void main(){ vec3 d = normalize(vD); float h = clamp(d.y, -0.2, 1.0);
  vec3 c = mix(uHor, uZen, pow(smoothstep(-0.02, 0.75, h), 0.7));
  float gl = pow(max(0.0, dot(d, normalize(uGlowDir))), uGlowPow); c += uGlow * gl * (1.0 - smoothstep(0.3, 1.0, h));
  vec2 q = d.xz / max(0.12, d.y + 0.18) * 0.18 + vec2(uTime * 0.002, uTime * 0.0007);
  float n = texture2D(tN, q).r * 0.65 + texture2D(tN, q * 2.3 + 0.4).g * 0.35;
  float cl = smoothstep(0.42, 0.78, n) * smoothstep(0.0, 0.25, h) * uCloudAmt;
  c = mix(c, uCloud * (0.85 + 0.3 * n), cl);
  gl_FragColor = vec4(c, 1.0); }`;
function buildSky() {
  const nt = getNoiseTex(9, 256); nt.wrapS = nt.wrapT = THREE.RepeatWrapping;
  const u = { uZen: { value: C('#3d4766') }, uHor: { value: C('#9a98b4') }, uGlow: { value: C('#b9a6c8') }, uCloud: { value: C('#7a7a96') },
    uGlowDir: { value: V3(1, 0.15, 0.3) }, uGlowPow: { value: 6 }, uCloudAmt: { value: 0.6 }, uTime: RU.uTime, tN: { value: nt } };
  const m = new THREE.ShaderMaterial({ vertexShader: SKY_V, fragmentShader: SKY_F, uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), m);
  mesh.renderOrder = -100; mesh.frustumCulled = false; mesh.name = 'sky';
  return { mesh, u };
}

// ═════════════════════════════════════════════ trees + towns + Wallside Watch ═══════════════════════════════════
function windowTex() {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    const r = rng(77);
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
      if (r() < 0.7) { g.fillStyle = r() < 0.5 ? '#ffd08a' : '#ffbb66'; g.fillRect(x * 64 + 20, y * 64 + 16, 24, 30); }
    }
  }, { repeat: true });
}
function buildTrees() {
  const r = rng(404), list = [];
  for (let k = 0; k < 2600 && list.length < 400; k++) {
    const x = lerp(-52, 47, r()), z = lerp(-70, 66, r());
    const d = landDist(x, z), h = heightAt(x, z);
    if (d < 4 || h < 0.15 || h > 4.2) continue;
    if (x > 36 && z > -7 && z < 21) continue;
    if (x > 30) continue;
    if (x > 16 && z > -14 && z < 32) continue;
    let bad = false;
    for (const [tx, tz] of MAP.TOWNS) if (Math.hypot(x - tx, z - tz) < 9) bad = true;
    const [lx, lz, lr] = MAP.LAKE; if (Math.hypot(x - lx, z - lz) < lr + 1.5) bad = true;
    const farm = x > -36 && x < 38 && z > -44 && z < 50 && Math.hypot(x + 34, z + 2) > 12;
    // forests: ridge slopes, the western hills, clumps along field edges
    const clump = vn(x, z, 0.12) > 0.15;
    if (bad || (farm && !clump && r() > 0.06)) continue;
    if (!farm && !clump && r() > 0.45) continue;
    list.push([x, h, z, 0.75 + r() * 0.6, r()]);
  }
  const g = new THREE.ConeGeometry(0.85, 2.3, 6, 1); g.translate(0, 1.15 + 0.35, 0);
  const trunk = new THREE.CylinderGeometry(0.16, 0.2, 0.5, 5); trunk.translate(0, 0.25, 0);
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, flatShading: true });
  const tm = new THREE.MeshStandardMaterial({ color: '#5a4030', roughness: 0.9 });
  const im = new THREE.InstancedMesh(g, mat, list.length), it = new THREE.InstancedMesh(trunk, tm, list.length);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V3();
  list.forEach(([x, y, z, sc, k], i) => {
    q.setFromAxisAngle(V3(0, 1, 0), k * TAU); s.set(sc, sc * (0.9 + k * 0.4), sc);
    M.compose(V3(x, y - 0.05, z), q, s); im.setMatrixAt(i, M); it.setMatrixAt(i, M);
    const c = y > 2.6 ? C('#3f6b52') : C(['#3f8a4a', '#4f9a4e', '#377a44', '#5aa350'][Math.floor(k * 4)]);
    im.setColorAt(i, c);
  });
  im.castShadow = it.castShadow = true; im.receiveShadow = true;
  const root = new THREE.Group(); root.name = 'trees'; root.add(im, it);
  return root;
}
const ROOFS = ['#d6533f', '#3f7fd6', '#2fb3a5', '#f0913a', '#c94a6e', '#e9c046', '#5b6bd6'];
function buildTowns(winTex) {
  const r = rng(909), houses = [];
  for (const [tx, tz] of MAP.TOWNS) {
    const n = 13 + Math.floor(r() * 4);
    for (let k = 0; k < n; k++) {
      const a = r() * TAU, rr = 1.5 + Math.sqrt(r()) * 5.2;
      const x = tx + Math.cos(a) * rr, z = tz + Math.sin(a) * rr;
      if (houses.some((h) => Math.hypot(h[0] - x, h[2] - z) < 2.6)) continue;
      houses.push([x, heightAt(x, z), z, Math.floor(a / (Math.PI / 2) + r() * 0.3) * Math.PI / 2 + (r() - 0.5) * 0.3, 0.85 + r() * 0.5, r()]);
    }
  }
  const body = new THREE.BoxGeometry(2.0, 1.5, 2.3); body.translate(0, 0.75, 0);
  const roof = new THREE.CylinderGeometry(1.36, 1.36, 2.5, 3, 1); roof.rotateX(Math.PI / 2); roof.rotateZ(Math.PI / 2); roof.scale(1, 0.62, 1); roof.translate(0, 1.5 + 0.4, 0);
  const bm = new THREE.MeshStandardMaterial({ color: '#efe6d6', roughness: 0.8, emissive: '#ffffff', emissiveMap: winTex, emissiveIntensity: 0 });
  const rm = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, flatShading: true });
  const ib = new THREE.InstancedMesh(body, bm, houses.length), ir = new THREE.InstancedMesh(roof, rm, houses.length);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion();
  houses.forEach(([x, y, z, yaw, s, k], i) => {
    q.setFromAxisAngle(V3(0, 1, 0), yaw); M.compose(V3(x, y - 0.05, z), q, V3(s, s * (0.9 + k * 0.5), s));
    ib.setMatrixAt(i, M); ir.setMatrixAt(i, M); ir.setColorAt(i, C(ROOFS[Math.floor(k * ROOFS.length)]));
  });
  for (const m of [ib, ir]) { m.castShadow = true; m.receiveShadow = true; }
  const root = new THREE.Group(); root.name = 'towns'; root.add(ib, ir);
  return { root, bodyMat: bm };
}
function buildWatch(winTex) {
  // 5 box buildings + 1 short watchtower pressed against the foot of the wall (halfway along the east edge)
  const root = new THREE.Group(); root.name = 'wallsideWatch';
  const stone = new THREE.MeshStandardMaterial({ color: '#b9b3a6', roughness: 0.85, emissive: '#ffffff', emissiveMap: winTex, emissiveIntensity: 1.6 });
  const roofM = new THREE.MeshStandardMaterial({ color: '#5c6470', roughness: 0.7, flatShading: true });
  const B = [[45.6, 1.0, 2.2, 3.4, 3.0, 2.6], [46.3, 0, 6.0, 2.6, 2.4, 2.8], [44.0, 0, 9.4, 3.2, 1.9, 2.6], [46.4, 0, 11.4, 2.6, 3.4, 2.0], [42.4, 0, 4.6, 2.4, 1.8, 2.2]];
  const winRep = (w, h) => { const t = winTex.clone(); t.repeat.set(Math.max(1, Math.round(w / 2.4)), Math.max(1, Math.round(h / 1.8))); t.needsUpdate = true; return t; };
  const mats = [];
  for (const [x, , z, w, h, d] of B) {
    const m = stone.clone(); m.emissiveMap = winRep(Math.max(w, d), h); mats.push(m);
    const b = new THREE.Mesh(new THREE.BoxGeometry(d, h, w), m); b.position.set(x, MAP.LAND_Y + h / 2 - 0.05, z);
    const rf = new THREE.Mesh(new THREE.CylinderGeometry(d * 0.62, d * 0.62, w + 0.1, 4, 1), roofM); rf.rotation.set(Math.PI / 2, 0, 0); rf.rotation.y = 0; rf.scale.set(1, 1, 0.45);
    rf.rotation.z = Math.PI / 4; rf.position.set(x, MAP.LAND_Y + h + 0.22, z);
    const flat = new THREE.Mesh(new THREE.BoxGeometry(d + 0.2, 0.18, w + 0.2), roofM); flat.position.set(x, MAP.LAND_Y + h + 0.05, z);
    for (const o of [b, flat]) { o.castShadow = true; o.receiveShadow = true; root.add(o); }
  }
  // watchtower: 1.6 m square shaft, 6.2 tall, a lookout box with a warm lamp
  const tw = new THREE.Mesh(new THREE.BoxGeometry(1.5, 5.4, 1.5), stone.clone()); tw.material.emissiveMap = winRep(1, 5); mats.push(tw.material);
  tw.position.set(42.6, MAP.LAND_Y + 2.7, 12.6);
  const look = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.1, 2.3), roofM); look.position.set(42.6, MAP.LAND_Y + 5.95, 12.6);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.75, 1.0, 4), roofM); cap.rotation.y = Math.PI / 4; cap.position.set(42.6, MAP.LAND_Y + 7.0, 12.6);
  const lampMat = new THREE.MeshBasicMaterial({ color: C('#ffc070').multiplyScalar(4) });
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.35, 1.9), lampMat); lamp.position.set(42.6, MAP.LAND_Y + 5.75, 12.6);
  for (const o of [tw, look, cap]) { o.castShadow = true; o.receiveShadow = true; }
  root.add(tw, look, cap, lamp);
  const light = new THREE.PointLight('#ffb870', 0, 16, 1.6); light.position.set(43.2, 3.2, 7);
  root.add(light);
  return { root, mats, light, lampMat };
}

// ═════════════════════════════════════════════ the wall ══════════════════════════════════════════════════════════
const WALL_GLOW = new THREE.Color('#ffb24a');
function buildWall() {
  const root = new THREE.Group(); root.name = 'wall';
  const { WALL_Z0: Z0, WALL_Z1: Z1, WALL_H: H, CORE, SLAB_D } = MAP;
  const S = MAP.SECTION;
  const rock = getPBR('rock');
  const nm = rock.normalMap.clone(); nm.wrapS = nm.wrapT = THREE.RepeatWrapping; nm.repeat.set(0.6, 0.6); nm.needsUpdate = true;
  const slabMat = new THREE.MeshStandardMaterial({ color: '#4a505c', roughness: 0.74, metalness: 0.05, normalMap: nm, normalScale: new THREE.Vector2(0.55, 0.55) });
  // world-space UVs so the rock detail never stretches on instanced boxes
  slabMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWW;').replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      { vec4 ww = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        ww = instanceMatrix * ww;
      #endif
        vWW = (modelMatrix * ww).xyz; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWW;')
      .replace('#include <normal_fragment_maps>', `vec2 wuv = abs(normal.x) > 0.5 ? vWW.zy : vWW.xy; vec2 wa = mat2(0.82, 0.57, -0.57, 0.82) * wuv, wb = mat2(0.62, -0.78, 0.78, 0.62) * wuv; vec3 mapN = texture2D(normalMap, wa * 0.42).xyz * 2.0 - 1.0; vec3 mapN2 = texture2D(normalMap, wb * 1.37 + 0.31).xyz * 2.0 - 1.0; mapN.xy = (mapN.xy * 0.45 + mapN2.xy * 0.35) * normalScale; normal = normalize(normal + vec3(mapN.xy * 0.5, 0.0));`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float g = fract(sin(dot(floor(vWW.yz * 2.0), vec2(12.9898, 78.233))) * 43758.5453); diffuseColor.rgb *= 0.92 + 0.12 * g;
          diffuseColor.rgb *= mix(0.78, 1.0, smoothstep(-0.5, 3.0, vWW.y)); }`);
  };
  slabMat.customProgramCacheKey = () => 'fn01slab';
  const coreMat = new THREE.MeshStandardMaterial({ color: '#16181d', roughness: 0.9 });
  const ribMat = slabMat;
  // core (split around the falling section)
  const coreA = new THREE.Mesh(new THREE.BoxGeometry(CORE[1] - CORE[0], H + 2, S.z0 - Z0), coreMat); coreA.position.set((CORE[0] + CORE[1]) / 2, H / 2 - 1, (Z0 + S.z0) / 2);
  const coreB = new THREE.Mesh(new THREE.BoxGeometry(CORE[1] - CORE[0], H + 2, Z1 - S.z1), coreMat); coreB.position.set((CORE[0] + CORE[1]) / 2, H / 2 - 1, (Z1 + S.z1) / 2);
  const coreS = new THREE.Mesh(new THREE.BoxGeometry(CORE[1] - CORE[0], 2, S.z1 - S.z0), coreMat); coreS.position.set((CORE[0] + CORE[1]) / 2, -1, (S.z0 + S.z1) / 2);
  for (const c of [coreA, coreB, coreS]) { c.castShadow = true; c.receiveShadow = true; root.add(c); }
  // slabs (bay face + fog face), ribs, footings, caps, lights
  const bays = [];
  for (let z = Z0; z < Z1 - 1e-3; z += 6) bays.push([z, Math.min(Z1, z + 6)]);
  const inSection = (za, zb) => za >= S.z0 - 0.6 && zb <= S.z1 + 0.6;
  const slabs = [];
  for (const [za, zb] of bays) {
    if (inSection(za + 0.5, zb - 0.5)) continue;
    for (let row = 0; row < 4; row++) slabs.push([za + 0.5, zb - 0.5, row]);
  }
  const slabG = new THREE.BoxGeometry(1, 1, 1);
  const r = rng(51);
  const mk = (n, mat, name) => { const m = new THREE.InstancedMesh(slabG, mat, n); m.castShadow = true; m.receiveShadow = true; m.name = name; root.add(m); return m; };
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion();
  const slabBay = mk(slabs.length, slabMat, 'slabsBay'), slabFog = mk(slabs.length, slabMat, 'slabsFog');
  slabs.forEach(([za, zb, row], i) => {
    const h = H / 4, y0 = row * h, dz = (r() - 0.5) * 0.05, dd = SLAB_D * (0.9 + r() * 0.25);
    M.compose(V3(CORE[0] - dd / 2, y0 + h / 2, (za + zb) / 2), Q, V3(dd, h - 0.1, zb - za - 0.1)); slabBay.setMatrixAt(i, M);
    M.compose(V3(CORE[1] + dd / 2, y0 + h / 2, (za + zb) / 2 + dz), Q, V3(dd, h - 0.1, zb - za - 0.1)); slabFog.setMatrixAt(i, M);
    const k = 0.9 + r() * 0.2; slabBay.setColorAt(i, C('#ffffff').multiplyScalar(k)); slabFog.setColorAt(i, C('#ffffff').multiplyScalar(k));
  });
  const ribZ = []; for (let z = Z0; z <= Z1 + 1e-3; z += 6) ribZ.push(z);
  const midRib = (S.z0 + S.z1) / 2;
  const ribsKeep = ribZ.filter((z) => Math.abs(z - midRib) > 1);
  const ribs = mk(ribsKeep.length * 2, ribMat, 'ribs'), foots = mk(ribsKeep.length * 2, ribMat, 'footings');
  ribsKeep.forEach((z, i) => {
    M.compose(V3(MAP.RIB_X + (MAP.FACE_X - MAP.RIB_X) / 2 + 0.05, H / 2 - 0.2, z), Q, V3(MAP.FACE_X - MAP.RIB_X + 0.1, H + 0.4, 1.0)); ribs.setMatrixAt(i * 2, M);
    M.compose(V3(MAP.FOG_FACE_X + 0.33, H / 2 - 0.2, z), Q, V3(0.75, H + 0.4, 1.0)); ribs.setMatrixAt(i * 2 + 1, M);
    M.compose(V3(MAP.RIB_X - 0.15, 0.5, z), Q, V3(1.5, 2.0, 1.6)); foots.setMatrixAt(i * 2, M);
    M.compose(V3(MAP.FOG_FACE_X + 0.55, 0.5, z), Q, V3(1.3, 2.0, 1.6)); foots.setMatrixAt(i * 2 + 1, M);
  });
  const capList = bays.filter(([za, zb]) => !inSection(za + 0.5, zb - 0.5));
  const caps = mk(capList.length, slabMat, 'caps');
  capList.forEach(([za, zb], i) => { M.compose(V3(50, H + 0.22, (za + zb) / 2), Q, V3(3.9, 0.44, zb - za - 0.06)); caps.setMatrixAt(i, M); });
  // amber lights along the bay-side top edge (instance colour = on/off)
  const lightZ = []; for (let z = Z0 + 1.5; z < Z1; z += 3) lightZ.push(z);
  const lampMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.22, 0.5), lampMat, lightZ.length); lamps.name = 'wallLights';
  lightZ.forEach((z, i) => { M.compose(V3(48.15, H + 0.58, z), Q, V3(1, 1, 1)); lamps.setMatrixAt(i, M); lamps.setColorAt(i, WALL_GLOW.clone().multiplyScalar(1.7)); });
  root.add(lamps);
  // lamp housings (dark) so an OFF lamp still reads as a fixture
  const housing = new THREE.InstancedMesh(new THREE.BoxGeometry(0.6, 0.22, 0.9), coreMat, lightZ.length);
  lightZ.forEach((z, i) => { M.compose(V3(48.2, H + 0.4, z), Q, V3(1, 1, 1)); housing.setMatrixAt(i, M); });
  root.add(housing);
  // glow strip along the top (L03 "the wall lights up as a bright line") — additive, off by default
  const lineMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const line = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.7, Z1 - Z0 + 0.6), lineMat); line.position.set(50, H + 0.7, (Z0 + Z1) / 2); line.renderOrder = 30;
  root.add(line);

  // ── the falling section: 4 cols × 4 rows of chunky blocks + the middle rib (2 sides × 4 pieces) + 4 cap pieces
  const pieces = [];
  const cw = (S.z1 - S.z0) / 4, rh = H / 4;
  for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
    pieces.push({ kind: 'block', c: V3((MAP.FACE_X + MAP.FOG_FACE_X) / 2, row * rh + rh / 2, S.z0 + cw * col + cw / 2), s: V3(MAP.FOG_FACE_X - MAP.FACE_X - 0.02, rh - 0.1, cw - 0.1), row, col });
  }
  for (let row = 0; row < 4; row++) {
    pieces.push({ kind: 'rib', c: V3(MAP.RIB_X + (MAP.FACE_X - MAP.RIB_X) / 2 + 0.05, row * rh + rh / 2, midRib), s: V3(MAP.FACE_X - MAP.RIB_X + 0.1, rh - 0.04, 1.0), row, col: 1.5 });
    pieces.push({ kind: 'rib', c: V3(MAP.FOG_FACE_X + 0.33, row * rh + rh / 2, midRib), s: V3(0.75, rh - 0.04, 1.0), row, col: 1.6 });
  }
  for (let col = 0; col < 4; col++) pieces.push({ kind: 'cap', c: V3(50, H + 0.22, S.z0 + cw * col + cw / 2), s: V3(3.9, 0.44, cw - 0.06), row: 4, col });
  const secMesh = new THREE.InstancedMesh(slabG, slabMat, pieces.length); secMesh.castShadow = true; secMesh.receiveShadow = true; secMesh.name = 'section';
  const pr = rng(88);
  pieces.forEach((p, i) => {
    p.release = 0.5 + 0.22 * (4 - p.row) + pr() * 0.18; p.spin = V3((pr() - 0.5) * 1.2, (pr() - 0.5) * 0.8, -0.4 - pr() * 0.9);
    p.kick = V3(0.6 + pr() * 1.2, pr() * 0.6, (pr() - 0.5) * 1.6);
    secMesh.setColorAt(i, C('#ffffff').multiplyScalar(0.9 + pr() * 0.2));
  });
  root.add(secMesh);
  const pivot = V3(MAP.FOG_FACE_X + 0.2, 0, 0);
  const _p = V3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _rel = V3();
  const G = 9.8 * 0.33;
  function setFall(T) {   // T: seconds since the section starts to tip (≤ 0 = intact). Slow, chunky.
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i];
      if (T <= 0) { M.compose(p.c, Q, p.s); secMesh.setMatrixAt(i, M); continue; }
      const tilt = (tt) => Math.min(0.42, 0.55 * tt * tt);           // whole section tips outward (east) about its base
      const tr = Math.min(T, p.release);
      const th = tilt(tr);
      _rel.copy(p.c).sub(pivot); _rel.z = 0;
      const ca = Math.cos(-th), sa = Math.sin(-th);
      _p.set(pivot.x + _rel.x * ca - _rel.y * sa, pivot.y + _rel.x * sa + _rel.y * ca, p.c.z);
      _q.setFromAxisAngle(V3(0, 0, 1), -th);
      if (T > p.release) {
        const dt = T - p.release;
        const w = 1.1 * tr;                                              // d(tilt)/dt at release
        const vx = w * _rel.y * Math.cos(th) + p.kick.x, vy = -w * _rel.y * Math.sin(th) + p.kick.y, vz = p.kick.z;
        const y0 = _p.y, half = Math.max(p.s.y, p.s.x) * 0.45;
        const disc = vy * vy + 2 * G * Math.max(0, y0 - (MAP.BEYOND_Y + half));
        const tl = (vy + Math.sqrt(disc)) / G;                           // landing time
        const d = Math.min(dt, tl);
        _p.x += vx * d; _p.y = Math.max(MAP.BEYOND_Y + half, y0 + vy * d - 0.5 * G * d * d); _p.z += vz * d;
        _e.set(p.spin.x * d, p.spin.y * d, p.spin.z * d); _q2.setFromEuler(_e); _q.premultiply(_q2);
      }
      M.compose(_p, _q, p.s); secMesh.setMatrixAt(i, M);
    }
    secMesh.instanceMatrix.needsUpdate = true;
  }
  setFall(0);

  // ── the glowing crack (ribbon, revealed by arc length); parts: 0 = section sides, 1 = section top, 2 = centre zigzag
  const crack = buildCrack();
  root.add(crack.mesh);

  // ── API
  const lampCol = WALL_GLOW.clone(), _lc = new THREE.Color();
  let lampsOn = null;
  const api = {
    root, lamps, lightZ, slabMat, setFall, crack, pieces,
    /** per-lamp brightness: fn(i, z) → 0..1 (or a number for all). Lamps inside the section go dark once it falls. */
    setLights(f, k = 5) {
      for (let i = 0; i < lightZ.length; i++) {
        const v = typeof f === 'function' ? clamp(f(i, lightZ[i]), 0, 1) : clamp(f, 0, 1);
        lamps.setColorAt(i, _lc.copy(lampCol).multiplyScalar(k * v + 0.02));
      }
      lamps.instanceColor.needsUpdate = true;
    },
    /** L03 bright line along the wall: 0..1 */
    setGlowLine(v) { lineMat.color.setRGB(2.2 * v, 1.55 * v, 0.75 * v); line.visible = v > 0.001; },
  };
  api.setGlowLine(0);
  return api;
}
const CRACK_V = `${CLIP_V}\nattribute float aS; attribute float aSide; attribute float aPart; varying float vS; varying float vSide; varying float vPart;
void main(){ vS = aS; vSide = aSide; vPart = aPart; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;\n#include <clipping_planes_vertex>\n}`;
const CRACK_F = `${CLIP_F}\nprecision highp float; varying float vS; varying float vSide; varying float vPart; uniform float uRev, uTop, uCenter, uI, uTime; uniform vec3 uColor;
void main(){\n#include <clipping_planes_fragment>\n float rev = vPart > 1.5 ? uRev * 1.6 : (uRev - 0.15) * 1.25; if (vS > rev) discard;
  float show = vPart > 1.5 ? uCenter : (vPart > 0.5 ? uTop : 1.0); if (show < 0.01) discard;
  float x = abs(vSide); float core = smoothstep(0.32, 0.0, x); float glow = pow(1.0 - x, 3.0) * 0.35;
  float tip = smoothstep(rev - 0.05, rev, vS) * 2.0; float fl = 0.85 + 0.15 * sin(uTime * 23.0 + vS * 40.0);
  gl_FragColor = vec4(uColor * (core * 7.0 + glow + tip * core) * uI * show * fl, 1.0); }`;
function buildCrack() {
  const S = MAP.SECTION, H = MAP.WALL_H, X = MAP.FACE_X - 0.04;
  const r = rng(321);
  const paths = [];
  const zig = (pts, n, amp, ax) => {   // subdivide a polyline with jagged offsets on axis ax ('y' | 'z')
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      for (let k = 1; k <= n; k++) {
        const u = k / n, p = pts[i].clone().lerp(pts[i + 1], u);
        if (k < n) p[ax] += (r() - 0.5) * 2 * amp;
        out.push(p);
      }
    }
    return out;
  };
  // part 0: left + right edges (from the base up), part 1: the top edge, part 2: a centre zigzag that zips up first
  paths.push({ part: 0, pts: zig([V3(X, 0.2, S.z0 + 0.15), V3(X, H, S.z0 + 0.1)], 14, 0.28, 'z') });
  paths.push({ part: 0, pts: zig([V3(X, 0.2, S.z1 - 0.15), V3(X, H, S.z1 - 0.1)], 14, 0.28, 'z') });
  paths.push({ part: 1, pts: zig([V3(X, H - 0.3, S.z0 + 0.1), V3(X, H - 0.25, S.z1 - 0.1)], 10, 0.3, 'y') });
  paths.push({ part: 2, pts: zig([V3(X - 0.02, 0.2, (S.z0 + S.z1) / 2 + 1.3), V3(X - 0.02, H * 0.55, (S.z0 + S.z1) / 2 - 1.1), V3(X - 0.02, H - 0.3, (S.z0 + S.z1) / 2 + 0.6)], 9, 0.55, 'z') });
  const pos = [], aS = [], aSide = [], aPart = [], idx = [];
  let base = 0;
  for (const { part, pts } of paths) {
    let L = 0; const acc = [0];
    for (let i = 1; i < pts.length; i++) { L += pts[i].distanceTo(pts[i - 1]); acc.push(L); }
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[Math.min(pts.length - 1, i + 1)], o = pts[Math.max(0, i - 1)];
      const dir = q.clone().sub(o).normalize();
      const side = V3(1, 0, 0).cross(dir).normalize();          // in the wall plane (y/z), perpendicular to the path
      const w = 0.32 * (0.6 + 0.4 * Math.sin(i * 1.7));
      for (const s of [-1, 1]) { const v = p.clone().addScaledVector(side, s * w); pos.push(v.x, v.y, v.z); aS.push(acc[i] / L); aSide.push(s); aPart.push(part); }
      if (i < pts.length - 1) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    base += pts.length * 2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(aS, 1));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(aSide, 1)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(aPart, 1)); g.setIndex(idx);
  const u = { uRev: { value: 0 }, uTop: { value: 1 }, uCenter: { value: 1 }, uI: { value: 1 }, uTime: RU.uTime, uColor: { value: C('#ffb45e') } };
  const m = new THREE.ShaderMaterial({ vertexShader: CRACK_V, fragmentShader: CRACK_F, uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, clipping: true });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 31; mesh.frustumCulled = false; mesh.name = 'crack';
  return {
    mesh, u,
    /** reveal 0..1 (zips up from the base), top/center visibility 0..1, intensity */
    set(reveal, { top = 1, center = 1, intensity = 1 } = {}) { u.uRev.value = reveal; u.uTop.value = top; u.uCenter.value = center; u.uI.value = intensity; mesh.visible = reveal > 0.001 && intensity > 0.001; },
  };
}

// ═════════════════════════════════════════════ the eye (variant c) ═══════════════════════════════════════════════
const EYE_V = `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const EYE_F = `precision highp float; varying vec2 vP; uniform float uOpen, uA, uH, uR, uI, uTime; uniform vec2 uPupil; uniform vec3 uWhite, uGlow, uPupilCol;
void main(){
  float x = vP.x, y = vP.y; float o = uOpen;
  float hx = uH * o * max(0.0, 1.0 - (x * x) / (uA * uA));
  float inside = smoothstep(0.05, -0.05, abs(y) - hx) * step(abs(x), uA);
  // distance outside the lens (approx) for the halo
  float dOut = max(abs(y) - hx, 0.0) + max(abs(x) - uA, 0.0) * 0.6;
  float halo = exp(-dOut / (0.35 + 0.5 * o)) * smoothstep(0.0, 0.12, o) * (0.55 + 0.45 * o);
  vec2 pc = vec2(uPupil.x * uA * 0.58, uPupil.y * uH * 0.55);
  float pr = uR * (0.92 + 0.08 * sin(uTime * 3.0));
  float pd = length(vec2(x, y) - pc);
  float pupil = smoothstep(pr + 0.04, pr - 0.04, pd);
  float ring = smoothstep(pr + 0.35, pr, pd) * (1.0 - pupil);
  float lid = smoothstep(0.0, 0.05, o);
  float lens = hx > 0.0 ? clamp(abs(y) / hx, 0.0, 1.0) : 1.0;
  vec3 white = uWhite * (1.0 + 0.6 * ring) * mix(1.0, 0.45, lens * lens) * mix(0.75, 1.0, 1.0 - abs(x) / uA);
  float rim = smoothstep(pr + 0.09, pr + 0.02, pd) * (1.0 - pupil);
  vec3 col = mix(white + uGlow * rim * 3.0, uPupilCol, pupil);
  float a = inside * lid;
  vec3 rgb = col * a * uI + uGlow * halo * uI * (1.0 - a);
  gl_FragColor = vec4(rgb, a); }`;
function buildEye() {
  const A = MAP.EYE_A, Hh = MAP.EYE_H;
  const u = { uOpen: { value: 0 }, uA: { value: A }, uH: { value: Hh }, uR: { value: 1.05 }, uI: { value: 1 }, uTime: RU.uTime,
    uPupil: { value: new THREE.Vector2(0, 0) }, uWhite: { value: C('#fff0c8').multiplyScalar(1.25) }, uGlow: { value: C('#ffb860').multiplyScalar(0.55) }, uPupilCol: { value: C('#0b0605') } };
  const m = new THREE.ShaderMaterial({ vertexShader: EYE_V, fragmentShader: EYE_F, uniforms: u, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, toneMapped: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(A * 2 + 8, Hh * 2 + 8, 1, 1), m);
  mesh.position.copy(MAP.EYE); mesh.rotation.y = -Math.PI / 2; mesh.renderOrder = 32; mesh.name = 'eye';
  // light the eye throws onto Wallside Watch + the ground below
  const light = new THREE.PointLight('#ffd9a0', 0, 70, 1.2); light.position.copy(MAP.EYE).add(V3(-14, -2, 0));
  // scan cone (additive) + spot light
  const coneG = new THREE.CylinderGeometry(0.4, 1, 1, 32, 1, true); coneG.translate(0, -0.5, 0); coneG.rotateX(-Math.PI / 2);   // apex at origin, opens along +Z
  const coneM = new THREE.ShaderMaterial({
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vZ; void main(){ vZ = -position.z; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `precision highp float; varying vec3 vN; varying vec3 vV; varying float vZ; uniform float uK; uniform vec3 uColor; void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); float along = smoothstep(0.0, 0.15, vZ) * (1.0 - smoothstep(0.6, 1.0, vZ)); gl_FragColor = vec4(uColor * f * along * uK, 1.0); }`,
    uniforms: { uK: { value: 0 }, uColor: { value: C('#cfe0ff').multiplyScalar(0.3) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
  const cone = new THREE.Mesh(coneG, coneM); cone.renderOrder = 33; cone.frustumCulled = false; cone.visible = false;
  const spot = new THREE.SpotLight('#dfe9ff', 0, 160, 0.16, 0.6, 1.0); spot.position.copy(MAP.EYE).add(V3(-1, 0, 0));
  const spotT = new THREE.Object3D(); spot.target = spotT;
  // glow seeping over the wall top + a pool on the ground in front: the eye reads in top-down shots too
  const topM = new THREE.MeshBasicMaterial({ map: DOT_TEX.get(), color: '#000000', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const topGlow = new THREE.Mesh(new THREE.PlaneGeometry(10, A * 2.6), topM); topGlow.rotation.x = -Math.PI / 2; topGlow.position.set(48.2, MAP.WALL_H + 0.8, MAP.EYE.z); topGlow.renderOrder = 33;
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(22, A * 3.4), topM); pool.rotation.x = -Math.PI / 2; pool.position.set(40, MAP.LAND_Y + 0.25, MAP.EYE.z); pool.renderOrder = 33;
  const root = new THREE.Group(); root.name = 'eyeRoot'; root.add(mesh, light, cone, spot, spotT, topGlow, pool);
  const _d = V3();
  return {
    root, mesh, u, light, cone, spot,
    /** open 0..1 (slit opening like an eyelid), pupil [x, y] in −1..1 (x + = toward +Z = south / screen-right from the bay), intensity */
    set(open, pupil = [0, 0], intensity = 1) {
      u.uOpen.value = clamp(open, 0, 1.2); u.uPupil.value.set(clamp(pupil[0], -1.2, 1.2), clamp(pupil[1], -1.2, 1.2)); u.uI.value = intensity;
      mesh.visible = open > 0.002 && intensity > 0.002;
      light.intensity = 9 * clamp(open, 0, 1) * intensity;
      topM.color.set('#ffcf8a').multiplyScalar(1.4 * clamp(open, 0, 1) * intensity); topGlow.visible = pool.visible = mesh.visible;
    },
    /** pale scan cone from the eye to a world target (Vector3 | [x,y,z]); k 0..1; spread = cone half-width at the target (m) */
    scan(target, k = 1, spread = 9) {
      const T = Array.isArray(target) ? V3(target[0], target[1], target[2]) : target;
      cone.visible = k > 0.002; spot.intensity = 0;
      if (!cone.visible) return;
      const P = MAP.EYE.clone().add(V3(-0.6, 0, 0));
      _d.copy(T).sub(P); const L = _d.length();
      cone.position.copy(P); cone.lookAt(T); cone.scale.set(spread, spread, L);
      coneM.uniforms.uK.value = k;
      spot.position.copy(P); spotT.position.copy(T); spot.angle = Math.atan(spread / L) * 1.1; spot.intensity = 45 * k;
    },
  };
}

// ═════════════════════════════════════════════ beyond the wall: ground, survey grid, fog, '?' glyphs ════════════
const GRID_F = `precision highp float; varying vec3 vW; uniform vec3 uColor; uniform float uK, uTime, uFade;
void main(){ vec2 p = vW.xz; float sp = 5.0; vec2 f = abs(fract(p / sp + 0.5) - 0.5) * sp;
  float line = min(f.x, f.y); float onLine = smoothstep(0.16, 0.05, line);
  vec2 g = fract(p / 0.9); float along = f.x < f.y ? g.y : g.x; float dot_ = smoothstep(0.42, 0.28, abs(along - 0.5));
  float cross_ = smoothstep(0.55, 0.2, length(f)) ;
  float fade = 1.0 - smoothstep(2.0, uFade, vW.x - 51.5); fade *= smoothstep(0.0, 1.2, vW.x - 51.6);
  float a = (onLine * dot_ * 0.8 + cross_ * 0.9) * fade * uK;
  gl_FragColor = vec4(uColor * a, a); }`;
function buildBeyond() {
  const root = new THREE.Group(); root.name = 'beyond';
  const gm = new THREE.MeshStandardMaterial({ color: '#4b495f', roughness: 0.95 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 1600, 1, 1), gm);
  ground.rotation.x = -Math.PI / 2; ground.position.set(MAP.FOG_FACE_X + 1500, MAP.BEYOND_Y, 66 - 800); ground.receiveShadow = true; ground.name = 'beyondGround';
  // a soft step/shore along its south edge so it does not end as a razor line in the sea
  const shore = new THREE.Mesh(new THREE.BoxGeometry(3000, 1.2, 3), gm); shore.position.set(MAP.FOG_FACE_X + 1500, -0.45, 66.5); shore.rotation.x = 0.35;
  const gridM = new THREE.ShaderMaterial({
    vertexShader: `${CLIP_V}\nvarying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;\n#include <clipping_planes_vertex>\n}`,
    fragmentShader: GRID_F.replace('precision highp float;', `precision highp float;\n${CLIP_F}\n`).replace('void main(){', 'void main(){\n#include <clipping_planes_fragment>\n'),
    uniforms: { uColor: { value: C('#d4ceff').multiplyScalar(1.1) }, uK: { value: 1 }, uFade: { value: 20 }, uTime: RU.uTime },
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, toneMapped: false, clipping: true });
  const grid = new THREE.Mesh(new THREE.PlaneGeometry(60, 136), gridM);
  grid.rotation.x = -Math.PI / 2; grid.position.set(MAP.FOG_FACE_X + 30, MAP.BEYOND_Y + 0.03, -2); grid.renderOrder = 5; grid.name = 'surveyGrid';
  root.add(ground, shore, grid);
  return { root, ground, grid, gridU: gridM.uniforms, bankK: { value: new THREE.Vector3(40, 0.72, 0.55) } };
}

// fog layer shader: stacked see-through planes with slowly scrolling noise
const FOG_V = `${CLIP_V}\nvarying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;\n#include <clipping_planes_vertex>\n}`;
const FOG_F = `${CLIP_F}\nprecision highp float; varying vec3 vW;
uniform sampler2D tN; uniform float uTime, uOpacity, uScale, uSeed, uVert, uThr; uniform vec3 uColor, uColor2;
uniform vec2 uStart, uHeight, uNear, uLow, uFar, uGraze; uniform vec4 uPart, uPush; uniform float uWallX, uDrift, uBright;
void main(){
#include <clipping_planes_fragment>
  vec2 p = uVert > 0.5 ? vec2(vW.z, vW.y * 1.7) : vW.xz;
  vec2 q = p * uScale + vec2(uTime * 0.010 * uDrift, uTime * 0.003 * uDrift) + uSeed;
  float n = texture2D(tN, q).r * 0.62 + texture2D(tN, q * 2.17 + vec2(0.37, 0.11) - uTime * 0.005 * uDrift).g * 0.38;
  float a = smoothstep(uThr, uThr + 0.42, n);
  float dx = vW.x - uWallX;
  a *= smoothstep(uStart.x, uStart.y, dx);
  a *= 1.0 - smoothstep(uHeight.x, uHeight.y, vW.y);
  a *= smoothstep(uLow.x, uLow.y, vW.y);
  vec3 V = normalize(cameraPosition - vW);
  vec3 N = uVert > 0.5 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  a *= smoothstep(uGraze.x, uGraze.y, abs(dot(N, V)));
  float cd = length(cameraPosition - vW);
  a *= smoothstep(uNear.x, uNear.y, cd) * (1.0 - smoothstep(uFar.x, uFar.y, cd));
  // parting (a soft hole that opens and closes) and the beam's shock push (a ring sweeping outwards)
  float dp = length(vW.xz - uPart.xy); a *= 1.0 - uPart.w * (1.0 - smoothstep(uPart.z * 0.55, uPart.z, dp));
  float dq = length(vW.xz - uPush.xy); a *= 1.0 - uPush.w * (1.0 - smoothstep(uPush.z - 40.0, uPush.z + 6.0, dq));
  a = clamp(a * uOpacity, 0.0, 1.0);
  vec3 c = mix(uColor2, uColor, smoothstep(0.2, 0.85, n));
  c *= uBright * (uVert > 0.5 ? mix(0.62, 1.15, smoothstep(max(uLow.y, 0.0), uHeight.x + 6.0, vW.y)) : 1.0);
  gl_FragColor = vec4(c * a, a);
}`;
function buildFog() {
  const root = new THREE.Group(); root.name = 'fog';
  const nt = getNoiseTex(6, 256); nt.wrapS = nt.wrapT = THREE.RepeatWrapping;
  const shared = { tN: { value: nt }, uTime: RU.uTime, uColor: { value: C('#8b86a8') }, uColor2: { value: C('#4f4b6c') },
    uPart: { value: new THREE.Vector4(80, 0, 0, 0) }, uPush: { value: new THREE.Vector4(MAP.BEAM.x, MAP.BEAM.z, 0, 0) }, uWallX: { value: MAP.WALL_X } };
  const layers = [];
  const mk = (geo, o) => {
    const u = { ...shared, uOpacity: { value: o.opacity }, uScale: { value: o.scale }, uSeed: { value: o.seed }, uVert: { value: o.vert ? 1 : 0 },
      uThr: { value: o.thr ?? 0.3 }, uStart: { value: new THREE.Vector2(o.start[0], o.start[1]) }, uHeight: { value: new THREE.Vector2(o.height[0], o.height[1]) },
      uNear: { value: new THREE.Vector2(o.near[0], o.near[1]) }, uDrift: { value: o.drift ?? 1 }, uLow: { value: new THREE.Vector2(o.low ? o.low[0] : -1000, o.low ? o.low[1] : -999) }, uFar: { value: new THREE.Vector2(o.far ? o.far[0] : 380, o.far ? o.far[1] : 720) }, uBright: { value: o.bright ?? 1 }, uGraze: { value: new THREE.Vector2(o.graze ? o.graze[0] : 0.03, o.graze ? o.graze[1] : 0.3) } };
    const m = new THREE.ShaderMaterial({ vertexShader: FOG_V, fragmentShader: FOG_F, uniforms: u, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, toneMapped: false, clipping: true });
    const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.userData.fog = o; mesh.userData.base = o.opacity;
    root.add(mesh); layers.push(mesh); return mesh;
  };
  // horizontal sheets (the fog sea seen from the wall top / from above): low, fading in a few units past the wall
  const HY = [0.9, 2.0, 3.3, 4.8, 6.4, 8.4, 11.0];
  HY.forEach((y, i) => {
    const m = mk(new THREE.PlaneGeometry(760, 520), { opacity: 0.6 - i * 0.04, scale: 0.012 + i * 0.002, seed: i * 0.37, start: [5 + i * 1.6, 20 + i * 3.5], height: [40, 60], near: [3, 14], far: [300, 650], thr: 0.24 + i * 0.03, drift: 1 + i * 0.15, bright: 0.8 + i * 0.05, graze: i >= 5 ? [0.0, 0.08] : null });
    m.rotation.x = -Math.PI / 2; m.position.set(MAP.WALL_X + 380, y, -10); m.userData.axis = 'y'; m.userData.v = y;
  });
  // vertical curtains parallel to the wall (what the fog looks like from the bay / from eye level)
  const VX = [58, 66, 76, 89, 106, 128, 158, 200, 260, 340];
  VX.forEach((x, i) => {
    const m = mk(new THREE.PlaneGeometry(900, 120), { vert: true, opacity: [0.32, 0.38, 0.45, 0.52, 0.6, 0.68, 0.75, 0.82, 0.88, 0.92][i], scale: 0.016 - i * 0.0007, seed: 1.7 + i * 0.53, start: [5, 30], height: [2 + i * 2.0, 9 + i * 4.2], near: [6, 26], far: [500, 900], thr: 0.36 - Math.min(0.2, i * 0.022), drift: 1.2, bright: 0.82 + i * 0.035 });
    m.rotation.y = -Math.PI / 2; m.position.set(x, 55, -10); m.userData.axis = 'x'; m.userData.v = x;
  });
  // the horizon wall: a soft, continuous fog bank far out that hides the ground/sky seam and melts into the sky
  const hzn = mk(new THREE.PlaneGeometry(2600, 160), { vert: true, opacity: 1, scale: 0.006, seed: 9.1, start: [5, 30], height: [16, 70], near: [6, 26], far: [1800, 2400], thr: -0.35, drift: 0.8, bright: 1.08 });
  hzn.rotation.y = -Math.PI / 2; hzn.position.set(470, 60, -10); hzn.userData.axis = 'x'; hzn.userData.v = 470;
  // the high cloud deck (the beam punches through it)
  const cloud = mk(new THREE.PlaneGeometry(1400, 1200), { opacity: 0.62, scale: 0.006, seed: 4.4, start: [8, 70], height: [999, 1000], near: [10, 40], far: [260, 520], thr: 0.32, drift: 0.6, bright: 1.05 });
  cloud.rotation.x = -Math.PI / 2; cloud.position.set(200, 70, -10); cloud.userData.axis = 'y'; cloud.userData.v = 70; cloud.material.uniforms.uColor = { value: C('#8d8aa8') };
  // mist band hugging the bay face near the top (frame 0: "its top is lost in haze") — opacity set per shot (kit.mist)
  const mist = mk(new THREE.PlaneGeometry(150, 34), { vert: true, opacity: 0, scale: 0.05, seed: 2.2, start: [-20, -19], height: [17, 27], low: [6, 13], near: [2, 9], thr: 0.12, drift: 2.5 });
  mist.rotation.y = -Math.PI / 2; mist.position.set(46.6, 17, -1); mist.userData.axis = 'x'; mist.userData.v = 46.6; layers.pop();
  // '?' glyphs drifting in the fog
  const qTex = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const grd = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2); grd.addColorStop(0, 'rgba(255,255,255,0.35)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.font = '200px "ITT Luckiest", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffffff'; g.fillText('?', w / 2, h / 2 + 14);
  });
  const r = rng(616), glyphs = [];
  for (let i = 0; i < 16; i++) {
    const m = new THREE.SpriteMaterial({ map: qTex, color: C('#e8e2ff'), transparent: true, depthWrite: false, fog: false, opacity: 0 });
    const s = new THREE.Sprite(m); s.renderOrder = 12;
    const g = { s, x: lerp(66, 230, Math.pow(r(), 0.8)), y: lerp(6, 26, r()), z: lerp(-110, 100, r()), size: lerp(5, 13, r()), ph: r(), sp: lerp(0.4, 1.0, r()) };
    s.scale.setScalar(g.size); glyphs.push(g); root.add(s);
  }
  // the hero '?' that glows through the haze above the wall top in L01
  const heroM = new THREE.SpriteMaterial({ map: qTex, color: C('#ffe9a8').multiplyScalar(2.2), transparent: true, depthWrite: false, fog: false, opacity: 0 });
  const hero = new THREE.Sprite(heroM); hero.renderOrder = 13; hero.scale.setScalar(10); hero.position.set(70, 26, 6); root.add(hero);
  // L27: a single light that switches on deep in the fog (last frames)
  const finM = new THREE.SpriteMaterial({ map: DOT_TEX.get(), color: C('#ffe2a0').multiplyScalar(5.0), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0 });
  const finalLight = new THREE.Sprite(finM); finalLight.renderOrder = 90; finalLight.scale.setScalar(3.2); finalLight.position.set(215, 7, -14); finalLight.visible = false; root.add(finalLight);
  return { root, layers, shared, glyphs, hero, qTex, mist, finalLight };
}

// ═════════════════════════════════════════════ dark mass + red lights (theory 3), beam (L17/H2) ══════════════════
function blobTex(seed) {
  return canvasTex(256, 256, (g, w, h) => {
    const r = rng(seed);
    g.clearRect(0, 0, w, h);
    for (let k = 0; k < 9; k++) {
      const x = w / 2 + (r() - 0.5) * w * 0.35, y = h / 2 + (r() - 0.5) * h * 0.35, rr = w * (0.18 + r() * 0.2);
      const grd = g.createRadialGradient(x, y, 0, x, y, rr); grd.addColorStop(0, 'rgba(255,255,255,0.55)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
    }
  });
}
function dotTex() {
  return canvasTex(64, 64, (g, w, h) => {
    const grd = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,0.8)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
  });
}
export const DOT_TEX = { get: (() => { let t = null; return () => (t || (t = dotTex())); })() };
function buildMass() {
  const root = new THREE.Group(); root.name = 'darkMass';
  const r = rng(717), blobs = [];
  for (let i = 0; i < 7; i++) {
    const m = new THREE.SpriteMaterial({ map: blobTex(30 + i), color: C('#030206'), transparent: true, depthWrite: false, fog: false, opacity: 0 });
    const s = new THREE.Sprite(m); s.renderOrder = 11;
    blobs.push({ s, off: V3((r() - 0.5) * 14, 22 + r() * 26, (r() - 0.5) * 46), size: 40 + r() * 30 }); root.add(s);
  }
  const lights = [];
  const PAIRS = [[30, -8], [40, 10], [50, -2]];
  PAIRS.forEach(([y, z], i) => {
    for (const s of [-1, 1]) {
      const m = new THREE.SpriteMaterial({ map: DOT_TEX.get(), color: C('#ff2a1a').multiplyScalar(2.4), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0 });
      const sp = new THREE.Sprite(m); sp.renderOrder = 14; sp.scale.setScalar(2.3);
      lights.push({ s: sp, pair: i, off: V3(-6, y, z + s * 1.7) }); root.add(sp);
    }
  });
  const _c = V3();
  return {
    root, blobs, lights,
    /** center: world Vector3 of the mass (x ≈ 95–120 behind the wall), alpha 0..1, red: [p0, p1, p2] brightness 0..1 per pair */
    set(center, alpha, red = [0, 0, 0], t = 0) {
      root.visible = alpha > 0.002 || red.some((v) => v > 0.002);
      for (const b of blobs) {
        _c.copy(center).add(b.off); _c.y += Math.sin(t * 0.4 + b.off.z) * 0.8;
        b.s.position.copy(_c); b.s.scale.setScalar(b.size * (1 + 0.04 * Math.sin(t * 0.3 + b.off.x))); b.s.material.opacity = alpha;
      }
      for (const l of lights) { l.s.position.copy(center).add(l.off); l.s.material.opacity = clamp(red[l.pair] ?? 0, 0, 1) * 0.9; }
    },
  };
}
const BEAM_V = `varying vec3 vN; varying vec3 vV; varying float vY; void main(){ vY = position.y; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`;
const BEAM_F = `precision highp float; varying vec3 vN; varying vec3 vV; varying float vY; uniform float uK, uH, uTime, uPow; uniform vec3 uColor;
void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), uPow); float top = 1.0 - smoothstep(uH - 6.0, uH, vY); if (vY > uH) discard;
  float base = smoothstep(0.0, 2.0, vY); float fl = 0.9 + 0.1 * sin(uTime * 31.0 + vY * 0.2);
  gl_FragColor = vec4(uColor * f * top * base * uK * fl, 1.0); }`;
function buildBeam() {
  const root = new THREE.Group(); root.name = 'beam'; root.position.copy(MAP.BEAM);
  const mkCyl = (r, pow, col) => {
    const g = new THREE.CylinderGeometry(r, r * 1.15, 420, 24, 1, true); g.translate(0, 210, 0);
    const m = new THREE.ShaderMaterial({ vertexShader: BEAM_V, fragmentShader: BEAM_F, uniforms: { uK: { value: 0 }, uH: { value: 0 }, uTime: RU.uTime, uPow: { value: pow }, uColor: { value: col } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, fog: false });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 40; return mesh;
  };
  const core = mkCyl(0.9, 3.0, C('#fff1c4').multiplyScalar(2.2)), halo = mkCyl(3.6, 1.8, C('#ffd27a').multiplyScalar(0.3));   // warm white-gold, never lilac
  const flareM = new THREE.SpriteMaterial({ map: DOT_TEX.get(), color: C('#ffd27a').multiplyScalar(3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0 });
  const flare = new THREE.Sprite(flareM); flare.renderOrder = 41; flare.position.y = 3;
  const ringM = new THREE.MeshBasicMaterial({ color: C('#ffd890').multiplyScalar(2.5), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 96, 1), ringM); ring.rotation.x = -Math.PI / 2; ring.position.y = 70; ring.renderOrder = 42;
  const light = new THREE.PointLight('#ffe2a8', 0, 260, 1.2); light.position.y = 30;
  root.add(core, halo, flare, ring, light);
  return {
    root, core, halo, flare, ring, light,
    /** point 0..1 (the spark deep in the fog), height 0..1 (beam grows from the ground up to the clouds and beyond),
     *  ring 0..1 (shock ring radius progress at the cloud deck, fades out), k overall */
    set({ point = 0, height = 0, ring: rk = 0, k = 1 } = {}) {
      root.visible = point > 0.002 || height > 0.002 || rk > 0.002;
      flare.material.opacity = clamp(point, 0, 1) * k * 0.8; flare.scale.setScalar(3 + 5 * point + 6 * height);
      const H = 420 * clamp(height, 0, 1);
      for (const m of [core, halo]) { m.material.uniforms.uK.value = k * smooth(height * 8); m.material.uniforms.uH.value = H; m.visible = height > 0.002; }
      ring.visible = rk > 0.002 && rk < 0.999; ring.scale.setScalar(10 + 260 * rk); ringM.opacity = (1 - rk) * (1 - rk) * k;
      light.intensity = (point * 120 + height * 500) * k;
    },
  };
}

// ═════════════════════════════════════════════ cage bars (H3) + bracket line (L24) ══════════════════════════════
function buildCage() {
  const root = new THREE.Group(); root.name = 'cage';
  const mat = new THREE.MeshStandardMaterial({ color: '#2c2f36', roughness: 0.38, metalness: 0.75, emissive: '#000000' });
  const bars = [];
  for (let x = -54; x <= 76; x += 10) bars.push({ a: 'z', x, len: 162, r: 0.95 });
  for (const z of [-77, 73]) bars.push({ a: 'x', z, len: 140, r: 1.25 });
  const g = new THREE.CylinderGeometry(1, 1, 1, 12, 1);
  const im = new THREE.InstancedMesh(g, mat, bars.length); im.castShadow = true; im.receiveShadow = true;
  const M = new THREE.Matrix4(), q = new THREE.Quaternion();
  const place = (y) => bars.forEach((b, i) => {
    if (b.a === 'z') { q.setFromAxisAngle(V3(1, 0, 0), Math.PI / 2); M.compose(V3(b.x, y, -2), q, V3(b.r, b.len, b.r)); }
    else { q.setFromAxisAngle(V3(0, 0, 1), Math.PI / 2); M.compose(V3(11, y + 1.2, b.z), q, V3(b.r, b.len, b.r)); }
    im.setMatrixAt(i, M);
  });
  place(20); root.add(im); root.visible = false;
  return {
    root, mat,
    /** drop: 0 = far above (hidden), 1 = slammed home at y 20 (with a bounce built in when fed a time-based u) */
    set(drop) {
      root.visible = drop > 0.001;
      if (!root.visible) return;
      const u = clamp(drop, 0, 1);
      const y = 20 + 260 * Math.pow(1 - Math.min(1, u * 1.25), 2) - (u > 0.8 ? 1.8 * Math.sin((u - 0.8) / 0.2 * Math.PI) : 0);
      place(y); im.instanceMatrix.needsUpdate = true;
    },
  };
}
const RIB_V = `varying float vS; varying float vSide; attribute float aS; attribute float aSide; void main(){ vS = aS; vSide = aSide; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const RIB_F = `precision highp float; varying float vS; varying float vSide; uniform float uP; uniform vec3 uColor; void main(){ if (vS > uP) discard; float x = abs(vSide); float c = smoothstep(0.45, 0.0, x) * 3.0 + pow(1.0 - x, 2.0) * 0.6; float tip = smoothstep(uP - 0.04, uP, vS) * 3.0; gl_FragColor = vec4(uColor * (c + tip * c), 1.0); }`;
export function ribbonGeometry(pts, width, sOf = null) {
  // flat (horizontal) ribbon along a polyline of Vector3; aS = normalised arc length (or sOf(i, accLen, L)), aSide −1..1
  let L = 0; const acc = [0];
  for (let i = 1; i < pts.length; i++) { L += pts[i].distanceTo(pts[i - 1]); acc.push(L); }
  const pos = [], aS = [], aSide = [], idx = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[Math.min(pts.length - 1, i + 1)], o = pts[Math.max(0, i - 1)];
    const dir = q.clone().sub(o); dir.y = 0; dir.normalize();
    const side = V3(-dir.z, 0, dir.x);
    for (const s of [-1, 1]) { const v = p.clone().addScaledVector(side, s * width / 2); pos.push(v.x, v.y, v.z); aS.push(sOf ? sOf(i, acc[i], L) : acc[i] / L); aSide.push(s); }
    if (i < pts.length - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(aS, 1));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(aSide, 1)); g.setIndex(idx);
  return g;
}
function buildBracket() {
  // two arms grow from the wall's ends round the outside of the map and meet in the west (a bracket closing)
  const y = 0.6, xE = 50, xW = -57, zN = -78, zS = 71, R = 12;
  const arc = (cx, cz, a0, a1, n) => { const o = []; for (let k = 0; k <= n; k++) { const a = lerp(a0, a1, k / n); o.push(V3(cx + Math.cos(a) * R, y, cz + Math.sin(a) * R)); } return o; };
  const zMid = (zN + zS) / 2;
  const armN = [V3(xE, y, MAP.WALL_Z0), V3(xE, y, zN + R), ...arc(xE - R, zN + R, 0, -Math.PI / 2, 8), V3(xW + R, y, zN), ...arc(xW + R, zN + R, -Math.PI / 2, -Math.PI, 8), V3(xW, y, zMid)];
  const armS = [V3(xE, y, MAP.WALL_Z1), V3(xE, y, zS - R), ...arc(xE - R, zS - R, 0, Math.PI / 2, 8), V3(xW + R, y, zS), ...arc(xW + R, zS - R, Math.PI / 2, Math.PI, 8), V3(xW, y, zMid)];
  const m = new THREE.ShaderMaterial({ vertexShader: RIB_V, fragmentShader: RIB_F, uniforms: { uP: { value: 0 }, uColor: { value: C('#ffcf7a').multiplyScalar(2.2) } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide });
  const root = new THREE.Group(); root.name = 'bracket';
  for (const arm of [armN, armS]) { const mesh = new THREE.Mesh(ribbonGeometry(arm, 2.4), m); mesh.renderOrder = 35; mesh.frustumCulled = false; root.add(mesh); }
  root.visible = false;
  return { root, set(p, color) { root.visible = p > 0.001; m.uniforms.uP.value = p; if (color) m.uniforms.uColor.value.set(color).multiplyScalar(2.2); } };
}

// ═════════════════════════════════════════════ cross-section diagram (L08–L10) ══════════════════════════════════
const WATER_V = `varying vec3 vW; uniform float uLevel; void main(){ vec3 p = position; p.y = mix(${MAP.BEYOND_Y.toFixed(2)}, uLevel, p.y); vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const WATER_F = `precision highp float; varying vec3 vW; uniform float uLevel, uTime, uK; uniform vec3 uBody, uDeep, uLine;
void main(){ float wave = 0.28 * sin(vW.x * 0.55 + uTime * 2.2) + 0.14 * sin(vW.x * 1.3 - uTime * 3.1);
  float top = uLevel - 0.35 + wave; if (vW.y > top) discard;
  float line = smoothstep(0.32, 0.0, top - vW.y);
  vec3 c = mix(uDeep, uBody, smoothstep(${MAP.BEYOND_Y.toFixed(2)}, uLevel, vW.y)); c = mix(c, uLine, line);
  gl_FragColor = vec4(c * uK, 1.0); }`;
function buildSection() {
  const z0 = MAP.SECTION_Z, root = new THREE.Group(); root.name = 'sectionDiagram';
  const zc = z0 - 0.05;   // profile planes right behind the clip plane: no clipped 3D geometry pokes out in front
  // terrain profile along x at z0 → earth fill down to y −6 (a school-diagram cut)
  const xs = []; for (let x = coastW(z0) - 14; x <= 48.55; x += 0.75) xs.push(x);
  const shape = new THREE.Shape();
  shape.moveTo(xs[0], -18);
  for (const x of xs) shape.lineTo(x, Math.max(-2.4, heightAt(x, z0)));
  shape.lineTo(48.55, MAP.LAND_Y); shape.lineTo(48.55, -18); shape.lineTo(xs[0], -18);
  const strata = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#8a6646'; g.fillRect(0, 0, w, h);
    const r = rng(5);
    for (let k = 0; k < 4; k++) { g.fillStyle = ['#7a5a3e', '#946e4c', '#6f5038', '#82603f'][k]; g.fillRect(0, k * 64 + 20, w, 18 + r() * 14); }
    for (let k = 0; k < 140; k++) { g.fillStyle = r() < 0.5 ? 'rgba(60,40,26,0.55)' : 'rgba(190,160,120,0.45)'; g.beginPath(); g.ellipse(r() * w, r() * h, 2 + r() * 5, 1.5 + r() * 3, r() * 3, 0, Math.PI * 2); g.fill(); }
  }, { repeat: true });
  strata.repeat.set(1 / 9, 1 / 9);
  const earth = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color: '#ffffff', map: strata, roughness: 1, emissive: '#2a1a10', emissiveIntensity: 0.3 }));
  earth.position.z = zc;
  // grass strip on top of the profile
  const gpts = xs.filter((x) => heightAt(x, z0) > -0.2).map((x) => [x, heightAt(x, z0)]);
  const gs = new THREE.Shape(); gs.moveTo(gpts[0][0], gpts[0][1]);
  for (const [x, y] of gpts) gs.lineTo(x, y + 0.02);
  for (let i = gpts.length - 1; i >= 0; i--) gs.lineTo(gpts[i][0], gpts[i][1] - 0.45);
  const grass = new THREE.Mesh(new THREE.ShapeGeometry(gs), new THREE.MeshStandardMaterial({ color: '#5fa04c', roughness: 1 })); grass.position.z = zc + 0.01;
  // the wall profile (slate) + beyond ground (dark) + sea
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(MAP.FOG_FACE_X - MAP.FACE_X, MAP.WALL_H + 4.4), new THREE.MeshStandardMaterial({ color: '#30343d', roughness: 0.8, emissive: '#0e1014', emissiveIntensity: 1 }));
  wall.position.set((MAP.FACE_X + MAP.FOG_FACE_X) / 2, (MAP.WALL_H + 0.4 - 4) / 2, zc + 0.02);
  const capP = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 0.44), wall.material); capP.position.set(50, MAP.WALL_H + 0.22, zc + 0.02);
  const ribP = new THREE.Mesh(new THREE.PlaneGeometry(0.75, MAP.WALL_H + 0.4), wall.material); ribP.position.set(MAP.RIB_X + 0.33, MAP.WALL_H / 2 - 0.2, zc + 0.02);
  const bey = new THREE.Mesh(new THREE.PlaneGeometry(90, 18.2), earth.material);
  bey.position.set(MAP.FOG_FACE_X + 45, MAP.BEYOND_Y - 9.1, zc); bey.geometry.translate(0, 0, 0);
  { const uv = bey.geometry.attributes.uv, ps = bey.geometry.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, ps.getX(i) + bey.position.x, ps.getY(i) + bey.position.y); }
  const seaP = new THREE.Mesh(new THREE.PlaneGeometry(40, 2.3), new THREE.MeshStandardMaterial({ color: '#1e7f93', roughness: 0.6, transparent: true, opacity: 0.85 }));
  seaP.position.set(xs[0] - 6, MAP.SEA_Y - 1.15, zc + 0.02);
  // the water cut-out (rises behind the wall)
  const wg = new THREE.PlaneGeometry(80, 1, 160, 1); wg.translate(MAP.FOG_FACE_X + 40.05, 0.5, 0);
  const wu = { uLevel: { value: MAP.BEYOND_Y }, uTime: RU.uTime, uK: { value: 1 }, uBody: { value: C('#3b9be8') }, uDeep: { value: C('#1d5fb8') }, uLine: { value: C('#bfe8ff') } };
  const water = new THREE.Mesh(wg, new THREE.ShaderMaterial({ vertexShader: WATER_V, fragmentShader: WATER_F, uniforms: wu, side: THREE.DoubleSide }));
  water.position.z = zc + 0.03; water.frustumCulled = false;
  root.add(earth, grass, wall, capP, ribP, bey, seaP, water);
  root.visible = false;
  return {
    root, z: z0, water, wu,
    /** water level 0..1 (0 = none, 1 = just under the wall top) */
    setWater(level) { const L = lerp(MAP.BEYOND_Y, MAP.WALL_H - 0.8, clamp(level, 0, 1.05)); wu.uLevel.value = L; water.visible = level > 0.002; },
    levelY(level) { return lerp(MAP.BEYOND_Y, MAP.WALL_H - 0.8, clamp(level, 0, 1.05)); },
    /** the clipping plane that removes everything in front of the cut (renderer.clippingPlanes = [plane]) */
    plane: new THREE.Plane(V3(0, 0, -1), z0),
  };
}

// ═════════════════════════════════════════════ moods ═════════════════════════════════════════════════════════════
// 0 = day (cool overcast, low sun behind the wall), 1 = cold dusk (theory 3), 2 = night (theory 4 + ending)
export const MOOD_TABLE = [
  { zen: '#2b3352', hor: '#a29fbc', glow: '#d9c8d0', cloud: '#8a8aa4', cloudAmt: 0.55, glowPow: 4,
    sun: '#ffe6cc', sunI: 2.9, sunDir: [-0.42, 0.42, 0.8], hemiS: '#a9b8d8', hemiG: '#39404a', hemiI: 1.15, fill: '#9fb2d8', fillI: 0.55,
    fog: '#9a95b8', fog2: '#4f4b6c', fogK: 1, win: 0.35, lamps: 1, exposure: 1.0, postFog: '#8e8eaa', postFogD: 0.0045 },
  { zen: '#1a1f3c', hor: '#5e557e', glow: '#8c6a9c', cloud: '#4d4766', cloudAmt: 0.6, glowPow: 2.2,
    sun: '#ffb08a', sunI: 1.6, sunDir: [-0.55, 0.2, 0.81], hemiS: '#6e74a8', hemiG: '#1e2030', hemiI: 0.85, fill: '#7c86c8', fillI: 0.4,
    fog: '#6c6890', fog2: '#3f3b5c', fogK: 1.05, win: 1.0, lamps: 1, exposure: 1.05, postFog: '#5e5a80', postFogD: 0.006 },
  { zen: '#070a18', hor: '#262c4a', glow: '#4a5a94', cloud: '#1c2038', cloudAmt: 0.5, glowPow: 3,
    sun: '#a9bde8', sunI: 1.45, sunDir: [-0.55, 0.62, 0.35], hemiS: '#44558a', hemiG: '#10131e', hemiI: 0.95, fill: '#5c6ea8', fillI: 0.3,
    fog: '#3e4266', fog2: '#22243c', fogK: 1.0, win: 1.3, lamps: 1, exposure: 1.15, postFog: '#2a2f4e', postFogD: 0.006 },
];
const _ca = new THREE.Color(), _cb = new THREE.Color();
function lerpHex(a, b, u, out) { return out.copy(_ca.set(a)).lerp(_cb.set(b), u); }
export function moodAt(m) {
  const i = clamp(Math.floor(m), 0, 1), u = clamp(m - i, 0, 1);
  const A = MOOD_TABLE[i], B = MOOD_TABLE[Math.min(2, i + 1)];
  const o = {};
  for (const k of Object.keys(A)) {
    const a = A[k], b = B[k];
    if (typeof a === 'number') o[k] = lerp(a, b, u);
    else if (Array.isArray(a)) o[k] = a.map((v, j) => lerp(v, b[j], u));
    else o[k] = lerpHex(a, b, u, new THREE.Color());
  }
  return o;
}

// ═════════════════════════════════════════════ build everything ══════════════════════════════════════════════════
export function buildWorld() {
  const root = new THREE.Group(); root.name = 'fn01World';
  const winTex = windowTex();
  const sky = buildSky();
  const terrain = buildTerrain();
  const sea = buildSea();
  const trees = buildTrees();
  const towns = buildTowns(winTex);
  const watch = buildWatch(winTex);
  const wall = buildWall();
  const eye = buildEye();
  const beyond = buildBeyond();
  const fog = buildFog();
  const mass = buildMass();
  const beam = buildBeam();
  const cage = buildCage();
  const bracket = buildBracket();
  const section = buildSection();
  // the opaque beyond-ground melts into the horizon bank colour with distance (no ruler-straight ground/bank seam)
  beyond.ground.material.onBeforeCompile = (sh) => {
    sh.uniforms.uBankA = fog.shared.uColor; sh.uniforms.uBankB = fog.shared.uColor2; sh.uniforms.uBankK = beyond.bankK;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBW; uniform vec3 uBankA, uBankB; uniform vec3 uBankK;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n{ float d = length(vBW - cameraPosition); vec3 bank = mix(uBankB, uBankA, uBankK.z) * uBankK.y; gl_FragColor.rgb = mix(gl_FragColor.rgb, bank, smoothstep(uBankK.x, uBankK.x * 5.5, d)); }');
  };
  beyond.ground.material.customProgramCacheKey = () => 'fn01BeyondGroundBank';
  // lights
  const sun = new THREE.DirectionalLight('#ffffff', 2.5);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06; sun.shadow.radius = 3;
  const sc = sun.shadow.camera; sc.left = -95; sc.right = 95; sc.top = 95; sc.bottom = -95; sc.near = 1; sc.far = 420; sc.updateProjectionMatrix();
  const sunT = new THREE.Object3D(); sun.target = sunT;
  const hemi = new THREE.HemisphereLight('#a9b8d8', '#39404a', 1.1);
  const fill = new THREE.DirectionalLight('#9fb2d8', 0.5); fill.position.set(220, 140, -120);
  root.add(sky.mesh, terrain, sea, trees, towns.root, watch.root, wall.root, eye.root, beyond.root, fog.root, mass.root, beam.root, cage.root, bracket.root, section.root, sun, sunT, hemi, fill);
  const shadowFocus = { c: V3(5, 0, 0), r: 95 };
  const W = {
    root, sky, terrain, sea, trees, towns, watch, wall, eye, beyond, fog, mass, beam, cage, bracket, section, sun, hemi, fill, winTex,
    mood: null,
    /** continuous mood 0 (day) → 1 (dusk) → 2 (night); returns the interpolated table row (used by the post grade too) */
    setMood(m) {
      const o = moodAt(m); W.mood = o; W.moodValue = m;
      sky.u.uZen.value.copy(o.zen); sky.u.uHor.value.copy(o.hor); sky.u.uGlow.value.copy(o.glow); sky.u.uCloud.value.copy(o.cloud);
      sky.u.uCloudAmt.value = o.cloudAmt; sky.u.uGlowPow.value = o.glowPow;
      const sd = V3(o.sunDir[0], o.sunDir[1], o.sunDir[2]).normalize();
      sky.u.uGlowDir.value.set(1, 0.1, 0.15).normalize();
      sun.color.copy(o.sun); sun.intensity = o.sunI; W._sunDir = sd;
      hemi.color.copy(o.hemiS); hemi.groundColor.copy(o.hemiG); hemi.intensity = o.hemiI;
      fill.color.copy(o.fill); fill.intensity = o.fillI;
      fog.shared.uColor.value.copy(o.fog).multiplyScalar(o.fogK); fog.shared.uColor2.value.copy(o.fog2);
      towns.bodyMat.emissiveIntensity = o.win * 0.8;
      for (const mm of watch.mats) mm.emissiveIntensity = o.win;
      watch.light.intensity = 3 + 10 * Math.max(0, m - 0.5);
      W.setShadowFocus(shadowFocus.c, shadowFocus.r);
      return o;
    },
    /** fit the sun's shadow box around a world point (radius r m) — call per frame for close shots (sharper shadows) */
    setShadowFocus(c, r = 95) {
      shadowFocus.c.copy(Array.isArray(c) ? V3(c[0], c[1], c[2]) : c); shadowFocus.r = r;
      const sd = W._sunDir || V3(0.6, 0.5, 0.3);
      sunT.position.copy(shadowFocus.c); sun.position.copy(shadowFocus.c).addScaledVector(sd, 200);
      sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.updateProjectionMatrix();
      sunT.updateMatrixWorld(); sun.updateMatrixWorld();
    },
  };
  W.setMood(0);
  return W;
}
