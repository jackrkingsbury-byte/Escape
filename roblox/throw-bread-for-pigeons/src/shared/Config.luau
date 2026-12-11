--!strict
-- Config: every number and name in the game lives here, so balancing never needs code changes.
-- Pure data (no Roblox types), so the unit tests and the economy simulation can load it too.
-- Colours are { r, g, b } with 0-255 values.

local Config = {}

Config.GAME_NAME = "Throw Bread for Pigeons"
Config.TAGLINE = "In this town… a pigeon is mayor."

------------------------------------------------------------------------------------------------
-- Rolls. Every list is ordered from most common to rarest. "oneIn" is the base chance (1 in N),
-- "mult" multiplies how much cash a bird earns. Luck multiplies the chance of every rare tier.
------------------------------------------------------------------------------------------------

Config.RARITIES = {
	{ id = "Common", oneIn = 1, mult = 1, color = { 196, 200, 210 } },
	{ id = "Uncommon", oneIn = 3, mult = 2, color = { 98, 214, 102 } },
	{ id = "Rare", oneIn = 10, mult = 5, color = { 70, 150, 255 } },
	{ id = "Epic", oneIn = 40, mult = 15, color = { 176, 88, 255 } },
	{ id = "Legendary", oneIn = 250, mult = 60, color = { 255, 176, 32 } },
	{ id = "Mythic", oneIn = 2000, mult = 300, color = { 255, 64, 110 } },
	{ id = "Secret", oneIn = 50000, mult = 3000, color = { 255, 255, 255 }, rainbow = true },
}

-- mutations use luck ^ MUTATION_LUCK_POWER (luck helps, but less than it helps rarity)
Config.MUTATION_LUCK_POWER = 0.5
Config.MUTATIONS = {
	{ id = "None", name = "", oneIn = 1, mult = 1, color = { 255, 255, 255 } },
	{ id = "Gold", name = "Golden", oneIn = 12, mult = 2, color = { 255, 200, 40 } },
	{ id = "Shadow", name = "Blinkless", oneIn = 60, mult = 3.5, color = { 178, 92, 255 } },
	{ id = "Diamond", name = "Diamond", oneIn = 200, mult = 6, color = { 140, 230, 255 } },
	{ id = "Rainbow", name = "Rainbow", oneIn = 1000, mult = 15, color = { 255, 120, 200 }, rainbow = true },
	{ id = "Galaxy", name = "Galaxy", oneIn = 8000, mult = 40, color = { 130, 100, 255 } },
}

Config.SIZE_LUCK_POWER = 0.33
Config.SIZES = {
	{ id = "Normal", name = "", oneIn = 1, mult = 1, scale = 1, color = { 255, 255, 255 } },
	{ id = "Big", name = "Big", oneIn = 8, mult = 1.5, scale = 1.35, color = { 120, 220, 255 } },
	{ id = "Huge", name = "Huge", oneIn = 60, mult = 3, scale = 1.8, color = { 90, 200, 140 } },
	{ id = "Giant", name = "Giant", oneIn = 400, mult = 6, scale = 2.4, color = { 255, 150, 60 } },
	{ id = "Colossal", name = "Colossal", oneIn = 3000, mult = 15, scale = 3.2, color = { 255, 80, 80 } },
}

------------------------------------------------------------------------------------------------
-- Birds. shape: bird / duck / owl / longbird / dragon / blob. hat: optional head accessory.
-- income is $/second before every multiplier (rarity, mutation, size, district, rebirths).
------------------------------------------------------------------------------------------------

export type Species = {
	id: string,
	name: string,
	rarity: string,
	income: number,
	look: { shape: string, body: { number }, accent: { number }, eyes: { number }?, hat: string? },
}

