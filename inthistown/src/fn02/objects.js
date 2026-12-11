/*
 * src/fn02/objects.js — fn02 NEW 3D PROPS (script §2.4). All our own generic shapes: no game models, logos or UI.
 * Every factory builds once (kit.initProps builds the film's copies into ctx.props); every animated prop has a set(…)
 * that is a PURE function of its arguments — call it every frame from the shot (kit.world() calls resetProps() first,
 * so a prop left in some state by one shot never leaks into the next one). ctx.add(prop.root) in the shot to show it.
 *
 *   makeComet()                → { root, set({ head, dir, trail = 26, k = 1, column = 0, colH = 420, at, flash = 0,
 *                                 ring = null (radius m), ringK = 1, light = 1 }) }
 *       white-gold streak with a bright head (head: Vector3 | null), a column of light standing at `at` (column 0..1 =
 *       brightness, it grows from the ground), an impact flare (flash 0..1) and the ground shock ring (GROUND_FX ring:
 *       radius `ring` round `at`, hugging terrain, sea, trees and houses). kit.cometPos() gives the fall path.
 *   makePlayerDots(n = 4000)   → { root, mesh, n, place(i, x, z, s = 1, lift = 0), color(i, hex | Color), commit(count) }
 *       instanced white dots (radius 0.42·s) standing on the ground (y = terrain / sea level). Fill indices 0…count−1
 *       each frame, then commit(count) hides the rest. kit.crowdPour / kit.matchDots fill them for you.
 *   makePadlock({ size = 1 })  → { root, set({ open = 0, shake = 0, t = 0, glow = 0 }) }   brass body + steel shackle;
 *       open 0..1 lifts + swings the shackle; shake = amplitude (rattle); glow 0..1 = light leaking from the seam.
 *       Origin = body centre; faces +Z; size 1 = body 1.0 × 0.8 m.
 *   makeInfinity8({ h = 6, tube = 0.52, color, mirror = true }) → { root, mirror, set({ tip = 0, wobble = 0, y = 0 }) }
 *       fat yellow tube bent into an 8 (h tall), standing in its XY plane facing +Z. tip 0 = upright 8, 1 = lying on its
 *       side to the right (= an infinity sign); values past 1 / below 0 rock it (feed a bounce). wobble (rad) rocks it on
 *       its base. mirror: a darker flipped copy reflected about the sea level (ctx.add(o.mirror) too: it shows through
 *       the lake water as a reflection; set() keeps it in sync with root's world transform).
 *   makeHalo({ size = 0.9 })   → { root, set(t, k = 1) }   small flat ∞ spinning (over an Infinite's head)
 *   makeInfinite({ h = 2.4 })  → { root, person, halo, set({ glow = 0..1, halo = 0..1, t }) }   the person pictogram that
 *       turns glowing white-gold (glow) with an ∞ halo spinning up over its head (halo).
 *   makeLocker()               → { root, people[5], note, set({ t, bob = 0 }) }   open cabinet cut-out (4 × 4.6 m) with
 *       one shelf: 3 pictograms on the floor, 2 + a music note on the shelf, 5 flat colours. Origin = floor centre.
 *   makePins14()               → { root, pins[14] { sprite, pos }, set(i, k, s = 1) }   numbered map pins (sprites, so
 *       they read from any camera; top-down shows the pin upright). k 0..1 = drop from 14 m + bounce; positions north →
 *       south (pin 9 = Wallside Watch). PIN_SPOTS holds the 14 world points.
 *   makeStormSplit()           → { root, set({ c1 = [x, z], r1, c2 = c1, r2 = r1, blend = 0.6·r, tint = 1, wallH = 0, wallK = 1 }) }
 *       purple storm outside the union of 2 safe circles (GROUND_FX on the ground), white glowing edge, plus optional
 *       low glowing curtain walls (wallH m; use them in perspective shots, keep them 0 in top-down). One circle:
 *       c2 = c1, r2 = r1. Pinch: move c1 / c2 apart while blend shrinks (kit.stormPinch(u) does it).
 *   makeTrophy({ h = 3 })      → cut-out { root, setPop, billboard, … } (plain gold cup with 2 handles, glows a little)
 *   makeLoadoutCards()         → { root, cards[5], pose(center, u, camPos, t) }   5 small floating cards: long, short,
 *       stubby blaster, bottle, bandage. pose(): u 0…0.7 circle once round `center` (chest height), 0.7…1 snap into a
 *       row over the head; cards face camPos.
 *   makeShieldBubble({ r = 1.8 }) → { root, set({ k = 0, ripple = 0, t = 0 }) }   see-through blue fresnel sphere;
 *       k 0..1 closes it (grows + fades in), ripple 0..1 a ring that runs over it.
 *   makeChest()                → { root, lock, set({ lid = 0, lock = 0, glow = 0, t = 0 }) }   plain wooden box with gold
 *       bands, a hinged lid and a padlock on the front. lock 0..1 pops the padlock off (flies up + away).
 *   makeVaultDoor()            → { root, set({ open = 0, glow = 0 }) }   round stone door in a stone portal set into a
 *       small mound; open 0..1 rolls it sideways (+X), light spills out of the hole (glow).
 *   makeTower()                → { root, set({ t, k = 1 }) }   plain square obelisk, 9 m, a ring of white-gold light
 *       floating round its top (turning, k = brightness).
 *   makeVaultRoom()            → { root, center, pedestals[3] (world tops), blasters { long, short, stubby }, light,
 *       set({ t, glow = 1, pulse = 0 }) }   small dark stone room (box interior 10 × 4.6 × 12) with 3 pedestals; built
 *       at PLACES.vaultRoom far out over the sea (closed box: call kit.interior(ctx) in its shots to kill the sun + fog).
 *   makeBlaster(kind, { h })   → cut-out (kind 'long' | 'short' | 'stubby')
 *   makeHammer({ h = 3 })      → { root, set({ glow = 0 }) }   plain hammer: box head + short round handle. Origin =
 *       centre of the head's flat bottom; the handle points +Y (head-down standing = root at ground level).
 *   makeSealDome({ r = 2.4 })  → { root, lock, set({ pips = 0, crack = 0, burst = 0, lock = 0, glow = 1, t = 0 }) }
 *       see-through dome (40 shards) with a padlock on its front and a ring of 22 pips round its base. pips = how many
 *       are lit (fractional = the next one fading in); crack 0..1 = cracks of light spreading from the front; burst =
 *       seconds since the dome burst (0 = whole; shards fly outward and fall); lock 0..1 = padlock spins away.
 *   makeBolt3D()               → { root, set(from, to, k, seed = 0, camPos, width = 1.4) }   jagged lightning ribbon
 *       between 2 world points facing the camera (k 0..1 brightness; flash it for 2–3 frames).
 *   makeSlab3D({ n, name, w = 6.4 }) → { root, flipG, set({ flip = 0, glow = 0 }) }   the countdown slab as a physical
 *       panel (L02: "1" / "? ? ? ? ?" hanging in front of the wall). flip 0..1 turns it about its vertical axis.
 *   makeRipple()               → { root, set(center, radius, k) }   flat ring on the water
 *   makeScorch({ r = 2.6 })    → { root, set(center, k, t) }   scorched ground ring with embers (L18)
 *   attachToCam(obj, cam, offset = [x, y, z] (camera space, m), rot = [rx, ry, rz])   place obj in front of a camera
 *       spec { pos, look, roll } (POV blaster).
 *
 * Determinism: geometry from rng(seed); animation only from set() arguments. No clocks, no Math.random.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng, clamp, lerp, smooth, ease, hash } from '../lib/util.js';
import { MAP, heightAt, canvasTex, DOT_TEX, GROUND_FX } from './world.js';
import { makeCutout, makeCard, SIL } from './props.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const C = (h) => new THREE.Color(h);
const TAU = Math.PI * 2;
const LG = '"ITT Luckiest", sans-serif', NU = '"ITT Nunito", sans-serif';
const toV = (p) => (Array.isArray(p) ? V3(p[0], p[1], p[2]) : p);
const GOLD = '#ffd88a';
const _rb = new Map();
function rbox(w, h, d, r = 0.06, seg = 3) { const k = `${w}|${h}|${d}|${r}|${seg}`; if (!_rb.has(k)) _rb.set(k, new RoundedBoxGeometry(w, h, d, seg, r)); return _rb.get(k); }
function addSprite(color, scale, intensity = 2, order = 60) {
  const m = new THREE.SpriteMaterial({ map: DOT_TEX.get(), color: C(color).multiplyScalar(intensity), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0 });
  const s = new THREE.Sprite(m); s.scale.setScalar(scale); s.renderOrder = order; s.userData.base = C(color).multiplyScalar(intensity);
  return s;
}
function shadows(o, cast = true, recv = true) { o.traverse((m) => { if (m.isMesh) { m.castShadow = cast; m.receiveShadow = recv; } }); return o; }

// ═════════════════════════════════════════════ comet + column + shock ring ════════════════════════════════════════
const COL_V = `varying vec3 vN; varying vec3 vV; varying float vY; void main(){ vY = position.y; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`;
const COL_F = `precision highp float; varying vec3 vN; varying vec3 vV; varying float vY; uniform float uK, uH, uPow; uniform vec3 uColor;
void main(){ if (vY > uH) discard; float f = pow(abs(dot(normalize(vN), normalize(vV))), uPow); float top = 1.0 - smoothstep(uH * 0.6, uH, vY);
  float base = smoothstep(0.0, 1.5, vY) * (1.0 + 1.5 * exp(-vY / 6.0)); gl_FragColor = vec4(uColor * f * top * base * uK, 1.0); }`;
const TRAIL_V = `varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const TRAIL_F = `precision highp float; varying vec2 vU; uniform float uK; uniform vec3 uColor, uTail;
void main(){ float along = vU.y; float across = abs(vU.x - 0.5) * 2.0; float core = smoothstep(1.0, 0.0, across); core = core * core;
  float fade = pow(along, 1.6); vec3 c = mix(uTail, uColor, along) * core * fade * uK * (0.6 + 1.6 * smoothstep(0.7, 1.0, along) * (1.0 - across));
  gl_FragColor = vec4(c, 1.0); }`;
export function makeComet() {
  const root = new THREE.Group(); root.name = 'comet';
  // trail: a camera-facing ribbon (rebuilt basis every set) from the head back along −dir
  const trailM = new THREE.ShaderMaterial({ vertexShader: TRAIL_V, fragmentShader: TRAIL_F, uniforms: { uK: { value: 0 }, uColor: { value: C('#fff3cf').multiplyScalar(3.2) }, uTail: { value: C('#ffb84a').multiplyScalar(0.6) } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, fog: false });
  const tg = new THREE.PlaneGeometry(1, 1); tg.translate(0, -0.5, 0);   // top edge at the head (y 0), runs down to −1
  { const uv = tg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i)); }
  const trail = new THREE.Mesh(tg, trailM); trail.matrixAutoUpdate = false; trail.frustumCulled = false; trail.renderOrder = 70;
  const head = addSprite('#fff6dc', 5, 3, 72), halo = addSprite('#ffc860', 14, 1.0, 71);
  // column of light at the landing point
  const mkCyl = (r, pow, col) => {
    const g = new THREE.CylinderGeometry(r, r * 1.25, 420, 24, 1, true); g.translate(0, 210, 0);
    const m = new THREE.ShaderMaterial({ vertexShader: COL_V, fragmentShader: COL_F, uniforms: { uK: { value: 0 }, uH: { value: 420 }, uPow: { value: pow }, uColor: { value: col } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, fog: false });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 65; return mesh;
  };
  const core = mkCyl(0.7, 2.2, C('#fff4d6').multiplyScalar(1.9)), glow = mkCyl(2.8, 1.8, C('#ffcf7a').multiplyScalar(0.22));
  const flare = addSprite('#ffe2a0', 16, 1.6, 74);
  const light = new THREE.PointLight('#ffdca0', 0, 160, 1.3);
  root.add(trail, head, halo, core, glow, flare, light);
  const _d = V3(), _x = V3(), _y = V3(), _z = V3(), _m = new THREE.Matrix4(), _cam = V3();
  return {
    root, trail, head, core, glow, flare, light,
    /** see the header. camPos (optional) aims the trail ribbon at the lens (default: a far point up-south-west) */
    set({ head: hp = null, dir = null, trail: tl = 26, k = 1, column = 0, colH = 420, at = null, flash = 0, ring = null, ringK = 1, light: lk = 1, camPos = null } = {}) {
      root.visible = true;
      const on = hp && k > 0.002;
      head.visible = halo.visible = trail.visible = !!on;
      if (on) {
        const H = toV(hp);
        head.position.copy(H); halo.position.copy(H);
        head.material.opacity = clamp(k, 0, 1); halo.material.opacity = 0.7 * clamp(k, 0, 1);
        head.scale.setScalar(4 + 1.5 * k); halo.scale.setScalar(11 + 4 * k);
        _d.copy(dir ? toV(dir) : V3(0.3, -1, 0.2)).normalize();
        _y.copy(_d);                                                     // ribbon +y = travel direction (head at y 0, tail at −1)
        _cam.copy(camPos ? toV(camPos) : V3(-200, 180, 200)).sub(H).normalize();
        _x.crossVectors(_y, _cam).normalize(); if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0);
        _z.crossVectors(_x, _y).normalize();
        _m.makeBasis(_x.multiplyScalar(2.6 + 1.2 * k), _y.multiplyScalar(tl), _z); _m.setPosition(H);
        trail.matrix.copy(_m); trail.matrixWorldNeedsUpdate = true;
        trailM.uniforms.uK.value = clamp(k, 0, 1.5);
      }
      const A = at ? toV(at) : null;
      const cOn = A && column > 0.002;
      core.visible = glow.visible = !!cOn;
      if (cOn) {
        core.position.copy(A); glow.position.copy(A);
        for (const m of [core, glow]) { m.material.uniforms.uK.value = column; m.material.uniforms.uH.value = colH; }
      }
      flare.visible = !!(A && flash > 0.002);
      if (flare.visible) { flare.position.copy(A).add(V3(0, 2.5, 0)); flare.material.opacity = clamp(flash, 0, 1); flare.scale.setScalar(10 + 26 * flash); }
      light.intensity = A ? lk * (column * 90 + flash * 260) : (on ? lk * 90 * k : 0);
      if (A) light.position.copy(A).add(V3(0, 6, 0)); else if (on) light.position.copy(toV(hp));
      const R = GROUND_FX.uRing.value;
      if (A && ring != null && ringK > 0.002) { R.set(A.x, A.z, ring, ringK); } else if (R.w > 0 && this._ownsRing) R.w = 0;
      this._ownsRing = !!(A && ring != null);
    },
  };
}

