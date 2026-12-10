// Overlay configuration: defaults, loading from the local server, and URL overrides.
//
// The overlay asks the local server for the creator's settings (live/config.json) at
//   GET /api/config   (preferred)   or   GET /config.json   (fallback)
// and merges them over DEFAULTS below. Every key is optional. A few alternative spellings are accepted so the
// overlay keeps working if config.json is written by hand (see normalize()).
//
// URL overrides (handy for testing in a normal browser):
//   ?tts=0|1  ?narrator=auto|neural|windows|browser  ?voice=Samantha  ?volume=0.8  ?shadows=0  ?bloom=1  ?scale=0.75 (3D render scale)  ?pr=1.5 (pixel-ratio cap)
//   ?ws=ws://host:port/ws  ?debug=1 (fps counter)  ?turn=12-18 (seconds between gate calls)  ?bg=#203040 (page bg)

export const DEFAULTS = {
  joinMode: 'any',            // 'any' = any comment joins the queue · 'command' = only "!join" joins
  joinCommand: '!join',
  timings: {
    turnMin: 12,              // seconds between two people being called to the gate (random in [min, max])
    turnMax: 18,
    firstCallDelay: 2.5,      // when the queue was empty, how soon the first person walks up
    maxQueueShown: 6,         // characters drawn in the line (max 17) (the rest are counted: "+N waiting")
    maxCitizensShown: 14,     // characters drawn in the town square (the rest are counted; preset low: 10)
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
    roseSteps: 1,             // places ONE Rose moves the sender up the line (a streak of 3 = 3 places)
    danceSeconds: 6,          // the 100-coin DANCE PARTY
    // Galaxy = NUKE THE TOWN: statue/townSign = leave a "NUKED BY" statue / sign behind · partySeconds = the party after
    galaxy: { statue: false, townSign: false, partySeconds: 5 },
    // byName / tiers / escalate: see giftroutes.js DEFAULT_GIFT_ROUTES and config.json "gifts"
  },
  // gate outcomes: jail (rude / angry comments go to the town jail; false = DENIED instead), koChance (share of the
  // non-accepted who get a K.O. instead of the launcher), rosaAlwaysIn (a Rosa sender is always ACCEPTED)
  verdicts: { jail: true, koChance: 0.15, rosaAlwaysIn: true },
  // cinematic: the camera zooms on the comment while it types, then on the visitor for the verdict · speed: snappiness
  camera: { cinematic: true, speed: 2.4 },
  // world look: 'day' = bright sunny town (default) · 'dusk' = the older sunset look
  world: { time: 'day' },
  likes: { perLantern: 30 },  // likes needed to light the next lantern (12 lanterns along the street)
  // emotes (emotes.js): citizens type !dance !robot !worm … · cooldown = seconds per viewer · idleChance = how often
  // ambient life in the square is an emote instead of a simple wave/clap (0..1) · entry/denied/vip = gate emotes on/off
  emotes: { enabled: true, cooldown: 5, idleChance: 0.6, entry: true, denied: true, vip: true },
  tts: {
    enabled: true,            // narrator voice on/off
    // 'auto' (default) = the ONE neural voice when the server has it (tts/voice_server.py, the "In this town" narrator)
    // | 'neural' | 'windows' (server /tts → into the stream audio: the neural voice when ready, else Windows' voices)
    // | 'browser' (speechSynthesis) — see audio.js
    engine: 'auto',
    // the neural voice: reader / Gus speed factors on the ONE voice (0.95..1.05 — "the exact same voice, all around")
    // oneVoice (default true): ONLY this voice ever speaks — never a Windows or browser voice in its place; a line it
    // cannot make in time is shown without a voice. false = the old fallbacks.
    neural: { enabled: true, readerSpeed: 1, gusSpeed: 1, oneVoice: true },
    voice: '',                // part of a voice name, e.g. "Google UK English Male", "David", "Zira" ('' = default)
    volume: 1, rate: 1.02, pitch: 1,
    maxChars: 240,            // a comment is read IN FULL (TikTok allows ~150 characters); never less than 240
    readComments: true,       // false = viewers' comments are shown but not read aloud
    // a viewer's comment at the gate: 'allow' = everyday swears (fuck, shit, bitch, damn…) are shown and READ as
    // written; 'bleep' = masked like before (★★★★ / "beep"). Slurs, hate, sexual words, self-harm and personal info
    // are masked either way, and names, Gus's lines and the AI always stay clean. Link: ?swearing=bleep|allow
    swearing: 'allow',
    // TWO voices by default: the light, friendly READER (reads "Ava says: …" and the gift thanks) and Gus (deeper).
    // true = each viewer's comment is read in their OWN voice instead (hash of the name → voice + pitch/speed)
    viewerVoices: false,
    viewerSpread: 1,          // how far viewers' pitch/speed differ (0 = same pitch for everyone, 1 = default, 1.5 = wild)
    maxPending: 6,            // lines waiting to be spoken; over this the least important / oldest are dropped
    // the ANNOUNCER (reads names / thanks): lighter and friendlier than Gus — '' = the first light / female natural
    // voice found (never Gus's or Cousin Dez's); wavShift = the Windows clip played this much higher (no pitch there)
    announcer: { voice: '', pitch: 1.18, rate: 1.08, wavShift: 1.05 },
    // what is SPOKEN (audio.js SPEAK_DEFAULTS): only the main parts — the viewer's comment and Gus's answer (with the
    // verdict at its end). Everything else is on screen only. GIFTS ARE NEVER SPOKEN by default: each gift is the
    // small pop-up sign in the middle of the screen (hud.giftPop) and the voice carries on with the comment / Gus.
    // thanks: "Thanks for the gift, <name>!" (true = said in a calm moment, merged)
    // rosa:   the reader's "Ava! Skipped the line!" — a CUT-IN over whoever is talking (that voice is turned down to
    //         sound.cutInDuck, never stopped)
    speak: { comments: true, gus: true, thanks: false, rosa: false, verdict: false, banners: false, jail: false, status: false, censored: false },
    thanksEvery: 10,          // at most one spoken thank-you per gifter per this many seconds
    thanksGap: 20,            // two thank-you lines at least this many seconds apart (names in between are merged)
    thanksWait: 15,           // a thank-you waits up to this long for a calm moment (nobody talking), else it is dropped
    thanksSpam: 6,            // this many gifts (or more) within 10 s = gift spam: no spoken thanks at all
  },
  // CALM sound (audio.js SOUND_DEFAULTS): effects quieter than the voices, ducked under speech, never piled up; ONE
  // short HUSS at most every hussEvery s (only on ACCEPTED); big gift moments get ONE sound each
  sound: { volume: 0.9, sfx: true, sfxVolume: 0.45, huss: true, hussEvery: 20, hussStyle: 'one', hussVolume: 0.7, duck: 0.2, cutInDuck: 0.3,
    repeatGap: 2, minGap: 0.6, stingerWait: 4, emoteSfx: false, keyClicks: false, voiceWait: 2 },
  // sfx extras (audio.js / stings.js):
  //   hussChance       ONE short huss after the verdict line on about this share of turns (0.1 = 1 in 10), never twice
  //                    in a row, never over speech (sound.hussEvery still caps it at one per 20 s)
  //   townStingChance  the 0.6 s "in this town" clip (public/sfx/in_this_town.wav, from the trend video) right before
  //                    Gus's answer: 0 = off, 1 = every answer (never twice within townStingCooldown s, never during a
  //                    gift effect or a thank-you line)
  sfx: { hussChance: 0.1, townStingChance: 0.35, townStingCooldown: 20, townStingVolume: 0.9 },
  // Gus's look (gifts.js makeGuard): 'trend' (default: royal-blue star beanie + "in this town!" hoodie) | 'hoodie'
  // (mustard beanie + green "GUS" hoodie) | 'officer' (the old police look)
  gus: { outfit: 'trend' },
  rules: null,                // null = every rule on · ['letterE','please',…] = only these · { emoji:false } = all but these
  // LIGHT by default (README "Performance"): 30 fps cap, soft blob shadows instead of real ones, no antialias, 0.85 render
  // scale. preset: 'normal' (these values) | 'low' (weak PC: 0.8 scale, fewer particles / citizens) | 'high' (real
  // shadows, antialias, full scale, 60 fps). autoLow: when the average fps stays under ~40 (or 85 % of maxFps) for 4 s,
  // the overlay switches to the low settings by itself, and once more to 0.7 scale if still slow (never back up).
  // Explicit keys next to the preset still win.
  // maxFps 'auto' = 30 fps, but weakPcFps (15) on a 2-core PC: the voice is made on the same 2 cores, and drawing 30
  // frames a second starves it (laptop test, Celeron N4020: the voice ~7x slower than real time at 30 fps, ~2x at 15,
  // 0.9x with the overlay closed). A number (12–240, or ?fps=) is used as it is.
  graphics: { preset: 'normal', maxFps: 'auto', weakPcFps: 15, autoLow: true, autoLowFps: 'auto', autoLowSec: 'auto', skinned: true, maxPixelRatio: 1, renderScale: 1, shadows: false, blobShadows: true,
    bloom: false, antialias: false, fxScale: 0.75 },
  // safeTop / safeBottom: the stage band (px of 1920) clear of TikTok's own UI; helpSeconds: help pill rotation
  overlay: { showHelp: true, title: 'IN THIS TOWN… HUSS! HUSS!', safeTop: 150, safeBottom: 1340, helpSeconds: 3.6 },
  // Gus the gatekeeper (gatekeeper.js). judge: 'auto' (= 'ai' when Claude is set up, else 'rules') | 'ai' (Gus's vibe
  // check decides, with a made-up town rule) | 'rules' (the honest rule check decides, Gus only comments) | 'mix' (alternate)
  judge: 'ai',
  // provider/model/limits live on the server (ai/index.js); the overlay only needs Gus's voice and the chat blurts
  // guest: Cousin Dez sometimes answers instead of Gus ("Ina dis town…"), ~1 visitor in `every`, never twice in a row
  // maxWords: Gus's answer is ONE short "In this town, …" line (first sentence kept when it fits) · giftLines: Gus's
  // extra speech bubble about a gift ("A ROSE?! …fine") · blurts: Gus reacting to chat while nobody is at the gate
  ai: { provider: 'builtin', voice: '', rate: 1.08, pitch: 0.7, maxWords: 12, giftLines: false, guest: { enabled: false, every: 8, voice: '', rate: 1.0, pitch: 1.2 }, blurts: { enabled: false, minGap: 10, perUser: 60, speak: true, minScore: 2 } },
  aiStatus: null,             // filled by the server: { provider, claudeReady, judge }
  // HUD v2 (hud.js): pinned gift bar, counters, status line, comment prompt, Rose/Rosa pops. Positions are px of the
  // 1080×1920 stage; safeRight keeps everything left of TikTok's like/share buttons. giftBar null = the built-in
  // Rose/Rosa-first bar (hud.js DEFAULT_GIFT_BAR): [{ gift, icon, coins, label, sub, big, min, max }].
  // mentionCorner: 'top-left' (under the status line) | 'bottom-left' (just above TikTok's comments) | 'top-right'.
  // SIMPLE by default (the streamer's "main things only"): the entry card, the big captions, the stamp + outcome and the
  // gift ANIMATIONS stay; every extra panel below is OFF and can be switched back on in config.json "hud"
  // (README "Turning extra panels back on"). cardTop / mentionTop / statusTop null = placed automatically (the card
  // moves up to just under TikTok's top bar when the gift bar + counters are off).
  hud: {
    enabled: true, safeRight: 140, top: 184, countersTop: 300, cardTop: null, statusTop: null, dockTop: 1000,
    mentionCorner: 'top-left', mentionTop: null, mentionSeconds: 1.5, bannerTop: 820, pendingTop: 1000,
    showGiftBar: false,       // the pinned top gift bar (people can see the prices in TikTok's own gift panel)
    showCounters: false,      // In line / Citizens / In jail counters
    showStatus: false,        // the "NOW AT THE GATE: @name" / "NEXT UP:" line under the card
    waitingChip: false,       // the "+N waiting" chip over the line
    lineNames: false,         // name pills over people waiting in line (false = only the person at the gate, + a gifter for a moment)
    rosaBanner: false,        // Rosa: the big "SKIPPED THE QUEUE!" banner (false = the same one short pop as every gift)
    comingIn: false,          // Rosa: the second "IS COMING IN!" banner
    bigThanks: false,         // 100+ coin gifts: the big gold THANK YOU banner (false = the one short pop)
    shareBanner: false,       // "@name shared the town!" strip
    chips: { rush: false, rule: false, rose: false, skip: false, party: false },   // small dock chips (the HOST TEST chip always shows)
    rosaSeconds: 1.6, comingSeconds: 1.25, pendingSeconds: 1.5, legend: false,
    giftPop: true,            // EVERY gift: one small pop-up sign mid-screen the moment it arrives (gift picture, @name, "SENT A ROSE · +1",
                              // "SKIPPED THE LINE!"), ~2 s, never read out, never pauses anything. false = the older bottom notes
    popSeconds: 2,            // how long each pop-up stays (shorter while more gifts wait)
    rosaCallout: true,        // (only with giftPop false) Rosa: the small "@name SKIPPED THE LINE!" pill, mid-screen
    calloutTop: 840,          // where the pop-up sits (px from the top of the 1080×1920 overlay)
    promptTop: 'COMMENT', promptText: 'WHY YOU SHOULD ENTER THE TOWN', promptSub: 'Gus reads EVERY comment out loud!',
    giftBar: null,
    // gift NOTES: one small, clean notification per gift near the bottom ("🌹 Ava sent a Rose · +1"), slid in, held
    // `seconds`, slid out; at most `max` on screen; spam from one sender is combined ("🌹 Ava sent 5 Roses · +5").
    // top = px from the top of the 1920 stage (≈72 %), left = where the lane starts (clear of TikTok's comment area:
    // bottom-left ~45 % wide, bottom ~22 %), the right edge keeps safeRight. giftHeadlines: the big gift headlines
    // ("MAKE IT RAIN!", "NUKE INCOMING", "VIP ENTRY") — off: the note says it, the 3D animation shows it.
    notes: { enabled: true, top: 1380, left: 470, seconds: 2, max: 2 },
    giftHeadlines: false,
    goal: { enabled: false, label: '100 ROSES = TOWN PARTY', target: 100, icon: 'rose' },
  },
  // the gate card + captions (ceremony.js): card height, where the karaoke captions end (px from the top), their font
  // size, the message/avatar zoom moves, how long the passport stays big in the middle, rose petals on Rosa/VIP cards
  // speakerTags: the small "GATEKEEPER" / "GUEST" word in the caption's name pill (off = just the name)
  // viewerCaption: the viewer's comment also as the big caption at the bottom (false: only in their speech bubble — it
  // is still read out; Gus's answer keeps its caption)
  ceremony: { cardHeight: 356, captionBottom: 1330, captionSize: 76, focusZoom: true, passportHold: 1.4, petals: true, speakerTags: false, viewerCaption: false },
  // the 3D town extras (town.js): the jail at the back of the square, role signs over citizens, the launcher that
  // throws denied people out ('auto' alternates spring/cannon), Gus's stamp desk, gate fanfare lights, camera kick
  town: {
    jail: { enabled: true, x: -5.6, z: -11.2, y: 1.35, yaw: 0.35, cap: 6, label: 'TOWN JAIL' },
    signs: { mode: 'arrive', seconds: 6, max: 10 },
    launcher: 'auto',
    desk: { enabled: true },
    fanfare: { bulbs: true, flags: true, bunting: true },
    kick: 1,
  },
  // spectacles.js: weird verdict gags (never the same one twice in a row) + the Rosa arrival variants
  spectacles: { gags: true, gagChance: 0.35, rosaVariants: ['sprint', 'parachute', 'cannon', 'bloom', 'skate', 'teleport', 'jetpack', 'trampoline', 'manhole'] },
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
  if (g.roseSteps !== undefined) out.gifts.roseSteps = Math.max(1, Math.min(10, Math.round(num(g.roseSteps, 1))));
  if (g.danceSeconds !== undefined) out.gifts.danceSeconds = Math.max(2, Math.min(20, num(g.danceSeconds, 6)));
  if (isObj(g.galaxy)) out.gifts.galaxy = { statue: g.galaxy.statue === true ? true : (g.galaxy.statue === false ? false : undefined),
    townSign: g.galaxy.townSign === true ? true : (g.galaxy.townSign === false ? false : undefined), partySeconds: num(g.galaxy.partySeconds, undefined) };
  if (isObj(r.verdicts)) out.verdicts = { jail: r.verdicts.jail === undefined ? undefined : r.verdicts.jail !== false,
    koChance: r.verdicts.koChance === undefined ? undefined : Math.max(0, Math.min(1, num(r.verdicts.koChance, 0.15))),
    rosaAlwaysIn: r.verdicts.rosaAlwaysIn === undefined ? undefined : r.verdicts.rosaAlwaysIn !== false };
  if (r.camera === false) out.camera = { cinematic: false };
  else if (isObj(r.camera)) out.camera = { cinematic: r.camera.cinematic === undefined ? undefined : r.camera.cinematic !== false, speed: r.camera.speed === undefined ? undefined : Math.max(0.5, Math.min(8, num(r.camera.speed, 2.4))) };
  if (isObj(r.world)) out.world = { time: ['day', 'dusk'].includes(r.world.time) ? r.world.time : undefined };
  if (r.likes) out.likes = { perLantern: num(r.likes.perLantern ?? r.likes.likesPerLantern, undefined) };
  // tts: tts.enabled | tts: false | ttsEnabled, voice, volume
  if (r.tts === false || r.tts === true) out.tts = { enabled: r.tts };
  else if (isObj(r.tts)) out.tts = { ...r.tts, enabled: r.tts.enabled ?? r.tts.on };
  else out.tts = {};
  if (r.ttsEnabled !== undefined) out.tts.enabled = !!r.ttsEnabled;
  if (r.voice !== undefined) out.tts.voice = r.voice;
  if (r.volume !== undefined) { out.tts.volume = num(r.volume, 1); (out.sound ||= {}).volume = num(r.volume, 0.9); }
  if (isObj(r.sound)) out.sound = { ...(out.sound || {}), ...r.sound };
  if (isObj(r.sfx)) {
    const f = r.sfx, c01 = (v) => (v === undefined ? undefined : Math.max(0, Math.min(1, num(v, 0))));
    out.sfx = { hussChance: c01(f.hussChance), townStingChance: f.townSting === false ? 0 : c01(f.townStingChance),
      townStingCooldown: f.townStingCooldown === undefined ? undefined : Math.max(0, num(f.townStingCooldown, 20)), townStingVolume: c01(f.townStingVolume) };
  }
  if (isObj(r.gus)) out.gus = { outfit: ['trend', 'hoodie', 'officer'].includes(r.gus.outfit) ? r.gus.outfit : undefined };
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
    out.ai = { provider: a.provider === 'claude' ? 'claude' : (a.provider ? 'builtin' : undefined), voice: typeof a.voice === 'string' ? a.voice : undefined, rate: num(a.rate, undefined), pitch: num(a.pitch, undefined),
      maxWords: a.maxWords === undefined ? undefined : Math.max(6, Math.min(18, Math.round(num(a.maxWords, 12)))), giftLines: a.giftLines === undefined ? undefined : a.giftLines === true };
    if (a.guest === false || a.guest === true) out.ai.guest = { enabled: a.guest };
    else if (isObj(a.guest)) out.ai.guest = { enabled: a.guest.enabled, every: a.guest.every === undefined ? undefined : Math.max(2, Math.round(num(a.guest.every, 8))),
      voice: typeof a.guest.voice === 'string' ? a.guest.voice : undefined, rate: num(a.guest.rate, undefined), pitch: num(a.guest.pitch, undefined) };
    if (a.blurts === false || a.blurts === true) out.ai.blurts = { enabled: a.blurts };
    else if (isObj(a.blurts)) out.ai.blurts = { enabled: a.blurts.enabled, minGap: num(a.blurts.minGap, undefined), perUser: num(a.blurts.perUser, undefined), speak: a.blurts.speak, minScore: num(a.blurts.minScore, undefined) };
  }
  if (isObj(r.hud)) {
    out.hud = { ...r.hud };
    if (r.hud.notes === false || r.hud.notes === true) out.hud.notes = { enabled: r.hud.notes };
    else if (r.hud.notes !== undefined && !isObj(r.hud.notes)) delete out.hud.notes;
    for (const k of ['safeRight', 'top', 'countersTop', 'cardTop', 'statusTop', 'dockTop', 'mentionTop', 'mentionSeconds', 'bannerTop', 'pendingTop', 'rosaSeconds', 'comingSeconds', 'pendingSeconds'])
      if (r.hud[k] !== undefined) out.hud[k] = num(r.hud[k], undefined);
    if (r.hud.giftBar !== undefined) out.hud.giftBar = Array.isArray(r.hud.giftBar) ? r.hud.giftBar.filter((x) => isObj(x) && x.gift) : null;
    if (r.hud.goal === false) out.hud.goal = { enabled: false };
    if (r.hud.goal === true) out.hud.goal = { enabled: true };
    if (r.hud.chips === false || r.hud.chips === true) out.hud.chips = Object.fromEntries(['rush', 'rule', 'rose', 'skip', 'party'].map((k) => [k, r.hud.chips]));
    else if (r.hud.chips !== undefined && !isObj(r.hud.chips)) delete out.hud.chips;
    if (!['top-left', 'bottom-left', 'top-right', undefined].includes(out.hud.mentionCorner)) delete out.hud.mentionCorner;
    for (const k of Object.keys(out.hud)) if (k.startsWith('_')) delete out.hud[k];
  }
  if (isObj(r.ceremony)) {
    out.ceremony = { ...r.ceremony };
    for (const k of ['cardHeight', 'captionBottom', 'captionSize', 'passportHold']) if (r.ceremony[k] !== undefined) out.ceremony[k] = num(r.ceremony[k], undefined);
    for (const k of Object.keys(out.ceremony)) if (k.startsWith('_')) delete out.ceremony[k];
  }
  if (isObj(r.town)) {
    out.town = { ...r.town };
    if (r.town.jail === false) out.town.jail = { enabled: false };
    if (r.town.desk === false) out.town.desk = { enabled: false };
    if (!['auto', 'spring', 'cannon', undefined].includes(out.town.launcher)) delete out.town.launcher;
    if (r.town.kick !== undefined) out.town.kick = num(r.town.kick, 1);
    for (const k of Object.keys(out.town)) if (k.startsWith('_')) delete out.town[k];
  }
  if (r.spectacles === false) out.spectacles = { gags: false };
  else if (isObj(r.spectacles)) {
    out.spectacles = { ...r.spectacles };
    if (r.spectacles.rosaVariants !== undefined && !Array.isArray(r.spectacles.rosaVariants)) delete out.spectacles.rosaVariants;
    for (const k of Object.keys(out.spectacles)) if (k.startsWith('_')) delete out.spectacles[k];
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
  if (q.has('narrator')) o.tts.engine = q.get('narrator');        // ?narrator=auto|neural|windows|browser
  if (q.has('swearing')) o.tts.swearing = q.get('swearing') === 'bleep' ? 'bleep' : 'allow';      // ?swearing=bleep|allow
  if (q.has('volume')) { o.tts.volume = +q.get('volume'); o.sound.volume = +q.get('volume'); }
  if (q.has('preset')) o.graphics.preset = ['low', 'high', 'sharp'].includes(q.get('preset')) ? q.get('preset') : 'normal';      // ?preset=low|high
  if (q.has('fps')) o.graphics.maxFps = q.get('fps') === 'auto' ? 'auto' : Math.max(12, Math.min(240, +q.get('fps') || 30));   // ?fps=60 | auto
  if (q.has('autolow')) o.graphics.autoLow = q.get('autolow') !== '0';
  if (q.has('outfit') && ['trend', 'hoodie', 'officer'].includes(q.get('outfit'))) o.gus = { outfit: q.get('outfit') };   // ?outfit=hoodie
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
export const LOW_PRESET = { shadows: false, blobShadows: true, renderScale: 0.8, maxPixelRatio: 0.75, antialias: false, bloom: false, fxScale: 0.5, maxFps: 'auto', maxCitizensShown: 10 };
/** graphics.preset "high" (?preset=high): the old full look — real shadows, antialias, full scale, 60 fps */
export const HIGH_PRESET = { shadows: true, blobShadows: false, renderScale: 1, maxPixelRatio: 1, antialias: true, fxScale: 1, maxFps: 60, maxCitizensShown: 24 };

/** graphics.preset "sharp" (?preset=sharp): crisp but steady — full scale + antialias + full effects, still 30 fps,
 *  soft blob shadows (no heavy real shadows). autoLow still steps down if the PC can't keep up. */
export const SHARP_PRESET = { shadows: false, blobShadows: true, renderScale: 1, maxPixelRatio: 1, antialias: true, bloom: false, fxScale: 1, maxFps: 'auto', maxCitizensShown: 16 };

/** CPU threads of this PC as the browser reports them (0 = unknown, e.g. outside a browser) */
function cpuThreads() { try { return typeof window !== 'undefined' ? Number(navigator.hardwareConcurrency) || 0 : 0; } catch { return 0; } }
/** opts.cores: the PC's CPU threads (default: what the browser reports; tests pass their own) */
export function applyConfig(raw, { cores = cpuThreads() } = {}) {
  const norm = normalize(raw), url = urlOverrides();
  let cfg = deepMerge(DEFAULTS, norm);
  cfg = deepMerge(cfg, url);
  const P = cfg.graphics.preset === 'low' ? LOW_PRESET : cfg.graphics.preset === 'high' ? HIGH_PRESET : cfg.graphics.preset === 'sharp' ? SHARP_PRESET : null;
  if (P) {
    // the preset fills in every graphics key that was not set explicitly. A preset picked in the URL (?preset=low for
    // TikTok LIVE Studio on a weak PC, ?preset=high) is the most specific choice: then only keys also given in the URL
    // win, not the light defaults written out in config.json.
    const urlPreset = url.graphics?.preset !== undefined;
    const explicit = urlPreset ? { ...(url.graphics || {}) } : { ...(norm.graphics || {}), ...(url.graphics || {}) };
    for (const [k, v] of Object.entries(P)) if (k !== 'maxCitizensShown' && explicit[k] === undefined) cfg.graphics[k] = v;
    if (urlPreset || norm.timings?.maxCitizensShown === undefined) cfg.timings.maxCitizensShown = P.maxCitizensShown;
  }
  // 'auto': 30 fps, or graphics.weakPcFps (15) on a 2-core PC (see DEFAULTS.graphics)
  if (cfg.graphics.maxFps === 'auto' || cfg.graphics.maxFps == null) {
    cfg.graphics.maxFps = cores > 0 && cores <= 2 ? num(cfg.graphics.weakPcFps, 15) : 30;
  }
  cfg.graphics.maxFps = Math.max(12, Math.min(240, num(cfg.graphics.maxFps, 30)));
  // a 2-core PC (the streaming laptop): the gift effects stay light there (spectacles.js lite Rosa arrival), because the
  // voice is made on the same 2 cores. graphics.weakPc true / false in config.json forces it either way.
  if (typeof cfg.graphics.weakPc !== 'boolean') cfg.graphics.weakPc = cores > 0 && cores <= 2;
  cfg.graphics.fxScale = Math.max(0.2, Math.min(1, num(cfg.graphics.fxScale, 1)));   // particle counts × this
  const T = cfg.timings;
  T.turnMin = Math.max(6, num(T.turnMin, 12)); T.turnMax = Math.max(T.turnMin, num(T.turnMax, 18));
  T.rushTurnMin = Math.max(6, num(T.rushTurnMin, 9)); T.rushTurnMax = Math.max(T.rushTurnMin, num(T.rushTurnMax, 10));
  T.ruleHold = Math.max(0.6, num(T.ruleHold, 1.8)); T.checkBeat = Math.max(0, num(T.checkBeat, 0.8));
  T.rushAt = Math.max(1, num(T.rushAt, 6)); T.rushTypeMax = Math.max(0.5, num(T.rushTypeMax, 1.5));
  T.pairAt = Math.max(0, num(T.pairAt, 12)); T.tonightTurns = Math.max(0, Math.round(num(T.tonightTurns, 4)));
  placeHud(cfg);
  return cfg;
}

/**
 * Automatic HUD placement (keys left null): with the top gift bar, counters and goal OFF the entry card sits right
 * under TikTok's top bar (190 px) instead of under the bar (362 px); the gift pops go just under the card, the
 * (optional) status line under the card too. Explicit numbers in config.json always win.
 */
export function placeHud(cfg) {
  const H = cfg.hud = { ...(cfg.hud || {}) };      // a copy: never write into DEFAULTS.hud
  const topStuff = H.showGiftBar === true || H.showCounters === true || H.goal?.enabled === true;
  const cardH = num(cfg.ceremony?.cardHeight, 356);
  if (!Number.isFinite(+H.cardTop) || H.cardTop === null || H.cardTop === '') H.cardTop = topStuff ? 362 : 190;
  const under = +H.cardTop + cardH;
  if (!Number.isFinite(+H.statusTop) || H.statusTop === null || H.statusTop === '') H.statusTop = under + 10;
  if (!Number.isFinite(+H.mentionTop) || H.mentionTop === null || H.mentionTop === '') H.mentionTop = under + (H.showStatus === true ? 88 : 18);
  return cfg;
}
