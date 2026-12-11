// The gate ceremony, as a DOM/CSS layer over the 3D canvas:
//   • the ENTRY APPLICATION card (avatar, name, "REASON FOR ENTRY:" typed out, "REQUESTED ROLE:"),
//   • the verdict STAMP (ACCEPTED / DENIED / TOWN JAIL / K.O. / VIP / BAILED OUT / NUKED) with squash, ink splat, dust,
//     a card shake and a window 'itt:kick' event for the 3D camera,
//   • what happens to the card next: PASSPORT flip (big real avatar, centred, then it flies to the Citizens counter),
//     DENIED crumple, JAIL mugshot, K.O. "rest in pixels", and MASS APPROVAL for a batch (nukes),
//   • the zoom moves focusMessage / focusAvatar / unfocus (window 'itt:focus' event so the 3D camera can dolly in sync),
//   • big karaoke CAPTIONS in the lower middle with a coloured name pill (the viewer, Gus, or the guest cousin).
// Pure DOM: transform/opacity animations, no per-frame JS. Everything viewer-typed is inserted with textContent.
// Config: cfg.ceremony (config.js DEFAULTS) + cfg.hud.safeRight. README: "Gate card, stamps & captions".

import { h, hash, avatarEl, at, cut, graphemes, wait, replay, injectCss, typeInto, typeFinish, stageRect, iconEl, BASE_CSS } from './uikit.js';

// ── REQUESTED ROLE: funny, family-safe, deterministic per viewer + comment ──────────────────────────────────────────
const ROLE_RULES = [
  [/goose|geese|duck|chicken|bird|pigeon|parrot|hen/i, ['Town Goose Wrangler', 'Goose Ambassador', 'Head Pigeon Whisperer', 'Chief Duck Inspector']],
  [/pizza|burger|snack|food|eat|hungry|chips|candy|sweet|cake|cookie|nugget|fries|taco|pasta|bread|banana|apple/i, ['Head of Snacks', 'Mayor of Snacks', 'Pizza Inspector', 'Cookie Quality Tester', 'Official Taste Tester', 'Banana Ambassador']],
  [/sleep|nap|tired|bed|lazy|snore|sleepy/i, ['Professional Napper', 'Chief Pillow Fluffer', 'Town Snooze Supervisor']],
  [/danc|party|club|dj\b|groove|twerk|music|song|sing|rap/i, ['Town DJ', 'Dance Floor Manager', 'Head of Vibes', 'Town Choir Soloist', 'Disco Ball Polisher']],
  [/game|gaming|fortnite|roblox|minecraft|gamer|xbox|playstation|ps5|switch|controller/i, ['Chief Gaming Officer', 'Town Speedrunner', 'Respawn Point Guard', 'Lag Detective']],
  [/\bcat|kitten|dog|puppy|pet|hamster|bunny|rabbit|horse|fish/i, ['Pet Mayor', 'Head of Belly Rubs', 'Town Zookeeper', 'Squeaky Toy Inspector']],
  [/money|rich|cash|coin|gold|bank|million|dollar/i, ['Town Treasurer', 'Coin Counter', 'Piggy Bank Guard']],
  [/love|heart|hug|kiss|cute|friend|crush/i, ['Official Hugger', 'Head of Hugs', 'Friendship Inspector']],
  [/cook|chef|kitchen|bake/i, ['Head Chef', 'Pancake Flipper', 'Soup Stirrer']],
  [/fix|electric|light|power|build|tool|engineer|robot/i, ['Electrician', 'Town Builder', 'Robot Repair Person', 'Lightbulb Changer']],
  [/jump|bounce|trampoline|fly|flip|parkour/i, ['Trampoline Inspector', 'Bounce Tester', 'Cloud Jumper']],
  [/school|teach|homework|math|study|learn|book|read/i, ['Head Teacher', 'Town Librarian', 'Homework Helper']],
  [/football|soccer|basket|sport|ball|run|gym|muscle|strong|flex/i, ['Team Captain', 'Town Coach', 'Muscle Model', 'Ball Fetcher']],
  [/car|drive|bus|truck|train|bike|race|fast/i, ['Bus Driver', 'Town Racer', 'Traffic Cone Collector']],
  [/fire|hot|spicy|lava/i, ['Fire Chief', 'Hot Sauce Tester', 'Campfire Starter']],
  [/sheriff|police|law|rule|jail/i, ['Town Sheriff', 'Rule Book Keeper', 'Hall Monitor']],
  [/mayor|boss|king|queen|prince|princess|president|ceo|leader/i, ['Assistant to the Mayor', 'Royal Sock Folder', 'Deputy Mayor']],
  [/art|draw|paint|color|colour|design/i, ['Town Painter', 'Graffiti Cleaner', 'Rainbow Designer']],
  [/doctor|nurse|sick|hospital|vet/i, ['Town Doctor', 'Band-Aid Supplier', 'Hiccup Specialist']],
  [/farm|tree|garden|flower|plant|rose/i, ['Town Gardener', 'Flower Waterer', 'Tree Hugger']],
  [/water|swim|pool|beach|ocean|sea|fish/i, ['Lifeguard', 'Puddle Tester', 'Sandcastle Architect']],
  [/funny|joke|meme|lol|lmao|haha|xd|sus|brainrot|skibidi|rizz|sigma|ohio/i, ['Certified Menace', 'Meme Librarian', 'Chaos Coordinator', 'Town Jester', 'Rizz Inspector']],
  [/hi\b|hello|hey|yo\b|sup|hii/i, ['Welcome Committee', 'Professional Waver', 'Door Greeter']],
  [/please|pls|plz|beg/i, ['Polite Person of the Year', 'Head of Manners']],
  [/space|alien|moon|star|planet|galaxy|rocket|ufo/i, ['Town Astronaut', 'Alien Translator', 'Star Counter']],
  [/ghost|spooky|scary|zombie|vampire|halloween/i, ['Ghost Hunter', 'Spooky Tour Guide']],
  [/snow|winter|cold|ice|christmas|santa/i, ['Snowman Builder', 'Hot Cocoa Maker', 'Icicle Inspector']],
];
const ROLE_GENERIC = [
  'Trampoline Inspector', 'Bubble Wrap Popper', 'Sock Detective', 'Cloud Counter', 'Puddle Tester', 'Professional Waver',
  'Head of Snacks', 'Chief Vibe Officer', 'Lamp Post Polisher', 'Town Hype Person', 'Banana Ambassador', 'Kite Pilot',
  'Official Applauder', 'Bench Warmer', 'Rubber Duck Captain', 'Confetti Engineer', 'Town Whistler', 'Pothole Spotter',
  'Fountain Coin Counter', 'Mailbox Guardian', 'High-Five Distributor', 'Doorbell Tester', 'Town Crier', 'Balloon Inflater',
  'Sidewalk Chalk Artist', 'Ice Cream Truck Chaser', 'Window Waver', 'Shopping Cart Racer', 'Leaf Pile Jumper',
  'Professional Napper', 'Electrician', 'Town Goose Wrangler', 'Certified Menace', 'Mayor of Snacks',
];
/** every role the picker can return (60+) */
export const ROLES = [...new Set([...ROLE_RULES.flatMap((r) => r[1]), ...ROLE_GENERIC])];

/** a funny, family-safe requested role for this comment (same viewer + same comment → same role) */
export function pickRole(text = '', name = '') {
  const t = String(text || '');
  const seed = hash(String(name).toLowerCase() + '|' + t.toLowerCase());
  for (const [re, roles] of ROLE_RULES) if (re.test(t)) return roles[seed % roles.length];
  return ROLE_GENERIC[seed % ROLE_GENERIC.length];
}

// ── stamps ──
const STAMPS = {
  approved: { txt: 'ACCEPTED', col: '#0f9d4a', kick: 0.8 },
  denied: { txt: 'DENIED', col: '#e3122f', kick: 1 },
  jailed: { txt: 'TOWN JAIL', col: '#2436a8', kick: 1 },
  ko: { txt: 'K.O.', sub: 'REST IN PIXELS', col: '#7a1fd0', kick: 1.1 },
  nuked: { txt: 'NUKED!', col: '#ff5a00', kick: 1.3 },
  vip: { txt: 'VIP', sub: 'ACCEPTED', col: '#c98a00', kick: 0.9 },
  bailed: { txt: 'BAILED OUT', col: '#0a9a8a', kick: 0.8 },
  mass: { txt: 'MASS APPROVAL', col: '#0f9d4a', kick: 1.2 },
};

