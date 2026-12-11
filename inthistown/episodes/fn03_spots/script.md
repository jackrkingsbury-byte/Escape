# fn03 "Ranking All 14 New Spots in Fortnite Infinite" — a tier list

**Series:** @alexlivealert tier list. Vertical 1080x1920, about 61 s, 202 spoken words plus 4 HUSS hits.
**Topic:** the 14 named locations of Barrier Bay, the map of Fortnite Infinite: Season 1, ranked S to D. The ranking is the channel's opinion. The reason given for each spot is a checked fact.
**Written:** 7 December 2026, against `episodes/fn03_spots/factcheck.md` (C1 to C19), which builds on `episodes/ep31/factcheck.md`, `episodes/fn01_wall/factcheck.md` and `episodes/fn02_new/factcheck.md`.
**Footage:** none. Every frame is our own Three.js graphics. No Fortnite characters, skins, logos, map art or UI.

---

## 1. How to read this script

- **VO** is the exact text for the TTS narrator. Mixed case, digits for numbers, no all-caps words. Do not change the wording of a line without re-checking the fact-check.
- **Red** is the one caption word drawn in red (#ff2d2d) for that sentence. Captions are one bold word at a time, uppercase, hard swap on each word.
- **Chip** is the status pill in the top-left corner. FACT (green) is on while the narrator says what is at a spot. MY RANKING (violet) is on while the narrator gives a tier or a guess. The "MY RANKING · n/14" tab sits next to the chip for the whole video, so the word "ranking" never leaves the screen.
- **Screen** is what the 3D builder makes for that line: camera, map, pin, prop, card, plate.
- **Spot beat** and **tier beat** are the 2 repeating patterns. They are defined once in 2.7. A line marked "Spot beat 5/14" follows that pattern, and its Screen text lists only what is special about that spot.
- **Times** are estimates at about 3.75 words per second. The real times come from the audio timeline. Anchor every visual to its line id (L01 to L27, H1 to H3) and its markers (`lNN_pin`, `lNN_reason`, `lNN_slam`), not to the seconds.

### The ranking (opinion, C19)

| Tier | Spots, in the order they are revealed |
|---|---|
| D | Ruins Reef, Ripe Retreat. Hungry Heights joins them at the very end |
| C | Signal Summit, Burdies |
| B | Bluebell Bluffs, Flaming Fields, Slurp Station |
| A | Biters Bay, Weeping Waters, Wallside Watch, Peely's Point |
| S | Rifted Relics, Pitcher's Pit |

The video climbs from D to S, so the board fills from the bottom up. The 14th spot, Hungry Heights, is held back as the "last pick". It rises toward S and then drops into D. That is the controversial pick.

---

## 2. What to build

Put the new code in `src/fn03/`. Import from `src/fn01/` and `src/fn02/`. Do not edit either.

### 2.1 Reused from fn01 as it is (by name)

- **The set:** `sets.js` set `barrier`, built by `world.js` `buildWorld()`: terrain, sea, trees, the 3 toy towns (`W.towns`), Wallside Watch (`W.watch`), the wall in its clean variant (`W.wall`, with `setLights`), the land beyond with its fog and drifting "?" glyphs (`W.beyond`, `W.fog`), and the moods through `W.setMood(m)`: 0 day, 1 cold dusk. Use fn02's adapted copy (`src/fn02/world.js`): it is the same diorama plus a flat main street in the south-east town, and fn02's props are built for it.
- **Kit (`kit.js`):** `SHOT`, `tm`, `span`, `since`, `project`, `label3D`, `cam`, `camPath`, `frame`, `tremble`, `tiltShift`, `huss`, `renderFrame` with the COOL look, and `whipIn` from `direct.js`.
- **Camera frames:** `FRAMES.lowWatch` (the base for `wallStage`, 2.8).
- **HUD (`hud.js`):** `chip`, `tab` (with new text), `title` (with new text), `label` and `label3D` (pin labels), `banner`, `stamp`, `note`, `commentIcon`, `glitch`, `SAFE`, `COL`.
- **Props (`props.js`):** `makeCutout` with the kinds `guard` (the chess-rook guard: this is every boss in the video, always in the same dark slate with a plain white shield), `person` and `personSweat` (the blank pictogram); `makeParticles`; `dustRing`.
- **HUSS:** `huss()` with the real HUSS sample, the yellow "HUSS!" stamp, the punch-in and 0.3 s of slow motion.
- **Captions:** preset `v2`.

### 2.2 Reused from fn02 as it is (by name)

- **`objects.js`:** `makePins14` and `PIN_SPOTS` (the base for `spotPins`, 2.5), `makeChest`, `makeVaultDoor`, `makeTower`, `makePlayerDots`, `makeBlaster('long')`.
- **`hud.js`:** `tagPill` (plain, tick and grey), `subLine`, `flash`, `CX` (the content column centre, x 495), and the slam motion of `slab` (down in 0.30 s) for the name card.
- **`kit.js`:** `matchDots`, `rayPoint`, and `FRAMES.impactWide` (the base for `tableWide`, 2.8).

### 2.3 fn01 and fn02 pieces that stay switched off

- fn01: the wall's crack and falling section, the eye, the dark mass, the beam, the cage, the bracket, the cross-section, the "NEW?" tiles, the theory cards and the meter.
- fn02: the comet, the countdown slab and 9 pips, the storm split, the hammer and seal dome, the locker, the infinity 8, the vault room.
- Both story states (`state()` and `world()`) are keyed to their own markers. fn03 needs its own (2.8).
- Nothing is ever shown beyond the wall except fog and "?" glyphs. No vault door ever opens in this video: vaults only open when an Infinite lands, and no Infinite lands here.

### 2.4 New HUD pieces

**Tier board (`tierBoard`).** 5 rows, S at the top, D at the bottom, inside the content column x 40 to 950.
- Each row: a label block 110 px wide on the left with the tier letter in Luckiest Guy, dark ink, on the tier colour. To its right a dark panel (`COL.panel`) with a thin border in the tier colour, holding up to 4 cards.
- Tier colours (all already in the kit's palette): S #ff5a5a, A #ff9f1a, B #ffe14a, C #3ddc84, D #5ec8ff.
- 3 sizes, and it can move between them in 0.3 s:
  - **HOOK:** rows 100 px tall, y 490 to 1014. Used in L01, L02 and the last 6 frames.
  - **RUN:** rows 84 px tall, y 232 to 676. Cards are small tiles (150 by 72): icon only. Used from H1 to L25.
  - **FINAL:** rows 150 px tall, y 232 to 1006. Cards are 186 by 138: icon on top, the name under it in white Nunito Black, 2 lines, 26 px. Used in L26 and L27. This is the frame viewers pause on, so every name must be readable.
- A row can "light" (full colour, label block scales to 1.3 and settles) while the other 4 dim to 40%.

**Spot card (`spotCard`).** One card per spot, 4 looks:
- *back:* dark, with a "?" (HOOK board and the last 6 frames).
- *name card:* 700 by 104, centred on x 495, y 700 to 804. Icon on the left, the name in white Nunito Black 58 px. Slams in from above in 0.2 s.
- *tile:* 150 by 72, icon only, with a 6 px bar of its tier colour along the bottom.
- *full:* the FINAL card.
- The *slam*: the name card shrinks to a tile, arcs up into the next free slot of the lit row and lands. The row bumps 8 px, the label block flashes white for 2 frames, a small dust puff.

**14 icons.** Our own flat silhouettes, one accent colour each, drawn as new `SIL` kinds so the same drawing serves the card (2D) and the stand-up cut-out on the map (3D).

| Spot | Icon (ours, generic) | Accent |
|---|---|---|
| Ruins Reef | a broken stone arch standing in a ring of water | turquoise |
| Ripe Retreat | a plain shed with one small crate | green |
| Signal Summit | a satellite dish on a snowy peak | white |
| Burdies | a fuel pump. No sign, no logo | orange |
| Bluebell Bluffs | a bell-shaped flower on a stem | blue |
| Flaming Fields | a chili pepper with a small flame at its tip | red |
| Slurp Station | a barrel with a drop on it | sky blue |
| Biters Bay | 2 rows of zig-zag teeth, open | grey |
| Weeping Waters | an oval face, 2 closed-eye lines, one tear | blue |
| Wallside Watch | a small house in front of a tall slab | amber |
| Peely's Point | a plain banana. No face, no arms, no legs | yellow |
| Rifted Relics | 2 broken columns and a chest | violet |
| Pitcher's Pit | a baseball diamond seen from above, 4 bases | tan |
| Hungry Heights | 3 tall box buildings with lit windows | red |

**Reason plate (`reasonPlate`).** A dark rounded plate under the captions, centred on x 495, y 1290 to 1390. A green strip and a green tick on its left edge, then the reason in white Nunito Black 44 px, one line (shrink the type to fit). It pops in on `lNN_reason` and drops away 0.15 s after the slam. A small grey `subLine` can sit under it at y 1420.

**Chip and tab.** A new chip, "MY RANKING", violet #b47cff. The tab next to the chip reads "MY RANKING · 0/14" and ticks up on every slam.

**Last-pick tile.** A small red tile with a "?" (62 px tall) parked at the right end of the chip row, its right edge at x 950. It sits there from H1 to L22 as an open question. It pulses on L13 and L19.

**Map note.** A small grey pill, "OUR OWN MAP · PINS ARE NOT REAL POSITIONS", centred at y 1500. On from L03 to the end of L05.

**Final footer.** One grey line, 22 px, at y 1012 to 1034: "my ranking · facts checked 7 Dec 2026 · our own map, not the game's".

### 2.5 New 3D props (all our own generic shapes)

| Prop | What it is | Used in |
|---|---|---|
| `spotPins` | 14 map pins built like fn02's `makePins14`, but the head can show 4 things: a grey "?", a red "?" (the last pick), the spot's icon, or a tier letter on the tier colour. `set(i, k, face)` | H1 to the end |
| `spotIcons` | the 14 icons as stand-up cut-outs (`makeCutout` with the new `SIL` kinds), 3 to 6 units tall, popping up beside their pin | every spot beat |
| `sharkJaw` | a chunky grey metal shark head, about 7 units long, made of 2 wedge blocks with zig-zag teeth, on 4 short legs. `set({ open })`: 0 shut, 1 wide open. Ours is grey and blocky on purpose. Do not copy the in-game shark's colours or shape | L14, L15, H2 |
| `dish` | a satellite dish: a shallow bowl on a short mast, with one small red light. 3 copies, slowly turning | L07 |
| `riftSwirl` | a flat ring of blue-violet light with a spiral inside, 4 units across, floating 5 units up. `set({ k })` opens it | L08 |
| `flowerField` | about 300 instanced dots on short stems that sway. Blue for Bluebell Bluffs, red for the chili rows | L10, L11 |
| `silo` | a plain cylinder with a cone roof. The chili cut-out stands on top | L11 |
| `bomb` | a round black cut-out with a short fuse, and a star-burst puff | L12 |
| `pool` | a small glowing blue disc on the ground | L16 |
| `plusBits` | green "+" signs that float up and fade (`makeParticles` with a plus texture) | L16 |
| `scopeRing` | 2D: a thin circle with 4 ticks. Whatever is inside it is tinted orange | L18 |
| `ballDiamond` | a flat ground decal: a tan diamond with 4 white bases and a small mound | L21 |
| `skyline` | 5 tall box buildings with lit windows, 8 to 14 units tall, that rise out of the south-east toy town | L22 to L25 |

### 2.6 Where the 14 pins stand on our diorama

Our map is fn01's own design. Each pin stands in the rough region that 2 guides give for that spot (fact-check, section 3), on terrain of ours that suits it. These are our coordinates, not the game's, and the note in 2.4 says so on screen. Check each point with `heightAt` in `dev.js` and nudge it onto dry land.

| # | Spot | Where on our diorama | x, z |
|---|---|---|---|
| 1 | Ruins Reef | the west shallows | -42, 6 |
| 2 | Ripe Retreat | northern farmland, below the snowy ridge | -4, -38 |
| 3 | Signal Summit | on the northern snowy ridge | 10, -58 |
| 4 | Burdies | at the foot of the wall, south of Wallside Watch | 42, 26 |
| 5 | Bluebell Bluffs | the south coast | -12, 54 |
| 6 | Flaming Fields | the western farmland | -26, 12 |
| 7 | Slurp Station | north-east, close to the wall | 38, -34 |
| 8 | Biters Bay | the north-west shore | -41, -32 |
| 9 | Weeping Waters | north-east, west of pin 7 | 20, -30 |
| 10 | Wallside Watch | `MAP.WATCH` | 44.5, 6 |
| 11 | Peely's Point | the north-west toy town | -24, -24 |
| 12 | Rifted Relics | east of the middle | 22, 2 |
| 13 | Pitcher's Pit | the south-east | 26, 40 |
| 14 | Hungry Heights | the south-east toy town with the main street, our biggest town | 6, 30 |

### 2.7 The 2 repeating beats

**Tier beat** (lines "D tier.", "C tier.", "B tier.", "A tier.", "S tier."). About 0.7 s.
- Camera: `tableWide`.
- The named row lights. The other rows dim.
- Sound: one low drum hit, pitched one step higher for each tier.

**Spot beat** (one per spot). About 2.4 to 3.2 s. 3 markers:
1. `lNN_pin`, on the first word. A 0.18 s whip (`whipIn`) to `stageCam` on that spot's pin. The pin's "?" head flips to the spot's icon. The stand-up icon pops up beside the pin in 0.25 s. The name card slams into y 700 to 804.
2. `lNN_reason`, on the red word. The reason plate pops in with its green tick. The spot's prop does its one action (listed in the line).
3. `lNN_slam`. The card leaves the stage 0.30 s before the line ends and lands in its row exactly as the last word ends. The pin's head turns into the tier letter on the tier colour. The tab ticks up. The plate drops away.
- The pin, the stand-up icon and the prop must sit in the stage zone, y 810 to 1030, between the board and the caption band.
- Sound: whoosh on the whip, a pop for the icon, a wooden thunk for the slam.

### 2.8 New camera frames and story state

- `tableWide`: a high three-quarter view from the south-west, like fn02's `impactWide` but lower in the frame, so the whole diorama sits between y 700 and y 1560 and the board has clean sky and fog behind it.
- `stageCam(spot, u)`: position = pin + (-13, 15, 24), looking at pin + (0, 2.2, 0), fov 36, with a slow 6% push-in over the line (u). Tune it so the pin's base projects to about (495, 1005).
- `sharkHero`: lower and closer than `stageCam`, from the sea side, so the open jaws face the camera and the chests inside are visible.
- `wallStage`: fn01's `lowWatch`, raised and pulled back so Wallside Watch sits in the stage zone and the wall climbs up behind the board.
- `townStage`: `stageCam` on pin 14, 20% wider, so the `skyline` towers and the streets fit.
- **Story state:** day (mood 0) from frame 0 to L21. Cold dusk (mood 1) slides in over L22 and holds to the end of L25. Day again from L26, in 0.4 s, so the last frame matches frame 0. Wall lamps on. Every pin starts hidden, lands at H1 and keeps its last face.

### 2.9 Rules for every graphic

- People are the blank `person` pictogram only. Every boss is the `guard` cut-out. No character from the game is drawn or imitated: not the bosses, not the helpers, not the banana. No boss or helper is named on screen or in the narration.
- The location names, "Infinite Ruins", "Wally's Repairs" and "Fortnite Infinite" are plain text in our own fonts. No logo. No Burdies sign.
- No health bars, hotbars, minimaps, crosshairs, map icons or anything else that copies the game's screen.
- Our diorama is not Epic's map. Do not redraw the coastline, lake or towns to look like it.
- Captions: Nunito Black, white with a thin dark outline, centred at 58 to 60% of frame height. Keep the band from 54 to 66% (y 1037 to 1267) clear of HUD. Keep the bottom 18% (below y 1574) and the right 12% (right of x 950) free for TikTok's own buttons and text.

### 2.10 The HUSS sting

- The real HUSS sample, never a TTS word. It is not in the narration text.
- 3 sting moments, 4 hits in total: H1 (1 hit), H2 (1 hit), H3 (2 hits).

---

## 3. The script, line by line

### HOOK (0.0 to 5.0 s)

**L01 · 0.0 to 2.4 s**
- VO: "My ranking of all 14 new Fortnite Infinite spots."
- Red: 14
- Chip: MY RANKING
- Screen: Frame 0 is the tier board, caught 2 frames after it has slammed down. `tableWide`, day. Top of the frame, y 232 to 470: the title "ALL 14 NEW SPOTS, RANKED" in huge yellow Luckiest Guy on 2 lines, and under it "FORTNITE INFINITE" in white Nunito Black. Under the title the board in its HOOK size, already holding 13 face-down cards: 2 in S, 4 in A, 3 in B, 2 in C, 2 in D. The board is squashed 4%, a line of dust kicks out along its bottom edge, and the cards hang 10 px above their slots, falling back. The 14th card, twice the size of the others, floats tilted in front of the right half of the board with its edges glowing red. Its back shows a big "?" and the words "LAST PICK". Below the board the diorama lies empty: no pins yet. So with the sound off, frame 0 already says "tier list, 14 spots, one mystery". Over the line, on the word "14", the 13 cards hop in a wave from left to right and the row letters pulse from S down to D. The camera pushes in 6%.
- Sound: a heavy slam on frame 0, then a rising riser.

**L02 · 2.5 to 4.4 s**
- VO: "My last pick will make you mad."
- Red: MAD
- Chip: MY RANKING
- Screen: Same shot. The LAST PICK card swings to the middle of the stage zone and shakes harder on every word. Red light leaks from cracks in its back. The 13 cards on the board lean away from it. On "mad" it spins once and is still face-down.
- Sound: a rattle that gets faster, the riser climbs.

**H1 · 4.5 to 5.0 s · HUSS (1 hit)**
- Screen: All 13 cards blast off the board and dive into the diorama. Each one lands as a grey "?" pin with a small `dustRing`, in a wave from north to south. The LAST PICK card dives last and lands as a red "?" pin on the biggest toy town. Punch-in. Yellow "HUSS!" stamp. 0.3 s slow motion. The title drops away. The empty board shrinks up to its RUN size. A small red "?" tile parks at the right end of the chip row and the tab appears: "MY RANKING · 0/14".
- Sound: the HUSS sample, 14 quick pin pops, the riser cuts.

### D TIER (5.1 to 10.8 s)

**L03 · 5.1 to 5.8 s**
- VO: "D tier."
- Red: none
- Chip: MY RANKING
- Screen: Tier beat. Row D lights blue. The map note fades in at y 1500: "OUR OWN MAP · PINS ARE NOT REAL POSITIONS". It stays to the end of L05.
- Sound: low drum hit.

**L04 · 5.9 to 9.1 s**
- VO: "Ruins Reef is a lagoon with the fewest chests on the map."
- Red: FEWEST
- Chip: FACT
- Screen: Spot beat 1/14, pin 1 in the west shallows. Name card: "RUINS REEF". The broken-arch cut-out pops up standing in the water, and a ring of bright turquoise spreads around it on the sea. One single `chest` sits on the sand next to it and nothing else. On "fewest", the plate: "FEWEST CHESTS · 14TH OF 14". Sub-line: "chest spawn counts: 2 community maps, 6 Dec". The chest's lid flaps once in the wind. Slam into row D, slot 1. The pin turns blue with a "D". Tab: 1/14.
- Sound: a lonely wind, one creak, then the thunk.

**L05 · 9.2 to 10.8 s**
- VO: "Ripe Retreat has the second fewest."
- Red: SECOND
- Chip: FACT
- Screen: Spot beat 2/14, pin 2 in the northern farmland. This one is fast. Name card: "RIPE RETREAT". The plain shed cut-out pops up with 2 `chest` props in front of it. Plate, on "second": "2ND FEWEST · 13TH OF 14". The sub-line from L04 stays. Slam into row D, slot 2. Tab: 2/14. Do not draw a factory, bananas or a resort (fact-check C4).
- Sound: pop, thunk.

### C TIER (10.9 to 16.9 s)

**L06 · 10.9 to 11.6 s**
- VO: "C tier."
- Red: none
- Chip: MY RANKING
- Screen: Tier beat. Row C lights green. The map note is gone.
- Sound: drum hit, one step higher.

**L07 · 11.7 to 14.4 s**
- VO: "Signal Summit is snow and satellite dishes, way up north."
- Red: SNOW
- Chip: FACT
- Screen: Spot beat 3/14, pin 3 on the northern snowy ridge. Name card: "SIGNAL SUMMIT". 3 `dish` props pop up on the peak one after another and start to turn, each with a blinking red light. Fine snow drifts across the stage zone (`makeParticles`). Plate, on "snow": "SNOW + SATELLITE DISHES". On "way up north", the camera pulls back 25% so the pin is seen alone on the ridge at the top edge of the diorama, far from every other pin. Slam into row C, slot 1. Tab: 3/14.
- Sound: cold wind, 3 soft beeps, thunk.

**L08 · 14.5 to 16.9 s**
- VO: "Burdies is a gas station with a free Rift."
- Red: RIFT
- Chip: FACT
- Screen: Spot beat 4/14, pin 4 at the foot of the wall. The wall rises behind the stage. Name card: "BURDIES". The fuel-pump cut-out pops up beside a plain box shop with a flat canopy. No sign and no logo on either. A `person` pictogram stands at the pump. On "free", a green tick `tagPill`: "FREE". On "Rift", the `riftSwirl` opens above the forecourt and the pictogram is pulled straight up into it and is gone. Plate: "GAS STATION · FREE RIFT". Slam into row C, slot 2. Tab: 4/14.
- Sound: a pump ding, a rising zip, thunk.

### B TIER (17.0 to 25.8 s)

**L09 · 17.0 to 17.7 s**
- VO: "B tier."
- Red: none
- Chip: MY RANKING
- Screen: Tier beat. Row B lights yellow.
- Sound: drum hit, one step higher.

**L10 · 17.8 to 20.5 s**
- VO: "Bluebell Bluffs has a vault at the far south end."
- Red: VAULT
- Chip: FACT
- Screen: Spot beat 5/14, pin 5 on the south coast, the sea behind it. Name card: "BLUEBELL BLUFFS". The `flowerField` spreads out from the pin as a carpet of swaying blue dots, and the bluebell cut-out pops up in the middle. On "vault", a `vaultDoor` in its mound rises out of the field at the edge of the flowers. It stays shut. A thin line of light runs round its edge once. Plate: "VAULT · FAR SOUTH". Slam into row B, slot 1. Tab: 5/14.
- Sound: a soft chime run for the flowers, a stone thud for the door, thunk.

**L11 · 20.6 to 23.2 s**
- VO: "Flaming Fields is a chili farm with its own boss."
- Red: BOSS
- Chip: FACT
- Screen: Spot beat 6/14, pin 6 in the western farmland. Name card: "FLAMING FIELDS". A `silo` pops up with the chili cut-out standing on its roof, a small flame flickering at the chili's tip. Rows of red dots (`flowerField` in red) run across the field. On "boss", the `guard` cut-out slams up in front of the silo with a ground shake, and a plain `tagPill` lands over its head: "BOSS". Plate: "CHILI FARM + BOSS". Slam into row B, slot 2. Tab: 6/14.
- Sound: a sizzle, a heavy footfall, thunk.

**L12 · 23.4 to 25.8 s**
- VO: "Slurp Station gives you a free hire with explosives."
- Red: FREE
- Chip: FACT
- Screen: Spot beat 7/14, pin 7 in the north-east, the wall behind. Name card: "SLURP STATION". 3 barrel cut-outs pop up, each with a blue drop on it. A `person` pictogram steps out from behind them. On "free", a green tick `tagPill` over its head: "FREE HIRE". On "explosives", it lobs a `bomb` cut-out in a high arc. The bomb lands on empty ground and bursts into a star-shaped puff. Nobody is hit. Plate: "FREE HIRE · EXPLOSIVES". Slam into row B, slot 3. Tab: 7/14.
- Sound: a bubbly glug, a fuse hiss, a cartoon pop, thunk.

### A TIER (25.9 to 40.3 s)

**L13 · 25.9 to 26.5 s**
- VO: "A tier."
- Red: none
- Chip: MY RANKING
- Screen: Tier beat. Row A lights orange. The red "?" tile in the chip row pulses once.
- Sound: drum hit, one step higher.

**L14 · 26.6 to 29.8 s**
- VO: "Biters Bay has a giant metal shark with loot in its mouth."
- Red: SHARK
- Chip: FACT
- Screen: Spot beat 8/14, pin 8 on the north-west shore, but with the camera on `sharkHero`: low, close, from the sea side. Name card: "BITERS BAY". The `sharkJaw` stands on the beach, shut. On "shark", the plate: "METAL SHARK · LOOT INSIDE". Over the rest of the line the jaws grind open until they gape, and 2 `chest` props glow gold deep inside the mouth. A `person` pictogram tiptoes up the beach toward them. The card does not slam yet.
- Sound: grinding metal, a soft treasure shimmer.

**L15 · 30.0 to 30.8 s**
- VO: "And it bites."
- Red: BITES
- Chip: FACT
- Screen: Same shot, pushed in 10%. The pictogram leans into the mouth and reaches for a chest. The upper jaw twitches once.
- Sound: the music drops out. One metal creak.

**H2 · 30.9 to 31.4 s · HUSS (1 hit)**
- Screen: The jaws snap shut. The pictogram has jumped back just in time and lands on the sand as `personSweat`, one sweat drop on its head. Sand kicks up in a `dustRing`. Punch-in on the teeth. Yellow "HUSS!" stamp. 0.3 s slow motion. The plate flips to "IT BITES". Straight after the hit, the name card slams into row A, slot 1, and the pin turns orange with an "A". Tab: 8/14. Do not show the pictogram caught, hurt or eliminated, and put no timer or damage number on screen (fact-check C10).
- Sound: the HUSS sample, a metal clang, thunk.

**L16 · 31.5 to 34.4 s**
- VO: "Weeping Waters has a giant stone face and a free healer."
- Red: HEALER
- Chip: FACT
- Screen: Spot beat 9/14, pin 9 in the north-east. Name card: "WEEPING WATERS". The stone-face cut-out, 6 units tall, rises slowly out of the ground behind the pin. One blue tear rolls down its cheek and drops into a small glowing `pool` at its foot, with a ripple. On "free", a green tick `tagPill`: "FREE HIRE". On "healer", a `person` pictogram with a green cross on its chest pops up beside a second, plain pictogram, and green `plusBits` float up from the plain one. Plate: "STONE FACE · FREE HEALER". Slam into row A, slot 2. Tab: 9/14.
- Sound: a low stone hum, one water drop, a soft heal chime, thunk.

**L17 · 34.6 to 37.5 s**
- VO: "Wallside Watch sits under the wall, with a vault next door."
- Red: WALL
- Chip: FACT
- Screen: Spot beat 10/14 on `wallStage`. Name card: "WALLSIDE WATCH". The town's small lit houses sit in the stage zone, and the wall climbs out of the top of the frame behind the board, its amber lamps in a row. On "wall", the lamps flare once from left to right. On "vault", a `vaultDoor` in its mound just outside the town gets a line of light round its edge. It stays shut. A small pin label on one plain box hut north of the town (new, a single box house): "WALLY'S REPAIRS". Plate: "UNDER THE WALL · VAULT NEARBY". Slam into row A, slot 3. Tab: 10/14.
- Sound: a deep wall boom, a stone thud, thunk.

**L18 · 37.6 to 40.3 s**
- VO: "Peely's Point has a boss who drops a thermal rifle."
- Red: THERMAL
- Chip: FACT
- Screen: Spot beat 11/14, pin 11 at the north-west toy town. Name card: "PEELY'S POINT". The plain banana cut-out pops up over the town like a sign. On "boss", the `guard` cut-out slams up in the square, with the "BOSS" `tagPill`. On "drops", the guard tips over backward and a long `blaster` cut-out pops out of it, spinning up to the middle of the stage. On "thermal", the `scopeRing` draws round a `person` pictogram at the far end of the street, and the pictogram glows orange inside the ring. Plate: "BOSS DROP · THERMAL SCOPE RIFLE". Slam into row A, slot 4. Row A is full. Tab: 11/14.
- Sound: footfall, a toppling thud, a rising electronic hum, thunk.

### S TIER (40.4 to 47.4 s)

**L19 · 40.4 to 41.1 s**
- VO: "S tier."
- Red: none
- Chip: MY RANKING
- Screen: Tier beat. Row S lights red-pink and the whole board flashes once. The red "?" tile pulses again.
- Sound: drum hit, the highest step, with a short shine.

**L20 · 41.2 to 44.4 s**
- VO: "Rifted Relics has the second most chests, plus 2 Infinite Ruins nearby."
- Red: CHESTS
- Chip: FACT
- Screen: Spot beat 12/14, pin 12 east of the middle. Name card: "RIFTED RELICS". The broken-columns cut-out pops up. On "chests", 8 `chest` props pop out of the ground one after another in a spiral round the pin, each a little faster than the last. Plate: "#2 FOR CHESTS · 2 INFINITE RUINS". Sub-line: "chest spawn counts: 2 community maps, 6 Dec". On "2 Infinite Ruins", the camera widens 15% and 2 `tower` props rise, one on each side of the pin, their rings of light turning. A pin label on each: "INFINITE RUINS". Slam into row S, slot 1. Tab: 12/14.
- Sound: 8 quick pops rising in pitch, 2 low hums, thunk.

**L21 · 44.5 to 47.4 s**
- VO: "Pitcher's Pit has a boss and a vault at 1 ballpark."
- Red: BALLPARK
- Chip: FACT
- Screen: Spot beat 13/14, pin 13 in the south-east. Name card: "PITCHER'S PIT". The `ballDiamond` unrolls on the ground under the pin: a tan diamond with 4 white bases. On "boss", the `guard` cut-out slams up on the mound in the middle, with the "BOSS" `tagPill`. On "vault", a `vaultDoor` in its mound rises behind home base, shut, with a line of light round its edge. On "1 ballpark", a white outline draws once round the whole diamond, taking in both. Plate: "BOSS + VAULT · 1 BALLPARK". Slam into row S, slot 2. Tab: 13/14. The board now holds 13 tiles.
- Sound: a bat crack, footfall, stone thud, thunk.

### THE LAST PICK (47.5 to 56.0 s)

**L22 · 47.5 to 48.6 s**
- VO: "That leaves Hungry Heights."
- Red: HUNGRY
- Chip: MY RANKING
- Screen: The light slides to cold dusk. The red "?" tile leaps out of the chip row, grows into the name card in the stage zone and flips face-up: the skyline icon and "HUNGRY HEIGHTS". At the same time the camera whips to `townStage`, and the 5 `skyline` towers push up out of the south-east toy town with their windows lit. The red "?" pin on the town flips to the skyline icon.
- Sound: a card flip, a low rumble as the towers rise. The music goes darker.

**L23 · 48.7 to 51.4 s**
- VO: "The biggest town, with the most chests on the map."
- Red: MOST
- Chip: FACT
- Screen: Same shot. On "biggest", a pin label over the towers: "BIGGEST TOWN". On "most chests", 12 `chest` props pop up on the rooftops and along the main street, fast, like popcorn. Plate: "BIGGEST TOWN · #1 FOR CHESTS". Sub-line: "chest spawn counts: 2 community maps, 6 Dec". Then the name card lifts off and floats up to the board, past D, C, B and A. Row S lights, a third slot opens next to its 2 tiles with a glowing outline, and the card stops 20 px above that slot. It hangs there as the line ends.
- Sound: 12 pops, then a rising shimmer as the card climbs toward S.

**L24 · 51.5 to 52.2 s**
- VO: "D tier."
- Red: D
- Chip: MY RANKING
- Screen: Row S goes dark. The card tilts, as if looking down. Then it drops, straight down past A, B and C, leaving a red streak.
- Sound: the shimmer cuts dead. A falling whistle.

**H3 · 52.3 to 53.2 s · HUSS (2 hits)**
- Screen: Hit 1: the card slams into row D, slot 3. The whole board jolts 14 px, every other tile hops, and a crack of light runs along row D. Punch-in, "HUSS!" stamp. Hit 2: cut to the town. The pin's head flips to a blue "D". Punch-in on the pin, second "HUSS!" stamp, 0.3 s slow motion. Tab: 14/14.
- Sound: the HUSS sample twice, a deep slam on the first, a glassy ping on the second, a sub drop.

**L25 · 53.3 to 56.0 s**
- VO: "No vault, and I think the whole lobby lands there."
- Red: LOBBY
- Chip: MY RANKING
- Screen: `townStage`, slow push-in. On "no vault", a `banner` in the stage zone: "NO VAULT IN TOWN", and under it in small grey type: "3 Infinite Ruins nearby". Both stay to the end of the line. On "I think", about 60 `playerDots` rain down from the top of the stage zone into the streets and onto the rooftops (`matchDots`), until the town is crowded. A pin label on the swarm, in violet: "MY GUESS". There is no reason plate and no green tick on this line, because the second half is opinion.
- Sound: a soft patter of 60 landings, a rising crowd murmur.

### ENDING (56.1 to 61.0 s)

**L26 · 56.1 to 58.2 s**
- VO: "Which one would you drop at? Comment it."
- Red: DROP (first sentence), COMMENT (second sentence)
- Chip: MY RANKING
- Screen: The light comes back to day. The camera rises to `tableWide`. The board grows to its FINAL size in 0.3 s and every tile turns into a full card with its icon and its name: S: Rifted Relics, Pitcher's Pit. A: Biters Bay, Weeping Waters, Wallside Watch, Peely's Point. B: Bluebell Bluffs, Flaming Fields, Slurp Station. C: Signal Summit, Burdies. D: Ruins Reef, Ripe Retreat, Hungry Heights. Under the board the footer line (2.4). Below the captions, a `banner` at y 1290 to 1370: "WHICH ONE WOULD YOU DROP AT?". Behind it the diorama, with all 14 pins showing their tier letters in their tier colours. On "Comment", the `commentIcon` pops in at the lower left with its arrow pointing down toward the comment button. From the moment the board reaches full size, nothing on it moves again. This is the frame to pause on.
- Sound: one big board thunk, the music comes back up, a ping on the comment icon.

**L27 · 58.3 to 59.9 s, then hold to about 61.0 s**
- VO: "And tell me where I'm wrong."
- Red: WRONG
- Chip: MY RANKING
- Screen: Same frame. A red `stamp` lands at an angle under the banner, centred at y 1455: "TELL ME WHERE I'M WRONG". The Hungry Heights card in row D glows red once. It does not move. Hold the finished board for 1.0 s after the last word. In the last 6 frames, all 14 cards flip face-down, the Hungry Heights card lifts out of row D back to its floating place in front of the board, the board drops to its HOOK size and the title snaps in above it. The cut lands on frame 0's slam, so the video loops.
- Sound: stamp thud, a held note, then the slam of frame 0.

---

## 4. Narration only (paste into the TTS)

```
My ranking of all 14 new Fortnite Infinite spots.
My last pick will make you mad.
[huss x1]
D tier.
Ruins Reef is a lagoon with the fewest chests on the map.
Ripe Retreat has the second fewest.
C tier.
Signal Summit is snow and satellite dishes, way up north.
Burdies is a gas station with a free Rift.
B tier.
Bluebell Bluffs has a vault at the far south end.
Flaming Fields is a chili farm with its own boss.
Slurp Station gives you a free hire with explosives.
A tier.
Biters Bay has a giant metal shark with loot in its mouth.
And it bites.
[huss x1]
Weeping Waters has a giant stone face and a free healer.
Wallside Watch sits under the wall, with a vault next door.
Peely's Point has a boss who drops a thermal rifle.
S tier.
Rifted Relics has the second most chests, plus 2 Infinite Ruins nearby.
Pitcher's Pit has a boss and a vault at 1 ballpark.
That leaves Hungry Heights.
The biggest town, with the most chests on the map.
D tier.
[huss x2]
No vault, and I think the whole lobby lands there.
Which one would you drop at? Comment it.
And tell me where I'm wrong.
```

TTS notes:
- `[huss]` lines are the real HUSS sample, not spoken text.
- The tier letters must be read as letter names. If the voice says "a tier" like the word "a", feed it "Ay tier". If it stumbles on the others, feed "Dee tier", "See tier", "Bee tier", "Ess tier". The captions still show D TIER, C TIER, B TIER, A TIER, S TIER.
- "Biters" rhymes with "fighters". "Burdies" is said like "birdies". "Peely's" is "PEE-leez".
- "14" is "fourteen", "2 Infinite Ruins" is "two", "1 ballpark" is "one".
- Leave about 0.25 s before "And it bites." and about 0.3 s before the second "D tier."
- Keep "I think" in L25. It is what makes that sentence an opinion.

---

## 5. HUSS map

| Sting | Line it follows | Reveal it lands on | Hits |
|---|---|---|---|
| H1 | L02, the hook | 14 face-down cards dive off the board and land on the map as pins | 1 |
| H2 | L15, Biters Bay | The metal shark's jaws snap shut | 1 |
| H3 | L24, the last pick | Hungry Heights slams into D tier, then its pin turns into a "D" | 2 |

---

## 6. Exact on-screen text and where each comes from

| On-screen text | Where | Fact-check item |
|---|---|---|
| ALL 14 NEW SPOTS, RANKED / FORTNITE INFINITE | title, L01 to H1 | C1 |
| MY RANKING · n/14 | tab, whole video | C19, opinion label |
| LAST PICK ? / ? | red card, L01 to H1, then the small red tile to L22 | none needed |
| OUR OWN MAP · PINS ARE NOT REAL POSITIONS | note, L03 to L05 | fact-check section 3 |
| chest spawn counts: 2 community maps, 6 Dec | sub-line, L04, L05, L20, L23 | C3, C4, C14, C16 |
| The 14 names, spelled as in 2.6 | name cards, final board | C2 |
| FEWEST CHESTS · 14TH OF 14 | L04 | C3 |
| 2ND FEWEST · 13TH OF 14 | L05 | C4 |
| SNOW + SATELLITE DISHES | L07 | C5 |
| GAS STATION · FREE RIFT / FREE | L08 | C6 |
| VAULT · FAR SOUTH | L10 | C7 |
| CHILI FARM + BOSS / BOSS | L11 | C8 |
| FREE HIRE · EXPLOSIVES / FREE HIRE | L12 | C9 |
| METAL SHARK · LOOT INSIDE / IT BITES | L14, H2 | C10 |
| STONE FACE · FREE HEALER / FREE HIRE | L16 | C11 |
| UNDER THE WALL · VAULT NEARBY / WALLY'S REPAIRS | L17 | C12 |
| BOSS DROP · THERMAL SCOPE RIFLE / BOSS | L18 | C13 |
| #2 FOR CHESTS · 2 INFINITE RUINS / INFINITE RUINS (twice) | L20 | C14 |
| BOSS + VAULT · 1 BALLPARK / BOSS | L21 | C15 |
| BIGGEST TOWN / BIGGEST TOWN · #1 FOR CHESTS | L23 | C16 |
| NO VAULT IN TOWN / 3 Infinite Ruins nearby | L25 | C17 |
| MY GUESS | L25 | C18, opinion label |
| WHICH ONE WOULD YOU DROP AT? | L26 | none needed |
| TELL ME WHERE I'M WRONG | L27 | none needed |
| my ranking · facts checked 7 Dec 2026 · our own map, not the game's | footer, L26 and L27 | the fact-check as a whole |

The text on each plate must match this table letter for letter. "Biters Bay" has no apostrophe. "Peely's Point" and "Pitcher's Pit" have one. "Burdies" has none.

---

## 7. Claim check, line by line

| Line | What it claims | Status | Fact-check item |
|---|---|---|---|
| L01 | There are 14 new spots, and this is the channel's ranking of them | Confirmed, and labelled as opinion | C1, C19 |
| L02 | The last pick is controversial | Opinion | C19 |
| L03, L06, L09, L13, L19, L24 | The tiers | Opinion, labelled MY RANKING | C19 |
| L04 | Ruins Reef is a lagoon with the fewest chests | Confirmed. 2 community counts both rank it last | C3 |
| L05 | Ripe Retreat has the second fewest | Confirmed. Both counts rank it 13th | C4 |
| L07 | Signal Summit is snow and satellite dishes, far north | Confirmed | C5 |
| L08 | Burdies is a gas station where an NPC gives a free Rift | Confirmed | C6 |
| L10 | Bluebell Bluffs has a vault and is at the far south | Confirmed. The vault is from map data in 4 sources | C7 |
| L11 | Flaming Fields is a chili farm with a boss | Confirmed | C8 |
| L12 | Slurp Station has a free hire who uses explosives | Confirmed | C9 |
| L14, L15 | Biters Bay has a giant metal shark with loot in its mouth, and its jaws close on players | Confirmed. The exact trap rules are not stated | C10 |
| L16 | Weeping Waters has a giant stone face and a free healer to hire | Confirmed | C11 |
| L17 | Wallside Watch is against the wall, with a vault about 130 m away | Confirmed | C12 |
| L18 | The Peely's Point boss drops a rifle with a thermal scope | Confirmed. The plate says "thermal scope rifle" | C13 |
| L20 | Rifted Relics has the second-most chests and 2 Infinite Ruins close by | Confirmed. Both counts say 80 | C14 |
| L21 | Pitcher's Pit has a boss and a vault at its baseball field | Confirmed | C15 |
| L23 | Hungry Heights is the biggest town with the most chests | Confirmed. Both counts rank it first | C16 |
| L25 | It has no vault in town. The whole lobby lands there | First half confirmed, with "3 Infinite Ruins nearby" on screen. Second half is a guess: "I think", label MY GUESS | C17, C18 |
| L26, L27 | None. A question and an invitation | | |

No theory and no leak is in this video, so the THEORY and LEAK chips are not used.

---

## 8. Left out on purpose

- **What Rifted Relics and Ripe Retreat look like.** One source says museum with dinosaur skeletons, another says ruins. One source shows a banana factory, another guesses a resort. So their icons are generic and nothing on screen describes them.
- **Exact chest numbers.** The 2 counts disagree by a few chests for some spots. Only the ranks are on screen.
- **How the shark trap works.** Guides disagree on whether the jaws close by themselves. The video says "it bites" and nothing more.
- **The vaults at Ruins Reef, Signal Summit and Flaming Fields.** They are in the map data. The video has room for one reason per spot. A commenter who says "Ruins Reef has a vault" is right.
- **Boss and helper names, and what the other 2 bosses drop.** True, but no room, and no character is drawn.
- **Stormbreaker and Cyclops' Visor chests.** Reported at some spots, but they are random loot.
- **Where Thor's hammer is.** Not this video.
- **Anything about what is behind the wall.** That was fn01.
- **"Chapter 8", any season date, any player numbers.**

## 9. If the mix runs past 63 s, cut in this order

1. L22 "That leaves Hungry Heights." (the name card and the towers already say it; start the dusk and the card flip under the first words of L23)
2. Shorten L20 to "Rifted Relics has the second most chests." (keep the 2 towers, their labels and the plate on screen)
3. Shorten L17 to "Wallside Watch sits under the wall." (keep the vault door and the plate on screen)
4. Shorten L10 to "Bluebell Bluffs has a vault." (keep "FAR SOUTH" on the plate)

Do not cut a tier line, a spot, L15 or L25. If the mix comes in under 56 s, hold the final board longer. Do not add lines.

---

## 10. TikTok caption

I ranked all 14 new spots in Fortnite Infinite, from S tier to D tier. Every reason on screen is fact-checked. The tiers are just my opinion, and my last pick is going to make you mad. Which one would you drop at? Tell me where I'm wrong. Checked on 7 December 2026. #fortnite #fortniteinfinite #barrierbay #tierlist #fortnitetierlist
