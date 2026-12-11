# fn02 "Everything New in Fortnite Infinite in 60 Seconds" — 9 things, counted down

**Series:** @alexlivealert news recap. Vertical 1080x1920, about 56 s, 189 spoken words plus 4 HUSS hits.
**Topic:** what is new in Fortnite Infinite: Season 1 (launched 5 December 2026), counted down from 9 to 1.
**Written:** 7 December 2026, against `episodes/fn02_new/factcheck.md` (F1 to F16), which builds on `episodes/ep31/factcheck.md` and `episodes/fn01_wall/factcheck.md`.
**Footage:** none. Every frame is our own Three.js graphics. No Fortnite characters, skins, logos, map art or UI.

---

## 1. How to read this script

- **VO** is the exact text for the TTS narrator. Mixed case, digits for numbers, no all-caps words. Do not change the wording of a line without re-checking the fact-check.
- **Red** is the one caption word drawn in red (#ff2d2d) for that sentence. Every line is one sentence. Captions are one bold word at a time, uppercase, hard swap on each word.
- **Chip** is the status pill in the top-left corner. Every claim in this video is confirmed, so the chip reads FACT on L01 to L25. It is hidden on L26 and L27, which make no claim.
- **Screen** is what the 3D builder makes for that line: camera, map, labels, counters, props.
- **Slab** marks the line where a countdown slab (2.3) slams in. The number is on the slab, not in the narration, except for "And number 1."
- **Times** are estimates at about 3.75 words per second. The real times come from the audio timeline. Anchor every visual to its line id (L01 to L27, H1 to H3), not to the seconds.

---

## 2. What to build

Put the new code in `src/fn02/`. Import the fn01 kit; do not edit it.

### 2.1 Reused from fn01 as it is (by name)

- **The set:** `sets.js` set `barrier`, built by `world.js` `buildWorld()`: terrain, sea, trees, the 3 toy towns (`W.towns`), Wallside Watch (`W.watch`), the wall in its clean variant (`W.wall`, with `setLights` and `setGlowLine`), the land beyond (`W.beyond`, with the dotted survey grid), the fog and its drifting "?" glyphs (`W.fog`), and the 3 moods through `W.setMood(m)`: 0 day, 1 cold dusk, 2 night.
- **Camera frames:** `FRAMES.topDown`, `FRAMES.eastReveal`, `FRAMES.aerialBay`, `FRAMES.wallFace`, plus `frame()`, `camPath()`, `tiltShift()`, `tremble()`.
- **HUD (`hud.js`):** `chip` (FACT only), `title` (with new text), `counter` (the flip counter, with new labels), `banner`, `label` and `label3D` (pin labels), `note` (small quote pill with a coloured source strip), `stamp`, `commentIcon`, `glitch`, and the `SAFE` areas.
- **Props (`props.js`):** `makeCutout('person')` (the blank pictogram: circle head and shoulders), `makeCard(n)` (numbered cards, face-down and face-up), `makeArrow` and `arrowPath`, `makeParticles`, `dustRing`.
- **fn01 shots to copy:** A03 (the dotted island outline and the red strike, fn01 L02) and A04 (the pull-back to the east, THE WALL, UNCHARTED CONTINENT, WALLSIDE WATCH, fn01 L03).
- **HUSS:** `huss()` with the real HUSS sample, the yellow "HUSS!" stamp, the punch-in and 0.3 s of slow motion.
- **Look and captions:** `renderFrame` with the COOL preset and the per-mood grade; caption preset `v2`.

### 2.2 fn01 pieces that stay switched off

- The wall's crack and falling section, the eye, the dark mass and its red lights, the beam behind the wall, the cage, the bracket, the cross-section diagram, the "NEW?" tiles, the rook guards, and the theory cards and "mind-blown" meter.
- fn01's story state (`kit.js` `state()` and `world()`) is keyed to fn01's markers. fn02 needs its own (2.5). Nothing is ever shown beyond the wall except fog and "?" glyphs.

### 2.3 New HUD pieces

- **Countdown slab.** Same motion as fn01's theory card: it slams down from the top edge in 0.35 s, sits in the top 22% of the frame for 0.5 s, then shrinks into a tab next to the chip. Line 1: the number, huge, Luckiest Guy, yellow #ffe14a, black outline. Line 2: the item's name in white Nunito Black. The tab reads "#7".
- **9-pip strip.** A row of 9 small pips under the tab. One pip fills each time a slab lands, so the viewer always sees how far there is to go. All 9 are full at "number 1".
- **Source strips for `note` and `quoteCard`:** add "EPIC ON X, 6 DEC", "EPIC, UPDATE NOTES" and "EPIC, FORTNITE STATUS", all green #3ddc84. "EPIC, LAUNCH POST" already exists.
- **Compare bars.** 2 horizontal bars with a label each, drawn left to right (L03).
- **Tag pills.** Small rounded pills that pop in a column under the chip (L12, L13). A green tick variant.
- **Timeline bar.** A horizontal line with 2 ticks, a label on each and a marker that slides between them (L24).
- **Name ticker.** One line of text under a counter that swaps to the next name every 0.15 s (L08).

### 2.4 New 3D props (all our own generic shapes)

| Prop | What it is | Used in |
|---|---|---|
| `comet` | A white-gold streak with a bright head, a column of light where it lands, and a ground shock ring that races outward across the terrain. This is the "Infinite landing". | L01, L16, L17, H2, L19, L27 |
| `playerDots` | Up to 4,000 instanced white dots that walk over the land. A crowd in L03, about 40 of them in a match in L14 to L17. | L03, L14, L15, L17 |
| `padlock` | A plain padlock cut-out: a rounded body and a shackle that can pop open. | L02, H1, L19, L23 |
| `infinity8` | A fat yellow tube bent into a figure 8, 6 units tall. It can stand upright (an 8) or tip 90 degrees onto its side (an infinity sign). Our own shape, not Epic's logo. A small copy is the halo over an Infinite's head. | L04 to L06, L16, L18, L25 |
| `locker` | A flat open cabinet cut-out with one shelf, plus 5 `person` cut-outs in 5 flat colours and one music-note cut-out standing in it. | L07 |
| `pins14` | 14 map pins with the numbers 1 to 14. No names on them. | L08 |
| `stormSplit` | A purple tint over the ground outside a white safe circle, with a low glowing ring wall at the edge. The circle can shrink, and it can pinch in the middle and divide into 2 circles. | L14, L15, L17 |
| `trophy` | A plain cup-with-2-handles cut-out, gold. 2 copies. Not a crown, not an umbrella. | L15, L16 |
| `loadoutCards` | 5 small floating cards with one silhouette each: long blaster, short blaster, stubby blaster, a plain bottle, a roll of bandage. | L18 |
| `shieldBubble` | A see-through blue sphere that closes around a pictogram. | L18 |
| `chest` | A plain box with a hinged lid and a `padlock` on the front. 6 copies around the map. | L19 |
| `vaultDoor` | A round stone door set in a small mound. It rolls sideways to open. 2 copies. | L19, L20 |
| `tower` | A plain square obelisk, 9 units tall, with a ring of white-gold light floating round its top. 1 copy. | L20 |
| `vaultRoom` | A small dark stone room: a box interior with 3 pedestals. | L21 |
| `blaster` | 3 generic gun silhouettes as flat cut-outs: long, short, stubby. Chunky toy shapes with no real or in-game model behind them. | L11 to L13, L18, L21 |
| `hammer` | A plain 3D hammer: a box head and a short round handle. No engravings, no strap, no comic-book styling. 3 units tall. | L23 to L25 |
| `sealDome` | A see-through dome over the hammer with a `padlock` on its front and a ring of 22 pips round its base. The pips light one by one. The dome can crack and burst into shards. | L23, L24, H3 |
| `bolt` | 3 jagged lightning cut-outs that flash for 2 or 3 frames with a white screen flash. | L22, H3 |
| `cards9` | 9 `makeCard` cards with new fronts: 9 a crowd of dots, 8 an infinity sign, 7 a hanger, 6 a wall, 5 a camera frame, 4 two circles, 3 a comet, 2 a tower, 1 a hammer. | L26, L27 |

### 2.5 New camera frames and story state

- `impactWide`: high three-quarter aerial from the south-west corner of the sea, looking north-east. The whole diorama fits, with the wall and the fog along the top right.
- `lakeHero`: low over the lake, looking at its middle. The `infinity8` stands on the water.
- `beachSide`: side-on along the west beach, the sea behind.
- `streetPOV`: eye height (1.7 units) in the main street of the south-east town, moving forward at walking speed with a small bob.
- `shoulder`: 4 units behind and above a `person` cut-out in the same street.
- `ringChase`: top-down, rising, following the shock ring outward.
- `towerLow`: low angle, the `tower` on the left third, a `vaultDoor` on the right third.
- `hammerHero`: low angle on the `hammer` on a small rise in the middle of the map, the wall far behind.
- **Story state:** day (mood 0) for numbers 9 to 4, cold dusk (mood 1) from L16, night (mood 2) from L22 to the end. Frame 0 is night, so the last frame can cut back to it.

### 2.6 Rules for every graphic

- People are the blank `person` pictogram only. An Infinite is the same pictogram glowing white-gold with a small `infinity8` halo.
- No health bars, hotbars, minimaps, crosshairs, kill feeds, victory screens or anything that copies the game's screen.
- No performer, stage or concert in L03. No real place layout: our diorama is our own design, and the only real names on the map are BARRIER BAY, THE WALL and WALLSIDE WATCH.
- "Fortnite Infinite" is always plain text in our own fonts. Never draw Epic's logo or the infinity-and-S1 lock-up.
- Captions: Nunito Black, white with a thin dark outline, centred at 58 to 60% of frame height. Keep the band from 54 to 66% clear. Keep the bottom 18% and the right 12% free for TikTok's own buttons and text.

### 2.7 The HUSS sting

- The real HUSS sample, never a TTS word. It is not in the narration text.
- 3 sting moments, 4 hits in total: H1 (1 hit), H2 (1 hit), H3 (2 hits).

---

## 3. The script, line by line

### HOOK (0.0 to 4.2 s)

**L01 · 0.0 to 1.6 s**
- VO: "9 new things in Fortnite Infinite."
- Red: 9
- Chip: FACT
- Screen: Frame 0 is the instant of impact, at night, seen from `impactWide`. A white-gold `comet` has just hit the middle of the diorama. A column of light runs from the top of the frame to the ground, the shock ring is already 15% of the way across the map, and every toy-town window is lit. From frame 0 the top third carries the title: "9 NEW THINGS" in huge yellow Luckiest Guy, and under it "FORTNITE INFINITE" in white Nunito Black with "IN 60 SECONDS" small beside it. So the hook reads with the sound off. Over the line the ring races out to the coast and the wall, the camera pushes in 8%, and the 9 empty pips draw in under the title from left to right.
- Sound: impact boom on frame 0, a rising riser under it.

**L02 · 1.7 to 3.6 s**
- VO: "Number 1 lasted less than 1 day."
- Red: DAY
- Chip: FACT
- Screen: Hard cut to `wallFace`, flat-on to a clear stretch of the wall. A slab hangs in front of the stone with a big "1" on it and, where the name should be, "? ? ? ? ?". A heavy `padlock` sits across it. Under the slab the flip `counter` reads "LASTED:" and flips from "? ? ?" to "LESS THAN 1 DAY" on the word "less". The padlock shakes harder on every word and light leaks from its seam. Do not show a hammer here.
- Sound: 3 counter clacks, a rattling lock, the riser climbs.

**H1 · 3.7 to 4.2 s · HUSS (1 hit)**
- Screen: The padlock snaps open and flies off. The slab starts to flip and the frame burns to white before its face can be seen. Punch-in. Yellow "HUSS!" stamp. 0.3 s slow motion. The title drops away. The chip and the 9-pip strip stay.
- Sound: the HUSS sample, a metal snap, the riser cuts.

### NUMBER 9 (4.4 to 7.0 s)

**L03 · 4.4 to 7.0 s · Slab: 9, "19 MILLION AT THE FINALE"**
- VO: "Over 19 million players joined the finale, a Fortnite record."
- Red: MILLION
- Chip: FACT
- Screen: Day. `topDown` over the whole diorama. White `playerDots` pour in from all 4 edges and fill the land until it is almost solid white. Upper third: the flip `counter` with the label "PLAYERS AT THE FINALE" races from 0 to "19,000,000+" and lands on the word "million". Sub-line: "Out of Time, 5 Dec 2026". On "record", the compare bars draw under the counter: a short grey bar "PREVIOUS RECORD: 14.3 MILLION (2024)" and a long yellow bar "OVER 19 MILLION" that overshoots and bounces back. A red "RECORD" stamp lands at an angle. Quote pill with the strip "EPIC ON X, 6 DEC": "Over 19 million players".
- Sound: a crowd swell, counter ticks speeding up, stamp thud.

### NUMBER 8 (7.1 to 11.4 s)

**L04 · 7.1 to 8.5 s · Slab: 8, "NOT CHAPTER 8"**
- VO: "It's not called Chapter 8."
- Red: NOT
- Chip: FACT
- Screen: Cut to `lakeHero`. The yellow `infinity8` stands upright on the lake as a big 8, with its reflection in the water. Above it a `banner` reads "CHAPTER 8". On the word "not", a red strike line slashes through the banner and the banner drops out of frame.
- Sound: pencil-scratch for the strike.

**L05 · 8.6 to 9.4 s**
- VO: "It's Fortnite Infinite."
- Red: INFINITE
- Chip: FACT
- Screen: Same shot. A new `banner` snaps in where the old one was: "FORTNITE INFINITE: SEASON 1". The 8 starts to wobble on its base.
- Sound: label ping.

**L06 · 9.5 to 11.4 s**
- VO: "The infinity sign is a sideways 8."
- Red: SIDEWAYS
- Chip: FACT
- Screen: On "sideways", the 8 tips over 90 degrees, lands on its side with one bounce and becomes an infinity sign. A ripple ring spreads over the lake. Small label next to it: "8, ON ITS SIDE". Small grey `note` under the chip: "fans still call it Chapter 8".
- Sound: a heavy wobble, a splashy thud, one bright chime.

### NUMBER 7 (11.5 to 12.8 s)

**L07 · 11.5 to 12.8 s · Slab: 7, "YOUR LOCKER STAYS"**
- VO: "Your whole locker carries over."
- Red: LOCKER
- Chip: FACT
- Screen: Cut to `beachSide`. A dotted line runs across the sand toward the camera, with the ground labels "CHAPTER 7" on its left and "INFINITE" on its right. The `locker` slides from left to right across the line with its 5 coloured pictograms and the music note standing inside. Nothing falls out. A green tick `stamp` "KEPT" lands on it. Quote pill with the strip "EPIC, FORTNITE STATUS": "Your locker isn’t going anywhere."
- Sound: a sliding scrape, a soft thud, a tick.

### NUMBER 6 (13.0 to 21.2 s)

**L08 · 13.0 to 15.4 s · Slab: 6, "BARRIER BAY"**
- VO: "The new map, Barrier Bay, has 14 new locations."
- Red: 14
- Chip: FACT
- Screen: `topDown`. The label BARRIER BAY glows in over the middle. From the word "14", the `pins14` drop one after another in a wave from north to south, each with a small bounce. Upper third: the flip `counter`, label "NEW LOCATIONS", ticks from 0 to 14 in step with the pins. Under it the name ticker flashes the 14 names in the same order, one per pin: Signal Summit, Ripe Retreat, Biters Bay, Weeping Waters, Slurp Station, Peely's Point, Ruins Reef, Rifted Relics, Wallside Watch, Flaming Fields, Hungry Heights, Pitcher's Pit, Burdies, Bluebell Bluffs. The pins carry numbers only, because our diorama is not Epic's layout. Only the pin at our Wallside Watch shows its name.
- Sound: 14 quick pin pops rising in pitch.

**L09 · 15.5 to 18.4 s**
- VO: "It's the first Battle Royale map that is not an island."
- Red: ISLAND
- Chip: FACT
- Screen: Same top-down (copy fn01 shot A03). The pins shrink to dots. A dotted outline draws all the way round the map, as if it were an island, then a red strike line slashes through the outline on the word "island". `banner` in the upper third: "FIRST BATTLE ROYALE MAP THAT ISN'T AN ISLAND".
- Sound: a pencil-scratch for the strike.

**L10 · 18.5 to 21.2 s**
- VO: "A giant wall cuts it off from a bigger continent."
- Red: WALL
- Chip: FACT
- Screen: `eastReveal` (copy fn01 shot A04). The camera pulls back and tilts toward the east. The diorama turns out to be one corner piece: the ground carries on past the wall as a flat plane under fog. The wall lights up as a bright line with the label THE WALL. The dotted label UNCHARTED CONTINENT fades in over the fog, with "?" glyphs drifting in it. A pin label WALLSIDE WATCH pops up at the foot of the wall. Quote pill with the strip "EPIC, LAUNCH POST": "what lies beyond it is a mystery. For now…" Nothing but fog is ever visible beyond the wall.
- Sound: a low boom as the scale is revealed, wind.

### NUMBER 5 (21.3 to 25.3 s)

**L11 · 21.3 to 22.4 s · Slab: 5, "FIRST PERSON"**
- VO: "There's a first-person mode."
- Red: FIRST-PERSON
- Chip: FACT
- Screen: The camera dives out of the sky into the south-east toy town and stops at `streetPOV`. Now we look through a player's eyes: box houses on both sides, the street ahead, a chunky `blaster` cut-out fixed in the lower right of the frame (above the bottom 18%), bobbing with each step. No crosshair, no bars, no numbers.
- Sound: a falling whoosh, then footsteps.

**L12 · 22.5 to 24.4 s**
- VO: "It's a separate 100-player Zero Build mode."
- Red: SEPARATE
- Chip: FACT
- Screen: The walk carries on. 4 tag pills pop in a column under the chip, one per beat: "SEPARATE MODE" on "separate", "100 PLAYERS" on "100-player", "ZERO BUILD" on "Zero Build", then a grey one, "LIMITED-TIME MODE". All 4 stay up until the end of L13.
- Sound: 4 soft pops.

**L13 · 24.5 to 25.3 s**
- VO: "Third person stays."
- Red: STAYS
- Chip: FACT
- Screen: The camera pops backward out of the head to `shoulder`. Now a `person` pictogram stands in the street in front of us, a small `blaster` cut-out in its hand. A green tick tag pill lands: "THIRD PERSON: STILL THE NORMAL MODE".
- Sound: a rubbery pop, a tick.

### NUMBER 4 (25.4 to 29.3 s)

**L14 · 25.4 to 27.5 s · Slab: 4, "THE STORM SPLITS"**
- VO: "The storm can split into separate safe zones."
- Red: SPLIT
- Chip: FACT
- Screen: `topDown`. The `stormSplit` tint turns everything purple outside one white safe circle centred on the lake. About 40 `playerDots` run inward as the circle shrinks. On the word "split", the circle pinches in the middle like a cell dividing and becomes 2 circles, one north of the lake and one south. The dots scatter into 2 groups. Show 2 circles only, and put no number of zones on screen.
- Sound: storm rumble, a wet stretch and a pop on the split.

**L15 · 27.7 to 29.3 s**
- VO: "Each zone gets its own winner."
- Red: WINNER
- Chip: FACT
- Screen: Both circles shrink to small spots. In each one the dots thin out to a single dot, and a gold `trophy` pops up beside it: the north one on "own", the south one on "winner". A pin label "WINNER" over each. Quote pill with the strip "EPIC, UPDATE NOTES": "each with its own winner". Small grey sub-line under it: "Solos and Duos, at random".
- Sound: 2 bright pings a third apart.

### NUMBER 3 (29.4 to 38.9 s)

**L16 · 29.4 to 31.5 s · Slab: 3, "BECOME AN INFINITE"**
- VO: "Win a match and you become an Infinite."
- Red: WIN
- Chip: FACT
- Screen: The light slides to cold dusk. The camera drops from top-down to a close three-quarter view of the south winner: a `person` pictogram standing next to its trophy. On "Infinite", the pictogram turns glowing white-gold and a small `infinity8` halo spins up over its head. As the line ends it shoots straight up as a `comet` and the camera tilts up after it into the clouds.
- Sound: a power-up swell, a launch whoosh.

**L17 · 31.6 to 33.8 s**
- VO: "You drop straight into a match already underway."
- Red: UNDERWAY
- Chip: FACT
- Screen: Cut to `aerialBay`, dusk. This is a different match: one storm circle sits in a new place, over the north-west town, and about 40 `playerDots` are already moving inside it. `banner` in the upper third: "MATCH ALREADY UNDERWAY". The comet comes in at the top of the frame on "drop" and streaks down toward the town. It hits the ground on the last word. Do not show how many players are left.
- Sound: a falling whistle that gets louder.

**H2 · 33.9 to 34.4 s · HUSS (1 hit)**
- Screen: Impact. The same image as frame 0, from closer. A white flash, the column of light, the shock ring starting outward, a `dustRing` kicking up, the nearest dots thrown back a step. Punch-in. Yellow "HUSS!" stamp. 0.3 s slow motion.
- Sound: the HUSS sample, a deep impact, the music cuts.

**L18 · 34.5 to 36.7 s**
- VO: "You keep your winning loadout, plus extra shield."
- Red: LOADOUT
- Chip: FACT
- Screen: Close on the landed Infinite: the white-gold pictogram with its halo, standing in a small scorched ring. The 5 `loadoutCards` circle it once and snap into a row over its head, with the label "WINNING LOADOUT: KEPT". On "extra shield", the blue `shieldBubble` closes around it with a ripple and a second label lands: "+ EXTRA SHIELD". No hotbar, no shield number.
- Sound: 5 quick card snaps, a glassy hum.

**L19 · 36.8 to 38.9 s**
- VO: "Your landing shockwave opens locked chests and vaults."
- Red: SHOCKWAVE
- Chip: FACT
- Screen: The camera rises to `ringChase`, following the shock ring outward across the map. As the ring passes each of the 6 `chest` props, its padlock pops off and its lid flips open with a glow, one after another. As it passes the 2 `vaultDoor` props, each door rolls aside. `banner`: "LOCKED CHESTS + VAULTS: OPEN". Small sub-line: "for everyone in the match".
- Sound: a rolling rumble, 6 lock snaps, 2 stone grinds.

### NUMBER 2 (39.0 to 43.4 s)

**L20 · 39.0 to 41.2 s · Slab: 2, "INFINITE VAULTS + TOWERS"**
- VO: "Infinite Vaults and Infinite Towers hold Infinite-rarity weapons."
- Red: VAULTS
- Chip: FACT
- Screen: Cut to `towerLow`, dusk. The `tower` stands on the left third with its ring of light turning. An open `vaultDoor` sits in its mound on the right third, light spilling out. Pin labels land on the beat of each name: "INFINITE VAULT" on the door, "INFINITE TOWER" on the tower. Then the camera pushes forward and in through the vault door.
- Sound: a low hum, 2 label pings.

**L21 · 41.3 to 43.4 s**
- VO: "They're the strongest versions of this season's guns."
- Red: STRONGEST
- Chip: FACT
- Screen: Inside the `vaultRoom`. On the middle pedestal a long `blaster` cut-out floats and turns slowly in a white-gold glow. The short and stubby ones float on the 2 pedestals behind. `banner`: "INFINITE RARITY". Sub-line: "strongest versions of this season's guns". The glow pulses once on "strongest".
- Sound: a choir-like shimmer.

### NUMBER 1 (43.6 to 53.2 s)

**L22 · 43.6 to 44.4 s · Slab: 1, "THOR'S HAMMER"**
- VO: "And number 1."
- Red: 1
- Chip: FACT
- Screen: Hard cut to night. The slab from L02 slams back in, and this time its name is filled in: "1" / "THOR'S HAMMER". It glitches as it lands (`glitch`), and the ninth pip fills, overshoots and shakes. A `bolt` flashes behind the slab.
- Sound: slab slam, a thunder crack, the music drops to a low drone.

**L23 · 44.5 to 47.9 s**
- VO: "Thor's hammer was sealed until someone, anywhere, won 22 matches in a row."
- Red: 22
- Chip: FACT
- Screen: `hammerHero`, night. The plain `hammer` stands head-down on a small rise under the `sealDome`, the padlock glowing on the dome's front. Pin label: "MJOLNIR". Upper third: the flip `counter`, label "WINS IN A ROW", starts at 0. From the word "won" it races up, and the 22 pips round the dome's base light one by one in step with it. It reaches 21 as the line ends. Quote pill with the strip "EPIC, UPDATE NOTES": "sealed until the first player anywhere in the world reaches 22 wins in a row".
- Sound: counter clacks speeding up, a rising hum.

**L24 · 48.1 to 49.9 s**
- VO: "Players did it on the first night."
- Red: NIGHT
- Chip: FACT
- Screen: Same shot, slow push-in. The counter flips to 22 and the last pip lights on "did". Cracks of light spread over the dome. The timeline bar draws across the upper third, under the counter: left tick "LAUNCH: 5 DEC, 7:55 PM ET", right tick "FIRST HAMMER CLIP: 6 DEC, ABOUT 1:20 AM ET", a small moon between them. The marker slides from the left tick to the right tick and stops. Name no player and no squad.
- Sound: one last clack, cracking glass, then a held breath of near-silence before H3.

**H3 · 50.0 to 50.9 s · HUSS (2 hits)**
- Screen: Hit 1: the dome bursts outward in shards and the padlock spins away. Punch-in, "HUSS!" stamp. Hit 2: a `bolt` strikes the hammer with a white flash, and the hammer leaps off the ground and turns head-up in the air. Second punch-in, second "HUSS!" stamp, 0.3 s slow motion. A red "UNSEALED" stamp lands at an angle in the upper third.
- Sound: the HUSS sample twice, shattering glass on the first, thunder on the second, a sub drop.

**L25 · 51.1 to 53.2 s**
- VO: "Now 1 win is enough to lift it."
- Red: LIFT
- Chip: FACT
- Screen: A white-gold Infinite pictogram with its halo walks in from the left. The floating hammer drifts across to its raised hand on "lift", and a small `bolt` flickers. The counter's label swaps to "WINS NEEDED NOW" and its value flips down from 22 to 1 on the word "1". Sub-line: "while your Run is active".
- Sound: counter clack, a short electric buzz, the music comes back up.

### ENDING (53.3 to 55.9 s)

**L26 · 53.3 to 54.7 s**
- VO: "Which change is the best?"
- Red: BEST
- Chip: none
- Screen: `wallFace`, night. The `cards9` flip face-up in a 3 by 3 grid that fills the top half of the frame, in countdown order from 9 at the top left to 1 at the bottom right, each landing with a snap. Card 1, the hammer, lands last and glows.
- Sound: 9 fast card snaps.

**L27 · 54.8 to 55.9 s**
- VO: "Comment 1 to 9."
- Red: COMMENT
- Chip: none
- Screen: A wave of pulses runs through the cards from 1 to 9. Text above the grid: "BEST CHANGE? COMMENT 1 TO 9". A plain comment-bubble pictogram (`commentIcon`) appears lower left with an arrow pointing down toward the comment button. In the last 8 frames the camera whips up off the wall to the night sky, where a `comet` is already falling, and settles on `impactWide`. Hard cut on the frame the comet hits the ground. That frame is frame 0, so the video loops.
- Sound: 9 rising pings, a falling whistle, cut.

---

## 4. Narration only (paste into the TTS)

```
9 new things in Fortnite Infinite.
Number 1 lasted less than 1 day.
[huss x1]
Over 19 million players joined the finale, a Fortnite record.
It's not called Chapter 8.
It's Fortnite Infinite.
The infinity sign is a sideways 8.
Your whole locker carries over.
The new map, Barrier Bay, has 14 new locations.
It's the first Battle Royale map that is not an island.
A giant wall cuts it off from a bigger continent.
There's a first-person mode.
It's a separate 100-player Zero Build mode.
Third person stays.
The storm can split into separate safe zones.
Each zone gets its own winner.
Win a match and you become an Infinite.
You drop straight into a match already underway.
[huss x1]
You keep your winning loadout, plus extra shield.
Your landing shockwave opens locked chests and vaults.
Infinite Vaults and Infinite Towers hold Infinite-rarity weapons.
They're the strongest versions of this season's guns.
And number 1.
Thor's hammer was sealed until someone, anywhere, won 22 matches in a row.
Players did it on the first night.
[huss x2]
Now 1 win is enough to lift it.
Which change is the best?
Comment 1 to 9.
```

TTS notes:
- `[huss]` lines are the real HUSS sample, not spoken text.
- Leave about 0.2 s before "And number 1." and about 0.3 s after "Players did it on the first night."
- If the voice stumbles on "100-player", feed it "100 player". If it stumbles on "Infinite-rarity", feed it "Infinite rarity". The captions keep the hyphens.
- The voice says "Thor's hammer". The name "Mjolnir" is on screen only, so the voice never has to pronounce it.
- "Chapter 8" and "sideways 8" must be read as "eight", and "1 to 9" as "one to nine".

---

## 5. HUSS map

| Sting | Line it follows | Reveal it lands on | Hits |
|---|---|---|---|
| H1 | L02, the hook | The padlock on the mystery number 1 snaps open and the frame whites out | 1 |
| H2 | L17, number 3 | The Infinite hits the ground in a match already underway | 1 |
| H3 | L24, number 1 | The seal shatters, then lightning lifts the hammer | 2 |

---

## 6. Exact on-screen quotes and where each comes from

| On-screen text | Strip | Fact-check item |
|---|---|---|
| "Over 19 million players" | EPIC ON X, 6 DEC | F2, OFFICIAL |
| "Your locker isn’t going anywhere." | EPIC, FORTNITE STATUS | F5, OFFICIAL |
| "what lies beyond it is a mystery. For now…" | EPIC, LAUNCH POST | F7, OFFICIAL |
| "each with its own winner" | EPIC, UPDATE NOTES | F10, OFFICIAL |
| "sealed until the first player anywhere in the world reaches 22 wins in a row" | EPIC, UPDATE NOTES | F14, OFFICIAL |

The text on each pill must match this table letter for letter. Every other label, counter, tag and stamp on screen is listed in section 4 of the fact-check.

---

## 7. Claim check, line by line

| Line | What it claims | Status | Fact-check item |
|---|---|---|---|
| L01 | Fortnite Infinite is out and has new things | Official | F1 |
| L02 | The seal on number 1 lasted less than 1 day | Confirmed (Dexerto and others) | F15 |
| L03 | Over 19 million players joined the finale, a Fortnite record | Official (Epic's post on X) | F2 |
| L04, L05 | It is not called Chapter 8; the name is Fortnite Infinite | Confirmed | F3 |
| L06 | The infinity sign is a sideways 8 | Confirmed as a fact about the shape. We do not say Epic meant it | F4 |
| L07 | The locker carries over | Official | F5 |
| L08 | Barrier Bay has 14 new locations | Confirmed | F6 |
| L09, L10 | First Battle Royale map that is not an island; a giant wall cuts it off from a bigger continent | Confirmed, with Epic's description | F7 |
| L11, L12 | A first-person mode exists; it is a separate 100-player Zero Build mode | Official. The LIMITED-TIME MODE tag is on screen | F8 |
| L13 | Third person stays | Confirmed | F9 |
| L14, L15 | The storm can split into separate safe zones, each with its own winner | Official. "Solos and Duos, at random" is on screen | F10 |
| L16, L17, L18 | A win makes you an Infinite; you drop into a match already underway with your winning loadout and extra shield | Official | F11 |
| L19 | The landing shockwave opens locked chests and vaults | Official | F12 |
| L20, L21 | Infinite Vaults and Infinite Towers hold Infinite-rarity weapons, the strongest versions of this season's guns | Official | F13 |
| L23 | Thor's hammer was sealed until someone, anywhere, won 22 in a row | Official | F14 |
| L24 | Players did it on the first night | Confirmed. Epic's in-game news confirms the unlock. Nobody is named | F15 |
| L25 | 1 win is enough to lift it now | Confirmed. "while your Run is active" is on screen | F16 |

Nothing in the video is a theory or a leak, so the THEORY and LEAK chips are not used. If a later edit adds a guess (for example about the wall), it must carry the right chip.

---

## 8. Left out on purpose

- **Who broke the seal.** Creator Realms' squad posted the first clip and says it was first. Epic has named nobody, so the video names nobody.
- **"In about 5 and a half hours".** That is arithmetic from 2 confirmed clock times, and no outlet states it. The 2 times are on the timeline bar; the gap is not written out or spoken.
- **The performer at the finale.** Not named and not drawn. The claim is only the player count.
- **19.4 million.** A third-party tracker's number, not Epic's.
- **How many zones the storm splits into, how often, and how many players are left when an Infinite lands.** Not published by Epic.
- **Where the hammer is on the map.** Sources conflict.
- **What is behind the wall, and whether it opens.** That was fn01. Here the wall is only "it cuts the map off from a bigger continent".
- **Runs, Infinite Levels, Infinite Anchors, Sprites, Wall Walkers, the new guns by name, the Battle Pass and Ranked.** True, but there is no room. They could be a part 2.
- **"Shoot while sprinting".** Only one gun does it, and it is easy to get wrong.
- **Any season end date.** Leak only.

## 9. If the mix runs past 58 s, cut in this order

1. L21 "They're the strongest versions of this season's guns." (show its sub-line and the vault room during L20)
2. L05 "It's Fortnite Infinite." (the banner already says it)
3. L13 "Third person stays." (keep the green tag on screen at the end of L12)
4. L10 "A giant wall cuts it off from a bigger continent." (run the pull-back to the east under the second half of L09)

Swap, if the team prefers the more cautious count: L03 can read "Over 18 million players joined the finale, a Fortnite record." Then change the counter to "18,000,000+", the yellow bar to "OVER 18 MILLION", the slab to "18 MILLION AT THE FINALE", and drop the quote pill.

---

## 10. TikTok caption

Everything new in Fortnite Infinite: Season 1, counted down in 60 seconds. Number 1 was locked behind a 22-win streak, and it lasted less than a day. Which change is the best? Comment 1 to 9. Checked on 7 December 2026. #fortnite #fortniteinfinite #barrierbay #fortnitenews #gaming