const CSS = BASE_CSS + `
#cer { position: absolute; inset: 0; pointer-events: none; z-index: 44; --cer-l: 24px; --cer-w: 916px; --cer-top: 362px; --cer-h: 336px;
  --ink: #1b1030; --title: "ITT Luckiest", "Luckiest Guy", Impact, sans-serif; --body: "ITT Nunito", "Nunito", "Arial Black", sans-serif; }

/* ── the card: wrappers so enter/exit, zoom, shake and flip never fight over one transform ── */
.cer-card { position: absolute; left: var(--cer-l); top: var(--cer-top); width: var(--cer-w); height: var(--cer-h); perspective: 2200px;
  transform: translateY(-140%) rotate(-4deg); opacity: 0; will-change: transform, opacity; }
.cer-card.in { animation: cerIn .55s cubic-bezier(.2,1.5,.4,1) forwards; }
@keyframes cerIn { 0% { transform: translateY(-140%) rotate(-4deg); opacity: 0; } 30% { opacity: 1; } 100% { transform: none; opacity: 1; } }
.cer-card.out { animation: cerOut .35s ease-in forwards; }
@keyframes cerOut { from { transform: none; opacity: 1; } to { transform: translateY(-60%) scale(.9); opacity: 0; } }
.cer-zoom { position: absolute; inset: 0; transition: transform .55s cubic-bezier(.25,.9,.3,1.05); transform-origin: 50% 50%; }
.cer-shake { position: absolute; inset: 0; }
.cer-shake.kick { animation: cerKick .42s cubic-bezier(.3,1.6,.5,1); }
@keyframes cerKick { 0% { transform: none; } 18% { transform: translate(0, 14px) scale(1.035, .955); } 40% { transform: translate(-10px, -4px) rotate(-1.2deg); }
  62% { transform: translate(8px, 2px) rotate(.8deg); } 80% { transform: translate(-3px, 0); } 100% { transform: none; } }
.cer-inner { position: absolute; inset: 0; transform-style: preserve-3d; transition: transform .7s cubic-bezier(.45,1.4,.5,1); }
.cer-card.flipped .cer-inner { transform: rotateY(180deg); }
.cer-face { position: absolute; inset: 0; backface-visibility: hidden; -webkit-backface-visibility: hidden; box-sizing: border-box; border-radius: 30px;
  border: 7px solid var(--ink); overflow: hidden; box-shadow: 0 14px 0 rgba(27,16,48,.45), 0 24px 40px rgba(0,0,0,.25); }
.cer-front { background: #fffaf0; background-image: repeating-linear-gradient(0deg, transparent 0 46px, rgba(47,123,255,.08) 46px 48px); }
.cer-back { transform: rotateY(180deg); background: linear-gradient(160deg, #0f5c4e, #12806a 55%, #0d4f44); }

/* header bar */
.cer-hd { position: relative; height: 62px; display: flex; align-items: center; gap: 14px; padding: 0 20px 0 18px; box-sizing: border-box;
  background: linear-gradient(90deg, #2f7bff, #6a3cff); border-bottom: 6px solid var(--ink); color: #fff; }
.cer-hd .t { font: 38px/1 var(--title); letter-spacing: 1px; padding-top: 6px; -webkit-text-stroke: 7px var(--ink); paint-order: stroke fill; white-space: nowrap; }
.cer-hd .t i { font-style: normal; color: #ffd23f; }
.cer-hd .no { margin-left: auto; padding: 6px 14px 3px; border-radius: 14px; background: #ffd23f; color: var(--ink); font: 26px/1 var(--title); border: 4px solid var(--ink); white-space: nowrap; }
.cer-hd .itt-ico { width: 50px; height: 50px; filter: drop-shadow(0 3px 0 rgba(0,0,0,.35)); }
.cer-card.rosa .cer-hd { background: linear-gradient(90deg, #ff2e88, #ff6fc0, #ff2e88); background-size: 200% 100%; animation: cerRosaHd 1.6s linear infinite; }
@keyframes cerRosaHd { to { background-position: -200% 0; } }
.cer-card.vip .cer-hd { background: linear-gradient(90deg, #f0a400, #ffd23f, #f0a400); }
.cer-card.vip .cer-hd .t { color: #fff; }
.cer-card.rosa .cer-face.cer-front { box-shadow: 0 14px 0 rgba(27,16,48,.45), 0 0 0 6px #ff4fa3, 0 0 60px rgba(255,79,163,.85); }
.cer-card.vip .cer-face.cer-front { box-shadow: 0 14px 0 rgba(27,16,48,.45), 0 0 0 6px #ffd23f, 0 0 60px rgba(255,210,63,.85); }

/* body */
.cer-bd { position: absolute; left: 0; right: 0; top: 62px; bottom: 0; display: flex; gap: 26px; padding: 18px 24px 14px 22px; box-sizing: border-box; }
.cer-photo { position: relative; flex: none; width: 214px; height: 236px; transform: rotate(-3deg); margin-top: 2px; }
.cer-photo .itt-av { width: 214px; height: 214px; border-radius: 26px; border: 7px solid var(--ink); box-shadow: inset 0 0 0 6px #fff, 0 8px 0 rgba(0,0,0,.25); font-size: 92px; }
.cer-photo .tape { position: absolute; top: -12px; left: 70px; width: 80px; height: 28px; background: rgba(255,210,63,.85); transform: rotate(4deg); border: 2px solid rgba(27,16,48,.25); }
.cer-photo .chart { position: absolute; left: -8px; top: -8px; width: 230px; height: 230px; border-radius: 26px; opacity: 0; transition: opacity .3s;
  background: repeating-linear-gradient(0deg, #e8e8ee 0 22px, #b9bccb 22px 25px); }
.cer-photo .plate { position: absolute; left: 50%; bottom: -14px; transform: translateX(-50%) scale(0); padding: 6px 14px 3px; background: var(--ink); color: #fff;
  font: 26px/1 var(--title); border-radius: 10px; white-space: nowrap; transition: transform .35s cubic-bezier(.2,1.7,.4,1) .2s; }
.cer-photo .halo { position: absolute; left: 50%; top: -34px; width: 150px; height: 34px; margin-left: -75px; border-radius: 50%; border: 9px solid #ffd23f;
  box-shadow: 0 0 22px #fff6a8; opacity: 0; transform: translateY(20px) scale(.6); transition: .5s cubic-bezier(.2,1.6,.4,1); }
.cer-txt { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.cer-lbl { font: 25px/1 var(--title); letter-spacing: 1.5px; color: #e3122f; margin-top: 8px; }
.cer-rrow { display: flex; align-items: center; gap: 12px; margin-top: 10px; min-width: 0; }
.cer-rrow .cer-lbl { margin: 0; flex: none; }
.cer-lbl:first-child { margin-top: 0; }
.cer-name { font: 52px/1.02 var(--title); flex: none; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding-top: 6px; letter-spacing: .5px; }
/* the WHOLE reason: never clamped with "…"; a long one shrinks to fit (fitMsg), and past the smallest size the box follows
   the typing so the newest words stay in view (the captions show every word too) */
.cer-msg { flex: none; margin-top: 4px; font: 900 40px/1.13 var(--body); color: var(--ink); height: 92px; overflow: hidden; overflow-wrap: anywhere; }
.cer-msg.censored { color: #6b6378; font-style: italic; }
.cer-role { min-width: 0; max-width: 100%; box-sizing: border-box; padding: 8px 20px 3px; border-radius: 18px; background: #ffd23f; border: 5px solid var(--ink);
  color: var(--ink); font: 38px/1.05 var(--title); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; box-shadow: 0 5px 0 rgba(0,0,0,.25);
  transform: scale(0); transform-origin: 0 50%; }
.cer-role.on { animation: cerPop .45s cubic-bezier(.2,1.8,.4,1) forwards; }
@keyframes cerPop { from { transform: scale(0); } to { transform: scale(1); } }
.cer-ribbon { position: absolute; right: -8px; top: 76px; padding: 8px 22px 4px 26px; background: #ff2e88; color: #fff; font: 30px/1 var(--title); border: 5px solid var(--ink);
  border-right: 0; border-radius: 16px 0 0 16px; -webkit-text-stroke: 5px var(--ink); paint-order: stroke fill; box-shadow: 0 6px 0 rgba(0,0,0,.25); }
.cer-card.vip .cer-ribbon { background: #ffb800; }
.cer-dim { position: absolute; inset: 0; background: rgba(40,40,60,.0); transition: background .4s; }

/* the passport (back face) */
.cer-back .pp-hd { height: 62px; display: flex; align-items: center; justify-content: center; gap: 14px; background: rgba(0,0,0,.25); border-bottom: 5px solid #ffd23f;
  font: 42px/1 var(--title); color: #ffd23f; letter-spacing: 3px; padding-top: 6px; box-sizing: border-box; }
.cer-back .pp-hd .itt-ico { width: 46px; height: 46px; margin-top: -6px; }
.cer-back .pp-bd { position: absolute; left: 0; right: 0; top: 62px; bottom: 0; display: flex; gap: 28px; padding: 22px 28px; box-sizing: border-box; color: #fff; }
.cer-back .itt-av { width: 240px; height: 240px; border-radius: 28px; border: 7px solid #ffd23f; box-shadow: 0 0 0 6px var(--ink), 0 10px 0 rgba(0,0,0,.3); font-size: 96px; }
.cer-back .pp-t { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.cer-back .pp-l { font: 23px/1 var(--title); color: #9ff0d8; letter-spacing: 1.5px; margin-top: 10px; }
.cer-back .pp-name { font: 52px/1.04 var(--title); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding-top: 4px; -webkit-text-stroke: 7px var(--ink); paint-order: stroke fill; }
.cer-back .pp-role { font: 44px/1.04 var(--title); color: #ffd23f; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding-top: 4px; -webkit-text-stroke: 7px var(--ink); paint-order: stroke fill; }
.cer-back .pp-no { font: 40px/1 var(--title); padding-top: 4px; letter-spacing: 2px; }
.cer-back .holo { position: absolute; inset: 0; pointer-events: none; mix-blend-mode: screen;
  background: linear-gradient(115deg, transparent 30%, rgba(255,120,220,.55) 42%, rgba(120,255,240,.6) 50%, rgba(255,255,140,.55) 58%, transparent 70%);
  background-size: 300% 100%; background-position: 140% 0; }
.cer-card.flipped .cer-back .holo { animation: cerHolo 1.5s ease-in-out .55s 2; }
@keyframes cerHolo { from { background-position: 140% 0; } to { background-position: -60% 0; } }
.cer-back .pp-stamp { position: absolute; right: 26px; bottom: 18px; padding: 8px 16px 2px; border: 6px solid #3dff8a; color: #3dff8a; border-radius: 14px; font: 36px/1 var(--title);
  transform: rotate(-10deg); opacity: .95; }
/* the passport moves to the middle of the screen, big, for a moment … then flies to the Citizens counter */
.cer-card.hero { transition: transform .6s cubic-bezier(.3,1.4,.5,1); }
.cer-card.fly { transition: transform .75s cubic-bezier(.55,0,.8,.4), opacity .75s ease-in; }

/* stamp across the card */
.cer-stamp { position: absolute; left: 50%; top: 56%; z-index: 5; pointer-events: none; transform: translate(-50%,-50%) rotate(-12deg) scale(0); }
.cer-stamp .s { position: relative; display: block; padding: 18px 40px 4px; border: 13px solid currentColor; border-radius: 26px; font: 124px/1 var(--title); letter-spacing: 4px;
  white-space: nowrap; text-align: center; background: rgba(255,255,255,.82); box-shadow: 0 0 0 6px rgba(255,255,255,.9), 0 12px 0 rgba(0,0,0,.25);
  -webkit-mask-image: var(--grit); mask-image: var(--grit); -webkit-mask-size: 100% 100%; mask-size: 100% 100%; }
.cer-stamp .s small { display: block; font-size: 40px; letter-spacing: 6px; margin: -6px 0 8px; }
.cer-stamp.slam { animation: cerSlam .42s cubic-bezier(.3,1.2,.5,1) forwards; }
@keyframes cerSlam { 0% { transform: translate(-50%,-50%) rotate(-26deg) scale(2.8); opacity: 0; } 45% { opacity: 1; transform: translate(-50%,-50%) rotate(-12deg) scale(.86, .74); }
  70% { transform: translate(-50%,-50%) rotate(-11deg) scale(1.07, 1.02); } 100% { transform: translate(-50%,-50%) rotate(-12deg) scale(1); opacity: 1; } }
.cer-splat { position: absolute; left: 50%; top: 56%; width: 900px; height: 420px; margin: -210px 0 0 -450px; z-index: 4; pointer-events: none; transform: scale(0); opacity: .9; }
.cer-splat.on { animation: cerSplat .3s cubic-bezier(.2,1.6,.4,1) forwards; }
@keyframes cerSplat { to { transform: scale(1); } }
.cer-dust { position: absolute; left: 50%; top: 56%; width: 46px; height: 46px; margin: -23px; border-radius: 50%; background: #fff; border: 4px solid rgba(27,16,48,.35); z-index: 6;
  animation: cerDust .6s ease-out forwards; }
@keyframes cerDust { from { transform: translate(0,0) scale(.4); opacity: 1; } to { transform: translate(var(--dx), var(--dy)) scale(1.3); opacity: 0; } }

/* outcomes */
.cer-card.crumple { animation: cerCrumple .95s cubic-bezier(.5,0,.75,.4) forwards; }
@keyframes cerCrumple { 0% { transform: none; opacity: 1; } 22% { transform: scale(.94, .7) skewX(8deg) rotate(4deg); }
  40% { transform: scale(.7, .55) skewX(-10deg) rotate(-8deg); opacity: 1; } 100% { transform: translate(760px, -620px) rotate(260deg) scale(.18); opacity: 0; } }
.cer-card.crumple .cer-front { filter: brightness(.92); }
.cer-bars { position: absolute; inset: 0; z-index: 3; pointer-events: none; transform: translateY(-105%); transition: transform .45s cubic-bezier(.3,1.4,.5,1);
  background: repeating-linear-gradient(90deg, transparent 0 64px, #3b4358 64px 82px, #9aa3bd 82px 86px, #3b4358 86px 92px);
  border-top: 22px solid #3b4358; border-bottom: 22px solid #3b4358; box-sizing: border-box; border-radius: 30px; }
.cer-card.mug .cer-bars { transform: none; }
.cer-card.mug .cer-photo .chart { opacity: 1; }
.cer-card.mug .cer-photo .plate { transform: translateX(-50%) scale(1); }
.cer-card.mug .cer-hd { background: linear-gradient(90deg, #2436a8, #4a5578); }
.cer-card.away { transition: transform .6s cubic-bezier(.55,0,.8,.4), opacity .6s; transform: translateX(-120%) rotate(-6deg); opacity: 0; }
.cer-card.koed .cer-front { filter: grayscale(1) contrast(.95); transition: filter .4s; }
.cer-card.koed .cer-photo .halo { opacity: 1; transform: none; }
.cer-ghost { position: absolute; left: 112px; top: 150px; width: 120px; height: 140px; z-index: 7; opacity: 0; }
.cer-card.koed .cer-ghost { animation: cerGhost 2.2s ease-in-out .35s forwards; }
@keyframes cerGhost { 0% { opacity: 0; transform: translateY(20px) scale(.6); } 25% { opacity: 1; transform: translateY(-30px) scale(1); }
  60% { transform: translate(14px, -120px) rotate(6deg); opacity: 1; } 100% { transform: translate(-6px, -260px) rotate(-4deg); opacity: 0; } }
.cer-card.rise { transition: transform .7s ease-in, opacity .7s; transform: translateY(-50px) scale(.92); opacity: 0; }

/* petals for Rosa / VIP cards */
.cer-petal { position: absolute; width: 38px; height: 38px; z-index: 8; left: var(--x); top: var(--y); animation: cerPetal var(--d) cubic-bezier(.2,.6,.4,1) forwards; }
@keyframes cerPetal { from { transform: translate(0,0) rotate(0) scale(.4); opacity: 1; } 70% { opacity: 1; } to { transform: translate(var(--dx), var(--dy)) rotate(var(--r)) scale(1); opacity: 0; } }

/* batch: MASS APPROVAL sheet */
.cer-batch { position: absolute; left: var(--cer-l); top: var(--cer-top); width: var(--cer-w); min-height: var(--cer-h); box-sizing: border-box; border-radius: 30px; border: 7px solid var(--ink);
  background: #fffaf0; box-shadow: 0 14px 0 rgba(27,16,48,.45); overflow: hidden; transform: translateY(-140%); }
.cer-batch.in { animation: cerIn .5s cubic-bezier(.2,1.5,.4,1) forwards; }
.cer-batch .cer-hd { background: linear-gradient(90deg, #0f9d4a, #2fc66a); }
.cer-batch .grid { display: flex; flex-wrap: wrap; gap: 12px 10px; padding: 16px 18px 18px; justify-content: center; }
.cer-mini { width: 138px; display: flex; flex-direction: column; align-items: center; gap: 4px; transform: scale(0); animation: cerPop .35s cubic-bezier(.2,1.8,.4,1) forwards; }
.cer-mini .itt-av { width: 92px; height: 92px; border: 5px solid var(--ink); font-size: 40px; }
.cer-mini b { max-width: 138px; font: 900 22px/1.1 var(--body); color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cer-mini.more .itt-av { background: var(--ink); }
.cer-batch.fly { transition: transform .75s cubic-bezier(.55,0,.8,.4), opacity .75s ease-in; }

/* ── karaoke CAPTIONS (lower middle) ── */
.cer-cap { position: absolute; left: var(--cer-l); width: var(--cer-w); bottom: var(--cap-bottom, 590px); display: flex; flex-direction: column; align-items: center; z-index: 45;
  opacity: 0; transform: translateY(30px); transition: opacity .2s, transform .3s cubic-bezier(.3,1.6,.5,1); }
.cer-cap.show { opacity: 1; transform: none; }
.cer-cap .pill { display: flex; align-items: center; gap: 12px; padding: 6px 24px 6px 8px; border-radius: 40px; border: 6px solid var(--ink); background: #ff2e88; color: #fff;
  box-shadow: 0 7px 0 rgba(0,0,0,.35); margin-bottom: 10px; max-width: 760px; transform-origin: 50% 100%; }
.cer-cap .pill .itt-av { width: 64px; height: 64px; border: 4px solid #fff; font-size: 28px; }
.cer-cap .pill b { font: 44px/1 var(--title); padding-top: 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; -webkit-text-stroke: 6px var(--ink); paint-order: stroke fill; letter-spacing: .5px; }
.cer-cap .pill .tagw { padding: 5px 12px 2px; border-radius: 14px; background: rgba(0,0,0,.25); font: 24px/1 var(--title); letter-spacing: 1px; white-space: nowrap; }
.cer-cap.gus .pill { background: #ffd23f; color: var(--ink); }
.cer-cap.gus .pill b { color: #fff; }
.cer-cap.guest .pill { background: #12b36a; }
.cer-cap.rosa .pill { background: linear-gradient(90deg, #ff2e88, #ff8ac8); box-shadow: 0 7px 0 rgba(0,0,0,.35), 0 0 30px rgba(255,79,163,.9); }
.cer-cap .pill.pop { animation: cerPill .4s cubic-bezier(.2,1.8,.4,1); }
@keyframes cerPill { from { transform: scale(.3); } to { transform: scale(1); } }
.cer-cap .txt { width: 100%; text-align: center; font: 900 var(--cap-size, 76px)/1.12 var(--body); color: #fff; letter-spacing: .5px;
  -webkit-text-stroke: 15px var(--ink); paint-order: stroke fill; filter: drop-shadow(0 8px 0 rgba(0,0,0,.45)); overflow-wrap: anywhere; }
.cer-cap .txt .w { display: inline-block; opacity: 0; transform: translateY(10px); transition: opacity .14s, transform .22s cubic-bezier(.2,1.8,.4,1), color .15s; white-space: pre; }
.cer-cap .txt .w.on { opacity: 1; transform: none; }
.cer-cap .txt .w.now { color: #ffe14a; transform: scale(1.08); }
.cer-cap.gus .txt .w.now { color: #7fe8ff; }
.cer-cap.censored .txt { color: #d9d4e6; font-style: italic; }
.cer-cap .measure { position: absolute; visibility: hidden; left: 0; top: 0; width: 100%; }
`;

