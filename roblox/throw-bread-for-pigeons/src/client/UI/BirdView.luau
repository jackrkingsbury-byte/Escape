-- BirdView: a small 3D picture of a bird inside a ViewportFrame (used by menus and the reveal).

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local PetModels = require(Shared:WaitForChild("PetModels"))

local BirdView = {}

-- pet = { s = species id, m = mutation id, z = size id }; silhouette = draw it all black (not found yet)
function BirdView.make(parent: Instance, pet: any, props: { [string]: any }?, silhouette: boolean?): (ViewportFrame, Model?)
	local frame = Instance.new("ViewportFrame")
	frame.BackgroundTransparency = 1
	frame.Size = UDim2.fromScale(1, 1)
	frame.Ambient = Color3.fromRGB(200, 200, 210)
	frame.LightColor = Color3.fromRGB(255, 250, 240)
	frame.LightDirection = Vector3.new(-1, -1.4, -1)
	if props then
		for k, v in props do
			(frame :: any)[k] = v
		end
	end
	frame.Parent = parent
	local species = Config.SPECIES_BY_ID[pet.s]
	if not species then
		return frame, nil
	end
	-- sizes are shown by the label, not by making the picture bigger
	local model = PetModels.build(species.look :: any, if pet.m and pet.m ~= "None" then pet.m else nil, 1)
	if silhouette then
		for _, d in model:GetDescendants() do
			if d:IsA("BasePart") then
				d.Color = Color3.fromRGB(30, 26, 40)
				d.Material = Enum.Material.SmoothPlastic
				d.Reflectance = 0
				d.Transparency = if d.Name == "Root" then 1 else 0
			elseif d:IsA("Sparkles") or d:IsA("ParticleEmitter") then
				d:Destroy()
			end
		end
	end
	model:PivotTo(CFrame.Angles(0, math.rad(25), 0)) -- face the camera, turned a little
	model.Parent = frame
	local camera = Instance.new("Camera")
	camera.FieldOfView = 40
	local cf, size = model:GetBoundingBox()
	local dist = math.max(size.X, size.Y, size.Z) * 1.55 + 2
	camera.CFrame = CFrame.lookAt(cf.Position + Vector3.new(0, size.Y * 0.15, -dist), cf.Position)
	camera.Parent = frame
	frame.CurrentCamera = camera
	return frame, model
end

function BirdView.spin(model: Model?, angle: number)
	if model then
		model:PivotTo(CFrame.Angles(0, angle, 0))
	end
end

return BirdView
