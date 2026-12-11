--!strict
-- NumberFormat: short, readable numbers for big simulator values.
--   NumberFormat.short(1234)        --> "1.23K"
--   NumberFormat.cash(15300000)     --> "$15.3M"
--   NumberFormat.commas(1234567)    --> "1,234,567"
--   NumberFormat.time(125)          --> "2:05"
-- Pure Luau (no Roblox APIs) so it can be unit-tested outside Roblox.

local NumberFormat = {}

local SUFFIXES = { "", "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc", "Ud", "Dd", "Td", "Qad", "Qid" }

local function trim(s: string): string
	-- "12.50" -> "12.5", "12.00" -> "12"
	if string.find(s, "%.") then
		s = string.gsub(s, "0+$", "")
		s = string.gsub(s, "%.$", "")
	end
	return s
end

function NumberFormat.short(n: number): string
	if n ~= n then
		return "0"
	end
	if n == math.huge then
		return "inf"
	end
	local negative = n < 0
	local v = math.abs(n)
	if v < 1000 then
		local s
		if v >= 100 or v == math.floor(v) then
			s = tostring(math.floor(v + 0.5))
		elseif v >= 10 then
			s = trim(string.format("%.1f", v))
		else
			s = trim(string.format("%.2f", v))
		end
		return (negative and "-" or "") .. s
	end
	local tier = math.floor(math.log10(v) / 3)
	if tier >= #SUFFIXES then
		return (negative and "-" or "") .. string.format("%.2e", v)
	end
	local scaled = v / 10 ^ (tier * 3)
	-- digits are cut, not rounded, so a number is never shown bigger than it is (999,999 -> "999K")
	if scaled < 1 and tier > 0 then
		tier -= 1 -- guards against log10 rounding just below a power of 1000
		scaled = v / 10 ^ (tier * 3)
	end
	local s
	if scaled >= 100 then
		s = string.format("%.0f", math.floor(scaled))
	elseif scaled >= 10 then
		s = trim(string.format("%.1f", math.floor(scaled * 10) / 10))
	else
		s = trim(string.format("%.2f", math.floor(scaled * 100) / 100))
	end
	return (negative and "-" or "") .. s .. SUFFIXES[tier + 1]
end

function NumberFormat.cash(n: number): string
	if n < 0 then
		return "-$" .. NumberFormat.short(-n)
	end
	return "$" .. NumberFormat.short(n)
end

function NumberFormat.commas(n: number): string
	local s = tostring(math.floor(math.abs(n)))
	local out = string.reverse((string.gsub(string.reverse(s), "(%d%d%d)", "%1,")))
	out = string.gsub(out, "^,", "")
	return (n < 0 and "-" or "") .. out
end

function NumberFormat.meters(n: number): string
	return NumberFormat.short(n) .. "m"
end

function NumberFormat.time(seconds: number): string
	seconds = math.max(0, math.floor(seconds + 0.5))
	local h = math.floor(seconds / 3600)
	local m = math.floor((seconds % 3600) / 60)
	local s = seconds % 60
	if h > 0 then
		return string.format("%d:%02d:%02d", h, m, s)
	end
	return string.format("%d:%02d", m, s)
end

-- "1 in 2.5K" style odds from a probability
function NumberFormat.odds(p: number): string
	if p <= 0 then
		return "never"
	end
	if p >= 1 then
		return "always"
	end
	return "1 in " .. NumberFormat.short(1 / p)
end

return NumberFormat
