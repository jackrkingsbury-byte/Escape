// HUD: the always-on layer around the gate, built for a phone screen and a kid's reading speed.
//   • pinned TOP GIFT BAR (just under TikTok's top bar): Rose "+1" and Rosa "SKIP THE LINE" big, the rarer gifts small;
//     a tile pops when that gift is sent (pulseGift)
//   • In line / Citizens / In jail COUNTERS with a number roll, and a simple community GOAL bar ("100 ROSES = TOWN PARTY")
//   • the STATUS line "NOW AT THE GATE: @name" and, when the gate is empty, the big "COMMENT WHY YOU SHOULD ENTER" prompt
//   • ROSE "+1" pops (mention), combos, small THANK-YOU pops and a big thank-you banner for 100+ coins
//   • ROSA: a full-width "@name SKIPPED THE QUEUE!" banner, an "@name is coming in!" banner and the right-side PENDING card
//   • optional side LEGEND (off by default: the streamer has his own coin panel)
// Pure DOM/CSS (transform/opacity), queued and capped. Everything viewer-typed goes in with textContent.
// HONESTY: the HUD only shows what it is told; game.js only feeds it real events in live mode (DEMO badge otherwise).
// Config: cfg.hud (config.js DEFAULTS). README: "HUD: gift bar, counters, Rose/Rosa pops".

import { h, avatarEl, at, cut, wait, replay, injectCss, iconEl, BASE_CSS } from './uikit.js';
import { normGiftName } from './giftroutes.js';

export const DEFAULT_GIFT_BAR = [
  { gift: 'Rose', icon: 'rose', coins: 1, label: '+1', sub: 'MOVE UP 1 SPOT', big: true, min: 1, max: 9 },
  { gift: 'Rosa', icon: 'rosa', coins: 10, label: 'SKIP THE LINE', sub: 'STRAIGHT TO THE GATE', big: true, min: 10, max: 49 },
  { gift: '50 coins', icon: 'vip', coins: 50, label: 'VIP', min: 50, max: 99 },
  { gift: 'Hand Heart', icon: 'handheart', coins: 100, label: 'PARTY', name: 'HAND HEART', min: 100, max: 198 },
  { gift: 'Sunglasses', icon: 'shades', coins: 199, label: 'JAIL BREAK', min: 199, max: 499 },
  { gift: 'Money Gun', icon: 'moneygun', coins: 500, label: 'MONEY RAIN', min: 500, max: 999 },
  { gift: 'Galaxy', icon: 'galaxy', coins: 1000, label: 'NUKE', min: 1000 },
];

