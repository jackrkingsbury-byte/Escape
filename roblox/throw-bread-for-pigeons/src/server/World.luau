--!strict
-- World: builds the whole town out of plain Parts when the server starts (no uploaded assets).
--   * the home plaza with the spawn, the launch pad and one coop per player
--   * the long street, split into the 12 districts from Config, each with its own look
-- The street runs from the launch pad toward -Z. Formula.worldOffset turns meters into studs.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")
local Lighting = game:GetService("Lighting")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Formula = require(Shared:WaitForChild("Formula"))
local PetModels = require(Shared:WaitForChild("PetModels"))

local World = {}

World.PLOT_COUNT = 8
World.PLOT_SIZE = 46
World.STREET_WIDTH = 70

export type Plot = { index: number, cframe: CFrame, model: Model, pets: Folder, sign: TextLabel, income: TextLabel, owner: Player? }

World.plots = {} :: { Plot }
World.folder = nil :: Folder?

local rng = Random.new(20261211)

local function rgb(c: { number }): Color3
	return Color3.fromRGB(c[1], c[2], c[3])
end

local function block(parent: Instance, size: Vector3, cf: CFrame, color: Color3, material: Enum.Material?, collide: boolean?): Part
	local p = Instance.new("Part")
	p.Anchored = true
	p.Size = size
	p.CFrame = cf
	p.Color = color
	p.Material = material or Enum.Material.SmoothPlastic
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.CanCollide = if collide == nil then true else collide
	p.CastShadow = size.Magnitude > 6
	p.Parent = parent
	return p
end

local function ball(parent: Instance, diameter: number, pos: Vector3, color: Color3, material: Enum.Material?): Part
	local p = block(parent, Vector3.new(diameter, diameter, diameter), CFrame.new(pos), color, material, false)
	p.Shape = Enum.PartType.Ball
	return p
end

local function cylinder(parent: Instance, height: number, diameter: number, pos: Vector3, color: Color3, material: Enum.Material?): Part
	local p = block(parent, Vector3.new(height, diameter, diameter), CFrame.new(pos) * CFrame.Angles(0, 0, math.pi / 2), color, material, true)
	p.Shape = Enum.PartType.Cylinder
	return p
end

-- big readable text on one face of a part
local function sign(p: BasePart, face: Enum.NormalId, text: string, textColor: Color3?, bg: Color3?): TextLabel
	local gui = Instance.new("SurfaceGui")
	gui.Face = face
	gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud
	gui.PixelsPerStud = 20
	gui.LightInfluence = 0
	gui.Parent = p
	local label = Instance.new("TextLabel")
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundTransparency = if bg then 0 else 1
	label.BackgroundColor3 = bg or Color3.new(0, 0, 0)
	label.Text = text
	label.TextScaled = true
	label.Font = Enum.Font.FredokaOne
	label.TextColor3 = textColor or Color3.new(1, 1, 1)
	label.Parent = gui
	local stroke = Instance.new("UIStroke")
	stroke.Thickness = 3
	stroke.Color = Color3.fromRGB(30, 20, 40)
	stroke.Parent = label
	local pad = Instance.new("UIPadding")
	pad.PaddingLeft = UDim.new(0.04, 0)
	pad.PaddingRight = UDim.new(0.04, 0)
	pad.PaddingTop = UDim.new(0.06, 0)
	pad.PaddingBottom = UDim.new(0.06, 0)
	pad.Parent = label
	return label
end

local function billboard(parent: Instance, text: string, size: UDim2, offset: Vector3, color: Color3?): TextLabel
	local gui = Instance.new("BillboardGui")
	gui.Size = size
	gui.StudsOffsetWorldSpace = offset
	gui.AlwaysOnTop = false
	gui.MaxDistance = 400
	gui.LightInfluence = 0
	gui.Parent = parent
	local label = Instance.new("TextLabel")
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundTransparency = 1
	label.Text = text
	label.TextScaled = true
	label.Font = Enum.Font.FredokaOne
	label.TextColor3 = color or Color3.new(1, 1, 1)
	label.Parent = gui
	local stroke = Instance.new("UIStroke")
	stroke.Thickness = 3
	stroke.Parent = label
	return label
end

-- z of a distance in meters (the street runs toward -Z)
function World.zFor(meters: number): number
	return -Formula.worldOffset(meters)
