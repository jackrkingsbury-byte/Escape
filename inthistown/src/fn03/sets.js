/*
 * src/fn03/sets.js — the one fn03 set, 'barrier': the whole Barrier Bay diorama + the wall + the fog beyond (world.js).
 * set.update(t) runs every frame BEFORE shot.update: it applies the timeline story state (kit.world: mood, lamps, glyphs,
 * every prop neutral, the 14 pins + stand-up icons) and queues the automatic HUD (kit.hudAuto: title, tier board + cards,
 * reason plates, map note, footer, chip, tab, last-pick tile). set.post feeds the per-mood grade into look.js.
 * Anchors (ctx.anchor('name')): bay, watch, wallTop, wallFoot, fogDeep, town, pin0 … pin13.
 */
import * as THREE from 'three';
import { buildWorld, MAP } from './world.js';
import { registerWorld, world, hudAuto, moodPost, PLACES, pinPos } from './kit.js';

export const sets = {
  barrier: (ctx) => {
    const W = buildWorld();
    registerWorld(W);
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const pins = {}; for (let i = 0; i < 14; i++) pins[`pin${i}`] = pinPos(i);
    return {
      root: W.root, W,
      background: new THREE.Color('#2a2c40'),
      fog: null,
      exposure: 1.0,
      anchors: {
        bay: MAP.BAY.clone(), watch: MAP.WATCH.clone(),
        wallTop: V(50, MAP.WALL_H + 0.5, 4), wallFoot: V(MAP.RIB_X - 0.5, MAP.LAND_Y, 4), fogDeep: V(140, 8, 0),
        town: PLACES.town.clone(), ...pins,
      },
      post: (c) => moodPost(c),
      update(t) { world(ctx, t); hudAuto(ctx, t); },
    };
  },
};