const CSS = BASE_CSS + `
#hud2 { position: absolute; inset: 0; pointer-events: none; z-index: 42; --l: 24px; --w: 916px; --ink: #1b1030;
  --title: "ITT Luckiest", "Luckiest Guy", Impact, sans-serif; --body: "ITT Nunito", "Nunito", "Arial Black", sans-serif; }
#hud2 .stroke { -webkit-text-stroke: 7px var(--ink); paint-order: stroke fill; }

/* ── top gift bar ── */
.hg-bar { position: absolute; left: var(--l); width: var(--w); top: var(--top); height: 108px; display: flex; gap: 7px; }
.hg-t .gn { font: 12px/1 var(--title); letter-spacing: .3px; color: #ffe14a; -webkit-text-stroke: 3px var(--ink); paint-order: stroke fill; white-space: nowrap; margin-top: -2px; }
.hg-t.named .itt-ico { width: 42px; height: 42px; }
.hg-t.vip { background: linear-gradient(#ffcf3a, #d98a00); }
.hg-t.handheart { background: linear-gradient(#ff7ab0, #d2246e); }
.hg-t { position: relative; flex: none; width: 80px; height: 108px; box-sizing: border-box; border-radius: 22px; border: 5px solid var(--ink); background: linear-gradient(#3a2a6a, #22163f);
  display: flex; flex-direction: column; align-items: center; justify-content: flex-start; padding-top: 6px; color: #fff; overflow: hidden; box-shadow: 0 6px 0 rgba(0,0,0,.35); }
.hg-t .itt-ico { width: 50px; height: 50px; animation: hgBob 2.4s ease-in-out infinite; }
.hg-t .lb { margin-top: 2px; font: 19px/.95 var(--title); text-align: center; letter-spacing: .3px; padding: 0 3px; -webkit-text-stroke: 4px var(--ink); paint-order: stroke fill; }
.hg-t .cn { position: absolute; top: 3px; right: 3px; min-width: 22px; padding: 3px 5px 0; border-radius: 10px; background: #ffd23f; color: var(--ink); font: 15px/1 var(--title); border: 2px solid var(--ink); }
.hg-t.big { width: 234px; flex-direction: row; align-items: center; gap: 8px; padding: 0 12px 0 8px; justify-content: flex-start; }
.hg-t.big .itt-ico { width: 70px; height: 70px; }
.hg-t.big .col { display: flex; flex-direction: column; min-width: 0; }
.hg-t.big .nm { font: 23px/1 var(--title); padding-top: 3px; letter-spacing: 1px; color: #fff; -webkit-text-stroke: 5px var(--ink); paint-order: stroke fill; white-space: nowrap; }
.hg-t.big .lb { margin: 2px 0 0; padding: 0; text-align: left; font-size: 32px; line-height: .98; color: #ffe14a; -webkit-text-stroke: 6px var(--ink); }
.hg-t.big .lb.huge { font-size: 56px; line-height: .86; padding-top: 4px; }
.hg-t.big .sb { font: 900 16px/1.05 var(--body); color: #fff; opacity: .95; white-space: nowrap; }
.hg-t.big .cn { font-size: 17px; }
.hg-t.rose { background: linear-gradient(#ff4a6b, #c20f37); }
.hg-t.rosa { background: linear-gradient(#ff5cb8, #e0127a); }
.hg-t.big::after { content: ""; position: absolute; top: -20%; bottom: -20%; width: 60px; left: -90px; transform: skewX(-20deg);
  background: linear-gradient(90deg, transparent, rgba(255,255,255,.65), transparent); animation: hgShine 4.2s ease-in-out infinite; }
.hg-t.rosa::after { animation-delay: 2.1s; }
@keyframes hgShine { 0%, 70% { left: -90px; } 100% { left: 330px; } }
@keyframes hgBob { 0%, 100% { transform: translateY(0) rotate(-4deg); } 50% { transform: translateY(-4px) rotate(4deg); } }
.hg-t.hit { animation: hgHit .7s cubic-bezier(.2,1.8,.4,1); z-index: 2; }
@keyframes hgHit { 0% { transform: scale(1); } 25% { transform: scale(1.22) rotate(-3deg); box-shadow: 0 6px 0 rgba(0,0,0,.35), 0 0 0 6px #fff, 0 0 40px #ffe14a; }
  100% { transform: scale(1); } }
.hg-plus { position: absolute; left: 50%; top: 30px; font: 54px/1 var(--title); color: #fff; -webkit-text-stroke: 7px var(--ink); paint-order: stroke fill; z-index: 3;
  animation: hgPlus .9s ease-out forwards; pointer-events: none; white-space: nowrap; }
@keyframes hgPlus { from { transform: translate(-50%, 0) scale(.5); opacity: 1; } to { transform: translate(-50%, 110px) scale(1.2); opacity: 0; } }

/* ── counters + goal ── */
.hc-row { position: absolute; left: var(--l); width: var(--w); top: var(--ctop); height: 58px; display: flex; gap: 8px; align-items: stretch; }
.hc { position: relative; flex: none; display: flex; align-items: center; gap: 6px; padding: 0 12px 0 6px; border-radius: 18px; border: 4px solid var(--ink); background: #fff;
  box-shadow: 0 5px 0 rgba(0,0,0,.3); color: var(--ink); }
.hc .itt-ico { width: 40px; height: 40px; }
.hc .k { font: 15px/1 var(--title); letter-spacing: .8px; color: #6a5a8a; white-space: nowrap; padding-top: 3px; }
.hc .num { position: relative; height: 34px; min-width: 44px; overflow: hidden; font: 34px/36px var(--title); }
.hc .num span { position: absolute; left: 0; top: 0; white-space: nowrap; transition: transform .32s cubic-bezier(.3,1.5,.5,1), opacity .32s; }
.hc .num span.enter { transform: translateY(100%); opacity: 0; }
.hc .num span.leave { transform: translateY(-100%); opacity: 0; }
.hc.line { background: #fff6d6; } .hc.cit { background: #dcffe6; } .hc.jail { background: #e3e8ff; }
.hc.pop { animation: hcPop .45s cubic-bezier(.2,1.8,.4,1); }
.hc.hit { animation: hcHit .6s cubic-bezier(.2,1.8,.4,1); }
@keyframes hcPop { 40% { transform: scale(1.15); } 100% { transform: scale(1); } }
@keyframes hcHit { 30% { transform: scale(1.3); box-shadow: 0 5px 0 rgba(0,0,0,.3), 0 0 0 6px #3dff8a, 0 0 30px #3dff8a; } 100% { transform: scale(1); } }
.hc .delta { position: absolute; right: -6px; top: -26px; font: 30px/1 var(--title); color: #12c46a; -webkit-text-stroke: 5px var(--ink); paint-order: stroke fill; animation: hcDelta 1s ease-out forwards; }
@keyframes hcDelta { from { transform: translateY(10px) scale(.6); opacity: 1; } to { transform: translateY(-30px) scale(1.1); opacity: 0; } }
.hgoal { position: relative; flex: 1; min-width: 0; display: none; flex-direction: column; justify-content: center; padding: 4px 12px 6px; border-radius: 18px; border: 4px solid var(--ink);
  background: linear-gradient(#3a2a6a, #22163f); box-shadow: 0 5px 0 rgba(0,0,0,.3); color: #fff; overflow: hidden; }
.hgoal.on { display: flex; }
.hgoal .gl { display: flex; align-items: center; gap: 6px; font: 18px/1 var(--title); letter-spacing: .5px; white-space: nowrap; padding-top: 2px; -webkit-text-stroke: 4px var(--ink); paint-order: stroke fill; }
.hgoal .gl .itt-ico { width: 22px; height: 22px; }
.hgoal .gl .ct { margin-left: auto; color: #ffe14a; }
.hgoal .tr { margin-top: 4px; height: 16px; border-radius: 9px; background: rgba(255,255,255,.18); border: 2px solid rgba(0,0,0,.5); overflow: hidden; }
.hgoal .fl { height: 100%; width: 0; border-radius: 9px; background: linear-gradient(90deg, #ff2e88, #ff5a5a, #ffd23f); transition: width .8s cubic-bezier(.3,1.2,.5,1);
  background-size: 200% 100%; animation: hgFlow 2s linear infinite; }
@keyframes hgFlow { to { background-position: -200% 0; } }
.hgoal.near { animation: hgNear .5s ease-in-out infinite; }
@keyframes hgNear { 25% { transform: rotate(-1.2deg); } 75% { transform: rotate(1.2deg); } }
.hgoal.done { background: linear-gradient(#ffd23f, #ff9a1f); }

/* ── status line + comment prompt ── */
.hs { position: absolute; left: var(--l); width: var(--w); top: var(--stop); height: 64px; display: flex; align-items: center; gap: 12px; box-sizing: border-box; padding: 0 18px 0 8px;
  border-radius: 34px; border: 5px solid var(--ink); background: var(--ink); color: #fff; box-shadow: 0 6px 0 rgba(0,0,0,.35);
  transform: scaleY(0); transform-origin: 50% 0; transition: transform .3s cubic-bezier(.3,1.6,.5,1); }
.hs.on { transform: none; }
.hs .k { font: 30px/1 var(--title); color: #ffe14a; letter-spacing: 1px; white-space: nowrap; padding-top: 4px; }
.hs .itt-av { width: 50px; height: 50px; border: 3px solid #fff; font-size: 22px; }
.hs .n { font: 40px/1 var(--title); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding-top: 5px; }
.hs .dot { width: 18px; height: 18px; border-radius: 50%; background: #3dff8a; box-shadow: 0 0 14px #3dff8a; flex: none; margin-left: 8px; animation: hsDot 1s ease-in-out infinite; }
@keyframes hsDot { 50% { opacity: .35; } }
.hs.rosa { background: linear-gradient(90deg, #ff2e88, #c2106a); } .hs.rosa .k { color: #fff; }
.hs.vip { background: linear-gradient(90deg, #d99a00, #9a6a00); }
.hp { position: absolute; left: var(--l); width: var(--w); top: var(--ptop); height: var(--ph); box-sizing: border-box; border-radius: 34px; border: 7px solid var(--ink);
  background: linear-gradient(160deg, rgba(47,123,255,.92), rgba(106,60,255,.92)); box-shadow: 0 14px 0 rgba(27,16,48,.45);
  display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; color: #fff; overflow: hidden;
  transform: translateY(-130%); opacity: 0; transition: transform .5s cubic-bezier(.3,1.4,.5,1), opacity .3s; }
.hp.on { transform: none; opacity: 1; }
.hp::before { content: ""; position: absolute; inset: 0; background: repeating-linear-gradient(-45deg, transparent 0 40px, rgba(255,255,255,.07) 40px 80px); animation: hpStripes 3s linear infinite; }
@keyframes hpStripes { to { background-position: 113px 0; } }
.hp .a { position: relative; display: flex; align-items: center; gap: 18px; font: 104px/1 var(--title); color: #ffe14a; -webkit-text-stroke: 12px var(--ink); paint-order: stroke fill; padding-top: 10px; }
.hp .a .bub { position: relative; width: 96px; height: 80px; border-radius: 26px; background: #fff; border: 7px solid var(--ink); margin-top: -12px; animation: hpWig 1.2s ease-in-out infinite; }
.hp .a .bub::after { content: ""; position: absolute; left: 14px; bottom: -22px; border: 12px solid transparent; border-top: 16px solid var(--ink); }
.hp .a .bub i { position: absolute; top: 28px; width: 14px; height: 14px; border-radius: 50%; background: var(--ink); }
.hp .a .bub i:nth-child(1) { left: 14px; } .hp .a .bub i:nth-child(2) { left: 34px; } .hp .a .bub i:nth-child(3) { left: 54px; }
@keyframes hpWig { 50% { transform: rotate(-8deg) scale(1.06); } }
.hp .b { position: relative; font: 58px/1.02 var(--title); -webkit-text-stroke: 10px var(--ink); paint-order: stroke fill; margin-top: 4px; letter-spacing: .5px; }
.hp .c { position: relative; margin-top: 10px; padding: 6px 20px 4px; border-radius: 22px; background: rgba(27,16,48,.75); font: 900 30px/1.1 var(--body); }
.hp .fing { position: absolute; right: 34px; bottom: 16px; font: 74px/1 sans-serif; animation: hpFinger .8s ease-in-out infinite; }
.hp .fing.l { right: auto; left: 34px; animation-delay: .4s; }
@keyframes hpFinger { 50% { transform: translateY(16px); } }

/* ── pops column (Rose +1, small gifts, thank-yous) ── */
.hpops { position: absolute; left: var(--l); top: var(--mtop); width: 600px; display: flex; flex-direction: column; gap: 10px; align-items: flex-start; }
.hpops.bottom { top: auto; bottom: var(--mbot); flex-direction: column-reverse; }
.hpops.right { left: auto; right: var(--r); align-items: flex-end; }
.hm { display: flex; align-items: center; gap: 10px; height: 80px; box-sizing: border-box; padding: 0 10px 0 7px; border-radius: 44px; border: 5px solid var(--ink);
  background: #fff; color: var(--ink); box-shadow: 0 6px 0 rgba(0,0,0,.35); transform: translateX(-130%); max-width: 640px; }
.hm.in { animation: hmIn .45s cubic-bezier(.2,1.6,.4,1) forwards; }
.hm.out { animation: hmOut .3s ease-in forwards; }
@keyframes hmIn { from { transform: translateX(-130%) rotate(-6deg); } to { transform: none; } }
@keyframes hmOut { from { transform: none; opacity: 1; } to { transform: translateX(-60%) scale(.8); opacity: 0; } }
.hm .itt-av { width: 64px; height: 64px; border: 4px solid var(--ink); font-size: 28px; }
.hm .who { font: 38px/1 var(--title); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding-top: 5px; max-width: 330px; }
.hm .what { font: 900 26px/1 var(--body); white-space: nowrap; }
.hm .bdg { display: flex; align-items: center; gap: 2px; padding: 4px 14px 0 6px; height: 62px; box-sizing: border-box; border-radius: 32px; background: linear-gradient(#ff4a6b, #c20f37);
  color: #fff; border: 4px solid var(--ink); font: 52px/1 var(--title); -webkit-text-stroke: 6px var(--ink); paint-order: stroke fill; white-space: nowrap; }
.hm .bdg .itt-ico { width: 48px; height: 48px; margin-top: -4px; }
.hm .bdg.pop { animation: hmBdg .4s cubic-bezier(.2,1.8,.4,1); }
@keyframes hmBdg { from { transform: scale(1.6) rotate(-8deg); } to { transform: scale(1); } }
.hm.rose { background: #fff0f3; }
.hm.thanks { height: 64px; background: #fffbe6; border-width: 4px; }
.hm.thanks .itt-av { width: 48px; height: 48px; font-size: 22px; border-width: 3px; }
.hm.thanks .who { font-size: 28px; max-width: 240px; } .hm.thanks .what { font-size: 24px; }
.hm.thanks .itt-ico.g { width: 40px; height: 40px; }

/* ── big banners (Rosa SKIPPED THE QUEUE / is coming in / big thank-you) ── */
.hb { position: absolute; left: -20px; right: -20px; top: var(--btop); height: 214px; display: flex; align-items: center; gap: 18px; padding: 0 40px 0 50px; box-sizing: border-box;
  background: linear-gradient(90deg, #ff2e88, #ff6ac1 50%, #ff2e88); border-top: 9px solid var(--ink); border-bottom: 9px solid var(--ink);
  box-shadow: 0 16px 0 rgba(0,0,0,.3), 0 0 80px rgba(255,46,136,.7); transform: translateX(-115%) skewX(-12deg); overflow: hidden; z-index: 3; }
.hb::before { content: ""; position: absolute; inset: 0; background: repeating-linear-gradient(-60deg, transparent 0 34px, rgba(255,255,255,.16) 34px 68px); animation: hpStripes 1.2s linear infinite; }
.hb.in { animation: hbIn .42s cubic-bezier(.2,1.4,.4,1) forwards; }
.hb.out { animation: hbOut .32s cubic-bezier(.6,0,.9,.5) forwards; }
@keyframes hbIn { from { transform: translateX(-115%) skewX(-12deg); } 70% { transform: translateX(2%) skewX(-4deg); } to { transform: none; } }
@keyframes hbOut { from { transform: none; } to { transform: translateX(115%) skewX(12deg); } }
.hb .itt-av { position: relative; flex: none; width: 136px; height: 136px; border: 8px solid #fff; box-shadow: 0 0 0 6px var(--ink); font-size: 64px; }
.hb .col { position: relative; flex: 1; min-width: 0; display: flex; flex-direction: column; }
.hb .n { font: 54px/1 var(--title); color: #fff; -webkit-text-stroke: 9px var(--ink); paint-order: stroke fill; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding-top: 8px; }
.hb .x { font: 80px/.95 var(--title); color: #ffe14a; -webkit-text-stroke: 12px var(--ink); paint-order: stroke fill; white-space: nowrap; letter-spacing: 1px; }
.hb .x.sm { font-size: 70px; }
.hb .itt-ico.bigi { position: relative; width: 120px; height: 120px; animation: hgBob 1.2s ease-in-out infinite; filter: drop-shadow(0 6px 0 rgba(0,0,0,.35)); }
.hb.coming { right: auto; width: 700px; height: 176px; border-right: 9px solid var(--ink); border-radius: 0 40px 40px 0; background: linear-gradient(90deg, #ffe14a, #fff3a0 50%, #ffe14a); box-shadow: 0 12px 0 rgba(0,0,0,.3); }
.hb.coming .itt-av { width: 100px; height: 100px; border-width: 6px; font-size: 44px; }
.hb.coming .n { color: #ff2e88; font-size: 50px; padding-top: 8px; }
.hb.coming .x { font-size: 64px; color: #fff; }
.hb.coming .run { position: relative; font: 80px/1 sans-serif; animation: hbRun .3s ease-in-out infinite alternate; }
@keyframes hbRun { from { transform: translateY(-6px) rotate(-6deg); } to { transform: translateY(4px) rotate(6deg); } }
.hb.coming .lines { position: absolute; inset: 0; background: repeating-linear-gradient(0deg, transparent 0 18px, rgba(27,16,48,.12) 18px 22px); }
.hb.gold { background: linear-gradient(90deg, #ffb800, #ffe14a 50%, #ffb800); box-shadow: 0 16px 0 rgba(0,0,0,.3), 0 0 80px rgba(255,210,63,.8); }
.hb.gold .x { color: #fff; }
.hpetal { position: absolute; width: 44px; height: 44px; left: var(--x); top: var(--y); z-index: 4; animation: hPetal var(--d) cubic-bezier(.2,.6,.4,1) forwards; }
@keyframes hPetal { from { transform: translate(0,0) rotate(0) scale(.3); opacity: 1; } 75% { opacity: 1; } to { transform: translate(var(--dx), var(--dy)) rotate(var(--r)) scale(1.1); opacity: 0; } }
.hconf { position: absolute; width: 16px; height: 26px; left: var(--x); top: var(--y); background: var(--c); border-radius: 3px; z-index: 4;
  animation: hConf var(--d) cubic-bezier(.2,.6,.5,1) forwards; }
@keyframes hConf { from { transform: translate(0,0) rotate(0); opacity: 1; } to { transform: translate(var(--dx), var(--dy)) rotate(var(--r)); opacity: 0; } }

/* ── PENDING card (right side, inside the safe area) ── */
.hpd { position: absolute; right: var(--r); top: var(--y); width: 340px; z-index: 6; box-sizing: border-box; padding: 0 0 14px; border-radius: 26px; border: 6px solid var(--ink);
  background: #fff7fb; color: var(--ink); box-shadow: 0 10px 0 rgba(0,0,0,.35), 0 0 40px rgba(255,46,136,.6); overflow: hidden; transform: translateX(140%); }
.hpd.in { animation: hpdIn .45s cubic-bezier(.2,1.5,.4,1) forwards; }
@keyframes hpdIn { to { transform: none; } }
.hpd .hd { display: flex; align-items: center; gap: 10px; padding: 10px 14px 4px; background: linear-gradient(90deg, #ff2e88, #ff6ac1); color: #fff; font: 36px/1 var(--title);
  -webkit-text-stroke: 6px var(--ink); paint-order: stroke fill; border-bottom: 5px solid var(--ink); }
.hpd .hg { width: 34px; height: 40px; margin-top: -6px; animation: hpdHg 1s steps(2) infinite; }
@keyframes hpdHg { 50% { transform: rotate(180deg); } }
.hpd .bd { display: flex; align-items: center; gap: 12px; padding: 12px 14px 0; }
.hpd .itt-av { width: 90px; height: 90px; border: 5px solid var(--ink); font-size: 38px; }
.hpd .n { font: 36px/1 var(--title); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding-top: 4px; }
.hpd .w { font: 900 22px/1.1 var(--body); color: #6a5a8a; }
.hpd .ro { margin: 8px 14px 0; padding: 6px 14px 2px; border-radius: 14px; background: #ffd23f; border: 4px solid var(--ink); font: 32px/1.05 var(--title); text-align: center;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hpd .tk { position: absolute; left: 0; bottom: 0; height: 8px; background: #ff2e88; width: 100%; transform-origin: 0 50%; }
.hpd.in .tk { animation: hpdTk var(--hold) linear forwards; }
@keyframes hpdTk { from { transform: scaleX(1); } to { transform: scaleX(0); } }
.hpd.go { transition: transform .55s cubic-bezier(.55,0,.8,.4), opacity .55s; }

/* ── legend (optional) ── */
.hlg { position: absolute; left: var(--l); top: var(--lgtop); width: 300px; padding: 10px 12px; box-sizing: border-box; border-radius: 22px; border: 5px solid var(--ink);
  background: rgba(27,16,48,.82); color: #fff; display: flex; flex-direction: column; gap: 6px; }
.hlg .r { display: flex; align-items: center; gap: 8px; font: 22px/1 var(--title); padding-top: 3px; white-space: nowrap; }
.hlg .r .itt-ico { width: 34px; height: 34px; }
.hlg .r b { color: #ffe14a; font-weight: normal; } .hlg .r span { overflow: hidden; text-overflow: ellipsis; }
.hlg .r.hit { animation: hgHit .7s cubic-bezier(.2,1.8,.4,1); }
`;