end

function World.landingPosition(meters: number, lane: number): Vector3
	return Vector3.new(lane, 0.6, World.zFor(meters))
end

------------------------------------------------------------------------------------------------
-- Buildings and district decorations
------------------------------------------------------------------------------------------------

local function windowColor(): Color3
	return Color3.fromRGB(255, 236, 170)
end

local function building(parent: Instance, x: number, z: number, w: number, d: number, h: number, color: Color3, side: number, lit: boolean?)
	local body = block(parent, Vector3.new(w, h, d), CFrame.new(x, h / 2, z), color, Enum.Material.SmoothPlastic, true)
	body.CastShadow = true
	-- roof trim
	block(parent, Vector3.new(w + 1, 1, d + 1), CFrame.new(x, h + 0.5, z), color:Lerp(Color3.new(0, 0, 0), 0.25), nil, true)
	-- windows on the street side
	local faceX = x - side * (w / 2 + 0.05)
	local floors = math.max(1, math.floor(h / 9))
	for f = 1, math.min(floors, 3) do
		local y = 6 + (f - 1) * 9
		if y + 3 < h then
			local win = block(parent, Vector3.new(0.2, 4, d * 0.6), CFrame.new(faceX, y, z), if lit then windowColor() else Color3.fromRGB(150, 200, 235), if lit then Enum.Material.Neon else Enum.Material.Glass, false)
			win.Transparency = if lit then 0.1 else 0.2
		end
	end
	-- door
	block(parent, Vector3.new(0.2, 6, 4), CFrame.new(faceX, 3, z), Color3.fromRGB(90, 60, 40), nil, false)
end

local function tree(parent: Instance, pos: Vector3, scale: number)
	cylinder(parent, 7 * scale, 1.6 * scale, pos + Vector3.new(0, 3.5 * scale, 0), Color3.fromRGB(120, 84, 50), Enum.Material.Wood)
	ball(parent, 8 * scale, pos + Vector3.new(0, 9 * scale, 0), Color3.fromRGB(70, 160 + rng:NextInteger(-20, 20), 70), Enum.Material.Grass)
	ball(parent, 5.5 * scale, pos + Vector3.new(2 * scale, 11.5 * scale, 1 * scale), Color3.fromRGB(90, 180, 80), Enum.Material.Grass)
end

local function lampPost(parent: Instance, pos: Vector3, glow: Color3)
	cylinder(parent, 14, 0.7, pos + Vector3.new(0, 7, 0), Color3.fromRGB(50, 50, 60), Enum.Material.Metal)
	local bulb = ball(parent, 2.2, pos + Vector3.new(0, 14.5, 0), glow, Enum.Material.Neon)
	local light = Instance.new("PointLight")
	light.Color = glow
	light.Range = 18
	light.Brightness = 1.2
	light.Parent = bulb
end

local function statue(parent: Instance, speciesId: string, pos: Vector3, scale: number, facing: number)
	local species = Config.SPECIES_BY_ID[speciesId]
	if not species then
		return
	end
	local pedestal = block(parent, Vector3.new(10, 6, 10), CFrame.new(pos + Vector3.new(0, 3, 0)), Color3.fromRGB(200, 196, 186), Enum.Material.Marble, true)
	local model = PetModels.build(species.look :: any, nil, scale)
	model:PivotTo(CFrame.new(pos + Vector3.new(0, 6, 0)) * CFrame.Angles(0, facing, 0))
	model.Parent = parent
	pedestal.Name = "Pedestal"
end

-- each district gets its own set dressing, centred on z (the middle of the district)
local decorate: { [number]: (Folder, number, number, Config.District) -> () } = {}