/** random worn-ink mask for the stamp (generated once) */
function gritMask() {
  let c = '';
  let s = 1234567;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 70; i++) c += `<circle cx='${(r() * 100).toFixed(1)}' cy='${(r() * 100).toFixed(1)}' r='${(0.4 + r() * 1.6).toFixed(2)}' fill='black'/>`;
  for (let i = 0; i < 10; i++) c += `<rect x='${(r() * 100).toFixed(1)}' y='${(r() * 100).toFixed(1)}' width='${(4 + r() * 12).toFixed(1)}' height='${(0.4 + r() * 0.8).toFixed(2)}' fill='black' transform='rotate(${(r() * 40 - 20).toFixed(0)} 50 50)'/>`;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'><rect width='100' height='100' fill='white'/>${c}</svg>`;
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
}
function splatSvg(col, seed) {
  let s = (seed % 2147483646) + 1;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  let c = `<ellipse cx='450' cy='210' rx='330' ry='150' fill='${col}' opacity='.16'/>`;
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2, d = 300 + r() * 140;
    c += `<circle cx='${(450 + Math.cos(a) * d).toFixed(0)}' cy='${(210 + Math.sin(a) * d * 0.45).toFixed(0)}' r='${(5 + r() * 16).toFixed(0)}' fill='${col}' opacity='.5'/>`;
  }
  return `<svg viewBox='0 0 900 420' width='900' height='420'>${c}</svg>`;
}
const GHOST = `<svg viewBox="0 0 120 140"><path d="M60 6C30 6 14 30 14 60v70l14-12 12 12 10-12 10 12 10-12 10 12 12-12 14 12V60C106 30 90 6 60 6z" fill="#fff" stroke="#1b1030" stroke-width="6" stroke-linejoin="round"/><circle cx="44" cy="58" r="8" fill="#1b1030"/><circle cx="76" cy="58" r="8" fill="#1b1030"/><ellipse cx="60" cy="84" rx="9" ry="11" fill="#1b1030"/></svg>`;

