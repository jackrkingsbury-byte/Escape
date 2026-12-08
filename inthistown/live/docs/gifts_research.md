# Gifts, events and overlay hooks: research notes

Researcher pass, 2026-12-07. Nothing in the code was changed. This file is the only output.
All paths below are relative to `/home/user/Escape/inthistown/live/` unless they start with `/`.

Contents

1. Current TikTok LIVE gifts and coin prices
2. Connector and server event mapping (tiktok-live-connector 2.5.0, TikFinity)
3. Overlay map: where everything lives
4. Chat events for the AI gatekeeper
5. Claude API notes for the AI gatekeeper (server-side only)
6. Issues found and missing pieces (for the builders)

---

## 1. Current TikTok LIVE gifts and coin prices

### Sources used

Each row was checked against at least two of these.

| Key | Source | Freshness |
|---|---|---|
| EU | Euler Stream gift list, eulerstream.com/docs/tiktok-gifts-list. Gives the Type (Combo / Special Effect) and the gift ID. | updated 2026-12-07 |
| LF | liveflyer.app/gifts | Dec 2026 |
| TC | tokconnect.com/gifts | 6 Dec 2026 |
| GB | gobubbly.app/tiktok-gifts | Sep 2026 |
| TH | toktikhq.com gifts.csv. Has a `regions_offered` column. | 2026 |
| BT | bettertok.app | Dec 2025 |
| TN | GitHub BedrockLive/TNTCoin gift table | repo |
| misc | legit.ng and eklipse (Rose price), TikTok support (Heart Me), sungrove JP guide (Heart Me limit) | various |

### Requested gifts (US catalogue, Dec 2026)

| Gift (exact current name) | Coins | Gift ID(s) | Type | Sources | Notes |
|---|---:|---|---|---|---|
| Rose | 1 | 5655 | Combo | EU LF TC GB TH BT TN misc | Stable for years. |
| TikTok | 1 | 5269 | Combo | EU LF TC GB | |
| Ice Cream Cone | 1 | 5827 | Combo | EU LF TC GB TN | |
| GG | 1 | 6064 | Combo | EU LF TC GB | |
| Heart Me | 1 | 7934 | Special Effect (not combo) | EU LF TC GB, TikTok support | Sending it joins the creator's Fan Club. A JP guide says it is limited to 1 per day per host; that limit is unconfirmed. It cannot streak. |
| Finger Heart | 5 | 5487 | Combo | EU LF TC GB TN | |
| Rosa | 10 | 8913 | Combo | EU LF TC GB | |
| Friendship Necklace | 10 | 9947 | Combo | EU LF TC GB | |
| Perfume | 20 | 5658 | Combo | EU LF TC GB TN | |
| Doughnut | 30 | 5879 | Combo | EU LF TC GB TN | |
| Hat and Mustache | 99 | 6427 | Special Effect | EU LF TC GB | |
| Hand Heart | 100 | 5660, 5924 | Special Effect | EU LF TC GB TN | Current name is "Hand Heart". "Hand Hearts" is the old name (TNTCoin still uses it). Match both. |
| Corgi | 299 | 6267 | Special Effect | EU LF TC GB TN | |
| Money Gun | 500 | 7168 | Special Effect | EU LF TC GB | |
| Galaxy | 1,000 | 11046 | Special Effect | EU LF TC GB | Older lists show other IDs. **5827 is NOT Galaxy** (see section 6). |
| Lion | 29,999 | 6369 | Special Effect | EU LF TC GB TN | |
| TikTok Universe | 44,999 (US) | 9072, 9101 | Special Effect | EU LF TC | The name is "TikTok Universe", not "Universe". TC cites Tiktonomics (Jul 2026): most other countries see 34,999. A separate "TikTok Universe+" (7312) is 34,999. Match by the substring `universe`. |

### Other common cheap gifts (useful for the tier router)

- **1 coin:**
  - Heart 6247, Thumbs Up 6246, Lightning Bolt 6652, Cake Slice 6784, Love you 6890
  - Heart Puff 9967, Blow a kiss 10716, Hey there! 15670, GOAT
  - Candy Cane 5612 (seasonal)
  - and others; there are dozens of 1-coin regional and seasonal gifts
- **2-9 coins:**
  - 2: Team Bracelet
  - 5: Encore Ticket, Love in Scent, Pumpkin Pie (seasonal), Name shoutout, Overreact, Spinning Soccer
  - 9: Cheer You Up, Club Power, Super Popular
- **10 coins.** All are Combo except Style Me Up:
  - Gold Boxing Gloves 5853, Tiny Diny 6560, Hi Bear 8692, Rosa 8913, Friendship Necklace 9947
  - EWC 11108 (regional), Dolphin 12236, Heart Gaze 13300, Journey Pass 15063
  - Style Me Up 18107 (Special Effect), Slow motion 19448, DJ Vinyl, Banana Peel 59314
  - Gaming Console 1542084, Present Surprise 1542093
  - and more
- **15-30 coins:**
  - 15: Bravo!
  - 20: Let 'Em Cook, Traffic Cone, LOL, Perfume
  - 30: Doughnut, Bouquet Flower 5780, Capybara 14488

### Uncertainty (please read before hard-coding)

