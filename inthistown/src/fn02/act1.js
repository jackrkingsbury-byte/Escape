/*
 * src/fn02/act1.js — HOOK + NUMBER 9 … NUMBER 4: script lines L01–L15 + H1 (beats b01–b16), t 0 … b17 (28.945).
 * BASELINE STUB from the foundation pass: every line has a working shot on the right anchors with the right framing,
 * props and the script's on-screen text (letter for letter, script §3 / factcheck §4). The act builder replaces /
 * polishes these (motion, timing, extra beats from the script's Screen notes). API: kit.js header (K.*), hud.js (K.HUD),
 * objects.js (K.O), props.js. Worked look-dev examples: dev.js.
 * The auto HUD (hook title, 9-pip strip, slabs → "#n" tab, FACT chip) is drawn by the set; keep shot graphics out of the
 * slab zone (y < 440) until K.slabClear(ctx, 'Lnn'), out of the caption band (y 1037–1267), the bottom 18 % (y > 1574)
 * and the right 12 % (x > 950).
 *
 *   A01 L01 b01  frame 0 = impact at night (impactWide): column of light, ring racing out, 8 % push (title + pips = auto)
 *   A02 L02 b02  wallFace: the 3D slab "1" / "? ? ? ? ?" + padlock rattling + glowing; LASTED: counter flips on "less"
 *   A03 H1  b03  padlock snaps open + flies off, the slab starts to flip, burn to white; HUSS (title drop + pips = auto)
 *   A04 L03 b04  day, topDown: dots pour in; counter → 19,000,000+ on "million"; bars draw after the quote pill (≈5.1–5.8 s), yellow bar kicks + RECORD stamp on "record"; pill
 *   A05 L04–L06 b05  lakeHero: the 8 on the lake (+ reflection); CHAPTER 8 struck on "not"; L05 banner; L06 tip → ∞
 *   A06 L07 b08  beachSide: dotted line, CHAPTER 7 | INFINITE, locker slides across; KEPT stamp; quote pill
 *   A07 L08 b09  topDown: BARRIER BAY; 14 pins N → S from "14"; NEW LOCATIONS counter; name ticker
 *   A08 L09 b10  topDown: pins shrink to dots; dotted island outline; red strike on "island"; banner
 *   A09 L10 b11  eastReveal pull-back: THE WALL line + label, UNCHARTED CONTINENT, WALLSIDE WATCH, launch-post pill
 *   A10 L11–L12 b12  dive into the SE town → streetPOV walk; blaster lower right; 4 tag pills
 *   A11 L13 b14  shoulder: person cut-out + small blaster; green tick tag
 *   A12 L14 b15  topDown: storm tint outside one circle on the lake, ~40 dots; pinch → 2 circles on "split"
 *   A13 L15 b16  both circles shrink; dots thin to 1 each; 2 trophies (pop at shrink+0.35 / +0.55, lifted over the terrain); WINNER labels; pill + sub
 */
import * as K from './kit.js';

const { V, HUD, O, MAP, PLACES: PL, clamp, lerp, ease, smooth } = K;
const S = K.SHOT;
const NAMES = ['Signal Summit', 'Ripe Retreat', 'Biters Bay', 'Weeping Waters', 'Slurp Station', "Peely's Point", 'Ruins Reef', 'Rifted Relics', 'Wallside Watch', 'Flaming Fields', 'Hungry Heights', "Pitcher's Pit", 'Burdies', 'Bluebell Bluffs'];
const LGF = (px) => `${px}px "ITT Luckiest", sans-serif`;
const topShade = (g, y1 = 760, a = 0.4) => { const grd = g.createLinearGradient(0, 0, 0, y1); grd.addColorStop(0, `rgba(8,10,20,${a})`); grd.addColorStop(1, 'rgba(8,10,20,0)'); g.fillStyle = grd; g.fillRect(0, 0, HUD.W, y1); };
const redStrike = (g, k, ax, ay, bx, by, w = 26) => {
  if (k <= 0) return; g.save(); g.lineCap = 'round'; g.shadowColor = 'rgba(255,40,40,0.9)'; g.shadowBlur = 28; g.strokeStyle = HUD.COL.red; g.lineWidth = w;
  g.beginPath(); g.moveTo(ax, ay); g.lineTo(lerp(ax, bx, k), lerp(ay, by, k)); g.stroke(); g.shadowBlur = 0; g.strokeStyle = 'rgba(255,200,200,0.9)'; g.lineWidth = w * 0.25; g.stroke(); g.restore();
};
const glowWord = (g, txt, x, y, k, size = 96) => {
  if (k <= 0) return; g.save(); g.font = LGF(size); g.textAlign = 'center'; g.textBaseline = 'middle'; g.globalAlpha = k; g.translate(x, y); const s = 0.85 + 0.15 * ease.outBack(k); g.scale(s, s);
  g.shadowColor = 'rgba(160,220,255,0.95)'; g.shadowBlur = 40; g.lineWidth = 16; g.lineJoin = 'round'; g.strokeStyle = 'rgba(6,12,24,0.85)'; g.strokeText(txt, 0, 0); g.fillStyle = '#fff'; g.fillText(txt, 0, 0); g.shadowBlur = 0; g.fillText(txt, 0, 0); g.restore();
};
const SLAB_POS = (P) => { P.slab1.root.position.set(46.6, 11.66, -38); P.slab1.root.rotation.y = -Math.PI / 2; P.slab1.root.scale.setScalar(1.1); };
const LOCK_Y = 8.5, LOCK_S = 0.68;                      // the padlock's shackle hooks the slab's lower edge; body ends above y 1000
/** L02 / H1: warm wall-lamp pool above the slab + a cool rim from the left so the wall face is not flat black */
const wallLights = (ctx, k = 1) => {
  K.shotLight(ctx, 0, V(47.0, 15.0, -38.0), { color: '#ffcf8a', intensity: 16 * k, distance: 12, decay: 1.4 });
  K.shotLight(ctx, 1, V(43.5, 6.0, -45.5), { color: '#8fb4ff', intensity: 12 * k, distance: 16, decay: 1.4 });
  K.shotLight(ctx, 2, V(43.8, 4.5, -31.0), { color: '#b9a4ff', intensity: 8 * k, distance: 14, decay: 1.4 });
};
const PIN_DT = 0.15, PIN_S = 1.8;                       // 0.15 s per pin / counter step / name (runs into the first 1 s of L09)
const pinStep = () => PIN_DT;
const lastPin = (ctx) => K.tm(ctx, 'l08_pins') + 13 * PIN_DT;
/** pins + NEW LOCATIONS counter + name ticker, shared by A07 and A08 (k = fade of the counter block) */
function pinsAndCounter(ctx, P, k, sk = PIN_S) {
  const p0 = K.tm(ctx, 'l08_pins');
  let n = 0;
  K.label3D(ctx, V(PL.watch.x, 2, PL.watch.z + 6), 'WALLSIDE WATCH', { k: K.span(ctx, p0 + 8 * PIN_DT + 0.2, 0.3) * k, pin: 60, size: 38, dot: false });
  for (let i = 0; i < 14; i++) { const pk = clamp((ctx.t - p0 - i * PIN_DT) / 0.35, 0, 1); P.pins.set(i, pk > 0 ? ease.outBack(pk) : 0, sk); if (ctx.t >= p0 + i * PIN_DT) n = i + 1; }
  ctx.fx.draw((g) => {
    topShade(g, 700, 0.45 * k);
    HUD.flipCounter(g, { y: 250, label: 'NEW LOCATIONS', value: String(n), prev: n > 1 ? String(n - 1) : null, flip: n > 0 ? clamp((ctx.t - (p0 + (n - 1) * PIN_DT)) / 0.12, 0, 1) : 1, k, valueSize: 100 });
    HUD.nameTicker(g, { names: NAMES, i: n - 1, lt: ctx.t - (p0 + (n - 1) * PIN_DT), y: 482, k });
  });
  return n;
}
const wordsOf = (ctx, id) => { const b = ctx.beats.find((x) => x.id === id); return b ? b.words.map((w) => w.start) : []; };
/** a decaying hit on every word start of a beat (escalating with the word index): 0..~1.4 */
const wordPulse = (ctx, id, t = ctx.t, decay = 9) => { let p = 0; wordsOf(ctx, id).forEach((ws, i) => { if (t >= ws) p = Math.max(p, (0.55 + 0.12 * i) * Math.exp(-(t - ws) * decay)); }); return p; };
const lerpSpec = (a, b, u) => ({ pos: a.pos.clone().lerp(b.pos, u), look: a.look.clone().lerp(b.look, u), fov: lerp(a.fov ?? 40, b.fov ?? 40, u) });
/** a two-line headline panel (one string split over 2 lines; the text stays letter for letter) */
const banner2 = (g, lines, y, k, size = 58) => {
  if (k <= 0) return; g.save(); g.globalAlpha = clamp(k * 2, 0, 1); g.font = `900 ${size}px ${HUD.NU}`;
  const w = Math.max(...lines.map((l) => g.measureText(l).width)) + 70, h = lines.length * size * 1.18 + 36, s = 0.9 + 0.1 * ease.outBack(clamp(k, 0, 1));
  g.translate(HUD.CX, y + h / 2); g.scale(s, s); g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 18; g.shadowOffsetY = 6;
  HUD.rr(g, -w / 2, -h / 2, w, h, 22); g.fillStyle = 'rgba(12,14,22,0.88)'; g.fill(); g.shadowColor = 'transparent';
  g.lineWidth = 5; g.strokeStyle = HUD.COL.yellow; g.stroke(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l, 0, -h / 2 + 18 + size * 1.18 * (i + 0.5))); g.restore();
};

