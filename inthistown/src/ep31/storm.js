/*
 * src/ep31/storm.js — ep31 "Two Circles": the SAFE-CIRCLE LINE and the STORM. Episode-only effects (the shared kits
 * are pixel-locked); kit.js drives them every frame from the timeline (ringField(ctx, t) → a field description).
 *
 * ─── How it works ───────────────────────────────────────────────────────────────────────────────────────────────────
 *   A ring state is an IMPLICIT FIELD F(x, z) (metres, negative inside a circle): each loop is a smooth union (smin) of
 *   primitives (rounded rect, circles = the bulges round a pair of feet, tapered segments = the stretched tongue, the
 *   pre-tear neck). F = min over loops (or smin while the neck still joins them).
 *     • the LINE = the F = 0 contour, extracted per frame by marching squares (0.09 m cells over the rings' bounding
 *       box), chained into closed loops, resampled to 0.06 m, draped on the ground (groundY) and drawn as a flat emissive
 *       gold ribbon (#ffcf5a, HDR ≈ 2.3 → just over the bloom threshold) + a soft additive gold halo on the inside.
 *       Tearing, pinching, bulging, stretching, linking all fall out of the field: nothing is special-cased.
 *     • the STORM samples the same field from a 256² HalfFloat SDF texture over x −26…26, z −4…48 (0.2 m texels):
 *         curtain  3 layers of vertical soft-topped mist strips standing just outside every loop (0.18 / 0.6 / 1.3 m out),
 *                  ~5 m tall, noise-eroded top, slow swirl (domain-warped drift) — killed wherever F < 0 (inside ANY
 *                  circle), so two circles 0.15 m apart leave only the ribbon (+ a dedicated ribbon column)
 *         cards    ~110 camera-facing (cylindrical) soft mist billboards spread over the street, carved per FRAGMENT by
 *                  F (clear inside the circles, soft 0.3–1.6 m edge): the road "full of mist" from street level
 *         sheets   5 horizontal mist layers (y +0.06 … +4.6) carved by F: ground mist + the god-shot read (pale mist with
 *                  clear holes)
 *         motes    1600 slow falling seeds (additive), carved by F; frozen when the storm freezes
 *       All mist is unlit ShaderMaterial coloured from per-frame uniforms (kit.js sets them from the lighting state):
 *       pale lilac-grey in shade, cream where it is backlit by the dusk sun, a warm pool round the street lamp, a faint
 *       gold up-glow right at the line. Near fade (0.4–2.4 m) so a camera inside the storm still sees.
 *   Everything is a pure function of the state passed in (no accumulation): deterministic, random-access safe.
 *
 * ─── API (kit.js wraps it; act builders normally never call this file directly) ─────────────────────────────────────
 *   makeStorm(ctx) → storm { root, line, update(state) }   build once (sets.js), add root to the set.
 *   state = { field: FieldDesc, close: null | { ax, az, bx, bz, u } (S01 corridor walls closing), time (drift time, s),
 *             opacity 0..1, curtainH (m), lineWidth (m), lineCol THREE.Color (HDR), haloK, mist: { col, shade, sun,
 *             sunDir, lamp, lampPos, gold }, ribbon: null | { x, z, nx, nz, k }, moteK, camera (unused) }
 *   groundY(x, z) → world y of the ground/porch/kerb/road at that point (the line drapes on it)
 *   st.region: null | [x0, z0, x1, z1, soft] — keep the mist only inside that soft box (shot option `region`)
 *   st.hole: null | [x, z, r, soft] | [[…], […]] (up to two) — clear every mist layer inside that soft vertical cylinder (shot option `hole`,
 *            an array or (ctx, t) => array: keeps a subject crisp when the camera looks at him across the storm)
 *   field helpers: sdCircle, sdRRect, sdSeg, smin, makeField(desc) → (x, z) => F, extractLoops(desc, bbox, cell)
 *
 * Cost (SwiftShader, 810×1440): field + contour + SDF texture ≈ 25–40 ms CPU per frame; the mist ≈ 0.4–0.9 s/frame
 * depending on how much storm is in view (measured in dev.js; see kit.js header).
 */
import * as THREE from 'three';
import { getNoiseTex } from '../real/textures.js';
import { clamp, lerp, rng } from '../lib/util.js';
import { HOME } from '../kits/home.js';

const GY = HOME.GROUND_Y, PY = HOME.PORCH_Y;

// ═══════════════════════════════════════════════ ground ══════════════════════════════════════════════════════════
/** world y of the walkable surface at (x, z): porch decks + steps (ours and the neighbours'), path, lawn, pavement,
 *  kerbs, road (cambered dip), far pavement. Inside the house footprint: the hall floor (0). */
export function groundY(x, z) {
  if (x > -5.16 && x < 5.62 && z > -3.96 && z < 10.16) return 0.0;
  for (const nx of [0, 12.5, -12.5]) {
    const dx = Math.abs(x - nx);
    if (dx < 2.65 && z >= 10.16 && z < 12.55) return PY;
    if (dx < 1.0 && z >= 12.55 && z < 13.51) return PY - 0.2 * (Math.floor((z - 12.55) / 0.32) + 1);
    if (dx < 1.0 && z >= 13.5 && z < 16.5) return GY + 0.02;
  }
  if (z < 16.5) return GY;
  if (z < 18.4) return GY + 0.05;
  if (z < 18.55) return GY + 0.08;
  if (z < 25.45) return GY - 0.02;
  if (z < 25.6) return GY + 0.08;
  if (z < 27.5) return GY + 0.05;
  return GY;
}

// ═══════════════════════════════════════════════ field ═══════════════════════════════════════════════════════════
export const sdCircle = (x, z, cx, cz, r) => Math.hypot(x - cx, z - cz) - r;
export function sdRRect(x, z, cx, cz, hx, hz, r) {
  r = Math.min(r, hx, hz);
  const qx = Math.abs(x - cx) - (hx - r), qz = Math.abs(z - cz) - (hz - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r;
}
/** tapered capsule from a (radius ra) to b (radius rb); pinch > 0 thins the middle like dough (the tear) */
export function sdSeg(x, z, ax, az, bx, bz, ra, rb, pinch = 0) {
  const px = x - ax, pz = z - az, dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
  const h = L2 > 1e-9 ? clamp((px * dx + pz * dz) / L2, 0, 1) : 0;
  let r = lerp(ra, rb, h);
  if (pinch) r -= pinch * Math.max(ra, rb) * (1.6 - 0.9 * (2 * h - 1) * (2 * h - 1));
  return Math.hypot(px - dx * h, pz - dz * h) - r;
}
export function smin(a, b, k) {
  if (!(k > 0)) return Math.min(a, b);
  const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1);
  return lerp(b, a, h) - k * h * (1 - h);
}
/** static hand-drawn unevenness of the chalk line (± ≈ 4 cm, slow) */
const wobble = (x, z) => 0.022 * Math.sin(1.73 * x + 0.31 * z + 0.4) + 0.016 * Math.sin(-0.93 * x + 2.27 * z + 1.1) + 0.01 * Math.sin(3.9 * x - 3.1 * z);