- **Regional and rotating.** The US catalogue alone has roughly 849 entries. Many gifts are regional (TH `regions_offered`; for example, Heart Me Flex is in 1 region and Sakura Corgi in 6) or seasonal, and TikTok rotates gifts in and out. A name in `byName` may never arrive in a given region.
- **Prices change.** Universe already differs by region (44,999 vs 34,999). Never trust a hard-coded price at runtime. Use `diamondCount` from the event. The server already does this through `normGift` and `giftCatalog`.
- **Duplicate names with different IDs.** Examples: Hand Heart 5660/5924 and Universe 9072/9101. Route by **case-insensitive, trimmed name** first, and treat the ID only as an optional extra key. Consider stripping punctuation and a trailing "s" for robustness ("Hand Hearts" == "Hand Heart").
- **Combo vs Special Effect.** Only Combo (type 1) gifts streak. Special Effect gifts arrive as single events with count 1, so a "streak total" for them is just their price.
- **Coin value** is about $0.0104 per coin bought on the web and about $0.0152 in the app. This is for context only.

### Consequences for the planned routing (byName + tiers by streak total coins)

| byName default | Price | Streak? | Note |
|---|---:|---|---|
| Rose -> accept | 1 | yes | A 30-tap Rose streak is 30 coins. If escalation applies, that is accept + nukeParty. |
| GG -> gg | 1 | yes | |
| TikTok -> tiktokSpin | 1 | yes | |
| Ice Cream Cone -> iceCream | 1 | yes | |
| Heart Me -> hearts | 1 | **no** | Special Effect, possibly once per day. It never escalates. |
| Finger Heart -> moneyRain | 5 | yes | |
| Money Gun -> moneyRain | 500 | no | 500 falls in the 99-999 tier, so escalation would make it moneyRain + megaNuke. Decide whether that is intended. |
| Rosa -> nuke | 10 | yes | |
| Friendship Necklace -> nuke | 10 | yes | |
| Galaxy -> galaxyNuke | 1000 | no | It already lands in the 1000+ tier, so the byName and tier effects coincide. |

Tier table as specified: 1-4 boost, 5-9 moneyRain, 10-29 nuke, 30-98 nukeParty, 99-999 megaNuke, 1000+ galaxyNuke.
Note the gap: 98 to 99 is intentional, so Hat and Mustache at 99 lands in megaNuke.

---

## 2. Connector and server event mapping

### 2a. tiktok-live-connector 2.5.0 (installed in `node_modules/tiktok-live-connector`)

- **No field renaming.** The library emits raw **tiktok-live-proto v3** objects (bufbuild/protobuf-ts, package `tiktok-live-proto` 0.2.4, types in `node_modules/tiktok-live-proto/dist/node/v3.d.ts`). The field names are camelCase proto names.
- **The README is stale.** Its gift example uses `data.giftDetails?.giftType` and `data.user.uniqueId`. Neither exists on the v3 objects. Trust `v3.d.ts`, not the README.
- **Dispatch** is in `dist/lib-DWhiWLli.js`, `processDecodedData`:
  - `WebcastGiftMessage`:
    - If `this.availableGifts` is an array and `data.giftId` is set, the library sets `data.extendedGiftInfo = availableGifts.find(x => x.id === data.giftId)`, then emits `gift`.
    - Note the **strict `===`**. In the catalogue `id` is a number; in the proto `giftId` is a string. So `extendedGiftInfo` will usually be `undefined` even when `enableExtendedGiftInfo` is on.
    - server.js runs with `enableExtendedGiftInfo:false` and does its own lookup in `giftCatalog` keyed by `String(id)`, which avoids this bug.
  - `WebcastSocialMessage` -> `follow` or `share` when `common.displayText.key` contains "follow" or "share", otherwise `social`.
  - Control `STREAM_ENDED`/`SUSPENDED` -> `streamEnd`.
  - Everything else goes through `WebcastEventMap`. Events include chat, member, gift, roomUser, social, like, **emote** (`WebcastEmoteChatMessage`), follow, share, streamEnd, and more.
- **Gift catalogue.** `conn.fetchAvailableGifts()` -> `RouteConfig.fetchRoomGifts` -> `gift/list/` -> `.data.gifts`.
  - This is raw TikTok web JSON in **snake_case**: `id` (number), `name`, `diamond_count`, `type`, `image.url_list[]`, and so on.

#### WebcastGiftMessage (v3) fields that matter

| Field | Type | Meaning |
|---|---|---|
| `common.msgId` | string | Unique message ID. Use it for dedup. |
| `common.createTime` | string/ms | Timestamp |
| `giftId` | **string** | Gift ID ("5655"). Compare as a string. |
| `repeatCount` | number | Running streak count. Increases on each combo event. |
| `comboCount` | number | Also present; usually equals `repeatCount`. |
| `repeatEnd` | number 0/1 | 1 on the final event of a streak |
| `groupId` | string | Identifies one streak. The key is user + gift + groupId. |
| `groupCount` | number | |
| `fanTicketCount` | number | |
| `user` | User | The sender (see below) |
| `toUser`, `toMemberId`, `toMemberNickname` | | Recipient. Matters in multi-guest/co-host LIVEs, where a gift may be for a guest rather than the host. |
| `gift` | Gift | Embedded gift details (may be partial) |
| `sendType`, `isFirstSent`, `giftVariantId`, `displayTextForAudience` | | Misc |
| `extendedGiftInfo` | object? | Added by the connector. Usually undefined (see above). |

`Gift` (embedded) fields:

| Field | Type |
|---|---|
| `id` | number |
| `name` | string |
| `diamondCount` | number (coin price per unit) |
| `type` | number (1 = combo/streakable) |
| `combo` | bool |
| `image`, `icon` | ImageModel `{urlList: string[]}` |
| other | `describe`, `duration`, `isBoxGift`, `isRandomGift`, `giftSubType` |

Field names requested in the brief:

| Brief name | v3 location |
|---|---|
| giftId | `giftId` |
| giftName | `gift.name` (falling back to the catalogue `name`) |
| diamondCount | `gift.diamondCount` (falling back to the catalogue `diamond_count`) |
| repeatCount | `repeatCount` |
| repeatEnd | `repeatEnd` (number) |
| giftType | `gift.type` |
| picture URL | `gift.image.urlList[0]`, `gift.icon.urlList[0]`, or the catalogue `image.url_list[0]` |

#### User (v3)

| Field | Notes |
|---|---|
| `id` | string |
| `nickname` | Display name |
| `displayId` | **The @handle.** There is **no `uniqueId`** in v3. |
| `avatarThumb`, `avatarMedium`, `avatarLarge` | ImageModel `{urlList}` |
| `followInfo` | `{followStatus, followerCount}` |
| others | `isFollower`, `isFollowing`, `badgeList`, `fansClub`, `secUid`, `userRole` |

#### How streaks end

From the connector README and the v3 fields:

- For `gift.type === 1` (Combo), TikTok sends **repeated** gift messages while the viewer taps. `repeatCount` increases (1, 2, 3, ...) and they share a `groupId`. When the combo window closes, a **final** message arrives with `repeatEnd = 1` and the final `repeatCount`.
- **Even a single tap produces two events:** one with `repeatEnd 0` and one with `repeatEnd 1`.
- Non-combo gifts (Special Effect: Galaxy, Money Gun, Corgi, Heart Me, ...) arrive once and are final immediately.
- **Count only the final event.** Otherwise a 10-tap streak would be counted as 1+2+...+10 = 55.
- **Timing is uncertain.** The delay between the last tap and the `repeatEnd` event is not documented. Community reports suggest a few seconds, and `repeatEnd` is sometimes lost entirely. server.js covers this with an **8000 ms fallback timer** per pending streak (it emits the best-known count) plus a 15 s `finishedStreaks` window that drops late duplicates.
  - If the overlay wants an instant reaction on the first tap (for example a small "boost" pop), that needs a separate, explicitly-marked *non-final* event type. Do not reuse `{type:'gift'}`, which must stay "final, real gift".

### 2b. server.js mapping to `{type:'gift'}`

The pipeline is: connector `gift` event -> `normGift(d)` -> `handleGift` (streak buffer) -> `emitEvent(evt,'tiktok')` -> ws broadcast.

1. **Source wiring.** `conn.on(WebcastEvent.GIFT, d => handleGift(d,'tiktok'))`. The connection is created with:
   `new TikTokLiveConnection(user, {processInitialData:false, enableExtendedGiftInfo:false, fetchRoomInfoOnConnect:true, signApiKey, ...})`.
   After connecting, `conn.fetchAvailableGifts()` fills the `giftCatalog` Map, keyed by `String(id)`.
2. **`normGift(d)`** handles both connector and TikFinity shapes:
   - `g = d.gift || d.giftDetails || {}`
   - `giftId = String(d.giftId ?? g.id ?? d.extendedGiftInfo?.id ?? '')`
   - `ext = d.extendedGiftInfo || giftCatalog.get(giftId) || {}`
   - `name = g.name || g.giftName || ext.name || d.giftName || 'Gift'`
   - `coins = g.diamondCount || g.diamond_count || ext.diamond_count || ext.diamondCount || d.diamondCount || 0`
   - `typeRaw = g.type || g.giftType || ext.type || d.giftType`. See the type-0 issue in section 6.
   - `count = max(1, d.repeatCount ?? d.repeat_count ?? 1)`
   - `streakable = Number(typeRaw)===1 || g.combo===true || !known`, where `known` means the name and type are known.
   - `final = !streakable || !!d.repeatEnd`
   - `image = firstUrl(g.image) || firstUrl(g.icon) || firstUrl(ext.image) || d.giftPictureUrl`
   - `key = ${user.id}:${giftId}:${d.groupId||''}`
   - It returns `{key, final, streakable, event:{type:'gift', id: d.common?.msgId || d.msgId, user, gift:{id, name, coins, count, totalCoins: coins*count, image?}}}`.
3. **`handleGift`:**
   - Non-final streak events update the `pendingStreaks[key]` record and reset an 8 s fallback timer.
   - A final event, or the timer firing, emits **one** event with the final count. The key then goes into `finishedStreaks` for 15 s, and late duplicates are dropped.
   - `seen()` dedups by message ID.
4. **`emitEvent(evt, origin)`** is the single safety gate:
   - Demo events are dropped while live; demo events carry `sim:true`.
   - A real event stops the demo.
   - Chat and gift IDs are prefixed with the origin.
   - Every GIFT is logged to the console.

The overlay receives:

```js
{ type:'gift', id:'tiktok:<msgId>', user:{id,name,nickname,avatar}, gift:{id:'5655', name:'Rose', coins:1, count:12, totalCoins:12, image:'https://...'} }
// sim:true only for demo
```

**`totalCoins` is the streak total.** It is the field the tier router should use.