// ── bottom GIFT NOTES (one small line per gift, bottom centre/right, clear of TikTok's comment area) ──────────────
const NOTE_CSS = `
.hn-lane { position: absolute; display: flex; flex-direction: column; gap: 8px; align-items: flex-end; pointer-events: none; }
.hn { display: flex; align-items: center; gap: 8px; max-width: 100%; box-sizing: border-box; height: 54px; padding: 0 18px 0 8px; border-radius: 30px;
  background: rgba(255,255,255,.94); border: 4px solid var(--ink); box-shadow: 0 5px 0 rgba(0,0,0,.28); font: 900 26px/1 var(--body); color: var(--ink);
  transform: translateX(120%); opacity: 0; transition: transform .38s cubic-bezier(.2,1.3,.4,1), opacity .25s; white-space: nowrap; }
.hn.on { transform: none; opacity: 1; }
.hn.off { transform: translateX(120%); opacity: 0; transition: transform .32s ease-in, opacity .3s; }
.hn .itt-av { width: 40px; height: 40px; border: 3px solid var(--ink); font-size: 18px; flex: none; }
.hn .t { overflow: hidden; text-overflow: ellipsis; padding-top: 3px; }
.hn .ct { flex: none; display: inline-block; padding: 3px 10px 0; height: 34px; line-height: 32px; box-sizing: border-box; border-radius: 18px; background: #ff4a6b; color: #fff; }
.hn.rosa { background: #fff0f6; } .hn.rosa .ct { background: #e0368c; }
.hn.vip { background: #fff7d6; } .hn.vip .ct { background: #c8961b; }
.hn .ct.pop { animation: hnPop .35s cubic-bezier(.2,1.8,.4,1); }
@keyframes hnPop { 0% { transform: scale(1); } 45% { transform: scale(1.35); } 100% { transform: scale(1); } }
.hbp-wrap { position: absolute; left: 0; right: 0; display: flex; justify-content: center; perspective: 900px; pointer-events: none; }
.hbp { width: 600px; height: 190px; box-sizing: border-box; border-radius: 22px; border: 5px solid #6b4a00; display: flex; align-items: center; gap: 18px; padding: 0 26px;
  background: linear-gradient(135deg, #fff1a8 0%, #f6c83f 45%, #e3a51c 100%); box-shadow: 0 10px 0 rgba(0,0,0,.3); color: #4a3200;
  transform-origin: 50% 100%; transform: rotateX(-95deg); opacity: 0; transition: transform .55s cubic-bezier(.2,1.4,.4,1), opacity .2s; position: relative; overflow: hidden; }
.hbp.on { transform: rotateX(0deg); opacity: 1; }
.hbp.off { transform: rotateX(90deg); opacity: 0; transition: transform .35s ease-in, opacity .35s; }
.hbp::after { content: ''; position: absolute; top: 0; bottom: 0; width: 120px; left: -160px; background: linear-gradient(90deg, transparent, rgba(255,255,255,.75), transparent); transform: skewX(-20deg); }
.hbp.on::after { animation: hbpShine 1.1s .45s ease-out; }
@keyframes hbpShine { to { left: 680px; } }
.hbp .itt-av { width: 96px; height: 96px; border: 5px solid #6b4a00; font-size: 40px; flex: none; }
.hbp .k { font: 900 24px/1 var(--body); letter-spacing: 3px; opacity: .8; }
.hbp .n { font: 46px/1.05 var(--title); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 400px; padding-top: 4px; }
.hbp .x { font: 900 28px/1 var(--body); margin-top: 6px; }
.hbp .stub { position: absolute; right: 0; top: 0; bottom: 0; width: 70px; border-left: 5px dashed #6b4a00; display: flex; align-items: center; justify-content: center; font-size: 40px; }
.hrc-wrap { position: absolute; left: 0; right: 0; display: flex; justify-content: center; pointer-events: none; z-index: 30; }
.hrc { --pc: #e0368c; display: flex; align-items: center; gap: 16px; padding: 14px 30px 14px 16px; border-radius: 999px; background: #fff0f6; border: 5px solid var(--pc);
  box-shadow: 0 8px 0 rgba(0,0,0,.28); color: #5a0e33; transform: scale(.4); opacity: 0; transition: transform .38s cubic-bezier(.2,1.7,.4,1), opacity .15s; max-width: 900px; }
.hrc.rose { --pc: #d62839; background: #fff1f1; color: #5a0d16; }
.hrc.vip { --pc: #b98000; background: #fff8dc; color: #4a3200; }
.hrc.party { --pc: #ff6a00; background: #fff4ea; color: #5a2600; }
.hrc.gift { --pc: #6a3cff; background: #f4f0ff; color: #24105a; }
.hrc.on { transform: scale(1); opacity: 1; }
.hrc.off { transform: scale(.6) translateY(-40px); opacity: 0; transition: transform .3s ease-in, opacity .3s; }
.hrc .gi { width: 92px; height: 92px; flex: none; object-fit: contain; display: flex; align-items: center; justify-content: center; }
.hrc .gi .itt-ico, .hrc .gi svg { width: 84px; height: 84px; display: block; }
.hrc .itt-av { width: 84px; height: 84px; border: 5px solid var(--pc); font-size: 36px; flex: none; margin-left: -30px; }
.hrc .n { font: 46px/1.05 var(--title); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 560px; }
.hrc .x { font: 900 34px/1 var(--body); color: var(--pc); letter-spacing: 1px; margin-top: 4px; white-space: nowrap; }
.hrc .x.bump { animation: hrcBump .32s cubic-bezier(.2,1.8,.4,1); }
@keyframes hrcBump { 45% { transform: scale(1.16); } }
`;
const NOTE_ICON = { rose: '🌹', rosa: '🌷', vip: '⭐', party: '🎉', jail: '😎' };
const GIFT_EMOJI = { 'tiktok': '🎵', 'heart me': '💗', 'finger heart': '🫰', 'ice cream cone': '🍦', 'gg': '🎮', 'doughnut': '🍩', 'perfume': '🧴',
  'galaxy': '🌌', 'lion': '🦁', 'universe': '🪐', 'money gun': '💸', 'hand hearts': '🫶', 'confetti': '🎊', 'hat and mustache': '🎩' };