// ── L07 beach dressing (built once, lazily): low sun + sea glitter, foam line along the coast, headland, umbrella, rocks,
//    soft contact shadow under the locker. All our own simple geometry.
const T3 = K.THREE;
let _beach = null;
const ctex = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new T3.CanvasTexture(c); t.colorSpace = T3.SRGBColorSpace; return t; };
function beachDress() {
  if (_beach) return _beach;
  const B = PL.beach, root = new T3.Group(); root.name = 'beachDress';
  const SUN = V(-700, 34, B.z + 70);
  // sun disc + glow
  const sunTex = ctex(256, 256, (g, w, h) => { const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); r.addColorStop(0, 'rgba(255,250,230,1)'); r.addColorStop(0.16, 'rgba(255,236,190,1)'); r.addColorStop(0.24, 'rgba(255,190,120,0.55)'); r.addColorStop(1, 'rgba(255,150,90,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
  const sun = new T3.Sprite(new T3.SpriteMaterial({ map: sunTex, transparent: true, depthWrite: false, blending: T3.AdditiveBlending, fog: false, toneMapped: false }));
  sun.position.copy(SUN); sun.scale.setScalar(95); sun.renderOrder = 2; root.add(sun);
  // sun glitter path on the sea (shore → sun)
  const gl = ctex(128, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) { const y = K.hash(i * 3.7) * h, x = w / 2 + (K.hash(i * 5.3) - 0.5) * w * (0.25 + 0.75 * y / h), a = 0.25 + 0.75 * K.hash(i * 9.1); g.fillStyle = `rgba(255,${200 + 40 * K.hash(i)},150,${a})`; g.fillRect(x, y, 2 + 5 * K.hash(i * 1.3), 1.5); }
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,1)');
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  gl.wrapT = T3.RepeatWrapping;
  const s0 = V(-43, MAP.SEA_Y + 0.03, B.z + 3), dir = SUN.clone().setY(s0.y).sub(s0), len = dir.length();
  const glM = new T3.MeshBasicMaterial({ map: gl, transparent: true, depthWrite: false, blending: T3.AdditiveBlending, toneMapped: false, opacity: 0.9 });
  const glitter = new T3.Mesh(new T3.PlaneGeometry(1, 1), glM); glitter.rotation.order = 'YXZ'; glitter.rotation.set(-Math.PI / 2, Math.atan2(-dir.x, -dir.z), 0);
  glitter.scale.set(26, len, 1); glitter.position.copy(s0).addScaledVector(dir, 0.5); glitter.renderOrder = 3; root.add(glitter);
  // foam line along the west coast (x = coastW(z)), two soft white ribbons
  const foamM = new T3.MeshBasicMaterial({ color: '#f4fbff', transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false });
  const foams = [0, 1].map((k) => { const pts = []; for (let z = B.z - 30; z <= B.z + 30; z += 0.5) pts.push([z]); const geo = new T3.BufferGeometry(); const pos = []; const idx = [];
    pts.forEach(([z], i) => { const x = K.coastW(z) - 0.15 - k * 1.1; const wv = 0.16 - k * 0.06; pos.push(x - wv, 0, z, x + wv, 0, z); if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
    geo.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
    const m = new T3.Mesh(geo, k ? foamM.clone() : foamM); m.position.y = MAP.SEA_Y + 0.05; m.renderOrder = 4; root.add(m); return m; });
  // distant headland on the left horizon
  const headM = new T3.MeshStandardMaterial({ color: '#4a5a78', roughness: 1, flatShading: true });
  [[-330, B.z + 46, 70, 10, 30], [-300, B.z + 18, 40, 6, 18], [-380, B.z + 80, 90, 15, 40]].forEach(([x, z, sx, sy, sz]) => { const m = new T3.Mesh(new T3.IcosahedronGeometry(1, 1), headM); m.position.set(x, MAP.SEA_Y - sy * 0.25, z); m.scale.set(sx, sy, sz); root.add(m); });
  // beach umbrella (striped canopy) + rocks
  const stripes = ctex(256, 64, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#fff6e6' : '#ff5a4a'; g.fillRect(i * w / 8, 0, w / 8, h); } });
  const umb = new T3.Group();
  const pole = new T3.Mesh(new T3.CylinderGeometry(0.05, 0.05, 2.6, 8), new T3.MeshStandardMaterial({ color: '#e8e2d4', roughness: 0.5 })); pole.position.y = 1.3;
  const can = new T3.Mesh(new T3.ConeGeometry(1.7, 0.6, 16, 1, true), new T3.MeshStandardMaterial({ map: stripes, roughness: 0.7, side: T3.DoubleSide })); can.position.y = 2.6;
  umb.add(pole, can); umb.rotation.z = 0.12; umb.position.set(B.x - 1.6, K.heightAt(B.x - 1.6, B.z + 3.4), B.z + 3.4); root.add(umb);
  const rockM = new T3.MeshStandardMaterial({ color: '#8d8a86', roughness: 0.9, flatShading: true });
  [[-2.6, -2.3, 0.55], [-3.1, -1.6, 0.35], [-2.2, -3.0, 0.3]].forEach(([dx, dz, r]) => { const m = new T3.Mesh(new T3.DodecahedronGeometry(r, 0), rockM); m.position.set(B.x + dx, K.heightAt(B.x + dx, B.z + dz) + r * 0.4, B.z + dz); m.rotation.set(dx, dz, 0); root.add(m); });
  root.traverse((o) => { if (o.isMesh && o.material.isMeshStandardMaterial) { o.castShadow = true; o.receiveShadow = true; } });
  // soft contact shadow (follows the locker)
  const shTex = ctex(128, 128, (g, w, h) => { const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); r.addColorStop(0, 'rgba(20,16,10,0.75)'); r.addColorStop(0.55, 'rgba(20,16,10,0.4)'); r.addColorStop(1, 'rgba(20,16,10,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
  const shadow = new T3.Mesh(new T3.PlaneGeometry(1, 1), new T3.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.renderOrder = 5; root.add(shadow);
  _beach = { root, sun, glitter, glTex: gl, glM, foams, shadow, SUN };
  return _beach;
}

// ── L11–L13 main-street dressing (built once): kerbs + pavements, lamp posts, coloured doors + striped awnings
let _street = null;
function streetDress() {
  if (_street) return _street;
  const S = MAP.STREET, root = new T3.Group(), Y = MAP.LAND_Y + 0.09; root.name = 'streetDress';
  const L = S.z1 - S.z0 + 2, zc = (S.z0 + S.z1) / 2;
  const kerbM = new T3.MeshStandardMaterial({ color: '#e4e1d8', roughness: 0.55, emissive: '#fff4e2', emissiveIntensity: 0.12 });
  const paveM = new T3.MeshStandardMaterial({ color: '#c3bdb0', roughness: 0.8 });
  for (const sd of [-1, 1]) {
    const k = new T3.Mesh(new T3.BoxGeometry(0.2, 0.14, L), kerbM); k.position.set(S.x + sd * (S.road / 2 + 0.1), Y + 0.06, zc); root.add(k);
    const pv = new T3.Mesh(new T3.BoxGeometry(0.75, 0.1, L), paveM); pv.position.set(S.x + sd * (S.road / 2 + 0.55), Y + 0.04, zc); root.add(pv);
  }
  const poleM = new T3.MeshStandardMaterial({ color: '#2b2f3a', roughness: 0.4, metalness: 0.5 });
  const lampM = new T3.MeshBasicMaterial({ color: new T3.Color('#ffe2a8').multiplyScalar(1.6), toneMapped: false });
  const glowTex = ctex(64, 64, (g, w, h) => { const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); r.addColorStop(0, 'rgba(255,220,160,0.9)'); r.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
  for (let i = 0, z = S.z0 + 2.2; z < S.z1; z += 4.4, i++) {
    const sd = i % 2 ? 1 : -1, x = S.x + sd * (S.road / 2 + 0.35);
    const pole = new T3.Mesh(new T3.CylinderGeometry(0.05, 0.07, 2.6, 8), poleM); pole.position.set(x, Y + 1.3, z);
    const arm = new T3.Mesh(new T3.BoxGeometry(0.5, 0.05, 0.05), poleM); arm.position.set(x - sd * 0.22, Y + 2.58, z);
    const lamp = new T3.Mesh(new T3.BoxGeometry(0.26, 0.09, 0.16), lampM); lamp.position.set(x - sd * 0.42, Y + 2.52, z);
    const gl = new T3.Sprite(new T3.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: T3.AdditiveBlending, opacity: 0.5 })); gl.position.copy(lamp.position); gl.scale.setScalar(0.9);
    root.add(pole, arm, lamp, gl);
  }
  // doors + awnings on the street-facing fronts (the street houses are the first entries of towns.houses)
  const DOOR = ['#d6533f', '#2fb3a5', '#3f7fd6', '#e9c046', '#c94a6e', '#5b6bd6', '#3ddc84'];
  const stripes = ctex(128, 32, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#fff6e6' : '#2fb3a5'; g.fillRect(i * w / 8, 0, w / 8, h); } });
  const stripes2 = ctex(128, 32, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#fff6e6' : '#e0533f'; g.fillRect(i * w / 8, 0, w / 8, h); } });
  const awnM = [new T3.MeshStandardMaterial({ map: stripes, roughness: 0.7 }), new T3.MeshStandardMaterial({ map: stripes2, roughness: 0.7 })];
  const houses = K.W().towns.houses.filter((h) => Math.abs(h[0] - S.x) < S.rowX + 0.5 && h[2] > S.z0 - 1 && h[2] < S.z1 + 1);
  houses.forEach(([hx, hy, hz, yaw, sc], i) => {
    const sd = hx > S.x ? 1 : -1, face = hx - sd * 1.15 * sc - sd * 0.03;
    const door = new T3.Mesh(new T3.BoxGeometry(0.06, 0.95, 0.55), new T3.MeshStandardMaterial({ color: DOOR[i % DOOR.length], roughness: 0.5, emissive: DOOR[i % DOOR.length], emissiveIntensity: 0.15 }));
    door.position.set(face, MAP.LAND_Y + 0.52, hz + 0.45 * (i % 2 ? 1 : -1)); root.add(door);
    if (i % 3 !== 2) { const aw = new T3.Mesh(new T3.BoxGeometry(0.6, 0.1, 1.1), awnM[i % 2]); const dz = 0.45 * (i % 2 ? 1 : -1); aw.position.set(face - sd * 0.28, MAP.LAND_Y + 1.42, hz + dz); aw.rotation.z = sd * 0.4; const val = new T3.Mesh(new T3.BoxGeometry(0.04, 0.22, 1.1), awnM[i % 2]); val.position.set(face - sd * 0.56, MAP.LAND_Y + 1.22, hz + dz); root.add(aw, val); }
  });
  root.traverse((o) => { if (o.isMesh && !o.material.isMeshBasicMaterial) { o.castShadow = true; o.receiveShadow = true; } });
  _street = { root };
  return _street;
}
/** L11–L13: lighter road (warm bounce) + the street dressing */
function streetLook(ctx) { ctx.add(streetDress().root); K.W().towns.road.material.emissive.set('#5a5148'); K.W().towns.road.material.emissiveIntensity = 0.55; }

// L14 / L15 top-down on the lake: framed so the two safe zones land at y ≈ 24–30 % and 40–48 % (clear of the captions)
const LAKE_A = { pos: V(MAP.LAKE[0] + 6, 235, MAP.LAKE[1] + 26 + 0.01), look: V(MAP.LAKE[0] + 6, 0, MAP.LAKE[1] + 26), fov: 42 };
const LAKE_B = { pos: V(MAP.LAKE[0] + 4, 200, MAP.LAKE[1] + 21.8 + 0.01), look: V(MAP.LAKE[0] + 4, 0, MAP.LAKE[1] + 21.8), fov: 42 };

export const shots = [
  // ── L01 — frame 0 is the instant of impact at night; the ring races out to the coast + the wall; 8 % push
  { name: 'A01 L01 impact', start: 0, ...S,
    update(ctx) {
      const f = K.frame(ctx, 'impactWide', K.span(ctx, 'b01', 'b02', ctx.t, 'outQuad'));
      K.clip(ctx, 3, 2400); K.tiltShift(ctx, PL.impact, 0.25);
      K.tremble(ctx, 0.9 * Math.exp(-ctx.t * 4.5));
      const P = K.P(ctx); ctx.add(P.comet.root);
      const R = Math.min(150, 18 + 62 * Math.pow(Math.max(0, ctx.t), 0.85));
      P.comet.set({ at: PL.impact, column: 1.4 - 0.25 * smooth(ctx.t / 0.6), flash: Math.max(0, 0.75 - ctx.t * 1.3), ring: R, ringK: 2.2 * (1 - smooth((ctx.t - 1.15) / 0.45)), camPos: f.pos });
      ctx.fx.draw((g) => HUD.flash(g, 0.22 * Math.exp(-ctx.t * 10)));
    } },
  // ── L02 — wallFace: the slab "1" with "? ? ? ? ?" + a heavy padlock hanging across its lower edge; it rattles harder on
  //    every word and light leaks from its seam; LASTED: ? ? ? → LESS THAN 1 DAY on "less"
  { name: 'A02 L02 mystery slab', start: 'b02', ...S,
    update(ctx, lt, u) {
      K.frame(ctx, 'wallFace', ease.outCubic(u));
      const P = K.P(ctx); ctx.add(P.slab1.root); ctx.add(P.padlock.root);
      SLAB_POS(P); P.slab1.set({ lit: 1 + 0.25 * wordPulse(ctx, 'b02') });
      const sh = K.span(ctx, 'b02', 'b03'), wp = wordPulse(ctx, 'b02');
      P.padlock.root.position.set(45.7, LOCK_Y, -38); P.padlock.root.rotation.set(0, -Math.PI / 2, 0.06 * Math.sin(ctx.t * 7)); P.padlock.root.scale.setScalar(LOCK_S);
      P.padlock.set({ shake: 0.15 + 0.5 * sh + 1.1 * wp, t: ctx.t, glow: 0.35 + 0.8 * sh + 0.5 * wp });
      K.tremble(ctx, 0.06 * wp); wallLights(ctx);
      K.lookFrame(ctx, { fog: { density: 0.011, start: 4 } });
      ctx.fx.draw((g) => HUD.flipCounter(g, { y: 1290, label: 'LASTED:', prev: '? ? ?', value: 'LESS THAN 1 DAY', flip: K.span(ctx, 'l02_flip', 0.16), valueSize: 110, k: K.span(ctx, 'b02', 0.2) }));
    } },
  // ── H1 — the padlock snaps open and flies off; the slab starts to flip; the frame burns to white
  { name: 'A03 H1 snap', start: 'b03-0.05', ...S,
    update(ctx) {
      const h = K.huss(ctx, 'b03'); K.world(ctx, h.t);
      K.frame(ctx, 'wallFace', 1);
      const P = K.P(ctx); ctx.add(P.slab1.root); ctx.add(P.padlock.root);
      const lu = K.span(ctx, 'h1_hit', 0.5, h.t);
      SLAB_POS(P); P.slab1.set({ flip: 0.35 * K.span(ctx, 'h1_hit', 0.4, h.t, 'inQuad'), glow: lu, lit: 1 + 2 * lu });
      P.padlock.root.position.set(45.7 - 3 * lu, LOCK_Y + 5 * Math.sin(lu * 2.2), -38 + 4.5 * lu); P.padlock.root.rotation.set(-2 * lu, -Math.PI / 2, -5 * lu); P.padlock.root.scale.setScalar(LOCK_S);
      P.padlock.set({ open: K.span(ctx, 'h1_hit', 0.12, h.t), glow: 1.5, shake: 1.2 * (1 - lu), t: ctx.t });
      wallLights(ctx); K.lookFrame(ctx, { fog: { density: 0.011, start: 4 } });
      // burn to white on the hit, then clear completely by l03_slab + 0.1 so the 9-slab lands crisp
      ctx.fx.draw((g) => HUD.flash(g, K.span(ctx, 'h1_hit', 'h1_white', ctx.t) * (1 - K.span(ctx, 'l03_slab-0.05', 0.15, ctx.t, 'outQuad'))));
    } },
  // ── L03 — day, topDown: the crowd pours in; counter races to 19,000,000+ on "million"; bars on "record"; RECORD; quote pill
  //    (the counter sits just under the slab zone so it can race while the 9-slab is still up)
  { name: 'A04 L03 record crowd', start: 'b04', ...S,
    update(ctx, lt, u) {
      K.frame(ctx, 'topDown', u); K.clip(ctx, 5, 1200); K.tiltShift(ctx, V(4, 0, 0), 0.4);
      const P = K.P(ctx); ctx.add(P.dots.root);
      K.crowdPour(P.dots, K.span(ctx, 'l03_dots', 2.66), ctx.t);   // own end time (≈ 6.59 s), independent of the bars
      const cu = K.span(ctx, 'l03_counter', 'l03_million', ctx.t, 'inCubic');
      const val = cu >= 1 ? '19,000,000+' : Math.round(19e6 * cu).toLocaleString('en-US');
      const ck = K.span(ctx, 'l03_counter', 0.2), land = K.since(ctx, 'l03_million');
      // bars draw early (grey ≈ 5.07 s, yellow ≈ 5.27 s, both full by ≈ 5.77 s) so the comparison reads for > 1.3 s before the cut;
      // on "record" only the yellow bar kicks (overshoot bounce) together with the RECORD stamp
      const rb = K.since(ctx, 'l03_bars'), barBounce = rb > 0 ? 1 + 0.07 * Math.exp(-rb * 5) * Math.sin(rb * 17) : 1;
      ctx.fx.draw((g) => {
        topShade(g, 1040, 0.55 * ck);
        g.save(); const pop = land > 0 ? 1 + 0.07 * Math.exp(-land * 7) * Math.cos(land * 22) : 1; g.translate(HUD.CX, 520); g.scale(pop, pop); g.translate(-HUD.CX, -520);
        HUD.flipCounter(g, { y: 486, label: 'PLAYERS AT THE FINALE', value: val, sub: 'Out of Time, 5 Dec 2026', valueSize: 118, k: ck }); g.restore();
        HUD.compareBars(g, { x: 80, y: 792, w: 820, size: 36, barH: 50, rows: [
          { label: 'PREVIOUS RECORD: 14.3 MILLION (2024)', frac: 14.3 / 19.6, color: '#8e94a3', dur: 0.5, lt: K.since(ctx, 'l03_quote-0.05') },
          { label: 'OVER 19 MILLION', frac: barBounce, color: HUD.COL.yellow, labelColor: HUD.COL.yellow, glow: 'rgba(255,214,60,0.8)', dur: 0.5, lt: K.since(ctx, 'l03_quote+0.15') }] });
        HUD.stamp(g, { text: 'RECORD', x: 735, y: 1440, rot: -0.16, lt: K.since(ctx, 'l03_stamp'), size: 60 });
        HUD.note(g, { text: 'Over 19 million players', strip: 'EPIC ON X, 6 DEC', quote: true, x: 40, y: 1300, k: K.span(ctx, 'l03_quote', 0.25), size: 42 });
      });
    } },
  // ── L04–L06 — lakeHero: the 8 + reflection; CHAPTER 8 struck on "not" (drops away); L05 new banner + wobble; L06 tip → ∞
  //    (the camera eases back + right as it tips so the infinity sign lands centred)
  { name: 'A05 L04-L06 the 8', start: 'b05', ...S,
    update(ctx, lt, u) {
      // the tip starts on "is a" (0.3 s before l06_tip) and lands by ~10.65 s so the ∞ payoff holds ≥ 0.5 s before the cut
      const tip0 = K.tm(ctx, 'l06_tip') - 0.3, land = K.tm(ctx, 'l06_tip') + 0.22;
      const tu = K.span(ctx, tip0, land), ls = ctx.t - land;
      const wide = { pos: V(PL.lake.x + 4.9, 3.0, PL.lake.z + 19), look: V(PL.lake.x + 4.9, 2.0, PL.lake.z), fov: 50 };
      const f = lerpSpec(K.FRAMES.lakeHero(u), wide, ease.inOutCubic(K.span(ctx, tip0 - 0.1, land + 0.15)));
      ctx.cam.set(f); K.clip(ctx, 0.5, 2400);
      K.tremble(ctx, ls > 0 ? 0.35 * Math.exp(-ls * 6) : 0);
      const P = K.P(ctx); ctx.add(P.eight.root); if (tu < 0.25) ctx.add(P.eight.mirror); ctx.add(P.ripple.root);
      const tip = tu < 1 ? ease.inQuad(tu) : 1 - 0.06 * Math.exp(-ls * 6) * Math.sin(ls * 18);
      const wob = K.span(ctx, 'l05_wobble', 0.3) * (1 - tu) * (0.035 + 0.03 * K.span(ctx, 'l05_wobble', 'l06_tip')) * Math.sin(ctx.t * 9);
      P.eight.set({ tip, wobble: wob }); if (P.eight.mirror && tu >= 0.25) P.eight.mirror.visible = false;
      P.ripple.set(V(PL.lake.x + 4.9, 0, PL.lake.z), ls > 0 ? 1 + ls * 9 : 0, ls > 0 ? Math.max(0, 1 - ls / 1.4) : 0);
      const lab = K.project(ctx, V(PL.lake.x + 4.9, 4.3, PL.lake.z));
      const st = K.span(ctx, 'l04_strike', 0.14, ctx.t, 'outCubic'), drop = K.span(ctx, 'l04_strike+0.25', 0.45, ctx.t, 'inCubic');
      const nk = Math.min(K.span(ctx, 'b07', 0.25), K.slabFree(ctx));
      ctx.fx.draw((g) => {
        if (drop < 1) { g.save(); g.translate(0, drop * 900); g.rotate(0.05 * drop); g.globalAlpha = 1 - drop * 0.5; HUD.banner(g, { text: 'CHAPTER 8', y: 540, size: 74, k: K.span(ctx, 'l04_banner', 0.2) }); redStrike(g, st, 250, 590, 740, 490, 18); g.restore(); }
        HUD.banner(g, { text: 'FORTNITE INFINITE: SEASON 1', y: 540, size: 60, k: K.span(ctx, 'l05_banner', 0.2) * (1 - K.span(ctx, tip0 + 0.05, 0.2)) });
        if (lab.vis) HUD.label(g, { x: lab.x, y: lab.y, text: '8, ON ITS SIDE', pin: 110, k: K.span(ctx, 'l06_tip+0.15', 0.25), t: ctx.t, size: 54 });
        HUD.note(g, { text: 'fans still call it Chapter 8', x: 40, y: K.NOTE_Y, color: '#c9ccd6', k: nk, size: 34 });
      });
    } },
  // ── L07 — beachSide: dotted line across the sand; the locker slides from CHAPTER 7 to INFINITE; KEPT; quote pill
  { name: 'A06 L07 locker', start: 'b08', ...S,
    update(ctx, lt, u) {
      const B = PL.beach;
      // a touch lower + closer than before and tilted so the sea (foam, glitter) is the backdrop: less empty sand
      const f = { pos: V(B.x + 15, 3.5, B.z + 0.9 - 0.8 * u), look: V(B.x - 1, 1.25, B.z + 0.5 - 0.2 * u), fov: 40 };
      ctx.cam.set(f); K.clip(ctx, 0.5, 2400); K.W().setShadowFocus(V(B.x, B.y, B.z), 14);
      const P = K.P(ctx); ctx.add(P.locker.root);
      const D = beachDress(); ctx.add(D.root);
      const su = K.span(ctx, 'l07_slide', 'l07_kept', ctx.t, 'inOutCubic'), kl = K.since(ctx, 'l07_kept');
      const lz = lerp(3.6, -0.6, su);
      const LS = 0.8;
      P.locker.root.position.set(B.x - 0.4, B.y + (kl > 0 ? 0.12 * Math.exp(-kl * 9) * Math.abs(Math.sin(kl * 20)) : 0), B.z + lz); P.locker.root.rotation.y = Math.PI / 2; P.locker.root.rotation.z = 0.03 * Math.sin(su * Math.PI); P.locker.root.scale.setScalar(LS);
      P.locker.set({ t: ctx.t, bob: 1 - su * 0.6 });
      D.shadow.position.set(B.x - 0.4, K.heightAt(B.x - 0.4, B.z + lz) + 0.04, B.z + lz); D.shadow.scale.set(1.9 * LS * 1.3, 4.6 * LS * 1.3, 1);
      D.glTex.offset.y = -ctx.t * 0.05; D.glM.opacity = 0.55 + 0.12 * Math.sin(ctx.t * 7);
      D.foams.forEach((m, i) => { m.position.x = 0.25 * Math.sin(ctx.t * 1.6 + i * 1.7); m.material.opacity = 0.55 + 0.3 * Math.sin(ctx.t * 1.6 + i * 1.7 + 1); });
      // low warm sun from the sea side: sky glow toward it, a warm rim on the locker, soft fill from the land side
      const Wd = K.W(), sd = D.SUN.clone().sub(f.pos).normalize();
      Wd.sky.u.uGlowDir.value.copy(sd); { Wd.sky.u.uGlow.value.set('#ffae6a').multiplyScalar(1.15); Wd.sky.u.uGlowPow.value = 5; Wd.sky.u.uHor.value.lerp(new K.THREE.Color('#c99a8a'), 0.4); Wd.sky.u.uZen.value.lerp(new K.THREE.Color('#3b4a7a'), 0.5); }
      K.lookFrame(ctx, { exposure: 0.95, fog: { density: 0.0025 }, grade: { contrast: 1.16, saturation: 1.12 }, bloom: { threshold: 0.9 } });
      K.shotLight(ctx, 0, V(B.x - 3.5, B.y + 4.2, B.z + lz + 2.4), { color: '#ffb46a', intensity: 7, distance: 9, decay: 1.5 });
      const pts = []; for (let i = 0; i <= 12; i++) pts.push(K.project(ctx, V(lerp(B.x - 3.5, B.x + 9, i / 12), B.y + 0.05, B.z + 0.6)));
      const L1 = K.project(ctx, V(B.x + 3, B.y, B.z + 2.0)), L2 = K.project(ctx, V(B.x + 3, B.y, B.z - 0.7));
      const top = K.project(ctx, V(B.x - 0.4, B.y + 4.6 * LS, B.z + lz));
      const dk = K.span(ctx, 'l07_beach', 0.4);
      ctx.fx.draw((g) => {
        g.save(); g.setLineDash([18, 16]); g.lineDashOffset = -ctx.t * 30; g.lineWidth = 9; g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineCap = 'round'; g.shadowColor = 'rgba(255,255,255,0.8)'; g.shadowBlur = 12;
        const n = Math.max(2, Math.round(dk * 12) + 1); g.beginPath(); pts.slice(0, n).forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke(); g.restore();
        for (const [h, txt] of [[L1, 'CHAPTER 7'], [L2, 'INFINITE']]) if (h.vis) HUD.label(g, { x: clamp(h.x, 190, 800), y: h.y, text: txt, pin: 0, dot: false, size: 54, t: ctx.t, k: dk });
        if (top.vis) HUD.stamp(g, { text: 'KEPT', tick: true, x: clamp(top.x, 330, 660), y: Math.max(top.y - 40, 470), rot: -0.1, lt: kl, color: HUD.COL.FACT, size: 72 });
        HUD.note(g, { text: 'Your locker isn’t going anywhere.', strip: 'EPIC, FORTNITE STATUS', quote: true, x: 40, y: 1450, k: K.span(ctx, 'l07_slide+0.35', 0.25), size: 36 });
      });
    } },
  // ── L08 — topDown: BARRIER BAY glows in; 14 pins drop N → S from "14"; counter ticks with them; name ticker
  //    (BARRIER BAY then slides down under the caption band so the pins + Wallside Watch read)
  { name: 'A07 L08 14 locations', start: 'b09', ...S,
    update(ctx, lt, u) {
      K.frame(ctx, 'topDown', u); K.clip(ctx, 5, 1200); K.tiltShift(ctx, V(4, 0, 0), 0.4);
      const P = K.P(ctx); ctx.add(P.pins.root);
      const p0 = K.tm(ctx, 'l08_pins');
      const lab = K.project(ctx, V(MAP.BAY.x, 2, MAP.BAY.z - 10));
      const ck = K.span(ctx, Math.max(K.tm(ctx, 'l08_counter'), K.slabClear(ctx, 'L08')), 0.2);
      pinsAndCounter(ctx, P, ck);
      // BARRIER BAY: cross-fades out in the middle as the pins start, back in below the map (never slides through the captions)
      const outK = 1 - K.span(ctx, p0 - 0.12, 0.2), inK = K.span(ctx, p0 + 0.12, 0.25);
      ctx.fx.draw((g) => {
        if (lab.vis) glowWord(g, 'BARRIER BAY', lab.x, Math.min(lab.y, 900), K.span(ctx, 'l08_label', 0.4) * outK, 108);
        glowWord(g, 'BARRIER BAY', HUD.CX, 1490, inK, 84);
      });
    } },
  // ── L09 — topDown: the last pins land (the counter + ticker finish at 14), then they shrink to dots; a dotted island
  //    outline draws round the map; red strike on "island"; headline
  { name: 'A08 L09 not an island', start: 'b10', ...S,
    update(ctx, lt, u) {
      K.frame(ctx, 'topDown', 1 + 0.4 * u); K.clip(ctx, 5, 1200); K.tiltShift(ctx, V(4, 0, 0), 0.4);
      const P = K.P(ctx); ctx.add(P.pins.root);
      const lp = lastPin(ctx);
      const sk = lerp(PIN_S, 0.3, K.span(ctx, lp + 0.25, 0.35, ctx.t, 'inOutCubic'));
      const ck = 1 - K.span(ctx, lp + 0.2, 0.18);
      pinsAndCounter(ctx, P, ck, sk);
      const N = 72, pts = [];
      for (let i = 0; i <= N; i++) { const a = -Math.PI * 0.62 + i / N * Math.PI * 2; pts.push(K.project(ctx, V(-2 + Math.cos(a) * 57, 0.6, -1 + Math.sin(a) * 76))); }
      const draw = K.span(ctx, lp + 0.3, 'l09_strike', ctx.t, 'inOutSine'), s1 = K.span(ctx, 'l09_strike', 0.14, ctx.t, 'outCubic'), s2 = K.span(ctx, 'l09_strike+0.1', 0.14, ctx.t, 'outCubic');
      const ss = K.since(ctx, 'l09_strike'); if (ss > 0) K.tremble(ctx, 0.25 * Math.exp(-ss * 7));
      const bk = K.span(ctx, lp + 0.4, 0.25), bbk = 1 - K.span(ctx, lp + 0.1, 0.25);
      ctx.fx.draw((g) => {
        if (draw > 0) { const n = Math.max(2, Math.floor(draw * N) + 1); g.save(); g.lineCap = 'round'; g.shadowColor = 'rgba(255,255,255,0.9)'; g.shadowBlur = 18; g.setLineDash([2, 26]); g.lineDashOffset = -ctx.t * 40; g.lineWidth = 15; g.strokeStyle = '#fff';
          g.beginPath(); for (let i = 0; i < n; i++) i ? g.lineTo(pts[i].x, pts[i].y) : g.moveTo(pts[i].x, pts[i].y); g.stroke(); g.restore(); }
        glowWord(g, 'BARRIER BAY', HUD.CX, 1490, bbk, 84);
        redStrike(g, s1, 120, 1010, 900, 470); redStrike(g, s2, 140, 480, 880, 1000);
        banner2(g, ['FIRST BATTLE ROYALE MAP', "THAT ISN'T AN ISLAND"], 290, bk, 56);
      });
    } },
  // ── L10 — eastReveal: pull back + tilt east; THE WALL lights up; UNCHARTED CONTINENT; WALLSIDE WATCH; launch-post pill
  { name: 'A09 L10 continent', start: 'b11', ...S,
    update(ctx) {
      const f = K.FRAMES.eastReveal(ease.inOutCubic(clamp(K.span(ctx, 'l10_pullback', 'b12') * 1.2, 0, 1)));
      ctx.cam.set(f); K.clip(ctx, 3, 2400); K.tiltShift(ctx, V(30, 0, -10), 0.3);
      K.label3D(ctx, V(50, 15, -40), 'THE WALL', { at: 'l10_wallline', pin: 90, size: 56 });
      K.label3D(ctx, V(45.5, 2, 6), 'WALLSIDE WATCH', { at: 'l10_continent-0.45', pin: 110, size: 54 });
      const ck = K.span(ctx, 'l10_wallline+0.6', 0.5);
      ctx.fx.draw((g) => {
        if (ck > 0) { g.save(); g.translate(0, 18 * (1 - ck) + 6 * Math.sin(ctx.t * 1.3)); HUD.label(g, { x: 560, y: 690, text: 'UNCHARTED\nCONTINENT', pin: 0, dot: false, dotted: true, size: 74, k: ck, t: ctx.t }); g.restore(); }
        HUD.note(g, { text: 'what lies beyond it is a mystery. For now…', strip: 'EPIC, LAUNCH POST', quote: true, x: 40, y: 1430, size: 36, k: K.span(ctx, 'l10_wallline+0.35', 0.25) });
      });
    } },
  // ── L11–L12 — dive out of the sky into the SE town → streetPOV; blaster fixed lower right, bobbing; 4 tag pills
  { name: 'A10 L11-L12 first person', start: 'b12', ...S,
    update(ctx) {
      const pov = K.FRAMES.streetPOV(K.span(ctx, 'l11_pov', 'b14'), ctx.t);
      const d = K.span(ctx, 'l11_dive', 'l11_pov', ctx.t);
      let f = pov;
      if (d < 1) f = K.camPath(null, [{ pos: V(MAP.STREET.x + 18, 90, PL.streetStart.z + 40), look: V(MAP.STREET.x, 0, PL.streetStart.z - 6), fov: 50 },
        { pos: V(MAP.STREET.x, 20, PL.streetStart.z + 14), look: V(MAP.STREET.x, 0.5, PL.streetStart.z - 10), fov: 56 }, { pos: pov.pos, look: pov.look, fov: pov.fov }], ease.inOutCubic(d), false);
      ctx.cam.set(f); K.clip(ctx, 0.08, 2400); streetLook(ctx);
      const P = K.P(ctx);
      const raise = ease.outBack(K.span(ctx, 'l11_pov-0.1', 0.4));
      if (raise > 0.01) {
        ctx.add(P.povBlaster.root);
        const bob = Math.sin(ctx.t * Math.PI * 3.6);
        P.povBlaster.root.scale.setScalar(1.1);
        O.attachToCam(P.povBlaster.root, f, [0.115 + 0.005 * bob, -0.25 - 0.12 * (1 - raise) + 0.007 * Math.abs(bob), -0.8], [0.1, Math.PI - 0.5, 0.05]);
      }
      const tags = [['SEPARATE MODE', 'l12_tag1', 'plain'], ['100 PLAYERS', 'l12_tag2', 'plain'], ['ZERO BUILD', 'l12_tag3', 'plain'], ['LIMITED-TIME MODE', 'l12_tag4', 'grey']];
      ctx.fx.draw((g) => { let y = K.NOTE_Y; for (const [txt, m, kind] of tags) { const k = K.span(ctx, m, 0.22); if (k > 0) y += HUD.tagPill(g, { text: txt, y, k, kind, size: 38 }) + 12; } });
    } },
  // ── L13 — the camera pops backward out of the head to over the shoulder: a person cut-out in the street with a small
  //    blaster; the green tick tag lands (tags duck out of the 4-slab's way)
  { name: 'A11 L13 third person', start: 'b14', ...S,
    update(ctx) {
      const PZ = 30.2;
      const head = { pos: V(MAP.STREET.x, 1.05, PZ - 0.2), look: V(MAP.STREET.x, 0.95, PZ - 12.2), fov: 62 };
      const shoulder = { pos: V(MAP.STREET.x + 0.9, 3.3, PZ + 7.6), look: V(MAP.STREET.x - 0.2, 1.75, PZ - 5), fov: 46 };
      const pu = K.span(ctx, 'l13_popback', 0.42);
      const f = lerpSpec(head, shoulder, pu < 1 ? ease.outBack(pu) : 1);
      f.pos.y += 0.02 * Math.sin(ctx.t * 5); ctx.cam.set(f); K.clip(ctx, 0.1, 2400); streetLook(ctx);
      const P = K.P(ctx); ctx.add(P.person.root); ctx.add(P.handBlaster.root);
      const breathe = 1 + 0.012 * Math.sin(ctx.t * 4);
      P.person.root.position.set(MAP.STREET.x, PL.streetPerson.y, PZ); P.person.root.rotation.y = 0.18; P.person.root.scale.set(1, breathe, 1);
      P.handBlaster.root.position.set(MAP.STREET.x + 0.52, PL.streetPerson.y + 0.5, PZ + 0.08); P.handBlaster.root.rotation.set(0, 0.35, -0.1);
      const fr = K.slabFree(ctx);
      const tags = [['SEPARATE MODE', 'plain'], ['100 PLAYERS', 'plain'], ['ZERO BUILD', 'plain'], ['LIMITED-TIME MODE', 'grey']];
      ctx.fx.draw((g) => {
        let y = K.NOTE_Y; for (const [txt, kind] of tags) { const hh = HUD.tagPill(g, { text: txt, y, kind, size: 38, k: y < 440 ? fr : 1 }); y += (hh || 61) + 12; }
        HUD.tagPill(g, { text: 'THIRD PERSON: STILL THE NORMAL MODE', y: Math.max(y + 14, 560), kind: 'tick', size: 38, k: K.span(ctx, 'l13_popback+0.3', 0.22) });
      });
    } },
  // ── L14 — topDown: storm outside one white circle on the lake, ~40 dots run in as it shrinks; pinch → 2 circles on "split"
  { name: 'A12 L14 storm splits', start: 'b15', ...S,
    update(ctx, lt, u) {
      const f0 = K.FRAMES.topDown(u), lz = LAKE_A;
      ctx.cam.set(lerpSpec(f0, lz, ease.inOutCubic(K.span(ctx, 'b15', 'b16')))); K.clip(ctx, 5, 1200);
      const P = K.P(ctx); ctx.add(P.storm.root); ctx.add(P.dots.root);
      const shrink = K.span(ctx, 'l14_tint', 'l14_split', ctx.t, 'inOutSine');
      const st = K.stormPinch(K.span(ctx, 'l14_split', 0.5), { r: lerp(34, 26, shrink) });
      P.storm.set({ ...st, tint: K.span(ctx, 'l14_tint', 0.35), t: ctx.t });
      K.matchDots(P.dots, { count: 40, groups: [{ c: st.c1, r: st.r1 }, { c: st.c2, r: st.r2 }], prev: [{ c: [MAP.LAKE[0], MAP.LAKE[1]], r: st.r1 + 6 }], mix: K.span(ctx, 'l14_split', 'l14_scatter'), t: ctx.t, scale: 2.4 });
      const sp = K.since(ctx, 'l14_split'); if (sp > 0) K.tremble(ctx, 0.2 * Math.exp(-sp * 6));
    } },
  // ── L15 — push in: both circles shrink to spots; the dots thin to 1 each; 2 trophies (N then S, early); WINNER labels
  { name: 'A13 L15 own winner', start: 'b16', ...S,
    update(ctx, lt, u) {
      const a = LAKE_A, b = LAKE_B;
      const f = lerpSpec(a, b, ease.inOutCubic(u)); ctx.cam.set(f); K.clip(ctx, 5, 1200);
      const P = K.P(ctx); ctx.add(P.storm.root); ctx.add(P.dots.root);
      const sh = K.span(ctx, 'l15_shrink', 'l15_trophy1', ctx.t, 'inOutCubic');
      const st = K.stormPinch(1, { r: 26 }), r = lerp(st.r1, 4.5, sh);
      P.storm.set({ c1: st.c1, r1: r, c2: st.c2, r2: r, blend: 0.5, tint: 1, t: ctx.t });
      K.matchDots(P.dots, { count: 40, groups: [{ c: st.c1, r }, { c: st.c2, r }], t: ctx.t, scale: 2.4, thin: sh, keep: [0, 1] });
      // both cups pop early (≈ 27.89 s / 28.09 s) so the two winners stand together ≥ 0.8 s before the L16 slab
      [['l15_shrink+0.35', st.c1], ['l15_shrink+0.55', st.c2]].forEach(([m, c], i) => {
        const tr = P.trophies[i]; ctx.add(tr.root); const k = K.span(ctx, m, 0.3);
        // the north trophy stands a little south-east of its spot so it never reaches the slab zone (y < 440) when the L16 slab slams
        const dz = i === 0 ? 11 : 3, ts = i === 0 ? 4.4 : 5.2;
        // under the top-down lens billboard() lays the card flat (feet at the root, top toward -Z): lift it clear of the
        // highest ground over its whole footprint so it never sinks into the rising land north of the lake
        const tx = c[0] + 9, tz = c[1] + dz; let ty = -1e9;
        for (let ox = -7; ox <= 7; ox += 1.75) for (let oz = -3.4 * ts; oz <= 2; oz += 1.75) ty = Math.max(ty, K.heightAt(tx + ox, tz + oz));
        tr.root.position.set(tx, ty + 1.5, tz); tr.root.scale.setScalar(ts); tr.setPop(k > 0 ? ease.outBack(k) : 0); tr.billboard(f.pos, f.look);
        // WINNER sits to the LEFT of its spot (never stacked above it, never under the caption or a slab)
        const h = K.project(ctx, V(c[0], 2, c[1])), lk = K.span(ctx, m, 0.3);
        ctx.fx.draw((g) => { if (h.vis && lk > 0) { HUD.label(g, { x: h.x - 175, y: h.y + 40, text: 'WINNER', pin: 0, dot: false, size: 50, k: lk, t: ctx.t });
          g.save(); g.globalAlpha = lk; g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 4; g.beginPath(); g.moveTo(h.x - 70, h.y + 22); g.lineTo(h.x - 22, h.y + 6); g.stroke(); g.restore(); } });
      });
      ctx.fx.draw((g) => { HUD.note(g, { text: 'each with its own winner', strip: 'EPIC, UPDATE NOTES', quote: true, x: 40, y: 1330, size: 40, k: K.span(ctx, 'l15_shrink+0.25', 0.25) }); HUD.subLine(g, { text: 'Solos and Duos, at random', x: 60, y: 1458, align: 'left', size: 34, k: K.span(ctx, 'l15_shrink+0.4', 0.25) }); });
    } },
];
