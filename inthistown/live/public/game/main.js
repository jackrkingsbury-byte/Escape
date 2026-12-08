// Boot + realtime loop for the overlay.
//
// requestAnimationFrame on the creator's GPU (not the deterministic timeline renderer the episodes use):
//   fonts → config → renderer/camera → world → game → websocket → loop.
// Performance knobs (config.graphics or URL): maxPixelRatio (default 1), renderScale, shadows, bloom, antialias.

import * as THREE from 'three';
import { loadConfig } from './config.js';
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
  };

  net.start();

  // ── realtime loop ──
  document.getElementById('loading').style.opacity = '0';
  setTimeout(() => document.getElementById('loading').remove(), 700);
  const debug = q.get('debug') === '1';
  let last = performance.now(), t = 0, frames = 0, fpsT = 0;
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
    gus: S([0.15, 1.65, -0.35], [-1.75, 1.5, -3.65], 44),         // over the applicant's shoulder onto Gus at the desk
    avatar: S([0.6, 1.6, 1.1], [-0.35, 1.5, -2.6], 44),           // the verdict: close on the applicant (Gus at the left)
  };
  window.__overlay.shots = SH;   // test hook: framing checks
  const camPos = SH.none.pos.clone(), camLook = SH.none.look.clone();
  let camFov = SH.none.fov;
  function shotFor() {
    if (CC.cinematic === false) return game.current ? 'gate' : 'none';
    if (game.gifts.running || game.partyOn || game.rosaBusy) return 'wide';
    const T = game.current;
    if (!T || T.phase === 'walk') return 'none';
    if (T.verdictShown && T.outcome && T.outcome !== 'accept') return 'wide';   // the launch / jail needs the sky
    const f = game.camFocus;
    return SH[f] && f !== 'none' ? f : 'gate';
  }
  const stageErr = new Map();
  const safe = (name, fn) => { try { fn(); } catch (e) { const n = (stageErr.get(name) || 0) + 1; stageErr.set(name, n); if (n <= 3) console.error(`[overlay] ${name} failed`, e); } };
  function frame(now) {
    requestAnimationFrame(frame);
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
