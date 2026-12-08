// Overlay configuration: defaults, loading from the local server, and URL overrides.
//
// The overlay asks the local server for the creator's settings (live/config.json) at
//   GET /api/config   (preferred)   or   GET /config.json   (fallback)
// and merges them over DEFAULTS below. Every key is optional. A few alternative spellings are accepted so the
// overlay keeps working if config.json is written by hand (see normalize()).
//
// URL overrides (handy for testing in a normal browser):
//   ?tts=0|1  ?narrator=auto|browser|windows  ?voice=Samantha  ?volume=0.8  ?shadows=0  ?bloom=1  ?scale=0.75 (3D render scale)  ?pr=1.5 (pixel-ratio cap)
//   ?ws=ws://host:port/ws  ?debug=1 (fps counter)  ?turn=12-18 (seconds between gate calls)  ?bg=#203040 (page bg)

export const DEFAULTS = {
  joinMode: 'any',            // 'any' = any comment joins the queue · 'command' = only "!join" joins
  joinCommand: '!join',
  timings: {
    turnMin: 12,              // seconds between two people being called to the gate (random in [min, max])
    turnMax: 18,
    firstCallDelay: 2.5,      // when the queue was empty, how soon the first person walks up
    maxQueueShown: 10,        // characters drawn in the line (max 17) (the rest are counted on a sign)
    maxCitizensShown: 24,     // characters drawn in the town square
    rejoinCooldown: 20,       // seconds before a DENIED viewer may !join again
    // pacing of one turn (seconds): how long the rule card holds and the "checking…" drumroll beat
    ruleHold: 1.8,
    checkBeat: 0.8,
    // RUSH mode when more than rushAt people wait: no minimum "thinking" beat, the comment types in ≤ rushTypeMax s,
    // nothing waits for the voices to finish, and a turn is called every rushTurnMin..rushTurnMax s
    rushAt: 6, rushTypeMax: 1.5, rushTurnMin: 9, rushTurnMax: 10,
    // more than pairAt waiting: two visitors are judged per turn under the same rule (0 = never)
    pairAt: 12,
    // a comment-based rule ("say a food!") stays TONIGHT'S RULE for this many turns, so chat can play along
    tonightTurns: 4,
  },
  gifts: {
    vipMinCoins: 1,           // a real gift worth ≥ this (coins × count) = VIP pass (jump the line + auto-accept)
    partyMinCoins: 99,        // a real gift worth ≥ this = TOWN PARTY
    partySeconds: 10,
    maxStatues: 6,            // "NUKED BY <name>" statues kept in town (oldest replaced)
    // byName / tiers / escalate: see giftroutes.js DEFAULT_GIFT_ROUTES and config.json "gifts"
  },
  likes: { perLantern: 30 },  // likes needed to light the next lantern (12 lanterns along the street)
  // emotes (emotes.js): citizens type !dance !robot !worm … · cooldown = seconds per viewer · idleChance = how often
  // ambient life in the square is an emote instead of a simple wave/clap (0..1) · entry/denied/vip = gate emotes on/off
  emotes: { enabled: true, cooldown: 5, idleChance: 0.6, entry: true, denied: true, vip: true },
  tts: {
    enabled: true,            // narrator voice on/off
    engine: 'auto',           // 'auto' | 'browser' (speechSynthesis) | 'windows' (server /tts → into the stream audio) — see audio.js
    voice: '',                // part of a voice name, e.g. "Google UK English Male", "David", "Zira" ('' = default)
    volume: 1, rate: 1.02, pitch: 1,
    maxChars: 110,            // longest comment read aloud (longer ones are cut)
    readComments: true,       // false = the narrator reads rules/verdicts but not viewers' comments
  },
  sound: { volume: 0.9, huss: true, sfx: true },
  rules: null,                // null = every rule on · ['letterE','please',…] = only these · { emoji:false } = all but these
  // preset: 'high' (default) | 'low' (weak PC / laptop: no shadows, 0.8 render scale, no antialias, fewer particles,
  // fewer citizens drawn; see README "Performance") — explicit keys next to it still win
  graphics: { preset: 'high', maxPixelRatio: 1, renderScale: 1, shadows: true, bloom: false, antialias: true },
  // safeTop / safeBottom: the stage band (px of 1920) clear of TikTok's own UI; helpSeconds: help pill rotation
  overlay: { showHelp: true, title: 'IN THIS TOWN… HUSS! HUSS!', safeTop: 150, safeBottom: 1340, helpSeconds: 3.6 },
  // Gus the gatekeeper (gatekeeper.js). judge: 'auto' (= 'ai' when Claude is set up, else 'rules') | 'ai' (Gus's vibe
  // check decides, with a made-up town rule) | 'rules' (the honest rule check decides, Gus only comments) | 'mix' (alternate)
  judge: 'ai',
  // provider/model/limits live on the server (ai/index.js); the overlay only needs Gus's voice and the chat blurts
  ai: { provider: 'builtin', voice: '', rate: 1.08, pitch: 0.7, blurts: { enabled: true, minGap: 10, perUser: 60, speak: true, minScore: 2 } },
  aiStatus: null,             // filled by the server: { provider, claudeReady, judge }
  // HUD v2 (hud.js): pinned gift bar, counters, status line, comment prompt, Rose/Rosa pops. Positions are px of the
  // 1080×1920 stage; safeRight keeps everything left of TikTok's like/share buttons. giftBar null = the built-in
  // Rose/Rosa-first bar (hud.js DEFAULT_GIFT_BAR): [{ gift, icon, coins, label, sub, big, min, max }].
  // mentionCorner: 'top-left' (under the status line) | 'bottom-left' (just above TikTok's comments) | 'top-right'.
  hud: {
    enabled: true, safeRight: 140, top: 184, countersTop: 300, cardTop: 362, statusTop: 708, dockTop: 1000,
    mentionCorner: 'top-left', mentionTop: 784, mentionSeconds: 1.5, bannerTop: 820,
    rosaSeconds: 1.6, comingSeconds: 1.25, pendingSeconds: 1.5, legend: false,
    promptTop: 'COMMENT', promptText: 'WHY YOU SHOULD ENTER THE TOWN', promptSub: 'Gus reads EVERY comment out loud!',
    giftBar: null,
    goal: { enabled: true, label: '100 ROSES = TOWN PARTY', target: 100, icon: 'rose' },
  },
  // the gate card + captions (ceremony.js): card height, where the karaoke captions end (px from the top), their font
  // size, the message/avatar zoom moves, how long the passport stays big in the middle, rose petals on Rosa/VIP cards
  ceremony: { cardHeight: 336, captionBottom: 1330, captionSize: 76, focusZoom: true, passportHold: 1.4, petals: true },
};

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
function deepMerge(a, b) {
  if (!isObj(b)) return b === undefined ? a : b;
  const o = { ...(isObj(a) ? a : {}) };
  for (const k of Object.keys(b)) o[k] = isObj(a?.[k]) && isObj(b[k]) ? deepMerge(a[k], b[k]) : (b[k] === undefined ? a?.[k] : b[k]);
  return o;
}
const num = (v, d) => (Number.isFinite(+v) && v !== '' && v !== null ? +v : d);

