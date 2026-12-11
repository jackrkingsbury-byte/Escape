# Throw Bread for Pigeons

*In this town… a pigeon is mayor.*

This is a Roblox game made for the In This Town TikTok channel. You throw bread down a long street, and a bird swoops in to eat it. The farther the bread flies, the rarer the bird. Your best birds sit in your coop and earn cash every second. You spend that cash to throw even farther.

The street has 12 districts. Each one is a town rule from the videos: Snooze Lane, Freeze Dance Square, Limbo Bridge, Don't Blink Alley, Five Lanterns Market, HUSS Boulevard and more. Every few minutes an **"IN THIS TOWN…"** event changes the rules for the whole server, for example *"all bread is golden"* (double luck) or *"everybody goes out partying"* (double cash).

## Try it in 2 minutes

1. Install **Roblox Studio** from <https://create.roblox.com>. It is free.
2. Download **`ThrowBreadForPigeons.rbxlx`** from this folder. Then double-click it. It opens in Studio.
3. Press **Play** (or F5).
4. **Hold the yellow THROW button**, and let go when the bar reaches the yellow **PERFECT** end. On a computer you can also hold **E** or hold the left mouse button.

The first throw is always perfect and always brings at least a Rare bird.

In Studio, a toast says *"Progress is not saved here"*. That is normal. Saving only works once the game is published (see below).

### Test commands (Studio only)

Type these in the chat while playing in Studio. They do nothing in the real game.

| Command | What it does |
|---|---|
| `/cash 1000000` | Gives you cash |
| `/arm 30` | Sets Arm Strength to level 30 (longer throws) |
| `/luck 20` | Sets Lucky Feathers to level 20 |
| `/event golden` | Starts a town event now (`golden`, `gravity`, `party`, `blink`, `mayor`) |
| `/give mayor Galaxy Colossal 12` | Gives you a bird: species, mutation, size, district |
| `/rebirth` | Makes your next rebirth possible right away |
| `/reset` | Wipes your progress |

## How the game works

- **Throw.** Holding the button fills a power meter that goes up and down. Let go at the top for a PERFECT throw, which flies 25% farther. About 1 throw in 25 is a **LUCKY THROW**: 2.5 times farther and twice the luck.
- **Birds.** Each catch rolls three things. These are the base chances; luck makes the rare ones more likely:
  - **Rarity** (from Common up to Secret, which is 1 in 50,000)
  - **Mutation** (Golden, Blinkless, Diamond, Rainbow, Galaxy)
  - **Size** (Big up to Colossal)
- **Luck.** Farther districts, better bread, Lucky Feathers, rebirths and events all multiply your luck.
- **Coop.** Your best birds sit in your coop on the plaza and earn cash every second. You start with 5 spots and can buy up to 25. You can carry 60 birds. When your bag is full, the worst spare bird is sold for you.
- **Shop.**
  - **Arm Strength** makes you throw farther.
  - **Lucky Feathers** gives you more luck.
  - **Coop Space** adds spots in your coop.
  - **10 breads** each give you more luck. You buy a bread once, then throw it for free.
- **Rebirth** ("move to a new town"). You need to reach Don't Blink Alley and pay some cash. Each rebirth gives you +50% cash, +10% luck and +10% distance forever. You keep your birds. Each rebirth after that needs one district farther.
- **Index.** You get +2% cash for every different bird you have ever caught. There are 29 to find.
- **Welcome back.** Your birds keep earning at half speed while you are away, for up to 8 hours.
- **Rare catch banners.** The whole server sees a banner when someone catches a Legendary, a Rainbow, a Colossal, or anything rarer than 1 in 5,000.
- **Leaderboard.** A board on the plaza shows the 10 longest throws of all time.

### Codes

Players type these in the **CODES** menu. Each code works once per player. Put them in your videos.

| Code | Reward |
|---|---|
| `INTHISTOWN` | $500 and double luck for 10 minutes |
| `PIGEON` | $250 |
| `HUSS` | Double cash for 15 minutes |
| `MAYOR` | Double luck for 5 minutes |