### 2c. TikFinity source

- TikFinity runs a local WebSocket on the **same PC** at `ws://127.0.0.1:21213`.
  - Messages look like `{"event":"<name>","data":{...}}`.
  - A `{"event":"config"}` handshake message arrives on connect; ignore it.
  - Event names: `chat`, `gift`, `like`, `follow`, `share`, `social`, `member`, `roomUser`, and others.
- TikFinity's own site does not document the format. The format below comes from tik.tools docs and community repos.
- **Data is flat, TikTok-Live-Connector v1 style:**
  - Sender: `userId`, `uniqueId`, `nickname`, `profilePictureUrl`, `followRole`, `isSubscriber`, either at the top level or under `user{}`.
  - Gift fields: `giftId` (number), `giftName`, `diamondCount`, `repeatCount`, **`repeatEnd` (boolean)**, `groupId`, `giftType` (1 = combo), `giftPictureUrl`, `receiverUserId`.
  - Other fields: `msgId`, `timestamp`.
  - Chat uses **`comment`** for the text.
  - Example (tik.tools): `giftId 5655, giftName "Rose", diamondCount 1, repeatCount 12, repeatEnd true, groupId, giftType 1, user{uniqueId, nickname, userId}`.
- server.js `tikfinity.handle(event, d)` already routes chat, gift, like, follow, share and social (social when `displayType` contains follow or share) into the same `normChat` / `normGift` / `handleGift`. `normGift` reads the flat fields (`d.giftName`, `d.diamondCount`, `d.giftType`, `d.giftPictureUrl`, `d.repeatEnd`). `normUser` reads `uniqueId` and `profilePictureUrl`. TikFinity therefore produces the same `{type:'gift'}` shape, with the `tikfinity:` ID prefix.
- **Streak behaviour is the same:** repeated events, then `repeatEnd:true`. The same 8 s fallback applies.

---

## 3. Overlay map: where everything lives

The overlay is Three.js 0.170, loaded through an import map (`/node_modules/three/...`), and uses a 9:16 stage of 1080x1920.

| Concern | File | Functions / notes |
|---|---|---|
| Boot, render loop, camera | `public/game/main.js` | See the boot order and camera notes below the table. |
| Network | `public/game/net.js` | WebSocket client. Dedups by `type:id`. Has `send()`. |
| Config (client) | `public/game/config.js` | `DEFAULTS` and `normalize(raw)`. Only whitelisted keys survive (see section 6). `urlOverrides`. `loadConfig` reads `/api/config`. |
| Game logic and queue | `public/game/game.js`, `class Game` | See the Game notes below the table. |
| Gift handling hook | `game.js` `onGift(m)` | Current behaviour: `ui.banner('gift','THANK YOU NAME','FOR THE GIFT!',{img})` and `sound.fanfare()`. It calls `makeVip(v)` if coins >= `gifts.vipMinCoins` (or the value is unknown), and `startParty()` if coins >= `partyMinCoins`. **The effect router replaces or extends this function.** |
| Party | `game.js` `startParty(byName)` | Sets `partyUntil`, shows a banner, runs `sound.partyBeat`, calls `world.setParty(true)`. `update()` makes everyone dance while the party lasts. |
| Particles | `game.js` `burst(origin,count,dir)` | Uses `makeConfetti` from `/src/props.js`: one instanced InstancedMesh per burst, disposed after 4.5 s. The accept confetti is at `(0,4.9,GATE_Z+1)`. Money, hearts, ice cream and similar effects can follow this pattern, using the per-burst InstancedMesh and its dispose timing. |
| Actors | `public/game/actors.js`, `class Actor` | See the Actor notes below the table. |
| Avatars | `public/game/avatar.js` | `seedFrom(str)`. `viewerSpec(key,{vip,lod})` gives a deterministic skin, hair, outfit and accessory. VIP gets a gold suit plus `['topHat','sash','sunglasses']`. |
| Character rig (READ ONLY, pixel-locked) | `/home/user/Escape/inthistown/src/characters.js` | See the rig notes below the table. |
| Props | `/home/user/Escape/inthistown/src/props.js` | makePartyHat, makeCake, makeTable, makeChair, makeBalloon, `makeConfetti({count,t0,speed,spread,groundY,size,life,seed,colors,origin,dir})` (InstancedMesh with `.update(clock)`), makeSweatDrop, makeImpactBurst, and others. |
| World | `public/game/world.js` | See the World notes below the table. |
| DOM UI | `public/game/ui.js`, `class UI` | See the UI notes below the table. |
| Layout and z-index | `public/index.html` | See the layout notes below the table. |
| Audio | `public/game/audio.js` | See the audio notes below the table. |
| Text and profanity | `public/game/text.js` | See the text notes below the table. |
| Rules | `public/game/rules.js` | `makeRulePicker(cfg.rules)`. A rule is `{id, weight, text(p,ctx), check(v,ctx,p)->{pass,why}, when?, param?}`. There are 30 rule IDs (letterE, please, longName, emoji, saidHuss, greeting, question, caps, follower, food, love, and so on). |
| Host control page | `public/control.html` | Buttons use `data-action` (accept, deny, skip, pause, party, clear) and `data-demo` (start, stop, viewer, burst, chat, gift, biggift, like, follow, share). Per-effect **HOST** test buttons go here, plus server `CONTROL_ACTIONS` (server.js line ~395). Host effects must be labelled HOST and never shown as a viewer gift. |

