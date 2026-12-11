-- run: luau tests/test_formula.luau   (from the game folder)
local Config = require("../src/shared/Config")
local Formula = require("../src/shared/Formula")
local Rolls = require("../src/shared/Rolls")

local passed, failed = 0, 0
local function ok(cond, what)
	if cond then
		passed += 1
	else
		failed += 1
		print("FAIL " .. what)
	end
end
local function near(actual, expected, tol, what)
	ok(math.abs(actual - expected) <= tol, ("%s: expected ~%s, got %s"):format(what, tostring(expected), tostring(actual)))
end

-- every species points at a real rarity, every rarity has species
for _, s in Config.SPECIES do
	ok(Config.RARITY_BY_ID[s.rarity] ~= nil, "species rarity exists: " .. s.id)
end
for _, r in Config.RARITIES do
	ok(Config.SPECIES_BY_RARITY[r.id] ~= nil and #Config.SPECIES_BY_RARITY[r.id] > 0, "rarity has birds: " .. r.id)
end
-- tiers are ordered common -> rare
for _, list in { Config.RARITIES, Config.MUTATIONS, Config.SIZES } do
	for i = 2, #list do
		ok(list[i].oneIn > list[i - 1].oneIn, "tier order " .. list[i].id)
	end
end
-- districts and breads increase
for i = 2, #Config.DISTRICTS do
	local a, b = Config.DISTRICTS[i - 1], Config.DISTRICTS[i]
	ok(b.start > a.start and b.luck > a.luck and b.value > a.value, "district grows " .. b.name)
end
for i = 2, #Config.BREADS do
	ok(Config.BREADS[i].price > Config.BREADS[i - 1].price and Config.BREADS[i].luck > Config.BREADS[i - 1].luck, "bread grows " .. Config.BREADS[i].id)
end

-- meter goes 0 -> 1 -> 0
local p = Config.THROW.meterPeriod
near(Formula.meterPosition(0), 0, 1e-9, "meter start")
near(Formula.meterPosition(p / 2), 1, 1e-9, "meter top")
near(Formula.meterPosition(p / 4), 0.5, 1e-9, "meter half")
near(Formula.meterPosition(p), 0, 1e-9, "meter loops")
ok(Formula.isPerfect(1) and not Formula.isPerfect(0.5), "perfect zone")
ok(Formula.power(1) > Formula.power(0.92) * 1.2, "perfect bonus")
near(Formula.power(0), Config.THROW.minPower, 1e-9, "empty meter power")

-- distance
local base = { arm = 1, rebirths = 0, meter = 1, variance = 0.5, lucky = false }
near(Formula.throwDistance(base), 40 * 1.25, 0.2, "first perfect throw = 50 m")
local far = table.clone(base)
far.arm = 10
ok(Formula.throwDistance(far) > Formula.throwDistance(base) * 4, "arm 10 throws much farther")
local lucky = table.clone(base)
lucky.lucky = true
near(Formula.throwDistance(lucky), Formula.throwDistance(base) * Config.THROW.luckyDistance, 0.3, "lucky throw")

-- districts
ok(Formula.districtIndex(0) == 1, "district at 0")
ok(Formula.districtIndex(29.9) == 1, "district before plaza")
ok(Formula.districtIndex(30) == 2, "district plaza")
ok(Formula.districtIndex(1e9) == #Config.DISTRICTS, "last district")
near(Formula.worldOffset(0), Config.STREET_START, 1e-9, "world offset start")
near(Formula.worldOffset(30), Config.STREET_START + Config.DISTRICT_LENGTH, 1e-6, "world offset plaza")
ok(Formula.worldOffset(1e12) <= Formula.streetLength() + 1e-6, "world offset capped")
local last = 0
for d = 0, 130000, 250 do
	local w = Formula.worldOffset(d)
	ok(w >= last, "world offset never goes backwards at " .. d)
	last = w
end
ok(Formula.flightTime(1e9) <= 5.5 and Formula.flightTime(1) >= 1.4, "flight time bounds")
-- distanceAtOffset undoes worldOffset (inside the street)
for _, d in { 0, 5, 29, 30, 74, 151, 600, 1234, 9999, 25000, 61000, 100000 } do
	near(Formula.distanceAtOffset(Formula.worldOffset(d)), d, 1e-6 * math.max(1, d), "distanceAtOffset round trip " .. d)
end
ok(Formula.distanceAtOffset(0) == 0, "distanceAtOffset before the street")
local lastD = 0
for s = 0, Formula.streetLength(), 37 do
	local d = Formula.distanceAtOffset(s)
	ok(d >= lastD, "distanceAtOffset never goes backwards at " .. s)
	lastD = d
end

-- luck
local l1 = Formula.luck({ district = 1, bread = "crumbs", luckLevel = 0, rebirths = 0 })
near(l1, 1, 1e-9, "base luck")
local l2 = Formula.luck({ district = 12, bread = "cosmic", luckLevel = 10, rebirths = 2, lucky = true, eventLuck = 2 })
local d12, cosmic = Config.DISTRICTS[12].luck, Config.BREAD_BY_ID.cosmic.luck
near(l2, d12 * cosmic * (1 + 10 * Config.LUCK.perLevel) * (1 + 2 * Config.REBIRTH.luckBonus) * Config.THROW.luckyLuck * 2, 1e-6, "stacked luck")

-- rolls: first-throw minimum rarity, odds roughly right at base luck
local rng = Rolls.seeded(42)
for _ = 1, 50 do
	local r = Formula.rollBird(1, rng, 1, "Rare")
	ok(Config.RARITY_ORDER[Config.SPECIES_BY_ID[r.s].rarity] >= Config.RARITY_ORDER.Rare, "min rarity respected")
end
local counts = {}
local N = 200000
for _ = 1, N do
	local r = Formula.rollBird(1, rng)
	local rar = Config.SPECIES_BY_ID[r.s].rarity
	counts[rar] = (counts[rar] or 0) + 1
end
local odds = Rolls.tierOdds(Config.RARITIES, 1)
for id, pr in odds do
	local got = (counts[id] or 0) / N
	ok(math.abs(got - pr) < 0.01 + pr * 0.25, ("rarity %s odds %.4f vs %.4f"):format(id, got, pr))
end
-- luck shifts rolls toward rare
local rareCount = 0
for _ = 1, 20000 do
	local r = Formula.rollBird(200, rng)
	if Config.RARITY_ORDER[Config.SPECIES_BY_ID[r.s].rarity] >= Config.RARITY_ORDER.Legendary then
		rareCount += 1
	end
end
ok(rareCount > 20000 * 0.5, "luck 200 gives mostly Legendary+ (" .. rareCount .. ")")

-- base chance: sums to 1 over all combinations
local total = 0
for _, s in Config.SPECIES do
	for _, m in Config.MUTATIONS do
		for _, z in Config.SIZES do
			total += Formula.baseChance(s.id, m.id, z.id)
		end
	end
end
near(total, 1, 1e-9, "all combos add up to 100%")

-- income
local pet = { id = "p1", s = "pigeon", m = "None", z = "Normal", d = 1 }
near(Formula.petIncome(pet), 1, 1e-9, "plain pigeon earns $1/s")
local fancy = { id = "p2", s = "mayor", m = "Gold", z = "Big", d = 3 }
near(Formula.petIncome(fancy), 1 * 60 * 2 * 1.5 * Config.DISTRICTS[3].value, 1e-6, "golden big mayor pigeon")
ok(Formula.petName(fancy) == "Golden Big Mayor Pigeon", "pet name: " .. Formula.petName(fancy))
ok(Formula.petName(pet) == "Pigeon", "plain pet name")

local pets = {}
for i = 1, 8 do
	table.insert(pets, { id = "p" .. i, s = "pigeon", m = "None", z = "Normal", d = i })
end
local coop = Formula.coopIds(pets, 5)
ok(#coop == 5 and coop[1] == "p8" and coop[5] == "p4", "coop keeps the best 5")
local inc = Formula.income({ pets = pets, slots = 5, rebirths = 2, index = { pigeon = true }, eventIncome = 2 })
local expected = 0
for i = 4, 8 do
	expected += Config.DISTRICTS[i].value
end
near(inc, expected * 2 * 1.02 * 2, 1e-6, "income with rebirths, index and event")

-- prices and rebirth
ok(Formula.armCost(1) == Config.ARM.cost, "first arm price")
ok(Formula.armCost(10) > Formula.armCost(9), "arm price grows")
ok(Formula.slotCost(Config.SLOTS.start) == Config.SLOTS.cost, "first slot price")
ok(Formula.luckCost(0) == Config.LUCK.cost, "first luck price")
ok(Formula.rebirthDistrict(0) == Config.REBIRTH.firstDistrict, "first rebirth district")
ok(Formula.rebirthDistrict(99) == Config.REBIRTH.maxDistrict, "rebirth district capped")
ok(Formula.rebirthCost(0) == Config.REBIRTH.cost and Formula.rebirthCost(2) > Formula.rebirthCost(1), "rebirth price grows")
ok(Formula.offlineEarnings(10, 60) == 0, "no offline cash for a short break")
ok(Formula.offlineEarnings(10, 3600) == 18000, "offline cash for an hour")
ok(Formula.offlineEarnings(10, 1e9) == 10 * 0.5 * 8 * 3600, "offline cash capped")

print(("test_formula: %d passed, %d failed"):format(passed, failed))
if failed > 0 then
	error("tests failed")
end
