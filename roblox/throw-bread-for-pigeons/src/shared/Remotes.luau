--!strict
-- Remotes: one place that lists every RemoteEvent / RemoteFunction. The server creates them,
-- clients wait for them. Use Remotes.event("Name") / Remotes.func("Name") on either side.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Remotes = {}

Remotes.EVENTS = {
	"StopThrow", -- client -> server: stop the power meter now
	"ThrowResult", -- server -> thrower: distance, district, luck and the bird that came
	"BreadFlight", -- server -> everyone: draw someone's bread flying down the street
	"State", -- server -> client: full player state after a change
	"Notify", -- server -> client: small toast message
	"Announce", -- server -> everyone: big banner for very rare catches
	"Offline", -- server -> client: cash your birds earned while you were away
}

Remotes.FUNCTIONS = {
	"StartThrow", -- client -> server: start the meter, returns timing info
	"Action", -- client -> server: shop, pets, rebirth, codes (returns ok, message)
	"GetState", -- client -> server: initial state
}

local folder: Folder

if RunService:IsServer() then
	local existing = ReplicatedStorage:FindFirstChild("Remotes")
	if existing and existing:IsA("Folder") then
		folder = existing
	else
		folder = Instance.new("Folder")
		folder.Name = "Remotes"
		folder.Parent = ReplicatedStorage
	end
	for _, name in Remotes.EVENTS do
		if not folder:FindFirstChild(name) then
			local e = Instance.new("RemoteEvent")
			e.Name = name
			e.Parent = folder
		end
	end
	for _, name in Remotes.FUNCTIONS do
		if not folder:FindFirstChild(name) then
			local f = Instance.new("RemoteFunction")
			f.Name = name
			f.Parent = folder
		end
	end
else
	folder = ReplicatedStorage:WaitForChild("Remotes") :: Folder
end

function Remotes.event(name: string): RemoteEvent
	return folder:WaitForChild(name) :: RemoteEvent
end

function Remotes.func(name: string): RemoteFunction
	return folder:WaitForChild(name) :: RemoteFunction
end

return Remotes