// ═════════════════════════════════════════════ player dots ═════════════════════════════════════════════════════
export function makePlayerDots(n = 4000) {
  const geo = new THREE.IcosahedronGeometry(0.5, 1);
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, emissive: '#ffffff', emissiveIntensity: 0.55 });
  const mesh = new THREE.InstancedMesh(geo, mat, n); mesh.castShadow = false; mesh.receiveShadow = false; mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const white = C('#ffffff');
  for (let i = 0; i < n; i++) mesh.setColorAt(i, white);
  const root = new THREE.Group(); root.name = 'playerDots'; root.add(mesh);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = V3(), S = V3(), Z = new THREE.Matrix4().makeScale(0, 0, 0);
  let colorsDirty = false;
  return {
    root, mesh, n,
    /** dot i at ground point (x, z), scale s, lifted `lift` m (hop) */
    place(i, x, z, s = 1, lift = 0) {
      const y = Math.max(heightAt(x, z), MAP.SEA_Y) + 0.5 * s + lift;
      P.set(x, y, z); S.set(s, s, s); M.compose(P, Q, S); mesh.setMatrixAt(i, M);
    },
    color(i, c) { mesh.setColorAt(i, typeof c === 'string' ? C(c) : c); colorsDirty = true; },
    resetColors() { for (let i = 0; i < n; i++) mesh.setColorAt(i, white); colorsDirty = true; },
    /** hide every dot from `count` on, upload */
    commit(count) {
      for (let i = Math.max(0, count); i < n; i++) mesh.setMatrixAt(i, Z);
      mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
      if (colorsDirty && mesh.instanceColor) { mesh.instanceColor.needsUpdate = true; colorsDirty = false; }
      root.visible = count > 0;
    },
  };
}

// ═════════════════════════════════════════════ padlock ═════════════════════════════════════════════════════════
const _lockGeo = new Map();
function lockGeos(size) {
  if (_lockGeo.has(size)) return _lockGeo.get(size);
  const bw = 1.0 * size, bh = 0.8 * size, bd = 0.36 * size;
  const body = new RoundedBoxGeometry(bw, bh, bd, 4, 0.12 * size);
  // shackle: a U tube; the left leg is the hinge (pivot at x = −sw/2)
  const sw = 0.62 * size, sh = 0.56 * size, tr = 0.085 * size;
  const pts = [];
  pts.push(V3(-sw / 2, -0.2 * size, 0), V3(-sw / 2, sh - sw / 2, 0));
  for (let i = 1; i < 16; i++) { const a = Math.PI - i / 16 * Math.PI; pts.push(V3(Math.cos(a) * sw / 2, sh - sw / 2 + Math.sin(a) * sw / 2, 0)); }
  pts.push(V3(sw / 2, sh - sw / 2, 0), V3(sw / 2, -0.2 * size, 0));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.2);
  const shackle = new THREE.TubeGeometry(curve, 48, tr, 10, false); shackle.translate(sw / 2, 0, 0);   // hinge leg at x = 0
  const hole = new THREE.CircleGeometry(0.075 * size, 20), slot = new THREE.PlaneGeometry(0.06 * size, 0.16 * size);
  const seam = new THREE.BoxGeometry(bw * 0.92, 0.03 * size, bd * 1.02);
  const o = { body, shackle, hole, slot, seam, bw, bh, bd, sw };
  _lockGeo.set(size, o); return o;
}
export function makePadlock({ size = 1 } = {}) {
  const G = lockGeos(size);
  const root = new THREE.Group(); root.name = 'padlock';
  const shakeG = new THREE.Group(); root.add(shakeG);
  const bodyM = new THREE.MeshStandardMaterial({ color: '#d79b2e', roughness: 0.32, metalness: 0.45, emissive: '#3a2400', emissiveIntensity: 0.25 });
  const steelM = new THREE.MeshStandardMaterial({ color: '#cfd5df', roughness: 0.28, metalness: 0.55 });
  const holeM = new THREE.MeshBasicMaterial({ color: '#120c06' });
  const seamM = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const body = new THREE.Mesh(G.body, bodyM);
  const hingeG = new THREE.Group(); hingeG.position.set(-G.sw / 2, G.bh / 2, 0); shakeG.add(hingeG);
  const shackle = new THREE.Mesh(G.shackle, steelM); hingeG.add(shackle);
  const hole = new THREE.Mesh(G.hole, holeM); hole.position.set(0, 0.06 * size, G.bd / 2 + 0.002);
  const slot = new THREE.Mesh(G.slot, holeM); slot.position.set(0, -0.06 * size, G.bd / 2 + 0.002);
  const seam = new THREE.Mesh(G.seam, seamM); seam.position.y = G.bh / 2 - 0.02 * size;
  const keyGlow = new THREE.Mesh(new THREE.CircleGeometry(0.1 * size, 20), seamM); keyGlow.position.set(0, 0.06 * size, G.bd / 2 + 0.004);
  const spill = addSprite('#ffd27a', 1.1 * size, 1.0, 66);
  shakeG.add(body, hole, slot, seam, keyGlow, spill);
  shadows(shakeG);
  seam.castShadow = keyGlow.castShadow = false;
  return {
    root, body, shackle, bodyM,
    set({ open = 0, shake = 0, t = 0, glow = 0 } = {}) {
      root.visible = true;
      const o = clamp(open, 0, 1.2);
      hingeG.position.y = G.bh / 2 + 0.22 * size * ease.outCubic(clamp(o * 2, 0, 1));
      hingeG.rotation.y = -1.9 * ease.outBack(clamp((o - 0.25) / 0.75, 0, 1));
      shakeG.position.set(Math.sin(t * 61) * 0.035 * shake * size, Math.cos(t * 53) * 0.025 * shake * size, 0);
      shakeG.rotation.z = Math.sin(t * 47) * 0.07 * shake;
      const gk = clamp(glow, 0, 2);
      seamM.color.set('#ffd89a').multiplyScalar(2.5 * gk); seam.visible = keyGlow.visible = gk > 0.002;
      spill.material.opacity = 0.45 * clamp(gk, 0, 1); spill.visible = gk > 0.002; spill.position.set(0, G.bh * 0.45, G.bd * 0.6);
    },
  };
}

