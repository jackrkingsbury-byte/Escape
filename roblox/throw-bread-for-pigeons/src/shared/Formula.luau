--!strict
-- Formula: every game rule that is maths (throw distance, luck, bird value, prices, rebirth).
-- Pure functions, no Roblox APIs: the server uses them to decide, the client uses them to show
-- numbers, and the tests + economy simulation run them outside Roblox.

-- inside Roblox `script` exists; the command-line tests load the files by path instead
local Config = if script then require(script.Parent.Config) else require("./Config")
local Rolls = if script then require(script.Parent.Rolls) else require("./Rolls")

local Formula = {}

type Rng = () -> number

export type Pet = { id: string, s: string, m: string, z: string, d: number, t: number? }

------------------------------------------------------------------------------------------------
-- Power meter
------------------------------------------------------------------------------------------------

-- meter position (0-1) after `elapsed` seconds: goes up, then back down, forever
function Formula.meterPosition(elapsed: number): number
	local period = Config.THROW.meterPeriod
	local t = (math.max(0, elapsed) % period) / period
	if t < 0.5 then
		return t * 2
	end
	return (1 - t) * 2
end

function Formula.isPerfect(meter: number): boolean
	return meter >= Config.THROW.perfectAt
end

-- how much of the full throw you get for a meter position
function Formula.power(meter: number): number
	local m = math.clamp(meter, 0, 1)
	local p = Config.THROW.minPower + (1 - Config.THROW.minPower) * m ^ 1.5
	if Formula.isPerfect(m) then
		p *= Config.THROW.perfectBonus
	end
	return p
end

------------------------------------------------------------------------------------------------
-- Distance and districts
------------------------------------------------------------------------------------------------

function Formula.armDistance(level: number): number
	return Config.ARM.baseDistance * Config.ARM.perLevel ^ (math.max(1, level) - 1)
end

function Formula.rebirthDistanceMult(rebirths: number): number
	return 1 + Config.REBIRTH.distanceBonus * rebirths
end

function Formula.rebirthLuckMult(rebirths: number): number
	return 1 + Config.REBIRTH.luckBonus * rebirths
end

function Formula.rebirthIncomeMult(rebirths: number): number
	return 1 + Config.REBIRTH.incomeBonus * rebirths
end

function Formula.luckUpgradeMult(level: number): number
	return 1 + Config.LUCK.perLevel * level
end

export type ThrowInput = {
	arm: number,
	rebirths: number,
	meter: number,
	variance: number, -- 0..1 random number
	lucky: boolean,
	eventDistance: number?,
}

function Formula.throwDistance(input: ThrowInput): number
	local t = Config.THROW
	local variance = t.varianceMin + (t.varianceMax - t.varianceMin) * math.clamp(input.variance, 0, 1)
	local d = Formula.armDistance(input.arm) * Formula.rebirthDistanceMult(input.rebirths) * Formula.power(input.meter) * variance
	if input.lucky then
		d *= t.luckyDistance
	end
	d *= input.eventDistance or 1
	return math.floor(d * 10 + 0.5) / 10
end

-- the best distance a full, perfect, unlucky throw reaches (shown in the shop)
function Formula.maxDistance(arm: number, rebirths: number): number
	return Formula.armDistance(arm) * Formula.rebirthDistanceMult(rebirths) * Formula.power(1)
end

function Formula.districtIndex(distance: number): number
	local list = Config.DISTRICTS
	for i = #list, 1, -1 do
		if distance >= list[i].start then
			return i
		end
	end
	return 1
end

-- how far into its district a distance is (0-1)
function Formula.districtFraction(distance: number): number
	local i = Formula.districtIndex(distance)
	local list = Config.DISTRICTS
	local from = list[i].start
	local to = if list[i + 1] then list[i + 1].start else from * 2
	if to <= from then
		return 0
	end
	return math.clamp((distance - from) / (to - from), 0, 1)
end

