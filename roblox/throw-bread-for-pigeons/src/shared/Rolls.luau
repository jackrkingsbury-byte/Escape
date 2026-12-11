--!strict
-- Rolls: the random parts of hatching, written so they can be tested outside Roblox.
-- Every function takes `rng`, a function returning a number in [0, 1). In the game that is
-- Random.new():NextNumber; in tests it is a seeded generator.
--
-- Tier tables are arrays ordered from MOST common to RAREST:
--   { { id = "Common", oneIn = 1 }, { id = "Rare", oneIn = 10 }, ... }
-- A roll goes from the rarest tier down: each tier gets one try with chance (1/oneIn) * luck
-- (capped), and if every try misses you get the first (most common) tier. This is how luck can
-- multiply the chance of rare things without ever making the odds add up to more than 100%.

local Rolls = {}

export type Tier = { id: string, oneIn: number, [string]: any }
export type Rng = () -> number

Rolls.MAX_TIER_CHANCE = 0.85

-- chance that a single try for this tier succeeds, given luck (luck 1 = base odds)
function Rolls.tierTryChance(tier: Tier, luck: number): number
	if tier.oneIn <= 1 then
		return 1
	end
	return math.min(Rolls.MAX_TIER_CHANCE, (1 / tier.oneIn) * math.max(luck, 0))
end

function Rolls.rollTier(tiers: { Tier }, luck: number, rng: Rng): Tier
	for i = #tiers, 2, -1 do
		local tier = tiers[i]
		if rng() < Rolls.tierTryChance(tier, luck) then
			return tier
		end
	end
	return tiers[1]
end

-- exact probability of ending on each tier (for the odds shown in menus and for tests)
function Rolls.tierOdds(tiers: { Tier }, luck: number): { [string]: number }
	local odds = {}
	local remaining = 1
	for i = #tiers, 2, -1 do
		local p = remaining * Rolls.tierTryChance(tiers[i], luck)
		odds[tiers[i].id] = p
		remaining -= p
	end
	odds[tiers[1].id] = remaining
	return odds
end

-- weighted pick from { { weight = 5, ... }, ... }
function Rolls.weighted<T>(items: { T }, weightOf: (T) -> number, rng: Rng): T
	local total = 0
	for _, item in items do
		total += math.max(0, weightOf(item))
	end
	local r = rng() * total
	for _, item in items do
		local w = math.max(0, weightOf(item))
		if r < w then
			return item
		end
		r -= w
	end
	return items[#items]
end

-- a small deterministic generator for tests and the balance simulation (xorshift32)
function Rolls.seeded(seed: number): Rng
	local state = math.floor(seed) % 4294967296
	if state == 0 then
		state = 2463534242
	end
	return function(): number
		state = bit32.bxor(state, bit32.lshift(state, 13))
		state = bit32.bxor(state, bit32.rshift(state, 17))
		state = bit32.bxor(state, bit32.lshift(state, 5))
		return state / 4294967296
	end
end

return Rolls
