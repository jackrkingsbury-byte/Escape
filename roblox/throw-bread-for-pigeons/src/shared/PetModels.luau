--!strict
-- PetModels: builds cute blocky creatures out of plain Parts, so the game needs no uploaded assets.
-- Used by the server (pets in pens) and by the client (hatch reveal, menus).
--
--   PetModels.build({ shape = "bird", body = {r,g,b}, accent = {r,g,b} }, "Gold", 1.4)
--
-- Shapes: "bird", "duck", "owl", "longbird", "quad", "blob", "dragon".
-- Hats: "crest", "partyhat", "nightcap", "shades", "tophat", "crown", "halo", "detective",
--       "bigbeak", "fan" (peacock tail).
-- The model faces -Z of its pivot (its LookVector), sits on the ground at the pivot, and has an
-- invisible PrimaryPart called "Root".

local PetModels = {}

type RGB = { number }
export type Look = { shape: string, body: RGB, accent: RGB, eyes: RGB?, hat: string? }

local function rgb(c: RGB?, fallback: Color3): Color3
	if not c then
		return fallback
	end
	return Color3.fromRGB(c[1], c[2], c[3])
end

local MUTATION_LOOKS: { [string]: { color: Color3?, material: Enum.Material?, reflectance: number?, transparency: number?, sparkle: Color3?, neonEyes: Color3? } } = {
	Gold = { color = Color3.fromRGB(255, 196, 36), material = Enum.Material.Metal, reflectance = 0.25, sparkle = Color3.fromRGB(255, 230, 90) },
	Shadow = { color = Color3.fromRGB(34, 26, 46), material = Enum.Material.SmoothPlastic, neonEyes = Color3.fromRGB(190, 80, 255) },
	Diamond = { color = Color3.fromRGB(150, 232, 255), material = Enum.Material.Glass, reflectance = 0.35, transparency = 0.12, sparkle = Color3.fromRGB(200, 250, 255) },
	Rainbow = { material = Enum.Material.SmoothPlastic, sparkle = Color3.fromRGB(255, 255, 255) },
	Galaxy = { color = Color3.fromRGB(44, 24, 96), material = Enum.Material.Neon, neonEyes = Color3.fromRGB(120, 220, 255), sparkle = Color3.fromRGB(170, 120, 255) },
}

local function part(model: Model, name: string, size: Vector3, cf: CFrame, color: Color3, shape: Enum.PartType?, isBody: boolean?): Part
	local p = Instance.new("Part")
	p.Name = name
	p.Size = size
	p.CFrame = cf
	p.Color = color
	p.Material = Enum.Material.SmoothPlastic
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.Anchored = true
	p.CanCollide = false
	p.CanTouch = false
	p.CanQuery = false
	p.Massless = true
	if shape then
		p.Shape = shape
	end
	if isBody then
		p:SetAttribute("Body", true)
	end
	p.Parent = model
	return p
end

local function eyes(model: Model, headCF: CFrame, spread: number, size: number, color: Color3)
	for _, side in { -1, 1 } do
		local eyeCF = headCF * CFrame.new(side * spread, size * 0.15, 0)
		part(model, "Eye", Vector3.new(size, size, size), eyeCF, color, Enum.PartType.Ball)
		local shine = part(model, "Shine", Vector3.new(size * 0.4, size * 0.4, size * 0.4), eyeCF * CFrame.new(size * 0.15, size * 0.2, -size * 0.38), Color3.new(1, 1, 1), Enum.PartType.Ball)
		shine:SetAttribute("Shine", true)
	end
end

-- each builder makes the body and returns where the head is (for hats) and how big it is
type Builder = (Model, Color3, Color3, Color3) -> (CFrame, number)
local builders: { [string]: Builder } = {}

local UP = CFrame.Angles(0, 0, math.pi / 2) -- turns a Cylinder part upright

builders.bird = function(m: Model, body: Color3, accent: Color3, eye: Color3): (CFrame, number)
	part(m, "Body", Vector3.new(2.2, 2.2, 2.2), CFrame.new(0, 1.3, 0), body, Enum.PartType.Ball, true)
	local head = CFrame.new(0, 2.6, -0.5)
	part(m, "Head", Vector3.new(1.6, 1.6, 1.6), head, body, Enum.PartType.Ball, true)
	part(m, "Beak", Vector3.new(0.5, 0.35, 0.6), head * CFrame.new(0, -0.1, -0.85), accent)
	eyes(m, head * CFrame.new(0, 0.1, -0.62), 0.38, 0.34, eye)
	for _, side in { -1, 1 } do
		part(m, "Wing", Vector3.new(0.3, 1.2, 1.5), CFrame.new(side * 1.15, 1.4, 0.1) * CFrame.Angles(0, 0, side * 0.25), body:Lerp(accent, 0.25), nil, true)
		part(m, "Foot", Vector3.new(0.35, 0.3, 0.6), CFrame.new(side * 0.45, 0.15, -0.2), accent)
	end
	part(m, "Tail", Vector3.new(0.9, 0.3, 0.8), CFrame.new(0, 1.5, 1.15) * CFrame.Angles(0.5, 0, 0), body:Lerp(accent, 0.25), nil, true)
	return head, 0.8
