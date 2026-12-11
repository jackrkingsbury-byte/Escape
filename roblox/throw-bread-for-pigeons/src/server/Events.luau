--!strict
-- Events: the "IN THIS TOWN…" server rules. Every few minutes one random rule takes over the
-- whole server (double luck, farther throws, double cash...). Clients read two Workspace
-- attributes: TownEvent (the event id, "" when none) and TownEventEnds (server time it ends).

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local Config = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Config"))

local Events = {}

local currentId = ""
local endsAt = 0
local token = 0

function Events.current(): Config.TownEvent?
	if currentId ~= "" and Workspace:GetServerTimeNow() < endsAt then
		return Config.EVENT_BY_ID[currentId]
	end
	return nil
end

-- multiplier for "luck", "distance", "income", "mutation" or "lucky" (1 when no event)
function Events.mult(key: string): number
	local e = Events.current()
	if not e then
		return 1
	end
	local v = (e :: any)[key]
	return if type(v) == "number" then v else 1
end

local function clear(myToken: number)
	if myToken ~= token then
		return
	end
	currentId = ""
	Workspace:SetAttribute("TownEvent", "")
	Workspace:SetAttribute("TownEventEnds", 0)
end

function Events.start(id: string?, seconds: number?)
	local list = Config.EVENTS
	local pick = if id then Config.EVENT_BY_ID[id] else list[math.random(1, #list)]
	if not pick then
		return false
	end
	token += 1
	local myToken = token
	local duration = seconds or Config.EVENT_TIMING.duration
	currentId = pick.id
	endsAt = Workspace:GetServerTimeNow() + duration
	Workspace:SetAttribute("TownEventEnds", endsAt)
	Workspace:SetAttribute("TownEvent", pick.id)
	task.delay(duration, clear, myToken)
	return true
end

function Events.run()
	Workspace:SetAttribute("TownEvent", "")
	Workspace:SetAttribute("TownEventEnds", 0)
	task.spawn(function()
		local timing = Config.EVENT_TIMING
		task.wait(timing.firstDelay)
		while true do
			if not Events.current() then
				Events.start(nil)
			end
			task.wait(timing.duration + math.random(timing.gapMin, timing.gapMax))
		end
	end)
end

return Events
