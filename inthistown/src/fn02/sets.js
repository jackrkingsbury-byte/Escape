/*
 * src/fn02/sets.js — the one fn02 set, 'barrier': the whole Barrier Bay diorama + the wall + the fog beyond (world.js).
 * set.update(t) runs every frame BEFORE shot.update: it applies the timeline story state (kit.world: mood, lamps, glow
 * line, glyphs, GROUND_FX off, every prop neutral) and queues the automatic HUD (hook title, 9-pip strip, countdown slab
 * → "#n" tab, status chip). set.post feeds the per-mood grade into look.js.
 * Anchors (ctx.anchor('name')): bay, watch, wallTop, wallFoot, fogDeep, impact, land2, hammer, tower, lake, beach, vaultRoom.
 */
import * as THREE from 'three';
import { buildWorld, MAP } from './world.js';
import { registerWorld, world, hudAuto, moodPost, PLACES } from './kit.js';

export const sets = {
  barrier: (ctx) => {
    const W = buildWorld();
    registerWorld(W);
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    return {
      root: W.root, W,
      background: new THREE.Color('#2a2c40'),
      fog: null,
      exposure: 1.0,
      anchors: {
        bay: MAP.BAY.clone(), watch: MAP.WATCH.clone(),
        wallTop: V(50, MAP.WALL_H + 0.5, 4), wallFoot: V(MAP.RIB_X - 0.5, MAP.LAND_Y, 4), fogDeep: V(140, 8, 0),
        impact: PLACES.impact.clone(), land2: PLACES.land2.clone(), hammer: PLACES.hammer.clone(), tower: PLACES.tower.clone(),
        lake: PLACES.lake.clone(), beach: PLACES.beach.clone(), vaultRoom: PLACES.vaultRoom.clone(),
      },
      post: (c) => moodPost(c),
      update(t) { world(ctx, t); hudAuto(ctx, t); },
    };
  },
};
