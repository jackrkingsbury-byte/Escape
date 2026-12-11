-- Hud: everything on screen while playing. Cash (top left), menu buttons (left), how far down the
-- street you have got (top), the THROW button with its power meter (bottom), the distance counter
-- while the bread flies, town event banner, big "someone caught a Mythic!" banners and tips.

local Lighting = game:GetService("Lighting")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Formula = require(Shared:WaitForChild("Formula"))
local NumberFormat = require(Shared:WaitForChild("NumberFormat"))
local Remotes = require(Shared:WaitForChild("Remotes"))

local Effects = require(script.Parent.Parent.Effects)
local State = require(script.Parent.Parent.State)
local Thrower = require(script.Parent.Parent.Thrower)
local Panels = require(script.Parent.Panels)
local Root = require(script.Parent.Root)
local Widgets = require(script.Parent.Widgets)

local Hud = {}

local C = Widgets.COLORS
local player = Players.LocalPlayer

local function rgb(c: { number }): Color3
	return Color3.fromRGB(c[1], c[2], c[3])
end

local function meters(n: number): string
	if n < 1000 then
		return string.format("%.1fm", n)
	end
	return NumberFormat.meters(n)
end

------------------------------------------------------------------------------------------------
-- Cash (top left)
------------------------------------------------------------------------------------------------

local cashBox: Frame = Widgets.make("Frame", {
	Name = "Cash",
	Position = UDim2.fromOffset(16, 66),
	Size = UDim2.fromOffset(300, 92),
	BackgroundColor3 = Color3.fromRGB(40, 34, 58),
	BackgroundTransparency = 0.12,
	Parent = Root.hud,
})
Widgets.corner(cashBox, 18)
Widgets.stroke(cashBox, 3)
local cashLabel = Widgets.label({
	Text = "$0",
	TextColor3 = Color3.fromRGB(120, 255, 120),
	TextXAlignment = Enum.TextXAlignment.Left,
	Position = UDim2.fromOffset(16, 6),
	Size = UDim2.new(1, -32, 0, 50),
	TextSize = 48,
	Parent = cashBox,
})
local incomeLabel = Widgets.label({
	Text = "+$0/s",
	TextColor3 = C.yellow,
	TextXAlignment = Enum.TextXAlignment.Left,
	Position = UDim2.fromOffset(16, 56),
	Size = UDim2.new(1, -32, 0, 28),
	TextSize = 26,
	Parent = cashBox,
})

-- active boosts (from codes) under the cash
local boostList: Frame = Widgets.make("Frame", {
	BackgroundTransparency = 1,
	Position = UDim2.fromOffset(16, 166),
	Size = UDim2.fromOffset(300, 90),
	Parent = Root.hud,
})
Widgets.make("UIListLayout", { Padding = UDim.new(0, 6), SortOrder = Enum.SortOrder.LayoutOrder, Parent = boostList })
local boostEnds: { [string]: number } = {}

local function redrawBoosts()
	for _, c in boostList:GetChildren() do
		if c:IsA("Frame") then
			c:Destroy()
		end
	end
	for kind, ends in boostEnds do
		local left = ends - os.clock()
		if left > 0 then
			local chip: Frame = Widgets.make("Frame", {
				Name = kind,
				Size = UDim2.fromOffset(220, 36),
				BackgroundColor3 = if kind == "luck" then C.green else C.yellowDark,
				Parent = boostList,
			})
			Widgets.corner(chip, 12)
			Widgets.stroke(chip, 3)
			local boost = Config.BOOSTS[kind]
			Widgets.label({
				Name = "Text",
				Text = (if boost then boost.name else kind) .. "  " .. NumberFormat.time(left),
				Size = UDim2.new(1, -16, 1, -8),
				Position = UDim2.fromOffset(8, 4),
				TextSize = 24,
				Parent = chip,
			})
		end
	end
end

------------------------------------------------------------------------------------------------
-- Menu buttons (left)
------------------------------------------------------------------------------------------------