// ═════════════════════════════════════════════ infinity 8 (+ halo) ═══════════════════════════════════════════════
function eightCurve(h, w, sep) {
  const pts = [];
  for (let i = 0; i < 96; i++) {
    const s = i / 96 * TAU;
    pts.push(V3((w / 2) * Math.sin(2 * s) * (1 + 0.12 * Math.cos(2 * s)), (h / 2) * (1 + Math.sin(s)), sep * Math.cos(s)));
  }
  return new THREE.CatmullRomCurve3(pts, true, 'centripetal');
}
export function makeInfinity8({ h = 6, tube = 0.52, color = '#ffcc1a', mirror = true } = {}) {
  const w = 0.64 * h;
  const geo = new THREE.TubeGeometry(eightCurve(h - 2 * tube, w - 2 * tube, tube * 1.25), 220, tube, 16, true);
  geo.translate(0, tube, 0);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.28, metalness: 0.1, emissive: color, emissiveIntensity: 0.18 });
  const root = new THREE.Group(); root.name = 'infinity8';
  const tipG = new THREE.Group(), inner = new THREE.Group();
  const pivotX = w / 2;
  tipG.position.set(pivotX, 0, 0); inner.position.set(-pivotX, 0, 0);
  const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; mesh.receiveShadow = true;
  inner.add(mesh); tipG.add(inner); root.add(tipG);
  const wobG = new THREE.Group(); // (wobble = rotation about the base centre, applied on root's child order: root → wob → tip)
  root.remove(tipG); root.add(wobG); wobG.add(tipG);
  let mir = null;
  if (mirror) {
    const mm = new THREE.MeshStandardMaterial({ color: C(color).multiplyScalar(0.55), roughness: 0.6, emissive: color, emissiveIntensity: 0.08, side: THREE.DoubleSide });
    mir = new THREE.Mesh(geo, mm); mir.matrixAutoUpdate = false; mir.name = 'infinity8Mirror'; mir.frustumCulled = false;
  }
  const R = new THREE.Matrix4().makeScale(1, -1, 1).premultiply(new THREE.Matrix4().makeTranslation(0, 2 * MAP.SEA_Y, 0));
  return {
    root, mirror: mir, mesh, mat, h, w, tube,
    set({ tip = 0, wobble = 0, y = 0 } = {}) {
      root.visible = true;
      tipG.rotation.z = -Math.PI / 2 * tip;
      wobG.rotation.z = wobble; wobG.position.y = y;
      if (mir) { root.updateMatrixWorld(true); mir.matrix.multiplyMatrices(R, mesh.matrixWorld); mir.matrixWorldNeedsUpdate = true; mir.visible = root.visible; }
    },
  };
}
export function makeHalo({ size = 0.9 } = {}) {
  const geo = new THREE.TubeGeometry(eightCurve(size, size * 0.62, size * 0.08), 120, size * 0.05, 8, true);
  geo.translate(0, -size / 2, 0); geo.rotateZ(Math.PI / 2); geo.rotateX(Math.PI / 2);   // lying flat (XZ), centred
  const mat = new THREE.MeshBasicMaterial({ color: C('#ffe7a6').multiplyScalar(1.15), toneMapped: false });
  const mesh = new THREE.Mesh(geo, mat);
  const glow = addSprite('#ffd27a', size * 1.6, 0.4, 62);
  const root = new THREE.Group(); root.name = 'halo'; root.add(mesh, glow);
  return {
    root, mesh,
    set(t = 0, k = 1) { root.visible = k > 0.002; mesh.rotation.y = t * 2.4; mesh.scale.setScalar(Math.max(0.001, k)); glow.material.opacity = 0.6 * clamp(k, 0, 1); root.position.y = (root.userData.y0 ?? root.position.y); },
  };
}
export function makeInfinite({ h = 2.4 } = {}) {
  const person = makeCutout('person', { h, aspect: 0.72, glow: 0.05, color: '#e8e4da' });
  const halo = makeHalo({ size: h * 0.36 });
  halo.root.position.y = h * 1.06; halo.root.userData.y0 = h * 1.06;
  const aura = addSprite('#ffe1a0', h * 1.7, 0.7, 58); aura.position.y = h * 0.55;
  const root = new THREE.Group(); root.name = 'infinite'; root.add(person.root, halo.root, aura);
  const plain = C('#ffffff'), gold = C('#ffe2a0');
  return {
    root, person, halo, aura,
    set({ glow = 0, halo: hk = 0, t = 0 } = {}) {
      root.visible = true;
      const g = clamp(glow, 0, 1);
      person.mat.emissive.copy(plain).lerp(gold, g); person.mat.emissiveIntensity = lerp(0.05, 0.42, g);
      person.mat.color.copy(plain).lerp(C('#fff1c8'), g);
      aura.material.opacity = 0.32 * g * (0.85 + 0.15 * Math.sin(t * 6)); aura.visible = g > 0.002;
      halo.set(t, ease.outBack(clamp(hk, 0, 1)));
    },
  };
}

// ═════════════════════════════════════════════ locker ══════════════════════════════════════════════════════════
export const LOCKER_COLORS = ['#ff5a5a', '#ffb21a', '#3ddc84', '#5ec8ff', '#b47cff'];
export function makeLocker() {
  const W = 4.0, H = 4.6, D = 0.95, T = 0.26;
  const root = new THREE.Group(); root.name = 'locker';
  const shell = new THREE.MeshStandardMaterial({ color: '#3a72c8', roughness: 0.32, metalness: 0.25 });
  const inside = new THREE.MeshStandardMaterial({ color: '#eef2fa', roughness: 0.75, emissive: '#fff4e0', emissiveIntensity: 0.2 });
  const trim = new THREE.MeshStandardMaterial({ color: '#ffe14a', roughness: 0.35, metalness: 0.2, emissive: '#ffd23a', emissiveIntensity: 0.4 });
  const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff2d0').multiplyScalar(1.3), toneMapped: false });
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); root.add(o); return o; };
  add(rbox(W, H, T * 0.6, 0.05), shell, 0, H / 2, -D / 2 + T * 0.3);
  add(new THREE.PlaneGeometry(W - 2 * T, H - 2 * T), inside, 0, H / 2, -D / 2 + T * 0.6 + 0.005);
  // thick bevelled frame (rounded boxes catch specular highlights on their edges)
  add(rbox(T, H, D, 0.1, 4), shell, -W / 2 + T / 2, H / 2, 0); add(rbox(T, H, D, 0.1, 4), shell, W / 2 - T / 2, H / 2, 0);
  add(rbox(W, T, D, 0.1, 4), shell, 0, H - T / 2, 0); add(rbox(W, T * 1.3, D, 0.1, 4), shell, 0, T * 0.65, 0);
  add(rbox(W - 2 * T, T * 0.55, D * 0.92, 0.06, 3), shell, 0, H * 0.55, 0);
  // the lit interior: a lamp strip under the top + under the shelf
  add(new THREE.BoxGeometry(W - 2 * T - 0.2, 0.06, 0.06), lamp, 0, H - T - 0.05, D / 2 - 0.2);
  add(new THREE.BoxGeometry(W - 2 * T - 0.2, 0.05, 0.05), lamp, 0, H * 0.55 - T * 0.3, D / 2 - 0.2);
  add(new THREE.BoxGeometry(W + 0.02, 0.08, 0.05), trim, 0, H * 0.55 + T * 0.3, D / 2 - 0.02);
  for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.07, H - 0.12, 0.05), trim, sx * (W / 2 - 0.02), H / 2, D / 2 + 0.005);
  add(new THREE.BoxGeometry(W - 0.12, 0.07, 0.05), trim, 0, H - 0.02, D / 2 + 0.005);
  shadows(root);
  const people = [];
  const floorY = T * 1.3, shelfY = H * 0.55 + T * 0.28;
  [[-1.15, floorY, 1.9], [0, floorY, 2.0], [1.15, floorY, 1.85], [-1.05, shelfY, 1.55], [0.1, shelfY, 1.6]].forEach(([x, y, h], i) => {
    const c = makeCutout('person', { h, aspect: 0.72, color: LOCKER_COLORS[i], glow: 0.28 });
    c.root.position.set(x, y, -0.05); root.add(c.root); people.push(c);
  });
  const note = makeCutout('musicNote', { h: 1.2, aspect: 0.75, color: '#ffe14a', glow: 0.4 }); note.root.position.set(1.25, shelfY, -0.05); root.add(note.root);
  return {
    root, people, note, w: W, h: H,
    set({ t = 0, bob = 0 } = {}) {
      root.visible = true;
      people.forEach((p, i) => { p.setPop(1); p.root.rotation.z = Math.sin(t * 9 + i * 1.3) * 0.04 * bob; });
      note.setPop(1); note.root.rotation.z = Math.sin(t * 7 + 2) * 0.06 * bob;
    },
  };
}