Config.SPECIES = {
	-- Common
	{ id = "pigeon", name = "Pigeon", rarity = "Common", income = 1, look = { shape = "bird", body = { 150, 156, 172 }, accent = { 255, 150, 60 } } },
	{ id = "sparrow", name = "Sparrow", rarity = "Common", income = 1.1, look = { shape = "bird", body = { 168, 118, 76 }, accent = { 238, 200, 128 } } },
	{ id = "duck", name = "Street Duck", rarity = "Common", income = 1.2, look = { shape = "duck", body = { 245, 245, 238 }, accent = { 255, 160, 40 } } },
	{ id = "chick", name = "Crumb Chick", rarity = "Common", income = 1.3, look = { shape = "bird", body = { 255, 226, 92 }, accent = { 255, 140, 40 } } },
	{ id = "sleepy", name = "Sleepy Pigeon", rarity = "Common", income = 1.4, look = { shape = "bird", body = { 128, 138, 170 }, accent = { 255, 150, 60 }, hat = "nightcap" } },
	-- Uncommon
	{ id = "seagull", name = "Seagull", rarity = "Uncommon", income = 1, look = { shape = "bird", body = { 246, 246, 246 }, accent = { 255, 204, 40 } } },
	{ id = "crow", name = "Crow", rarity = "Uncommon", income = 1.1, look = { shape = "bird", body = { 44, 44, 56 }, accent = { 90, 90, 104 }, eyes = { 240, 200, 60 } } },
	{ id = "bluejay", name = "Blue Jay", rarity = "Uncommon", income = 1.2, look = { shape = "bird", body = { 70, 130, 232 }, accent = { 236, 240, 255 }, hat = "crest" } },
	{ id = "party", name = "Party Pigeon", rarity = "Uncommon", income = 1.3, look = { shape = "bird", body = { 160, 160, 196 }, accent = { 255, 90, 170 }, hat = "partyhat" } },
	{ id = "mallard", name = "Mallard", rarity = "Uncommon", income = 1.4, look = { shape = "duck", body = { 128, 96, 66 }, accent = { 40, 160, 80 } } },
	-- Rare
	{ id = "cardinal", name = "Cardinal", rarity = "Rare", income = 1, look = { shape = "bird", body = { 222, 40, 44 }, accent = { 255, 170, 60 }, hat = "crest" } },
	{ id = "owl", name = "Barn Owl", rarity = "Rare", income = 1.1, look = { shape = "owl", body = { 176, 128, 82 }, accent = { 246, 214, 150 } } },
	{ id = "toucan", name = "Toucan", rarity = "Rare", income = 1.2, look = { shape = "bird", body = { 30, 30, 36 }, accent = { 255, 140, 20 }, hat = "bigbeak" } },
	{ id = "flamingo", name = "Flamingo", rarity = "Rare", income = 1.3, look = { shape = "longbird", body = { 255, 132, 184 }, accent = { 40, 40, 40 } } },
	{ id = "cool", name = "Cool Pigeon", rarity = "Rare", income = 1.4, look = { shape = "bird", body = { 150, 156, 172 }, accent = { 255, 150, 60 }, hat = "shades" } },
	-- Epic
	{ id = "peacock", name = "Peacock", rarity = "Epic", income = 1, look = { shape = "bird", body = { 30, 96, 210 }, accent = { 40, 200, 120 }, hat = "fan" } },
	{ id = "snowyowl", name = "Snowy Owl", rarity = "Epic", income = 1.1, look = { shape = "owl", body = { 245, 248, 255 }, accent = { 60, 60, 70 }, eyes = { 255, 200, 40 } } },
	{ id = "parrot", name = "Parrot", rarity = "Epic", income = 1.2, look = { shape = "bird", body = { 230, 40, 40 }, accent = { 40, 120, 255 }, hat = "crest" } },
	{ id = "detective", name = "Detective Pigeon", rarity = "Epic", income = 1.3, look = { shape = "bird", body = { 150, 150, 160 }, accent = { 120, 84, 50 }, hat = "detective" } },
	{ id = "disco", name = "Disco Pigeon", rarity = "Epic", income = 1.4, look = { shape = "bird", body = { 200, 120, 255 }, accent = { 255, 230, 80 }, hat = "shades" } },
	-- Legendary
	{ id = "mayor", name = "Mayor Pigeon", rarity = "Legendary", income = 1, look = { shape = "bird", body = { 150, 156, 172 }, accent = { 255, 200, 40 }, hat = "tophat" } },
	{ id = "phoenix", name = "Phoenix", rarity = "Legendary", income = 1.15, look = { shape = "longbird", body = { 255, 90, 30 }, accent = { 255, 220, 60 } } },
	{ id = "lantern", name = "Lantern Owl", rarity = "Legendary", income = 1.3, look = { shape = "owl", body = { 255, 170, 60 }, accent = { 255, 240, 170 }, eyes = { 255, 255, 200 } } },
	{ id = "king", name = "King Pigeon", rarity = "Legendary", income = 1.45, look = { shape = "bird", body = { 120, 80, 200 }, accent = { 255, 210, 50 }, hat = "crown" } },
	-- Mythic
	{ id = "dragon", name = "Pigeon Dragon", rarity = "Mythic", income = 1, look = { shape = "dragon", body = { 140, 150, 172 }, accent = { 255, 120, 40 } } },
	{ id = "thunder", name = "Thunderbird", rarity = "Mythic", income = 1.2, look = { shape = "longbird", body = { 40, 90, 220 }, accent = { 255, 230, 40 }, hat = "crest" } },
	{ id = "angel", name = "Angel Pigeon", rarity = "Mythic", income = 1.4, look = { shape = "bird", body = { 255, 255, 255 }, accent = { 255, 220, 120 }, hat = "halo" } },
	-- Secret
	{ id = "blinkless", name = "The Blinkless One", rarity = "Secret", income = 1, look = { shape = "owl", body = { 30, 20, 40 }, accent = { 200, 40, 255 }, eyes = { 255, 40, 80 } } },
	{ id = "breadgod", name = "Bread Spirit", rarity = "Secret", income = 1.5, look = { shape = "blob", body = { 230, 170, 90 }, accent = { 255, 240, 200 }, hat = "halo" } },
} :: { Species }