decorate[1] = function(f: Folder, z0: number, z1: number, d: Config.District) -- Bakery Street
	local zm = (z0 + z1) / 2
	local shop = block(f, Vector3.new(30, 18, 30), CFrame.new(-62, 9, zm), Color3.fromRGB(255, 226, 190), nil, true)
	sign(block(f, Vector3.new(0.5, 6, 26), CFrame.new(-46.8, 15, zm), Color3.fromRGB(180, 90, 40), nil, false), Enum.NormalId.Right, "BAKERY", Color3.fromRGB(255, 240, 200))
	for i = 0, 5 do
		block(f, Vector3.new(6, 0.6, 4.3), CFrame.new(-44, 11, zm - 13 + i * 5.2) * CFrame.Angles(0, 0, 0.35), if i % 2 == 0 then Color3.fromRGB(230, 60, 60) else Color3.new(1, 1, 1), nil, false)
	end
	-- a giant loaf on the roof
	for i = -1, 1 do
		ball(f, 11, Vector3.new(-62, 22, zm + i * 6), rgb(d.accent):Lerp(Color3.fromRGB(180, 110, 50), 0.4), Enum.Material.SmoothPlastic)
	end
	shop.CastShadow = true
	for z = z1 + 30, z0 - 30, 60 do
		lampPost(f, Vector3.new(38, 0, z), Color3.fromRGB(255, 220, 150))
		lampPost(f, Vector3.new(-38, 0, z), Color3.fromRGB(255, 220, 150))
	end
end

decorate[2] = function(f: Folder, z0: number, z1: number, _d: Config.District) -- Pigeon Plaza
	local zm = (z0 + z1) / 2
	cylinder(f, 2, 30, Vector3.new(0, 1, zm - 60), Color3.fromRGB(210, 210, 220), Enum.Material.Marble)
	local water = cylinder(f, 0.4, 26, Vector3.new(0, 2.1, zm - 60), Color3.fromRGB(80, 170, 255), Enum.Material.Glass)
	water.Transparency = 0.3
	water.CanCollide = false
	cylinder(f, 8, 3, Vector3.new(0, 5, zm - 60), Color3.fromRGB(210, 210, 220), Enum.Material.Marble)
	statue(f, "mayor", Vector3.new(-50, 0, zm + 40), 4.5, math.pi / 2)
	statue(f, "pigeon", Vector3.new(50, 0, zm + 40), 3.5, -math.pi / 2)
	for i = 1, 14 do
		local species = Config.SPECIES_BY_ID[if i % 3 == 0 then "sparrow" else "pigeon"]
		local bird = PetModels.build(species.look :: any, nil, 0.7)
		bird:PivotTo(CFrame.new(rng:NextNumber(-30, 30), 0, rng:NextNumber(z1 + 10, z0 - 10)) * CFrame.Angles(0, rng:NextNumber(0, 6.28), 0))
		bird.Parent = f
	end
end

decorate[3] = function(f: Folder, z0: number, z1: number, _d: Config.District) -- Snooze Lane
	local moon = ball(f, 40, Vector3.new(120, 150, (z0 + z1) / 2), Color3.fromRGB(240, 240, 255), Enum.Material.Neon)
	moon.CastShadow = false
	for i = 0, 3 do
		local z = z1 + 40 + i * 70
		local zp = block(f, Vector3.new(0.5, 10, 10), CFrame.new(rng:NextNumber(-25, 25), 30 + i * 6, z), Color3.new(1, 1, 1), nil, false)
		zp.Transparency = 1
		sign(zp, Enum.NormalId.Back, "Z", Color3.fromRGB(190, 200, 255))
		sign(zp, Enum.NormalId.Front, "Z", Color3.fromRGB(190, 200, 255))
	end
	-- giant sleeping pillow
	block(f, Vector3.new(26, 6, 16), CFrame.new(55, 3, (z0 + z1) / 2), Color3.fromRGB(240, 240, 255), Enum.Material.Fabric, true)
end

decorate[4] = function(f: Folder, z0: number, z1: number, d: Config.District) -- Freeze Dance Square
	local zm = (z0 + z1) / 2
	local colors = { Color3.fromRGB(255, 70, 170), Color3.fromRGB(80, 220, 255), Color3.fromRGB(255, 230, 70), Color3.fromRGB(140, 255, 120) }
	for gx = -3, 2 do
		for gz = -3, 2 do
			local tile = block(f, Vector3.new(9.6, 0.3, 9.6), CFrame.new(gx * 10 + 5, 0.16, zm + gz * 10 + 5), colors[(gx + gz) % 4 + 1], Enum.Material.Neon, false)
			tile.CastShadow = false
		end
	end
	local disco = ball(f, 10, Vector3.new(0, 34, zm), Color3.fromRGB(220, 220, 230), Enum.Material.Metal)
	disco.Reflectance = 0.6
	cylinder(f, 12, 0.3, Vector3.new(0, 45, zm), Color3.fromRGB(60, 60, 60))
	local light = Instance.new("PointLight")
	light.Color = rgb(d.accent)
	light.Range = 40
	light.Parent = disco