/** end a forwards-filled entrance animation and pin the element where it is, so inline transforms can take over */
function settle(el) {
  if (!el.classList.contains('in')) return;
  el.classList.remove('in');
  if (!el.style.transform) el.style.transform = 'none';
  el.style.opacity = '1';
  void el.offsetWidth;
}
/** transition an element's inline transform/opacity */
function animateTo(el, transform, opacity, ms, ease = 'cubic-bezier(.55,0,.8,.4)') {
  settle(el);
  el.style.transition = `transform ${ms}ms ${ease}, opacity ${ms}ms ease-in`;
  void el.offsetWidth;
  el.style.transform = transform; if (opacity !== null) el.style.opacity = String(opacity);
  return wait(ms + 30);
}
/** an element's layout offset inside an ancestor (ignores transforms) */
function offsetIn(el, anc) {
  let x = 0, y = 0, e = el;
  while (e && e !== anc) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; }
  return { x, y };
}

/**
 * The card's REASON FOR ENTRY shows the whole comment (TikTok comments are at most ~150 characters): the font shrinks
 * step by step until every word fits the box. Returns true when even the smallest size overflows (the box then follows
 * the typing). Works on the live element (measured with the real font).
 */
export const MSG_SIZES = [40, 36, 32, 29, 26, 24, 22, 20];   // 20 px: 4 lines in the box (~250 characters)
export function fitMsg(el, text) {
  if (!el) return false;
  const prev = el.textContent;
  el.textContent = String(text ?? '');
  let over = true;
  for (const px of MSG_SIZES) {
    el.style.fontSize = px + 'px';
    if (!el.clientHeight || el.scrollHeight <= el.clientHeight + 1) { over = false; break; }
  }
  el.textContent = prev;
  return over;
}