/**
 * The text of one bottom gift note. Pure (tested): "🌹 Ava sent a Rose · +1", "🌹 Ava sent a Rose ×5 · +5", "🌷 Ben skipped the line!",
 * "⭐ Cleo is a VIP!", "🎁 Dan sent a Lion ×2". Viewer names are cut to 16 characters.
 * @returns {{ icon: string, text: string, count: string, line: string }}  (line = the whole note as one string)
 */
export function noteText(o = {}) {
  const t = noteParts(o);
  return { ...t, line: `${t.icon} ${t.text}${t.count ? ' · ' + t.count : ''}` };
}
function noteParts(o = {}) {
  const name = cut(String(o.name || 'someone'), 16);
  const n = Math.max(1, Math.floor(Number(o.count) || 1));
  const gift = cut(String(o.gift || 'gift'), 18);
  const kind = o.kind || (normGiftName(gift) === 'rose' ? 'rose' : 'gift');
  const x = n > 1 ? ` ×${n}` : '';
  if (kind === 'rose') return { icon: NOTE_ICON.rose, text: `${name} sent a ${gift}${x}`, count: `+${n}` };
  if (kind === 'rosa') return { icon: NOTE_ICON.rosa, text: `${name} skipped the line!`, count: n > 1 ? `×${n}` : '' };
  if (kind === 'vip') return { icon: NOTE_ICON.vip, text: `${name} is a VIP!`, count: n > 1 ? `×${n}` : '' };
  if (kind === 'party') return { icon: NOTE_ICON.party, text: `${name} started a party!`, count: n > 1 ? `×${n}` : '' };
  return { icon: GIFT_EMOJI[normGiftName(gift).replace(/_/g, ' ')] || GIFT_EMOJI[gift.toLowerCase()] || '🎁', text: `${name} sent a ${gift}`, count: n > 1 ? `×${n}` : '' };
}
/** the second line of the gift pop-up (hud.giftPop): "SENT A ROSE · +1", "SKIPPED THE LINE!", "SENT 3× MONEY GUN!" */
export function popLine(o = {}) {
  if (o.text) return String(o.text).toUpperCase();
  const n = Math.max(1, Math.floor(Number(o.count) || 1));
  const gift = cut(String(o.gift || 'gift'), 18).toUpperCase();
  const kind = o.kind || (normGiftName(gift) === 'rose' ? 'rose' : 'gift');
  const a = /^[AEIOU]/.test(gift) ? 'AN' : 'A';
  if (kind === 'rose') return n > 1 ? `SENT ${n} ${/S$/.test(gift) ? gift : gift + 'S'} · +${n}` : `SENT ${a} ${gift} · +1`;
  if (kind === 'rosa') return n > 1 ? `SKIPPED THE LINE! ×${n}` : 'SKIPPED THE LINE!';
  if (kind === 'vip') return n > 1 ? `VIP ENTRY! ×${n}` : 'VIP ENTRY!';
  if (kind === 'party') return n > 1 ? `STARTED A PARTY! ×${n}` : 'STARTED A PARTY!';
  return n > 1 ? `SENT ${n}× ${gift}!` : `SENT ${a} ${gift}!`;
}

const ICON_FOR = (name = '') => {
  const n = normGiftName(name);
  if (n === 'rose') return 'rose';
  if (n === 'rosa') return 'rosa';
  if (/sunglass/.test(n)) return 'shades';
  if (/money gun/.test(n)) return 'moneygun';
  if (/galaxy|universe|planet/.test(n)) return 'galaxy';
  if (/hand heart/.test(n)) return 'handheart';
  if (/heart/.test(n)) return 'heart';
  if (/^vip|50 coins/.test(n)) return 'vip';
  if (/party|disco/.test(n)) return 'party';
  return 'gift';
};