function primFn(p) {
  switch (p.t) {
    case 'rrect': {
      const { cx, cz, hx, hz, r } = p; const sh = p.shear;
      if (!sh) return (x, z) => sdRRect(x, z, cx, cz, hx, hz, r);
      // shear: the south part of the loop is centred on sh.dx (x offset applied as a function of z)
      return (x, z) => { const u = clamp((z - sh.z0) / (sh.z1 - sh.z0), 0, 1); return sdRRect(x - sh.dx * u * u, z, cx, cz, hx, hz, r); };
    }
    case 'circle': { const { cx, cz, r } = p; const sx = p.sx ?? 1, sz = p.sz ?? 1;
      if (sx === 1 && sz === 1) return (x, z) => sdCircle(x, z, cx, cz, r);
      return (x, z) => (Math.hypot((x - cx) / sx, (z - cz) / sz) - r) * Math.min(sx, sz); }
    case 'seg': { const { ax, az, bx, bz, ra, rb } = p; const pinch = p.pinch || 0; return (x, z) => sdSeg(x, z, ax, az, bx, bz, ra, rb, pinch); }
    default: throw new Error(`ep31 storm: unknown prim ${p.t}`);
  }
}
/** FieldDesc = { loops: [{ prims: [prim, …] }], neck: null | prim ('seg' joining the loops), neckK, wobble 1 }
 *  prim = { t: 'rrect' | 'circle' | 'seg', …, k (smooth-union radius into the loop; first prim = base), sub: true
 *  (subtract instead of union: carves a dent) }.  → (x, z) => F */
export function makeField(desc) {
  const loops = desc.loops.map((L) => L.prims.map((p) => ({ f: primFn(p), k: p.k ?? 0, sub: !!p.sub })));
  const neck = desc.neck ? { f: primFn(desc.neck), k: desc.neckK ?? 0.5 } : null;
  const wob = desc.wobble ?? 1;
  const loopF = (ps, x, z) => {
    let d = ps[0].f(x, z);
    for (let i = 1; i < ps.length; i++) { const p = ps[i]; const v = p.f(x, z); d = p.sub ? -smin(-d, v, p.k) : smin(d, v, p.k); }
    return d;
  };
  return (x, z) => {
    let d = 1e9;
    if (neck) {
      d = loopF(loops[0], x, z);
      d = smin(d, neck.f(x, z), neck.k);
      for (let i = 1; i < loops.length; i++) d = smin(d, loopF(loops[i], x, z), neck.k);
    } else for (const ps of loops) { const v = loopF(ps, x, z); if (v < d) d = v; }
    return d + wob * wobble(x, z);
  };
}

// ═══════════════════════════════════════════════ contour ═════════════════════════════════════════════════════════
/** marching squares of F = 0 over bbox [x0, x1] × [z0, z1] with square cells `cell`; returns closed loops as flat
 *  [x0, z0, x1, z1, …] arrays (CCW in x-z, i.e. positive shoelace area), loops shorter than 0.6 m dropped. */
