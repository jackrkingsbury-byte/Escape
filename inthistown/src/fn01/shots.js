/*
 * src/fn01/shots.js — fn01 "What's Behind the Wall? 4 Theories, Ranked" episode entry
 * (render.mjs --shots /src/fn01/shots.js). GRAPHICS ONLY: no cast. The foundation (world, wall variants, fog, HUD,
 * props, look, story state, framings) lives in kit.js (+ world.js, props.js, hud.js) and sets.js.
 * Acts are loaded with DYNAMIC imports so a broken act cannot break the other; ?act=N (render.mjs --query "act=2")
 * loads only that act:
 *   act1.js  HOOK + THEORY 1 + THEORY 2   (L01–L13 + H1)   t 0 … b15
 *   act2.js  THEORY 3 + THEORY 4 + ENDING (L14–L27 + H2, H3) t b15 … end
 *   node render.mjs --timeline episodes/fn01_wall/timeline.json --shots /src/fn01/shots.js --scale 0.5 --preview 2 \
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
const load = (p) => import(p).catch((e) => { console.error(`fn01: ${p} failed to load:`, e); return { shots: [] }; });
const mods = await Promise.all(ACTS.map(load));
let list = ACT ? (mods[+ACT - 1] ? mods[+ACT - 1].shots || [] : []) : mods.flatMap((m) => m.shots || []);
// the engine needs a shot at t = 0: when only act 2 is loaded, hold its first shot from 0
if (list.length && list[0].start !== 0 && list[0].start != null) list = [{ ...list[0], name: `${list[0].name} (from 0)`, start: 0 }, ...list.slice(1)];
export const shots = list;