------------------------------------------------------------------------------------------------
-- Districts: the street is split into town districts. Where the bread lands decides the luck
-- and how much the bird is worth ("value"). "start" is in meters.
------------------------------------------------------------------------------------------------

export type District = {
	name: string,
	start: number,
	luck: number,
	value: number,
	rule: string,
	ground: { number },
	accent: { number },
}

Config.DISTRICTS = {
	{ name = "Bakery Street", start = 0, luck = 1, value = 1, rule = "In this town… we feed pigeons.", ground = { 214, 190, 150 }, accent = { 255, 170, 70 } },
	{ name = "Pigeon Plaza", start = 30, luck = 1.3, value = 1.5, rule = "In this town… a pigeon is mayor.", ground = { 190, 190, 200 }, accent = { 120, 130, 160 } },
	{ name = "Snooze Lane", start = 75, luck = 1.7, value = 2.2, rule = "In this town… nobody wakes up.", ground = { 96, 104, 150 }, accent = { 170, 180, 255 } },
	{ name = "Freeze Dance Square", start = 150, luck = 2.2, value = 3.2, rule = "In this town… freeze when the music stops.", ground = { 120, 210, 230 }, accent = { 255, 90, 200 } },
	{ name = "Limbo Bridge", start = 300, luck = 2.9, value = 4.6, rule = "In this town… you go under, never over.", ground = { 150, 110, 80 }, accent = { 255, 210, 60 } },
	{ name = "Hide & Seek Park", start = 600, luck = 3.8, value = 6.6, rule = "In this town… someone is always hiding.", ground = { 96, 176, 80 }, accent = { 60, 120, 50 } },
	{ name = "Don't Blink Alley", start = 1200, luck = 5, value = 9.5, rule = "In this town… you can't blink.", ground = { 70, 60, 80 }, accent = { 255, 60, 90 } },
	{ name = "Five Lanterns Market", start = 2500, luck = 6.6, value = 14, rule = "In this town… five lanterns stay lit.", ground = { 170, 70, 50 }, accent = { 255, 190, 80 } },
	{ name = "Gravity Hill", start = 5000, luck = 8.7, value = 20, rule = "In this town… gravity takes breaks.", ground = { 150, 120, 200 }, accent = { 120, 255, 230 } },
	{ name = "HUSS Boulevard", start = 10000, luck = 11.5, value = 29, rule = "In this town… everybody goes out partying.", ground = { 40, 30, 60 }, accent = { 255, 60, 220 } },
	{ name = "Mayor's Rooftops", start = 25000, luck = 15, value = 42, rule = "In this town… the mayor sees everything.", ground = { 120, 110, 100 }, accent = { 255, 210, 60 } },
	{ name = "Cloud Town", start = 60000, luck = 20, value = 60, rule = "In this town… the bread never lands.", ground = { 236, 244, 255 }, accent = { 150, 200, 255 } },
} :: { District }

