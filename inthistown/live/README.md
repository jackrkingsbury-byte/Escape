# In This Town… HUSS! HUSS! — LIVE overlay

An interactive game for your TikTok LIVE. Viewers type **!join** and become a little toy-block character.
Characters queue along a street at dusk, and every 12–18 seconds the next one walks up to the big town gate.
Their latest comment pops up in a speech bubble and a narrator reads it out. The narrator then announces a
random town rule ("In this town… only names with the letter E get in!"). The rule is **really checked** against
that viewer's name and comments, and they're either **ACCEPTED** (gate opens, confetti, dance, HUSS!) or
**DENIED** (catapulted out of town).

* **Real gifts = VIP pass.** A gifter jumps the queue in gold and gets in automatically. Big gifts (99+ coins)
  start a **TOWN PARTY**.
* **Likes** light the lanterns. **Follows** put up a "NEW RESIDENT" sign.
* **You're the boss.** Press **A** to accept, **D** to deny, **S** to skip or **P** to pause, or use the
  **control page** on your phone.
* **Never fake.** In LIVE mode the overlay only shows things that really happened on your LIVE. Test mode
  (DEMO) draws a big **DEMO** badge, and it is locked out completely while you're connected to a real LIVE.

Everything runs on **your own PC**. One small program (the "server") shows the overlay and listens to your LIVE.
It **never asks for your TikTok password** and doesn't store any login.

### What it looks like

Real screenshots from the automated test run (`node test/e2e_screens.mjs`, headless Chrome at 1080×1920). The
first twelve are DEMO mode, so the yellow DEMO badge is on every one of them.

| | | |
|---|---|---|
| ![The line fills up](docs/screens/02_queue_paused.png) | ![Walk-up with speech bubble](docs/screens/03_walkup_bubble.png) | ![The town rule](docs/screens/04_rule_card.png) |
| The line fills up (likes light the lanterns) | Next up: their comment in a bubble | The town rule, checked for real |
| ![Accepted](docs/screens/06_accepted_dance.png) | ![Denied](docs/screens/07_denied_catapult.png) | ![VIP gift](docs/screens/08_vip_gift_banner.png) |
| ACCEPTED: stamp, HUSS!, dance | DENIED: catapulted out | A gift = VIP pass to the front |
| ![VIP accepted](docs/screens/09_vip_accepted.png) | ![New resident](docs/screens/10_new_resident.png) | ![Town party](docs/screens/11_town_party.png) |
| VIPs are let straight in | A follow puts up a NEW RESIDENT sign | A big gift starts a TOWN PARTY |
| ![Real LIVE](docs/screens/15_live_real_gift.png) | ![Control page](docs/screens/12_control_phone.png) | ![Control page while live](docs/screens/16_control_live_locked.png) |
| Connected to a LIVE: no DEMO badge, only real viewers | The control page on a phone | While live, the demo buttons are locked |

Landscape (1920×1080 OBS scene): [13_landscape_1920x1080.png](docs/screens/13_landscape_1920x1080.png). The empty
start screen is [01_demo_empty.png](docs/screens/01_demo_empty.png).

---

## Contents

