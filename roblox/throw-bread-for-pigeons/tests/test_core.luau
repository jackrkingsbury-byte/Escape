-- run: luau tests/test_core.luau   (from the game folder)
local NumberFormat = require("../src/shared/NumberFormat")
local Rolls = require("../src/shared/Rolls")

local passed, failed = 0, 0
local function eq(actual, expected, what)
	if actual == expected then
		passed += 1
	else
		failed += 1
		print(("FAIL %s: expected %s, got %s"):format(what, tostring(expected), tostring(actual)))
	end
end
local function near(actual, expected, tol, what)
	if math.abs(actual - expected) <= tol then
		passed += 1
	else
		failed += 1
		print(("FAIL %s: expected ~%s, got %s"):format(what, tostring(expected), tostring(actual)))
	end
end

-- NumberFormat
eq(NumberFormat.short(0), "0", "short 0")
eq(NumberFormat.short(7), "7", "short 7")
eq(NumberFormat.short(7.25), "7.25", "short 7.25")
eq(NumberFormat.short(12.5), "12.5", "short 12.5")
eq(NumberFormat.short(999), "999", "short 999")
eq(NumberFormat.short(1000), "1K", "short 1000")
eq(NumberFormat.short(1234), "1.23K", "short 1234")
eq(NumberFormat.short(15300000), "15.3M", "short 15.3M")
eq(NumberFormat.short(999999), "999K", "short 999999 is cut, not rounded up")
eq(NumberFormat.short(1e6), "1M", "short 1e6")
eq(NumberFormat.short(1e15), "1Qa", "short 1e15")
eq(NumberFormat.short(250e9), "250B", "short 250B")
eq(NumberFormat.short(-4500), "-4.5K", "short negative")
eq(NumberFormat.cash(2500), "$2.5K", "cash")
eq(NumberFormat.commas(1234567), "1,234,567", "commas")
eq(NumberFormat.commas(100), "100", "commas small")
eq(NumberFormat.time(125), "2:05", "time")
eq(NumberFormat.time(3725), "1:02:05", "time hours")
eq(NumberFormat.odds(0.001), "1 in 1K", "odds")

-- Rolls
local tiers = {
	{ id = "Common", oneIn = 1 },
	{ id = "Rare", oneIn = 10 },
	{ id = "Epic", oneIn = 100 },
}
local odds = Rolls.tierOdds(tiers, 1)
near(odds.Epic, 0.01, 1e-9, "epic odds luck 1")
near(odds.Rare, 0.99 * 0.1, 1e-9, "rare odds luck 1")
near(odds.Common + odds.Rare + odds.Epic, 1, 1e-9, "odds sum to 1")
local lucky = Rolls.tierOdds(tiers, 50)
near(lucky.Epic, 0.5, 1e-9, "epic odds luck 50")
near(lucky.Rare, 0.5 * 0.85, 1e-9, "rare capped at 85% of the remainder")
near(lucky.Common + lucky.Rare + lucky.Epic, 1, 1e-9, "lucky odds sum to 1")

local rng = Rolls.seeded(12345)
local counts = { Common = 0, Rare = 0, Epic = 0 }
local N = 200000
for _ = 1, N do
	local t = Rolls.rollTier(tiers, 1, rng)
	counts[t.id] += 1
end
near(counts.Epic / N, 0.01, 0.002, "simulated epic rate")
near(counts.Rare / N, 0.099, 0.004, "simulated rare rate")

local r2 = Rolls.seeded(7)
local lo, hi = 1, 0
for _ = 1, 10000 do
	local x = r2()
	lo = math.min(lo, x)
	hi = math.max(hi, x)
end
eq(lo >= 0 and hi < 1, true, "seeded rng stays in [0,1)")
local picks = { a = 0, b = 0 }
local items = { { id = "a", w = 3 }, { id = "b", w = 1 } }
for _ = 1, 40000 do
	local it = Rolls.weighted(items, function(i) return i.w end, r2)
	picks[it.id] += 1
end
near(picks.a / 40000, 0.75, 0.01, "weighted pick")

print(("core tests: %d passed, %d failed"):format(passed, failed))
if failed > 0 then error("tests failed") end
