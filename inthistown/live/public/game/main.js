// Boot + realtime loop for the overlay.
//
// requestAnimationFrame on the creator's GPU (not the deterministic timeline renderer the episodes use):
//   fonts → config → renderer/camera → world → game → websocket → loop.
// Performance knobs (config.graphics or URL): preset (low | normal | high, ?preset=), maxFps ('auto': 30, 15 on a 2-core PC), autoLow, maxPixelRatio,
// renderScale, shadows (off: cheap blob shadows instead), bloom, antialias, fxScale, skinned characters.
// AUTO QUALITY STEP-DOWN (graphics.autoLow, default on; ?autolow=0 turns it off): when the average frame rate over
// 4 s (15 s on a 2-core PC; graphics.autoLowSec sets your own) is under min(40, 0.85 × maxFps) (10 fps on a 2-core PC;
// graphics.autoLowFps sets your own), the overlay switches to the LOW preset live (shadows off, renderScale 0.8,
// fxScale 0.5, 10 citizens); still slow over the next window → renderScale 0.7. It never steps back up. The first
// 20 s and the time the neural voice is still loading (server state 'starting') are not counted.

import * as THREE from 'three';
import { loadConfig, LOW_PRESET } from './config.js';
import { CHARACTER_OPTIONS } from '/src/characters.js';
import { BlobShadows } from './blobs.js';
import { CharTexSweeper } from './texgc.js';   // frees the GPU copy of faces / emblems no character wears any more
import { buildWorld, GATE_Z } from './world.js';
import { UI } from './ui.js';
import { Sound, Narrator } from './audio.js';
import { Game } from './game.js';
import { Net } from './net.js';
import { pumpBuilds } from './actors.js';
import { updateEmotes, setEmoteSound } from './emotes.js';   // procedural emotes (post-pass on posed actors)

const STAGE_W = 1080, STAGE_H = 1920;