local menu: Frame = Widgets.make("Frame", {
	BackgroundTransparency = 1,
	AnchorPoint = Vector2.new(0, 0.5),
	Position = UDim2.new(0, 16, 0.5, 40),
	Size = UDim2.fromOffset(116, 5 * 82),
	Parent = Root.hud,
})
Widgets.make("UIListLayout", { Padding = UDim.new(0, 8), SortOrder = Enum.SortOrder.LayoutOrder, Parent = menu })

local dots: { [string]: Frame } = {}
local MENU = {
	{ id = "shop", text = "SHOP", color = C.yellow },
	{ id = "birds", text = "BIRDS", color = C.blue },
	{ id = "rebirth", text = "REBIRTH", color = C.purple },
	{ id = "index", text = "INDEX", color = C.pink },
	{ id = "codes", text = "CODES", color = C.green },
}
for i, item in MENU do
	local b = Widgets.button({
		Name = item.id,
		Text = item.text,
		Color = item.color,
		Size = UDim2.fromOffset(116, 74),
		TextSize = 28,
		LayoutOrder = i,
		OnClick = function()
			Panels.toggle(item.id)
		end,
		Parent = menu,
	})
	local dot: Frame = Widgets.make("Frame", {
		Name = "Dot",
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.new(1, -6, 0, 6),
		Size = UDim2.fromOffset(24, 24),
		BackgroundColor3 = C.red,
		Visible = false,
		ZIndex = 5,
		Parent = b,
	})
	Widgets.corner(dot, 12)
	Widgets.stroke(dot, 3)
	Widgets.label({ Text = "!", Size = UDim2.fromScale(1, 1), TextSize = 20, ZIndex = 6, Parent = dot })
	dots[item.id] = dot
end

------------------------------------------------------------------------------------------------
-- Street progress (top centre): the 12 districts, how far you have got this run
------------------------------------------------------------------------------------------------

local progress: Frame = Widgets.make("Frame", {
	Name = "Progress",
	BackgroundTransparency = 1,
	AnchorPoint = Vector2.new(0.5, 0),
	Position = UDim2.new(0.5, 0, 0, 62),
	Size = UDim2.fromOffset(620, 64),
	Parent = Root.hud,
})
local bar: Frame = Widgets.make("Frame", {
	BackgroundColor3 = C.ink,
	BackgroundTransparency = 0.25,
	Position = UDim2.fromOffset(0, 16),
	Size = UDim2.new(1, 0, 0, 26),
	Parent = progress,
})
Widgets.corner(bar, 10)
Widgets.stroke(bar, 3)
local segments: { Frame } = {}
local count = #Config.DISTRICTS
for i, d in Config.DISTRICTS do
	local seg: Frame = Widgets.make("Frame", {
		BackgroundColor3 = rgb(d.accent),
		Position = UDim2.new((i - 1) / count, 3, 0, 4),
		Size = UDim2.new(1 / count, -6, 1, -8),
		Parent = bar,
	})
	Widgets.corner(seg, 6)
	segments[i] = seg
end
local rebirthFlag = Widgets.label({
	Text = "REBIRTH",
	TextColor3 = C.yellow,
	AnchorPoint = Vector2.new(0.5, 1),
	Size = UDim2.fromOffset(90, 18),
	TextSize = 16,
	Parent = progress,
})
local progressText = Widgets.label({
	Text = "",
	Position = UDim2.fromOffset(0, 44),
	Size = UDim2.new(1, 0, 0, 24),
	TextSize = 22,
	Parent = progress,
})

local function redrawProgress(data: any)
	local runBest = data.runBest or 1
	for i, seg in segments do
		local reached = i <= runBest
		seg.BackgroundTransparency = if reached then 0 else 0.75
	end
	local need = Formula.rebirthDistrict(data.rebirths)
	rebirthFlag.Position = UDim2.new((need - 0.5) / count, 0, 0, 16)
	local here = Config.DISTRICTS[runBest]
	local nextD = Config.DISTRICTS[runBest + 1]
	if nextD then
		progressText.Text = ("%s  →  next: %s at %s"):format(here.name, nextD.name, meters(nextD.start))
	else
		progressText.Text = here.name .. "  ·  the end of the street!"
	end