end

decorate[5] = function(f: Folder, z0: number, z1: number, _d: Config.District) -- Limbo Bridge
	local zm = (z0 + z1) / 2
	local water = block(f, Vector3.new(240, 1, 180), CFrame.new(0, -3, zm), Color3.fromRGB(60, 150, 230), Enum.Material.Glass, false)
	water.Transparency = 0.25
	for i = 0, 2 do
		local z = zm - 60 + i * 60
		for _, x in { -18, 18 } do
			cylinder(f, 12, 1, Vector3.new(x, 6, z), Color3.fromRGB(240, 240, 240))
		end
		local bar = block(f, Vector3.new(38, 0.8, 0.8), CFrame.new(0, 9 - i * 1.5, z), if i % 2 == 0 then Color3.fromRGB(255, 210, 60) else Color3.fromRGB(230, 60, 60), Enum.Material.Neon, false)
		bar.CastShadow = false
	end
end

decorate[6] = function(f: Folder, z0: number, z1: number, _d: Config.District) -- Hide & Seek Park
	for _ = 1, 22 do
		local side = if rng:NextNumber() < 0.5 then -1 else 1
		tree(f, Vector3.new(side * rng:NextNumber(38, 95), 0, rng:NextNumber(z1 + 8, z0 - 8)), rng:NextNumber(0.8, 1.4))
	end
	for _ = 1, 10 do
		ball(f, rng:NextNumber(5, 8), Vector3.new(rng:NextNumber(-90, 90), 1.5, rng:NextNumber(z1 + 8, z0 - 8)), Color3.fromRGB(60, 150, 60), Enum.Material.Grass)
	end
end

decorate[7] = function(f: Folder, z0: number, z1: number, _d: Config.District) -- Don't Blink Alley
	local len = z0 - z1
	for _, side in { -1, 1 } do
		local wallX = side * (World.STREET_WIDTH / 2 + 12)
		block(f, Vector3.new(2, 34, len - 20), CFrame.new(wallX, 17, (z0 + z1) / 2), Color3.fromRGB(46, 38, 58), nil, true)
		for i = 0, 4 do
			local z = z1 + 30 + i * (len - 60) / 4
			local x = wallX - side * 1.1
			local white = block(f, Vector3.new(0.4, 10, 10), CFrame.new(x, 19, z), Color3.new(1, 1, 1), nil, false)
			white.Shape = Enum.PartType.Cylinder
			local pupil = block(f, Vector3.new(0.5, 4.5, 4.5), CFrame.new(x - side * 0.1, 19, z), Color3.fromRGB(230, 30, 70), Enum.Material.Neon, false)
			pupil.Shape = Enum.PartType.Cylinder
		end
	end
end

decorate[8] = function(f: Folder, z0: number, z1: number, d: Config.District) -- Five Lanterns Market
	for i = 1, 5 do
		local z = z1 + i * (z0 - z1) / 6
		local x = if i % 2 == 0 then 32 else -32
		cylinder(f, 18, 0.8, Vector3.new(x, 9, z), Color3.fromRGB(70, 40, 30), Enum.Material.Wood)
		local lantern = block(f, Vector3.new(4, 5, 4), CFrame.new(x, 17, z), rgb(d.accent), Enum.Material.Neon, false)
		local light = Instance.new("PointLight")
		light.Color = rgb(d.accent)
		light.Range = 26
		light.Brightness = 2
		light.Parent = lantern
	end
	local awnings = { Color3.fromRGB(230, 60, 60), Color3.fromRGB(255, 200, 60), Color3.fromRGB(70, 160, 230) }
	for i = 0, 5 do
		local side = if i % 2 == 0 then -1 else 1
		local z = z1 + 25 + i * 45
		block(f, Vector3.new(10, 4, 14), CFrame.new(side * 46, 2, z), Color3.fromRGB(150, 100, 60), Enum.Material.Wood, true)
		block(f, Vector3.new(12, 0.6, 16), CFrame.new(side * 46, 8, z) * CFrame.Angles(0, 0, side * 0.2), awnings[i % 3 + 1], Enum.Material.Fabric, false)
	end
end

