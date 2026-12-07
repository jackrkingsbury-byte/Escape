/*
 * src/fn02/world.js — fn02 "Everything new in Fortnite Infinite" 3D WORLD (adapted copy of src/fn01/world.js; fn01 stays
 * untouched). The Barrier Bay diorama, the wall (clean variant: lamps + glow line; crack/fall code kept but off), the
 * land beyond under fog with its "?" glyphs, Wallside Watch, sky, moods and lights. Built ONCE by sets.js (buildWorld).
 * Removed from the fn01 copy: the eye, the dark mass, the beam, the cage, the bracket and the cross-section diagram.
 * Added for fn02:
 *   • the lake is a deep bowl (bed −7.2 at the centre) so a mirrored copy of a prop shows through the water as a
 *     reflection (objects.js infinity8 mirror);
 *   • the south-east town (MAP.TOWNS[1]) has a straight MAIN STREET (MAP.STREET) with a paved road and two rows of
 *     taller box houses — the streetPOV / shoulder framings walk down it (north = −Z);
 *   • GROUND_FX: one shared shader patch on the terrain, sea surface, beyond ground, trees, towns and Wallside Watch:
 *       storm  uSA = (c1.x, c1.z, c2.x, c2.z), uSB = (r1, r2, smooth-min k, tint 0..1): purple outside the union of
 *              two safe circles, a white glowing edge on it (one circle: put c2 = c1, r2 = r1);
 *       ring   uRing = (x, z, radius, k): a white-gold shock ring hugging the ground + a soft trail inside it.
 *     Set them every frame (kit.world() resets them to off before shot.update).
 *
 * Coordinates (metres = "map units", Y up). North = −Z, east = +X. The map spans x −50…50, z −70…70.
 *   MAP.WALL_X 50 (wall centre line), wall z −64…62, height 14, bay face of the slabs x 48.55, ribs protrude to 47.9.
 *   Land plains y ≈ 0.3, sea level y −0.32. Beyond the wall: flat ground y 0.2 from x 51.45 east, fog thickens from
 *   x ≈ 60 and is total by x ≈ 95. Nothing but fog and "?" glyphs is ever visible back there.
 *   Wallside Watch: x 40.5–47.8, z −1…13 (centre WATCH). Lake centre (−12, −6), radius 9.5 (x squashed 0.85).
 *   Towns: NW (−24, −24), SE (6, 30) with the main street x 6, z 21.5…39, SW (−30, 34).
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
  BAY: new THREE.Vector3(-4, 0.4, 4),       // label point "BARRIER BAY"
  STREET: { x: 6, z0: 21.5, z1: 39, road: 3.0, rowX: 3.05 },   // SE town main street (runs N–S)
  // fn02 layout (x, z): where the new props stand (kit.PLACES turns them into ground points)
  SPOTS: {
    IMPACT: [6, 2],                 // frame 0 / H2-look comet landing in the middle of the diorama
    LAND2: [-14, -34],              // L17 comet landing (open farmland NE of the NW town); L18 Infinite; L19 ring centre
    HAMMER: [18, -6],               // on a small rise in the middle of the map (the wall far behind, east)
    TOWER: [8, -40], VAULTS: [[10.25, -34.7], [6, -16]],
    CHESTS: [[-6, -40], [-4, -26], [-14, -48], [2, -34], [-24, -44], [8, -26]],
    WIN_N: [-12, -24], WIN_S: [-12, 12],
    BEACH: [-39.6, 18],
  },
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
  // the hammer's small rise
  { const [hx, hz] = MAP.SPOTS.HAMMER, rr = Math.hypot(x - hx, z - hz); if (rr < 9) h += 1.35 * smooth((8 - rr) / 6.5); }
  // lake
  const [lx, lz, lr] = MAP.LAKE;
  const rl = Math.hypot((x - lx) * 0.85, z - lz);
  if (rl < lr + 4) { const bed = -0.75 - 6.5 * smooth((lr - 1 - rl) / (lr * 0.62)); h = lerp(bed, h, smooth((rl - lr + 1.5) / 4)); }
  // flatten the towns, Wallside Watch and the strip along the wall
  for (const [tx, tz] of MAP.TOWNS) { const r = Math.hypot(x - tx, z - tz); if (r < 11) h = lerp(MAP.LAND_Y + 0.05, h, smooth((r - 7) / 4)); }
  { const S = MAP.STREET, ks = smooth((7 - Math.abs(x - S.x)) / 3) * smooth((z - S.z0 + 3.5) / 3) * smooth((S.z1 + 3.5 - z) / 3); if (ks > 0) h = lerp(h, MAP.LAND_Y + 0.05, ks); }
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
    const dep = d < 0 ? -d : (-h - 0.15) * 1.3, u = smooth(dep / 7);
    return C('#40c9c4').lerp(C('#178a96'), u).lerp(C('#0c4d5a'), smooth((dep - 5) / 6));
  }
  if (h > 3.3 + 0.4 * vn(x, z, 0.5)) return C('#eef2f7').lerp(C('#cfd8e6'), clamp(slope * 0.6, 0, 0.5));
  if (slope > 0.55 || h > 2.4) return C('#7c7f87').lerp(C('#5e6169'), hash(x * 3.1 + z * 7.7) * 0.6);
  const bw = 3.6 + (x < -28 ? 7.5 * smooth((13 - Math.abs(z - 18)) / 6) : 0);   // a wider sandy beach mid-west (beachSide)
  if (d < bw && z > -56 && h < 0.75) return C('#ead7a2').lerp(C('#d9c38a'), hash(x * 1.3 + z * 2.1) * 0.5);
  for (const [tx, tz] of MAP.TOWNS) if (Math.hypot(x - tx, z - tz) < 7.5) return C('#a9a98a').lerp(C('#8f9a72'), hash(x + z * 3) * 0.4);
  if (Math.abs(x - MAP.STREET.x) < 5.6 && z > MAP.STREET.z0 - 1.5 && z < MAP.STREET.z1 + 1.5) return C('#a9a98a').lerp(C('#8f9a72'), hash(x + z * 3) * 0.4);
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
  surfMat.customProgramCacheKey = () => 'fn02sea';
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
    if (Math.abs(x - MAP.STREET.x) < 8 && z > MAP.STREET.z0 - 4 && z < MAP.STREET.z1 + 4) continue;
    // clear sight lines for the low cameras: south of the lake (lakeHero), the west beach corridor (beachSide)
    if (Math.abs(x - MAP.LAKE[0]) < 13 && z > MAP.LAKE[1] && z < MAP.LAKE[1] + 30) continue;
    if (x < -18 && z > 9 && z < 28) continue;
    if (x > 0 && x < 14 && z > -42 && z < -18) continue;   // towerLow sight line
    { const S = MAP.SPOTS, near = (p, r) => Math.hypot(x - p[0], z - p[1]) < r; if (near(S.HAMMER, 9) || near(S.TOWER, 5) || S.VAULTS.some((p) => near(p, 6)) || S.CHESTS.some((p) => near(p, 2.5)) || near(S.LAND2, 6) || near(S.IMPACT, 4) || near(S.WIN_N, 3) || near(S.WIN_S, 3)) continue; }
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
  const S = MAP.STREET, inStreet = (x, z) => Math.abs(x - S.x) < S.rowX + 1.6 && z > S.z0 - 1.6 && z < S.z1 + 1.6;
  // the SE town's main street: two straight rows of taller houses facing a paved road (streetPOV walks down it)
  const rs = rng(4242);
  for (const side of [-1, 1]) for (let z = S.z0 + 1.2; z < S.z1 - 0.6; z += 2.75) {
    const x = S.x + side * (S.rowX + (rs() - 0.5) * 0.25), k = rs();
    houses.push([x, MAP.LAND_Y + 0.05, z + (rs() - 0.5) * 0.3, (side > 0 ? -1 : 1) * Math.PI / 2 + (rs() - 0.5) * 0.06, 1.05 + rs() * 0.22, 0.35 + k * 0.65]);
  }
  for (const [tx, tz] of MAP.TOWNS) {
    const n = 13 + Math.floor(r() * 4);
    for (let k = 0; k < n; k++) {
      const a = r() * TAU, rr = 1.5 + Math.sqrt(r()) * 5.2;
      const x = tx + Math.cos(a) * rr, z = tz + Math.sin(a) * rr;
      if (inStreet(x, z)) continue;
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
  // paved road down the main street with a dashed centre line
  const roadTex = canvasTex(64, 512, (g, w, h) => {
    g.fillStyle = '#5d5b57'; g.fillRect(0, 0, w, h);
    const rr2 = rng(31); for (let k = 0; k < 500; k++) { g.fillStyle = rr2() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.07)'; g.fillRect(rr2() * w, rr2() * h, 2, 2); }
    g.fillStyle = '#d9d4c4'; g.fillRect(0, 0, 3, h); g.fillRect(w - 3, 0, 3, h);
    g.fillStyle = '#efe7c8'; for (let y = 0; y < h; y += 64) g.fillRect(w / 2 - 2, y + 8, 4, 30);
  }, { repeat: true });
  roadTex.repeat.set(1, (S.z1 - S.z0) / 8);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(S.road, S.z1 - S.z0), new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.9 }));
  road.rotation.x = -Math.PI / 2; road.position.set(S.x, MAP.LAND_Y + 0.09, (S.z0 + S.z1) / 2); road.receiveShadow = true; road.name = 'mainStreet';
  root.add(road);
  return { root, bodyMat: bm, roofMat: rm, bodies: ib, roofs: ir, road, houses };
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
  slabMat.customProgramCacheKey = () => 'fn02slab';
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

// ═════════════════════════════════════════════ shared soft-dot texture ════════════════════════════════════════
function dotTex() {
  return canvasTex(64, 64, (g, w, h) => {
    const grd = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,0.8)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
  });
}
export const DOT_TEX = { get: (() => { let t = null; return () => (t || (t = dotTex())); })() };
// ═════════════════════════════════════════════ ribbon geometry ════════════════════════════════════════════════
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

// ═════════════════════════════════════════════ ground FX (storm tint + shock ring) ═════════════════════════════
export const GROUND_FX = {
  uSA: { value: new THREE.Vector4(0, 0, 0, 0) },          // storm circle 1 centre (x, z), circle 2 centre (x, z)
  uSB: { value: new THREE.Vector4(1e4, 1e4, 1, 0) },      // r1, r2, smooth-min k, tint 0..1 (0 = storm off)
  uSCol: { value: C('#7a3fe0') }, uSEdge: { value: C('#f4ecff') },
  uRing: { value: new THREE.Vector4(0, 0, 0, 0) },        // shock ring centre (x, z), radius, k (0 = off)
  uRingCol: { value: C('#ffe6b0') }, uRingW: { value: 1.1 },
};
const FX_PARS = `varying vec3 vGW; uniform vec4 uSA, uSB, uRing; uniform vec3 uSCol, uSEdge, uRingCol; uniform float uRingW;
float fxStormD(vec2 p){ float d1 = length(p - uSA.xy) - uSB.x; float d2 = length(p - uSA.zw) - uSB.y; float k = max(uSB.z, 1e-3);
  float h = clamp(0.5 + 0.5 * (d2 - d1) / k, 0.0, 1.0); return mix(d2, d1, h) - k * h * (1.0 - h); }
vec3 groundFX(vec3 c){
  if (uSB.w > 0.001) { float d = fxStormD(vGW.xz); float o = smoothstep(-0.3, 1.6, d) * uSB.w;
    float l = dot(c, vec3(0.3, 0.55, 0.15));
    c = mix(c, uSCol * (0.18 + 0.85 * l), o * 0.85);
    c += uSEdge * exp(-abs(d) / 0.42) * 1.5 * uSB.w + uSCol * exp(-max(d, 0.0) / 2.5) * 0.35 * o; }
  if (uRing.w > 0.001) { float dr = length(vGW.xz - uRing.xy) - uRing.z; float band = exp(-dr * dr / (uRingW * uRingW));
    float trail = dr < 0.0 ? exp(dr / 8.0) * 0.14 : 0.0; c += uRingCol * (band * 1.15 + trail) * uRing.w; }
  return c; }`;
/** add the GROUND_FX storm / ring patch to a standard material (chains an existing onBeforeCompile) */
export function patchGroundFX(mat, key) {
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey && mat.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
  mat.onBeforeCompile = (sh, r) => {
    if (prev && prev !== THREE.Material.prototype.onBeforeCompile) prev.call(mat, sh, r);
    Object.assign(sh.uniforms, GROUND_FX);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n{ vec4 gw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n gw = instanceMatrix * gw;\n#endif\n vGW = (modelMatrix * gw).xyz; }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FX_PARS)
      .replace('#include <opaque_fragment>', 'outgoingLight = groundFX(outgoingLight);\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => prevKey() + '|fn02fx:' + key;
  mat.needsUpdate = true;
}
export function groundFXOff() { GROUND_FX.uSB.value.w = 0; GROUND_FX.uRing.value.w = 0; }

// ═════════════════════════════════════════════ build everything ══════════════════════════════════════════════════
export function buildWorld() {
  const root = new THREE.Group(); root.name = 'fn02World';
  const winTex = windowTex();
  const sky = buildSky();
  const terrain = buildTerrain();
  const sea = buildSea();
  const trees = buildTrees();
  const towns = buildTowns(winTex);
  const watch = buildWatch(winTex);
  const wall = buildWall();
  const beyond = buildBeyond();
  const fog = buildFog();
  // the opaque beyond-ground melts into the horizon bank colour with distance (no ruler-straight ground/bank seam)
  beyond.ground.material.onBeforeCompile = (sh) => {
    sh.uniforms.uBankA = fog.shared.uColor; sh.uniforms.uBankB = fog.shared.uColor2; sh.uniforms.uBankK = beyond.bankK;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBW; uniform vec3 uBankA, uBankB; uniform vec3 uBankK;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n{ float d = length(vBW - cameraPosition); vec3 bank = mix(uBankB, uBankA, uBankK.z) * uBankK.y; gl_FragColor.rgb = mix(gl_FragColor.rgb, bank, smoothstep(uBankK.x, uBankK.x * 5.5, d)); }');
  };
  beyond.ground.material.customProgramCacheKey = () => 'fn02BeyondGroundBank';
  // the shared storm / shock-ring patch on everything that sits on the ground
  patchGroundFX(terrain.material, 'terrain'); patchGroundFX(sea.children[1].material, 'sea'); patchGroundFX(beyond.ground.material, 'beyond');
  for (const m of trees.children) patchGroundFX(m.material, 'tree' + m.id);
  patchGroundFX(towns.bodyMat, 'townBody'); patchGroundFX(towns.roofMat, 'townRoof'); patchGroundFX(towns.road.material, 'road');
  // lights
  const sun = new THREE.DirectionalLight('#ffffff', 2.5);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06; sun.shadow.radius = 3;
  const sc = sun.shadow.camera; sc.left = -95; sc.right = 95; sc.top = 95; sc.bottom = -95; sc.near = 1; sc.far = 420; sc.updateProjectionMatrix();
  const sunT = new THREE.Object3D(); sun.target = sunT;
  const hemi = new THREE.HemisphereLight('#a9b8d8', '#39404a', 1.1);
  const fill = new THREE.DirectionalLight('#9fb2d8', 0.5); fill.position.set(220, 140, -120);
  // per-shot accent lights (always in the scene so no shader recompiles; kit.world() zeroes them every frame)
  const shotLights = [0, 1, 2, 3].map((i) => { const l = new THREE.PointLight('#ffffff', 0, 30, 1.4); l.name = `shotLight${i}`; l.castShadow = false; return l; });
  root.add(sky.mesh, terrain, sea, trees, towns.root, watch.root, wall.root, beyond.root, fog.root, sun, sunT, hemi, fill, ...shotLights);
  const shadowFocus = { c: V3(5, 0, 0), r: 95 };
  const W = {
    root, sky, terrain, sea, trees, towns, watch, wall, beyond, fog, sun, hemi, fill, winTex, fx: GROUND_FX, shotLights,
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