end

------------------------------------------------------------------------------------------------
-- Throw button and power meter (bottom centre)
------------------------------------------------------------------------------------------------

local throwArea: Frame = Widgets.make("Frame", {
	Name = "ThrowArea",
	BackgroundTransparency = 1,
	AnchorPoint = Vector2.new(0.5, 1),
	Position = UDim2.new(0.5, 0, 1, -18),
	Size = UDim2.fromOffset(480, 250),
	Parent = Root.hud,
})

local throwButton = Widgets.button({
	Name = "Throw",
	Text = "THROW!",
	Color = C.yellow,
	AnchorPoint = Vector2.new(0.5, 1),
	Position = UDim2.new(0.5, 0, 1, 0),
	Size = UDim2.fromOffset(300, 96),
	TextSize = 56,
	Radius = 24,
	Parent = throwArea,
})

local meter: Frame = Widgets.make("Frame", {
	Name = "Meter",
	AnchorPoint = Vector2.new(0.5, 1),
	Position = UDim2.new(0.5, 0, 1, -110),
	Size = UDim2.fromOffset(440, 42),
	BackgroundColor3 = C.ink,
	BackgroundTransparency = 0.15,
	Visible = false,
	Parent = throwArea,
})
Widgets.corner(meter, 14)
Widgets.stroke(meter, 3)
local fill: Frame = Widgets.make("Frame", {
	BackgroundColor3 = Color3.new(1, 1, 1),
	Position = UDim2.fromOffset(4, 4),
	Size = UDim2.new(0, 0, 1, -8),
	Parent = meter,
})
Widgets.corner(fill, 10)
Widgets.make("UIGradient", {
	Color = ColorSequence.new({
		ColorSequenceKeypoint.new(0, Color3.fromRGB(90, 220, 110)),
		ColorSequenceKeypoint.new(0.6, Color3.fromRGB(255, 210, 60)),
		ColorSequenceKeypoint.new(1, Color3.fromRGB(255, 90, 60)),
	}),
	Parent = fill,
})
local perfectZone: Frame = Widgets.make("Frame", {
	AnchorPoint = Vector2.new(1, 0),
	Position = UDim2.new(1, -4, 0, 4),
	Size = UDim2.new(1 - Config.THROW.perfectAt, -4, 1, -8),
	BackgroundColor3 = C.yellow,
	BackgroundTransparency = 0.35,
	ZIndex = 2,
	Parent = meter,
})
Widgets.corner(perfectZone, 8)
Widgets.label({
	Text = "PERFECT",
	TextColor3 = C.yellow,
	AnchorPoint = Vector2.new(1, 1),
	Position = UDim2.new(1, 0, 0, -2),
	Size = UDim2.fromOffset(110, 22),
	TextSize = 20,
	Parent = meter,
})
local marker: Frame = Widgets.make("Frame", {
	AnchorPoint = Vector2.new(0.5, 0.5),
	Position = UDim2.fromScale(0, 0.5),
	Size = UDim2.new(0, 8, 1, 14),
	BackgroundColor3 = Color3.new(1, 1, 1),
	ZIndex = 3,
	Parent = meter,
})
Widgets.corner(marker, 4)
Widgets.stroke(marker, 2)

local infoLabel = Widgets.label({
	Text = "",
	AnchorPoint = Vector2.new(0.5, 1),
	Position = UDim2.new(0.5, 0, 1, -104),
	Size = UDim2.fromOffset(480, 28),
	TextSize = 24,
	Parent = throwArea,
})
local tipLabel = Widgets.label({
	Text = "",
	TextColor3 = C.yellow,
	AnchorPoint = Vector2.new(0.5, 1),
	Position = UDim2.new(0.5, 0, 1, -160),
	Size = UDim2.fromOffset(640, 32),
	TextSize = 28,
	Parent = throwArea,
})