decorate[9] = function(f: Folder, z0: number, z1: number, d: Config.District) -- Gravity Hill
	for _ = 1, 26 do
		local s = rng:NextNumber(4, 12)
		local rock = block(f, Vector3.new(s, s * 0.7, s), CFrame.new(rng:NextNumber(-110, 110), rng:NextNumber(15, 70), rng:NextNumber(z1, z0)) * CFrame.Angles(rng:NextNumber(0, 6), rng:NextNumber(0, 6), rng:NextNumber(0, 6)), Color3.fromRGB(150, 130, 190), Enum.Material.Slate, false)
		rock.CastShadow = true
		if rng:NextNumber() < 0.4 then
			local glow = ball(f, 1.5, rock.Position + Vector3.new(0, s * 0.5, 0), rgb(d.accent), Enum.Material.Neon)
			glow.CastShadow = false
		end
	end
end

decorate[10] = function(f: Folder, z0: number, z1: number, d: Config.District) -- HUSS Boulevard
	local colors = { Color3.fromRGB(255, 60, 220), Color3.fromRGB(80, 220, 255), Color3.fromRGB(255, 230, 70), Color3.fromRGB(120, 255, 120) }
	for _, x in { -34, 34 } do
		local strip = block(f, Vector3.new(1, 0.4, z0 - z1), CFrame.new(x, 0.3, (z0 + z1) / 2), rgb(d.accent), Enum.Material.Neon, false)
		strip.CastShadow = false
	end
	for i = 0, 9 do
		local z = z1 + 15 + i * 30
		for k = 0, 6 do
			local bulb = ball(f, 1.6, Vector3.new(-30 + k * 10, 24 - math.abs(k - 3) * 1.2, z), colors[(i + k) % 4 + 1], Enum.Material.Neon)
			bulb.CastShadow = false
		end
	end
	local stage = block(f, Vector3.new(30, 4, 16), CFrame.new(-60, 2, (z0 + z1) / 2), Color3.fromRGB(30, 20, 40), nil, true)
	sign(block(f, Vector3.new(0.5, 8, 28), CFrame.new(-44.7, 14, (z0 + z1) / 2), Color3.fromRGB(20, 10, 30), nil, false), Enum.NormalId.Right, "HUSS HUSS HUSS", rgb(d.accent))
	stage.CastShadow = true
end

decorate[11] = function(f: Folder, z0: number, z1: number, _d: Config.District) -- Mayor's Rooftops
	local zm = (z0 + z1) / 2
	block(f, Vector3.new(50, 40, 40), CFrame.new(70, 20, zm), Color3.fromRGB(235, 230, 215), Enum.Material.Marble, true)
	for i = -2, 2 do
		cylinder(f, 30, 3, Vector3.new(44, 15, zm + i * 8), Color3.fromRGB(245, 240, 230), Enum.Material.Marble)
	end
	sign(block(f, Vector3.new(0.5, 6, 30), CFrame.new(44.5, 34, zm), Color3.fromRGB(120, 30, 30), nil, false), Enum.NormalId.Left, "CITY HALL", Color3.fromRGB(255, 220, 90))
	statue(f, "mayor", Vector3.new(-45, 0, zm), 7, math.pi / 2)
end

decorate[12] = function(f: Folder, z0: number, z1: number, _d: Config.District) -- Cloud Town
	for _ = 1, 40 do
		local c = ball(f, rng:NextNumber(10, 26), Vector3.new(rng:NextNumber(-140, 140), rng:NextNumber(-4, 40), rng:NextNumber(z1, z0)), Color3.new(1, 1, 1), Enum.Material.SmoothPlastic)
		c.Transparency = 0.15
		c.CastShadow = false
	end
	local colors = { Color3.fromRGB(255, 80, 80), Color3.fromRGB(255, 170, 60), Color3.fromRGB(255, 240, 80), Color3.fromRGB(90, 220, 90), Color3.fromRGB(80, 160, 255), Color3.fromRGB(170, 90, 255) }
	local zm = (z0 + z1) / 2
	for i, color in colors do
		local r = 70 - i * 4
		for a = 0, 16 do
			local ang = a / 16 * math.pi
			local seg = block(f, Vector3.new(4, 4, 4), CFrame.new(math.cos(ang) * r, math.sin(ang) * r, zm), color, Enum.Material.Neon, false)
			seg.CastShadow = false
		end
	end