export class Ceremony {
  /**
   * @param rootEl  the overlay's #ui element (anything absolutely positioned over the 1080×1920 stage)
   * @param cfg     full config (uses cfg.ceremony, cfg.hud.safeRight / cardTop)
   * @param sound   audio.js Sound (stamp / pop / whoosh / ding / fanfare / buzzer …), optional
   */
  constructor(rootEl, cfg = {}, sound = null) {
    this.cfg = cfg; this.sound = sound;
    const C = this.C = { captionBottom: 1330, captionSize: 76, cardHeight: 356, focusZoom: true, passportHold: 1.4, petals: true, ...(cfg.ceremony || {}) };
    const hud = cfg.hud || {};
    injectCss('cer-css', CSS);
    this.root = h('div'); this.root.id = 'cer';
    const safeRight = Number(hud.safeRight ?? 140), left = 24;
    this.root.style.setProperty('--cer-l', left + 'px');
    this.root.style.setProperty('--cer-w', (1080 - left - safeRight) + 'px');
    this.root.style.setProperty('--cer-top', (Number(hud.cardTop) || 362) + 'px');
    this.root.style.setProperty('--cer-h', (Number(C.cardHeight) || 356) + 'px');
    this.root.style.setProperty('--grit', gritMask());
    (rootEl || document.body).appendChild(this.root);
    this.cards = new Map();          // id → card record
    this.cur = null;                 // id of the card in front
    this.counterTarget = null; this.jailTarget = null;
    this.appNo = 0;
    this.fx = Math.max(0.2, Math.min(1, Number(cfg.graphics?.fxScale) || 1));
    // captions
    const cap = this.cap = h('div', 'cer-cap');
    cap.style.setProperty('--cap-bottom', (1920 - (Number(C.captionBottom) || 1330)) + 'px');
    cap.style.setProperty('--cap-size', (Number(C.captionSize) || 76) + 'px');
    this.capPill = h('div', 'pill'); this.capText = h('div', 'txt'); this.capMeasure = h('div', 'txt measure');
    cap.append(this.capPill, this.capText, this.capMeasure);
    this.root.appendChild(cap);
    this._capTok = 0;
  }

  update() { /* CSS-driven; kept for the shared contract */ }
  /** the Citizens counter (passports fly into it) and, optionally, the In-jail counter (mugshots slide to it) */
  setCounterTarget(el) { this.counterTarget = el || null; }
  setJailTarget(el) { this.jailTarget = el || null; }
  busy() { for (const c of this.cards.values()) if (!c.gone) return true; return !!this._batchBusy; }

  _kick(strength = 1) {
    try { window.dispatchEvent(new CustomEvent('itt:kick', { detail: { strength } })); } catch { /* old browser */ }
  }
  _sfx(name) { try { this.sound?.[name]?.(); } catch { /* sound is optional */ } }

  // ── the ENTRY APPLICATION card ────────────────────────────────────────────────────────────────────────────────────
  /**
   * Show the card for the viewer at the gate. Resolves (true) when the reason has finished typing.
   * @param o { id, name, avatarUrl, text, role?, kind?: 'normal'|'rosa'|'vip', censored?, no?, typeSec? }
   */
  application(o = {}) {
    const id = String(o.id ?? o.name ?? Math.random());
    // a new applicant: whatever card is still in front leaves fast (the line keeps moving)
    for (const [cid, c] of this.cards) if (cid !== id && !c.gone && !c.leaving) this._leave(c, 'out');
    if (this.cards.has(id)) this._remove(this.cards.get(id));
    const role = o.role || pickRole(o.text, o.name);
    const kind = o.kind === 'rosa' || o.kind === 'vip' ? o.kind : 'normal';
    const no = Number(o.no) || ++this.appNo;
    const card = h('div', `cer-card ${kind}`);
    const zoom = h('div', 'cer-zoom'), shake = h('div', 'cer-shake'), inner = h('div', 'cer-inner');
    const front = h('div', 'cer-face cer-front'), back = h('div', 'cer-face cer-back');
    // header
    const hd = h('div', 'cer-hd');
    hd.appendChild(iconEl(kind === 'rosa' ? 'rosa' : kind === 'vip' ? 'star' : 'house'));
    const t = h('div', 't'); t.append('IN THIS TOWN '); t.appendChild(h('i', '', '·')); t.append(' ENTRY APPLICATION');
    hd.append(t, h('div', 'no', `No. ${String(no).padStart(4, '0')}`));
    // body
    const bd = h('div', 'cer-bd');
    const photo = h('div', 'cer-photo');
    const av = avatarEl(o.avatarUrl, o.name);
    const plate = h('div', 'plate', `TOWN JAIL #${String(no).padStart(4, '0')}`);
    photo.append(h('div', 'chart'), av, h('div', 'tape'), h('div', 'halo'), plate);
    const tx = h('div', 'cer-txt');
    const name = h('div', 'cer-name', at(o.name, 20));
    const msg = h('div', 'cer-msg' + (o.censored ? ' censored' : ''));
    const roleEl = h('div', 'cer-role', role);
    const rl = [...role].length; if (rl > 14) roleEl.style.fontSize = Math.max(26, 38 - (rl - 14) * 1.6).toFixed(0) + 'px';   // long roles fit, never "…"
    const rrow = h('div', 'cer-rrow'); rrow.append(h('div', 'cer-lbl', 'REQUESTED ROLE:'), roleEl);
    tx.append(name, h('div', 'cer-lbl', 'REASON FOR ENTRY:'), msg, rrow);
    bd.append(photo, tx);
    front.append(hd, bd, h('div', 'cer-bars'));
    if (kind !== 'normal') front.appendChild(h('div', 'cer-ribbon', kind === 'rosa' ? 'SKIPPED THE LINE!' : '★ VIP ★'));
    const ghost = h('div', 'cer-ghost'); ghost.innerHTML = GHOST;     // static SVG
    front.appendChild(ghost);
    inner.append(front, back); shake.appendChild(inner); zoom.appendChild(shake); card.appendChild(zoom);
    this.root.insertBefore(card, this.cap);
    const rec = { id, el: card, zoom, shake, inner, front, back, msg, roleEl, av, name: o.name, avatarUrl: o.avatarUrl, role, kind, no, gone: false, leaving: false };
    this.cards.set(id, rec); this.cur = id;
    replay(card, 'in');
    card.addEventListener('animationend', (e) => { if (e.target === card && e.animationName === 'cerIn') settle(card); });
    this._sfx('whoosh');
    if (kind !== 'normal' && this.C.petals) setTimeout(() => this._petals(front, 14), 250);
    // the reason types out (quotes around it), then the role pops in
    const text = String(o.text ?? '');
    const quoted = rec.fullText = o.censored ? text : `“${text}”`;
    const overflow = fitMsg(msg, quoted);
    // a long reason types a little longer (still well under the time it takes to read it out)
    const typeSec = Number(o.typeSec) || 2.4, secs = quoted.length > 80 ? Math.max(typeSec, Math.min(4.5, quoted.length * 0.028)) : typeSec;
    let follow = null;
    if (overflow) follow = setInterval(() => { msg.scrollTop = msg.scrollHeight; }, 60);
    return wait(380).then(() => (rec.gone ? false : typeInto(msg, quoted, { holder: rec, key: 'msg', maxSec: secs })))
      .then((ok) => { if (follow) { clearInterval(follow); msg.scrollTop = msg.scrollHeight; } if (!rec.gone) { roleEl.classList.add('on'); this._sfx('pop'); } return ok; });
  }
  /** show the whole reason now (e.g. the line is long) */
  finishTyping(id) { const c = this.cards.get(String(id ?? this.cur)); if (!c || c.gone) return; fitMsg(c.msg, c.fullText); typeFinish(c.msg, c.fullText, { holder: c, key: 'msg' }); c.msg.scrollTop = c.msg.scrollHeight; c.roleEl.classList.add('on'); }

  _petals(host, n) {
    n = Math.round(n * this.fx);
    for (let i = 0; i < n; i++) {
      const p = iconEl('petal', 'cer-petal');
      const x = 80 + Math.random() * 760, y = 40 + Math.random() * 120;
      p.style.cssText = `--x:${x}px;--y:${y}px;--dx:${(Math.random() - 0.5) * 500}px;--dy:${180 + Math.random() * 260}px;--r:${(Math.random() - 0.5) * 720}deg;--d:${1.1 + Math.random() * 0.8}s`;
      host.appendChild(p);
      setTimeout(() => p.remove(), 2200);
    }
  }