end

builders.duck = function(m: Model, body: Color3, accent: Color3, eye: Color3): (CFrame, number)
	part(m, "Body", Vector3.new(2.4, 1.9, 2.8), CFrame.new(0, 1.15, 0.1), body, Enum.PartType.Ball, true)
	local head = CFrame.new(0, 2.55, -0.9)
	part(m, "Head", Vector3.new(1.5, 1.5, 1.5), head, body, Enum.PartType.Ball, true)
	part(m, "Beak", Vector3.new(0.9, 0.25, 0.8), head * CFrame.new(0, -0.25, -0.9), accent)
	eyes(m, head * CFrame.new(0, 0.15, -0.6), 0.36, 0.3, eye)
	for _, side in { -1, 1 } do
		part(m, "Wing", Vector3.new(0.3, 1.0, 1.7), CFrame.new(side * 1.15, 1.3, 0.2) * CFrame.Angles(0, 0, side * 0.2), body:Lerp(accent, 0.2), nil, true)
		part(m, "Foot", Vector3.new(0.6, 0.2, 0.7), CFrame.new(side * 0.5, 0.1, -0.2), accent)
	end
	part(m, "Tail", Vector3.new(0.8, 0.5, 0.5), CFrame.new(0, 1.7, 1.45) * CFrame.Angles(-0.5, 0, 0), body, nil, true)
	return head, 0.75
end

builders.owl = function(m: Model, body: Color3, accent: Color3, eye: Color3): (CFrame, number)
	part(m, "Body", Vector3.new(2.6, 3.0, 2.4), CFrame.new(0, 1.6, 0), body, Enum.PartType.Ball, true)
	part(m, "Belly", Vector3.new(1.8, 2.0, 0.6), CFrame.new(0, 1.4, -0.95), accent, Enum.PartType.Ball, true)
	local head = CFrame.new(0, 3.3, -0.1)
	part(m, "Head", Vector3.new(2.2, 1.8, 2.0), head, body, Enum.PartType.Ball, true)
	for _, side in { -1, 1 } do
		part(m, "EyeDisc", Vector3.new(0.9, 0.9, 0.2), head * CFrame.new(side * 0.45, 0.05, -0.88), accent, Enum.PartType.Ball)
		part(m, "Tuft", Vector3.new(0.35, 0.7, 0.35), head * CFrame.new(side * 0.7, 0.95, 0) * CFrame.Angles(0, 0, side * -0.35), body:Lerp(accent, 0.3), nil, true)
		part(m, "Wing", Vector3.new(0.35, 1.8, 1.6), CFrame.new(side * 1.3, 1.6, 0.1) * CFrame.Angles(0, 0, side * 0.12), body:Lerp(Color3.new(0, 0, 0), 0.15), nil, true)
		part(m, "Foot", Vector3.new(0.45, 0.3, 0.6), CFrame.new(side * 0.5, 0.15, -0.4), Color3.fromRGB(255, 170, 60))
	end
	eyes(m, head * CFrame.new(0, 0.05, -0.98), 0.45, 0.45, eye)
	part(m, "Beak", Vector3.new(0.3, 0.45, 0.3), head * CFrame.new(0, -0.35, -1.0), Color3.fromRGB(255, 170, 60))
	return head, 1
end

