// The two rare "final word" sounds of a gate turn — pure decisions, unit-tested (test/tweaks.test.mjs).
//
//   HUSS        ONE short huss AFTER Gus's verdict line, on about sfx.hussChance of the turns (default 0.1 = 1 in 10),
//               never two turns in a row, never over speech (audio.js Sound.huss waits / skips; sound.hussEvery still
//               caps it at one per 20 s).
//   TOWN STING  the 0.6 s "in this town" clip (public/sfx/in_this_town.wav, from the trend video) RIGHT BEFORE Gus's
//               answer, in the beat after the camera slides to him: sfx.townStingChance (default 0.35; 0 = off,
//               1 = every answer), never twice within townStingCooldown (20) s, skipped while a gift effect or a
//               thank-you line plays. Independent of the HUSS. Gus's voice starts 120 ms after the clip ends.

/** should this turn end with a huss? */
export function rollHuss({ chance = 0.1, lastTurnHussed = false, rnd = Math.random() } = {}) {
  const c = Math.max(0, Math.min(1, Number(chance) || 0));
  if (c <= 0 || lastTurnHussed) return false;
  return rnd < c;
}

/** the chance / cooldown / "not right now" logic of the town sting. now() in seconds. */
export class TownSting {
  constructor({ chance = 0.35, cooldown = 20, now = () => Date.now() / 1000, rnd = Math.random } = {}) {
    this.chance = Math.max(0, Math.min(1, Number(chance) || 0));
    this.cooldown = Math.max(0, Number(cooldown) || 0);
    this.now = now; this.rnd = rnd;
    this.lastAt = -Infinity; this.played = 0; this.skipped = 0;
  }
  /**
   * Roll for this answer. busy = { gift: a gift effect / moment is playing, thanks: a thank-you line is being said,
   * speaking: any voice is talking }. Returns true when the sting should play now (and books its cooldown).
   */
  decide(busy = {}) {
    const t = this.now();
    if (this.chance <= 0) return false;
    if (busy.gift || busy.thanks || busy.speaking) { this.skipped++; return false; }
    if (t - this.lastAt < this.cooldown) return false;
    if (!(this.rnd() < this.chance)) return false;
    this.lastAt = t; this.played++;
    return true;
  }
}

/** the gap between the end of the sting and Gus's first word (seconds) */
export const STING_TO_VOICE = 0.12;
