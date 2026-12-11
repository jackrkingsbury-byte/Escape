# Season 2 production line

Posting (updated Mon 23 Nov, creator's request: 3–4 a day at popular times): every finished episode is SCHEDULED through
Buffer into the next free slot of 07:30 / 12:30 / 17:30 / 20:00 South African time (4 a day). 2026 timing data: 20:00 SAST is
the strongest single hour (7–9 PM window), 12:00–13:00 lunch peak, 6–9 AM morning window, 14:00–18:00 after school/work.
Only if fewer than 4 posts are still waiting in Buffer (scheduled, not yet sent), use 07:30 / 17:30 / 20:00 (3 a day) until the queue grows.
Check scheduled posts with list_posts and take the first slot after the last one.
`mode: customScheduled`, `schedulingType: automatic`, `isAiGenerated: false`, caption = "Episode N <emoji> <story hook>"
+ exactly 5 hashtags: `#animation #robloxanimation #storytime #huss #funny`. Videos are copied to `videos/` (public raw links).
After a usage limit, the hourly check-in resumes cut-off workflows (resumeFromRunId) and carries on. Production never stops.

Rules from the creator:
- The narrator is always the creator's avatar: cast `me` = `MAIN.me` (black hoodie, knight emblem, headphones).
- Original stories only (borrow the shape of the reference videos, never their plots).
- Background music by vibe: funny / meme / homey / trend = the bouncy reference loop (`party`);
  mysterious / mystical = quiet (`night`, `lofi`, silence at reveals); spooky = `spooky` drone, silence before scares.
- Meme episodes: series shout-outs as quick beats with a boom/scratch + stamped word ("Ah, almost... almost!",
  "Goon Squad", "while they're out partying, by the way", "Top ten respect", new nonsense chants like
  "Saibao! Ela des! Ela sobi! Nubani!"). Never the word "gooning".
- Quality: rich sets, extras, mood lighting, fog/particles, smooth camera moves, screen shake on hits.
- Make every episode STAND OUT: rotate vibes MYSTERY → FUNNY → RANDOM → INTERESTING, a first line nobody can scroll past,
  a twist ending, no repeated premises or reveals (no more "it was a giant eye").

## In production
| Ep | Title | Vibe | Status |
|----|-------|------|--------|
| 12 | Staff Only | unknown / funny | posted Nov 22, reposted Mon 23 Nov 09:30 |
| 13 | Zero Aura | trend / meme | posted Nov 22 |
| 14 | Tape Duty | spooky | scheduled Mon 23 Nov 17:30 |
| 15 | The 3:33 | mysterious | scheduled Mon 23 Nov 20:00 |
| 16 | Don't Whistle | scary sea monster | scheduled Tue 24 Nov 07:30 |
| 17 | Floor Three | mystical | scheduled Tue 24 Nov 12:30 |
| 18 | Pirate Token to the Moon | meme | scheduled Tue 24 Nov 17:30 |
| 19 | Battery 1% | meme trend | scheduled Tue 24 Nov 20:00 |
| 20 | Biscuit (the T-rex) | giants / funny | scheduled Wed 25 Nov 07:30 |
| 21 | The Deep Above | mystical | scheduled Wed 25 Nov 12:30 |
| 22 | Big Love | homey | scheduled Wed 25 Nov 17:30 |
| 23 | Low Moon | spooky | scheduled Wed 25 Nov 20:00 |
| 24 | Word of the Day | meme | scheduled Thu 26 Nov 07:30 |
| 25 | Nugget | giants / funny | scheduled Thu 26 Nov 12:30 |
| 26 | Who Bit the Town? | MYSTERY | rendering → Thu 26 Nov 17:30 |
| 27 | Moving Night | RANDOM | shots building |
| 28 | Out of Colour | INTERESTING | shots building (hoodie washed → thirsty) |

## Backlog (writers' room 1, episodes/concepts/s2_ranked.json)
Sneeze Season (meme) · The Golden Snagglet (trend) ·
Sunrise (homey)

## Writers' room 3 (episodes/concepts/s3_ranked.json — mystery / funny / random / interesting)
Next up in rotation: The Cat Did It (FUNNY, top score) · One Shadow Too Many (MYSTERY) ·
Gerald's Forecast (RANDOM) · Ten Seconds Early (INTERESTING) · The Judges (FUNNY)

## Writers' room 2 (episodes/concepts/s2b_ranked.json)
Next up: The Arrr Pond (meme kraken) · Lost Property (mystical fog) · The Harbour Blinks (scary sea) · Don't Touch the Stars (mystical) · Captain Loudest (pirate meme)

## Later: factual series
Own look (glowing blueprint line-art, the creator's avatar as host), fact-checked with web sources:
true underdog stories (inventors, founders, comebacks) and "what if" science (Moon disappears, Earth stops spinning,
falling into a black hole). No guns/shooters.

## Cinematic one-off: "The Other Me" (cine01)
- Scheduled on Buffer for Fri 27 Nov 2026, 19:00 SAST (moved from 20:00 so it is live as the 19:00-21:00 peak starts) (post 6b09416e658222306cf7ed32), video = videos/cine01_the_other_me_tiktok.mp4 (94 s).
- Hashtags (user dropped #mystery): #animation #robloxanimation #storytime #scary #huss
- Posting-time research (Nov 2026): South Africa peaks 19:00-21:00 SAST on weekdays (Wed/Fri strongest); Buffer's 7.1M-post study ranks Saturday first and evenings 18:00-23:00 local strong, afternoons 12-17 weakest; Sprout Social prefers Tue-Thu 14:00-18:00 local. 20:00 SAST = 18:00 UK = 13:00 US Eastern / 10:00 US Pacific, so it hits SA prime time first (TikTok tests new videos on nearby viewers first), the UK's evening and US daytime. TikTok Studio > Followers tab shows the account's own peak hours: use those once there is enough data.

## v2 standard (from 28 Nov 2026): episodes/STYLE_BIBLE_V2.md
- Built from a frame-by-frame study of 14 reference TikToks (tools/ref_breakdown.py, .claude/workflows/study-refs.js).
- New engine kits (all opt-in; older episodes render pixel-identical): src/lib/look.js (warm post look + subject light),
  src/kits/home.js (family home: hall, kitchen, box room, attic, porch, dusk street), src/kits/props_home.js, family cast
  (Mom, Dad, Pip) + body acting in characters.js/cast.js, v2 camera/HUSS/caption/bubble helpers in direct.js/engine.js,
  HUSS music dip in audio/build_episode.py. Example: src/kits/showcase.js. Build workflow: .claude/workflows/build-v2.js.

| 30 | Five Lanterns | mystery → warm twist (v2) | Buffer post 6b0bfd9ed3271b9fa20e0ed6, Sun 29 Nov 12:30 SAST |
- ep30: 67.9 s, 58 shots, -16 LUFS, video videos/ep30_five_lanterns.mp4. Caption: "Episode 30 🏮 every house lights one
  lantern for every heart inside. ours says 5. there are 4 of us. HUSS! #animation #robloxanimation #storytime #huss #fyp"
| 31 | Two Circles | Fortnite Infinite trend, emotional (v2) | Buffer post 6b159e21b623788d98c2a6e8, shared now Sun 6 Dec ~19:40 SAST |
- ep31: 67.4 s, 59 shots, -16 LUFS, video videos/ep31_two_circles.mp4. Facts: episodes/ep31/factcheck.md (only confirmed
  claims used: Fortnite Infinite's storm can split the map into separate safe zones). Caption: "Episode 31 🌀 the storm split
  in 2… and my little sister is in the other one. HUSS! #fortnite #fortniteinfinite #animation #storytime #huss"
- ep30 result after 6 days: 39,938 views, 11,062 likes, 55 shares, 27.9% engagement, 12.5 s average watch (prev best 1,433 views).
| fn01 | What's Behind the Wall? 4 Theories, Ranked | Fortnite Infinite theory, graphics only | Buffer post 6b15d8ab16ab0e50cab38956, scheduled Mon 7 Dec 19:00 SAST |
- fn01: 57.4 s, all original Three.js graphics (src/fn01), facts in episodes/fn01_wall/factcheck.md, video videos/fn01_whats_behind_the_wall.mp4.
| fn02 | Everything New in Fortnite Infinite in 60 Seconds | Fortnite Infinite countdown, graphics only | Buffer post 6b169fd756674f72f925cc9a, scheduled Tue 8 Dec 12:30 SAST |
- fn02: 55.5 s, src/fn02 (built from the fn01 kit), facts in episodes/fn02_new/factcheck.md, video videos/fn02_everything_new_infinite.mp4.

## Ideas from the creator (not started)
- 8 Dec 2026: "1v1 build fight" boast video. The creator sent a viral reference with two cartoon world leaders in a crate
  build-fight and over-the-top brag slogans ("1 billion trillion…"). Our version: ORIGINAL characters only (no real
  people or politicians), e.g. the town's two loudest neighbours wager on a build fight, with huge boast captions
  ("I have ONE BILLION TRILLION wood"), fast build-off, a silly twist ending. Fits the Fortnite-style graphics kit (src/fn01).
