/*
 * src/fn01/sets.js — the one fn01 set, 'barrier': the whole Barrier Bay diorama + the wall + the fog beyond (world.js).
 * set.update(t) runs every frame BEFORE shot.update: it applies the timeline story state (kit.world) and queues the
 * automatic HUD (status chip, theory card → tab, notes). set.post feeds the per-mood grade into look.js.
 * Anchors (ctx.anchor('name') / 'barrier:name'): bay, watch, eye, wallTop, wallFoot, section, beam, fogDeep.
 */
import * as THREE from 'three';
import { buildWorld, MAP } from './world.js';
import { registerWorld, world, hudAuto, moodPost } from './kit.js';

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
        bay: MAP.BAY.clone(), watch: MAP.WATCH.clone(), eye: MAP.EYE.clone(),
        wallTop: V(50, MAP.WALL_H + 0.5, 4), wallFoot: V(MAP.RIB_X - 0.5, MAP.LAND_Y, 4),
        section: V(50, 7, MAP.SECTION_Z), beam: MAP.BEAM.clone(), fogDeep: V(140, 8, 0),
      },
      post: (c) => moodPost(c),
      update(t) { world(ctx, t); hudAuto(ctx, t); },
    };
  },
};