**main.js:**
- Boot order: fonts, loadConfig, renderer (ACES, shadows), camera, `buildWorld`, UI, Sound, Narrator, Net, Game, then the optional bloom composer.
- Camera: `PerspectiveCamera(46, 1080/1920)`, `CAM_POS=(0,12.5,12)`, `CAM_LOOK=(0,1,-4.5)`.
- Frame loop: `pumpBuilds`, `game.update(dt)`, `world.update(t,dt)`, then the camera handheld drift and a push-in while `game.current`. **Camera shake and punch-in zoom hook in here.** Then `ui.update(camera, game.moreInfo())` and render.
- Hotkeys: a, d, s, p, m.
- `window.__overlay.inject(m)` is refused while live.

**game.js (Game):**
- `handle(m)` dispatches status, control, chat, gift, like, follow and share, and drops `sim` events while live.
- `viewer(user)` returns `{id,name,nickname,comments[],likes,followed,gifts[],giftCoins,vip,state,joinedAt,sim,display}`.
- Queue functions: `join(v)`, `vipInsertIndex()`, `makeVip(v)`, `layoutQueue()`, `spawnActor`, `removeActor`.
- `runTurn()` steps:
  1. Shift the queue and set `T={v,phase,override,decided,cancelled,verdictShown,decidedP,wake}`.
  2. Narrator "Next!".
  3. `walkTo(JUDGE)`.
  4. Phase **'speak'** (the bubble).
  5. VIP shortcut.
  6. Phase 'rule': `pickRule`, `ui.showRule`.
  7. Phase 'check': drumroll, then wait 1.4 s.
  8. Verdict: `pick.check(v, ruleCtx())` or a host override, then `ui.showWhy`.
  9. `accepted` or `denied`, then `endTurn`.
- `wait(sec,T)` runs on the game clock and resolves early when T is decided or cancelled. `say(text,minSec,T)`.
- `control(action)`: accept, deny, skip, pause, resume, togglePause, party, clear. Also `override(kind)`, `skip()`, `clearAll()`, `purgeSim()`.

**Gate sequences (game.js):**
- **`accepted(T,{vip,sayName})`:**
  1. `ui.stamp` ok/vip, then `stampOut` after 2.8 game-seconds. `sound.stamp()` and `ding()`.
  2. `world.setDoor(1)` and creak.
  3. `burst()` confetti.
  4. Dance and `crowd('cheer',3)`.
  5. `sound.hussTriplet()` and `ui.hussWords()`, plus a narrator line.
  6. `a.twirl()`.
  7. Walk through the gate to a citizen slot (`allocCitizenSlot`).
  8. `setDoor(0)` and thud.
- **`denied(T)`:**
  1. Stamp 'no' and buzzer.
  2. Surprised or shocked face.
  3. `crowd('pointLaugh')` and a narrator line.
  4. Terrified face, boing and whoosh.
  5. `a.catapult(V(side*10,0,3+..),{height:6.5,dur:1.55})`.
  6. `removeActor`.

**actors.js (Actor):**
- Builds are queued: `pumpBuilds(maxMs)` does about one build per frame.
- Fields: `pos, yaw, targetYaw, t, action, params, expr, path, motion, ch, ready, dead, scale, lift, spin`.
- Methods:
  - `rebuild(spec)`
  - `walkTo(points,{speed,face,action})`, which returns a Promise<ok>
  - `stop()`, `act(action,params)`, `faceYaw`, `faceTowards`
  - One-off motions through `_motion(dur, step(u), end)`, one at a time: `hop(h,dur)`, `catapult(to,{height,dur})` (pose `flail`, with spin), `twirl(dur)`
  - `headWorld(out,margin)`, `dispose()`
- `update(dt,camPos)` moves along the path, eases the yaw, then calls `ch.pose(action, t, params)` (with `lookAt=camPos` when `lookCam`) and `ch.face(expr, t)`.

**characters.js (rig):**
- Exports `makeCharacter(spec)`, `ACTIONS`, `EXPRESSIONS`, `WALK_SPEED=0.9`, `SPRINT_SPEED`, `REACH_PRESETS`.
- Posing is pure: `pose(action,t,params)` and `face(expr,t,{glints})`. Use `poseMix(a,ta,pa,b,tb,pb,w)` to blend.
- Joints: hips, torso, head, armL/foreArmL/handL, armR/foreArmR/handR, legL/shinL/footL, legR/shinR/footR, skirt.
- ACTIONS:
  - v1: idle, dance, dance2, walk, sit, sitSlam, slam, laugh, point, clap, cheer, surprised, shrug, think, peer, crowdSurf, walkSad, stunned, wave, sitIdle, sitStand, pointLaugh, crossArms
  - v2: haul, drag, heave, pushUp, stepUp, crouch, cower, kneel, sitWall, leanIn, hugNeck, lie, lieFront, fly, fall, backUp, sprint, charge, shove
- EXPRESSIONS: neutral, smile, grin, laugh, determined, huss, shocked, sad, smug, squint, sweat, sleepy, wink, crying, terrified, relieved, heartbroken, angry, scared.
- Params: `speed, intensity, headYaw, headPitch, lookAt, faceCam+cam, seated, reachL/reachR` (a preset or a world point), `poleL/poleR`.
- Accessories (`setAccessory(name,on)`): headphones, headphonesOn, glasses, sunglasses, mustache, beard, topHat, cap, bowtie, chain, sash, blindfold, apron, blanket, partyHat.
- **There is no crown.** A crown needs a custom mesh parented to `joints.head`.