end

------------------------------------------------------------------------------------------------
-- Street
------------------------------------------------------------------------------------------------

local function buildDistrict(parent: Instance, i: number, d: Config.District)
	local f = Instance.new("Folder")
	f.Name = ("%02d %s"):format(i, d.name)
	f.Parent = parent
	local len = Config.DISTRICT_LENGTH
	local zStart = -(Config.STREET_START + (i - 1) * len)
	local zEnd = zStart - len
	local zm = (zStart + zEnd) / 2
	local ground = rgb(d.ground)
	local accent = rgb(d.accent)

	block(f, Vector3.new(260, 4, len), CFrame.new(0, -2, zm), ground, if i == 6 then Enum.Material.Grass else Enum.Material.SmoothPlastic, true)
	local road = block(f, Vector3.new(World.STREET_WIDTH, 0.2, len), CFrame.new(0, 0.1, zm), ground:Lerp(Color3.fromRGB(60, 60, 70), 0.55), Enum.Material.SmoothPlastic, true)
	road.CastShadow = false
	for z = zStart - 10, zEnd + 10, -24 do
		local dash = block(f, Vector3.new(1, 0.25, 10), CFrame.new(0, 0.2, z), Color3.fromRGB(250, 240, 200), nil, false)
		dash.CastShadow = false
	end

	-- gate at the start of the district
	local gateZ = zStart - 2
	for _, x in { -World.STREET_WIDTH / 2 - 3, World.STREET_WIDTH / 2 + 3 } do
		block(f, Vector3.new(4, 26, 4), CFrame.new(x, 13, gateZ), accent:Lerp(Color3.new(1, 1, 1), 0.2), nil, true)
	end
	local beam = block(f, Vector3.new(World.STREET_WIDTH + 10, 9, 2), CFrame.new(0, 30, gateZ), Color3.fromRGB(40, 32, 56), nil, true)
	local title = ("%s\n%s"):format(d.name:upper(), if d.start > 0 then "from " .. tostring(d.start) .. " m" else "start")
	sign(beam, Enum.NormalId.Back, title, accent:Lerp(Color3.new(1, 1, 1), 0.35))
	sign(beam, Enum.NormalId.Front, d.name:upper(), accent:Lerp(Color3.new(1, 1, 1), 0.35))
	local ruleBoard = block(f, Vector3.new(World.STREET_WIDTH - 10, 4, 1), CFrame.new(0, 23.5, gateZ), Color3.fromRGB(255, 250, 235), nil, false)
	sign(ruleBoard, Enum.NormalId.Back, d.rule, Color3.fromRGB(40, 30, 50))

	-- buildings both sides
	local litNight = i == 3 or i == 7 or i == 10
	for _, side in { -1, 1 } do
		local z = zStart - 6
		while z > zEnd + 12 do
			local w = rng:NextNumber(14, 24)
			local dep = rng:NextNumber(16, 26)
			local h = rng:NextNumber(14, 36) * (if i >= 9 then 1.4 else 1)
			local color = ground:Lerp(accent, rng:NextNumber(0.15, 0.6)):Lerp(Color3.new(1, 1, 1), rng:NextNumber(0, 0.3))
			if not (i == 5 or i == 12) then
				building(f, side * (World.STREET_WIDTH / 2 + 18 + w / 2), z - dep / 2, w, dep, h, color, side, litNight)
			end
			z -= dep + rng:NextNumber(4, 14)
		end
	end

	local deco = decorate[i]
	if deco then
		deco(f, zStart, zEnd, d)
	end
end

------------------------------------------------------------------------------------------------
-- Home plaza: spawn, launch pad, coops
------------------------------------------------------------------------------------------------

