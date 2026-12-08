// Gift → effect routing (pure, no DOM / three.js: imported by the overlay AND by the node tests).
//
// config.json "gifts":
//   byName    case-insensitive gift name → effect id      ("Rose": "accept", "Galaxy": "galaxyNuke", "Rosa": "nuke" …)
//             (an effect of "none" turns a gift's effect off; the THANK YOU banner still shows)
//   tiers     for gifts that are NOT named: the streak's TOTAL coins (coins × count) picks the effect
//             [{ "min": 1, "max": 4, "effect": "boost" }, … { "min": 1000, "effect": "galaxyNuke" }]
//   escalate  true (default): when a streak's total reaches a BIGGER tier than its named effect, the bigger effect plays
//             after it (10 Roses = ACCEPT + NUKE, 5 GGs = GG + MONEY RAIN). Inside the nuke family the bigger one
//             replaces the smaller (3 Rosas = one NUKE PARTY, not NUKE + NUKE PARTY).
// Values always come from the real gift event (diamondCount × repeatCount); prices differ by region, so names are only
// used for the named effects, never to guess a coin value.

export const EFFECTS = ['accept', 'gg', 'tiktokSpin', 'iceCream', 'hearts', 'boost', 'moneyRain', 'nuke', 'nukeParty', 'megaNuke', 'galaxyNuke'];
/** how "big" each effect is (escalation only ever goes up) */
export const RANK = { boost: 1, gg: 1, tiktokSpin: 1, iceCream: 1, hearts: 1, accept: 2, moneyRain: 3, nuke: 4, nukeParty: 5, megaNuke: 6, galaxyNuke: 7 };
export const NUKES = new Set(['nuke', 'nukeParty', 'megaNuke', 'galaxyNuke']);
/** effects that need the gate and play strictly one after another (the rest are short gags that may overlap) */
export const MAJOR = new Set(['accept', 'moneyRain', 'nuke', 'nukeParty', 'megaNuke', 'galaxyNuke']);

export const EFFECT_LABEL = {
  accept: "YOU'RE ACCEPTED", gg: 'GG', tiktokSpin: 'TIKTOK SPIN', iceCream: 'ICE CREAM', hearts: 'HEARTS', boost: 'BOOST',
  moneyRain: 'MONEY RAIN', nuke: 'NUKE', nukeParty: 'NUKE PARTY', megaNuke: 'MEGA NUKE', galaxyNuke: 'GALAXY NUKE',
};

// Defaults (US catalogue prices, Dec 2026 — see docs/gifts_research.md §1). config.json can override any of it.
export const DEFAULT_GIFT_ROUTES = {
  byName: {
    'Rose': 'accept',                 // 1 coin   — the most common gift: straight through the gate
    'GG': 'gg',                       // 1 coin
    'TikTok': 'tiktokSpin',           // 1 coin
    'Ice Cream Cone': 'iceCream',     // 1 coin
    'Heart Me': 'hearts',             // 1 coin (fan club, not a streak)
    'Finger Heart': 'moneyRain',      // 5 coins
    'Money Gun': 'moneyRain',         // 500 coins (escalates to MEGA NUKE after the money rain)
    'Rosa': 'nuke',                   // 10 coins
    'Friendship Necklace': 'nuke',    // 10 coins
    'Galaxy': 'galaxyNuke',           // 1000 coins
  },
  tiers: [
    { min: 1, max: 4, effect: 'boost' },
    { min: 5, max: 9, effect: 'moneyRain' },
    { min: 10, max: 29, effect: 'nuke' },
    { min: 30, max: 98, effect: 'nukeParty' },
    { min: 99, max: 999, effect: 'megaNuke' },
    { min: 1000, effect: 'galaxyNuke' },
  ],
  escalate: true,
};

