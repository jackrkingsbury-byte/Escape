-- Reveal: the card that pops up when a bird lands on your bread. Rarity spins like a slot
-- machine, then mutation and size pop in one by one. Rarer = longer, louder, more confetti.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Formula = require(Shared:WaitForChild("Formula"))
local NumberFormat = require(Shared:WaitForChild("NumberFormat"))

local Root = require(script.Parent.Root)
local Widgets = require(script.Parent.Widgets)
local BirdView = require(script.Parent.BirdView)
local Effects = require(script.Parent.Parent.Effects)

local Reveal = {}

local C = Widgets.COLORS

local function rgb(c: { number }): Color3
	return Color3.fromRGB(c[1], c[2], c[3])
end

local function rainbowGradient(parent: Instance)
	local g = Instance.new("UIGradient")
	g.Color = ColorSequence.new({
		ColorSequenceKeypoint.new(0, Color3.fromRGB(255, 80, 80)),
		ColorSequenceKeypoint.new(0.25, Color3.fromRGB(255, 220, 60)),
		ColorSequenceKeypoint.new(0.5, Color3.fromRGB(90, 230, 120)),
		ColorSequenceKeypoint.new(0.75, Color3.fromRGB(80, 160, 255)),
		ColorSequenceKeypoint.new(1, Color3.fromRGB(200, 90, 255)),
	})
	g.Parent = parent
	return g
end

local current: Frame? = nil
local closeCurrent: (() -> ())? = nil
local currentReady = false

function Reveal.isOpen(): boolean
	return current ~= nil
end

function Reveal.close()
	if closeCurrent then
		closeCurrent()
	end
end

-- closes the card only once it has finished showing everything (used by "throw again")
function Reveal.tryClose()
	if currentReady then
		Reveal.close()
	end
end