local isTouch = UserInputService.TouchEnabled and not UserInputService.KeyboardEnabled

local function redrawInfo(data: any)
	local bread = Config.BREAD_BY_ID[data.bread] or Config.BREADS[1]
	local maxD = Formula.maxDistance(data.arm, data.rebirths)
	local hint = if isTouch then "" else "   ·   hold E or click"
	infoLabel.Text = ("%s  ·  up to %s%s"):format(bread.name, meters(maxD), hint)
end

-- button press / release (touch and mouse on the button, E, gamepad R2 or X, or click the world)
local pressedBy: Enum.UserInputType? = nil
throwButton.MouseButton1Down:Connect(function()
	pressedBy = if UserInputService.TouchEnabled and not UserInputService.MouseEnabled then Enum.UserInputType.Touch else Enum.UserInputType.MouseButton1
	Thrower.press()
end)

local THROW_KEYS = { [Enum.KeyCode.E] = true, [Enum.KeyCode.ButtonR2] = true, [Enum.KeyCode.ButtonX] = true }

UserInputService.InputBegan:Connect(function(input: InputObject, processed: boolean)
	if processed then
		return
	end
	if THROW_KEYS[input.KeyCode] then
		Thrower.press()
	elseif input.UserInputType == Enum.UserInputType.MouseButton1 and not Root.anyOpen() then
		pressedBy = Enum.UserInputType.MouseButton1
		Thrower.press()
	end
end)

UserInputService.InputEnded:Connect(function(input: InputObject)
	if THROW_KEYS[input.KeyCode] then
		Thrower.release()
	elseif pressedBy and (input.UserInputType == Enum.UserInputType.MouseButton1 or input.UserInputType == Enum.UserInputType.Touch) then
		pressedBy = nil
		Thrower.release()
	end
end)

------------------------------------------------------------------------------------------------
-- While the bread flies: distance counter and district call-outs
------------------------------------------------------------------------------------------------

local flightHud: Frame = Widgets.make("Frame", {
	Name = "Flight",
	BackgroundTransparency = 1,
	AnchorPoint = Vector2.new(0.5, 0),
	Position = UDim2.new(0.5, 0, 0, 140),
	Size = UDim2.fromOffset(700, 170),
	Visible = false,
	Parent = Root.hud,
})
local distanceLabel = Widgets.label({ Text = "0m", Size = UDim2.new(1, 0, 0, 92), TextSize = 88, Outline = 4, Parent = flightHud })
local districtLabel = Widgets.label({ Text = "", Position = UDim2.fromOffset(0, 92), Size = UDim2.new(1, 0, 0, 46), TextSize = 42, Outline = 3, Parent = flightHud })
local ruleLabel = Widgets.label({ Text = "", TextColor3 = C.cream, Position = UDim2.fromOffset(0, 138), Size = UDim2.new(1, 0, 0, 30), TextSize = 26, Parent = flightHud })

local function showDistrict(i: number)
	local d = Config.DISTRICTS[i]
	districtLabel.Text = string.upper(d.name)
	districtLabel.TextColor3 = rgb(d.accent):Lerp(Color3.new(1, 1, 1), 0.2)
	ruleLabel.Text = d.rule
	Widgets.pop(districtLabel, 0.5)
end

-- big text that pops up in the middle and fades away
local function popText(text: string, color: Color3, y: number, size: number?)
	local label = Widgets.label({
		Text = text,
		TextColor3 = color,
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.new(0.5, 0, 0, y),
		Size = UDim2.fromOffset(800, (size or 70) + 10),
		TextSize = size or 70,
		Outline = 4,
		Parent = Root.overlay,
	})
	Widgets.pop(label, 0.3)
	task.delay(1.3, function()
		Widgets.tween(label, 0.3, { TextTransparency = 1 })
		local stroke = label:FindFirstChildOfClass("UIStroke")
		if stroke then
			Widgets.tween(stroke, 0.3, { Transparency = 1 })
		end
		task.wait(0.32)
		label:Destroy()
	end)