export class Hud {
  /**
   * @param rootEl the overlay's #ui element
   * @param cfg    full config (uses cfg.hud, cfg.graphics.fxScale)
   * @param sound  audio.js Sound (pop / ding / chime / fanfare / whoosh), optional
   */
  constructor(rootEl, cfg = {}, sound = null) {
    this.cfg = cfg; this.sound = sound;
    const H = this.H = { safeRight: 140, top: 184, countersTop: 300, cardTop: 362, cardHeight: 356, statusTop: 728, mentionCorner: 'top-left', mentionTop: 806, pendingTop: 1000,
      mentionSeconds: 1.5, legend: false, rosaSeconds: 1.6, comingSeconds: 1.25, pendingSeconds: 1.5, bannerTop: 820, ...(cfg.hud || {}) };
    this.fx = Math.max(0.2, Math.min(1, Number(cfg.graphics?.fxScale) || 1));
    injectCss('hud2-css', CSS + NOTE_CSS);
    this.enabled = H.enabled !== false;
    if (this.enabled) document.body.classList.add('hud2');
    const r = this.root = h('div'); r.id = 'hud2';
    const left = 24, sr = Number(H.safeRight) || 140;
    const set = (k, v) => r.style.setProperty(k, v);
    set('--l', left + 'px'); set('--w', (1080 - left - sr) + 'px'); set('--r', (sr + 10) + 'px');
    set('--top', H.top + 'px'); set('--ctop', H.countersTop + 'px'); set('--stop', H.statusTop + 'px');
    set('--ptop', (Number(H.cardTop) || 362) + 'px'); set('--ph', (Number(cfg.ceremony?.cardHeight) || Number(H.cardHeight) || 356) + 'px');
    set('--mtop', H.mentionTop + 'px'); set('--mbot', (1920 - (Number(cfg.overlay?.safeBottom) || 1340) + 12) + 'px');
    set('--btop', H.bannerTop + 'px'); set('--lgtop', H.mentionTop + 'px');
    if (!this.enabled) r.style.display = 'none';
    (rootEl || document.body).appendChild(r);
    // SIMPLE by default: the top gift bar, the counters / goal row and the status line only when switched on
    // (config hud.showGiftBar / showCounters / goal.enabled / showStatus; the elements exist either way)
    this.show = { bar: H.showGiftBar === true, counters: H.showCounters === true, goal: H.goal?.enabled === true, status: H.showStatus === true };

    // gift bar
    this.bar = h('div', 'hg-bar'); r.appendChild(this.bar);
    if (!this.show.bar) this.bar.style.display = 'none';
    this.tiles = [];
    this.giftBar(Array.isArray(H.giftBar) && H.giftBar.length ? H.giftBar : DEFAULT_GIFT_BAR);
    // counters + goal
    const row = h('div', 'hc-row'); r.appendChild(row);
    if (!this.show.counters && !this.show.goal) row.style.display = 'none';
    this.counters = {};
    for (const [key, cls, ico, label] of [['inLine', 'line', 'line', 'IN LINE'], ['citizens', 'cit', 'house', 'CITIZENS'], ['jailed', 'jail', 'jail', 'IN JAIL']]) {
      const c = h('div', 'hc ' + cls);
      const col = h('div'); col.style.cssText = 'display:flex;flex-direction:column;justify-content:center';
      const num = h('div', 'num'); num.appendChild(h('span', '', '0'));
      col.append(h('div', 'k', label), num);
      c.append(iconEl(ico), col);
      row.appendChild(c);
      if (!this.show.counters) c.style.display = 'none';
      this.counters[key] = { el: c, num, val: 0 };
    }
    this.goalEl = h('div', 'hgoal');
    const gl = h('div', 'gl'); this.goalIco = iconEl('rose'); this.goalLbl = h('span', '', ''); this.goalCt = h('span', 'ct', '');
    gl.append(this.goalIco, this.goalLbl, this.goalCt);
    const tr = h('div', 'tr'); this.goalFill = h('div', 'fl'); tr.appendChild(this.goalFill);
    this.goalEl.append(gl, tr); row.appendChild(this.goalEl);
    // status line + comment prompt
    this.status = h('div', 'hs'); r.appendChild(this.status);
    this.prompt = h('div', 'hp');
    const a = h('div', 'a'); const bub = h('div', 'bub'); bub.append(h('i'), h('i'), h('i')); a.append(bub, document.createTextNode(String(H.promptTop || 'COMMENT')));
    this.promptSub = h('div', 'c', H.promptSub || 'Gus reads EVERY comment out loud!');
    this.prompt.append(a, h('div', 'b stroke', H.promptText || 'WHY YOU SHOULD ENTER THE TOWN'), this.promptSub, h('div', 'fing', '👇'), h('div', 'fing l', '👇'));
    r.appendChild(this.prompt);
    // pops column
    this.pops = h('div', 'hpops' + (H.mentionCorner === 'bottom-left' ? ' bottom' : H.mentionCorner === 'top-right' ? ' right' : ''));
    r.appendChild(this.pops);
    this.popQ = []; this.popLive = [];
    // banners (one at a time), pending cards
    this.bannerQ = []; this.bannerBusy = false;
    this.pendLive = [];
    // bottom gift notes: a small lane at ~72 % of the stage height, right of TikTok's comment column
    const N = H.notes === false ? { enabled: false } : { enabled: true, top: 1380, left: 470, seconds: 2, max: 2, ...(typeof H.notes === 'object' ? H.notes : {}) };
    this.notesOn = N.enabled !== false;
    this.N = N;
    this.noteLane = h('div', 'hn-lane');
    this.noteLane.style.top = (Number(N.top) || 1380) + 'px';
    this.noteLane.style.left = (Number(N.left) || 470) + 'px';
    this.noteLane.style.right = (sr + 10) + 'px';
    r.appendChild(this.noteLane);
    this.noteQ = []; this.noteLive = [];
    // the gift pop-up in the middle of the screen (giftPop): one showing, the rest wait
    this.gpQ = []; this._gp = null;
    this.stats = { notes: 0, notesMerged: 0, notesDropped: 0, passes: 0, callouts: 0, popsMerged: 0, popsDropped: 0 };
    // legend
    if (H.legend) this.legend(H.legendRows);
  }

  // ── bottom GIFT NOTES ────────────────────────────────────────────────────────────────────────────────────────────
  /**
   * One small bottom notification per gift: slides in, holds cfg.hud.notes.seconds (2), slides out. Max 2 visible,
   * the rest wait (queue capped at 10: the oldest waiting ones are dropped). The same sender + gift COMBINES in place:
   * the count on the showing (or waiting) note goes up and its hold restarts — a spam is one note, not fifty.
   * o: { name, avatarUrl, gift, kind: 'rose'|'rosa'|'vip'|'gift'|'party', count (this event's count, default 1), set (absolute count) }
   */
  note(o = {}) {
    if (!this.enabled) return;
    const kind = o.kind || (normGiftName(o.gift || '') === 'rose' ? 'rose' : 'gift');
    const key = `${o.name}|${kind}|${kind === 'gift' ? normGiftName(o.gift || '') : ''}`;
    const add = Math.max(1, Math.floor(Number(o.count) || 1));
    const live = this.noteLive.find((x) => x.key === key && !x.leaving);
    const queued = !live && this.noteQ.find((x) => x.key === key);
    const rec = live || queued;
    if (rec) {
      rec.o.count = o.set ? Math.max(rec.o.count, Number(o.set) || 1) : rec.o.count + add;
      this.stats.notesMerged++;
      if (live) {
        this._noteFill(live);
        replay(live.ct, 'pop');
        clearTimeout(live.timer); live.timer = setTimeout(() => this._noteOut(live), this._noteHold() * 1000);
      }
      return;
    }
    this.noteQ.push({ key, kind, o: { ...o, kind, count: o.set ? Number(o.set) || add : add } });
    while (this.noteQ.length > 10) { this.noteQ.shift(); this.stats.notesDropped++; }
    this._notePump();
  }
  _noteHold() { return Math.max(0.8, Number(this.N.seconds) || 2) * (this.noteQ.length >= 3 ? 0.6 : 1); }
  _noteFill(rec) {
    const t = noteText(rec.o);
    rec.txt.textContent = `${t.icon} ${t.text}`;
    rec.ct.textContent = t.count; rec.ct.style.display = t.count ? '' : 'none';
  }
  _notePump() {
    const max = Math.max(1, Math.min(4, Number(this.N.max) || 2));
    while (this.noteQ.length && this.noteLive.filter((x) => !x.leaving).length < max) {
      const p = this.noteQ.shift();
      const el = h('div', `hn ${p.kind}`);
      el.appendChild(avatarEl(p.o.avatarUrl, p.o.name));
      const txt = h('span', 't'); const ct = h('span', 'ct');
      el.append(txt, ct);
      const rec = { ...p, el, txt, ct, leaving: false };
      this._noteFill(rec);
      this.noteLane.appendChild(el);
      requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
      rec.timer = setTimeout(() => this._noteOut(rec), (this._noteHold() + 0.4) * 1000);
      this.noteLive.push(rec);
      this.stats.notes++;
      this._sfx('pop');
    }
  }
  _noteOut(rec) {
    if (rec.leaving) return; rec.leaving = true;
    rec.el.classList.remove('on'); rec.el.classList.add('off');
    setTimeout(() => { rec.el.remove(); this.noteLive = this.noteLive.filter((x) => x !== rec); this._notePump(); }, 360);
  }

  /**
   * Rosa: a GOLD BOARDING PASS flips up above the gate ("@name · BOARDING · FRONT OF THE LINE"), shines, flips away.
   * Resolves when it has gone (~1.6 s, ~1 s when fast). Only ever called for a real Rosa (or the DEMO).
   */
  boardingPass(o = {}) {
    if (!this.enabled) return Promise.resolve(false);
    const top = Number(this.H.passTop) || 1120;
    const wrap = h('div', 'hbp-wrap'); wrap.style.top = top + 'px';
    const el = h('div', 'hbp');
    el.appendChild(avatarEl(o.avatarUrl, o.name));
    const col = h('div'); col.style.cssText = 'display:flex;flex-direction:column;min-width:0';
    col.append(h('div', 'k', 'GOLD BOARDING PASS'), h('div', 'n', at(o.name, 16)), h('div', 'x', 'FRONT OF THE LINE ✈'));
    el.append(col, h('div', 'stub', '🌷'));
    wrap.appendChild(el); this.root.appendChild(wrap);
    this.stats.passes++;
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
    this._sfx('chime');
    const hold = o.fast ? 0.9 : 1.5;
    return wait((0.55 + hold) * 1000).then(() => { el.classList.remove('on'); el.classList.add('off'); return wait(380); }).then(() => { wrap.remove(); return true; });
  }