// ═════════════════════════════════════════════ 14 map pins ═════════════════════════════════════════════════════
// pins 1–5 sit a little south of the north coast so their heads clear the L08 counter + ticker block (y < 515)
export const PIN_SPOTS = [[-18, -35], [20, -32], [-36, -28.5], [-4, -26], [30, -22.5], [-24, -14], [-36, -4], [14, 0], [44.5, 6], [-14, 12], [24, 18], [-36, 26], [6, 40], [-12, 52]]
  .map(([x, z]) => V3(x, Math.max(heightAt(x, z), MAP.SEA_Y), z));
const _pinTex = new Map();
function pinTex(n, hi) {
  const k = `${n}${hi}`; if (_pinTex.has(k)) return _pinTex.get(k);
  const t = canvasTex(256, 352, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    const cx = W / 2, cy = 122, R = 104;
    g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 16; g.shadowOffsetY = 6;
    g.beginPath(); g.arc(cx, cy, R, Math.PI * 0.82, Math.PI * 2.18); g.lineTo(cx, H - 10); g.closePath();
    g.fillStyle = hi ? '#ffe14a' : '#ff3b3b'; g.fill(); g.shadowColor = 'transparent';
    g.lineWidth = 10; g.strokeStyle = '#15161b'; g.stroke();
    g.beginPath(); g.arc(cx, cy, R * 0.8, 0, TAU); g.fillStyle = '#ffffff'; g.fill();
    g.font = `${n > 9 ? 128 : 168}px ${LG}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#15161b'; g.fillText(String(n), cx, cy + 10);
  });
  _pinTex.set(k, t); return t;
}
export function makePins14({ scale = 10 } = {}) {
  const root = new THREE.Group(); root.name = 'pins14';
  const pins = PIN_SPOTS.map((p, i) => {
    const m = new THREE.SpriteMaterial({ map: pinTex(i + 1, i === 8), transparent: true, depthWrite: false, depthTest: false, fog: false });   // always on top of trees / roofs
    const s = new THREE.Sprite(m); s.center.set(0.5, 0.0); s.renderOrder = 80; s.scale.set(scale * 0.727, scale, 1);
    root.add(s); return { sprite: s, pos: p };
  });
  return {
    root, pins,
    /** pin i (0-based): k 0..1 drop from 14 m with a bounce (0 = hidden), s = extra scale (shrink them to dots: 0.25) */
    set(i, k, s = 1) {
      const P = pins[i]; const vis = k > 0.002; P.sprite.visible = vis; if (!vis) return;
      const u = clamp(k, 0, 1), drop = u < 0.6 ? 1 - ease.inQuad(u / 0.6) : 0, bounce = u >= 0.6 ? Math.sin((u - 0.6) / 0.4 * Math.PI) * 0.18 * (1 - u) * 4 : 0;
      P.sprite.position.copy(P.pos).add(V3(0, 0.2 + 14 * drop + 2.4 * bounce, 0));
      P.sprite.scale.set(scale * 0.727 * s, scale * s, 1); P.sprite.material.opacity = clamp(u * 3, 0, 1);
    },
    hideAll() { for (const p of pins) p.sprite.visible = false; },
  };
}

// ═════════════════════════════════════════════ storm split ═════════════════════════════════════════════════════
const CURT_V = `varying vec3 vW; varying float vY; void main(){ vY = position.y; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const CURT_F = `precision highp float; varying vec3 vW; varying float vY; uniform float uK, uT; uniform vec3 uColor, uEdge; uniform vec4 uOther;
void main(){ if (length(vW.xz - uOther.xy) < uOther.z - 0.4) discard;
  float a = pow(1.0 - clamp(vY, 0.0, 1.0), 1.6); float streak = 0.75 + 0.25 * sin(atan(vW.z, vW.x) * 60.0 + uT * 2.0 + vY * 6.0);
  vec3 c = mix(uColor, uEdge, smoothstep(0.25, 0.0, vY)) * a * streak * uK; gl_FragColor = vec4(c, 1.0); }`;
export function makeStormSplit() {
  const root = new THREE.Group(); root.name = 'stormSplit';
  const mk = () => {
    const g = new THREE.CylinderGeometry(1, 1, 1, 96, 1, true); g.translate(0, 0.5, 0);
    const m = new THREE.ShaderMaterial({ vertexShader: CURT_V, fragmentShader: CURT_F, uniforms: { uK: { value: 0 }, uT: { value: 0 }, uColor: { value: C('#9a5cff').multiplyScalar(1.2) }, uEdge: { value: C('#ffffff').multiplyScalar(1.6) }, uOther: { value: new THREE.Vector4(0, 0, 0, 0) } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
    const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 45; mesh.frustumCulled = false; root.add(mesh); return mesh;
  };
  const walls = [mk(), mk()];
  return {
    root, walls,
    set({ c1 = [0, 0], r1 = 30, c2 = null, r2 = null, blend = null, tint = 1, wallH = 0, wallK = 1, t = 0 } = {}) {
      const A = c2 || c1, rB = r2 ?? r1;
      GROUND_FX.uSA.value.set(c1[0], c1[1], A[0], A[1]);
      GROUND_FX.uSB.value.set(r1, rB, blend ?? 0.6 * Math.min(r1, rB), tint);
      root.visible = wallH > 0.01 && wallK > 0.002;
      const same = Math.hypot(A[0] - c1[0], A[1] - c1[1]) < 0.01 && Math.abs(rB - r1) < 0.01;
      [[c1, r1, A, rB], [A, rB, c1, r1]].forEach(([c, r, oc, or], i) => {
        const w = walls[i]; w.visible = root.visible && !(i === 1 && same);
        w.position.set(c[0], 0, c[1]); w.scale.set(r, wallH, r);
        const u = w.material.uniforms; u.uK.value = wallK * tint; u.uT.value = t; u.uOther.value.set(oc[0], oc[1], same ? 0 : or, 0);
      });
    },
  };
}

// ═════════════════════════════════════════════ trophy, blasters ═════════════════════════════════════════════════
export function makeTrophy({ h = 3 } = {}) { return makeCutout('trophy', { h, aspect: 0.82, glow: 0.55 }); }
const BLASTER = { long: ['blasterLong', 2.6, '#3a4152', '#ff8a1f'], short: ['blasterShort', 1.25, '#3a4152', '#3ddc84'], stubby: ['blasterStubby', 1.6, '#3a4152', '#5ec8ff'] };
export function makeBlaster(kind = 'long', { h = 1, glow = 0.25, color, accent, rim = true } = {}) {
  const [sil, aspect, c, a] = BLASTER[kind];
  return makeCutout(sil, { h, aspect, color: color || c, accent: accent || a, glow, rim });
}

// ═════════════════════════════════════════════ loadout cards ═══════════════════════════════════════════════════
const _ldTex = new Map();
function loadoutTex(kind) {
  if (_ldTex.has(kind)) return _ldTex.get(kind);
  const t = canvasTex(256, 320, (g, W, H) => {
    g.fillStyle = '#141826'; g.fillRect(0, 0, W, H);
    const grd = g.createRadialGradient(W / 2, H * 0.45, 10, W / 2, H * 0.45, W * 0.7); grd.addColorStop(0, 'rgba(255,214,120,0.35)'); grd.addColorStop(1, 'rgba(255,214,120,0)');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    g.strokeStyle = GOLD; g.lineWidth = 12; g.beginPath(); g.roundRect(10, 10, W - 20, H - 20, 26); g.stroke();
    const [sil, asp] = { long: ['blasterLong', 2.6], short: ['blasterShort', 1.25], stubby: ['blasterStubby', 1.6], bottle: ['bottle', 0.7], bandage: ['bandage', 1.0] }[kind];
    const bw = W * 0.78, bh = Math.min(H * 0.6, bw / asp);
    g.save(); g.translate((W - bw) / 2, (H - bh) / 2); SIL[sil](g, bw, bh, { color: kind === 'bottle' ? '#5ec8ff' : (kind === 'bandage' ? '#f4f1e8' : '#e9ecf4'), accent: kind === 'bandage' ? '#c9c2b0' : '#ffcf5a' }); g.restore();
  });
  _ldTex.set(kind, t); return t;
}
export const LOADOUT = ['long', 'short', 'stubby', 'bottle', 'bandage'];
export function makeLoadoutCards() {
  const root = new THREE.Group(); root.name = 'loadoutCards';
  const edgeM = new THREE.MeshStandardMaterial({ color: '#c99a3a', roughness: 0.4, metalness: 0.5, emissive: '#7a5410', emissiveIntensity: 0.25 });
  // card back: a dark face with a gold border (never reads as a blank, blown-out rectangle)
  const backTex = canvasTex(128, 160, (g, W, H) => { g.fillStyle = '#121624'; g.fillRect(0, 0, W, H); g.strokeStyle = GOLD; g.lineWidth = 8; g.beginPath(); g.roundRect(6, 6, W - 12, H - 12, 14); g.stroke();
    g.font = `64px ${LG}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(255,216,138,0.55)'; g.fillText('?', W / 2, H / 2 + 4); });
  const backM = new THREE.MeshStandardMaterial({ map: backTex, emissive: '#ffffff', emissiveMap: backTex, emissiveIntensity: 0.35, roughness: 0.6 });
  const cards = LOADOUT.map((k) => {
    const g = new THREE.Group();
    const tex = loadoutTex(k);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.25), new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.75, roughness: 0.6 }));
    face.position.z = 0.031;
    const back = new THREE.Mesh(rbox(1.04, 1.29, 0.06, 0.04, 2), edgeM);
    const backFace = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.25), backM); backFace.rotation.y = Math.PI; backFace.position.z = -0.031;
    g.add(back, face, backFace); root.add(g); return g;
  });
  const _c = V3(), _p = V3();
  return {
    root, cards,
    /** center = the figure's feet (Vector3), u 0..1 (orbit → row), camPos = camera spec position, t = time, h = figure height */
    pose(center, u, camPos, t = 0, h = 2.4, spacing = 1.12) {
      root.visible = true;
      const C0 = toV(center); _c.copy(camPos ? toV(camPos) : C0.clone().add(V3(0, 2, 8)));
      const yaw = Math.atan2(_c.x - C0.x, _c.z - C0.z);
      const fwdR = V3(Math.cos(yaw), 0, -Math.sin(yaw));             // camera-right on the ground
      cards.forEach((g, i) => {
        const orb = clamp(u / 0.7, 0, 1), snap = ease.outBack(clamp((u - 0.68) / 0.32, 0, 1));
        const a = yaw + Math.PI + orb * TAU + i * TAU / 5;
        const R = lerp(0.4, 1.55, ease.outCubic(clamp(orb * 3, 0, 1)));
        const op = V3(C0.x + Math.sin(a) * R, C0.y + h * 0.55 + 0.25 * Math.sin(orb * TAU + i), C0.z + Math.cos(a) * R);
        _p.copy(C0).addScaledVector(fwdR, (i - 2) * spacing).add(V3(0, h * 1.32 + 0.55, 0));
        g.position.copy(op).lerp(_p, snap);
        g.position.y += snap >= 1 ? 0.05 * Math.sin(t * 3 + i) : 0;
        g.rotation.set(0, yaw + 0.3 * (1 - snap) * Math.sin(a - yaw), 0);   // billboarded: the faces read the whole time
        g.scale.setScalar(lerp(0.75, 1, ease.outCubic(clamp(u * 4, 0, 1))));
        g.visible = u > 0.001;
      });
    },
  };
}

// ═════════════════════════════════════════════ shield bubble ═══════════════════════════════════════════════════
const SH_V = `varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vP = normalize(position); vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`;
const SH_F = `precision highp float; varying vec3 vN; varying vec3 vV; varying vec3 vP; uniform float uK, uRip, uT; uniform vec3 uColor, uRim;
void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); float rim = pow(f, 2.2);
  float hex = 0.5 + 0.5 * sin(vP.x * 40.0 + uT) * sin(vP.y * 40.0) * sin(vP.z * 40.0 - uT * 0.7);
  float rip = uRip > 0.0 && uRip < 1.0 ? exp(-pow((vP.y - mix(-1.0, 1.0, uRip)) * 9.0, 2.0)) * (1.0 - uRip) : 0.0;
  vec3 c = uColor * (0.12 + 0.18 * hex) + uRim * rim * 1.6 + uRim * rip * 1.8; gl_FragColor = vec4(c * uK, 1.0); }`;
export function makeShieldBubble({ r = 1.8 } = {}) {
  const m = new THREE.ShaderMaterial({ vertexShader: SH_V, fragmentShader: SH_F, uniforms: { uK: { value: 0 }, uRip: { value: 0 }, uT: { value: 0 }, uColor: { value: C('#3aa8ff') }, uRim: { value: C('#9fdcff').multiplyScalar(1.2) } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 24), m); mesh.renderOrder = 55;
  const root = new THREE.Group(); root.name = 'shieldBubble'; root.add(mesh);
  return {
    root, mesh, r,
    set({ k = 0, ripple = 0, t = 0 } = {}) {
      root.visible = k > 0.002;
      const e = ease.outBack(clamp(k, 0, 1));
      mesh.scale.setScalar(Math.max(0.01, lerp(0.15, 1, e)));
      m.uniforms.uK.value = clamp(k * 1.4, 0, 1); m.uniforms.uRip.value = ripple; m.uniforms.uT.value = t;
    },
  };
}

// ═════════════════════════════════════════════ chest ═══════════════════════════════════════════════════════════
export function makeChest() {
  const root = new THREE.Group(); root.name = 'chest';
  const wood = new THREE.MeshStandardMaterial({ color: '#c48a52', roughness: 0.6, emissive: '#3a2210', emissiveIntensity: 0.25 });
  const band = new THREE.MeshStandardMaterial({ color: '#ffcf4a', roughness: 0.25, metalness: 0.5, emissive: '#ffb21a', emissiveIntensity: 0.55 });
  const glowM = new THREE.MeshBasicMaterial({ color: '#000000', toneMapped: false });
  const W = 1.6, H = 0.95, D = 1.05;
  const body = new THREE.Mesh(rbox(W, H, D, 0.07), wood); body.position.y = H / 2;
  const inner = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.16, D - 0.16), glowM); inner.rotation.x = -Math.PI / 2; inner.position.y = H - 0.02;
  const lidPivot = new THREE.Group(); lidPivot.position.set(0, H, -D / 2);
  const lid = new THREE.Mesh(rbox(W, 0.36, D, 0.08), wood); lid.position.set(0, 0.18, D / 2);
  lidPivot.add(lid);
  for (const x of [-W * 0.32, W * 0.32]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.16, H + 0.02, D + 0.05), band); b.position.set(x, H / 2, 0); root.add(b);
    const lb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.38, D + 0.05), band); lb.position.set(x, 0.18, D / 2); lidPivot.add(lb);
  }
  const rimB = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, 0.1, D + 0.04), band); rimB.position.y = H - 0.05; root.add(rimB);
  const lock = makePadlock({ size: 0.84 }); lock.root.position.set(0, H - 0.12, D / 2 + 0.2);
  lock.bodyM.emissive.set('#ffb030'); lock.bodyM.emissiveIntensity = 0.6;
  const spill = addSprite('#ffd27a', 2.2, 1.0, 64); spill.position.y = H + 0.4;
  // the open state: a short upward light shaft (the lid stays readable) instead of a glow disc
  const shaftTex = canvasTex(16, 128, (g, w, h) => { const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, 'rgba(255,236,170,1)'); gr.addColorStop(0.35, 'rgba(255,220,140,0.45)'); gr.addColorStop(1, 'rgba(255,210,120,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const shaftM = new THREE.MeshBasicMaterial({ map: shaftTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, opacity: 0 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.5, 3.4, 20, 1, true), shaftM); shaft.position.y = H + 1.7; shaft.renderOrder = 63;
  root.add(body, inner, lidPivot, lock.root, spill, shaft);
  shadows(root); inner.castShadow = false; shaft.castShadow = false;
  return {
    root, lock,
    set({ lid: lk = 0, lock: lp = 0, glow = 0, t = 0 } = {}) {
      root.visible = true;
      lidPivot.rotation.x = -1.9 * ease.outBack(clamp(lk, 0, 1));
      const u = clamp(lp, 0, 1);
      lock.root.visible = u < 0.999;
      lock.root.position.set(0.9 * u, H - 0.12 + 1.8 * Math.sin(u * Math.PI * 0.8) + (u > 0.5 ? -1.6 * (u - 0.5) : 0), D / 2 + 0.2 + 1.4 * u);
      lock.root.rotation.set(-3 * u, 0, 5 * u);
      lock.set({ open: clamp(u * 3, 0, 1), glow: u > 0 ? 0 : 0.7 + 0.15 * Math.sin(t * 6) });
      const g = clamp(glow, 0, 1.5);
      glowM.color.set('#ffd89a').multiplyScalar(2.2 * g);
      spill.material.opacity = 0.18 * clamp(g, 0, 1); spill.visible = g > 0.002;
      shaftM.opacity = 0.75 * clamp(g, 0, 1) * (0.9 + 0.1 * Math.sin(t * 9)); shaft.visible = g > 0.002;
      shaft.scale.set(1, lerp(0.3, 1, ease.outCubic(clamp(g, 0, 1))), 1); shaft.position.y = H + 1.7 * shaft.scale.y;
    },
  };
}

// ═════════════════════════════════════════════ vault door ══════════════════════════════════════════════════════
let _doorTex = null;
function doorTex() {
  if (_doorTex) return _doorTex;
  _doorTex = canvasTex(256, 256, (g, W, H) => {
    g.fillStyle = '#8f8c86'; g.fillRect(0, 0, W, H);
    const r = rng(5); for (let k = 0; k < 900; k++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)'; g.fillRect(r() * W, r() * H, 3, 3); }
    g.strokeStyle = 'rgba(30,28,26,0.55)'; for (const [rr, lw] of [[0.44, 10], [0.3, 7], [0.14, 6]]) { g.lineWidth = lw; g.beginPath(); g.arc(W / 2, H / 2, W * rr, 0, TAU); g.stroke(); }
    g.lineWidth = 6; for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; g.beginPath(); g.moveTo(W / 2 + Math.cos(a) * W * 0.14, H / 2 + Math.sin(a) * H * 0.14); g.lineTo(W / 2 + Math.cos(a) * W * 0.3, H / 2 + Math.sin(a) * H * 0.3); g.stroke(); }
  });
  return _doorTex;
}
export function makeVaultDoor() {
  const root = new THREE.Group(); root.name = 'vaultDoor';
  const earth = new THREE.MeshStandardMaterial({ color: '#6f8f4e', roughness: 0.95, flatShading: true });
  const stone = new THREE.MeshStandardMaterial({ color: '#77746e', roughness: 0.85 });
  const mound = new THREE.Mesh(new THREE.SphereGeometry(3.6, 20, 10, 0, TAU, 0, Math.PI / 2), earth); mound.scale.set(1.15, 0.62, 1); mound.position.z = -1.4;
  const portal = new THREE.Mesh(rbox(3.4, 2.9, 1.2, 0.12), stone); portal.position.set(0, 1.45, 1.35);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.2, 10, 40), stone); ring.position.set(0, 1.35, 1.98);
  const holeM = new THREE.MeshBasicMaterial({ color: '#0a0806', toneMapped: false });
  const hole = new THREE.Mesh(new THREE.CircleGeometry(1.08, 40), holeM); hole.position.set(0, 1.35, 1.96);
  const doorM = new THREE.MeshStandardMaterial({ map: doorTex(), roughness: 0.8 });
  const doorG = new THREE.CylinderGeometry(1.1, 1.1, 0.38, 40); doorG.rotateX(Math.PI / 2);
  const door = new THREE.Mesh(doorG, [stone, doorM, stone]); door.position.set(0, 1.35, 2.1);
  const spill = addSprite('#ffd27a', 3.2, 1.6, 63); spill.position.set(0, 1.35, 2.4);
  const beamM = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const beamG = new THREE.CylinderGeometry(1.0, 1.5, 2.6, 24, 1, true); beamG.rotateX(Math.PI / 2); beamG.translate(0, 0, 1.3);
  const beam = new THREE.Mesh(beamG, beamM); beam.position.set(0, 1.3, 2.0); beam.renderOrder = 62;
  const light = new THREE.PointLight('#ffd8a0', 0, 14, 1.4); light.position.set(0, 1.0, 4.2);
  root.add(mound, portal, ring, hole, door, spill, beam, light);
  shadows(root); beam.castShadow = hole.castShadow = false;
  return {
    root,
    set({ open = 0, glow = null } = {}) {
      root.visible = true;
      const u = clamp(open, 0, 1), e = ease.inOutCubic(u);
      door.position.x = 2.45 * e; door.rotation.z = -2.45 * e / 1.1;
      const g = glow ?? u;
      holeM.color.set('#ffcf7a').multiplyScalar(0.75 * g).add(C('#0a0806'));
      spill.material.opacity = 0.32 * g; spill.visible = g > 0.002;
      beamM.color.set('#ffcf7a').multiplyScalar(0.1 * g); beam.visible = g > 0.002;
      light.intensity = 4 * g;
    },
  };
}

// ═════════════════════════════════════════════ tower ═══════════════════════════════════════════════════════════
export function makeTower() {
  const root = new THREE.Group(); root.name = 'tower';
  const stone = new THREE.MeshStandardMaterial({ color: '#7d8494', roughness: 0.65, metalness: 0.05 });
  const edgeM = new THREE.MeshBasicMaterial({ color: C('#ffe1a0').multiplyScalar(1.4), toneMapped: false });
  const shaftG = new THREE.CylinderGeometry(0.62, 1.0, 8.2, 4, 1); shaftG.rotateY(Math.PI / 4); shaftG.translate(0, 4.1, 0);
  const shaft = new THREE.Mesh(shaftG, stone);
  const capG = new THREE.ConeGeometry(0.62, 0.85, 4); capG.rotateY(Math.PI / 4); capG.translate(0, 8.2 + 0.42, 0);
  const cap = new THREE.Mesh(capG, edgeM);
  const base = new THREE.Mesh(rbox(2.6, 0.5, 2.6, 0.08), stone); base.position.y = 0.25;
  const ringM = new THREE.MeshBasicMaterial({ color: C('#fff0c8').multiplyScalar(1.6), toneMapped: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.075, 8, 96), ringM); ring.rotation.x = Math.PI / 2; ring.position.y = 8.0;
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.04, 6, 96), ringM); ring2.rotation.x = Math.PI / 2; ring2.position.y = 8.0;
  const glow = addSprite('#ffd27a', 5, 0.9, 61); glow.position.y = 8.2;
  const motes = []; for (let i = 0; i < 10; i++) { const s = addSprite('#fff0c8', 0.5, 3, 62); motes.push(s); root.add(s); }
  const light = new THREE.PointLight('#ffdca8', 0, 22, 1.5); light.position.y = 8.2;
  root.add(shaft, cap, base, ring, ring2, glow, light);
  shadows(root); for (const o of [cap, ring, ring2]) o.castShadow = false;
  return {
    root,
    set({ t = 0, k = 1 } = {}) {
      root.visible = true;
      ring.rotation.set(Math.PI / 2 + 0.18 * Math.sin(t * 0.7), 0.12 * Math.cos(t * 0.6), t * 0.9); ring.position.y = 8.0 + 0.15 * Math.sin(t * 1.4);
      ring2.rotation.set(Math.PI / 2 - 0.14 * Math.sin(t * 0.8 + 1), 0, -t * 1.3); ring2.position.y = 8.0 + 0.15 * Math.sin(t * 1.4 + 1);
      ringM.color.set('#fff0c8').multiplyScalar(1.6 * k);
      glow.material.opacity = 0.4 * k; light.intensity = 14 * k;
      motes.forEach((s, i) => { const a = t * 0.9 + i / 10 * TAU; s.position.set(Math.cos(a) * 1.75, 8.0 + 0.2 * Math.sin(t * 2 + i), Math.sin(a) * 1.75); s.material.opacity = k * (0.5 + 0.5 * Math.sin(t * 3 + i * 2)); });
    },
  };
}

// ═════════════════════════════════════════════ vault room ══════════════════════════════════════════════════════
let _stoneTex = null;
function stoneTex() {
  if (_stoneTex) return _stoneTex;
  _stoneTex = canvasTex(512, 512, (g, W, H) => {
    g.fillStyle = '#3a3836'; g.fillRect(0, 0, W, H);
    const r = rng(8); const bh = 64;
    for (let row = 0; row < H / bh; row++) {
      let x = row % 2 ? -60 : 0;
      while (x < W) { const bw = 110 + r() * 70; const v = 50 + Math.floor(r() * 22); g.fillStyle = `rgb(${v},${v - 2},${v - 5})`; g.fillRect(x + 3, row * bh + 3, bw - 6, bh - 6); x += bw; }
    }
    for (let k = 0; k < 2000; k++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.05)'; g.fillRect(r() * W, r() * H, 2, 2); }
  }, { repeat: true });
  return _stoneTex;
}
const BEAMV_F = `precision highp float; varying vec3 vN; varying vec3 vV; varying float vY; uniform float uK, uH, uPow; uniform vec3 uColor;
void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), uPow); float a = (1.0 - smoothstep(0.0, uH, vY)) * smoothstep(0.0, 0.3, vY); gl_FragColor = vec4(uColor * f * a * uK, 1.0); }`;
export function makeVaultRoom({ at = V3(-250, 0.3, 250) } = {}) {
  const root = new THREE.Group(); root.name = 'vaultRoom'; root.position.copy(at);
  const W = 10, H = 4.6, D = 12;
  const tex = stoneTex(); tex.repeat.set(3, 1.4);
  const wallM = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.BackSide });
  const floorTex = tex.clone(); floorTex.repeat.set(3, 3.6); floorTex.needsUpdate = true;
  const box = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), [wallM, wallM, new THREE.MeshStandardMaterial({ color: '#201e1c', roughness: 1, side: THREE.BackSide }), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.85, side: THREE.BackSide }), wallM, wallM]);
  box.position.y = H / 2; box.receiveShadow = true;
  root.add(box);
  const pedM = new THREE.MeshStandardMaterial({ color: '#6d6a64', roughness: 0.7 });
  const trimM = new THREE.MeshStandardMaterial({ color: '#e0b04a', roughness: 0.35, metalness: 0.4, emissive: '#5a3a00', emissiveIntensity: 0.4 });
  const spots = [V3(0, 0, -0.6), V3(-2.5, 0, -3.7), V3(2.5, 0, -3.7)];
  const pedestals = [], beams = [], tops = [];
  spots.forEach((p, i) => {
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.85, 1.1, 8), pedM); ped.position.set(p.x, 0.55, p.z);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.1, 8), trimM); rim.position.set(p.x, 1.12, p.z);
    root.add(ped, rim); pedestals.push(ped);
    const bm = new THREE.ShaderMaterial({ vertexShader: COL_V, fragmentShader: BEAMV_F, uniforms: { uK: { value: 1 }, uH: { value: 3.4 }, uPow: { value: 3.0 }, uColor: { value: C('#ffdca0').multiplyScalar(i ? 0.035 : 0.06) } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
    const bg = new THREE.CylinderGeometry(0.42, 0.6, 3.4, 24, 1, true); bg.translate(0, 1.7, 0);
    const beam = new THREE.Mesh(bg, bm); beam.position.set(p.x, 1.15, p.z); beam.renderOrder = 60; root.add(beam); beams.push(beam);
    tops.push(V3(p.x, 1.17, p.z));
  });
  shadows(root); box.castShadow = false;
  const blasters = { long: makeBlaster('long', { h: 0.85, glow: 0.6 }), short: makeBlaster('short', { h: 0.75, glow: 0.45 }), stubby: makeBlaster('stubby', { h: 0.75, glow: 0.45 }) };
  [['long', 0], ['short', 1], ['stubby', 2]].forEach(([k, i]) => { const b = blasters[k]; b.root.position.copy(tops[i]).add(V3(0, 0.75, 0)); b.mat.side = THREE.DoubleSide; root.add(b.root); });
  const glowS = addSprite('#ffd27a', 2.0, 0.6, 61); glowS.position.copy(tops[0]).add(V3(0, 1.1, 0)); root.add(glowS);
  const light = new THREE.PointLight('#ffd6a0', 0, 18, 1.2); light.position.set(0, 3.4, 0.6);
  const fillL = new THREE.PointLight('#c8b4ff', 0, 22, 1.2); fillL.position.set(0, 3.8, 4.4);
  const sconces = [];
  for (const [x, z] of [[-4.9, -1], [4.9, -1], [-4.9, 3.5], [4.9, 3.5]]) { const s = addSprite('#ffb85a', 0.7, 1.8, 61); s.position.set(x * 0.98, 2.9, z); sconces.push(s); root.add(s); }
  root.add(light, fillL);
  return {
    root, center: at.clone().add(V3(0, 1.8, 0)), pedestals: tops.map((p) => p.clone().add(at)), blasters, light, size: [W, H, D],
    set({ t = 0, glow = 1, pulse = 0 } = {}) {
      root.visible = true;
      const pk = 1 + 1.4 * pulse;
      beams.forEach((b, i) => { b.material.uniforms.uK.value = glow * (i ? 0.7 : pk); });
      [['long', 0], ['short', 1], ['stubby', 2]].forEach(([k, i]) => { const b = blasters[k]; b.root.position.set(tops[i].x, tops[i].y + 0.62 + 0.08 * Math.sin(t * 1.6 + i), tops[i].z); b.root.rotation.y = t * (i ? 0.5 : 0.7) + i; b.setPop(1); b.mat.emissiveIntensity = (i ? 0.45 : 0.6) * glow * (i ? 1 : pk); });
      glowS.material.opacity = 0.35 * glow * pk; light.intensity = 16 * glow * (0.85 + 0.15 * pk); fillL.intensity = 7;
      sconces.forEach((s, i) => { s.material.opacity = 0.9 * (0.85 + 0.15 * Math.sin(t * 7 + i * 2.1)); });
    },
  };
}

// ═════════════════════════════════════════════ hammer ══════════════════════════════════════════════════════════
export function makeHammer({ h = 3 } = {}) {
  const s = h / 3;
  const root = new THREE.Group(); root.name = 'hammer';
  const headM = new THREE.MeshStandardMaterial({ color: '#c9d1de', roughness: 0.25, metalness: 0.5, emissive: '#9fd0ff', emissiveIntensity: 0 });
  const rimM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#bfe6ff').multiplyScalar(1.6), toneMapped: false });
  const handM = new THREE.MeshStandardMaterial({ color: '#8f6442', roughness: 0.6 });
  const capM = new THREE.MeshStandardMaterial({ color: '#8e96a4', roughness: 0.35, metalness: 0.5 });
  const head = new THREE.Mesh(rbox(1.5 * s, 0.95 * s, 0.95 * s, 0.1 * s, 3), headM); head.position.y = 0.475 * s;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.15 * s, 0.17 * s, 1.85 * s, 16), handM); handle.position.y = (0.95 + 0.925) * s;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * s, 0.22 * s, 0.16 * s, 16), capM); collar.position.y = 1.0 * s;
  const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.21 * s, 0.21 * s, 0.2 * s, 16), capM); pommel.position.y = (0.95 + 1.85 + 0.1) * s;
  const aura = addSprite('#bfe3ff', 4.6 * s, 1.6, 61); aura.position.y = 0.9 * s;
  // emissive rim: glowing bands round both striking faces of the head (reads against the night + through the dome)
  const rims = [-1, 1].map((sx) => { const r = new THREE.Mesh(rbox(0.07 * s, 1.0 * s, 1.0 * s, 0.03 * s, 2), rimM); r.position.set(sx * 0.73 * s, 0.475 * s, 0); return r; });
  const band = new THREE.Mesh(new THREE.BoxGeometry(1.52 * s, 0.06 * s, 0.97 * s), rimM); band.position.y = 0.475 * s;
  root.add(head, handle, collar, pommel, aura, ...rims, band);
  shadows(root); for (const r of [...rims, band]) r.castShadow = false;
  return {
    root, head, headM, h,
    set({ glow = 0 } = {}) {
      root.visible = true;
      headM.emissiveIntensity = 0.12 + 0.9 * glow; aura.material.opacity = 0.7 * clamp(glow, 0, 1); aura.visible = glow > 0.002;
      rimM.color.set('#bfe6ff').multiplyScalar(1.2 + 1.6 * clamp(glow, 0, 1.5));
    },
  };
}

// ═════════════════════════════════════════════ seal dome ═══════════════════════════════════════════════════════
const DOME_V = `varying vec3 vN; varying vec3 vV; varying vec3 vL; void main(){ vL = position; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`;
const DOME_F = `precision highp float; varying vec3 vN; varying vec3 vV; varying vec3 vL; uniform float uK, uCrack, uR, uT, uFlash; uniform vec3 uColor, uRim, uCrackCol, uSeed;
vec2 h2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
float edge(vec2 p){ vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); vec2 r = g + h2(i + g) - f; float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
  return sqrt(d2) - sqrt(d1); }
void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); float rim = pow(f, 2.4);
  vec3 c = uColor * 0.05 + uRim * rim * 0.65;
  if (uCrack > 0.001) { vec3 n = normalize(vL); vec2 sp = vec2(atan(n.z, n.x) * 3.2, acos(clamp(n.y, -1.0, 1.0)) * 5.0);
    float e = edge(sp); float line = smoothstep(0.05, 0.0, e); float reach = acos(clamp(dot(n, normalize(uSeed)), -1.0, 1.0));
    float rev = smoothstep(uCrack * 3.4, uCrack * 3.4 - 0.25, reach); c += uCrackCol * line * rev * (1.25 + 0.35 * sin(uT * 30.0 + reach * 9.0)); }
  c += uRim * uFlash;
  gl_FragColor = vec4(c * uK, 1.0); }`;
export function makeSealDome({ r = 2.4 } = {}) {
  const root = new THREE.Group(); root.name = 'sealDome';
  const u = { uK: { value: 1 }, uCrack: { value: 0 }, uR: { value: r }, uT: { value: 0 }, uFlash: { value: 0 }, uColor: { value: C('#7cc8ff') }, uRim: { value: C('#bfe6ff').multiplyScalar(1.1) }, uCrackCol: { value: C('#fff1c8') }, uSeed: { value: V3(0, 0.25, 1) } };
  const mat = new THREE.ShaderMaterial({ vertexShader: DOME_V, fragmentShader: DOME_F, uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
  const shards = [];
  const NP = 10, NT = 4, rr = rng(222);
  for (let i = 0; i < NP; i++) for (let j = 0; j < NT; j++) {
    const p0 = i / NP * TAU, pl = TAU / NP, t0 = j / NT * Math.PI / 2, tl = Math.PI / 2 / NT;
    const g = new THREE.SphereGeometry(r, 6, 4, p0, pl, t0, tl);
    const pc = p0 + pl / 2, tc = t0 + tl / 2;
    const n = V3(-Math.cos(pc) * Math.sin(tc), Math.cos(tc), Math.sin(pc) * Math.sin(tc));   // SphereGeometry's own parametrisation
    const m = new THREE.Mesh(g, mat); m.renderOrder = 56; m.frustumCulled = false;
    shards.push({ m, n, sp: 6 + rr() * 6, up: 2 + rr() * 4, axis: V3(rr() - 0.5, rr() - 0.5, rr() - 0.5).normalize(), spin: 4 + rr() * 8 });
    root.add(m);
  }
  // base ring + 22 pips
  const baseM = new THREE.MeshStandardMaterial({ color: '#2a2e38', roughness: 0.5, metalness: 0.4 });
  const base = new THREE.Mesh(new THREE.TorusGeometry(r + 0.05, 0.16, 8, 64), baseM); base.rotation.x = Math.PI / 2; base.position.y = 0.06;
  const pipM = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  const pips = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 10, 6), pipM, 22);
  const M = new THREE.Matrix4();
  for (let i = 0; i < 22; i++) { const a = Math.PI / 2 + i / 22 * TAU; M.makeTranslation(Math.cos(a) * (r + 0.32), 0.12, Math.sin(a) * (r + 0.32)); pips.setMatrixAt(i, M); pips.setColorAt(i, C('#222631')); }
  const lock = makePadlock({ size: 0.7 }); lock.root.position.set(0, 0.62, r + 0.22);
  root.add(base, pips, lock.root);
  base.receiveShadow = true;
  const _q = new THREE.Quaternion(), off = C('#2a2f3c'), on = C('#ffe14a').multiplyScalar(2.2), tmp = new THREE.Color();
  return {
    root, lock, r, shards,
    set({ pips: np = 0, crack = 0, burst = 0, lock: lk = 0, glow = 1, t = 0, flash = 0 } = {}) {
      root.visible = true;
      for (let i = 0; i < 22; i++) { const f = clamp(np - i, 0, 1); tmp.copy(off).lerp(on, f); pips.setColorAt(i, tmp); }
      pips.instanceColor.needsUpdate = true;
      const T = Math.max(0, burst);
      u.uCrack.value = clamp(crack, 0, 1) * (1 - smooth(T / 0.25) * 0.75); u.uT.value = t; u.uK.value = glow * (1 - 0.55 * smooth(T / 0.08)) * (1 - smooth((T - 0.1) / 0.7)); u.uFlash.value = flash;
      for (const s of shards) {
        if (T <= 0) { s.m.position.set(0, 0, 0); s.m.quaternion.identity(); s.m.visible = true; continue; }
        s.m.position.copy(s.n).multiplyScalar(s.sp * T); s.m.position.y += s.up * T - 4.9 * T * T;
        _q.setFromAxisAngle(s.axis, s.spin * T); s.m.quaternion.copy(_q);
        s.m.visible = T < 1.6 && s.m.position.y > -r * 1.5;
      }
      const lu = clamp(lk, 0, 1);
      lock.root.visible = lu < 0.999;
      // thrown out sideways (radially, low arc), never up into the frame top
      lock.root.position.set(0.5 * lu, 0.62 + 1.1 * Math.sin(lu * Math.PI * 0.85) - 0.6 * lu * lu, r + 0.22 + 5.0 * lu);
      lock.root.rotation.set(-2 * lu, 7 * lu, 3 * lu);
      lock.set({ open: clamp(lu * 4, 0, 1), glow: lu > 0 ? 0 : clamp(glow, 0, 1) * 0.8 });
    },
  };
}

// ═════════════════════════════════════════════ bolt (3D) ═══════════════════════════════════════════════════════
const BOLT_V = `attribute float aSide; attribute float aT; uniform float uWL; varying float vSide; void main(){ vSide = aSide; vec3 p = position; p.x += aSide * aT * uWL; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`;
const BOLT_F = `precision highp float; varying float vSide; uniform float uK; uniform vec3 uColor, uGlow; void main(){ float x = abs(vSide); float core = smoothstep(0.35, 0.0, x); float glow = pow(1.0 - x, 2.0) * 0.5; gl_FragColor = vec4((uColor * core * 3.0 + uGlow * glow) * uK, 1.0); }`;
function boltGeometry(seed) {
  const r = rng(seed), pos = [], side = [], tap = [], idx = [];
  const strand = (pts, w) => {
    const base = pos.length / 3;
    pts.forEach((p, i) => { const ww = w * (1 - 0.5 * i / pts.length); pos.push(p.x, p.y, 0, p.x, p.y, 0); side.push(-1, 1); tap.push(ww, ww); if (i < pts.length - 1) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
  };
  const main = []; let x = 0;
  for (let i = 0; i <= 18; i++) { const y = 1 - i / 18; x += (r() - 0.5) * 0.11; main.push({ x: i === 18 ? 0 : x * (1 - Math.pow(i / 18, 4)), y }); }
  strand(main, 1);
  for (let b = 0; b < 3; b++) {
    const s = 3 + Math.floor(r() * 10), pts = [main[s]]; let bx = main[s].x, by = main[s].y; const dir = r() < 0.5 ? -1 : 1;
    for (let k = 0; k < 6; k++) { bx += dir * (0.03 + r() * 0.05); by -= 0.03 + r() * 0.04; pts.push({ x: bx, y: by }); }
    strand(pts, 0.45);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1)); g.setAttribute('aT', new THREE.Float32BufferAttribute(tap, 1)); g.setIndex(idx);
  return g;
}
export function makeBolt3D() {
  const geos = [boltGeometry(11), boltGeometry(23), boltGeometry(37)];
  const mat = new THREE.ShaderMaterial({ vertexShader: BOLT_V, fragmentShader: BOLT_F, uniforms: { uK: { value: 0 }, uWL: { value: 0.02 }, uColor: { value: C('#ffffff') }, uGlow: { value: C('#9fd0ff').multiplyScalar(1.4) } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
  const mesh = new THREE.Mesh(geos[0], mat); mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.renderOrder = 90;
  const light = new THREE.PointLight('#cfe6ff', 0, 40, 1.2);
  const root = new THREE.Group(); root.name = 'bolt3D'; root.add(mesh, light);
  const _a = V3(), _b = V3(), _x = V3(), _y = V3(), _z = V3(), _m = new THREE.Matrix4();
  return {
    root, mesh,
    /** from (sky) → to (strike point); k 0..1; seed picks 1 of 3 shapes; camPos turns the ribbon to the lens; width m */
    set(from, to, k = 1, seed = 0, camPos = null, width = 1.4) {
      root.visible = k > 0.002; if (!root.visible) { light.intensity = 0; return; }
      mesh.geometry = geos[((seed % 3) + 3) % 3];
      _a.copy(toV(to)); _b.copy(toV(from));
      _y.subVectors(_b, _a); const L = _y.length(); _y.normalize();
      _z.copy(camPos ? toV(camPos) : V3(0, 0, 1).add(_a)).sub(_a); _z.addScaledVector(_y, -_z.dot(_y)).normalize();
      _x.crossVectors(_y, _z).normalize();
      _m.makeBasis(_x.multiplyScalar(L), _y.multiplyScalar(L), _z); _m.setPosition(_a);
      mesh.matrix.copy(_m); mesh.matrixWorldNeedsUpdate = true;
      mat.uniforms.uK.value = k; mat.uniforms.uWL.value = width / 2 / Math.max(L, 0.01); light.position.copy(_a).add(V3(0, 2, 0)); light.intensity = 260 * k;
    },
  };
}

// ═════════════════════════════════════════════ slab 3D (L02) ═══════════════════════════════════════════════════
export function slabCanvas(g, W, H, { n, name, sub = null }) {
  g.clearRect(0, 0, W, H);
  const r = 46;
  g.fillStyle = 'rgba(12,14,24,0.96)'; g.beginPath(); g.roundRect(8, 8, W - 16, H - 16, r); g.fill();
  g.lineWidth = 14; g.strokeStyle = '#ffe14a'; g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
  g.font = `${Math.round(H * 0.56)}px ${LG}`; g.lineWidth = H * 0.06; g.strokeStyle = '#000'; g.strokeText(String(n), W / 2, H * 0.6); g.fillStyle = '#ffe14a'; g.fillText(String(n), W / 2, H * 0.6);
  let fs = Math.round(H * 0.15); g.font = `900 ${fs}px ${NU}`; while (g.measureText(name).width > W - 80 && fs > 20) { fs -= 2; g.font = `900 ${fs}px ${NU}`; }
  g.fillStyle = '#ffffff'; g.fillText(name, W / 2, H * 0.84);
}
export function makeSlab3D({ n = 1, name = '? ? ? ? ?', w = 6.4 } = {}) {
  const h = w * 0.62;
  const tex = canvasTex(1024, 636, (g, W, H) => slabCanvas(g, W, H, { n, name }));
  const back = canvasTex(512, 318, (g, W, H) => { g.fillStyle = '#10121c'; g.beginPath(); g.roundRect(4, 4, W - 8, H - 8, 24); g.fill(); g.lineWidth = 8; g.strokeStyle = '#ffe14a'; g.stroke(); });
  const root = new THREE.Group(); root.name = 'slab3D';
  const flipG = new THREE.Group(); root.add(flipG);
  const fm = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.5, roughness: 0.6, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.55 });
  const front = new THREE.Mesh(new THREE.PlaneGeometry(w, h), fm); front.position.z = 0.09;
  const bm = new THREE.MeshStandardMaterial({ map: back, roughness: 0.6, emissive: '#ffffff', emissiveMap: back, emissiveIntensity: 0.3 });
  const bk = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.99, h * 0.99), bm); bk.rotation.y = Math.PI; bk.position.z = -0.09;
  const edge = new THREE.Mesh(rbox(w * 0.985, h * 0.97, 0.16, 0.12), new THREE.MeshStandardMaterial({ color: '#0e1018', roughness: 0.5 }));
  flipG.add(edge, front, bk);
  shadows(flipG);
  const light = new THREE.PointLight('#ffe9b0', 0, w * 3, 1.5); light.position.set(0, 0, -0.8); root.add(light);
  return {
    root, flipG, w, h, light,
    /** flip 0..1, glow 0..1 (face brightness), lit = light thrown on what is behind it (0 = none) */
    set({ flip = 0, glow = 0, lit = 0 } = {}) { root.visible = true; flipG.rotation.y = Math.PI * flip; fm.emissiveIntensity = 0.55 + 1.2 * glow; light.intensity = 40 * lit; },
  };
}

// ═════════════════════════════════════════════ ripple, scorch ═══════════════════════════════════════════════════
export function makeRipple() {
  const m = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const g = new THREE.RingGeometry(0.9, 1, 96, 1); g.rotateX(-Math.PI / 2);
  const a = new THREE.Mesh(g, m), b = new THREE.Mesh(g, m); a.renderOrder = b.renderOrder = 20;
  const root = new THREE.Group(); root.name = 'ripple'; root.add(a, b);
  return {
    root,
    set(center, radius, k) {
      root.visible = k > 0.002 && radius > 0.01; if (!root.visible) return;
      root.position.copy(toV(center)); root.position.y = MAP.SEA_Y + 0.03;
      a.scale.setScalar(radius); b.scale.setScalar(Math.max(0.01, radius * 0.62));
      m.color.set('#e8f6ff').multiplyScalar(1.4 * k);
    },
  };
}
export function makeScorch({ r = 2.6 } = {}) {
  const tex = canvasTex(256, 256, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    const grd = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2);
    grd.addColorStop(0, 'rgba(20,14,10,0.85)'); grd.addColorStop(0.62, 'rgba(26,18,12,0.75)'); grd.addColorStop(0.8, 'rgba(40,26,14,0.35)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
  });
  const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 });
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), m); disc.rotation.x = -Math.PI / 2; disc.renderOrder = 6;
  const em = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.72, r * 0.8, 64, 1), em); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; ring.renderOrder = 7;
  const root = new THREE.Group(); root.name = 'scorch'; root.add(disc, ring);
  return {
    root,
    set(center, k, t = 0) {
      root.visible = k > 0.002; if (!root.visible) return;
      const c = toV(center); root.position.set(c.x, Math.max(heightAt(c.x, c.z), MAP.SEA_Y) + 0.06, c.z);
      m.opacity = clamp(k, 0, 1); em.color.set('#ff9a3a').multiplyScalar(1.6 * k * (0.75 + 0.25 * Math.sin(t * 5)));
    },
  };
}

// ═════════════════════════════════════════════ attach to camera ═════════════════════════════════════════════════
const _cq = new THREE.Quaternion(), _cm = new THREE.Matrix4(), _ce = new THREE.Euler();
/** put obj at `offset` (camera space: +x right, +y up, −z forward) of a camera spec { pos, look, roll } */
export function attachToCam(obj, cam, offset = [0.3, -0.25, -1], rot = [0, 0, 0]) {
  const pos = toV(cam.pos), look = toV(cam.look);
  _cm.lookAt(pos, look, V3(0, 1, 0)); _cq.setFromRotationMatrix(_cm);
  if (cam.roll) _cq.multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), cam.roll));
  obj.position.copy(V3(offset[0], offset[1], offset[2]).applyQuaternion(_cq).add(pos));
  obj.quaternion.copy(_cq).multiply(new THREE.Quaternion().setFromEuler(_ce.set(rot[0], rot[1], rot[2])));
}