local function buildPlot(parent: Instance, index: number, cf: CFrame): Plot
	local model = Instance.new("Model")
	model.Name = "Coop" .. index
	model.Parent = parent
	local size = World.PLOT_SIZE
	local base = block(model, Vector3.new(size, 1, size), cf * CFrame.new(0, 0.5, 0), Color3.fromRGB(120, 200, 100), Enum.Material.Grass, true)
	model.PrimaryPart = base
	local wood = Color3.fromRGB(170, 120, 70)
	for _, edge in { { 0, -1 }, { -1, 0 }, { 1, 0 } } do
		local ex, ez = edge[1], edge[2]
		local len = size
		local pos = cf * CFrame.new(ex * size / 2, 2, ez * size / 2)
		block(model, if ex == 0 then Vector3.new(len, 3, 1) else Vector3.new(1, 3, len), pos, wood, Enum.Material.Wood, true)
	end
	-- front fence with an opening facing +Z (toward the plaza centre line)
	for _, sx in { -1, 1 } do
		block(model, Vector3.new(size / 2 - 6, 3, 1), cf * CFrame.new(sx * (size / 4 + 3), 2, size / 2), wood, Enum.Material.Wood, true)
	end
	-- perches
	for gx = -2, 2 do
		for gz = -2, 2 do
			local perch = block(model, Vector3.new(4, 0.4, 4), cf * CFrame.new(gx * 8, 1.2, gz * 8), Color3.fromRGB(200, 170, 110), Enum.Material.Wood, false)
			perch.CastShadow = false
		end
	end
	local board = block(model, Vector3.new(16, 6, 1), cf * CFrame.new(0, 7, -size / 2 - 0.5), Color3.fromRGB(60, 40, 30), Enum.Material.Wood, true)
	block(model, Vector3.new(1, 7, 1), cf * CFrame.new(-6, 3.5, -size / 2 - 0.5), wood, Enum.Material.Wood, true)
	block(model, Vector3.new(1, 7, 1), cf * CFrame.new(6, 3.5, -size / 2 - 0.5), wood, Enum.Material.Wood, true)
	local nameLabel = sign(board, Enum.NormalId.Back, "Empty coop", Color3.fromRGB(255, 240, 200))
	sign(board, Enum.NormalId.Front, "Empty coop", Color3.fromRGB(255, 240, 200))
	local incomeLabel = billboard(base, "", UDim2.fromOffset(240, 50), Vector3.new(0, 14, 0), Color3.fromRGB(120, 255, 120))
	local pets = Instance.new("Folder")
	pets.Name = "Birds"
	pets.Parent = model
	return { index = index, cframe = cf * CFrame.new(0, 1, 0), model = model, pets = pets, sign = nameLabel, income = incomeLabel, owner = nil }
end

function World.setPlotOwner(plot: Plot, player: Player?)
	plot.owner = player
	local text = if player then player.DisplayName .. "'s Coop" else "Empty coop"
	plot.sign.Text = text
	local board = plot.sign.Parent and plot.sign.Parent.Parent
	if board then
		for _, gui in board:GetChildren() do
			if gui:IsA("SurfaceGui") then
				local label = gui:FindFirstChildOfClass("TextLabel")
				if label then
					label.Text = text
				end
			end
		end
	end
	if not player then
		plot.income.Text = ""
		plot.pets:ClearAllChildren()
	end
end

-- where the n-th bird of a coop sits
function World.perchCFrame(plot: Plot, n: number): CFrame
	local i = n - 1
	local gx = i % 5 - 2
	local gz = math.floor(i / 5) - 2
	return plot.cframe * CFrame.new(gx * 8, 0.4, gz * 8) * CFrame.Angles(0, math.pi, 0)
end