  /**
   * EVERY GIFT: one small pop-up sign in the MIDDLE of the screen the moment it arrives (gifts.js onGift) — the gift's
   * picture (TikTok's https image, else our icon), the sender's photo, "@name" and what it does ("SENT A ROSE · +1",
   * "SKIPPED THE LINE!", "SENT A MONEY GUN!"). About 2 s, then it goes. It is NOT read out and it never pauses
   * anything: the turn, the voice and the line carry on underneath. The same sender + gift adds to the showing sign
   * (the count goes up, the hold restarts: a streak is one sign); other gifts wait their turn (shorter holds while
   * others wait; max 6 waiting — the oldest are dropped and counted). CSS only: cheap on the laptop.
   * Only ever called for a gift event that really arrived (or the DEMO, which shows its DEMO badge).
   * o: { name, avatarUrl, img, gift, kind: 'rose'|'rosa'|'vip'|'party'|'gift', count (this event's), text? (overrides the line) }
   */
  giftPop(o = {}) {
    if (!this.enabled) return false;
    const kind = o.kind || (normGiftName(o.gift || '') === 'rose' ? 'rose' : 'gift');
    const key = `${o.name}|${kind}|${normGiftName(o.gift || '')}`;
    const add = Math.max(1, Math.floor(Number(o.count) || 1));
    const live = this._gp && !this._gp.leaving && this._gp.key === key ? this._gp : null;
    const rec = live || this.gpQ.find((x) => x.key === key);
    if (rec) {
      rec.o.count += add; this.stats.popsMerged++;
      if (live) {
        this._gpFill(live); replay(live.x, 'bump');
        clearTimeout(live.timer); live.timer = setTimeout(() => this._gpOut(live), this._gpHold() * 1000);
      }
      return true;
    }
    this.gpQ.push({ key, o: { ...o, kind, count: add } });
    while (this.gpQ.length > 6) { this.gpQ.shift(); this.stats.popsDropped++; }
    // someone is waiting now: the sign showing gets the shorter hold (once), so signs never pile up behind it
    const cur = this._gp;
    if (cur && !cur.leaving && !cur.short) { cur.short = true; clearTimeout(cur.timer); cur.timer = setTimeout(() => this._gpOut(cur), this._gpHold() * 1000); }
    this._gpPump();
    return true;
  }
  _gpHold() {
    const base = Math.max(0.8, Number(this.H.popSeconds) || 2);
    return this.gpQ.length ? Math.max(0.9, base * 0.6) : base;
  }
  _gpFill(rec) { rec.x.textContent = popLine(rec.o); }
  _gpPump() {
    if (this._gp || !this.gpQ.length) return;
    const p = this.gpQ.shift();
    const wrap = h('div', 'hrc-wrap'); wrap.style.top = (Number(this.H.calloutTop) || 840) + 'px';
    const el = h('div', `hrc ${p.o.kind}`);
    const gi = h('div', 'gi');
    const ico = p.o.kind === 'rosa' ? 'rosa' : ICON_FOR(p.o.gift || '');
    const src = typeof p.o.img === 'string' && /^https:\/\//i.test(p.o.img) ? p.o.img : '';
    if (src) {
      const im = document.createElement('img'); im.className = 'gi'; im.alt = ''; im.decoding = 'async'; im.referrerPolicy = 'no-referrer';
      im.onerror = () => { im.replaceWith(iconEl(ico)); };
      im.src = src; gi.appendChild(im);
    } else gi.appendChild(iconEl(ico));
    const col = h('div'); col.style.cssText = 'display:flex;flex-direction:column;min-width:0';
    const x = h('div', 'x');
    col.append(h('div', 'n', at(p.o.name, 18)), x);
    el.append(gi, avatarEl(p.o.avatarUrl, p.o.name), col);
    wrap.appendChild(el); this.root.appendChild(wrap);
    const rec = { ...p, wrap, el, x, leaving: false };
    this._gp = rec; this._gpFill(rec);
    this.stats.callouts++;
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
    this._sfx('pop');
    rec.timer = setTimeout(() => this._gpOut(rec), (0.38 + this._gpHold()) * 1000);
  }
  _gpOut(rec) {
    if (rec.leaving) return; rec.leaving = true;
    rec.el.classList.remove('on'); rec.el.classList.add('off');
    setTimeout(() => { rec.wrap.remove(); if (this._gp === rec) this._gp = null; this._gpPump(); }, 320);
  }

  /**
   * Rosa CUT-IN notification (only when hud.giftPop is off — otherwise giftPop already showed every gift, Rosa
   * included): a small pink pill pops up in the MIDDLE of the screen the moment a Rosa arrives —
   * the gift's own picture (TikTok's https image; the 🌷 icon when there is none), the sender's photo,
   * "@name" and "SKIPPED THE LINE!". About 2 s (1.3 s when fast). A new one replaces the one showing. Only ever
   * called for a real Rosa (or the DEMO / host test). CSS only: cheap on the laptop.
   */
  rosaCallout(o = {}) {
    if (!this.enabled || this.H.rosaCallout === false) return Promise.resolve(false);
    if (this._rc) { try { this._rc.remove(); } catch { /* gone */ } this._rc = null; }
    const wrap = h('div', 'hrc-wrap'); wrap.style.top = (Number(this.H.calloutTop) || 840) + 'px';
    const el = h('div', 'hrc');
    const gi = h('div', 'gi');
    const src = typeof o.img === 'string' && /^https:\/\//i.test(o.img) ? o.img : '';
    if (src) {
      const im = document.createElement('img'); im.className = 'gi'; im.alt = ''; im.decoding = 'async'; im.referrerPolicy = 'no-referrer';
      im.onerror = () => { im.replaceWith(iconEl('rosa')); };
      im.src = src; gi.appendChild(im);
    } else gi.appendChild(iconEl('rosa'));
    const col = h('div'); col.style.cssText = 'display:flex;flex-direction:column;min-width:0';
    col.append(h('div', 'n', at(o.name, 18)), h('div', 'x', 'SKIPPED THE LINE!'));
    el.append(gi, avatarEl(o.avatarUrl, o.name), col);
    wrap.appendChild(el); this.root.appendChild(wrap); this._rc = wrap;
    this.stats.callouts++;
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
    const hold = o.fast ? 1.3 : 2.1;
    return wait((0.38 + hold) * 1000).then(() => { el.classList.remove('on'); el.classList.add('off'); return wait(320); })
      .then(() => { wrap.remove(); if (this._rc === wrap) this._rc = null; return true; });
  }

  update() { /* CSS-driven; kept for the shared contract */ }
  _sfx(n) { try { this.sound?.[n]?.(); } catch { /* optional */ } }
  /** the counter elements (Ceremony.setCounterTarget(hud.counterEl('citizens'))) */
  counterEl(key = 'citizens') { return this.show.counters ? this.counters[key]?.el || null : null; }

  // ── gift bar ─────────────────────────────────────────────────────────────────────────────────────────────────────
  /** (re)build the pinned gift bar. items: [{ gift, icon?, coins?, label, sub?, big?, min?, max? }] (Rose + Rosa first, big) */
  giftBar(items = DEFAULT_GIFT_BAR) {
    this.bar.textContent = ''; this.tiles = [];
    for (const it of items) {
      if (!it || !it.gift) continue;
      const big = !!it.big, ico = it.icon || ICON_FOR(it.gift);
      const t = h('div', `hg-t ${big ? 'big' : ''} ${ico}`);
      t.appendChild(iconEl(ico));
      const coins = Number(it.coins);
      if (big) {
        const col = h('div', 'col');
        col.append(h('div', 'nm', cut(it.gift, 12).toUpperCase()));
        const lb = h('div', 'lb' + (String(it.label).length <= 3 ? ' huge' : ''), it.label || '');
        col.appendChild(lb);
        if (it.sub && String(it.label).length <= 3) col.appendChild(h('div', 'sb', it.sub));
        t.appendChild(col);
      } else {
        if (it.name) { t.classList.add('named'); t.appendChild(h('div', 'gn', cut(String(it.name), 12).toUpperCase())); }
        t.appendChild(h('div', 'lb', it.label || cut(it.gift, 10)));
      }
      if (coins > 0) t.appendChild(h('div', 'cn', coins >= 1000 ? (coins / 1000) + 'K' : String(coins)));
      this.bar.appendChild(t);
      this.tiles.push({ it, el: t, key: normGiftName(it.gift) });
    }
  }
  /** a gift was sent: its tile pops (+ a little "+1"/"+N" floater). Unknown names fall back to the coin range. */
  pulseGift(giftName, coins = 0, count = 1) {
    const n = normGiftName(giftName);
    let t = this.tiles.find((x) => x.key === n) || this.tiles.find((x) => n && (x.key === n.replace(/s$/, '') || x.key + 's' === n));
    if (!t && coins > 0) t = this.tiles.find((x) => coins >= (x.it.min ?? Infinity) && coins <= (x.it.max ?? Infinity));
    if (!t) return false;
    replay(t.el, 'hit');
    const p = h('div', 'hg-plus', count > 1 ? `x${count}` : t.it.label === '+1' ? '+1' : '!');
    t.el.appendChild(p); setTimeout(() => p.remove(), 950);
    return true;
  }