  // ── STAMP ─────────────────────────────────────────────────────────────────────────────────────────────────────────
  /**
   * Slam a rubber stamp across the card. kind: 'approved'|'denied'|'jailed'|'ko'|'nuked'|'vip'|'bailed'|'mass'.
   * Dispatches window 'itt:kick' {strength} at the moment of impact. Resolves after the slam (~0.45 s).
   */
  stamp(id, kind = 'approved', { text = null, sub = null } = {}) {
    const c = this.cards.get(String(id));
    const host = c ? c.shake : this._batchEl?.querySelector('.cer-shake') || this._batchEl;
    if (!host) return Promise.resolve(false);
    const S = STAMPS[kind] || STAMPS.approved;
    host.querySelectorAll('.cer-stamp, .cer-splat').forEach((e) => e.remove());
    const splat = h('div', 'cer-splat'); splat.innerHTML = splatSvg(S.col, hash(String(id) + kind));
    const st = h('div', 'cer-stamp'); st.style.color = S.col;
    const s = h('span', 's', text || S.txt);
    const subTxt = sub ?? S.sub;
    if (subTxt) s.appendChild(h('small', '', subTxt));
    st.appendChild(s);
    host.append(splat, st);
    replay(st, 'slam');
    if (c) c.stamped = kind;
    return wait(180).then(() => {
      splat.classList.add('on');
      replay(host.classList.contains('cer-shake') ? host : (c ? c.shake : host), 'kick');
      this._sfx('stamp');
      this._kick(S.kick);
      // dust puffs
      const n = Math.round(8 * this.fx);
      for (let i = 0; i < n; i++) {
        const d = h('div', 'cer-dust'); const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
        d.style.setProperty('--dx', (Math.cos(a) * (240 + Math.random() * 140)).toFixed(0) + 'px');
        d.style.setProperty('--dy', (Math.sin(a) * (110 + Math.random() * 60)).toFixed(0) + 'px');
        host.appendChild(d); setTimeout(() => d.remove(), 700);
      }
      return wait(260);
    }).then(() => true);
  }

  // ── zoom moves (ask #10) ──────────────────────────────────────────────────────────────────────────────────────────
  _focus(id, target) {
    const c = this.cards.get(String(id ?? this.cur));
    if (!c || c.gone) return null;
    let rect = null;
    if (target === 'none' || this.C.focusZoom === false) {
      c.zoom.style.transform = '';
    } else {
      const part = target === 'avatar' ? c.av : c.msg;
      // origin = the part's centre inside the card (layout coordinates, unaffected by transforms)
      const o = offsetIn(part, c.el);
      const w = c.el.offsetWidth, cx = c.el.offsetLeft + w / 2;
      let ox = o.x + part.offsetWidth / 2, tx = 0;
      const oy = o.y + part.offsetHeight / 2;
      // the message: the whole card grows about its own centre and slides to the middle of the stage (never off an
      // edge); the avatar: it grows about the photo, so the face fills the frame (the far side of the card may run off)
      const k = target === 'avatar' ? 1.32 : Math.min(1.16, 1068 / w);
      if (target !== 'avatar') { ox = w / 2; tx = 540 - cx; }
      c.zoom.style.transformOrigin = `${ox.toFixed(0)}px ${oy.toFixed(0)}px`;
      // push the zoomed card a little down into the frame so it never climbs into TikTok's top bar
      c.zoom.style.transform = `translate(${tx.toFixed(0)}px, ${target === 'avatar' ? 70 : 40}px) scale(${k.toFixed(3)})`;
    }
    setTimeout(() => {
      rect = target === 'none' ? null : stageRect(target === 'avatar' ? c.av : c.msg);
      try { window.dispatchEvent(new CustomEvent('itt:focus', { detail: { target, id: c.id, rect } })); } catch { /* ignore */ }
    }, 0);
    return c;
  }
  focusMessage(id) { this._focus(id, 'message'); }
  focusAvatar(id) { this._focus(id, 'avatar'); }
  unfocus(id) { this._focus(id, 'none'); }

  // ── outcomes ─────────────────────────────────────────────────────────────────────────────────────────────────────
  /**
   * ACCEPTED: the card flips into a TOWN PASSPORT (big real avatar, role, citizen No., holographic shine), moves to
   * the middle of the screen big for a moment, then flies into the Citizens counter. Resolves when it is gone.
   * @param o { id, name?, avatarUrl?, role?, citizenNo?, hold? (s), vip? }
   */
  async passport(o = {}) {
    const c = this.cards.get(String(o.id));
    if (!c || c.gone) return false;
    c.leaving = true;
    this.unfocus(c.id);
    const b = c.back; b.textContent = '';
    const hd = h('div', 'pp-hd'); hd.appendChild(iconEl(o.vip || c.kind === 'vip' ? 'star' : 'house')); hd.append(o.vip || c.kind === 'vip' ? 'VIP TOWN PASSPORT' : 'TOWN PASSPORT');
    const bd = h('div', 'pp-bd');
    const av = avatarEl(o.avatarUrl ?? c.avatarUrl, o.name ?? c.name);
    const t = h('div', 'pp-t');
    t.append(h('div', 'pp-l', 'CITIZEN'), h('div', 'pp-name', at(o.name ?? c.name, 18)), h('div', 'pp-l', 'TOWN ROLE'), h('div', 'pp-role', o.role || c.role),
      h('div', 'pp-l', 'CITIZEN No.'), h('div', 'pp-no', '#' + String(o.citizenNo ?? c.no).padStart(4, '0')));
    bd.append(av, t);
    b.append(hd, bd, h('div', 'pp-stamp', o.vip || c.kind === 'vip' ? 'VIP' : 'ACCEPTED'), h('div', 'holo'));
    c.shake.querySelectorAll('.cer-stamp, .cer-splat').forEach((e) => { e.style.transition = 'opacity .25s'; e.style.opacity = '0'; setTimeout(() => e.remove(), 300); });
    c.el.classList.add('flipped');
    this._sfx('chime');
    await wait(650);
    if (c.gone) return false;
    // big and centred for a moment
    const top = c.el.offsetTop, hgt = c.el.offsetHeight;
    const dx = 540 - (c.el.offsetLeft + c.el.offsetWidth / 2);
    await animateTo(c.el, `translate(${dx.toFixed(0)}px, ${(900 - top - hgt / 2).toFixed(0)}px) scale(1.1)`, 1, 600, 'cubic-bezier(.3,1.4,.5,1)');
    this._sfx('fanfare');
    if (this.C.petals) this._petals(c.front.parentElement, 10);
    await wait((Number(o.hold) || Number(this.C.passportHold) || 1.4) * 1000);
    if (c.gone) return false;
    await this._flyTo(c.el, this.counterTarget);
    this._remove(c);
    return true;
  }
  /** fly an element into a target element's rect (or up and away when there is none) */
  async _flyTo(el, target) {
    settle(el);
    const r = stageRect(el);
    let dx = 0, dy = -900, k = 0.2;
    if (target && target.isConnected) {
      const tr = stageRect(target);
      dx = tr.x + tr.w / 2 - (r.x + r.w / 2); dy = tr.y + tr.h / 2 - (r.y + r.h / 2);
      k = Math.max(0.06, Math.min(0.3, tr.h / r.h));
    }
    // r is the element's current on-screen rect, so add to the transform it already has
    const cur = el.style.transform && el.style.transform !== 'none' ? el.style.transform : '';
    this._sfx('whoosh');
    await animateTo(el, `translate(${dx.toFixed(0)}px, ${dy.toFixed(0)}px) ${cur} scale(${k})`, 0, 750);
    if (target && target.isConnected) { target.classList.remove('hit'); void target.offsetWidth; target.classList.add('hit'); this._sfx('ding'); }
  }
  /** DENIED: the card crumples and flies off in the launch direction */
  async denied(o = {}) {
    const c = this.cards.get(String(o.id ?? o)); if (!c || c.gone) return false;
    c.leaving = true; this.unfocus(c.id);
    replay(c.el, 'crumple');
    this._sfx('whoosh');
    await wait(980); this._remove(c); return true;
  }
  /** JAIL: barred MUGSHOT (height chart, number plate, bars slam down), then it slides away (to the In-jail counter if set) */
  async jailed(o = {}) {
    const c = this.cards.get(String(o.id ?? o)); if (!c || c.gone) return false;
    c.leaving = true; this.unfocus(c.id);
    c.el.classList.add('mug');
    await wait(200); this._sfx('thud'); this._kick(0.6);
    await wait(Number(o.hold) * 1000 || 1500);
    if (c.gone) return false;
    if (this.jailTarget) await this._flyTo(c.el, this.jailTarget);
    else await animateTo(c.el, 'translateX(-120%) rotate(-6deg)', 0, 600);
    this._remove(c); return true;
  }
  /** K.O.: the card goes grey, a halo appears over the photo and a little ghost floats up; "REST IN PIXELS" */
  async ko(o = {}) {
    const c = this.cards.get(String(o.id ?? o)); if (!c || c.gone) return false;
    c.leaving = true; this.unfocus(c.id);
    c.el.classList.add('koed');
    if (c.stamped !== 'ko') this.stamp(c.id, 'ko');
    await wait(Number(o.hold) * 1000 || 2300);
    if (c.gone) return false;
    await animateTo(c.el, 'translateY(-50px) scale(.92)', 0, 700, 'ease-in');
    this._remove(c); return true;
  }
  /** BAILED OUT (a Rosa from someone in jail): stamp, then it flies to the Citizens counter like a passport */
  async bailed(o = {}) {
    const c = this.cards.get(String(o.id ?? o)); if (!c || c.gone) return false;
    if (c.stamped !== 'bailed') await this.stamp(c.id, 'bailed');
    await wait(900);
    return this.passport({ ...o, id: c.id });
  }

