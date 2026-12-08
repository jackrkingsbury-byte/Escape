// GPU texture sweep for the characters' painted faces and shirt emblems.
//
// The character engine (src/characters.js, shared with the episodes) caches one canvas texture per face colour combo x
// expression x blink (and per emblem kind x colours x number), and never frees them: over a long LIVE with hundreds of
// different viewers the GPU kept every face anyone ever made (the 10-minute soak: textures 92 -> 382, still rising).
//
// watchCharacter(root) (actors.js, on every character build) records every texture that is ever put on a face /
// emblem material — faces change texture many times a second (blinks, expressions), so a snapshot would miss most of
// them. Every `every` seconds the sweeper frees the GPU copy of each recorded texture that no character in the scene
// wears right now and that was not put on a face for `idle` seconds (so the blink / smile textures of the people still
// here stay on the GPU; only faces of people who left, or expressions nobody makes any more, are freed). The texture object stays in the engine's cache, so if that face comes back three.js simply uploads
// it again (one small upload). No per-frame work, no per-frame allocations.
const NAMES = new Set(['face', 'emblem']);
const SEEN = new Map();   // texture put on a face / emblem material (maybe still on the GPU) → when it was last put on
let TICK = 0;             // seconds, advanced by the sweeper (no clock calls in the setter)

/** record the face / emblem textures of a freshly built character, now and whenever its face changes */
export function watchCharacter(root) {
  if (!root || typeof root.traverse !== 'function') return;
  root.traverse((o) => {
    if (!o.isMesh || !NAMES.has(o.name)) return;
    const m = o.material; if (!m || Array.isArray(m)) return;
    if (m.map) SEEN.set(m.map, TICK);
    if (m.__ittWatched) return;
    const d = Object.getOwnPropertyDescriptor(m, 'map');
    if (!d || !('value' in d) || !d.configurable) return;   // not a plain data property: leave it alone
    let cur = d.value;
    Object.defineProperty(m, 'map', { configurable: true, enumerable: true,
      get() { return cur; }, set(t) { cur = t; if (t) SEEN.set(t, TICK); } });
    m.__ittWatched = true;
  });
}

export class CharTexSweeper {
  constructor(scene, { every = 15, idle = 30 } = {}) {
    this.scene = scene; this.every = every; this.idle = idle; this.t = 0;
    this.known = SEEN;
    this.live = new Set();    // reused scratch set
    this.freed = 0; this.sweeps = 0;
    this._visit = (o) => {
      if (!o.isMesh || !NAMES.has(o.name)) return;
      const m = o.material; if (!m || Array.isArray(m)) return;
      const t = m.map; if (!t) return;
      this.live.add(t); SEEN.set(t, TICK);
    };
  }
  update(dt) {
    this.t += dt; TICK += dt;
    if (this.t < this.every) return 0;
    this.t = 0;
    return this.sweep();
  }
  sweep() {
    this.live.clear();
    this.scene.traverse(this._visit);
    let n = 0;
    for (const [t, at] of SEEN) {
      if (this.live.has(t) || TICK - at < this.idle) continue;
      SEEN.delete(t);
      try { t.dispose(); n++; } catch (e) { /* ignore */ }
    }
    this.freed += n; this.sweeps++;
    return n;
  }
}