1. [What you need](#1-what-you-need)
2. [Install Node.js](#2-install-nodejs-one-time)
3. [Get the files](#3-get-the-files)
4. [Install the overlay's parts](#4-install-the-overlays-parts-one-time)
5. [Put your TikTok username in config.json](#5-put-your-tiktok-username-in-configjson)
6. [Test it with DEMO mode](#6-test-it-with-demo-mode-no-live-needed)
7. [Add it to TikTok LIVE Studio](#7-add-the-overlay-to-tiktok-live-studio)
8. […or add it to OBS](#8-or-add-the-overlay-to-obs-studio)
9. [Going live (every time)](#9-going-live-every-time)
10. [The control page on your phone](#10-the-control-page-on-your-phone)
11. [config.json explained](#11-configjson-explained)
12. [Troubleshooting](#12-troubleshooting)
13. [The honest small print](#13-the-honest-small-print)
14. [For developers](#14-for-developers)

---

## 1. What you need

* A **Windows 10 or 11 PC**. The overlay is 3D, but any normal gaming or school laptop GPU from the last few
  years is fine.
* **TikTok LIVE Studio** (TikTok's PC streaming app) **or OBS Studio** for streaming.
* An **internet connection** (the same one you stream with).
* A TikTok account that is **allowed to go LIVE**. See [the small print](#13-the-honest-small-print): TikTok has
  age and follower requirements. You can still build and test everything in DEMO mode without going live.

---

## 2. Install Node.js (one time)

Node.js is the free program that runs the overlay server.

1. Go to **https://nodejs.org** and download the **LTS** version (the button that says "LTS"; version 20 or
   newer). Pick the **Windows Installer (.msi)**.
2. Run it and click **Next** through everything. The default options are fine. If it offers "Tools for
   native modules", you can leave that unticked.
3. Check it worked: press the **Windows key**, type **cmd**, press **Enter**. In the black window type:

   ```
   node -v
   ```

   It should print something like `v22.12.0`. If it says "not recognized", restart the PC and try again.

---

## 3. Get the files

The overlay lives in the GitHub repository **jackrkingsbury-byte/Escape**, on the branch
**`claude/eager-bell-f71n58`**, inside the folder **`inthistown`**. The overlay itself is `inthistown/live`. It
also needs the files next to it (`inthistown/src`, `inthistown/assets`, `inthistown/audio`) because it reuses the
channel's characters, fonts and the real HUSS sound. **Keep the folder structure exactly as it is.**

> If the repository is private, you need to be signed in to a GitHub account that has access to it.

### Option A: Download ZIP (no extra programs)

1. Open https://github.com/jackrkingsbury-byte/Escape/tree/claude/eager-bell-f71n58
2. Click the green **Code** button, then **Download ZIP**.
   ⚠ The whole repository is big (well over 1 GB, because it also contains finished videos), so the download
   can take a while.
3. When it's done, right-click the ZIP and choose **Extract All…**. Extract it somewhere simple, like
   `C:\TikTok\`. Don't run it from inside the ZIP.
4. You'll get a folder like `C:\TikTok\Escape-claude-eager-bell-f71n58\`. The overlay is in
   `…\Escape-claude-eager-bell-f71n58\inthistown\live`.

### Option B: Git (smaller download, easy to update later)

Install **Git for Windows** from https://git-scm.com (use the default options). Then open **cmd** and paste these
lines one at a time:

```
cd C:\
mkdir TikTok
cd TikTok
git clone --depth 1 --filter=blob:none --sparse --branch claude/eager-bell-f71n58 https://github.com/jackrkingsbury-byte/Escape.git
cd Escape
git sparse-checkout set inthistown/live inthistown/src inthistown/assets inthistown/audio/sfx
```

This downloads only the folders the overlay needs. To update later, open cmd in `C:\TikTok\Escape` and run
`git pull`.

---

## 4. Install the overlay's parts (one time)

1. Open the `inthistown\live` folder in File Explorer.
2. Click the **address bar** at the top, type `cmd` and press **Enter**. A command window opens in that folder.
3. Type:

   ```
   npm install
   ```

   Wait until it finishes (it makes a `node_modules` folder). Warnings in yellow are normal.

You only need to do this again if you download a new version.

---

## 5. Put your TikTok username in config.json

1. In the `live` folder, right-click **config.json**, then **Open with**, then **Notepad**.
2. Find this line and put **your** TikTok username in the quotes, **without the @**:

   ```json
   "tiktokUsername": "alexlivealert",
   ```

3. **Save** (Ctrl+S).

Be careful: every setting line ends with a comma except the last one in a `{ }` block, and the quotes must be
normal `"` quotes. If you break the file, the server tells you which line to fix.

---

## 6. Test it with DEMO mode (no LIVE needed)

In the command window in the `live` folder, type:

```
npm run demo
```

You'll see a box with the addresses. **Keep this window open.** Closing it stops the overlay.

* Open **http://localhost:8787/** in Chrome or Edge to see the overlay. Click once on the page to allow sound
  (browsers block sound until you click; OBS and LIVE Studio don't need this).
* Open **http://localhost:8787/control** in another tab for the big host buttons.

Fake viewers will join, comment and send fake gifts, and there's a big **DEMO** badge on screen. Use the
**Demo / test mode** buttons on the control page to send a big gift (town party), a follow, likes and so on. Try
the hotkeys **A, D, S, P** while the overlay tab is focused.

Press **Ctrl+C** in the command window to stop.

> You can also start DEMO without the `--demo` flag: run `npm start` and press **Start demo** on the control
> page while you're not connected to a LIVE. The demo stops by itself the moment a real LIVE connects, and the
> demo buttons are locked while you're live.

---

## 7. Add the overlay to TikTok LIVE Studio

1. Start the server first (`npm start`, see [step 9](#9-going-live-every-time)).
2. Open **TikTok LIVE Studio**. Make sure your scene is **portrait / vertical** (TikTok's default).
3. In the **Sources** panel, click **Add source** (the **+**) and choose **Link** (in some versions it's called
   "Web page" or "Browser"; names change a little between updates).
4. Paste this address: `http://localhost:8787/`
5. Set the size to **1080 × 1920** if it asks. Then drag the corners so it fills the whole scene.
6. Put your camera source **above** or **below** the overlay as you like. The overlay is a full scene with sky,
   street and gate, so a small camera bubble in a corner works well.

If the overlay looks frozen or old after you change something, right-click the source and choose
**Refresh** (or remove it and add it again).

---

## 8. …or add the overlay to OBS Studio

1. In **Sources**, click **+** and choose **Browser**, then name it "Town".
2. **URL:** `http://localhost:8787/`
3. **Width:** `1080`, **Height:** `1920` (portrait, for TikTok).
   For a landscape (16:9) scene use **Width `1920`, Height `1080`**. The town is then drawn centred.
4. Tick **Control audio via OBS** so the HUSS and sound effects go into your stream mix. Leave
   "Shutdown source when not visible" **unticked**.
5. Click **OK**. To refresh later: right-click the source, **Properties**, **Refresh cache of current page**.

---

## 9. Going live (every time)

1. Open the `live` folder, click the address bar, type `cmd`, press **Enter**.
2. Type `npm start` and leave the window open.
3. Start your LIVE in TikTok LIVE Studio (or OBS and TikTok).
4. Within about 30 seconds the window says:

   ```
   >>> Connected to @yourname's LIVE (room 7xxxxxxxxxxxx). Real events only from now on.
   ```

   Before that it says `LIVE not started yet — retrying in 30 s`. That's normal. It keeps trying by itself,
   and it reconnects by itself if the connection drops.
5. Tell viewers: **"type !join to try to get into the town — gifts are a VIP pass!"** The overlay shows this
   help text too.
6. When you're done, end the LIVE and press **Ctrl+C** in the window.

---

## 10. The control page on your phone

When the server starts it prints a line like:

```
Control page on your phone (same Wi-Fi):           http://192.168.1.23:8787/control
```

1. Make sure your phone is on the **same Wi-Fi** as the PC.
2. Type that address into your phone's browser (Chrome/Safari). Add it to your home screen if you like.
3. The first time you run `npm start`, **Windows Firewall** may ask whether Node.js may use the network. Tick
   **Private networks** and click **Allow**. If you clicked "Cancel" by mistake, see
   [Troubleshooting](#12-troubleshooting).

The control page shows:

* **Status:** LIVE (green), Connecting (yellow), DEMO (purple) or Offline. It also shows whether the overlay is
  open in OBS/LIVE Studio.
* **Queue length**, citizens, lanterns, and who's at the gate.
* Big buttons: **Accept**, **Deny**, **Skip**, **Pause/Resume**, **Town party**, **Clear town**.
* Keyboard on a PC: **A** accept, **D** deny, **S** skip, **P** pause/resume.
* A list of recent events, so you can see that real chat and gifts are arriving.

Want to stop other people on your Wi-Fi from pressing buttons? Set `"controlPin": "1234"` (pick your own) in
config.json. The control page will then ask for the PIN.

---

## 11. config.json explained

JSON files can't contain comments, so here's what every setting means. You only need to change the ones you
care about. Anything you delete goes back to its default. **Restart the server** (Ctrl+C, `npm start`) and
refresh the overlay source after changing settings.

### Connection (used by the server)

| Setting | Default | What it does |
|---|---|---|
| `tiktokUsername` | `"alexlivealert"` | Your TikTok username, without the @. Leave it empty `""` to never connect (demo only). |
| `port` | `8787` | The number in `http://localhost:8787`. Only change it if something else already uses 8787; then use the new number in your overlay link too. |
| `lanAccess` | `true` | `true` lets your phone open the control page over Wi-Fi. `false` means this PC only. |
| `controlPin` | `""` | Optional PIN for the control page. Empty means no PIN. |
| `tikfinity.enabled` | `false` | Also take LIVE events from the TikFinity app (see Troubleshooting). Same as starting with `npm run tikfinity`. |
| `tikfinity.url` | `"ws://localhost:21213/"` | TikFinity's local address. You normally don't change this. |
| `signApiKey` | `""` | Optional free key from eulerstream.com, only if you keep getting "rate limit" or "sign server" errors. This is **not** a TikTok login. |

### The game (used by the overlay)

| Setting | Default | What it does |
|---|---|---|
| `joinMode` | `"any"` | `"any"`: any comment gets you in the queue. `"command"`: only comments with `!join` do. |
| `joinCommand` | `"!join"` | The word viewers type to join. |
| `timings.turnMin` / `turnMax` | `12` / `18` | Seconds between people being called to the gate (random in between, minimum 6). |
| `timings.firstCallDelay` | `2.5` | When the queue was empty, how fast the first person walks up. |
| `timings.maxQueueShown` | `8` | How many characters are drawn in the line (the rest are counted on a sign). |
| `timings.maxCitizensShown` | `24` | How many accepted citizens are drawn inside the town. |
| `timings.rejoinCooldown` | `20` | Seconds before a denied viewer may !join again. |
| `gifts.vipMinCoins` | `1` | A real gift worth at least this many coins (coins × count) is a VIP pass: front of the queue + automatic accept. |
| `gifts.partyMinCoins` | `99` | A real gift worth at least this many coins starts a TOWN PARTY. |
| `gifts.partySeconds` | `10` | How long the party lasts. |
| `likes.perLantern` | `30` | Likes needed to light the next lantern. |
| `tts.enabled` | `true` | The narrator voice on or off. (`?tts=0` on the overlay link also turns it off; press **M** on the overlay to toggle.) |
| `tts.engine` | `"auto"` | Which voice plays the narrator. `"browser"`: the browser's own speech voices. `"windows"`: the server makes the line with Windows' built-in voice and the overlay plays it like a sound effect, so it goes **into the stream audio** (OBS "Control audio via OBS"). `"auto"`: `"windows"` inside OBS, otherwise the browser voice if there is one, otherwise `"windows"`. |
| `tts.voice` | `""` | Part of a voice name, e.g. `"David"`, `"Zira"` or `"Google UK English Male"`. Empty means the default voice. |
| `tts.volume` / `rate` / `pitch` | `1` / `1.02` / `1` | Narrator loudness, speed and pitch. |
| `tts.maxChars` | `110` | Longer comments are cut before being read out. |
| `tts.readComments` | `true` | `false` means the narrator reads rules and verdicts but not viewers' comments. |
| `sound.volume` | `0.9` | Volume of the sound effects. |
| `sound.huss` | `true` | Play the real HUSS sample on ACCEPTED. |
| `sound.sfx` | `true` | Other sound effects (gate creak, boing, drum roll…). |
| `rules` | all `true` | Switch single town rules off by setting them to `false`, e.g. `"caps": false`. Seasonal rules (`winter`, `spooky`, `summer`, `love`) only appear in the right month. `hostLetter` uses your username's first letter. |
| `graphics.maxPixelRatio` | `1` | Sharpness limit. `1` is right for a 1080×1920 source. |
| `graphics.renderScale` | `1` | Lower it (e.g. `0.75`) if the overlay stutters on a weaker PC. |
| `graphics.shadows` | `true` | Soft shadows. Turn off for more speed. |
| `graphics.bloom` | `false` | Extra lantern glow (post-processing). Looks nice, costs speed. |
| `graphics.antialias` | `true` | Smooth edges. |
| `overlay.showHelp` | `true` | The on-screen help: "type !join…", "gift = VIP pass" and so on. |
| `overlay.title` | `"IN THIS TOWN… HUSS! HUSS!"` | Title text on the gate. |
| `demo.autoEvents` | `true` | `true`: DEMO mode makes up viewers, comments and gifts by itself. `false`: DEMO only shows what you send with the control page's demo buttons. |
| `demo.*PerMinute` | various | How busy DEMO mode is (fake viewers, comments, gifts, likes and follows per minute). |

---

## 12. Troubleshooting

**"node is not recognized" / "npm is not recognized"**
Node.js isn't installed or Windows hasn't noticed yet. Reinstall the LTS from nodejs.org, then restart the PC.

**`npm install` fails**
Check that you're inside the `live` folder (it contains `package.json`) and that the internet works. School
and work networks sometimes block downloads, so try at home.

**"config.json has a typo (around line X)"**
Open config.json in Notepad and look at that line and the one above it. Usually a comma is missing, there's an
extra comma before a `}`, or the quotes are curly “ ” instead of straight `"`.

**"Port 8787 is already in use"**
The server is already running in another window. Close that window (or press Ctrl+C in it) and try again.

**It keeps saying "LIVE not started yet"**
* Your LIVE must actually be running. The server only connects once TikTok shows you as live.
* Check that `tiktokUsername` is exactly your username (no @, no spaces).
* After you go live it can take up to 30 seconds to connect.

**"Can't reach TikTok"**
Check the PC's internet connection. A VPN, school network or strict firewall can block it.

**"rate limit" or "sign server" messages**
The connector uses a free outside service (Euler Stream) to open the connection, and it has limits. The server
waits and tries again by itself. If this happens a lot, create a free key at eulerstream.com and put it in
`signApiKey`, or use TikFinity (below).

**The connector stopped working after a TikTok update**
This can happen (see the small print). First try updating it: in the `live` folder run
`npm install tiktok-live-connector@latest`. Or use **TikFinity** as the event source:
1. Install and open **TikFinity** (tikfinity.zerody.one) and connect it to your LIVE there.
2. Start the overlay with `npm run tikfinity` (or set `"tikfinity": { "enabled": true, ... }` in config.json).
3. The window says `>>> Connected to TikFinity`. TikFinity's events count as real LIVE events.

**The overlay is black or says "server not connected"**
The server window must be open. Check the address is exactly `http://localhost:8787/`, then refresh the source.

**No narrator voice / no sound in the stream**
* In OBS tick **Control audio via OBS** on the browser source and check its volume in the Audio Mixer.
* The narrator uses Windows' built-in speech voices. With `tts.engine` `"auto"` (the default) the overlay
  uses the browser's voices, and inside OBS it asks the server for the voice instead so it plays **into the
  stream** like the other sounds. Some browser sources (LIVE Studio, for example) have no voices, or play them
  only on your PC speakers. If viewers can't hear the narrator, set `"engine": "windows"` under `tts` in
  config.json (or add `?narrator=windows` to the overlay link), restart the server and refresh the source.
  Capturing your **Desktop Audio** also works.
* Test the Windows voice directly: open http://localhost:8787/tts?text=hello in Chrome. You should hear (or
  download) a short WAV. http://localhost:8787/tts/voices lists the voices you can name in `tts.voice`.
* Test: open http://localhost:8787/ in Chrome, click the page once, and listen.

**The control page doesn't open on my phone**
* Phone and PC must be on the same Wi-Fi (not mobile data, not a "guest" network).
* Use the address the server printed (the `192.168…` one), not `localhost`.
* Windows Firewall may be blocking it. Press **Windows key**, type **Allow an app through Windows Firewall**,
  click **Change settings**, find **Node.js JavaScript Runtime** and tick **Private**. Your home Wi-Fi should be
  set as a *Private* network in Windows settings.

**The overlay stutters**
In config.json set `"renderScale": 0.75` and `"shadows": false` under `graphics`. Close other heavy programs.
Keep `maxPixelRatio` at `1`.

**I see "DEMO" on my real stream!**
That means the server is **not** connected to your LIVE. Look at the server window. Real LIVE mode never
shows the DEMO badge, and demo events can't run while a real LIVE is connected.

---

## 13. The honest small print

* **TikTok's LIVE rules.** TikTok decides who can go LIVE and who can receive gifts. The rules vary by country
  and change over time. Usually there's a **minimum age** (in most places you must be **18+ to go LIVE**, and
  18+ to send or receive gifts) and often a **minimum number of followers**. Access to LIVE Studio can also
  depend on your account. Check the current rules in the TikTok app (Settings, then Creator tools / LIVE
  Center). This overlay can't get around any of that. If your account can't go LIVE yet, you can still build
  and test everything in DEMO mode.
* **The connector is unofficial.** TikTok has no official public API for reading LIVE chat. The
  `tiktok-live-connector` package reads the same public chat and gift feed any viewer sees. Because it isn't
  official, **it can break when TikTok changes things.** Updating it (`npm install tiktok-live-connector@latest`)
  or switching to TikFinity usually fixes that. It isn't made or supported by TikTok.
* **What leaves your PC.** Reading a public LIVE needs no login. To open the connection, the connector asks
  TikTok's public website and a free signing service (Euler Stream) for your **username / room**. No password,
  cookies or TikTok login are ever asked for or stored by this program.
* **Viewers' privacy.** Usernames and comments are only shown on your stream (which is where they were
  written anyway). Nothing is saved to disk.
* **Gifts are never faked.** In LIVE mode only real events are shown. DEMO events carry a `sim` flag, the
  overlay draws the DEMO badge, and the server refuses to run the simulator while a real LIVE (or TikFinity) is
  connected. A gift streak (holding the gift button) is shown once, with its final count.

---

## 14. For developers

### Files

```
live/
  server.js          the server: static files, WebSocket hub, TikTok connector, TikFinity, demo simulator
  config.json        settings (see section 11)
  package.json       npm start / npm run demo / npm run tikfinity
  public/index.html  the overlay (realtime three.js scene, public/game/*.js)
  public/control.html the host control page
  test/server.test.mjs  unit tests for the server's safety rules (npm test)
  test/e2e_screens.mjs  end-to-end run in headless Chrome; writes docs/screens/*.png
  docs/screens/       screenshots used in this README
```

The server serves these **read-only**. Nothing outside `live/` is ever written:

| URL | Comes from |
|---|---|
| `/`, `/overlay` | `public/index.html` |
| `/control` | `public/control.html` |
| `/config.json`, `/api/config` | config.json merged with defaults (`controlPin` and `signApiKey` removed, `pinRequired` added) |
| `/status.json` | current status, overlay state and event counts (handy for debugging) |
| `/src/…` | `../src` (engine: characters.js, kits, lib…) |
| `/node_modules/three/…` | `live/node_modules/three`, falling back to `../node_modules/three` |
| `/node_modules/@fontsource/…` | same lookup (fonts used by the engine) |
| `/assets/…` | `../assets` (Nunito Black, Luckiest Guy) |
| `/audio/…` | `../audio` (audio files and json only, e.g. `/audio/sfx/huss_1.wav`, the real HUSS takes) |
| `/tts?text=…&rate=…&voice=…` | WAV from Windows' built-in voice (System.Speech via PowerShell, offline). Used by the overlay when `tts.engine` is `"windows"` (or `"auto"` picks it); lines are fetched a little ahead and played through WebAudio so they reach the stream mix. Returns 501 on non-Windows. `/tts/voices` lists the installed voices. |
| everything else | `public/…` |

Path traversal, dotfiles and unexpected file types return 404. Only GET/HEAD are allowed. WebSocket
connections whose `Origin` isn't this server are refused.

### Command line

```
node server.js                    connect to the LIVE in config.json
node server.js --demo             DEMO only, never connects to TikTok
node server.js --tikfinity        also listen to TikFinity (ws://localhost:21213)
node server.js --user NAME        override tiktokUsername
node server.js --port 9000        override port
node server.js --config x.json    use another settings file
node server.js --verbose          log every chat/like and connector errors
```

### Event protocol: `ws://localhost:PORT/ws`, one JSON object per message

Server to every client:

```js
{type:'config', config}                                    // sent once on connect (same as /config.json)
{type:'status', mode:'live'|'demo'|'connecting'|'offline', room?, error?,
                demoAvailable, demoAuto, sources, overlays} // last four are extras for the control page
{type:'chat',   id, user:{id, name, nickname, avatar?}, text, ts}
{type:'gift',   id, user, gift:{id, name, coins, count, totalCoins, image?}, ts}
                // coins = per gift, count = final streak count, totalCoins = coins*count
                // only sent when a streak ends (or for non-streak gifts); if TikTok's "streak end"
                // never arrives, the last state is sent 8 s after the last update
{type:'like',   user, count, total, ts}
{type:'follow', user, ts}
{type:'share',  user, ts}
{type:'control', action:'accept'|'deny'|'skip'|'pause'|'resume'|'party'|'clear'}
{type:'overlayState', connected, queue, next, citizens, lanterns, likes, current, phase, rule, paused}  // to control pages
{type:'notice', level:'info'|'error', text}               // reply to a refused request
```

`user.name` is the @handle (uniqueId) and `user.nickname` the display name. Events from the simulator also carry
`sim:true`, and status is `mode:'demo'` while it runs. When the demo stops, the server sends
`{type:'control', action:'clear'}` so the simulated people leave the screen.

Client to server (anything else is ignored; clients can't inject chat/gift/like/follow events):

```js
{type:'hello', role:'overlay'|'control'}                  // or connect to /ws?role=overlay
{type:'control', action, pin?}                            // relayed to all clients
{type:'overlay_state', waiting, queue:[names], current:{name, phase}, rule?, citizens, lanterns, likes, paused}
{type:'demo', action:'start'|'stop'|'viewer'|'chat'|'gift'|'biggift'|'like'|'follow'|'share'|'burst', pin?,
              user?, nickname?, text?, gift?:{name, coins, count}, count?}
                                                          // refused while a real LIVE is connected
{type:'demo', action:'auto', on:true|false}               // demo makes up events by itself (demo.autoEvents)
```

The optional fields on a demo message let a tester script exact content ("viewer `jessie_99` says *let me in
please*"). They only work in DEMO mode, are length-limited and cleaned, and the event still carries `sim:true`.
The same name always maps to the same simulated viewer.

### Tests

```
npm test                       unit tests (node:test): demo events carry sim:true; while a LIVE is connected
                               the server refuses demo start/gifts and drops any simulated event, even if
                               the demo flag were still set; going live stops the demo and clears the screen;
                               gift streaks are shown once; pages can't inject chat/gift events
node test/e2e_screens.mjs      starts the server, drives a scripted demo in headless Chromium (Playwright)
                               at 1080x1920 and 1920x1080, presses the control page buttons, then fakes a
                               TikFinity connection to check LIVE mode; writes docs/screens/*.png
```

The e2e script needs Playwright with Chromium (`npm i -g playwright && npx playwright install chromium`). It
uses the software renderer (SwiftShader), which is far slower than a real GPU, so its frame times are only a
worst case.

### Sources and reconnecting

* **TikTok** (`tiktok-live-connector` 2.x, which needs Node ≥ 20): a fresh connection per attempt with
  `processInitialData:false` (no replay of old chat/gifts). Messages ids are de-duplicated across reconnects.
  - LIVE not started: retry every 30 s.
  - Network or other errors: back off 5, 10, 20, 40, then 60 s (+ jitter).
  - Rate limit: wait 90 s.
  - Disconnect after a successful connection: retry after 5 s.
  - Stream ended: check every 30 s for the next LIVE.
  Both the v2 protobuf shape (`user.displayId`, `content`, `gift.diamondCount`, `repeatEnd`) and the flat v1
  shape are normalised.
* **TikFinity**: connects to `ws://localhost:21213/`, reads `{event, data}` messages (flat v1 field names) and
  retries every 5 s.