/** Map loose / alternative keys onto the overlay's names. Unknown keys are ignored. */
export function normalize(raw = {}) {
  const r = JSON.parse(JSON.stringify(raw || {}));
  const out = {};
  // join mode: joinMode | join.mode | requireJoin(Command) boolean
  const jm = r.joinMode ?? r.join?.mode ?? (r.requireJoin ?? r.requireJoinCommand ?? r.join?.requireCommand);
  if (jm !== undefined) out.joinMode = jm === true || jm === 'command' || jm === 'require' || jm === '!join' ? 'command' : 'any';
  if (r.joinCommand || r.join?.command) out.joinCommand = r.joinCommand || r.join.command;
  // timings: timings.turnMin/turnMax | timings.turnSeconds [a,b] | timings.gateInterval [a,b] | turnMinSeconds…
  const t = r.timings || {};
  const pair = t.turnSeconds || t.gateInterval || t.interval || t.callEverySeconds;
  out.timings = {};
  if (Array.isArray(pair)) { out.timings.turnMin = num(pair[0], undefined); out.timings.turnMax = num(pair[1], undefined); }
  for (const [k, aliases] of Object.entries({
    turnMin: ['turnMin', 'turnMinSeconds', 'gateIntervalMin', 'minTurnSeconds', 'intervalMin'],
    turnMax: ['turnMax', 'turnMaxSeconds', 'gateIntervalMax', 'maxTurnSeconds', 'intervalMax'],
    firstCallDelay: ['firstCallDelay'], maxQueueShown: ['maxQueueShown', 'queueShown'],
    maxCitizensShown: ['maxCitizensShown', 'citizensShown'], rejoinCooldown: ['rejoinCooldown', 'rejoinCooldownSeconds'],
    ruleHold: ['ruleHold', 'ruleCardSeconds'], checkBeat: ['checkBeat', 'checkSeconds'],
    rushAt: ['rushAt', 'rushWaiting'], rushTypeMax: ['rushTypeMax'], rushTurnMin: ['rushTurnMin'], rushTurnMax: ['rushTurnMax'],
    pairAt: ['pairAt', 'pairWaiting'], tonightTurns: ['tonightTurns', 'stickyRuleTurns'],
  })) for (const a of aliases) if (t[a] !== undefined) out.timings[k] = num(t[a], undefined);
  if (r.partySeconds !== undefined) (out.gifts ||= {}).partySeconds = num(r.partySeconds);
  // gifts: gifts.vipMinCoins/partyMinCoins | gifts.partyCoins | partyThreshold
  const g = r.gifts || {};
  out.gifts = { ...(out.gifts || {}) };
  for (const [k, aliases] of Object.entries({
    vipMinCoins: ['vipMinCoins', 'vipCoins', 'vipThreshold'],
    partyMinCoins: ['partyMinCoins', 'partyCoins', 'partyThreshold', 'bigGiftCoins'],
    partySeconds: ['partySeconds', 'partyDuration'],
  })) for (const a of aliases) if (g[a] !== undefined) out.gifts[k] = num(g[a], undefined);
  // gift routing (gifts.js / giftroutes.js): byName {"Rose":"accept",…}, tiers [{min,max,effect}], escalate, maxStatues
  if (isObj(g.byName)) out.gifts.byName = g.byName;
  if (Array.isArray(g.tiers)) out.gifts.tiers = g.tiers.filter((x) => isObj(x) && x.effect);
  if (g.escalate !== undefined || g.escalation !== undefined) out.gifts.escalate = (g.escalate ?? g.escalation) !== false;
  if (g.maxStatues !== undefined) out.gifts.maxStatues = num(g.maxStatues, undefined);
  if (r.likes) out.likes = { perLantern: num(r.likes.perLantern ?? r.likes.likesPerLantern, undefined) };
  // tts: tts.enabled | tts: false | ttsEnabled, voice, volume
  if (r.tts === false || r.tts === true) out.tts = { enabled: r.tts };
  else if (isObj(r.tts)) out.tts = { ...r.tts, enabled: r.tts.enabled ?? r.tts.on };
  else out.tts = {};
  if (r.ttsEnabled !== undefined) out.tts.enabled = !!r.ttsEnabled;
  if (r.voice !== undefined) out.tts.voice = r.voice;
  if (r.volume !== undefined) { out.tts.volume = num(r.volume, 1); (out.sound ||= {}).volume = num(r.volume, 0.9); }
  if (isObj(r.sound)) out.sound = { ...(out.sound || {}), ...r.sound };
  // rules: array of enabled ids | { enabled:[…] } | { id:bool } | { disabled:[…] }
  if (r.rules !== undefined) out.rules = r.rules;
  if (isObj(r.graphics)) out.graphics = r.graphics;
  if (isObj(r.overlay)) out.overlay = r.overlay;
  // emotes: emotes: false | { enabled, cooldown, idleChance, entry, denied, vip }
  if (r.emotes === false || r.emotes === true) out.emotes = { enabled: r.emotes };
  else if (isObj(r.emotes)) out.emotes = { ...r.emotes, cooldown: num(r.emotes.cooldown, undefined), idleChance: num(r.emotes.idleChance, undefined) };
  // Gus the gatekeeper: judge + ai (never any key: the server keeps credentials to itself)
  if (['auto', 'ai', 'rules', 'mix'].includes(r.judge)) out.judge = r.judge;
  if (isObj(r.ai)) {
    const a = r.ai;
    out.ai = { provider: a.provider === 'claude' ? 'claude' : (a.provider ? 'builtin' : undefined), voice: typeof a.voice === 'string' ? a.voice : undefined, rate: num(a.rate, undefined), pitch: num(a.pitch, undefined) };
    if (a.blurts === false || a.blurts === true) out.ai.blurts = { enabled: a.blurts };
    else if (isObj(a.blurts)) out.ai.blurts = { enabled: a.blurts.enabled, minGap: num(a.blurts.minGap, undefined), perUser: num(a.blurts.perUser, undefined), speak: a.blurts.speak, minScore: num(a.blurts.minScore, undefined) };
  }
  if (isObj(r.hud)) {
    out.hud = { ...r.hud };
    for (const k of ['safeRight', 'top', 'countersTop', 'cardTop', 'statusTop', 'dockTop', 'mentionTop', 'mentionSeconds', 'bannerTop', 'rosaSeconds', 'comingSeconds', 'pendingSeconds'])
      if (r.hud[k] !== undefined) out.hud[k] = num(r.hud[k], undefined);
    if (r.hud.giftBar !== undefined) out.hud.giftBar = Array.isArray(r.hud.giftBar) ? r.hud.giftBar.filter((x) => isObj(x) && x.gift) : null;
    if (r.hud.goal === false) out.hud.goal = { enabled: false };
    if (!['top-left', 'bottom-left', 'top-right', undefined].includes(out.hud.mentionCorner)) delete out.hud.mentionCorner;
    for (const k of Object.keys(out.hud)) if (k.startsWith('_')) delete out.hud[k];
  }
  if (isObj(r.ceremony)) {
    out.ceremony = { ...r.ceremony };
    for (const k of ['cardHeight', 'captionBottom', 'captionSize', 'passportHold']) if (r.ceremony[k] !== undefined) out.ceremony[k] = num(r.ceremony[k], undefined);
    for (const k of Object.keys(out.ceremony)) if (k.startsWith('_')) delete out.ceremony[k];
  }
  if (isObj(r.aiStatus)) out.aiStatus = { provider: String(r.aiStatus.provider || ''), judge: String(r.aiStatus.judge || ''), claudeReady: !!r.aiStatus.claudeReady };
  // strip undefined so deepMerge keeps defaults
  return JSON.parse(JSON.stringify(out));
}