builders.longbird = function(m: Model, body: Color3, accent: Color3, eye: Color3): (CFrame, number)
	for _, side in { -1, 1 } do
		part(m, "Leg", Vector3.new(2.4, 0.22, 0.22), CFrame.new(side * 0.35, 1.2, 0) * UP, accent, Enum.PartType.Cylinder)
	end
	part(m, "Body", Vector3.new(2.0, 1.7, 2.6), CFrame.new(0, 2.9, 0.2), body, Enum.PartType.Ball, true)
	part(m, "Neck", Vector3.new(1.8, 0.45, 0.45), CFrame.new(0, 4.1, -0.7) * CFrame.Angles(0.35, 0, 0) * UP, body, Enum.PartType.Cylinder, true)
	local head = CFrame.new(0, 5.0, -1.0)
	part(m, "Head", Vector3.new(1.2, 1.2, 1.2), head, body, Enum.PartType.Ball, true)
	part(m, "Beak", Vector3.new(0.35, 0.3, 0.9), head * CFrame.new(0, -0.15, -0.8) * CFrame.Angles(-0.3, 0, 0), accent)
	eyes(m, head * CFrame.new(0, 0.1, -0.48), 0.3, 0.26, eye)
	for _, side in { -1, 1 } do
		part(m, "Wing", Vector3.new(0.3, 1.2, 2.0), CFrame.new(side * 0.98, 3.0, 0.3) * CFrame.Angles(0, 0, side * 0.2), body:Lerp(accent, 0.3), nil, true)
	end
	part(m, "Tail", Vector3.new(0.8, 0.3, 1.0), CFrame.new(0, 3.1, 1.6) * CFrame.Angles(0.4, 0, 0), body:Lerp(accent, 0.3), nil, true)
	return head, 0.6
end

builders.quad = function(m: Model, body: Color3, accent: Color3, eye: Color3): (CFrame, number)
	part(m, "Body", Vector3.new(2, 1.6, 2.6), CFrame.new(0, 1.5, 0.2), body, nil, true)
	local head = CFrame.new(0, 2.5, -1.3)
	part(m, "Head", Vector3.new(1.8, 1.6, 1.6), head, body, nil, true)
	part(m, "Snout", Vector3.new(0.9, 0.6, 0.4), head * CFrame.new(0, -0.35, -0.95), accent)
	part(m, "Nose", Vector3.new(0.3, 0.22, 0.12), head * CFrame.new(0, -0.15, -1.18), Color3.fromRGB(40, 30, 40))
	eyes(m, head * CFrame.new(0, 0.2, -0.82), 0.45, 0.32, eye)
	for _, side in { -1, 1 } do
		part(m, "Ear", Vector3.new(0.45, 0.7, 0.25), head * CFrame.new(side * 0.6, 1.0, 0.1) * CFrame.Angles(0, 0, side * -0.2), accent, nil, true)
		part(m, "LegF", Vector3.new(0.5, 0.8, 0.5), CFrame.new(side * 0.65, 0.4, -0.75), body, nil, true)
		part(m, "LegB", Vector3.new(0.5, 0.8, 0.5), CFrame.new(side * 0.65, 0.4, 1.1), body, nil, true)
	end
	part(m, "Tail", Vector3.new(0.3, 0.3, 0.9), CFrame.new(0, 1.9, 1.75) * CFrame.Angles(0.6, 0, 0), accent, nil, true)
	return head, 0.8
end

builders.blob = function(m: Model, body: Color3, accent: Color3, eye: Color3): (CFrame, number)
	part(m, "Body", Vector3.new(3, 3, 3), CFrame.new(0, 1.5, 0), body, Enum.PartType.Ball, true)
	eyes(m, CFrame.new(0, 1.9, -1.3), 0.55, 0.5, eye)
	part(m, "Mouth", Vector3.new(0.6, 0.15, 0.1), CFrame.new(0, 1.2, -1.45), Color3.fromRGB(40, 30, 40))
	for _, side in { -1, 1 } do
		part(m, "Crust", Vector3.new(0.8, 0.5, 2.2), CFrame.new(side * 0.6, 2.85, 0) * CFrame.Angles(0, 0, side * 0.35), accent, nil, true)
	end
	return CFrame.new(0, 2.6, 0), 1.1
end

builders.dragon = function(m: Model, body: Color3, accent: Color3, eye: Color3): (CFrame, number)
	local head, r = builders.quad(m, body, accent, eye)
	for _, side in { -1, 1 } do
		part(m, "Wing", Vector3.new(1.8, 0.2, 1.4), CFrame.new(side * 1.6, 2.5, 0.3) * CFrame.Angles(0, 0, side * 0.45), accent, nil, true)
		part(m, "Horn", Vector3.new(0.25, 0.7, 0.25), CFrame.new(side * 0.45, 3.6, -1.2) * CFrame.Angles(-0.3, 0, side * 0.2), Color3.fromRGB(250, 240, 210))
	end
	return head, r
end

-- head accessories (head = centre of the head, r = head radius)
local hats: { [string]: (Model, CFrame, number, Color3, Color3) -> () } = {}

hats.crest = function(m: Model, head: CFrame, r: number, _body: Color3, accent: Color3)
	for i = -1, 1 do
		part(m, "Crest", Vector3.new(0.18, 0.6 * r + 0.2, 0.5), head * CFrame.new(0, r * 0.95, i * 0.28) * CFrame.Angles(-0.25 + i * 0.3, 0, 0), accent, nil, true)
	end