async function boot() {
  // fonts first: the gate sign is painted on a canvas with Luckiest Guy
  try { await Promise.race([Promise.all([document.fonts.load('80px "ITT Luckiest"'), document.fonts.load('900 40px "ITT Nunito"')]), new Promise((r) => setTimeout(r, 3000))]); } catch { /* fall back */ }
  const cfg = await loadConfig();
  const q = new URLSearchParams(location.search);
  // one SkinnedMesh per character (≈1-2 draw calls each instead of ~13): the line, the town and Gus stay cheap
  CHARACTER_OPTIONS.skinned = cfg.graphics.skinned !== false;
  if (q.get('bg')) document.body.style.background = q.get('bg');

  // ── renderer ──
  const canvas = document.getElementById('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !!cfg.graphics.antialias, powerPreference: 'high-performance', alpha: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = !!cfg.graphics.shadows; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const camera = new THREE.PerspectiveCamera(60, STAGE_W / STAGE_H, 0.3, 120);
  // Framing (FIXER round 1): lower and closer than before, so the gate, Gus and the visitor fill roughly the 27%-62%
  // band of the 9:16 frame (gate top ≈ 520 px, visitor's feet ≈ 1200 px) — the part of a phone screen that TikTok's
  // own UI (top bar, chat, gift bar) leaves free. The front of the queue sits just below.
  const CAM_POS = new THREE.Vector3(0.55, 1.55, 2.7), CAM_LOOK = new THREE.Vector3(-0.45, 1.9, -8);
  camera.position.copy(CAM_POS); camera.lookAt(CAM_LOOK);

  const world = buildWorld({ renderer, cfg });
  // soft round blob shadows under every character when real shadows are off (one instanced draw call)
  const blobs = new BlobShadows(world.scene, { max: 64, enabled: !cfg.graphics.shadows && cfg.graphics.blobShadows !== false });
  const texSweep = new CharTexSweeper(world.scene, { every: 15 });
  // TikTok safe zone (config overlay.safeTop / safeBottom, px of the 1920 px stage): help, banners and chips stay inside
  const st = document.documentElement.style;
  st.setProperty('--safe-top', (Number(cfg.overlay.safeTop) || 150) + 'px');
  st.setProperty('--safe-bottom', (Number(cfg.overlay.safeBottom) || 1340) + 'px');
  const ui = new UI(cfg);
  const sound = new Sound(cfg);
  setEmoteSound(sound);
  if (cfg.emotes && cfg.emotes.enabled === false) document.querySelector('#help [data-help="emotes"]')?.remove();   // no emote help when off
  const narrator = new Narrator(cfg, sound);
  const net = new Net((m) => game.handle(m), (up) => { if (!up) game.socketDown(); });
  const game = new Game({ world, ui, sound, narrator, cfg, camera, net });
  game.renderer = renderer; game.gifts.snapshotLook();     // the nuke puts exactly this look back afterwards
  ui.setStatus({ mode: 'offline' });

  // optional bloom (off by default — the lantern/torch glows are sprites, so it still looks warm without it)
  let composer = null;
  if (cfg.graphics.bloom) {
    const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
      import('three/addons/postprocessing/EffectComposer.js'), import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/UnrealBloomPass.js'), import('three/addons/postprocessing/OutputPass.js')]);
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(world.scene, camera));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(512, 910), 0.45, 0.6, 0.82));
    composer.addPass(new OutputPass());
  }

  // ── fit the 9:16 stage into the window (centred; landscape leaves transparent sides) ──
  const stage = document.getElementById('stage');
  function resize() {
    const s = Math.min(innerWidth / STAGE_W, innerHeight / STAGE_H);
    stage.style.transform = `translate(${-STAGE_W * s / 2}px, ${-STAGE_H * s / 2}px) scale(${s})`;
    const pr = Math.min(devicePixelRatio || 1, cfg.graphics.maxPixelRatio) * cfg.graphics.renderScale;
    const w = Math.max(64, Math.round(STAGE_W * s * pr)), h = Math.max(64, Math.round(STAGE_H * s * pr));
    renderer.setPixelRatio(1); renderer.setSize(w, h, false);
    canvas.style.width = STAGE_W + 'px'; canvas.style.height = STAGE_H + 'px';
    if (composer) composer.setSize(w, h);
  }
  addEventListener('resize', resize); resize();

  // ── sound: unlock on first gesture in a normal browser (OBS autoplays) ──
  await sound.init().catch(() => {});
  await narrator.init().catch(() => {});
  const hint = document.getElementById('sound');
  const unlock = () => { sound.resume(); hint.style.display = 'none'; };
  if (sound.blocked) hint.style.display = 'block';
  addEventListener('pointerdown', unlock); hint.addEventListener('click', unlock);

  // ── hotkeys (work whenever the overlay page has focus; OBS: right-click the source → Interact) ──
  addEventListener('keydown', (e) => {
    unlock();
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'a') game.control('accept');
    else if (k === 'd') game.control('deny');
    else if (k === 's') game.control('skip');
    else if (k === 'p') game.control('togglePause');
    else if (k === 'm') { narrator.setEnabled(!narrator.enabled); ui.banner('share', narrator.enabled ? 'Narrator ON 🔊' : 'Narrator OFF 🔇', '', { dur: 1.4 }); }
  });

  // ── test hook (devtools / automated checks). Refuses to inject anything while connected to a real LIVE. ──
  window.__overlay = {
    game, world, ui, camera, cfg, narrator, sound, renderer,
    inject(m) { if (game.mode === 'live' && m.type !== 'control') { console.warn('[overlay] refusing to inject test events during a real LIVE'); return false; } game.handle(m); return true; },
    /** the auto quality step: 0 = as configured, 1 = LOW preset, 2 = LOW + renderScale 0.7 */
    quality: () => QA.step,
    blobs,
    texSweep,
    /** perf / leak numbers (test/perf_soak.mjs): renderer.info, scene objects, DOM nodes, tweens, particles, audio nodes */
    stats() {
      let n = 0; world.scene.traverse(() => { n++; });
      const i = renderer.info;
      return { fps: QA.fps, calls: i.render.calls, tris: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures,
        programs: i.programs ? i.programs.length : 0, sceneObjects: n, dom: document.getElementsByTagName('*').length,
        heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
        tweens: (game.gifts?.tweens?.length || 0) + (game.town?.tw?.list?.length || 0) + (game.spect?.tw?.list?.length || 0),
        particles: game.gifts?.fx?.count?.() || 0, audioNodes: sound.activeNodes ?? null, quality: QA.step, texFreed: texSweep.freed };
    },
  };

  net.start();

  // ── realtime loop ──
  document.getElementById('loading').style.opacity = '0';
  setTimeout(() => document.getElementById('loading').remove(), 700);
  const debug = q.get('debug') === '1';
  let last = performance.now(), t = 0, frames = 0, fpsT = 0;
  // frame cap (graphics.maxFps, default 30): a frame is drawn only when its time has come (the rest of the rAF ticks
  // return at once), so a 144 Hz monitor doesn't render 144 frames a second of a 30 fps-looking cartoon
  const maxFps = Math.max(12, Math.min(240, Number(cfg.graphics.maxFps) || 30));
  const minGap = 1000 / maxFps - 1.5;
  // auto low: frame rate of drawn frames per 1 s, averaged over the last `winN` seconds
  const QA = { step: 0, fps: 0, win: [], frames: 0, t0: performance.now(), slowSince: 0, stepAt: 0, voiceLoading: true, bootAt: performance.now() };
  // the step-down line: ~40 fps (or 85 % of maxFps); on a 2-core PC (graphics.weakPc) 10 fps — its normal rate is
  // 13-14 of 15, so 85 % (12.75) stepped down within seconds of opening (laptop retest). graphics.autoLowFps: own value.
  const lowAt = Number(cfg.graphics.autoLowFps) > 0 ? Number(cfg.graphics.autoLowFps)
    : cfg.graphics.weakPc ? Math.min(10, maxFps * 0.67) : Math.min(40, maxFps * 0.85);
  // how many seconds are averaged: 4, or 15 on a 2-core PC — there a big moment (the ACCEPTED sign, a gift) dips under
  // 10 fps for a few seconds while the 20 s average stays 12.6-14.9 (laptop retest: a 4 s average stepped down twice
  // on such dips in 17 min, for good). graphics.autoLowSec: own value (2-60).
  const winN = Number(cfg.graphics.autoLowSec) > 0 ? Math.max(2, Math.min(60, Math.round(Number(cfg.graphics.autoLowSec))))
    : cfg.graphics.weakPc ? 15 : 4;
  // the voice's first load (~2 min on the 2-core laptop) takes most of the CPU: frames are slow THEN only, so the
  // step-down ignores that time (laptop retest: it stepped down twice while loading and stayed low all night).
  // Checked every 5 s until the voice is ready (or failed / off), at most 4 minutes.
  const voiceCheck = async () => {
    try { const j = await (await fetch('/tts/voices', { cache: 'no-store' })).json(); QA.voiceLoading = j?.neural?.state === 'starting'; }
    catch { QA.voiceLoading = false; }
    if (QA.voiceLoading && performance.now() - QA.bootAt < 240000) setTimeout(voiceCheck, 5000);
    else { QA.voiceLoading = false; QA.stepAt = performance.now(); QA.win.length = 0; }
  };
  voiceCheck();
  function stepDown() {
    const G = cfg.graphics;
    if (QA.step === 0) {
      Object.assign(G, { shadows: false, blobShadows: true, renderScale: Math.min(G.renderScale || 1, LOW_PRESET.renderScale),
        fxScale: Math.min(G.fxScale ?? 1, LOW_PRESET.fxScale) });
      cfg.timings.maxCitizensShown = Math.min(cfg.timings.maxCitizensShown || 14, LOW_PRESET.maxCitizensShown);
      if (renderer.shadowMap.enabled) {
        renderer.shadowMap.enabled = false;
        world.scene.traverse((o) => { if (o.isLight) o.castShadow = false; if (o.material) { const m = Array.isArray(o.material) ? o.material : [o.material]; for (const x of m) x.needsUpdate = true; } });
      }
      blobs.setEnabled(true);
      if (game.gifts?.fx) game.gifts.fx.scale = G.fxScale;
      if (game.spect?.fx) game.spect.fx.scale = G.fxScale;
      try { game.trimCitizens?.(); } catch { /* optional */ }
    } else {
      cfg.graphics.renderScale = Math.min(cfg.graphics.renderScale, 0.7);
    }
    QA.step++; QA.stepAt = performance.now();
    resize();
    console.info(`[overlay] auto quality: step ${QA.step} (avg ${QA.fps} fps < ${lowAt.toFixed(0)}) → renderScale ${cfg.graphics.renderScale}, shadows ${cfg.graphics.shadows ? 'on' : 'off'}`);
  }
  function measure(now) {
    QA.frames++;
    if (now - QA.t0 < 1000) return;
    const f = QA.frames * 1000 / (now - QA.t0); QA.frames = 0; QA.t0 = now;
    if (document.hidden) { QA.win.length = 0; return; }        // a hidden tab is throttled: not a slow PC
    QA.win.push(f); if (QA.win.length > winN) QA.win.shift();
    QA.fps = Math.round(QA.win.reduce((a, b) => a + b, 0) / QA.win.length);
    if (cfg.graphics.autoLow === false || QA.step >= 2 || QA.win.length < winN) return;
    if (QA.voiceLoading) return;                              // the voice is still loading: not the overlay's fault
    if (now - QA.bootAt < 20000) return;                      // the first 20 s (models, textures, shaders) never count
    if (now - QA.stepAt < (QA.step ? 6000 : 4000)) return;   // after a step: give the new settings a few seconds
    if (QA.fps < lowAt) { stepDown(); QA.win.length = 0; }
  }
  let lastDraw = 0;
  // ── camera shots (config camera.*): wide town shot, or a close cinematic shot of the visitor + Gus at the desk.
  // game.camFocus follows who is speaking: 'message' (the visitor's comment), 'gus' (his answer), 'avatar' (the verdict)
  const CC = cfg.camera || {};
  // Head-height, close cinematic shots (round 3): over the applicant's shoulder at Gus's desk, both big in the lower
  // half of the 9:16 frame, MAIN STREET receding behind the gate. Every shot carries its own fov (lerped).
  const S = (p, l, fov) => ({ pos: new THREE.Vector3(...p), look: new THREE.Vector3(...l), fov });
  const SH = {
    none: S([0.55, 1.55, 2.7], [-0.45, 1.9, -8], 58),              // between turns: road through the arch, desk, line at the side
    wide: S([0.75, 2.1, 5.6], [0.0, 2.4, -6], 62),                // gifts / party / VIP / Rosa: room for the spectacle
    gate: S([0.55, 1.6, 1.9], [-0.85, 1.45, -3.0], 50),           // two-shot: Gus at his desk + the applicant, street behind
    message: S([0.5, 1.55, 1.0], [-0.5, 1.5, -2.6], 48),          // the viewer's line (applicant big, Gus at the left)
    viewer: S([0.55, 1.55, 0.75], [-0.4, 1.45, -2.55], 46),       // TURN-TAKING: two-shot favouring the viewer while their comment is read
    // Gus while he answers: head + beanie between the entry card (top ~190-540 px) and the caption (~1100-1330 px),
    // wide enough for the "in this town!" hoodie print (beanie top ≈ 570 px, print bottom ≈ 1060 px of 1920)
    gus: S([0.88, 1.8, 1.16], [-1.75, 1.35, -3.65], 48),
    avatar: S([0.6, 1.6, 1.1], [-0.35, 1.5, -2.6], 44),           // the verdict: close on the applicant (Gus at the left)
  };
  window.__overlay.shots = SH;   // test hook: framing checks
  const camPos = SH.none.pos.clone(), camLook = SH.none.look.clone();
  let camFov = SH.none.fov;
  function shotFor() {
    if (CC.cinematic === false) return game.current ? 'gate' : 'none';
    const T = game.current;
    // gifts never take the camera off a turn that is being read / answered: the 3D effect plays in that shot
    const turnLive = T && !T.cancelled && T.phase !== 'walk' && !T.verdictShown;
    if ((game.gifts.running || game.partyOn || game.rosaBusy) && !turnLive) return 'wide';
    if (!T || T.phase === 'walk') return 'none';
    if (T.verdictShown && T.outcome && T.outcome !== 'accept') return 'wide';   // the launch / jail needs the sky
    const f = game.camFocus;
    return SH[f] && f !== 'none' ? f : 'gate';
  }
  const stageErr = new Map();
  const safe = (name, fn) => { try { fn(); } catch (e) { const n = (stageErr.get(name) || 0) + 1; stageErr.set(name, n); if (n <= 3) console.error(`[overlay] ${name} failed`, e); } };
  function frame(now) {
    requestAnimationFrame(frame);
    if (now - lastDraw < minGap) return;          // frame cap
    lastDraw = now;
    measure(now);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now; t += dt;
    // every stage is guarded: one broken effect must never freeze the picture (the old "stays white" bug)
    safe('builds', () => pumpBuilds(game.current ? 8 : 12));
    safe('game', () => game.update(dt));
    safe('emotes', () => updateEmotes(dt, t));   // after the actors are posed this frame, before render
    safe('world', () => world.update(t, dt));
    safe('camera', () => {
      const sh = SH[shotFor()];
      const k = 1 - Math.exp(-dt * (Number(CC.speed) || 2.4));
      camPos.lerp(sh.pos, k); camLook.lerp(sh.look, k);
      camFov += (sh.fov - camFov) * k;
      if (Math.abs(camera.fov - camFov) > 0.01) { camera.fov = camFov; camera.updateProjectionMatrix(); }
      camera.position.set(camPos.x + Math.sin(t * 0.21) * 0.05, camPos.y + Math.sin(t * 0.17) * 0.025, camPos.z);
      camera.lookAt(camLook);
      game.gifts.applyCamera(camera, camLook, dt);   // gift effects: camera shake, punch-in zoom, slow-mo easing
      if (game.town) game.town.applyCamera(camera);  // stamp / launcher kicks
    });
    safe('blobs', () => blobs.update(game));
    safe('texgc', () => texSweep.update(dt));
    safe('tags', () => { ui.avoidRects = game.performerRects(); ui.update(camera, game.moreInfo()); });
    if (composer) composer.render(); else renderer.render(world.scene, camera);
    if (debug) { frames++; fpsT += dt; if (fpsT > 0.5) { ui.fps(`${Math.round(frames / fpsT)} fps · ${renderer.info.render.calls} calls · ${game.actors.size} chars`); frames = 0; fpsT = 0; } }
  }
  requestAnimationFrame(frame);
}

boot().catch((e) => {
  console.error('[overlay] boot failed', e);
  const l = document.getElementById('loading');
  if (l) { l.style.font = '900 30px sans-serif'; l.style.padding = '40px'; l.textContent = 'Overlay failed to start: ' + (e && e.message ? e.message : e); }
});