  /**
   * MASS APPROVAL (a nuke / galaxy accepts the whole line at once): one sheet of mini cards + ONE big stamp, then it
   * flies into the Citizens counter. list: [{ name, avatarUrl }]. Resolves when done.
   */
  async batch(list = [], { kind = 'mass', title = 'MASS APPROVAL', max = 12 } = {}) {
    for (const c of this.cards.values()) if (!c.gone && !c.leaving) this._leave(c, 'out');
    this._batchEl?.remove();
    this._batchBusy = true;
    const el = this._batchEl = h('div', 'cer-batch');
    const shake = h('div', 'cer-shake'); shake.style.position = 'relative';
    const hd = h('div', 'cer-hd'); hd.appendChild(iconEl('house'));
    const t = h('div', 't'); t.append('IN THIS TOWN '); t.appendChild(h('i', '', '·')); t.append(' ' + title);
    hd.append(t, h('div', 'no', `${list.length} PEOPLE`));
    const grid = h('div', 'grid');
    const shown = list.slice(0, list.length > max ? max - 1 : max);
    shown.forEach((p, i) => {
      const m = h('div', 'cer-mini'); m.style.animationDelay = (0.15 + i * 0.05) + 's';
      m.append(avatarEl(p.avatarUrl, p.name), h('b', '', at(p.name, 11)));
      grid.appendChild(m);
    });
    if (list.length > shown.length) {
      const m = h('div', 'cer-mini more'); m.style.animationDelay = (0.15 + shown.length * 0.05) + 's';
      const a = h('div', 'itt-av'); a.appendChild(h('span', 'itt-av-i', '+' + (list.length - shown.length)));
      m.append(a, h('b', '', 'more'));
      grid.appendChild(m);
    }
    shake.append(hd, grid); el.appendChild(shake);
    this.root.insertBefore(el, this.cap);
    replay(el, 'in');
    await wait(520);
    settle(el);
    await wait(shown.length * 50);
    await this.stamp('__batch', kind);
    await wait(1100);
    await this._flyTo(el, this.counterTarget);
    el.remove(); if (this._batchEl === el) this._batchEl = null;
    this._batchBusy = false;
    return true;
  }

  _leave(c, cls = 'out') {
    if (!c || c.gone) return;
    c.leaving = true;
    c.el.classList.remove('in'); replay(c.el, cls);
    setTimeout(() => this._remove(c), 380);
  }
  _remove(c) {
    if (!c || c.gone) return;
    c.gone = true; c.__tok = {};
    c.el.remove();
    if (this.cards.get(c.id) === c) this.cards.delete(c.id);
    if (this.cur === c.id) this.cur = null;
  }
  /** take a card down now (quick fade). No id = every card. */
  clear(id) {
    if (id === undefined || id === null) { for (const c of [...this.cards.values()]) this._leave(c); return; }
    this._leave(this.cards.get(String(id)));
  }