To add or change codes, edit `CODES` in `src/shared/Config.luau`.

## Publish it

1. In Studio: **File → Publish to Roblox**. Give it the name *Throw Bread for Pigeons* and a short description, for example: *"Throw bread, catch rare birds, become the pigeon mayor. In this town… a pigeon is mayor."*
2. Turn saving on: **Home → Game Settings → Security → Enable Studio Access to API Services**, then **Save**. Saving and the leaderboard use this.
3. In the Creator Dashboard, fill in the **Maturity & Compliance questionnaire**. This game has no violence and no paid random items, so it should get the lowest rating.
4. Add an **icon** and at least one **thumbnail**. Ready-made ones are in the `marketing` folder: `icon.png` (512×512) and `thumbnail.png` (1920×1080). Roblox only recommends games that have a custom thumbnail.
5. Set the game to **Public**.

**Who sees a new game.** At first, Roblox only shows new games to players aged 16 and older. To be shown to younger players too, a game needs enough engaged players first, or it can pay for a faster review. So the first players will mostly come from your TikTok. Put the game link in your bio, show the codes in videos, and film rare catches.

### Thumbnail tips

The ones in `marketing` follow these tips. To change them, edit `marketing/source/thumb.html`, then run `node marketing/source/render.js`; it needs Playwright. These tips come from what works for the top games right now:

- Mostly **red, orange and yellow**, very bright.
- **One big character or bird** in front, with a surprised face. For example, a giant golden pigeon wearing a top hat, plus a flying piece of bread.
- **Three words at most**, in huge letters: **THROW BREAD!** or **1 IN 50,000?!**
- Make a new thumbnail when you add an update. Players notice the change.

## Change the numbers

All the numbers are in **`src/shared/Config.luau`**: birds, chances, prices, districts, breads, events, codes and rebirth costs. Change them there, and nothing else needs to change. `tools/sim.luau` simulates a player who always buys the best upgrade. It shows how fast someone would reach each district:

```
luau tools/sim.luau 8 7      # 8 hours of play, random seed 7
```

With the current numbers, the simulated player reaches Don't Blink Alley in about 12 minutes and does a first rebirth in about 13 minutes. They reach the last district in about an hour and a half. Real players are slower, maybe about twice as slow.

## For developers

The place file is built from the code with [Rojo](https://rojo.space) (version 7):

```
rojo build default.project.json --output ThrowBreadForPigeons.rbxlx
```

To edit live in Studio, run `rojo serve`, then connect with the Rojo Studio plugin.

`tools/check.sh` runs every check, then rebuilds the place file:

- the unit tests
- a syntax check
- a Roblox type check with [luau-lsp](https://github.com/JohnnyMorganz/luau-lsp)

It needs [luau](https://github.com/luau-lang/luau) and rojo, and luau-lsp is optional. Tell it where your tools are, like this:

```
LUAU_TOOLS=/path/to/luau/bin LUAU_LSP=/path/to/luau-lsp tools/check.sh
```

How the code is laid out:

| Folder | What is in it |
|---|---|
| `src/shared` | `Config` (all the numbers), `Formula` (all the maths), `Rolls`, `NumberFormat`, `PetModels` (birds built from parts), `Remotes` |
| `src/server` | the main server script (throws, shop, rebirth, codes, income), `DataService` (saving), `World` (builds the whole town from parts), `Events`, `Leaderboard` |
| `src/client` | `Thrower` (meter, flight camera), `Flights`, `Effects`, `PetAnimator`, `State`, and `UI/` (HUD, menus, reveal card) |
| `tests` | unit tests for the maths and the chances |

**Who decides what.** The server decides everything that matters: how far you throw, which bird you get, what you pay. The client only shows it. A hacked client can't give itself birds or cash. The whole map, every bird and every menu is built from code, so there are no uploaded images, models or sounds to lose.