end

hats.partyhat = function(m: Model, head: CFrame, r: number, _body: Color3, accent: Color3)
	local base = head * CFrame.new(0, r * 0.85, 0)
	for i = 0, 3 do
		local w = (1 - i / 4) * r * 1.0
		part(m, "Hat", Vector3.new(0.3, w, w), base * CFrame.new(0, 0.15 + i * 0.28, 0) * UP, if i % 2 == 0 then accent else Color3.fromRGB(255, 240, 90), Enum.PartType.Cylinder)
	end
	part(m, "Pom", Vector3.new(0.35, 0.35, 0.35), base * CFrame.new(0, 1.3, 0), Color3.new(1, 1, 1), Enum.PartType.Ball)
end

hats.nightcap = function(m: Model, head: CFrame, r: number, _body: Color3, _accent: Color3)
	local blue = Color3.fromRGB(90, 110, 230)
	part(m, "Hat", Vector3.new(0.5, r * 1.7, r * 1.7), head * CFrame.new(0, r * 0.7, 0) * UP, blue, Enum.PartType.Cylinder)
	part(m, "Hat", Vector3.new(0.5, r * 1.1, r * 1.1), head * CFrame.new(0.2, r * 0.7 + 0.45, 0.2) * UP, blue, Enum.PartType.Cylinder)
	part(m, "Pom", Vector3.new(0.4, 0.4, 0.4), head * CFrame.new(0.55, r * 0.7 + 0.6, 0.5), Color3.new(1, 1, 1), Enum.PartType.Ball)
end

hats.shades = function(m: Model, head: CFrame, r: number, _body: Color3, _accent: Color3)
	local black = Color3.fromRGB(20, 20, 26)
	part(m, "Shades", Vector3.new(r * 1.5, r * 0.32, 0.12), head * CFrame.new(0, r * 0.15, -r * 0.85), black)
	part(m, "Shades", Vector3.new(r * 1.7, 0.08, 0.1), head * CFrame.new(0, r * 0.3, -r * 0.86), black)
end

hats.tophat = function(m: Model, head: CFrame, r: number, _body: Color3, accent: Color3)
	local black = Color3.fromRGB(26, 24, 30)
	part(m, "Brim", Vector3.new(0.12, r * 2.0, r * 2.0), head * CFrame.new(0, r * 0.82, 0) * UP, black, Enum.PartType.Cylinder)
	part(m, "Hat", Vector3.new(r * 1.4, r * 1.3, r * 1.3), head * CFrame.new(0, r * 0.82 + r * 0.7, 0) * UP, black, Enum.PartType.Cylinder)
	part(m, "Band", Vector3.new(0.18, r * 1.34, r * 1.34), head * CFrame.new(0, r * 0.82 + 0.2, 0) * UP, accent, Enum.PartType.Cylinder)
end

hats.crown = function(m: Model, head: CFrame, r: number, _body: Color3, _accent: Color3)
	local gold = Color3.fromRGB(255, 205, 40)
	local base = head * CFrame.new(0, r * 0.88, 0)
	part(m, "Crown", Vector3.new(0.3, r * 1.3, r * 1.3), base * UP, gold, Enum.PartType.Cylinder)
	for i = 0, 4 do
		local a = i / 5 * math.pi * 2
		local spike = part(m, "Crown", Vector3.new(0.22, 0.45, 0.22), base * CFrame.new(math.cos(a) * r * 0.55, 0.32, math.sin(a) * r * 0.55), gold)
		spike.Material = Enum.Material.Metal
	end
	part(m, "Gem", Vector3.new(0.25, 0.25, 0.25), base * CFrame.new(0, 0, -r * 0.65), Color3.fromRGB(230, 40, 80), Enum.PartType.Ball)
end

hats.halo = function(m: Model, head: CFrame, r: number, _body: Color3, _accent: Color3)
	local halo = part(m, "Halo", Vector3.new(0.12, r * 1.6, r * 1.6), head * CFrame.new(0, r + 0.55, 0) * UP, Color3.fromRGB(255, 236, 120), Enum.PartType.Cylinder)
	halo.Material = Enum.Material.Neon
	halo.Transparency = 0.15
end

