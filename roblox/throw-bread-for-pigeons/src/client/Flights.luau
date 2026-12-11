-- Flights: draws a piece of bread flying down the street on an arc, and the bird that swoops
-- down to eat it. Purely visual and local (the server already decided where it lands).

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local PetModels = require(Shared:WaitForChild("PetModels"))

local Flights = {}

local folder = Instance.new("Folder")
folder.Name = "LocalFlights"
folder.Parent = Workspace

local function rgb(c: { number }): Color3
	return Color3.fromRGB(c[1], c[2], c[3])
end

local function piece(model: Model, size: Vector3, offset: CFrame, color: Color3, shape: Enum.PartType?): Part
	local p = Instance.new("Part")
	p.Size = size
	p.CFrame = offset
	p.Color = color
	p.Material = Enum.Material.SmoothPlastic
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.CastShadow = false
	if shape then
		p.Shape = shape
	end
	p.Parent = model
	return p
end

function Flights.makeBread(breadId: string): Model
	local bread = Config.BREAD_BY_ID[breadId] or Config.BREADS[1]
	local color = rgb(bread.color)
	local light = color:Lerp(Color3.new(1, 1, 1), 0.45)
	local model = Instance.new("Model")
	model.Name = "Bread"
	local root = piece(model, Vector3.new(0.5, 0.5, 0.5), CFrame.new(), color)
	root.Transparency = 1
	model.PrimaryPart = root
	local shape = bread.shape
	if shape == "crumb" then
		piece(model, Vector3.new(1.4, 1.4, 1.4), CFrame.new(0, 0, 0), color, Enum.PartType.Ball)
		piece(model, Vector3.new(1, 1, 1), CFrame.new(0.8, 0.3, 0.2), light, Enum.PartType.Ball)
		piece(model, Vector3.new(0.9, 0.9, 0.9), CFrame.new(-0.7, -0.2, 0.4), color, Enum.PartType.Ball)
	elseif shape == "slice" then
		piece(model, Vector3.new(3, 3, 0.7), CFrame.new(), color)
		piece(model, Vector3.new(2.4, 2.2, 0.75), CFrame.new(0, -0.15, 0), light)
	elseif shape == "ring" then
		piece(model, Vector3.new(1, 3.2, 3.2), CFrame.Angles(0, 0, math.pi / 2), color, Enum.PartType.Cylinder)
		piece(model, Vector3.new(1.05, 1.1, 1.1), CFrame.Angles(0, 0, math.pi / 2), Color3.fromRGB(40, 30, 30), Enum.PartType.Cylinder)
	elseif shape == "stick" then
		piece(model, Vector3.new(6, 1.2, 1.2), CFrame.new(), color, Enum.PartType.Cylinder)
		for i = -1, 1 do
			piece(model, Vector3.new(0.4, 0.3, 1.3), CFrame.new(i * 1.6, 0.5, 0) * CFrame.Angles(0, 0.5, 0), light)
		end
	else -- loaf
		for i = -1, 1 do
			piece(model, Vector3.new(2.2, 2.2, 2.2), CFrame.new(i * 1.1, 0, 0), color, Enum.PartType.Ball)
		end
	end
	if bread.id == "golden" or bread.id == "cosmic" or bread.id == "rainbow" then
		local sparkles = Instance.new("Sparkles")
		sparkles.SparkleColor = light
		sparkles.Parent = root
	end
	-- a soft trail behind the bread
	local a0 = Instance.new("Attachment")
	a0.Position = Vector3.new(0, 0.6, 0)
	a0.Parent = root
	local a1 = Instance.new("Attachment")
	a1.Position = Vector3.new(0, -0.6, 0)
	a1.Parent = root
	local trail = Instance.new("Trail")
	trail.Attachment0 = a0
	trail.Attachment1 = a1
	trail.Lifetime = 0.5
	trail.Color = ColorSequence.new(Color3.new(1, 1, 1), light)
	trail.Transparency = NumberSequence.new(0.2, 1)
	trail.LightEmission = 0.6
	trail.Parent = root
	model:ScaleTo(1.4)
	return model
end

function Flights.arcHeight(from: Vector3, to: Vector3): number
	return math.clamp((to - from).Magnitude * 0.16, 14, 240)
end

function Flights.positionAt(from: Vector3, to: Vector3, alpha: number): Vector3
	local h = Flights.arcHeight(from, to)
	return from:Lerp(to, alpha) + Vector3.new(0, 4 * h * alpha * (1 - alpha), 0)
end

-- flies a bread from `from` to `to` in `duration` seconds. onStep(pos, alpha) runs every frame.
-- Returns the bread model (left lying on the ground; call Flights.cleanup(model) later).
function Flights.fly(from: Vector3, to: Vector3, duration: number, breadId: string, onStep: ((Vector3, number) -> ())?, onLand: ((Model) -> ())?): Model
	local model = Flights.makeBread(breadId)
	model:PivotTo(CFrame.new(from))
	model.Parent = folder
	local started = os.clock()
	local spinAxis = Vector3.new(math.random() - 0.5, math.random() - 0.5, math.random() - 0.5).Unit
	local connection: RBXScriptConnection? = nil
	connection = RunService.RenderStepped:Connect(function()
		local alpha = math.clamp((os.clock() - started) / math.max(duration, 0.05), 0, 1)
		local pos = Flights.positionAt(from, to, alpha)
		if model.Parent then
			model:PivotTo(CFrame.new(pos) * CFrame.fromAxisAngle(spinAxis, alpha * duration * 9))
		end
		if onStep then
			onStep(pos, alpha)
		end
		if alpha >= 1 then
			if connection then
				connection:Disconnect()
			end
			if model.Parent then
				model:PivotTo(CFrame.new(to) * CFrame.Angles(0, math.random() * 6.28, 0))
			end
			if onLand then
				onLand(model)
			end
		end
	end)
	return model
end

-- a bird swoops down from the sky and lands next to the bread
function Flights.birdArrives(pet: any, at: Vector3, duration: number): Model?
	local species = Config.SPECIES_BY_ID[pet.s]
	if not species then
		return nil
	end
	local size = Config.SIZE_BY_ID[pet.z] or Config.SIZES[1]
	local model = PetModels.build(species.look :: any, if pet.m ~= "None" then pet.m else nil, size.scale)
	local target = CFrame.lookAt(at + Vector3.new(2.5, -0.6, 3), at + Vector3.new(0, -0.6, 0))
	local start = target * CFrame.new(-18, 36, 22)
	model:PivotTo(start)
	model.Parent = folder
	local started = os.clock()
	local connection: RBXScriptConnection? = nil
	connection = RunService.RenderStepped:Connect(function()
		local alpha = math.clamp((os.clock() - started) / duration, 0, 1)
		local eased = 1 - (1 - alpha) ^ 3
		local flap = math.sin(alpha * 30) * (1 - alpha) * 0.5
		if model.Parent then
			model:PivotTo(start:Lerp(target, eased) * CFrame.Angles(0, 0, flap))
		else
			alpha = 1
		end
		if alpha >= 1 and connection then
			connection:Disconnect()
		end
	end)
	return model
end

function Flights.cleanup(model: Instance?)
	if model and model.Parent then
		model:Destroy()
	end
end

return Flights