**world.js:**
- Constants: `GATE_Z=-5`, `JUDGE=(0,0,-3.4)`, `GATE_HALF=1.3`, `LANTERN_COUNT=12`, `TERRACE_H=0.45`, `QUEUE_SLOTS` (17 serpentine slots).
- `buildWorld()` returns `{scene, lanterns, doors, torches, key, setDoor(0..1), doorOpen, setLanternsLit, pulseLantern, flareAll, setParty(on), update(t,dt)}`.
- The arch sign uses `signTexture(text1,text2)` on a plane at y=3.78. It is **internal and not exposed**.
- Lights: hemi, key directional (with shadows), rim, the square light, and 3 party point lights.
- **There is no guard or gatekeeper character.**

**ui.js (UI):**
- `setStatus`, `showPrompt`/`hidePrompt`, `showRule(text,hdr)`, `showWhy(kind,text)`, `hideRule`.
- `stamp(kind,text)` (ok/no/vip), `stampOut`, `hussWords`.
- **`bubble(actor, who, text)`** sets textContent. There is only ONE `#bubble`. Also `hideBubble`.
- `tag`/`untag`/`project`.
- `update(camera)` positions the tags and the bubble at `headWorld(0.75)`, clamped to x 370..710 and y >= 260.
- `banner(kind,big,small,{dur,img})` is queued: at most 8, shorter when backed up.
- Also `resident(name)`, stats, `setPaused`, fps.

**index.html (layout):**
- CSS vars: `--badge-top 150px`, `--card-top 286/290`, `--help-top 1478px`, `--banner-top 1290px`.
- The TikTok UI covers about 0-140 px at the top and about 1350-1920 px (chat) at the bottom.
- Z-index order: **#demo 50 (must never be covered)**, #banners 40, #sign 35, huss 31, #stamp 30 (top 790), #bubble 20.
- #help has 4 spans: "!join", "Gift = VIP pass", "Likes light lanterns", "Follow = new resident". These will need new text.
- Fonts: "ITT Luckiest" and "ITT Nunito".

**audio.js:**
- **`Sound`:**
  - WebAudio synth SFX: `_tone({type,f0,f1,dur,gain,when,attack})`, `_noise({dur,gain,when,freq,q,type})`, ding, pop, boing, buzzer, whoosh, creak, thud, stamp, drumroll, fanfare, chime, `partyBeat(dur,bpm)`.
  - Samples: only `/audio/sfx/huss_1..3.wav` (`hussTriplet`, `hussOne`, `playVoice`).
  - **No other sample files exist.** Siren, whistle, boom, ka-ching, kiss, cheer and key-click must all be synthesized.
- **`Narrator`:**
  - Engine: browser `speechSynthesis`, the Windows `/tts` route (PowerShell System.Speech; supports `?voice=&rate=`; `/tts/voices`), or auto.
  - Methods: `say(text,{rate,pitch,minTime})`, `prepare`, `stop`, `setEnabled`, `estimate`.
  - **There is a single `this.voice` and no per-call voice.** A second gatekeeper voice needs an extension, such as a `voice` option on `say()` and passing `?voice=` to `/tts`.

**text.js:**
- `BAD` list, `isBadWord`, `hasProfanity`, `cleanForDisplay(text,max)` (masks with a star; links become a link symbol), `cleanName`, `hasEmoji`, `cleanForSpeech(text,max)` (bad words become "beep", emoji are stripped), `isJoinCommand`, `esc`.
- **Pure ES module with no DOM.** server.js (ESM) can import it to filter AI input and output on the server.

---

## 4. Chat events for the AI gatekeeper

### Raw v3 `WebcastChatMessage` (connector)

| Field | Meaning |
|---|---|
| `common.msgId`, `common.createTime` | ID and time |
| `user` | User: `id`, `nickname`, `displayId`, avatars, `followInfo` |
| `content` | **The message text** |
| `emotes` | `EmoteWithIndex[]`, each `{index, emote: EmoteModel{emoteId, image{urlList}, emoteType, ...}}`. Subscriber or custom emotes inline in the text. `index` is the character position in `content`. |
| `atUser`, `mentionUsers` | Mentions |
| `contentLanguage` | Language code |
| `userIdentity` | `{isGiftGiverOfAnchor, isSubscriberOfAnchor, isMutualFollowingWithAnchor, isFollowerOfAnchor, isModeratorOfAnchor, isAnchor}`. Useful context for an AI judge, for example "has gifted before". |
| `commentQualityScores`, `commentLabelScores`, `quickChatScene`, `inputType` | Moderation and meta fields |

There is also a separate **`emote`** event (`WebcastEmoteChatMessage`: `common`, `user`, `emoteList: EmoteModel[]`), which fires for a sticker-only send. **server.js does not subscribe to it.**

TikFinity chat is flat: `comment`, `userId`, `uniqueId`, `nickname`, `profilePictureUrl`, `followRole`, `isSubscriber`, `isModerator`, and so on. There is possibly an `emotes` array; this is unverified.

### What the overlay receives today

`normChat(d)` returns `{type:'chat', id: d.common?.msgId || d.msgId, user: normUser(d.user,d), text: cleanText(d.content ?? d.comment, 300)}`.