-- result: the ThrowResult from the server. onDone runs when the card goes away.
function Reveal.show(result: any, onDone: (() -> ())?)
	Reveal.close()
	local pet = result.pet
	local species = Config.SPECIES_BY_ID[pet.s]
	local rarity = Config.RARITY_BY_ID[species.rarity]
	local mutation = Config.MUTATION_BY_ID[pet.m] or Config.MUTATIONS[1]
	local size = Config.SIZE_BY_ID[pet.z] or Config.SIZES[1]
	local tier = Config.RARITY_ORDER[rarity.id]
	local rarityColor = rgb(rarity.color)

	local root: Frame = Widgets.make("Frame", {
		Name = "Reveal",
		BackgroundTransparency = 1,
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.fromScale(0.5, 0.46),
		Size = UDim2.fromOffset(520, 470),
		Parent = Root.overlay,
	})
	current = root
	if tier >= 3 then
		Effects.rays(root, rarityColor, 760)
	end

	local card: TextButton = Widgets.make("TextButton", {
		Text = "",
		AutoButtonColor = false,
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.fromScale(0.5, 0.5),
		Size = UDim2.fromOffset(460, 430),
		BackgroundColor3 = C.panel,
		ZIndex = 2,
		Parent = root,
	})
	Widgets.corner(card, 26)
	local cardStroke = Widgets.stroke(card, 6, rarityColor)
	Widgets.pop(card, 0.4)

	local top = if result.isNew then "NEW BIRD!" else "A BIRD CAME!"
	local ribbon: Frame = Widgets.make("Frame", {
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.new(0.5, 0, 0, 0),
		Size = UDim2.fromOffset(260, 52),
		BackgroundColor3 = if result.isNew then C.pink else C.blue,
		ZIndex = 4,
		Parent = card,
	})
	Widgets.corner(ribbon, 16)
	Widgets.stroke(ribbon, 3)
	Widgets.label({ Text = top, Size = UDim2.new(1, -16, 1, -8), Position = UDim2.fromOffset(8, 4), TextSize = 34, ZIndex = 5, Parent = ribbon })

	local viewHolder: Frame = Widgets.make("Frame", {
		BackgroundColor3 = rarityColor:Lerp(Color3.new(1, 1, 1), 0.7),
		Position = UDim2.new(0.5, 0, 0, 38),
		AnchorPoint = Vector2.new(0.5, 0),
		Size = UDim2.fromOffset(250, 180),
		ZIndex = 3,
		Parent = card,
	})
	Widgets.corner(viewHolder, 18)
	local _, model = BirdView.make(viewHolder, pet, { ZIndex = 4 })

	local nameLabel = Widgets.label({
		Text = species.name,
		Position = UDim2.new(0.5, 0, 0, 222),
		AnchorPoint = Vector2.new(0.5, 0),
		Size = UDim2.new(1, -30, 0, 50),
		TextSize = 44,
		ZIndex = 4,
		Parent = card,
	})

	local chips: Frame = Widgets.make("Frame", {
		BackgroundTransparency = 1,
		Position = UDim2.new(0.5, 0, 0, 278),
		AnchorPoint = Vector2.new(0.5, 0),
		Size = UDim2.new(1, -30, 0, 44),
		ZIndex = 4,
		Parent = card,
	})
	Widgets.make("UIListLayout", {
		FillDirection = Enum.FillDirection.Horizontal,
		HorizontalAlignment = Enum.HorizontalAlignment.Center,
		Padding = UDim.new(0, 8),
		SortOrder = Enum.SortOrder.LayoutOrder,
		Parent = chips,
	})
	local function chip(text: string, color: Color3, order: number, rainbow: boolean?): (Frame, TextLabel)
		local f: Frame = Widgets.make("Frame", {
			Size = UDim2.fromOffset(136, 42),
			BackgroundColor3 = color,
			LayoutOrder = order,
			ZIndex = 5,
			Parent = chips,
		})
		Widgets.corner(f, 12)
		Widgets.stroke(f, 3)
		if rainbow then
			rainbowGradient(f)
		end
		local l = Widgets.label({ Text = text, Size = UDim2.new(1, -10, 1, -6), Position = UDim2.fromOffset(5, 3), TextSize = 26, ZIndex = 6, Parent = f })
		Widgets.pop(f, 0.3)
		return f, l
	end

	local incomeLabel = Widgets.label({
		Text = "",
		TextColor3 = Color3.fromRGB(120, 255, 120),
		Position = UDim2.new(0.5, 0, 0, 328),
		AnchorPoint = Vector2.new(0.5, 0),
		Size = UDim2.new(1, -30, 0, 38),
		TextSize = 34,
		ZIndex = 4,
		Parent = card,
	})
	local oddsLabel = Widgets.label({
		Text = "",
		TextColor3 = C.ink,
		Outline = false,
		Position = UDim2.new(0.5, 0, 0, 368),
		AnchorPoint = Vector2.new(0.5, 0),
		Size = UDim2.new(1, -30, 0, 26),
		TextSize = 22,
		ZIndex = 4,
		Parent = card,
	})
	local hint = Widgets.label({
		Text = "",
		TextColor3 = C.greyDark,
		Outline = false,
		Position = UDim2.new(0.5, 0, 1, -32),
		AnchorPoint = Vector2.new(0.5, 0),
		Size = UDim2.new(1, -30, 0, 24),
		TextSize = 20,
		ZIndex = 4,
		Parent = card,
	})

	-- spin the bird
	local spinConn = RunService.RenderStepped:Connect(function()
		BirdView.spin(model, math.rad(25) + math.sin(os.clock() * 1.6) * 0.6)
	end)

	local closed = false
	local ready = false
	local function close()
		if closed then
			return
		end
		closed = true
		current = nil
		closeCurrent = nil
		currentReady = false
		spinConn:Disconnect()
		Widgets.tween(card, 0.18, { BackgroundTransparency = 1 })
		local scale = card:FindFirstChildOfClass("UIScale")
		if scale then
			Widgets.tween(scale, 0.18, { Scale = 0.6 }, Enum.EasingStyle.Back, Enum.EasingDirection.In)
		end
		task.delay(0.2, function()
			root:Destroy()
		end)
		if onDone then
			task.spawn(onDone)
		end
	end
	closeCurrent = close
	card.Activated:Connect(function()
		if ready then
			close()
		end
	end)

	task.spawn(function()
		-- 1) rarity "slot machine"
		local spinTime = ({ 0.2, 0.3, 0.6, 0.8, 1.1, 1.4, 1.9 })[tier] or 0.5
		local rarityChip, rarityText = chip("...", C.grey, 1)
		local t0 = os.clock()
		local step = 0
		while os.clock() - t0 < spinTime and not closed do
			step += 1
			local r = Config.RARITIES[(step % math.max(tier, 2)) + 1]
			rarityText.Text = r.id
			rarityChip.BackgroundColor3 = rgb(r.color)
			Effects.sound("click", 0.25, 0.8 + step * 0.04)
			task.wait(0.07)
		end
		if closed then
			return
		end
		rarityText.Text = rarity.id
		rarityChip.BackgroundColor3 = rarityColor
		if rarity.rainbow then
			rainbowGradient(rarityChip)
			rainbowGradient(nameLabel)
		end
		nameLabel.TextColor3 = rarityColor:Lerp(Color3.new(1, 1, 1), 0.25)
		Widgets.pop(rarityChip, 0.5)
		Effects.sound("ping", 0.5, 0.8 + tier * 0.08)

		-- 2) mutation and size
		if mutation.id ~= "None" then
			task.wait(0.35)
			chip(mutation.name, rgb(mutation.color), 2, mutation.rainbow)
			Effects.sound("ping", 0.55, 1.2 + Config.MUTATION_ORDER[mutation.id] * 0.08)
		end
		if size.id ~= "Normal" then
			task.wait(0.35)
			chip(size.name, rgb(size.color), 3)
			Effects.sound("ping", 0.55, 0.9 + Config.SIZE_ORDER[size.id] * 0.06)
		end
		if closed then
			return
		end
		nameLabel.Text = Formula.petName(pet)
		incomeLabel.Text = "+" .. NumberFormat.cash(pet.inc or Formula.petIncome(pet)) .. "/s"
		local district = Config.DISTRICTS[pet.d]
		oddsLabel.Text = ("%s  ·  caught in %s"):format(NumberFormat.odds(result.odds or 1), if district then district.name else "town")
		if result.soldName then
			hint.Text = ("Bag full: sold %s for %s"):format(result.soldName, NumberFormat.cash(result.soldPrice or 0))
		else
			hint.Text = "tap to continue"
		end

		-- 3) celebrate
		local rare = tier + (Config.MUTATION_ORDER[mutation.id] - 1) + (Config.SIZE_ORDER[size.id] - 1)
		if tier >= 5 or rare >= 6 then
			Effects.confetti(Root.overlay, if tier >= 6 then 140 else 80, { rarityColor, C.yellow, C.white, C.pink })
			Effects.shake(if tier >= 6 then 1.2 else 0.7, 0.7)
		elseif tier >= 4 or rare >= 4 then
			Effects.confetti(Root.overlay, 40, { rarityColor, C.white })
			Effects.shake(0.35, 0.4)
		end
		if tier >= 6 then
			cardStroke.Thickness = 9
		end
		ready = true
		currentReady = true
		local stay = 1.6 + math.max(0, tier - 2) * 0.6 + (if mutation.id ~= "None" then 0.4 else 0)
		task.wait(stay)
		close()
	end)
end

return Reveal