end

local currentDistrict = 1
Thrower.hooks.flightStart = function(result: any)
	flightHud.Visible = true
	currentDistrict = 1
	distanceLabel.Text = "0m"
	showDistrict(1)
	if result.lucky then
		popText("LUCKY THROW!", C.green, 330, 76)
		Effects.sound("ping", 0.6, 1.5)
	elseif result.perfect then
		popText("PERFECT!", C.yellow, 330, 76)
		Effects.sound("ping", 0.6, 1.3)
	end
end

Thrower.hooks.flightStep = function(m: number, district: number)
	distanceLabel.Text = meters(m)
	if district ~= currentDistrict then
		currentDistrict = district
		showDistrict(district)
		Effects.sound("ping", 0.35, 0.8 + district * 0.06)
	end
end

Thrower.hooks.landed = function(result: any)
	distanceLabel.Text = meters(result.distance)
	Widgets.pop(distanceLabel, 0.7)
	if result.newBest then
		popText("NEW BEST!", C.pink, 330, 64)
	elseif result.newDistrict then
		popText("NEW DISTRICT!", C.blue, 330, 64)
	end
end

Thrower.hooks.finished = function()
	flightHud.Visible = false
end

------------------------------------------------------------------------------------------------
-- "IN THIS TOWN…" event banner + a colour tint on the whole town while it lasts
------------------------------------------------------------------------------------------------

local eventBanner: Frame = Widgets.make("Frame", {
	Name = "Event",
	AnchorPoint = Vector2.new(0.5, 0),
	Position = UDim2.new(0.5, 0, 0, 134),
	Size = UDim2.fromOffset(560, 78),
	BackgroundColor3 = C.ink,
	Visible = false,
	Parent = Root.hud,
})
Widgets.corner(eventBanner, 18)
Widgets.stroke(eventBanner, 4)
local eventTitle = Widgets.label({ Text = "", Position = UDim2.fromOffset(12, 6), Size = UDim2.new(1, -24, 0, 36), TextSize = 32, Parent = eventBanner })
local eventEffect = Widgets.label({ Text = "", TextColor3 = C.yellow, Position = UDim2.fromOffset(12, 44), Size = UDim2.new(1, -24, 0, 28), TextSize = 26, Parent = eventBanner })

local tint = Instance.new("ColorCorrectionEffect")
tint.Name = "TownEventTint"
tint.Parent = Lighting

local shownEvent = ""
local function refreshEvent()
	local id = Workspace:GetAttribute("TownEvent")
	local ends = Workspace:GetAttribute("TownEventEnds")
	local event = if type(id) == "string" then Config.EVENT_BY_ID[id] else nil
	local left = if type(ends) == "number" then ends - Workspace:GetServerTimeNow() else 0
	if event and left > 0 then
		eventBanner.Visible = true
		eventTitle.Text = event.title
		eventEffect.Text = event.effect .. "  ·  " .. NumberFormat.time(left)
		if shownEvent ~= event.id then
			shownEvent = event.id
			local color = rgb(event.color)
			eventBanner.BackgroundColor3 = color:Lerp(Color3.new(0, 0, 0), 0.35)
			Widgets.pop(eventBanner, 0.5)
			Effects.sound("ping", 0.7, 0.7)
			Root.toast(event.title, color:Lerp(Color3.new(0, 0, 0), 0.3))
			Widgets.tween(tint, 1.5, { TintColor = Color3.new(1, 1, 1):Lerp(color, 0.15), Saturation = 0.15 })
		end
	else
		eventBanner.Visible = false
		if shownEvent ~= "" then
			shownEvent = ""
			Widgets.tween(tint, 1.5, { TintColor = Color3.new(1, 1, 1), Saturation = 0 })
		end
	end