hats.detective = function(m: Model, head: CFrame, r: number, _body: Color3, _accent: Color3)
	local brown = Color3.fromRGB(150, 110, 70)
	part(m, "Hat", Vector3.new(r * 1.9, r * 0.9, r * 1.9), head * CFrame.new(0, r * 0.65, 0), brown, Enum.PartType.Ball)
	part(m, "Brim", Vector3.new(r * 1.2, 0.12, r * 0.8), head * CFrame.new(0, r * 0.55, -r * 0.85), brown:Lerp(Color3.new(0, 0, 0), 0.2))
end

hats.bigbeak = function(m: Model, head: CFrame, r: number, _body: Color3, accent: Color3)
	part(m, "Beak", Vector3.new(r * 0.8, r * 0.7, r * 1.6), head * CFrame.new(0, -0.05, -r * 1.55), accent, nil, true)
end

hats.fan = function(m: Model, _head: CFrame, _r: number, body: Color3, accent: Color3)
	for i = -3, 3 do
		local feather = part(m, "Fan", Vector3.new(0.6, 2.6, 0.15), CFrame.new(0, 1.6, 1.3) * CFrame.Angles(0, 0, i * 0.32) * CFrame.new(0, 1.3, 0), accent, nil, true)
		part(m, "FanEye", Vector3.new(0.35, 0.35, 0.1), feather.CFrame * CFrame.new(0, 0.95, 0.06), body, Enum.PartType.Ball)
	end
end

function PetModels.shapes(): { string }
	local list = {}
	for name in builders do
		table.insert(list, name)
	end
	table.sort(list)
	return list
end

-- look: shape + colours; mutation: "None"/"Gold"/...; scale: 1 = normal size
function PetModels.build(look: Look, mutation: string?, scale: number?): Model
	local model = Instance.new("Model")
	model.Name = "Pet"
	local root = Instance.new("Part")
	root.Name = "Root"
	root.Size = Vector3.new(1, 1, 1)
	root.CFrame = CFrame.new(0, 0, 0)
	root.Transparency = 1
	root.Anchored = true
	root.CanCollide = false
	root.CanTouch = false
	root.CanQuery = false
	root.Parent = model
	model.PrimaryPart = root

	local mut = if mutation then MUTATION_LOOKS[mutation] else nil
	local body = rgb(look.body, Color3.fromRGB(240, 240, 240))
	local accent = rgb(look.accent, Color3.fromRGB(255, 160, 60))
	local eye = rgb(look.eyes, Color3.fromRGB(30, 24, 36))
	if mut and mut.color then
		body = mut.color
		accent = mut.color:Lerp(Color3.new(1, 1, 1), 0.25)
	end
	if mut and mut.neonEyes then
		eye = mut.neonEyes
	end
	local builder = builders[look.shape] or builders.blob
	local head, headRadius = builder(model, body, accent, eye)
	if look.hat and hats[look.hat] then
		hats[look.hat](model, head, headRadius, body, accent)
	end

	for _, child in model:GetChildren() do
		if child:IsA("BasePart") and child ~= root then
			if mut then
				if child:GetAttribute("Body") or child.Name == "Beak" or child.Name == "Snout" then
					if mut.material then
						child.Material = mut.material
					end
					if mut.reflectance then
						child.Reflectance = mut.reflectance
					end
					if mut.transparency then
						child.Transparency = mut.transparency
					end
				end
				if child.Name == "Eye" and mut.neonEyes then
					child.Material = Enum.Material.Neon
				end
			end
		end
	end
	if mutation == "Rainbow" then
		model:SetAttribute("Rainbow", true) -- clients cycle the colours of parts marked Body
	end
	if mut and mut.sparkle then
		local sparkles = Instance.new("Sparkles")
		sparkles.SparkleColor = mut.sparkle
		sparkles.Parent = root
	end
	if mutation == "Galaxy" or mutation == "Shadow" then
		local emitter = Instance.new("ParticleEmitter")
		emitter.Rate = 6
		emitter.Lifetime = NumberRange.new(1, 1.8)
		emitter.Speed = NumberRange.new(0.5, 1.5)
		emitter.SpreadAngle = Vector2.new(180, 180)
		emitter.Size = NumberSequence.new(0.35, 0)
		emitter.LightEmission = 1
		emitter.Color = ColorSequence.new(if mutation == "Galaxy" then Color3.fromRGB(170, 140, 255) else Color3.fromRGB(150, 60, 220))
		emitter.Parent = root
	end

	local s = scale or 1
	if s ~= 1 then
		model:ScaleTo(s)
	end
	return model
end

-- rainbow colour for time t (used by clients for Rainbow pets)
function PetModels.rainbowColor(t: number, offset: number?): Color3
	return Color3.fromHSV(((t * 0.25) + (offset or 0)) % 1, 0.65, 1)
end

return PetModels