- **Emotes are dropped.** For the procedural emote library or chat commands, add something like `emotes:[{id,index,url}]` to `normChat`. Chat commands only need `text`.
- `normUser` builds the name from `uniqueId || displayId || nickname`, which is correct for v3 (displayId). The ID is `userId || id || name`. The avatar comes from `profilePictureUrl` or the first `avatarThumb` URL.
- `userIdentity` and follow status are not passed through. The AI could use them.

### Where the overlay shows and reads a viewer's message at the gate

All of this is in `game.js`:

- **`onChat(m)`:**
  - Records the comment in `v.comments[]`.
  - Handles `!join` via `isJoinCommand` and joins according to `joinMode`.
  - **While `current.phase === 'speak'` for that viewer, it updates the gate bubble live** with `ui.bubble(...)`.
- **`runTurn()`, speak phase:**
  - `said` is the latest non-join comment from `v.comments`, or a fallback line.
  - `sayLine = "${sayName} says: ${speech}"`, where speech comes from `cleanForSpeech`.
  - `narrator.prepare(sayLine)` runs early, then after `walkTo(JUDGE)`:
    ```js
    ui.bubble(a, v.display, cleanForDisplay(said,90)); a.act('wave'); await this.say(sayLine, 3.0, T);
    ```
  - **This is the hook point for a typewriter bubble and the AI gatekeeper's reaction.** Send `{name, said, rule?, context}` to the server when the turn starts (around the `narrator.prepare` call), so the AI result is ready by the time the speak phase ends.
  - Insert the gatekeeper's reply line, and optionally a verdict suggestion, before or alongside the 'rule' phase.
  - `wait()` and `say()` already honour cancellation and host overrides through `T`.
- **The verdict stays host- and rule-driven.** `pick.check(v, ruleCtx())` returns `{pass, why}`, and host `accept`/`deny` overrides it. If the AI suggests a verdict, keep host overrides final. If the AI times out (4 s), fall back to the built-in brain and rules with no visible stall.
- **There is only one `#bubble` (z 20).** A gatekeeper speech bubble needs a second element, for example `#bubble2`, z <= 30 and below #demo (50). Position it from the guard's `headWorld()` using the same clamp logic.

---

## 5. Claude API notes for the AI gatekeeper (server-side only)

These come from the bundled claude-api skill (cached 2026-11). **@anthropic-ai/sdk is not installed** in `live/node_modules` or `../node_modules`. After `npm i @anthropic-ai/sdk`, builders must check these names against the installed SDK's types.

- **Model and thinking:**
  - `claude-opus-5-5` costs $4 / $20 per MTok (input/output). Cache reads are $0.20 per MTok. A 5-minute cache write is about 1.25 times input.
  - Thinking is **always on**. `thinking:{type:'disabled'}` and `budget_tokens` return a 400. Control it with `output_config: { effort: 'low' }`. The default effort on this model is `medium`, so set it explicitly.
  - No assistant prefill (400). Forced `tool_choice` of `any` or `tool` returns a 400. Use structured output instead.
- **Structured JSON:** `output_config: { effort:'low', format: { type:'json_schema', schema: SCHEMA } }`.
  - The SDK also has `client.messages.parse()` with `zodOutputFormat` from `@anthropic-ai/sdk/helpers/zod`, which needs `zod`. Its `parsed_output` is null on a parse failure, so guard it.
  - The schema should use `additionalProperties:false` and `required`. Still validate and clamp on the server, and run text through `text.js` `cleanForDisplay`/`cleanForSpeech` before broadcasting.
- **Prompt caching:** put `cache_control: {type:'ephemeral'}` on the system text block, which must be stable with no timestamps. The **minimum cacheable prefix on Opus 5.5 is 512 tokens**; shorter prompts silently do not cache. Check `usage.cache_read_input_tokens`.
- **Refusal fallbacks:**
  - Use `client.beta.messages.create({ ..., betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })`. The `"default"` scalar needs the `-2026-07-01` header.
  - Always check `stop_reason` before reading content. A final `stop_reason === 'refusal'` means the whole chain refused; `stop_details.category` says why. In that case use the built-in brain.
  - Fallbacks are not available on Bedrock, Vertex or Foundry (those platforms use the client-side middleware). The Batches API rejects the parameter.
- **Timeouts and retries:**
  - The TypeScript SDK `timeout` is in **milliseconds**, for example `client.messages.create({...}, { timeout: 4000 })`.
  - `maxRetries` defaults to 2 and timeouts are retried, so wall-clock time can reach `timeout x 3`. For a hard 4 s budget, set `maxRetries: 0` on the request or client, or wrap the call in an `AbortController` race.