end
Workspace:GetAttributeChangedSignal("TownEvent"):Connect(refreshEvent)

------------------------------------------------------------------------------------------------
-- Big banner when anyone in the server catches something very rare
------------------------------------------------------------------------------------------------

local announceQueue: { any } = {}
local announcing = false

local function playAnnouncements()
	if announcing then
		return
	end
	announcing = true
	while #announceQueue > 0 do
		local info = table.remove(announceQueue, 1)
		local rarity = Config.RARITY_BY_ID[info.rarity]
		local color = if rarity then rgb(rarity.color) else C.yellow
		local banner: Frame = Widgets.make("Frame", {
			AnchorPoint = Vector2.new(0.5, 0),
			Position = UDim2.new(0.5, 0, 0, 222),
			Size = UDim2.fromOffset(720, 70),
			BackgroundColor3 = color:Lerp(Color3.new(0, 0, 0), 0.45),
			Parent = Root.toasts,
		})
		Widgets.corner(banner, 18)
		Widgets.stroke(banner, 4, color)
		Widgets.label({
			Text = ("%s caught a %s!"):format(info.name, info.pet),
			TextColor3 = color:Lerp(Color3.new(1, 1, 1), 0.3),
			Position = UDim2.fromOffset(12, 4),
			Size = UDim2.new(1, -24, 0, 38),
			TextSize = 34,
			Parent = banner,
		})
		Widgets.label({
			Text = ("%s  ·  %s"):format(info.rarity, info.odds),
			Position = UDim2.fromOffset(12, 42),
			Size = UDim2.new(1, -24, 0, 24),
			TextSize = 22,
			Parent = banner,
		})
		Widgets.pop(banner, 0.4)
		Effects.sound("ping", 0.6, 1.6)
		task.wait(4.5)
		banner:Destroy()
		task.wait(0.2)
	end
	announcing = false
end

Remotes.event("Announce").OnClientEvent:Connect(function(info: any)
	if type(info) == "table" and #announceQueue < 5 then
		table.insert(announceQueue, info)
		task.spawn(playAnnouncements)
	end
end)

------------------------------------------------------------------------------------------------
-- Tips under the street bar: one useful next step at a time
------------------------------------------------------------------------------------------------

local TIPS = {
	"Farther districts bring rarer birds!",
	"PERFECT throws fly 25% farther.",
	"Better bread = more luck.",
	"Your best birds sit in your coop and earn cash.",
	"Every new bird in the INDEX gives +2% cash.",
	"Watch for IN THIS TOWN… events: they change the rules!",
}