export function extractLoops(F, bbox, cell = 0.09) {
  const nx = Math.max(2, Math.ceil((bbox[1] - bbox[0]) / cell) + 1), nz = Math.max(2, Math.ceil((bbox[3] - bbox[2]) / cell) + 1);
  const v = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) { const z = bbox[2] + j * cell; for (let i = 0; i < nx; i++) v[j * nx + i] = F(bbox[0] + i * cell, z); }
  // force the border to "outside" so every loop closes inside the box
  for (let i = 0; i < nx; i++) { v[i] = Math.max(v[i], 1e-3); v[(nz - 1) * nx + i] = Math.max(v[(nz - 1) * nx + i], 1e-3); }
  for (let j = 0; j < nz; j++) { v[j * nx] = Math.max(v[j * nx], 1e-3); v[j * nx + nx - 1] = Math.max(v[j * nx + nx - 1], 1e-3); }
  const pts = new Map();          // edge id → [x, z]
  const adj = new Map();          // edge id → [neighbour edge ids]
  const H = (i, j) => 2 * (j * nx + i), Vv = (i, j) => 2 * (j * nx + i) + 1;
  const point = (id, x, z) => { if (!pts.has(id)) pts.set(id, [x, z]); };
  const link = (a, b) => { if (!adj.has(a)) adj.set(a, []); if (!adj.has(b)) adj.set(b, []); adj.get(a).push(b); adj.get(b).push(a); };
  const ip = (a, b) => (a / (a - b));
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = v[j * nx + i], b = v[j * nx + i + 1], c = v[(j + 1) * nx + i + 1], d = v[(j + 1) * nx + i];
    const code = (a < 0 ? 1 : 0) | (b < 0 ? 2 : 0) | (c < 0 ? 4 : 0) | (d < 0 ? 8 : 0);
    if (code === 0 || code === 15) continue;
    const x0 = bbox[0] + i * cell, z0 = bbox[2] + j * cell;
    const eB = H(i, j), eR = Vv(i + 1, j), eT = H(i, j + 1), eL = Vv(i, j);   // bottom (a-b), right (b-c), top (d-c), left (a-d)
    const P = {
      [eB]: () => point(eB, x0 + ip(a, b) * cell, z0), [eR]: () => point(eR, x0 + cell, z0 + ip(b, c) * cell),
      [eT]: () => point(eT, x0 + ip(d, c) * cell, z0 + cell), [eL]: () => point(eL, x0, z0 + ip(a, d) * cell),
    };
    const seg = (e1, e2) => { P[e1](); P[e2](); link(e1, e2); };
    switch (code) {
      case 1: case 14: seg(eL, eB); break;
      case 2: case 13: seg(eB, eR); break;
      case 3: case 12: seg(eL, eR); break;
      case 4: case 11: seg(eR, eT); break;
      case 6: case 9: seg(eB, eT); break;
      case 7: case 8: seg(eL, eT); break;
      case 5: case 10: {
        const m = (a + b + c + d) * 0.25;
        if ((code === 5) === (m < 0)) { seg(eL, eT); seg(eB, eR); } else { seg(eL, eB); seg(eR, eT); }
        break;
      }
    }
  }
  const seen = new Set(), loops = [];
  for (const start of adj.keys()) {
    if (seen.has(start)) continue;
    const loop = []; let prev = -1, cur = start;
    for (let guard = 0; guard < 200000; guard++) {
      seen.add(cur); const p = pts.get(cur); loop.push(p[0], p[1]);
      const nb = adj.get(cur); const next = nb[0] !== prev ? nb[0] : nb[1];
      if (next === undefined || next === start || seen.has(next)) break;
      prev = cur; cur = next;
    }
    if (loop.length < 16) continue;
    let area = 0, len = 0;
    for (let k = 0, n = loop.length / 2; k < n; k++) {
      const x1 = loop[2 * k], z1 = loop[2 * k + 1], x2 = loop[2 * ((k + 1) % n)], z2 = loop[2 * ((k + 1) % n) + 1];
      area += x1 * z2 - x2 * z1; len += Math.hypot(x2 - x1, z2 - z1);
    }
    if (len < 0.6) continue;
    if (area < 0) { const r = []; for (let k = loop.length / 2 - 1; k >= 0; k--) r.push(loop[2 * k], loop[2 * k + 1]); loops.push(r); } else loops.push(loop);
  }
  return loops;
}
/** resample a closed loop to uniform spacing; returns { p: Float32Array [x,z]*, s: arc lengths, n } (+1 Chaikin pass) */
export function resampleLoop(loop, step) {
  const n0 = loop.length / 2;
  // one Chaikin smoothing pass (kills marching-squares stair noise)
  const sm = new Float64Array(n0 * 4);
  for (let k = 0; k < n0; k++) {
    const x1 = loop[2 * k], z1 = loop[2 * k + 1], x2 = loop[2 * ((k + 1) % n0)], z2 = loop[2 * ((k + 1) % n0) + 1];
    sm[4 * k] = 0.75 * x1 + 0.25 * x2; sm[4 * k + 1] = 0.75 * z1 + 0.25 * z2; sm[4 * k + 2] = 0.25 * x1 + 0.75 * x2; sm[4 * k + 3] = 0.25 * z1 + 0.75 * z2;
  }
  const n1 = n0 * 2, cum = new Float64Array(n1 + 1);
  for (let k = 0; k < n1; k++) { const k2 = (k + 1) % n1; cum[k + 1] = cum[k] + Math.hypot(sm[2 * k2] - sm[2 * k], sm[2 * k2 + 1] - sm[2 * k + 1]); }
  const L = cum[n1], n = Math.max(8, Math.round(L / step)), p = new Float32Array(n * 2), s = new Float32Array(n);
  let seg = 0;
  for (let i = 0; i < n; i++) {
    const d = (i / n) * L;
    while (seg < n1 - 1 && cum[seg + 1] < d) seg++;
    const k2 = (seg + 1) % n1, u = (d - cum[seg]) / Math.max(1e-9, cum[seg + 1] - cum[seg]);
    p[2 * i] = lerp(sm[2 * seg], sm[2 * k2], u); p[2 * i + 1] = lerp(sm[2 * seg + 1], sm[2 * k2 + 1], u); s[i] = d;
  }
  return { p, s, n, L };
}

