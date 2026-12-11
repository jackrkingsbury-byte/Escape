--!strict
-- PetAnimator: makes every pet model in a folder gently bob and turn, and cycles the colours of
-- Rainbow pets. Runs only on each player's own screen (cheap, and nothing to send over the network).
-- Pets must have an attribute "BaseCFrame" (CFrame) set by the server: where they stand.

local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local PetModels = require(game:GetService("ReplicatedStorage"):WaitForChild("Shared"):WaitForChild("PetModels"))

local PetAnimator = {}

type Tracked = { model: Model, base: CFrame, phase: number, rainbow: { BasePart }? }

local tracked: { [Model]: Tracked } = {}

local function track(model: Model)
	if tracked[model] then
		return
	end
	local base = model:GetAttribute("BaseCFrame")
	if typeof(base) ~= "CFrame" then
		return
	end
	local rainbow: { BasePart }? = nil
	if model:GetAttribute("Rainbow") then
		local parts = {}
		for _, d in model:GetDescendants() do
			if d:IsA("BasePart") and d:GetAttribute("Body") then
				table.insert(parts, d)
			end
		end
		rainbow = parts
	end
	tracked[model] = { model = model, base = base, phase = math.random() * math.pi * 2, rainbow = rainbow }
	model:GetAttributeChangedSignal("BaseCFrame"):Connect(function()
		local t = tracked[model]
		local b = model:GetAttribute("BaseCFrame")
		if t and typeof(b) == "CFrame" then
			t.base = b
		end
	end)
	model.Destroying:Connect(function()
		tracked[model] = nil
	end)
end

function PetAnimator.watch(folder: Instance)
	local function consider(inst: Instance)
		if inst:IsA("Model") and inst:GetAttribute("Pet") then
			-- the model's attributes and parts may arrive a moment later
			task.defer(function()
				if inst:GetAttribute("BaseCFrame") == nil then
					inst:GetAttributeChangedSignal("BaseCFrame"):Wait()
				end
				track(inst)
			end)
		end
	end
	for _, d in folder:GetDescendants() do
		consider(d)
	end
	folder.DescendantAdded:Connect(consider)
end

-- only birds near the camera move, about 30 times a second (8 coops x 25 birds adds up)
local NEAR = 170
local STEP = 1 / 30
local acc = 0
RunService.RenderStepped:Connect(function(dt: number)
	acc += dt
	if acc < STEP then
		return
	end
	acc = 0
	local camera = Workspace.CurrentCamera
	local eye = if camera then camera.CFrame.Position else Vector3.zero
	local t = os.clock()
	for model, info in tracked do
		if not model.Parent then
			tracked[model] = nil
			continue
		end
		if (info.base.Position - eye).Magnitude > NEAR then
			continue
		end
		local bob = math.abs(math.sin(t * 3 + info.phase)) * 0.6
		local sway = math.sin(t * 1.3 + info.phase) * 0.25
		model:PivotTo(info.base * CFrame.new(0, bob, 0) * CFrame.Angles(0, sway, 0))
		if info.rainbow then
			for i, p in info.rainbow do
				p.Color = PetModels.rainbowColor(t, i * 0.07)
			end
		end
	end
end)

return PetAnimator
