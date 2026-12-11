-- Economy simulation: a greedy player who throws non-stop and always buys the cheapest thing.
-- run: luau tools/sim.luau -a [hours] [seed]     (from the game folder)
local Config = require("../src/shared/Config")
local Formula = require("../src/shared/Formula")
local Rolls = require("../src/shared/Rolls")
local NumberFormat = require("../src/shared/NumberFormat")

local args = { ... }
local HOURS = tonumber(args[1]) or 6
local SEED = tonumber(args[2]) or 7
local rng = Rolls.seeded(SEED)

local d = {
	cash = 0,
	arm = 1,
	luckLevel = 0,
	slots = Config.SLOTS.start,
	rebirths = 0,
	breadIndex = 1,
	pets = {},
	index = {},
	runBest = 1,
	nextId = 1,
	throws = 0,
}

local t = 0
local reachedAt = {}
local firstOf = {}
local log = {}
local function note(text)
	table.insert(log, ("%7s  %s"):format(NumberFormat.time(t), text))
end

local function income()
	return Formula.income({ pets = d.pets, slots = d.slots, rebirths = d.rebirths, index = d.index })
end

local function buyCheapest(): boolean
	local options = {}
	if d.arm < Config.ARM.maxLevel then
		table.insert(options, { cost = Formula.armCost(d.arm), act = function()
			d.arm += 1
		end })
	end
	if d.luckLevel < Config.LUCK.maxLevel then
		table.insert(options, { cost = Formula.luckCost(d.luckLevel), act = function()
			d.luckLevel += 1
		end })
	end
	if d.slots < Config.SLOTS.max then
		table.insert(options, { cost = Formula.slotCost(d.slots), act = function()
			d.slots += 1
		end })
	end
	local nextBread = Config.BREADS[d.breadIndex + 1]
	if nextBread then
		table.insert(options, { cost = nextBread.price, act = function()
			d.breadIndex += 1
			if d.rebirths == 0 then
				note("bought bread " .. nextBread.name)
			end
		end })
	end
	table.sort(options, function(a, b)
		return a.cost < b.cost
	end)
	local o = options[1]
	if o and d.cash >= o.cost then
		d.cash -= o.cost
		o.act()
		return true
	end
	return false
end

local END = HOURS * 3600
local nextReport = 600
while t < END do
	-- one throw
	local meter = if rng() < 0.35 then 0.93 + rng() * 0.07 else 0.55 + rng() * 0.38
	local lucky = rng() < Config.THROW.luckyChance
	local dist = Formula.throwDistance({ arm = d.arm, rebirths = d.rebirths, meter = meter, variance = rng(), lucky = lucky })
	local district = Formula.districtIndex(dist)
	local luck = Formula.luck({ district = district, bread = Config.BREADS[d.breadIndex].id, luckLevel = d.luckLevel, rebirths = d.rebirths, lucky = lucky })
	local roll = Formula.rollBird(luck, rng, 1, if d.throws == 0 then Config.THROW.firstThrowRarity else nil)
	d.throws += 1
	local pet = { id = "p" .. d.nextId, s = roll.s, m = roll.m, z = roll.z, d = district }
	d.nextId += 1
	table.insert(d.pets, pet)
	d.index[roll.s] = true
	if #d.pets > Config.BAG_SIZE then
		-- sell the worst
		table.sort(d.pets, function(a, b)
			return Formula.petIncome(a) > Formula.petIncome(b)
		end)
		local worst = table.remove(d.pets)
		d.cash += Formula.sellPrice(worst)
	end
	if district > d.runBest then
		d.runBest = district
	end
	if not reachedAt[district] or (district > d.runBest and false) then
		reachedAt[district] = t
		note(("reached %s (%s) arm %d"):format(Config.DISTRICTS[district].name, NumberFormat.meters(dist), d.arm))
	end
	local rar = Config.SPECIES_BY_ID[roll.s].rarity
	if not firstOf[rar] then
		firstOf[rar] = true
		note("first " .. rar .. ": " .. Formula.petName(roll))
	end

	local seconds = Formula.flightTime(dist) + Config.THROW.cooldown + 1.5 + 2.5
	d.cash += income() * seconds
	t += seconds

	-- save up for the rebirth once it is unlocked
	if d.runBest < Formula.rebirthDistrict(d.rebirths) then
		while buyCheapest() do
		end
	end

	if d.runBest >= Formula.rebirthDistrict(d.rebirths) and d.cash >= Formula.rebirthCost(d.rebirths) then
		d.rebirths += 1
		note(("REBIRTH %d (income was %s/s, arm %d)"):format(d.rebirths, NumberFormat.cash(income()), d.arm))
		d.cash = 0
		d.arm = 1
		d.luckLevel = 0
		d.breadIndex = 1
		d.runBest = 1
	end

	if t >= nextReport then
		note(("  income %s/s cash %s arm %d luck %d slots %d bread %s pets %d idx %d"):format(
			NumberFormat.cash(income()), NumberFormat.cash(d.cash), d.arm, d.luckLevel, d.slots, Config.BREADS[d.breadIndex].name, #d.pets, Formula.indexCount(d.index)))
		nextReport += if t < 3600 then 600 else 1800
	end
end

for _, line in log do
	print(line)
end
print(("throws %d, rebirths %d, index %d/%d"):format(d.throws, d.rebirths, Formula.indexCount(d.index), #Config.SPECIES))