  // ── CAPTIONS ─────────────────────────────────────────────────────────────────────────────────────────────────────
  /**
   * Big karaoke subtitles (lower middle) with a coloured name pill: one speaker at a time.
   * @param o { who: 'viewer'|'gus'|'guest', name, avatarUrl?, text, duration? (s, default = the narrator's estimate),
   *            hold? (s the last page stays after the last word; default 1.2, 0 = until the next say/clearSay),
   *            censored?, rosa?, tag? (small label in the pill, e.g. 'GATEKEEPER') }
   *            follow? (true: the caption FOLLOWS THE REAL AUDIO — nothing shows until .begin(durationSec, leadSec)
   *            is called from the voice's start event; .at(fraction) moves the highlight to a word boundary;
   *            .finish() when the audio ends. If begin never comes within followWait s (default 12) it starts on its own.)
   * @returns Promise (resolves when the last word is shown + hold) with .finish() to reveal everything now
   *          (call it when the voice ends early), and .begin / .at for follow mode.
   */
  say(o = {}) {
    const tok = ++this._capTok;
    const cap = this.cap, pill = this.capPill, txt = this.capText, meas = this.capMeasure;
    const who = o.who === 'gus' || o.who === 'guest' ? o.who : 'viewer';
    // the viewer's comment is already in their speech bubble (the entry card): no second copy as a caption at the
    // bottom (ceremony.viewerCaption, default false — the streamer). It is still READ OUT; this only keeps the same
    // timing contract (begin / at / finish, resolves when the voice ends + hold) with nothing drawn.
    if (who === 'viewer' && this.C.viewerCaption !== true) return this._silentSay(o, tok);
    const follow = !!o.follow;
    // follow mode: the pill and the words appear together WITH THE VOICE (begin()), not before
    cap.className = `cer-cap${follow ? '' : ' show'} ${who}${o.rosa ? ' rosa' : ''}${o.censored ? ' censored' : ''}`;
    // the pill: avatar (viewer) or a badge, + the name (the previous speaker's words go at once)
    txt.textContent = '';
    pill.textContent = '';
    if (who === 'viewer') pill.appendChild(avatarEl(o.avatarUrl, o.name));
    else pill.appendChild(iconEl(who === 'gus' ? 'star' : 'heart', 'badge')).style.cssText = 'width:56px;height:56px;margin-left:6px';
    pill.appendChild(h('b', '', who === 'viewer' ? at(o.name, 18) : cut(o.name || (who === 'gus' ? 'Gus' : 'Cousin'), 20)));
    // the small word next to the name ('GATEKEEPER' / 'GUEST' / 'ROSA') only with ceremony.speakerTags (simple: off)
    const tag = o.tag ?? (this.C.speakerTags !== true ? '' : who === 'gus' ? 'GATEKEEPER' : who === 'guest' ? 'GUEST' : o.rosa ? 'ROSA' : '');
    if (tag) pill.appendChild(h('span', 'tagw', tag));
    replay(pill, 'pop');
    // words → pages of at most 2 lines (measured with the real font and width). The whole page is on screen at once
    // (so a viewer can always read the full sentence); the spoken word is highlighted as the voice reaches it.
    // Long lines are split into EVEN pages (never a lonely last word like "good!" on its own).
    const words = String(o.text ?? '').trim().split(/\s+/).filter(Boolean);
    meas.textContent = '';
    const spans = words.map((w, i) => h('span', 'w', w + (i < words.length - 1 ? ' ' : '')));
    const lineCount = (from, to) => {        // how many lines words[from..to) take at the caption's width
      meas.textContent = '';
      for (let i = from; i < to; i++) meas.appendChild(spans[i]);
      let n = 0, last = null;
      for (let i = from; i < to; i++) { const t = spans[i].offsetTop; if (last === null || t > last + 4) { n++; last = t; } }
      return n;
    };
    const chars = words.map((w) => graphemes(w).length + 1);
    let pages = [];
    // a short line (<= 16 words) that needs 3+ lines at full size shrinks (to 62% at most) so the WHOLE sentence fits on one page (Gus's
    // "In this town, …" answer is always read in one go); anything longer is paged as before
    const baseSize = Number(this.C.captionSize) || 76;
    cap.style.setProperty('--cap-size', baseSize + 'px');
    if (words.length && words.length <= 16 && lineCount(0, words.length) > 2) {
      let fit = false;
      for (const k of [0.84, 0.72, 0.62]) {
        cap.style.setProperty('--cap-size', Math.round(baseSize * k) + 'px');
        if (lineCount(0, words.length) <= 2) { fit = true; break; }
      }
      if (!fit) cap.style.setProperty('--cap-size', baseSize + 'px');
    }
    if (words.length) {
      const total0 = lineCount(0, words.length);
      for (let P = Math.max(1, Math.ceil(total0 / 2)); P <= words.length; P++) {
        // split into P pages of about equal length (by characters), then check each fits in 2 lines
        const sum = chars.reduce((a, b) => a + b, 0), per = sum / P;
        const out = []; let cur = [], acc = 0;
        words.forEach((_, i) => {
          if (cur.length && acc + chars[i] / 2 > per * (out.length + 1) && out.length < P - 1) { out.push(cur); cur = []; }
          cur.push(i); acc += chars[i];
        });
        if (cur.length) out.push(cur);
        if (out.every((pg) => lineCount(pg[0], pg[pg.length - 1] + 1) <= 2)) { pages = out; break; }
      }
      if (!pages.length) pages = words.map((_, i) => [i]);
    }
    meas.textContent = '';
    if (!pages.length) pages.push([]);
    // timing: words get time by length; the whole line takes `duration` (narrator estimate by default)
    const total = Math.max(0.6, Number(o.duration) || (0.6 + String(o.text ?? '').length * 0.062));
    const weights = words.map((w) => graphemes(w).length + 2), sum = weights.reduce((a, b) => a + b, 0) || 1;
    const k = (typeof window !== 'undefined' && window.__uiTimeScale) || 1;
    const showPage = (p) => {
      txt.textContent = '';
      for (const i of pages[p]) { spans[i].classList.add('on'); txt.appendChild(spans[i]); }
    };
    let page = -1, wi = 0, finished = false;
    const timers = [];
    const reveal = (i) => {
      if (tok !== this._capTok) return;
      const p = pages.findIndex((pg) => pg.includes(i));
      if (p !== page) { page = p; showPage(p); }
      spans.forEach((s, j) => s.classList.toggle('now', j === i));
      spans[i].classList.add('on');
    };
    let resolveDone;
    const done = new Promise((r) => { resolveDone = r; });
    const end = () => {
      if (finished) return; finished = true;
      if (tok !== this._capTok) return resolveDone(false);
      spans.forEach((s) => s.classList.remove('now'));
      const hold = o.hold === undefined ? 1.2 : Number(o.hold);
      if (hold > 0) setTimeout(() => resolveDone(true), hold * 1000 * k); else resolveDone(true);
      // a finished line never lingers over the next spectacle (Rosa / VIP headlines): it fades 2.5 s after its hold
      if (hold > 0) setTimeout(() => { if (tok === this._capTok) this.cap.classList.remove('show'); }, (hold + 2.5) * 1000 * k);
    };
    // start fraction of every word (by length): word i is spoken from cum[i] to cum[i + 1] of the line
    const cum = [0]; for (let i = 0; i < words.length; i++) cum.push(cum[i] + weights[i] / sum);
    /** schedule words from..end over `span` seconds, starting `lead` s from now */
    const schedule = (from, span, lead = 0.08) => {
      timers.forEach(clearTimeout); timers.length = 0;
      if (from >= words.length) return;
      const base = cum[from], left = Math.max(1e-6, 1 - base);
      for (let i = from; i < words.length; i++) {
        const at = lead + ((cum[i] - base) / left) * span;
        timers.push(setTimeout(() => { reveal(i); wi = i + 1; if (i === words.length - 1 && !follow) end(); }, at * 1000 * k));
      }
    };
    let begun = !follow, total1 = total, startedAt = 0;
    if (!words.length && !follow) end();
    else if (!follow) schedule(0, total);
    done.begin = (dur, lead = 0) => {
      if (begun || finished || tok !== this._capTok) return;
      begun = true; startedAt = performance.now();
      total1 = Math.max(0.4, Number(dur) || total) - Math.max(0, lead);
      cap.classList.add('show'); replay(pill, 'pop');
      try { const hk = globalThis.__ittAudioHook; if (typeof hk === 'function') hk({ t: Math.round(performance.now()) / 1000, type: 'caption-start', who, text: String(o.text || '').slice(0, 60) }); } catch { /* test hook */ }
      if (!words.length) return;
      schedule(0, total1 * 0.97, Math.max(0.02, lead));
    };
    /** a word boundary from the voice: `frac` = how far through the spoken text it is (0..1) */
    done.at = (frac) => {
      if (finished || tok !== this._capTok || !words.length) return;
      if (!begun) done.begin(total);
      const f = Math.max(0, Math.min(1, Number(frac) || 0));
      let i = 0; while (i + 1 < words.length && cum[i + 1] <= f + 1e-6) i++;
      if (i + 1 < wi) return;                       // never jump backwards
      reveal(i); wi = Math.max(wi, i + 1);
      const el = (performance.now() - startedAt) / 1000;
      schedule(i + 1, Math.max(0.25, (total1 - el) * 0.97), Math.max(0.05, (cum[i + 1] - f) * total1));
    };
    if (follow) timers.push(setTimeout(() => { if (!begun) done.begin(total); }, (Number(o.followWait) || 12) * 1000 * k));
    done.finish = () => {
      if (tok !== this._capTok || finished) return;
      if (!begun) { begun = true; cap.classList.add('show'); }
      try { const hk = globalThis.__ittAudioHook; if (typeof hk === 'function') hk({ t: Math.round(performance.now()) / 1000, type: 'caption-end', who }); } catch { /* test hook */ }
      timers.forEach(clearTimeout);
      if (wi < words.length) { const p = pages.length - 1; page = p; showPage(p); for (const i of pages[p]) spans[i].classList.add('on'); }
      end();
    };
    done.id = tok;
    this._capTimers = timers;
    return done;
  }
  /** say() without a caption on screen (see viewerCaption): same promise / begin / at / finish as a drawn one */
  _silentSay(o, tok) {
    (this._capTimers || []).forEach(clearTimeout);
    this.cap.classList.remove('show');                 // Gus's last line does not linger over the next comment
    const k = (typeof window !== 'undefined' && window.__uiTimeScale) || 1;
    const total = Math.max(0.6, Number(o.duration) || (0.6 + String(o.text ?? '').length * 0.062));
    const hold = o.hold === undefined ? 1.2 : Number(o.hold);
    let finished = false, resolveDone;
    const done = new Promise((r) => { resolveDone = r; });
    const timers = [];
    const end = () => { if (finished) return; finished = true; timers.forEach(clearTimeout); if (hold > 0) setTimeout(() => resolveDone(tok === this._capTok), hold * 1000 * k); else resolveDone(tok === this._capTok); };
    let begun = !o.follow;
    done.begin = (dur) => { if (begun || finished) return; begun = true; if (!o.follow) return; timers.push(setTimeout(end, (Math.max(0.4, Number(dur) || total) + 1.5) * 1000 * k)); };
    done.at = () => { if (!begun) done.begin(total); };
    done.finish = () => end();
    if (!o.follow) timers.push(setTimeout(end, total * 1000 * k));
    else timers.push(setTimeout(() => { if (!begun) done.begin(total); }, (Number(o.followWait) || 12) * 1000 * k));
    done.id = tok;
    this._capTimers = timers;
    return done;
  }
  /** hide the caption (only if it is still the given say() — pass its promise — or always with no argument) */
  clearSay(which) {
    if (which && which.id !== this._capTok) return;
    this._capTok++;
    (this._capTimers || []).forEach(clearTimeout);
    this.cap.classList.remove('show');
  }
}