function urlOverrides() {
  const q = new URLSearchParams(location.search);
  const o = { tts: {}, graphics: {}, timings: {}, sound: {} };
  if (q.has('tts')) o.tts.enabled = q.get('tts') !== '0';
  if (q.has('voice')) o.tts.voice = q.get('voice');
  if (q.has('narrator')) o.tts.engine = q.get('narrator');        // ?narrator=auto|browser|windows
  if (q.has('volume')) { o.tts.volume = +q.get('volume'); o.sound.volume = +q.get('volume'); }
  if (q.has('preset')) o.graphics.preset = q.get('preset') === 'low' ? 'low' : 'high';      // ?preset=low
  if (q.has('shadows')) o.graphics.shadows = q.get('shadows') !== '0';
  if (q.has('bloom')) o.graphics.bloom = q.get('bloom') === '1';
  if (q.has('aa')) o.graphics.antialias = q.get('aa') !== '0';
  if (q.has('scale')) o.graphics.renderScale = Math.max(0.3, Math.min(2, +q.get('scale') || 1));
  if (q.has('pr')) o.graphics.maxPixelRatio = Math.max(0.5, Math.min(3, +q.get('pr') || 1));
  if (q.has('turn')) { const [a, b] = q.get('turn').split('-').map(Number); if (a) { o.timings.turnMin = a; o.timings.turnMax = b || a; } }
  if (q.has('judge') && ['auto', 'ai', 'rules', 'mix'].includes(q.get('judge'))) o.judge = q.get('judge');   // ?judge=ai
  if (q.has('blurts')) o.ai = { blurts: { enabled: q.get('blurts') !== '0' } };
  if (q.has('join')) o.joinMode = ['command', '!join', 'require', '1', 'true'].includes(q.get('join').toLowerCase()) ? 'command' : 'any';
  return JSON.parse(JSON.stringify(o));
}

