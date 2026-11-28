/*
 * src/ep30/shots.js — ep30 "Five Lanterns" episode entry (render.mjs --shots /src/ep30/shots.js).
 * Acts are loaded with DYNAMIC imports so a broken act cannot break the others; ?act=N (render.mjs --query "act=2")
 * loads only that act. The foundation (cast, sets, world state, props, framings) lives in kit.js + sets.js.
 */
import { cast, bubbleAnchor, renderFrame, initProps } from './kit.js';
import { sets } from './sets.js';

export { cast, bubbleAnchor, renderFrame, sets };
export const lazySets = false;
export const captionOptions = { preset: 'v2', bubble: { size: 50 } };
export function init(ctx) { initProps(ctx); }

const QS = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
const ACT = QS.get('act');
const ACTS = ['./act1.js', './act2.js', './act3.js', './act4.js'];
const load = (p) => import(p).catch((e) => { console.error(`ep30: ${p} failed to load:`, e); return { shots: [] }; });
const mods = await Promise.all(ACTS.map(load));
export const shots = ACT ? (mods[+ACT - 1] ? mods[+ACT - 1].shots || [] : []) : mods.flatMap((m) => m.shots || []);