  // ── counters ─────────────────────────────────────────────────────────────────────────────────────────────────────
  setCounts({ inLine, citizens, jailed } = {}) {
    for (const [k, v] of Object.entries({ inLine, citizens, jailed })) {
      if (v === undefined || v === null) continue;
      const c = this.counters[k]; const nv = Math.max(0, Math.round(Number(v) || 0));
      if (!c || nv === c.val) continue;
      const old = c.num.querySelector('span:not(.leave)');
      const s = h('span', 'enter', String(nv));
      c.num.appendChild(s); void s.offsetWidth; s.classList.remove('enter');
      if (old) { old.classList.add('leave'); setTimeout(() => old.remove(), 360); }
      c.num.style.minWidth = Math.max(44, String(nv).length * 26) + 'px';
      replay(c.el, 'pop');
      if (nv > c.val && k !== 'inLine') { const d = h('div', 'delta', '+' + (nv - c.val)); c.el.appendChild(d); setTimeout(() => d.remove(), 1000); }
      c.val = nv;
    }
  }

  // ── community goal ───────────────────────────────────────────────────────────────────────────────────────────────
  /** goal({ label: '100 ROSES = TOWN PARTY', coins, target, icon? }); goal(null) hides it. Completion bursts confetti. */
  goal(g) {
    if (!g) { this.goalEl.classList.remove('on'); return; }
    const target = Math.max(1, Number(g.target) || 100), coins = Math.max(0, Number(g.coins) || 0);
    this.goalEl.classList.add('on');
    if (g.icon && g.icon !== this._goalIcoName) { this.goalIco.replaceWith(this.goalIco = iconEl(g.icon)); this._goalIcoName = g.icon; }
    this.goalLbl.textContent = g.label || 'TOWN GOAL';
    this.goalCt.textContent = `${Math.min(coins, target)}/${target}`;
    const f = Math.min(1, coins / target);
    this.goalFill.style.width = (f * 100).toFixed(1) + '%';
    this.goalEl.classList.toggle('near', f >= 0.85 && f < 1);
    const done = f >= 1;
    if (done && !this._goalDone) { this.goalEl.classList.add('done'); this._confetti(this.goalEl.parentElement, 30, 700, 40); this._sfx('fanfare'); }
    if (!done) this.goalEl.classList.remove('done');
    this._goalDone = done;
  }

  // ── status + prompt ──────────────────────────────────────────────────────────────────────────────────────────────
  /** who is at the gate: { name, avatarUrl, kind?: 'rosa'|'vip' } → "NOW AT THE GATE: @name"; null → the comment prompt */
  gate(p) {
    if (!p) { this.status.classList.remove('on'); this.commentPrompt(true); return; }
    this.commentPrompt(false);
    if (!this.show.status) { this.status.classList.remove('on'); return; }
    const s = this.status; s.textContent = '';
    s.className = 'hs on' + (p.kind === 'rosa' ? ' rosa' : p.kind === 'vip' ? ' vip' : '');
    s.append(h('div', 'dot'), h('div', 'k', p.kind === 'rosa' ? 'ROSA · NOW AT THE GATE:' : p.label || 'NOW AT THE GATE:'), avatarEl(p.avatarUrl, p.name), h('div', 'n', at(p.name, 20)));
  }
  /** a free-text status line ("THE GATE IS PAUSED", "MASS APPROVAL!"); '' hides it */
  statusText(text, kind = '') {
    const s = this.status;
    if (!text || !this.show.status) { s.classList.remove('on'); return; }
    s.textContent = ''; s.className = 'hs on ' + kind; s.append(h('div', 'dot'), h('div', 'k', text));
  }
  /** the big animated "COMMENT WHY YOU SHOULD ENTER THE TOWN 👇" (shown while the gate is empty) */
  commentPrompt(show = true, { sub = null } = {}) {
    if (sub !== null) this.promptSub.textContent = sub;
    this.prompt.classList.toggle('on', !!show);
  }

  // ── pops column: Rose +1, small gifts, combos, thank-yous ────────────────────────────────────────────────────────
  /**
   * The quick "@name +1 🌹" pop (Rose) or "@name sent GG" for other small gifts. ~1.5 s, queued, max 3 on screen.
   * @param o { name, avatarUrl, gift='Rose', icon?, text? (default "+1" for Rose, "sent <gift>" otherwise), count? }
   */
  mention(o = {}) {
    if (this.notesOn) return;                // the bottom note (onGift → note) is the one notification per gift
    const gift = o.gift || 'Rose';
    const rose = normGiftName(gift) === 'rose';
    this._pop({ kind: rose ? 'rose' : 'gift', key: `${o.name}|${normGiftName(gift)}`, o: { ...o, gift }, dur: Number(this.H.mentionSeconds) || 1.5 });
  }
  /** a streak counter on the sender's pop ("x12!"), growing; starts a pop if none is showing */
  combo({ name, avatarUrl, count = 2, gift = 'Rose' } = {}) {
    if (this.notesOn) return this.note({ name, avatarUrl, gift, set: count });
    const key = `${name}|${normGiftName(gift)}`;
    const live = this.popLive.find((p) => p.key === key && !p.leaving);
    if (live) {
      live.badgeTxt.textContent = `x${count}`; replay(live.badge, 'pop');
      live.badge.style.fontSize = Math.min(72, 52 + Math.log2(Math.max(1, count)) * 4) + 'px';
      clearTimeout(live.timer); live.timer = setTimeout(() => this._popOut(live), (Number(this.H.mentionSeconds) || 1.5) * 1000);
      return;
    }
    this.mention({ name, avatarUrl, gift, count });
  }
  /** small thank-you pop (1-99 coins) or a big gold banner with confetti (100+). Never more than 2 small ones visible. */
  thanks(o = {}) {
    if (this.notesOn) return Promise.resolve(true);    // the bottom note already said it
    const coins = Number(o.coins) || 0;
    if (coins >= 100 && this.H.bigThanks === true) return this._banner('thanks', o);
    this._pop({ kind: 'thanks', key: `t|${o.name}|${normGiftName(o.gift)}`, o, dur: 2.2 });
    return Promise.resolve(true);
  }
  _pop(p) {
    const same = this.popQ.find((x) => x.key === p.key);
    if (same) { same.o = { ...same.o, ...p.o }; return; }
    const live = this.popLive.find((x) => x.key === p.key && !x.leaving);
    if (live && p.o.count) { this.combo(p.o); return; }
    this.popQ.push(p);
    while (this.popQ.length > 8) this.popQ.shift();      // never pile up: the oldest waiting pops are dropped
    this._popPump();
  }
  _popPump() {
    while (this.popQ.length) {
      const visible = this.popLive.filter((x) => !x.leaving);
      const thanksVisible = visible.filter((x) => x.kind === 'thanks').length;
      const i = this.popQ.findIndex((x) => x.kind !== 'thanks' || thanksVisible < 2);
      if (visible.length >= 3 || i < 0) return;
      const p = this.popQ.splice(i, 1)[0];
      this._popShow(p);
    }
  }
  _popShow(p) {
    const o = p.o;
    const el = h('div', `hm ${p.kind}`);
    el.appendChild(avatarEl(o.avatarUrl, o.name));
    const col = h('div'); col.style.cssText = 'display:flex;flex-direction:column;gap:2px;min-width:0';
    col.appendChild(h('div', 'who', at(o.name, 16)));
    const badge = h('div', 'bdg'); const badgeTxt = h('span');
    if (p.kind === 'thanks') {
      col.appendChild(h('div', 'what', `THANK YOU for the ${cut(o.gift || 'gift', 16)}${(o.count || 1) > 1 ? ' x' + o.count : ''}!`));
      el.append(col, iconEl(ICON_FOR(o.gift), 'g'));
    } else if (p.kind === 'rose') {
      badge.append(iconEl('rose'), badgeTxt); badgeTxt.textContent = o.text || ((o.count || 1) > 1 ? `x${o.count}` : '+1');
      el.append(col, badge);
      col.appendChild(h('div', 'what', o.sub || 'moves up 1 spot!'));
    } else {
      col.appendChild(h('div', 'what', o.text || `sent ${cut(o.gift, 18)}!`));
      badge.style.background = 'linear-gradient(#8a5cff, #5a2fd0)';
      badge.append(iconEl(o.icon || ICON_FOR(o.gift)), badgeTxt); badgeTxt.textContent = (o.count || 1) > 1 ? `x${o.count}` : '';
      el.append(col, badge);
    }
    this.pops.appendChild(el);
    replay(el, 'in');
    const rec = { ...p, el, badge, badgeTxt, leaving: false };
    rec.timer = setTimeout(() => this._popOut(rec), p.dur * 1000);
    this.popLive.push(rec);
    this._sfx('pop');
  }
  _popOut(rec) {
    if (rec.leaving) return; rec.leaving = true;
    replay(rec.el, 'out');
    setTimeout(() => { rec.el.remove(); this.popLive = this.popLive.filter((x) => x !== rec); this._popPump(); }, 320);
  }