async function fetchJson(url) {
  try {
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}

/** Load the config (server → defaults), apply URL overrides. Never throws. */
export async function loadConfig() {
  let raw = await fetchJson('/api/config');
  if (!raw) raw = await fetchJson('/config.json');
  if (raw && isObj(raw.config)) raw = raw.config;     // tolerate { config: {...} } wrappers
  return applyConfig(raw || {});
}

/** graphics.preset "low": what it switches (explicit graphics keys in config.json / the URL still win) */
export const LOW_PRESET = { shadows: false, renderScale: 0.8, maxPixelRatio: 0.75, antialias: false, bloom: false, fxScale: 0.5, maxCitizensShown: 14 };

export function applyConfig(raw) {
  const norm = normalize(raw), url = urlOverrides();
  let cfg = deepMerge(DEFAULTS, norm);
  cfg = deepMerge(cfg, url);
  if (cfg.graphics.preset === 'low') {
    // the preset fills in every graphics key that was not set explicitly
    const explicit = { ...(norm.graphics || {}), ...(url.graphics || {}) };
    for (const [k, v] of Object.entries(LOW_PRESET)) if (k !== 'maxCitizensShown' && explicit[k] === undefined) cfg.graphics[k] = v;
    if (norm.timings?.maxCitizensShown === undefined) cfg.timings.maxCitizensShown = LOW_PRESET.maxCitizensShown;
  }
  cfg.graphics.fxScale = Math.max(0.2, Math.min(1, num(cfg.graphics.fxScale, 1)));   // particle counts × this
  const T = cfg.timings;
  T.turnMin = Math.max(6, num(T.turnMin, 12)); T.turnMax = Math.max(T.turnMin, num(T.turnMax, 18));
  T.rushTurnMin = Math.max(6, num(T.rushTurnMin, 9)); T.rushTurnMax = Math.max(T.rushTurnMin, num(T.rushTurnMax, 10));
  T.ruleHold = Math.max(0.6, num(T.ruleHold, 1.8)); T.checkBeat = Math.max(0, num(T.checkBeat, 0.8));
  T.rushAt = Math.max(1, num(T.rushAt, 6)); T.rushTypeMax = Math.max(0.5, num(T.rushTypeMax, 1.5));
  T.pairAt = Math.max(0, num(T.pairAt, 12)); T.tonightTurns = Math.max(0, Math.round(num(T.tonightTurns, 4)));
  return cfg;
}