-- every district is drawn this many studs long, so far districts don't need a huge map
Config.DISTRICT_LENGTH = 300
-- the street starts this far in front of the launch pad
Config.STREET_START = 40

------------------------------------------------------------------------------------------------
-- Breads: bought once with cash, then thrown for free. Better bread = more luck.
------------------------------------------------------------------------------------------------

export type Bread = { id: string, name: string, price: number, luck: number, color: { number }, shape: string }

Config.BREADS = {
	{ id = "crumbs", name = "Crumbs", price = 0, luck = 1, color = { 222, 184, 120 }, shape = "crumb" },
	{ id = "toast", name = "Toast", price = 600, luck = 1.3, color = { 214, 150, 80 }, shape = "slice" },
	{ id = "bagel", name = "Bagel", price = 10000, luck = 1.7, color = { 200, 140, 70 }, shape = "ring" },
	{ id = "croissant", name = "Croissant", price = 160000, luck = 2.2, color = { 236, 170, 70 }, shape = "loaf" },
	{ id = "baguette", name = "Baguette", price = 2.4e+06, luck = 2.9, color = { 222, 160, 80 }, shape = "stick" },
	{ id = "pretzel", name = "Pretzel", price = 3.6e+07, luck = 3.8, color = { 160, 90, 40 }, shape = "ring" },
	{ id = "donut", name = "Sprinkle Donut", price = 5.6e+08, luck = 5, color = { 255, 140, 200 }, shape = "ring" },
	{ id = "golden", name = "Golden Loaf", price = 1e+10, luck = 6.5, color = { 255, 205, 50 }, shape = "loaf" },
	{ id = "rainbow", name = "Rainbow Cake", price = 2.4e+11, luck = 8.5, color = { 255, 120, 220 }, shape = "slice" },
	{ id = "cosmic", name = "Cosmic Croissant", price = 8e+12, luck = 11, color = { 120, 90, 255 }, shape = "loaf" },
} :: { Bread }

------------------------------------------------------------------------------------------------
-- Upgrades (cost = base * growth ^ (level - 1), or ^ bought for slots)
------------------------------------------------------------------------------------------------

Config.ARM = {
	name = "Arm Strength",
	maxLevel = 70,
	baseDistance = 40, -- meters at level 1 with a full meter
	perLevel = 1.18, -- each level throws 18% farther
	cost = 30,
	growth = 1.62,
}

Config.LUCK = {
	name = "Lucky Feathers",
	maxLevel = 40,
	perLevel = 0.05, -- +5% luck per level
	cost = 500,
	growth = 1.9,
}

Config.SLOTS = {
	name = "Coop Space",
	start = 5,
	max = 25,
	cost = 400,
	growth = 2.6,
}

Config.BAG_SIZE = 60 -- birds you can keep; when full, the worst bird not in the coop is sold

------------------------------------------------------------------------------------------------
-- Throwing
------------------------------------------------------------------------------------------------

Config.THROW = {
	meterPeriod = 1.1, -- seconds for the meter to go up and back down
	perfectAt = 0.93, -- meter position (0-1) that counts as PERFECT
	perfectBonus = 1.25,
	minPower = 0.3, -- an empty meter still throws 30%
	varianceMin = 0.93,
	varianceMax = 1.07,
	luckyChance = 0.04, -- "LUCKY THROW!": much farther and luckier
	luckyDistance = 2.5,
	luckyLuck = 2,
	cooldown = 0.6, -- extra seconds after the bread lands before the next throw
	maxMeterHold = 20, -- seconds; after this the meter stops by itself
	firstThrowRarity = "Rare", -- the very first bird is at least this rare
}

------------------------------------------------------------------------------------------------
-- Rebirth ("Move to a new town")
------------------------------------------------------------------------------------------------

Config.REBIRTH = {
	firstDistrict = 7, -- reach this district (in this run) for your first rebirth
	maxDistrict = 12,
	cost = 250000, -- and pay this much cash (grows every rebirth)
	costGrowth = 7,
	incomeBonus = 0.5, -- +50% income per rebirth (adds up)
	luckBonus = 0.1,
	distanceBonus = 0.1,
}