local function tipFor(data: any): string
	if data.throws == 0 then
		return if isTouch then "Hold THROW, let go when the bar is full!" else "Hold THROW (or E), let go when the bar is full!"
	end
	if data.throws < 3 then
		return "Throw again! Every throw brings a bird."
	end
	local cash = State.cash()
	local need = Formula.rebirthDistrict(data.rebirths)
	if data.runBest >= need and cash >= Formula.rebirthCost(data.rebirths) then
		return "You can REBIRTH! Move to a new town for +50% cash forever."
	end
	if data.arm < Config.ARM.maxLevel and cash >= Formula.armCost(data.arm) and data.throws < 40 then
		return "Open the SHOP: a stronger arm throws farther!"
	end
	if #data.pets >= Config.BAG_SIZE - 5 then
		return "Your bag is almost full: sell spare birds in BIRDS."
	end
	return TIPS[(math.floor(os.clock() / 12) % #TIPS) + 1]
end

------------------------------------------------------------------------------------------------
-- Updating
------------------------------------------------------------------------------------------------

local function redrawDots(data: any)
	local cash = State.cash()
	local canShop = (data.arm < Config.ARM.maxLevel and cash >= Formula.armCost(data.arm))
		or (data.luckLevel < Config.LUCK.maxLevel and cash >= Formula.luckCost(data.luckLevel))
	if not canShop then
		for _, bread in Config.BREADS do
			if not data.breads[bread.id] and cash >= bread.price then
				canShop = true
				break
			end
		end
	end
	dots.shop.Visible = canShop and data.throws > 0
	local need = Formula.rebirthDistrict(data.rebirths)
	dots.rebirth.Visible = data.runBest >= need and cash >= Formula.rebirthCost(data.rebirths)
	dots.birds.Visible = #data.pets >= Config.BAG_SIZE - 5
end

State.onChange(function(data: any)
	redrawProgress(data)
	redrawInfo(data)
	redrawDots(data)
	boostEnds = {}
	for kind, left in data.boosts or {} do
		boostEnds[kind] = os.clock() + left
	end
	redrawBoosts()
	tipLabel.Text = tipFor(data)
end)

Thrower.hooks.stateChanged = function(s: string)
	if s == "idle" then
		Widgets.setButtonText(throwButton, "THROW!")
		Widgets.setButtonColor(throwButton, C.yellow)
	elseif s == "charging" then
		Widgets.setButtonText(throwButton, "LET GO!")
		Widgets.setButtonColor(throwButton, C.red)
	else
		Widgets.setButtonText(throwButton, "...")
		Widgets.setButtonColor(throwButton, C.grey)
	end
	throwButton.Visible = s ~= "revealing"
	meter.Visible = s == "charging" or s == "waiting"
	infoLabel.Visible = not meter.Visible
end

-- smooth cash counter, meter, boosts and event timer
local shownCash = 0
local lastCash: number? = nil
local slowTimer = 0
RunService.RenderStepped:Connect(function(dt: number)
	local cash = State.cash()
	if cash < shownCash then
		shownCash = cash
	else
		shownCash += (cash - shownCash) * math.min(1, dt * 10)
		if cash - shownCash < 0.5 then
			shownCash = cash
		end
	end
	cashLabel.Text = NumberFormat.cash(shownCash)

	local s = Thrower.state()
	if s == "charging" or s == "waiting" then
		local m = if s == "charging" and not Thrower.isHolding() then Thrower.frozenMeter
			elseif s == "charging" then Thrower.meter()
			else Thrower.frozenMeter
		fill.Size = UDim2.new(m, -8 * m, 1, -8)
		marker.Position = UDim2.new(m, 0, 0.5, 0)
		local perfect = Formula.isPerfect(m)
		perfectZone.BackgroundTransparency = if perfect then 0 else 0.35
		marker.BackgroundColor3 = if perfect then C.yellow else Color3.new(1, 1, 1)
	end

	slowTimer += dt
	if slowTimer >= 0.5 then
		slowTimer = 0
		incomeLabel.Text = "+" .. NumberFormat.cash(State.income()) .. "/s"
		for _, chip in boostList:GetChildren() do
			local ends = boostEnds[chip.Name]
			local text = chip:FindFirstChild("Text") :: TextLabel?
			if ends and text then
				local left = ends - os.clock()
				if left <= 0 then
					chip:Destroy()
				else
					local boost = Config.BOOSTS[chip.Name]
					text.Text = (if boost then boost.name else chip.Name) .. "  " .. NumberFormat.time(left)
				end
			end
		end
		refreshEvent()
		if State.data then
			redrawDots(State.data)
			tipLabel.Text = tipFor(State.data)
		end
	end
end)

-- "+$12" floating up from the cash box every time the coop pays
player:GetAttributeChangedSignal("Cash"):Connect(function()
	local cash = State.cash()
	if lastCash and cash > lastCash then
		Effects.floatText(Root.hud, "+" .. NumberFormat.cash(cash - lastCash), UDim2.fromOffset(250, 150), Color3.fromRGB(120, 255, 120))
	end
	lastCash = cash
end)

function Hud.start()
	refreshEvent()
	local hook = Thrower.hooks.stateChanged
	if hook then
		hook(Thrower.state())
	end
end

return Hud