// ═══════════════════════════════════════════════ shaders ═════════════════════════════════════════════════════════
const COMMON = /* glsl */`
uniform sampler2D tSdf, tNoise; uniform vec4 uSdfBox; uniform float uTime, uOpacity;
uniform vec3 uMistCol, uShadeCol, uSunCol, uSunDir, uLampCol, uLampPos, uGoldCol;
float sdfAt(vec2 xz) { vec2 uv = (xz - uSdfBox.xy) / uSdfBox.z; if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return 20.0; return texture2D(tSdf, uv).r; }
vec3 mistColour(vec3 wp, float dens, float F) {
  vec3 vd = normalize(wp - cameraPosition);
  float sunS = pow(max(dot(vd, normalize(uSunDir)), 0.0), 5.0);
  vec3 c = mix(uShadeCol, uMistCol, clamp(0.35 + 0.65 * dens, 0.0, 1.0));
  c += uSunCol * (0.25 + 0.75 * sunS) * clamp(1.15 - dens * 0.4, 0.0, 1.0);
  vec3 dl = wp - uLampPos; dl.y *= 0.7; c += uLampCol / (1.0 + dot(dl, dl) * 0.22);
  c += uGoldCol * exp(-max(F, 0.0) * 2.2) * exp(-max(wp.y + 0.66, 0.0) * 1.1);
  return c;
}
float nearFade(vec3 wp, float a, float b) { return smoothstep(a, b, distance(wp, cameraPosition)); }
uniform vec4 uRegion; uniform float uRegionSoft; uniform vec4 uHole, uHole2;
float regionK(vec3 wp) {
  float h = uHole.z > 0.0 ? smoothstep(uHole.z, uHole.z + uHole.w, distance(wp.xz, uHole.xy)) : 1.0;
  if (uHole2.z > 0.0) h *= smoothstep(uHole2.z, uHole2.z + uHole2.w, distance(wp.xz, uHole2.xy));
  if (uRegionSoft <= 0.0) return h;
  float s = uRegionSoft;
  return h * smoothstep(uRegion.x - s, uRegion.x + s, wp.x) * (1.0 - smoothstep(uRegion.z - s, uRegion.z + s, wp.x))
       * smoothstep(uRegion.y - s, uRegion.y + s, wp.z) * (1.0 - smoothstep(uRegion.w - s, uRegion.w + s, wp.z));
}
`;
const CURTAIN_V = /* glsl */`
attribute vec2 aUv; attribute float aLayer; varying vec2 vUv; varying vec3 vW; varying float vLayer;
void main() { vUv = aUv; vLayer = aLayer; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const CURTAIN_F = /* glsl */`${COMMON}
varying vec2 vUv; varying vec3 vW; varying float vLayer; uniform float uCurtainK;
void main() {
  float F = sdfAt(vW.xz);
  float h = vUv.y;
  vec2 q = vec2((vW.x * 0.071 + vW.z * 0.053) + vLayer * 0.37, h * 0.42);
  vec2 warp = vec2(texture2D(tNoise, q * 0.7 + vec2(uTime * 0.011, -uTime * 0.006)).g, texture2D(tNoise, q * 0.7 + vec2(-uTime * 0.008, uTime * 0.013) + 0.5).b) - 0.5;
  float n = texture2D(tNoise, q + warp * 0.35 + vec2(uTime * 0.018, uTime * 0.004)).r;
  float n2 = texture2D(tNoise, q * 2.7 + warp * 0.6 - vec2(uTime * 0.03, 0.0)).a;
  float top = 1.0 - smoothstep(0.42 + 0.3 * n, 0.98, h);
  float dens = clamp((0.5 + 0.95 * (n - 0.5) + 0.45 * (n2 - 0.5)) * top, 0.0, 1.0);
  dens = smoothstep(0.08, 0.85, dens);
  float a = uOpacity * uCurtainK * dens * smoothstep(0.0, 0.05, h) * smoothstep(-0.03, 0.16, F) * nearFade(vW, 1.0, 4.6) * regionK(vW);
  a *= (vLayer < 0.5 ? 1.0 : vLayer < 1.5 ? 0.7 : 0.5);
  gl_FragColor = vec4(mistColour(vW, dens * (1.0 - h * 0.5), F), a);
}`;
const CARD_V = /* glsl */`
attribute vec3 aCenter; attribute vec2 aCorner; attribute vec3 aSeed; varying vec2 vC; varying vec3 vW; varying vec3 vSeed;
void main() {
  vec3 toCam = cameraPosition - aCenter; vec2 f = normalize(toCam.xz + vec2(1e-4, 0.0));
  vec3 right = vec3(f.y, 0.0, -f.x);
  vec3 wp = aCenter + right * aCorner.x * aSeed.x + vec3(0.0, aCorner.y * aSeed.y, 0.0);
  vC = aCorner; vW = wp; vSeed = aSeed; gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const CARD_F = /* glsl */`${COMMON}
varying vec2 vC; varying vec3 vW; varying vec3 vSeed; uniform float uCardK;
void main() {
  float F = sdfAt(vW.xz);
  float edge = smoothstep(1.0, 0.35, abs(vC.x)) * smoothstep(1.0, 0.25, abs(vC.y));
  vec2 q = vec2(vC.x * 0.23 + vSeed.z, vW.y * 0.09) + vec2(uTime * 0.012, -uTime * 0.004);
  float n = texture2D(tNoise, q).r, n2 = texture2D(tNoise, q * 2.3 + vec2(-uTime * 0.02, vSeed.z)).g;
  float dens = clamp(0.5 + 0.9 * (n - 0.5) + 0.4 * (n2 - 0.5), 0.0, 1.0);
  float hgt = 1.0 - smoothstep(1.4, 4.0, vW.y + 0.66);
  vec3 vd = normalize(vW - cameraPosition);
  float a = uOpacity * uCardK * edge * dens * hgt * smoothstep(0.25, 1.5, F) * nearFade(vW, 1.2, 5.2) * smoothstep(0.8, 0.35, abs(vd.y)) * regionK(vW);
  gl_FragColor = vec4(mistColour(vW, dens * 0.8, F), a);
}`;
// NEAR MIST (per-shot, storm.setNear): close camera-facing cards laid out by the shot in a band (a → b, pushed `dir` ×
// depth), carved sharply by F (clear right at the line) with a SHORT near fade (uNear.xy) so a macro / POV can stand
// right at the wall. uNearK opacity; uNearGround > 0 hugs the cards to the ground (ground mist).
const NEAR_F = /* glsl */`${COMMON}
varying vec2 vC; varying vec3 vW; varying vec3 vSeed; uniform float uNearK; uniform vec2 uNear; uniform float uNearCarve;
void main() {
  float F = sdfAt(vW.xz);
  float edge = smoothstep(1.0, 0.3, abs(vC.x)) * smoothstep(1.0, 0.2, abs(vC.y));
  vec2 q = vec2(vC.x * 0.31 + vSeed.z * 3.0, vW.y * 0.21) + vec2(uTime * 0.03, -uTime * 0.01);
  float n = texture2D(tNoise, q).r, n2 = texture2D(tNoise, q * 2.4 + vec2(-uTime * 0.04, vSeed.z)).g;
  float dens = clamp(0.55 + 0.9 * (n - 0.5) + 0.45 * (n2 - 0.5), 0.0, 1.0);
  float a = uOpacity * uNearK * edge * dens * smoothstep(0.0, uNearCarve, F) * nearFade(vW, uNear.x, uNear.y) * regionK(vW);
  gl_FragColor = vec4(mistColour(vW, 0.55 + dens * 0.45, F), a);
}`;
const SHEET_V = /* glsl */`varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const SHEET_F = /* glsl */`${COMMON}
varying vec3 vW; uniform float uSheetK, uLevel;
void main() {
  float F = sdfAt(vW.xz);
  vec2 q = vW.xz * 0.045 + vec2(uTime * 0.01 + uLevel * 0.31, -uTime * 0.006);
  vec2 warp = vec2(texture2D(tNoise, q * 0.5).g, texture2D(tNoise, q * 0.5 + 0.37).b) - 0.5;
  float n = texture2D(tNoise, q + warp * 0.4).r, n2 = texture2D(tNoise, q * 3.1 - warp).a;
  float dens = clamp(0.5 + 1.0 * (n - 0.5) + 0.45 * (n2 - 0.5), 0.0, 1.0);
  float a = uOpacity * uSheetK * dens * smoothstep(0.15, 1.3, F) * nearFade(vW, 0.8, 4.0) * regionK(vW);
  float dy = abs(cameraPosition.y - vW.y); a *= smoothstep(0.05, 0.6, dy);
  vec3 vd = normalize(vW - cameraPosition); a = min(1.0, a * mix(1.0, 2.3, smoothstep(0.45, 0.95, abs(vd.y))));
  gl_FragColor = vec4(mistColour(vW, dens, F), a);
}`;
const MOTE_V = /* glsl */`${COMMON}
attribute vec4 aSeed; uniform vec3 uBox, uBoxMin; uniform float uMoteT, uMoteK; varying float vA; varying vec3 vCol;
void main() {
  vec3 p = aSeed.xyz;
  p.y = fract(p.y - uMoteT * (0.012 + 0.02 * aSeed.w));
  p.x = fract(p.x + 0.004 * sin(uMoteT * (0.4 + aSeed.w) + aSeed.w * 30.0) + uMoteT * 0.0016);
  p.z = fract(p.z + 0.004 * cos(uMoteT * (0.3 + aSeed.y) + aSeed.z * 20.0));
  vec3 wp = uBoxMin + p * uBox;
  float F = sdfAt(wp.xz);
  vec4 mv = viewMatrix * vec4(wp, 1.0); float dz = -mv.z;
  vA = uMoteK * uOpacity * (0.4 + 0.6 * fract(aSeed.w * 7.13)) * smoothstep(0.1, 0.7, F) * smoothstep(0.5, 1.5, dz) * smoothstep(0.0, 0.08, p.y) * (1.0 - smoothstep(0.85, 1.0, p.y)) * regionK(wp);
  vCol = mistColour(wp, 1.0, F) * 1.15;
  gl_PointSize = clamp(0.035 * 1500.0 / max(0.2, dz), 1.0, 9.0);
  gl_Position = projectionMatrix * mv;
}`;
const MOTE_F = /* glsl */`varying float vA; varying vec3 vCol; void main() { vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.05, length(c)) * vA; gl_FragColor = vec4(vCol * a, a); }`;
const LINE_V = /* glsl */`attribute vec2 aUv; varying vec2 vUv; varying vec3 vW; void main() { vUv = aUv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const LINE_F = /* glsl */`uniform vec3 uLineCol; uniform sampler2D tNoise; uniform float uChalk; varying vec2 vUv; varying vec3 vW;
void main() {
  float across = 1.0 - abs(vUv.y * 2.0 - 1.0);
  float chalk = texture2D(tNoise, vec2(vUv.x * 0.9, vUv.y * 0.3)).r;
  float grain = texture2D(tNoise, vW.xz * 3.1).a;
  float k = smoothstep(0.0, 0.45, across) * mix(1.0, 0.72 + 0.5 * chalk + 0.25 * (grain - 0.5), uChalk);
  gl_FragColor = vec4(uLineCol * k, 1.0);
}`;
const HALO_F = /* glsl */`uniform vec3 uLineCol; uniform float uHaloK; varying vec2 vUv; varying vec3 vW;
void main() { float x = vUv.y; float a = exp(-pow((x - 0.7) / 0.18, 2.0)) * 0.6 + exp(-pow((x - 0.7) / 0.5, 2.0)) * 0.4; a *= smoothstep(0.0, 0.25, x);
  gl_FragColor = vec4(uLineCol * uHaloK * a, 1.0); }`;
const RIBBON_V = CURTAIN_V;
const RIBBON_F = /* glsl */`${COMMON}
varying vec2 vUv; varying vec3 vW; varying float vLayer; uniform float uRibbonK;
void main() {
  float h = vUv.y, x = vUv.x;
  vec2 q = vec2(x * 0.6, h * 0.5) + vec2(0.0, -uTime * 0.03);
  float n = texture2D(tNoise, q).r, n2 = texture2D(tNoise, q * 2.6 + vec2(uTime * 0.02, 0.3)).g;
  float core = exp(-pow((x - 0.5) / 0.16, 2.0));
  float top = 1.0 - smoothstep(0.55 + 0.25 * n, 1.0, h);
  float dens = clamp(core * (0.7 + 0.6 * (n - 0.5) + 0.3 * (n2 - 0.5)) * top, 0.0, 1.0);
  float a = uOpacity * uRibbonK * dens * smoothstep(0.0, 0.04, h) * nearFade(vW, 0.3, 1.2);
  gl_FragColor = vec4(mistColour(vW, dens, 0.05) + uGoldCol * 0.6 * exp(-max(vW.y + 0.66, 0.0) * 0.9), a);
}`;

// ═══════════════════════════════════════════════ build ═══════════════════════════════════════════════════════════
export const SDF_BOX = { x0: -26, z0: -4, size: 52, n: 256 };
const MAX_LINE = 6000, MAX_CURT = 1800, LAYERS = [0.18, 0.6, 1.3];

export function makeStorm(ctx, opts = {}) {
  const root = new THREE.Group(); root.name = 'ep31:storm';
  const noise = getNoiseTex(31, 256);
  const N = SDF_BOX.n;
  const sdfData = new Uint16Array(N * N);
  const sdfTex = new THREE.DataTexture(sdfData, N, N, THREE.RedFormat, THREE.HalfFloatType);
  sdfTex.magFilter = THREE.LinearFilter; sdfTex.minFilter = THREE.LinearFilter; sdfTex.wrapS = sdfTex.wrapT = THREE.ClampToEdgeWrapping;
  sdfTex.generateMipmaps = false; sdfTex.needsUpdate = true;
  const U = {
    tSdf: { value: sdfTex }, tNoise: { value: noise }, uSdfBox: { value: new THREE.Vector4(SDF_BOX.x0, SDF_BOX.z0, SDF_BOX.size, 0) },
    uTime: { value: 0 }, uOpacity: { value: 1 },
    uMistCol: { value: new THREE.Color('#d8d2e2') }, uShadeCol: { value: new THREE.Color('#a8a3b8') }, uSunCol: { value: new THREE.Color(0, 0, 0) },
    uSunDir: { value: new THREE.Vector3(0, 0.3, 1) }, uLampCol: { value: new THREE.Color(0, 0, 0) }, uLampPos: { value: new THREE.Vector3(1.2, 3.6, 26.35) },
    uGoldCol: { value: new THREE.Color(0, 0, 0) },
    uRegion: { value: new THREE.Vector4(-99, -99, 99, 99) }, uRegionSoft: { value: 0 }, uHole: { value: new THREE.Vector4(0, 0, 0, 1) }, uHole2: { value: new THREE.Vector4(0, 0, 0, 1) },
  };
  const mistMat = (vs, fs, extra = {}, o = {}) => new THREE.ShaderMaterial({
    uniforms: { ...U, ...extra }, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, ...o,
  });

  // ── line ribbon + halo ──
  const mkRibbon = (mat, name, order) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_LINE * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array(MAX_LINE * 2 * 2), 2).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(MAX_LINE * 6), 1).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.Mesh(g, mat); m.name = name; m.frustumCulled = false; m.renderOrder = order; m.castShadow = false; m.receiveShadow = false;
    root.add(m); return m;
  };
  const lineU = { uLineCol: { value: new THREE.Color('#ffcf5a').multiplyScalar(2.3) }, tNoise: { value: noise }, uChalk: { value: 1 } };
  const lineMat = new THREE.ShaderMaterial({ uniforms: lineU, vertexShader: LINE_V, fragmentShader: LINE_F, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const haloMat = new THREE.ShaderMaterial({ uniforms: { uLineCol: lineU.uLineCol, uHaloK: { value: 0.12 } }, vertexShader: LINE_V, fragmentShader: HALO_F, toneMapped: false,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 });
  const line = mkRibbon(lineMat, 'ringLine', 2), halo = mkRibbon(haloMat, 'ringHalo', 3);

  // ── curtains ──
  const curtG = new THREE.BufferGeometry();
  curtG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_CURT * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
  curtG.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array(MAX_CURT * 2 * 2), 2).setUsage(THREE.DynamicDrawUsage));
  curtG.setAttribute('aLayer', new THREE.BufferAttribute(new Float32Array(MAX_CURT * 2), 1).setUsage(THREE.DynamicDrawUsage));
  curtG.setIndex(new THREE.BufferAttribute(new Uint32Array(MAX_CURT * 6), 1).setUsage(THREE.DynamicDrawUsage));
  const curtMat = mistMat(CURTAIN_V, CURTAIN_F, { uCurtainK: { value: 0.6 } });
  const curtain = new THREE.Mesh(curtG, curtMat); curtain.name = 'stormCurtain'; curtain.frustumCulled = false; curtain.renderOrder = 7; root.add(curtain);

  // ── ribbon column (the hand-wide storm left between two touching circles) ──
  const ribG = new THREE.BufferGeometry();
  { const P = [], UV = [], Ly = [], I = []; const NS = 6;
    for (let i = 0; i <= NS; i++) for (let j = 0; j <= 1; j++) { P.push((i / NS - 0.5) * 1.6, j * 5.0 - 0.05, 0); UV.push(i / NS, j); Ly.push(0); }
    for (let i = 0; i < NS; i++) { const a = i * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    ribG.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); ribG.setAttribute('aUv', new THREE.Float32BufferAttribute(UV, 2)); ribG.setAttribute('aLayer', new THREE.Float32BufferAttribute(Ly, 1)); ribG.setIndex(I); }
  const ribMat = mistMat(RIBBON_V, RIBBON_F, { uRibbonK: { value: 0.85 } });
  const ribbon = new THREE.Group(); ribbon.name = 'stormRibbon';
  for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(ribG, ribMat); m.rotation.y = (k - 1) * 0.5; m.frustumCulled = false; m.renderOrder = 8; ribbon.add(m); }
  root.add(ribbon);

  // ── cards ──
  const cards = (() => {
    const r = rng(311), C = [], CO = [], S = [], I = [];
    let n = 0;
    for (let gz = -2; gz <= 36; gz += 3.4) for (let gx = -22; gx <= 22; gx += 3.6) {
      const cx = gx + (r() - 0.5) * 2.6, cz = gz + (r() - 0.5) * 2.6;
      const hw = 2.2 + r() * 1.6, hh = 1.6 + r() * 0.9, y = GY + hh * 0.8 + (r() - 0.5) * 0.4;
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (const [a, b] of corners) { C.push(cx, y, cz); CO.push(a, b); S.push(hw, hh, r() * 0 + (n * 0.137) % 1); }
      I.push(4 * n, 4 * n + 1, 4 * n + 2, 4 * n, 4 * n + 2, 4 * n + 3); n++;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aCenter', new THREE.Float32BufferAttribute(C, 3));
    g.setAttribute('aCorner', new THREE.Float32BufferAttribute(CO, 2)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(S, 3)); g.setIndex(I);
    const m = new THREE.Mesh(g, mistMat(CARD_V, CARD_F, { uCardK: { value: 0.2 } })); m.name = 'stormCards'; m.frustumCulled = false; m.renderOrder = 6;
    root.add(m); return m;
  })();
  // ── sheets ──
  const sheets = [];
  for (const [k, dy, a] of [[0, 0.07, 0.42], [1, 0.32, 0.34], [2, 0.75, 0.26], [3, 1.5, 0.14]]) {
    const g = new THREE.PlaneGeometry(SDF_BOX.size, SDF_BOX.size, 1, 1); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, mistMat(SHEET_V, SHEET_F, { uSheetK: { value: a }, uLevel: { value: k } }));
    m.position.set(SDF_BOX.x0 + SDF_BOX.size / 2, GY + dy, SDF_BOX.z0 + SDF_BOX.size / 2); m.renderOrder = 5; m.name = `stormSheet${k}`;
    m.userData.baseK = a; root.add(m); sheets.push(m);
  }
  // ── motes ──
  const motes = (() => {
    const cnt = 1600, r = rng(41), seeds = new Float32Array(cnt * 4);
    for (let i = 0; i < cnt * 4; i++) seeds[i] = r();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cnt * 3), 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    const mat = new THREE.ShaderMaterial({ uniforms: { ...U, uBox: { value: new THREE.Vector3(30, 5.5, 26) }, uBoxMin: { value: new THREE.Vector3(-15, GY, 8) }, uMoteT: { value: 0 }, uMoteK: { value: 0.8 } },
      vertexShader: MOTE_V, fragmentShader: MOTE_F, transparent: true, depthWrite: false, blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, toneMapped: false });
    const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 9; pts.name = 'stormMotes'; root.add(pts);
    return pts;
  })();

  // ── near mist (per-shot band of close cards; storm.setNear(spec) after world()) ──
  const NEAR_N = 64;
  const near = (() => {
    const C = new Float32Array(NEAR_N * 4 * 3), CO = [], S = [], I = [];
    for (let n = 0; n < NEAR_N; n++) { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { CO.push(a, b); S.push(1, 1, (n * 0.137) % 1); } I.push(4 * n, 4 * n + 1, 4 * n + 2, 4 * n, 4 * n + 2, 4 * n + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(C, 3)); g.setAttribute('aCenter', new THREE.BufferAttribute(C.slice(), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aCorner', new THREE.Float32BufferAttribute(CO, 2)); g.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(S), 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(I);
    const m = new THREE.Mesh(g, mistMat(CARD_V, NEAR_F, { uNearK: { value: 0 }, uNear: { value: new THREE.Vector2(0.3, 1.2) }, uNearCarve: { value: 0.35 } }));
    m.name = 'stormNear'; m.frustumCulled = false; m.renderOrder = 10; m.visible = false; root.add(m); return m;
  })();
  /** spec (or an ARRAY of specs sharing the 64 cards; k / near / carve from the first) { a: [x, z], b: [x, z], dir: [dx, dz] (unit, outward), depth (m), count ≤ 64, h: [min, max] card half-height,
   *  w: [min, max] half-width, y: [min, max] centre height above ground, k opacity, nearA, nearB (m), carve (F soft edge,
   *  m), seed } | null (off). Pure: positions come from hash(seed, i). */
  function setNear(spec) {
    const specs = (Array.isArray(spec) ? spec : [spec]).filter((q) => q && q.k > 0);
    if (!specs.length) { near.visible = false; return; }
    const ac = near.geometry.attributes.aCenter.array, sd = near.geometry.attributes.aSeed.array;
    let n = 0;
    for (const q of specs) {
      const cnt = Math.min(NEAR_N - n, q.count ?? 40), r = rng(q.seed ?? 7);
      const [ax, az] = q.a, [bx, bz] = q.b, [dx, dz] = q.dir || [0, -1], D = q.depth ?? 1.5;
      const H = q.h || [0.5, 1.2], Wd = q.w || [0.5, 1.1], Y = q.y || [0.3, 1.2];
      for (let j = 0; j < cnt; j++, n++) {
        const u = r(), v = r(), hh = lerp(H[0], H[1], r()), hw = lerp(Wd[0], Wd[1], r()), yy = lerp(Y[0], Y[1], r()), sz = r();
        const x = lerp(ax, bx, u) + dx * D * v, z = lerp(az, bz, u) + dz * D * v, y = groundY(x, z) + yy;
        for (let c = 0; c < 4; c++) { const i = n * 4 + c; ac[3 * i] = x; ac[3 * i + 1] = y; ac[3 * i + 2] = z; sd[3 * i] = hw; sd[3 * i + 1] = hh; sd[3 * i + 2] = sz; }
      }
    }
    for (; n < NEAR_N; n++) for (let c = 0; c < 4; c++) { const i = n * 4 + c; ac[3 * i + 1] = -50; sd[3 * i] = sd[3 * i + 1] = 0.001; }
    near.geometry.attributes.aCenter.needsUpdate = true; near.geometry.attributes.aSeed.needsUpdate = true;
    const q0 = specs[0], Mu = near.material.uniforms; Mu.uNearK.value = q0.k; Mu.uNear.value.set(q0.nearA ?? 0.3, q0.nearB ?? 1.2); Mu.uNearCarve.value = q0.carve ?? 0.35;
    near.visible = true;
  }

  // ── per-frame update ──
  const tmpF = new Float32Array(N * N);
  function writeSdf(F) {
    const st = SDF_BOX.size / (N - 1);
    for (let j = 0; j < N; j++) { const z = SDF_BOX.z0 + j * st; for (let i = 0; i < N; i++) tmpF[j * N + i] = clamp(F(SDF_BOX.x0 + i * st, z), -4, 8); }
    for (let i = 0; i < N * N; i++) sdfData[i] = THREE.DataUtils.toHalfFloat(tmpF[i]);
    sdfTex.needsUpdate = true;
  }
  function writeRibbonMesh(mesh, loops, w0, w1, uScale, lift) {
    const pos = mesh.geometry.attributes.position.array, uv = mesh.geometry.attributes.aUv.array, idx = mesh.geometry.index.array;
    let v = 0, ii = 0;
    for (const L of loops) {
      const { p, s, n } = L; if (v + n > MAX_LINE) break;
      const base = v;
      for (let i = 0; i < n; i++) {
        const i0 = (i + n - 1) % n, i1 = (i + 1) % n;
        let tx = p[2 * i1] - p[2 * i0], tz = p[2 * i1 + 1] - p[2 * i0 + 1]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
        const ox = tz, oz = -tx;     // outward (CCW loops)
        const x = p[2 * i], z = p[2 * i + 1];
        const jit = 1 + 0.18 * Math.sin(s[i] * 3.7 + x) * Math.sin(s[i] * 1.3);
        const xa = x - ox * w0 * jit, za = z - oz * w0 * jit, xb = x + ox * w1 * jit, zb = z + oz * w1 * jit;
        pos[3 * v] = xa; pos[3 * v + 1] = groundY(xa, za) + lift; pos[3 * v + 2] = za; uv[2 * v] = s[i] * uScale; uv[2 * v + 1] = 0; v++;
        pos[3 * v] = xb; pos[3 * v + 1] = groundY(xb, zb) + lift; pos[3 * v + 2] = zb; uv[2 * v] = s[i] * uScale; uv[2 * v + 1] = 1; v++;
      }
      for (let i = 0; i < n; i++) { const a = base + 2 * i, b = base + 2 * ((i + 1) % n); idx[ii++] = a; idx[ii++] = b; idx[ii++] = a + 1; idx[ii++] = a + 1; idx[ii++] = b; idx[ii++] = b + 1; }
    }
    mesh.geometry.setDrawRange(0, ii);
    mesh.geometry.attributes.position.needsUpdate = true; mesh.geometry.attributes.aUv.needsUpdate = true; mesh.geometry.index.needsUpdate = true;
  }
  function writeCurtains(loops, H, close) {
    const pos = curtG.attributes.position.array, uv = curtG.attributes.aUv.array, ly = curtG.attributes.aLayer.array, idx = curtG.index.array;
    let v = 0, ii = 0;
    for (const L of loops) {
      const { p, s, n } = L;
      for (let k = 0; k < LAYERS.length; k++) {
        if (v + n * 2 > MAX_CURT * 2) break;
        const base = v, off = LAYERS[k];
        for (let i = 0; i < n; i++) {
          const i0 = (i + n - 1) % n, i1 = (i + 1) % n;
          let tx = p[2 * i1] - p[2 * i0], tz = p[2 * i1 + 1] - p[2 * i0 + 1]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
          let x = p[2 * i] + tz * off, z = p[2 * i + 1] - tx * off;
          let xt = p[2 * i] + tz * off * 1.35, zt = p[2 * i + 1] - tx * off * 1.35;
          if (close) { const c = closeShift(close, x, z); x += c[0]; z += c[1]; const c2 = closeShift(close, xt, zt); xt += c2[0]; zt += c2[1]; }
          const gy = groundY(x, z);
          pos[3 * v] = x; pos[3 * v + 1] = gy - 0.06; pos[3 * v + 2] = z; uv[2 * v] = s[i]; uv[2 * v + 1] = 0; ly[v] = k; v++;
          pos[3 * v] = xt; pos[3 * v + 1] = gy + H * (0.92 + 0.08 * k); pos[3 * v + 2] = zt; uv[2 * v] = s[i]; uv[2 * v + 1] = 1; ly[v] = k; v++;
        }
        for (let i = 0; i < n; i++) { const a = base + 2 * i, b = base + 2 * ((i + 1) % n); idx[ii++] = a; idx[ii++] = b; idx[ii++] = a + 1; idx[ii++] = a + 1; idx[ii++] = b; idx[ii++] = b + 1; }
      }
    }
    curtG.setDrawRange(0, ii);
    curtG.attributes.position.needsUpdate = true; curtG.attributes.aUv.needsUpdate = true; curtG.attributes.aLayer.needsUpdate = true; curtG.index.needsUpdate = true;
  }
  // S01: the two walls slide in over the neck and meet, from my end (a) to hers (b)
  function closeShift(c, x, z) {
    const dx = c.bx - c.ax, dz = c.bz - c.az, L2 = dx * dx + dz * dz, L = Math.sqrt(L2);
    const h = ((x - c.ax) * dx + (z - c.az) * dz) / L2;
    if (h < -0.05 || h > 1.05) return [0, 0];
    const px = c.ax + dx * h, pz = c.az + dz * h, ex = x - px, ez = z - pz, d = Math.hypot(ex, ez);
    if (d > 2.2) return [0, 0];
    const local = clamp(c.u * 1.5 - clamp(h, 0, 1) * 0.5, 0, 1);    // closes from a (h 0) to b (h 1)
    const k = local * clamp(1 - (d - 0.9) / 1.3, 0, 1) * 0.94;
    return [-ex * k, -ez * k];
  }

  const state0 = { loops: [] };
  const storm = {
    root, line, halo, curtain, cards, sheets, motes, ribbon, near, setNear, uniforms: U, lineUniforms: lineU, sdfTex, last: state0,
    /** apply a full storm state (see header). Returns { loops } (the resampled line loops). */
    update(st) {
      const F = makeField(st.field);
      const loops = extractLoops(F, st.bbox || [-7.5, 8.5, -2.5, 29.5], st.cell || 0.09).map((l) => resampleLoop(l, 0.06));
      writeRibbonMesh(line, loops, (st.lineWidth ?? 0.07) / 2, (st.lineWidth ?? 0.07) / 2, 1, 0.016);
      writeRibbonMesh(halo, loops, 0.42, 0.06, 1, 0.012);
      const curtLoops = loops.map((l) => { const n = Math.max(8, Math.round(l.L / 0.22)); const p = new Float32Array(n * 2), s = new Float32Array(n);
        for (let i = 0; i < n; i++) { const j = Math.floor(i * l.n / n); p[2 * i] = l.p[2 * j]; p[2 * i + 1] = l.p[2 * j + 1]; s[i] = l.s[j]; } return { p, s, n, L: l.L }; });
      writeCurtains(curtLoops, st.curtainH ?? 5.0, st.close || null);
      writeSdf(st.maskField ? makeField(st.maskField) : F);
      U.uTime.value = st.time ?? 0; U.uOpacity.value = st.opacity ?? 1;
      const m = st.mist || {};
      if (m.col) U.uMistCol.value.copy(m.col); if (m.shade) U.uShadeCol.value.copy(m.shade); if (m.sun) U.uSunCol.value.copy(m.sun);
      if (m.sunDir) U.uSunDir.value.copy(m.sunDir); if (m.lamp) U.uLampCol.value.copy(m.lamp); if (m.lampPos) U.uLampPos.value.copy(m.lampPos);
      if (m.gold) U.uGoldCol.value.copy(m.gold);
      if (st.lineCol) lineU.uLineCol.value.copy(st.lineCol);
      haloMat.uniforms.uHaloK.value = st.haloK ?? 0.12;
      lineU.uChalk.value = st.chalk ?? 1;
      motes.material.uniforms.uMoteT.value = st.moteT ?? st.time ?? 0;
      motes.material.uniforms.uMoteK.value = st.moteK ?? 0.8;
      curtMat.uniforms.uCurtainK.value = st.curtainK ?? 0.6;
      cards.material.uniforms.uCardK.value = st.cardK ?? 0.2;
      for (const s of sheets) s.material.uniforms.uSheetK.value = s.userData.baseK * (st.sheetK ?? 1);
      const on = (st.opacity ?? 1) > 0.002;
      curtain.visible = cards.visible = motes.visible = on; for (const s of sheets) s.visible = on;
      if (st.ribbon && st.ribbon.k > 0.001) {
        ribbon.visible = true; ribbon.position.set(st.ribbon.x, groundY(st.ribbon.x, st.ribbon.z), st.ribbon.z);
        ribbon.rotation.y = Math.atan2(st.ribbon.nx, st.ribbon.nz) + Math.PI / 2; ribMat.uniforms.uRibbonK.value = 0.85 * st.ribbon.k;
        ribbon.scale.set(st.ribbon.w ?? 1, 1, 1);
      } else ribbon.visible = false;
      line.visible = halo.visible = st.lineOn !== false;
      setNear(st.near || null);
      const holes = !st.hole ? [] : Array.isArray(st.hole[0]) ? st.hole : [st.hole];
      [U.uHole, U.uHole2].forEach((uh, i) => { const h = holes[i]; if (h) uh.value.set(h[0], h[1], h[2], h[3] ?? 0.5); else uh.value.set(0, 0, 0, 1); });
      if (st.region) { U.uRegion.value.set(st.region[0], st.region[1], st.region[2], st.region[3]); U.uRegionSoft.value = st.region[4] ?? 1.0; } else U.uRegionSoft.value = 0;
      storm.last = { loops, F };
      return storm.last;
    },
  };
  return storm;
}