Config.INDEX_BONUS = 0.02 -- +2% income for every different bird you have ever caught

Config.OFFLINE = {
	maxHours = 8,
	rate = 0.5, -- birds earn half while you are away
	minSeconds = 120,
}

Config.SELL_SECONDS = 25 -- selling a bird pays this many seconds of its income

------------------------------------------------------------------------------------------------
-- "IN THIS TOWN…" server events: a random town rule takes over the whole server for a while.
------------------------------------------------------------------------------------------------

export type TownEvent = {
	id: string,
	title: string,
	effect: string,
	luck: number?,
	distance: number?,
	income: number?,
	mutation: number?,
	lucky: number?,
	color: { number },
}

Config.EVENTS = {
	{ id = "golden", title = "In this town… all bread is golden.", effect = "x2 LUCK", luck = 2, color = { 255, 200, 40 } },
	{ id = "gravity", title = "In this town… gravity takes a break.", effect = "x1.5 DISTANCE", distance = 1.5, color = { 120, 255, 230 } },
	{ id = "party", title = "In this town… everybody goes out partying.", effect = "x2 CASH", income = 2, color = { 255, 60, 220 } },
	{ id = "blink", title = "In this town… nobody blinks.", effect = "x3 MUTATIONS", mutation = 3, color = { 178, 92, 255 } },
	{ id = "mayor", title = "In this town… the Mayor is watching.", effect = "x4 LUCKY THROWS", lucky = 4, color = { 255, 120, 60 } },
} :: { TownEvent }

Config.EVENT_TIMING = {
	firstDelay = 90, -- seconds after the server starts
	gapMin = 240,
	gapMax = 420,
	duration = 90,
}

-- catches at least this rare are announced to the whole server
Config.ANNOUNCE = {
	rarity = "Legendary",
	mutation = "Rainbow",
	size = "Colossal",
	oneIn = 5000, -- or anything rarer than 1 in this many
}

------------------------------------------------------------------------------------------------
-- Codes (type them in the Codes menu). Each works once per player.
------------------------------------------------------------------------------------------------

Config.CODES = {
	INTHISTOWN = { cash = 500, boost = "luck", minutes = 10, text = "x2 luck for 10 minutes and $500!" },
	PIGEON = { cash = 250, text = "$250 for bread money!" },
	HUSS = { boost = "income", minutes = 15, text = "x2 cash for 15 minutes!" },
	MAYOR = { boost = "luck", minutes = 5, text = "x2 luck for 5 minutes!" },
}

Config.BOOSTS = {
	luck = { name = "x2 Luck", mult = 2 },
	income = { name = "x2 Cash", mult = 2 },
}

------------------------------------------------------------------------------------------------
-- Lookups
------------------------------------------------------------------------------------------------

local function index<T>(list: { T }, key: string): { [string]: T }
	local map = {}
	for _, item in list do
		map[(item :: any)[key]] = item
	end
	return map
end

Config.RARITY_BY_ID = index(Config.RARITIES, "id")
Config.MUTATION_BY_ID = index(Config.MUTATIONS, "id")
Config.SIZE_BY_ID = index(Config.SIZES, "id")
Config.SPECIES_BY_ID = index(Config.SPECIES, "id")
Config.BREAD_BY_ID = index(Config.BREADS, "id")
Config.EVENT_BY_ID = index(Config.EVENTS, "id")

Config.RARITY_ORDER = {} :: { [string]: number }
for i, r in Config.RARITIES do
	Config.RARITY_ORDER[r.id] = i
end
Config.MUTATION_ORDER = {} :: { [string]: number }
for i, m in Config.MUTATIONS do
	Config.MUTATION_ORDER[m.id] = i
end
Config.SIZE_ORDER = {} :: { [string]: number }
for i, s in Config.SIZES do
	Config.SIZE_ORDER[s.id] = i
end

Config.SPECIES_BY_RARITY = {} :: { [string]: { Species } }
for _, s in Config.SPECIES do
	local list = Config.SPECIES_BY_RARITY[s.rarity]
	if not list then
		list = {}
		Config.SPECIES_BY_RARITY[s.rarity] = list
	end
	table.insert(list, s)
end

return Config