/** "Ice-Cream  Cone!" → "ice cream cone" */
export function normGiftName(s) {
  return String(s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

/** byName object → Map(normalised name → effect). Later keys win, so config.json overrides the defaults. */
export function nameMap(byName = {}) {
  const m = new Map();
  for (const [k, v] of Object.entries(byName || {})) {
    const e = String(v ?? '').trim();
    const id = EFFECTS.find((x) => x.toLowerCase() === e.toLowerCase()) || (/^(none|off|false|no)$/i.test(e) ? 'none' : null);
    if (id) m.set(normGiftName(k), id);
  }
  return m;
}

/**
 * The built-in defaults, then every VALID entry of config.json "byName" on top. An entry with a typo
 * ("Rose": "acept") is ignored with a console warning instead of silently turning Roses into a tier gift.
 */
export function routeMap(byName = {}) {
  const m = nameMap(DEFAULT_GIFT_ROUTES.byName);
  for (const [k, v] of nameMap(byName)) m.set(k, v);
  for (const [k, v] of Object.entries(byName || {})) {
    if (!nameMap({ [k]: v }).size && typeof console !== 'undefined') console.warn(`[gifts] config.json gifts.byName "${k}": "${v}" is not an effect — using the default for it`);
  }
  return m;
}

function lookupName(map, name) {
  const n = normGiftName(name);
  if (!n) return null;
  if (map.has(n)) return map.get(n);
  // tolerate singular/plural renames ("Hand Hearts" ↔ "Hand Heart") and a "TikTok " prefix ("TikTok Universe" ↔ "Universe")
  if (n.endsWith('s') && map.has(n.slice(0, -1))) return map.get(n.slice(0, -1));
  if (map.has(n + 's')) return map.get(n + 's');
  if (n.startsWith('tiktok ') && map.has(n.slice(7))) return map.get(n.slice(7));
  if (map.has('tiktok ' + n)) return map.get('tiktok ' + n);
  return null;
}

export function tierFor(tiers, total) {
  if (!(total > 0) || !Array.isArray(tiers)) return null;
  let best = null;
  for (const t of tiers) {
    if (!t || !EFFECTS.includes(t.effect)) continue;
    const lo = Number(t.min ?? 0), hi = t.max === undefined || t.max === null ? Infinity : Number(t.max);
    if (total >= lo && total <= hi && (!best || lo >= best.lo)) best = { lo, effect: t.effect };
  }
  return best ? best.effect : null;
}

/**
 * Route one finished gift (a streak's FINAL event) to its effects.
 * @param cfg   config.gifts ({byName, tiers, escalate})
 * @param gift  {name, coins (per gift), count, totalCoins?}
 * @returns {effects: string[], named: string|null, tier: string|null, total: number}
 */
export function routeGift(cfg = {}, gift = {}) {
  const map = cfg.__map || routeMap(cfg.byName);
  const tiers = Array.isArray(cfg.tiers) && cfg.tiers.length ? cfg.tiers : DEFAULT_GIFT_ROUTES.tiers;
  const count = Math.max(1, Math.floor(Number(gift.count) || 1));
  const each = Math.max(0, Number(gift.coins) || 0);
  const total = Math.max(0, Number(gift.totalCoins) || each * count);
  const named = lookupName(map, gift.name);
  const tier = tierFor(tiers, total);
  if (named === 'none') return { effects: [], named, tier, total };
  let effects;
  if (named) {
    effects = [named];
    if (cfg.escalate !== false && tier && RANK[tier] > RANK[named]) {
      if (NUKES.has(named) && NUKES.has(tier)) effects = [tier];      // bigger nuke replaces the smaller one
      else effects.push(tier);                                          // e.g. accept → then NUKE
    }
  } else {
    effects = [tier || 'boost'];      // a real gift with an unknown coin value (some TikFinity events) still does something
  }
  return { effects, named, tier, total };
}

/** the short help line for the overlay, built from the live config (so it never lies about what a gift does) */
export function helpLine(cfg = {}) {
  const map = routeMap(cfg.byName);
  const tiers = Array.isArray(cfg.tiers) && cfg.tiers.length ? cfg.tiers : DEFAULT_GIFT_ROUTES.tiers;
  const byName = { ...DEFAULT_GIFT_ROUTES.byName, ...(cfg.byName || {}) };
  const nameFor = (eff) => Object.keys(byName).find((k) => map.get(normGiftName(k)) === eff);
  const minFor = (eff) => { const t = tiers.filter((x) => x && x.effect === eff).sort((a, b) => a.min - b.min)[0]; return t ? Number(t.min) : null; };
  const parts = [];
  const acc = nameFor('accept'); if (acc) parts.push(`${acc.toLowerCase() === 'rose' ? '🌹 ' : '🎁 '}${acc.toUpperCase()} = YOU'RE ACCEPTED`);
  const m = minFor('moneyRain'); if (m) parts.push(`${m} COINS = MONEY RAIN`);
  const n = minFor('nuke'); if (n) parts.push(`${n} COINS = NUKE 💣`);
  return parts;
}