- **Typed errors** (check most-specific first): `Anthropic.BadRequestError`, `AuthenticationError`, `NotFoundError`, `RateLimitError`, `APIConnectionError` (which includes timeouts; it is a subclass of `APIError`, so check it before `APIError`), `InternalServerError` (>= 500, which also catches 529 overloaded), and finally `APIError`. Never string-match error messages.
- **Credentials:**
  - `new Anthropic()` resolves, in order: `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, then an `ant auth login` profile.
  - Load `.env` on the server only. Never put the key in `publicConfig()` or `/api/config`, never log it, and never send it over ws.
  - Add `.env` to a new `live/.gitignore`. It is currently NOT ignored (`git check-ignore` reports not-ignored).
- **Cost estimate, 100 short reactions:**
  - Assumptions per call: about 600 cached system-prompt tokens, about 150 uncached input tokens (name, message, rule), and about 200-300 output tokens (JSON plus low-effort thinking).
  - Opus 5.5 (calculated with 250 output tokens):
    - 150 x $4/M = $0.0006
    - 600 x $0.20/M = $0.00012
    - 250 x $20/M = $0.005
    - Total about $0.006 per call, so **about $0.50-0.70 per 100**.
    - The first call in each 5-minute window also pays the cache write, about $0.003.
  - Cheaper options (only if the creator chooses them):
    - `claude-sonnet-5-5` ($2/$10): about $0.25-0.35 per 100. It supports `fallbacks:'default'`.
    - `claude-haiku-5-5` ($0.10/$0.50): about $0.02 per 100. It has **no server-side refusal fallback**, so handle `refusal` locally. Its effort also defaults to medium.
  - These are estimates. Measure them with `response.usage`.

---

## 6. Issues found and missing pieces (for the builders)

Bugs and inconsistencies (found, **not fixed**):

1. **Wrong demo Galaxy ID.** server.js `DEMO_GIFTS_BIG` lists Galaxy with ID `'5827'`, which is **Ice Cream Cone**. Galaxy is **11046**. This matters as soon as routing uses IDs. Fix: `{id:'11046', name:'Galaxy', coins:1000}`.
2. **`normGift` falsy chains.** Lines like `typeRaw = g.type || g.giftType || ext.type || d.giftType` and `coins = g.diamondCount || ...` treat a protobuf default of `0` as missing. Type 0 is a valid non-combo type. The result is that `typeRaw` can fall through to `undefined`, which makes `known=false`, so `streakable=true`. A Special Effect gift with type 0 is then buffered until the 8 s fallback instead of being emitted immediately. Fix: use `??`, or check `!== undefined`, for type.
3. **Connector `extendedGiftInfo` never matches.** The connector compares `x.id === data.giftId` (number vs string). server.js already works around this with `giftCatalog.get(String(id))`. Keep `enableExtendedGiftInfo:false`.
4. **Emotes are dropped.** `normChat` drops the chat `emotes` array, and the `emote` (sticker) event is not subscribed. Both are needed if the emote system should react to real TikTok emotes.
5. **No uniqueId in v3.** The v3 User has no `uniqueId`; `normUser` correctly falls back to `displayId`. Do not "fix" this toward the README's `uniqueId`.
6. **Gift name mismatches.** Use "Hand Heart" (accept "Hand Hearts") and "TikTok Universe" (match "universe"). Normalize names before the `byName` lookup.
7. **Money Gun escalation.** At 500 coins, escalation makes Money Gun moneyRain + megaNuke. Heart Me is non-combo and possibly once per day, so it never escalates. Confirm both with the creator.
8. **Multi-guest gifts.** A gift's `toUser`/`toMemberId` may be a co-host. Decide whether gifts to guests trigger effects; currently they all do.

Missing pieces the builders will need:

- **Config whitelist.** `public/game/config.js` `normalize()` copies only known keys. New sections (`gifts.byName`, `gifts.tiers`, `gifts.escalate`, `ai`, `judge`, `emotes`) must be added there, or the overlay will silently drop them. Server `DEFAULTS` and `deepMerge` also need defaults. `publicConfig()` must strip any AI key or secret, as it already does for `controlPin`, `signApiKey` and `_readme`.
- **No guard/gatekeeper character.** Build one with `makeCharacter(spec)` (for example uniform plus `cap` and `sunglasses`) placed near `JUDGE`/`GATE_Z`, and animate it with `pose(action,t)`/`face(expr,t)`.
- **No crown accessory.** Make a custom mesh and parent it to `ch.joints.head`. characters.js is read-only.
- **No sign API.** Showing "<name>'s TOWN" needs `world.js` to expose a `setSign(text1,text2)` that redraws `signTexture` and sets `needsUpdate`.
- **Second voice.** A gatekeeper voice needs a Narrator extension (per-call `voice`; `/tts?voice=` already works on Windows).
- **Second bubble.** There is only one `#bubble`. Add a gatekeeper bubble element.
- **Sound samples.** Only the HUSS wavs ship. Every new SFX (siren, whistle, boom, ka-ching, kiss, cheer, keyclick) must use the `_tone`/`_noise` synth in audio.js.
- **HOST test buttons.** Add them to `control.html` and to server `CONTROL_ACTIONS`. They must render as HOST, never as a viewer gift, and must never be emitted as `{type:'gift'}`.
- **Real gifts only.** The overlay must only run gift effects from `{type:'gift'}` without `sim` while live. `emitEvent` already drops demo events while live, and `Game.handle` drops `sim` events while live. Keep both gates.
- **Profanity filter on the server.** Import `public/game/text.js` in server.js to filter AI input and output.
- **Z-index rule.** Nothing new may cover `#demo` (z 50). New effect layers should be at or below z 40, and should avoid the TikTok UI zones (top 0-140 px, bottom 1350-1920 px).
- **@anthropic-ai/sdk is not installed.** Its types were not verified here; read them after installing.
- **`.env` is not gitignored.** Create `live/.gitignore` containing `.env`.
- **Streak-end latency is unknown.** Keep the 8 s fallback, and consider making it configurable (`gifts.streakFallbackMs`).