  // ── ROSA: SKIPPED THE QUEUE + is coming in! + PENDING card ───────────────────────────────────────────────────────
  /** full-width pink banner "@name / SKIPPED THE QUEUE!" with a petal burst. Queued; resolves when it has left. */
  skipQueue(o = {}) {
    if (this.notesOn) return this.boardingPass(o);
    if (this.H.rosaBanner === true) return this._banner('rosa', o);
    // simple: the same one short pop as every gift ("@name sent a Rosa · SKIPS THE LINE!")
    this._pop({ kind: 'gift', key: `${o.name}|rosa-skip`, o: { ...o, gift: o.gift || 'Rosa', icon: 'rosa', text: `${cut(o.gift || 'Rosa', 12)} · SKIPS THE LINE!` }, dur: Number(this.H.mentionSeconds) || 1.5 });
    return wait(900).then(() => true);
  }
  /** "@name IS COMING IN!" banner (the arrival). Resolves when it has left. */
  comingIn(o = {}) { return this.H.comingIn === true ? this._banner('coming', o) : Promise.resolve(false); }
  /** Rosa in one call: SKIPPED THE QUEUE, then is coming in! */
  async rosa(o = {}) { const a = this.skipQueue(o); const b = this.comingIn(o); await a; return b; }

  _banner(kind, o) {
    return new Promise((resolve) => {
      this.bannerQ.push({ kind, o, resolve });
      while (this.bannerQ.length > 6) { const x = this.bannerQ.splice(1, 1)[0]; x.resolve(false); }   // drop stale (keeps arrival order)
      this._bannerPump();
    });
  }
  async _bannerPump() {
    if (this.bannerBusy) return;
    const b = this.bannerQ.shift(); if (!b) return;
    this.bannerBusy = true;
    const { kind, o } = b;
    const el = h('div', 'hb' + (kind === 'coming' ? ' coming' : kind === 'thanks' ? ' gold' : ''));
    if (kind === 'coming') el.style.top = ((Number(this.H.bannerTop) || 820) + 210) + 'px';
    if (kind === 'coming') el.appendChild(h('div', 'lines'));
    el.appendChild(avatarEl(o.avatarUrl, o.name));
    const col = h('div', 'col');
    if (kind === 'rosa') {
      col.append(h('div', 'n', `${at(o.name, 16)} sent a ${cut(o.gift || 'Rosa', 12)}`), h('div', 'x', 'SKIPPED THE QUEUE!'));
      el.append(col, iconEl('rosa', 'bigi'));
    } else if (kind === 'coming') {
      col.append(h('div', 'n', at(o.name, 16)), h('div', 'x', 'IS COMING IN!'));
      el.append(col, h('div', 'run', '🏃'));
    } else {
      const big = (Number(o.coins) || 0) >= 1000;
      col.append(h('div', 'n', `THANK YOU ${at(o.name, 14)}!`), h('div', 'x sm', `${(o.count || 1) > 1 ? o.count + '× ' : ''}${cut(o.gift || 'GIFT', 14).toUpperCase()}${big ? ' 🤯' : ''}`));
      el.append(col, iconEl(ICON_FOR(o.gift), 'bigi'));
    }
    this.root.appendChild(el);
    replay(el, 'in');
    this._sfx(kind === 'coming' ? 'whoosh' : 'fanfare');
    const busy = this.bannerQ.length;
    const base = kind === 'rosa' ? Number(this.H.rosaSeconds) || 1.6 : kind === 'coming' ? Number(this.H.comingSeconds) || 1.25 : 2.4;
    const dur = busy >= 2 ? base * 0.6 : busy === 1 ? base * 0.8 : base;    // many Rosas: keep the line moving
    if (kind === 'rosa') setTimeout(() => this._petals(el, 18), 200);
    if (kind === 'thanks') setTimeout(() => this._confetti(el, 26, 540, 110), 200);
    await wait(dur * 1000);
    replay(el, 'out');
    await wait(330);
    el.remove();
    this.bannerBusy = false;
    b.resolve(true);
    this._bannerPump();
  }
  _petals(host, n) {
    n = Math.round(n * this.fx);
    for (let i = 0; i < n; i++) {
      const p = iconEl('petal', 'hpetal');
      p.style.cssText = `--x:${80 + Math.random() * 900}px;--y:${40 + Math.random() * 120}px;--dx:${(Math.random() - 0.5) * 700}px;--dy:${(Math.random() - 0.3) * 400}px;--r:${(Math.random() - 0.5) * 900}deg;--d:${0.9 + Math.random() * 0.7}s`;
      host.appendChild(p); setTimeout(() => p.remove(), 1700);
    }
  }
  _confetti(host, n, x0 = 540, y0 = 100) {
    n = Math.round(n * this.fx);
    const cols = ['#ff2e88', '#ffd23f', '#3dff8a', '#2f9bff', '#ff7a2f', '#8a5cff'];
    for (let i = 0; i < n; i++) {
      const c = h('div', 'hconf');
      c.style.cssText = `--x:${x0 - 30 + Math.random() * 60}px;--y:${y0}px;--c:${cols[i % cols.length]};--dx:${(Math.random() - 0.5) * 900}px;--dy:${(Math.random() - 0.6) * 500}px;--r:${(Math.random() - 0.5) * 1080}deg;--d:${0.9 + Math.random() * 0.8}s`;
      host.appendChild(c); setTimeout(() => c.remove(), 1800);
    }
  }

  /**
   * Right-side "PENDING… @name wants to become a <role>" card (Rosa): slides in, holds ~1.5 s with a ticking bar,
   * then flies toward the line. Several stack (max 3 on screen, the rest wait). Resolves when it is gone.
   */
  pending(o = {}) {
    return new Promise((resolve) => {
      const go = () => {
        if (this.pendLive.length >= 3) return setTimeout(go, 250);
        const slot = [0, 1, 2].find((i) => !this.pendLive.some((p) => p.slot === i));
        const el = h('div', 'hpd');
        el.style.setProperty('--y', ((Number(this.H.pendingTop) || 1000) + slot * 48) + 'px');   // several stack like a deck
        const hold = (Number(o.hold) || Number(this.H.pendingSeconds) || 1.5);
        el.style.setProperty('--hold', hold + 's');
        const hd = h('div', 'hd'); const hg = h('div', 'hg'); hg.textContent = '⏳'; hg.style.font = '34px/1 sans-serif';
        hd.append(hg, document.createTextNode('PENDING…'));
        const bd = h('div', 'bd'); const col = h('div'); col.style.cssText = 'min-width:0;display:flex;flex-direction:column;gap:4px';
        col.append(h('div', 'n', at(o.name, 12)), h('div', 'w', o.gift ? `sent a ${cut(o.gift, 12)} · wants to become a` : 'wants to become a'));
        bd.append(avatarEl(o.avatarUrl, o.name), col);
        el.append(hd, bd, h('div', 'ro', o.role || 'Citizen'), h('div', 'tk'));
        this.root.appendChild(el);
        replay(el, 'in');
        const rec = { el, slot }; this.pendLive.push(rec);
        this._sfx('pop');
        wait(hold * 1000 + 450).then(() => {
          el.classList.remove('in'); el.style.transform = 'none'; void el.offsetWidth;
          el.classList.add('go'); el.style.transform = 'translate(-380px, 360px) scale(.25) rotate(-20deg)'; el.style.opacity = '0';
          this._sfx('whoosh');
          return wait(580);
        }).then(() => { el.remove(); this.pendLive = this.pendLive.filter((x) => x !== rec); resolve(true); });
      };
      go();
    });
  }

  // ── optional legend (ask #10 — off by default; the streamer has his own coin panel) ───────────────────────────────
  /** rows: [{ effect, label, gifts: 'Rosa' | ['Perfume', 'Doughnut'], icon? }] (default: built from the gift bar) */
  legend(rows) {
    this.legendEl?.remove(); this.legendEl = null;
    if (!this.H.legend) return;
    const list = Array.isArray(rows) && rows.length ? rows : this.tiles.map((t) => ({ effect: t.it.label, label: t.it.label, gifts: t.it.gift, icon: t.it.icon }));
    const el = this.legendEl = h('div', 'hlg'); this.legendRows = [];
    for (const r of list) {
      const row = h('div', 'r'); const g = [].concat(r.gifts || []).join('/');
      row.append(iconEl(r.icon || ICON_FOR(g)), h('b', '', String(r.label || r.effect || '').toUpperCase()), h('span', '', '— ' + cut(g, 18)));
      el.appendChild(row); this.legendRows.push({ effect: r.effect, el: row });
    }
    this.root.appendChild(el);
    if (this.H.mentionCorner !== 'bottom-left') this.pops.classList.add('bottom');
  }
  pulseLegend(effect) { const r = this.legendRows?.find((x) => x.effect === effect); if (r) replay(r.el, 'hit'); }

  // dropped from the LEAN build (README "Ideas for later"): kept as no-ops so callers never break
  topGifters() {}
  cheatSheet() {}
}