-- studs along the street (from the launch pad) where a throw of `distance` meters lands
function Formula.worldOffset(distance: number): number
	local i = Formula.districtIndex(distance)
	return Config.STREET_START + ((i - 1) + Formula.districtFraction(distance)) * Config.DISTRICT_LENGTH
end

-- the opposite of worldOffset: how many meters a spot `studs` down the street stands for
-- (used to count up the distance while the bread flies)
function Formula.distanceAtOffset(studs: number): number
	local list = Config.DISTRICTS
	local along = (studs - Config.STREET_START) / Config.DISTRICT_LENGTH
	if along <= 0 then
		return 0
	end
	local i = math.clamp(math.floor(along) + 1, 1, #list)
	local fraction = math.clamp(along - (i - 1), 0, 1)
	local from = list[i].start
	local to = if list[i + 1] then list[i + 1].start else from * 2
	return from + (to - from) * fraction
end

function Formula.streetLength(): number
	return Config.STREET_START + #Config.DISTRICTS * Config.DISTRICT_LENGTH
end

-- seconds the bread is in the air (longer throws fly a bit longer, but never forever)
function Formula.flightTime(distance: number): number
	local studs = Formula.worldOffset(distance)
	return math.clamp(1.3 + studs / 700, 1.4, 5.5)
end

------------------------------------------------------------------------------------------------
-- Luck and rolls
------------------------------------------------------------------------------------------------

export type LuckInput = {
	district: number,
	bread: string,
	luckLevel: number,
	rebirths: number,
	lucky: boolean?,
	eventLuck: number?,
	boostLuck: number?,
}

function Formula.luck(input: LuckInput): number
	local district = Config.DISTRICTS[input.district] or Config.DISTRICTS[1]
	local bread = Config.BREAD_BY_ID[input.bread] or Config.BREADS[1]
	local luck = district.luck * bread.luck * Formula.luckUpgradeMult(input.luckLevel) * Formula.rebirthLuckMult(input.rebirths)
	if input.lucky then
		luck *= Config.THROW.luckyLuck
	end
	return luck * (input.eventLuck or 1) * (input.boostLuck or 1)
end

export type RollResult = { s: string, m: string, z: string }

function Formula.rollBird(luck: number, rng: Rng, mutationMult: number?, minRarity: string?): RollResult
	local rarity = Rolls.rollTier(Config.RARITIES :: any, luck, rng)
	if minRarity and Config.RARITY_ORDER[rarity.id] < (Config.RARITY_ORDER[minRarity] or 1) then
		rarity = Config.RARITY_BY_ID[minRarity] :: any
	end
	local pool = Config.SPECIES_BY_RARITY[rarity.id]
	local species = pool[math.clamp(math.floor(rng() * #pool) + 1, 1, #pool)]
	local mutationLuck = luck ^ Config.MUTATION_LUCK_POWER * (mutationMult or 1)
	local mutation = Rolls.rollTier(Config.MUTATIONS :: any, mutationLuck, rng)
	local size = Rolls.rollTier(Config.SIZES :: any, luck ^ Config.SIZE_LUCK_POWER, rng)
	return { s = species.id, m = mutation.id, z = size.id }
end

-- chance at base luck (1) of catching exactly this bird + mutation + size: used for "1 in X"
function Formula.baseChance(s: string, m: string, z: string): number
	local species = Config.SPECIES_BY_ID[s]
	if not species then
		return 1
	end
	local rarityOdds = Rolls.tierOdds(Config.RARITIES :: any, 1)
	local mutationOdds = Rolls.tierOdds(Config.MUTATIONS :: any, 1)
	local sizeOdds = Rolls.tierOdds(Config.SIZES :: any, 1)
	local pool = Config.SPECIES_BY_RARITY[species.rarity]
	return (rarityOdds[species.rarity] or 1) / #pool * (mutationOdds[m] or 1) * (sizeOdds[z] or 1)
end

------------------------------------------------------------------------------------------------
-- Birds and income
------------------------------------------------------------------------------------------------

function Formula.petIncome(pet: { s: string, m: string, z: string, d: number }): number
	local species = Config.SPECIES_BY_ID[pet.s]
	if not species then
		return 0
	end
	local rarity = Config.RARITY_BY_ID[species.rarity]
	local mutation = Config.MUTATION_BY_ID[pet.m] or Config.MUTATIONS[1]
	local size = Config.SIZE_BY_ID[pet.z] or Config.SIZES[1]
	local district = Config.DISTRICTS[pet.d] or Config.DISTRICTS[1]
	return species.income * rarity.mult * mutation.mult * size.mult * district.value
end

function Formula.petName(pet: { s: string, m: string, z: string }): string
	local species = Config.SPECIES_BY_ID[pet.s]
	local parts = {}
	local mutation = Config.MUTATION_BY_ID[pet.m]
	if mutation and mutation.name ~= "" then
		table.insert(parts, mutation.name)
	end
	local size = Config.SIZE_BY_ID[pet.z]
	if size and size.name ~= "" then
		table.insert(parts, size.name)
	end
	table.insert(parts, if species then species.name else "Bird")
	return table.concat(parts, " ")
end

function Formula.sellPrice(pet: Pet): number
	return math.floor(Formula.petIncome(pet) * Config.SELL_SECONDS)
end

-- ids of the birds that sit in the coop: always the best earners
function Formula.coopIds(pets: { Pet }, slots: number): { string }
	local sorted = table.clone(pets)
	table.sort(sorted, function(a: Pet, b: Pet): boolean
		local ia: number, ib: number = Formula.petIncome(a), Formula.petIncome(b)
		if ia ~= ib then
			return ia > ib
		end
		return (a.id :: string) < (b.id :: string)
	end)
	local ids = {}
	for i = 1, math.min(slots, #sorted) do
		table.insert(ids, sorted[i].id)
	end
	return ids
end

function Formula.indexCount(index: { [string]: any }): number
	local n = 0
	for id in index do
		if Config.SPECIES_BY_ID[id] then
			n += 1
		end
	end
	return n
end

function Formula.indexMult(index: { [string]: any }): number
	return 1 + Config.INDEX_BONUS * Formula.indexCount(index)
end

export type IncomeInput = {
	pets: { Pet },
	slots: number,
	rebirths: number,
	index: { [string]: any },
	eventIncome: number?,
	boostIncome: number?,
}

-- cash per second the whole coop earns
function Formula.income(input: IncomeInput): number
	local byId = {}
	for _, pet in input.pets do
		byId[pet.id] = pet
	end
	local total = 0
	for _, id in Formula.coopIds(input.pets, input.slots) do
		total += Formula.petIncome(byId[id])
	end
	return total * Formula.rebirthIncomeMult(input.rebirths) * Formula.indexMult(input.index) * (input.eventIncome or 1) * (input.boostIncome or 1)
end

------------------------------------------------------------------------------------------------
-- Prices, rebirth, offline
------------------------------------------------------------------------------------------------

-- price of the NEXT arm level when you are at `level`
function Formula.armCost(level: number): number
	return math.floor(Config.ARM.cost * Config.ARM.growth ^ (level - 1))
end

function Formula.luckCost(level: number): number
	return math.floor(Config.LUCK.cost * Config.LUCK.growth ^ level)
end

function Formula.slotCost(slots: number): number
	return math.floor(Config.SLOTS.cost * Config.SLOTS.growth ^ (slots - Config.SLOTS.start))
end

-- district you must reach (in this run) to rebirth again
function Formula.rebirthDistrict(rebirths: number): number
	return math.min(Config.REBIRTH.maxDistrict, Config.REBIRTH.firstDistrict + rebirths)
end

function Formula.rebirthCost(rebirths: number): number
	return math.floor(Config.REBIRTH.cost * Config.REBIRTH.costGrowth ^ rebirths)
end

function Formula.offlineEarnings(income: number, seconds: number): number
	local o = Config.OFFLINE
	if seconds < o.minSeconds then
		return 0
	end
	return math.floor(income * o.rate * math.min(seconds, o.maxHours * 3600))
end

return Formula