local function buildPlaza(parent: Folder)
	local f = Instance.new("Folder")
	f.Name = "Plaza"
	f.Parent = parent
	block(f, Vector3.new(300, 4, 310), CFrame.new(0, -2, 115), Color3.fromRGB(150, 200, 120), Enum.Material.Grass, true)
	local path = block(f, Vector3.new(36, 0.2, 310), CFrame.new(0, 0.1, 115), Color3.fromRGB(226, 210, 180), nil, true)
	path.CastShadow = false

	-- launch pad
	local pad = cylinder(f, 2, 26, Vector3.new(0, 1, 6), Color3.fromRGB(255, 196, 70), Enum.Material.SmoothPlastic)
	pad.CastShadow = false
	local ring = cylinder(f, 2.2, 20, Vector3.new(0, 1.05, 6), Color3.fromRGB(255, 240, 200), Enum.Material.Neon)
	ring.CanCollide = false
	local padSign = block(f, Vector3.new(30, 7, 1), CFrame.new(0, 14, -8), Color3.fromRGB(40, 30, 56), nil, false)
	sign(padSign, Enum.NormalId.Back, "THROW BREAD DOWN THE STREET!", Color3.fromRGB(255, 230, 120))
	block(f, Vector3.new(1, 12, 1), CFrame.new(-14, 6, -8), Color3.fromRGB(60, 50, 70), nil, true)
	block(f, Vector3.new(1, 12, 1), CFrame.new(14, 6, -8), Color3.fromRGB(60, 50, 70), nil, true)

	local spawn = Instance.new("SpawnLocation")
	spawn.Anchored = true
	spawn.Size = Vector3.new(12, 1, 12)
	spawn.CFrame = CFrame.new(0, 0.5, 34)
	spawn.Color = Color3.fromRGB(255, 230, 150)
	spawn.Material = Enum.Material.SmoothPlastic
	spawn.Duration = 0
	spawn.TopSurface = Enum.SurfaceType.Smooth
	spawn.Parent = f
	local decal = spawn:FindFirstChildOfClass("Decal")
	if decal then
		decal:Destroy()
	end

	-- the town gate
	local gate = block(f, Vector3.new(60, 10, 3), CFrame.new(0, 34, 256), Color3.fromRGB(40, 32, 56), nil, true)
	sign(gate, Enum.NormalId.Front, Config.GAME_NAME:upper(), Color3.fromRGB(255, 220, 120))
	sign(gate, Enum.NormalId.Back, Config.TAGLINE, Color3.fromRGB(255, 220, 120))
	for _, x in { -32, 32 } do
		block(f, Vector3.new(4, 39, 4), CFrame.new(x, 19.5, 256), Color3.fromRGB(80, 64, 110), nil, true)
	end

	-- trees around the edge
	for i = 0, 9 do
		tree(f, Vector3.new(-138, 0, 30 + i * 22), 1.1)
		tree(f, Vector3.new(138, 0, 30 + i * 22), 1.1)
	end

	-- coops: two rows facing the centre path
	local plots = {}
	local perSide = World.PLOT_COUNT / 2
	for i = 1, World.PLOT_COUNT do
		local side = if i <= perSide then -1 else 1
		local k = (i - 1) % perSide
		local x = side * 52
		local z = 52 + k * (World.PLOT_SIZE + 8)
		-- the open fence faces the path
		local cf = CFrame.new(x, 0, z) * CFrame.Angles(0, -side * math.pi / 2, 0)
		table.insert(plots, buildPlot(f, i, cf))
	end
	World.plots = plots

	-- leaderboard stand
	local lb = block(f, Vector3.new(26, 30, 2), CFrame.new(0, 17, 200), Color3.fromRGB(40, 32, 56), nil, true)
	lb.Name = "LeaderboardBoard"
	block(f, Vector3.new(2, 4, 2), CFrame.new(-10, 2, 200), Color3.fromRGB(60, 50, 70), nil, true)
	block(f, Vector3.new(2, 4, 2), CFrame.new(10, 2, 200), Color3.fromRGB(60, 50, 70), nil, true)
end

function World.leaderboardPart(): BasePart?
	local folder = World.folder
	if not folder then
		return nil
	end
	local plaza = folder:FindFirstChild("Plaza")
	return if plaza then plaza:FindFirstChild("LeaderboardBoard") :: BasePart? else nil
end

function World.build()
	local folder = Instance.new("Folder")
	folder.Name = "Town"
	World.folder = folder
	buildPlaza(folder)
	local street = Instance.new("Folder")
	street.Name = "Street"
	street.Parent = folder
	for i, d in Config.DISTRICTS do
		buildDistrict(street, i, d)
	end
	-- end of the world
	local endZ = -Formula.streetLength()
	local wall = block(street, Vector3.new(260, 80, 4), CFrame.new(0, 40, endZ - 2), Color3.fromRGB(200, 230, 255), Enum.Material.SmoothPlastic, true)
	wall.Transparency = 0.6
	folder.Parent = Workspace

	local atmosphere = Lighting:FindFirstChildOfClass("Atmosphere") or Instance.new("Atmosphere")
	atmosphere.Density = 0.28
	atmosphere.Offset = 0.1
	atmosphere.Color = Color3.fromRGB(205, 220, 255)
	atmosphere.Decay = Color3.fromRGB(110, 120, 170)
	atmosphere.Glare = 0.2
	atmosphere.Haze = 1.2
	atmosphere.Parent = Lighting
end

return World
