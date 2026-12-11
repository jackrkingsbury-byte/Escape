/*
 * src/fn03/shots.js — fn03 "Ranking all 14 new spots in Fortnite Infinite" episode entry
 * (render.mjs --shots /src/fn03/shots.js). GRAPHICS ONLY: no cast. The foundation (world, HUD, props, objects, look, story
 * state, the auto tier board, framings) lives in kit.js (+ world.js, props.js, objects.js, hud.js) and sets.js.
 * src/fn01 and src/fn02 are not imported.
 * Acts are loaded with DYNAMIC imports so a broken act cannot break the other; ?act=N (render.mjs --query "act=2")
 * loads only that act:
 *   act1.js  HOOK + D + C + B TIER + A TIER up to H2   (L01–L15 + H1, H2; beats b01–b17)   t 0 … b18 (31.334)
 *   act2.js  rest of A TIER + S TIER + LAST PICK + ENDING (L16–L27 + H3; beats b18–b30)     t b18 … end (59.245)
 *   node render.mjs --timeline episodes/fn03_spots/timeline.json --shots /src/fn03/shots.js --scale 0.5 --preview 2 \
 *     --previewDir out/<yours> --workers 1 --timeout 3000 [--times 3.2,7.5] [--query "act=2"]
 */
import * as K from './kit.js';
import { sets } from './sets.js';

export { sets };
export const cast = {};
export const renderFrame = K.renderFrame;
export const lazySets = false;
export const captionOptions = { preset: 'v2' };
export function init(ctx) { K.initProps(ctx); }

const QS = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
const ACT = QS.get('act');
const ACTS = ['./act1.js', './act2.js'];
const load = (p) => import(p).catch((e) => { console.error(`fn03: ${p} failed to load:`, e); return { shots: [] }; });
const mods = await Promise.all(ACTS.map(load));
let list = ACT ? (mods[+ACT - 1] ? mods[+ACT - 1].shots || [] : []) : mods.flatMap((m) => m.shots || []);
// the engine needs a shot at t = 0: when only act 2 is loaded, hold its first shot from 0
if (list.length && list[0].start !== 0 && list[0].start != null) list = [{ ...list[0], name: `${list[0].name} (from 0)`, start: 0 }, ...list.slice(1)];
// the auto HUD's TOP layer (moving cards, chip, tab, last-pick tile) is flushed AFTER each shot's own graphics
list = list.map((s) => ({ ...s, update(ctx, ...a) { if (s.update) s.update(ctx, ...a); K.hudAutoTop(ctx); } }));
export const shots = list;
