-- Panels: the menus. SHOP (arm, luck, coop space, breads), BIRDS (your birds, selling),
-- REBIRTH (move to a new town), INDEX (every bird, found or not), CODES, and the
-- "welcome back" card. Each menu redraws from State.data whenever it is open and data changes.

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Formula = require(Shared:WaitForChild("Formula"))
local NumberFormat = require(Shared:WaitForChild("NumberFormat"))
local Rolls = require(Shared:WaitForChild("Rolls"))

local Effects = require(script.Parent.Parent.Effects)
local Flights = require(script.Parent.Parent.Flights)
local State = require(script.Parent.Parent.State)
local BirdView = require(script.Parent.BirdView)
local Root = require(script.Parent.Root)
local Widgets = require(script.Parent.Widgets)

local Panels = {}

local C = Widgets.COLORS

local function rgb(c: { number }): Color3
	return Color3.fromRGB(c[1], c[2], c[3])
end

local function clear(container: Instance)
	for _, child in container:GetChildren() do
		if child:IsA("GuiObject") then
			child:Destroy()
		end
	end
end

local function textLabel(props: { [string]: any }): TextLabel
	-- dark text without outline, for light card backgrounds
	props.Outline = false
	props.TextColor3 = props.TextColor3 or C.ink
	return Widgets.label(props)
end

-- a button that asks "SURE?" on the first press and acts on the second
local function confirmButton(props: { [string]: any }, action: () -> ())
	local text = props.Text
	local armed = false
	local button: TextButton
	props.OnClick = function()
		if armed then
			armed = false
			Widgets.setButtonText(button, text)
			action()
		else
			armed = true
			Widgets.setButtonText(button, "SURE?")
			task.delay(3, function()
				if armed and button.Parent then
					armed = false
					Widgets.setButtonText(button, text)
				end
			end)
		end
	end
	button = Widgets.button(props)
	return button
end

type PanelInfo = { frame: Frame, content: Frame, redraw: (any) -> () }
local panels: { [string]: PanelInfo } = {}

local function register(id: string, frame: Frame, content: Frame, redraw: (any) -> ())
	panels[id] = { frame = frame, content = content, redraw = redraw }
end

function Panels.toggle(id: string)
	local p = panels[id]
	if not p then
		return
	end
	if not Root.isOpen(p.frame) and State.data then
		p.redraw(State.data)
	end
	Root.openPanel(p.frame)
end

function Panels.close()
	Root.closePanel()
end

State.onChange(function(data: any)
	for _, p in panels do
		if Root.isOpen(p.frame) then
			p.redraw(data)
		end
	end
end)

-- cash changes every second: keep shop buttons green/grey without rebuilding everything
local priceButtons: { { button: TextButton, price: number } } = {}
task.spawn(function()
	while true do
		task.wait(0.5)
		local cash = State.cash()
		for _, entry in priceButtons do
			if entry.button.Parent then
				Widgets.setButtonColor(entry.button, if cash >= entry.price then C.green else C.grey)
			end
		end
	end
end)

------------------------------------------------------------------------------------------------
-- SHOP
------------------------------------------------------------------------------------------------

do
	local frame, content = Root.makePanel("SHOP", C.yellow, Vector2.new(720, 520))
	local tab = "upgrades"
	local tabs: Frame = Widgets.make("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 52), Parent = content })
	Widgets.make("UIListLayout", {
		FillDirection = Enum.FillDirection.Horizontal,
		HorizontalAlignment = Enum.HorizontalAlignment.Center,
		Padding = UDim.new(0, 12),
		Parent = tabs,
	})
	local body: Frame = Widgets.make("Frame", {
		BackgroundTransparency = 1,
		Position = UDim2.fromOffset(0, 62),
		Size = UDim2.new(1, 0, 1, -62),
		Parent = content,
	})
	local scroller = Root.makeScroller(body, nil, 10)
	local redraw: (any) -> ()

	local upgradesTab = Widgets.button({ Text = "UPGRADES", Color = Color3.fromRGB(255, 140, 60), Size = UDim2.fromOffset(220, 50), TextSize = 28, LayoutOrder = 1, Parent = tabs })
	local breadTab = Widgets.button({ Text = "BREAD", Color = C.yellow, Size = UDim2.fromOffset(220, 50), TextSize = 28, LayoutOrder = 2, Parent = tabs })

	local function row(order: number, color: Color3, height: number?): Frame
		local r: Frame = Widgets.make("Frame", {
			Size = UDim2.new(1, -24, 0, height or 112),
			BackgroundColor3 = color:Lerp(Color3.new(1, 1, 1), 0.55),
			LayoutOrder = order,
			Parent = scroller,
		})
		Widgets.corner(r, 16)
		Widgets.stroke(r, 3)
		return r
	end

	local function buyButton(parent: Instance, price: number?, text: string?, onClick: () -> ()): TextButton
		local b = Widgets.button({
			Text = text or NumberFormat.cash(price or 0),
			Color = if price and State.cash() < price then C.grey else C.green,
			AnchorPoint = Vector2.new(1, 0.5),
			Position = UDim2.new(1, -14, 0.5, 0),
			Size = UDim2.fromOffset(170, 62),
			TextSize = 30,
			OnClick = onClick,
			Parent = parent,
		})
		if price then
			table.insert(priceButtons, { button = b, price = price })
		end
		return b
	end

	local function upgradeRow(order: number, color: Color3, title: string, level: string, desc: string, price: number?, action: string)
		local r = row(order, color)
		Widgets.label({ Text = title, TextXAlignment = Enum.TextXAlignment.Left, Position = UDim2.fromOffset(16, 10), Size = UDim2.new(1, -220, 0, 40), TextSize = 34, Parent = r })
		textLabel({ Text = level, TextXAlignment = Enum.TextXAlignment.Left, Position = UDim2.fromOffset(18, 50), Size = UDim2.new(1, -220, 0, 24), TextSize = 22, Parent = r })
		textLabel({ Text = desc, TextXAlignment = Enum.TextXAlignment.Left, Position = UDim2.fromOffset(18, 76), Size = UDim2.new(1, -220, 0, 24), TextSize = 22, Parent = r })
		buyButton(r, price, if price then nil else "MAX", function()
			if price and State.action(action) then
				Effects.sound("ping", 0.6, 1.2)
				Effects.confetti(Root.overlay, 18)
			end
		end)
	end

	local function drawUpgrades(data: any)
		local rebirths = data.rebirths
		local arm = data.arm
		local armMax = arm >= Config.ARM.maxLevel
		upgradeRow(
			1,
			Color3.fromRGB(255, 140, 60),
			Config.ARM.name,
			("Level %d / %d"):format(arm, Config.ARM.maxLevel),
			if armMax
				then ("Throws up to %s"):format(NumberFormat.meters(Formula.maxDistance(arm, rebirths)))
				else ("Throws up to %s  →  %s"):format(NumberFormat.meters(Formula.maxDistance(arm, rebirths)), NumberFormat.meters(Formula.maxDistance(arm + 1, rebirths))),
			if armMax then nil else Formula.armCost(arm),
			"buyArm"
		)
		local luck = data.luckLevel
		local luckMax = luck >= Config.LUCK.maxLevel
		upgradeRow(
			2,
			C.green,
			Config.LUCK.name,
			("Level %d / %d"):format(luck, Config.LUCK.maxLevel),
			if luckMax
				then ("Luck x%.2f"):format(Formula.luckUpgradeMult(luck))
				else ("Luck x%.2f  →  x%.2f"):format(Formula.luckUpgradeMult(luck), Formula.luckUpgradeMult(luck + 1)),
			if luckMax then nil else Formula.luckCost(luck),
			"buyLuck"
		)
		local slots = data.slots
		local slotMax = slots >= Config.SLOTS.max
		upgradeRow(
			3,
			C.blue,
			Config.SLOTS.name,
			("%d / %d birds in your coop"):format(slots, Config.SLOTS.max),
			"Your best birds sit in the coop and earn cash",
			if slotMax then nil else Formula.slotCost(slots),
			"buySlot"
		)
	end

	local function breadIcon(parent: Instance, breadId: string)
		local view = Instance.new("ViewportFrame")
		view.BackgroundTransparency = 1
		view.Position = UDim2.fromOffset(10, 6)
		view.Size = UDim2.fromOffset(84, 84)
		view.Ambient = Color3.fromRGB(210, 200, 190)
		view.LightDirection = Vector3.new(-1, -1.5, -1)
		view.Parent = parent
		local model = Flights.makeBread(breadId)
		for _, d in model:GetDescendants() do
			if d:IsA("Trail") or d:IsA("Sparkles") then
				d:Destroy()
			end
		end
		model:PivotTo(CFrame.Angles(0.5, 0.6, 0.2))
		model.Parent = view
		local camera = Instance.new("Camera")
		local cf, size = model:GetBoundingBox()
		camera.FieldOfView = 40
		camera.CFrame = CFrame.lookAt(cf.Position + Vector3.new(0, 0, math.max(size.X, size.Y, size.Z) * 1.7 + 1), cf.Position)
		camera.Parent = view
		view.CurrentCamera = camera
	end

	local function drawBreads(data: any)
		for i, bread in Config.BREADS do
			local owned = data.breads[bread.id] == true
			local equipped = data.bread == bread.id
			local r = row(i, rgb(bread.color), 96)
			breadIcon(r, bread.id)
			Widgets.label({ Text = bread.name, TextXAlignment = Enum.TextXAlignment.Left, Position = UDim2.fromOffset(104, 12), Size = UDim2.new(1, -300, 0, 38), TextSize = 32, Parent = r })
			textLabel({ Text = ("Luck x%.1f"):format(bread.luck), TextXAlignment = Enum.TextXAlignment.Left, Position = UDim2.fromOffset(106, 52), Size = UDim2.new(1, -300, 0, 26), TextSize = 24, Parent = r })
			if equipped then
				buyButton(r, nil, "EQUIPPED", function() end)
			elseif owned then
				local b = buyButton(r, nil, "EQUIP", function()
					State.action("bread", bread.id)
				end)
				Widgets.setButtonColor(b, C.blue)
			else
				buyButton(r, bread.price, nil, function()
					if State.action("bread", bread.id) then
						Effects.sound("ping", 0.6, 1.3)
						Effects.confetti(Root.overlay, 30)
					end
				end)
			end
		end
	end

	redraw = function(data: any)
		clear(scroller)
		table.clear(priceButtons)
		if tab == "upgrades" then
			drawUpgrades(data)
		else
			drawBreads(data)
		end
		Widgets.setButtonColor(upgradesTab, if tab == "upgrades" then Color3.fromRGB(255, 140, 60) else C.grey)
		Widgets.setButtonColor(breadTab, if tab == "bread" then Color3.fromRGB(255, 140, 60) else C.grey)
	end
	upgradesTab.Activated:Connect(function()
		tab = "upgrades"
		if State.data then
			redraw(State.data)
		end
	end)
	breadTab.Activated:Connect(function()
		tab = "bread"
		if State.data then
			redraw(State.data)
		end
	end)
	register("shop", frame, content, redraw)
end

------------------------------------------------------------------------------------------------
-- BIRDS
------------------------------------------------------------------------------------------------

do
	local frame, content = Root.makePanel("YOUR BIRDS", C.blue, Vector2.new(820, 540))
	local header: Frame = Widgets.make("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 56), Parent = content })
	local stats = textLabel({ Text = "", TextXAlignment = Enum.TextXAlignment.Left, Position = UDim2.fromOffset(6, 8), Size = UDim2.new(1, -300, 0, 40), TextSize = 28, Parent = header })
	confirmButton({
		Text = "SELL SPARE BIRDS",
		Color = C.red,
		AnchorPoint = Vector2.new(1, 0),
		Position = UDim2.new(1, -6, 0, 0),
		Size = UDim2.fromOffset(270, 52),
		TextSize = 26,
		Parent = header,
	}, function()
		if State.action("sellBag") then
			Effects.sound("ping", 0.6, 1)
		end
	end)
	local body: Frame = Widgets.make("Frame", { BackgroundTransparency = 1, Position = UDim2.fromOffset(0, 64), Size = UDim2.new(1, 0, 1, -64), Parent = content })
	local grid = Root.makeScroller(body, Vector2.new(170, 222), 10)

	local function redraw(data: any)
		clear(grid)
		local inCoop = {}
		for _, id in data.coop do
			inCoop[id] = true
		end
		local pets = table.clone(data.pets)
		table.sort(pets, function(a, b)
			if a.inc ~= b.inc then
				return a.inc > b.inc
			end
			return a.id < b.id
		end)
		stats.Text = ("Coop %d/%d  ·  Bag %d/%d  ·  +%s/s"):format(math.min(#data.coop, data.slots), data.slots, #data.pets, Config.BAG_SIZE, NumberFormat.cash(State.income()))
		for i, pet in pets do
			local species = Config.SPECIES_BY_ID[pet.s]
			if not species then
				continue
			end
			local rarity = Config.RARITY_BY_ID[species.rarity]
			local color = rgb(rarity.color)
			local card: Frame = Widgets.make("Frame", {
				BackgroundColor3 = color:Lerp(Color3.new(1, 1, 1), 0.6),
				LayoutOrder = i,
				Parent = grid,
			})
			Widgets.corner(card, 14)
			Widgets.stroke(card, 3, if inCoop[pet.id] then C.greenDark else C.ink)
			local holder: Frame = Widgets.make("Frame", { BackgroundTransparency = 1, Position = UDim2.fromOffset(8, 6), Size = UDim2.new(1, -16, 0, 100), Parent = card })
			BirdView.make(holder, pet)
			Widgets.label({ Text = Formula.petName(pet), Position = UDim2.fromOffset(6, 106), Size = UDim2.new(1, -12, 0, 44), TextWrapped = true, TextSize = 22, Parent = card })
			Widgets.label({ Text = "+" .. NumberFormat.cash(pet.inc) .. "/s", TextColor3 = Color3.fromRGB(120, 255, 120), Position = UDim2.fromOffset(6, 150), Size = UDim2.new(1, -12, 0, 24), TextSize = 22, Parent = card })
			if inCoop[pet.id] then
				local tag: Frame = Widgets.make("Frame", { BackgroundColor3 = C.green, Position = UDim2.new(0.5, 0, 1, -40), AnchorPoint = Vector2.new(0.5, 0), Size = UDim2.new(1, -20, 0, 32), Parent = card })
				Widgets.corner(tag, 10)
				Widgets.stroke(tag, 2)
				Widgets.label({ Text = "IN COOP", Size = UDim2.new(1, -8, 1, -6), Position = UDim2.fromOffset(4, 3), TextSize = 20, Parent = tag })
			else
				confirmButton({
					Text = "SELL " .. NumberFormat.cash(Formula.sellPrice(pet)),
					Color = C.red,
					AnchorPoint = Vector2.new(0.5, 0),
					Position = UDim2.new(0.5, 0, 1, -42),
					Size = UDim2.new(1, -20, 0, 36),
					TextSize = 20,
					Parent = card,
				}, function()
					State.action("sell", pet.id)
				end)
			end
			-- rarity tag in the corner
			local chip = Widgets.label({ Text = species.rarity, TextColor3 = color, AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -6, 0, 4), Size = UDim2.fromOffset(100, 18), TextSize = 16, TextXAlignment = Enum.TextXAlignment.Right, Parent = card })
			chip.ZIndex = 3
		end
	end
	register("birds", frame, content, redraw)
end

------------------------------------------------------------------------------------------------
-- REBIRTH
------------------------------------------------------------------------------------------------

do
	local frame, content = Root.makePanel("REBIRTH", C.purple, Vector2.new(640, 520))
	local list: Frame = Widgets.make("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, 0, 1, -80), Parent = content })
	Widgets.make("UIListLayout", { Padding = UDim.new(0, 8), SortOrder = Enum.SortOrder.LayoutOrder, HorizontalAlignment = Enum.HorizontalAlignment.Center, Parent = list })
	local button = confirmButton({
		Text = "MOVE TO A NEW TOWN",
		Color = C.purple,
		AnchorPoint = Vector2.new(0.5, 1),
		Position = UDim2.new(0.5, 0, 1, -4),
		Size = UDim2.fromOffset(380, 66),
		TextSize = 32,
		Parent = content,
	}, function()
		if State.action("rebirth") then
			Root.closePanel()
			Effects.confetti(Root.overlay, 160)
			Effects.shake(0.8, 0.6)
			Effects.sound("ping", 0.8, 0.6)
		end
	end)

	local function line(order: number, text: string, color: Color3?, size: number?, outline: boolean?)
		local props = {
			Text = text,
			LayoutOrder = order,
			Size = UDim2.new(1, -20, 0, (size or 26) + 6),
			TextSize = size or 26,
			TextWrapped = true,
		}
		if outline then
			props.TextColor3 = color or C.white
			return Widgets.label(props)
		end
		props.TextColor3 = color or C.ink
		return textLabel(props)
	end

	local function redraw(data: any)
		clear(list)
		local r = data.rebirths
		local cfg = Config.REBIRTH
		local need = Formula.rebirthDistrict(r)
		local cost = Formula.rebirthCost(r)
		local reached = data.runBest >= need
		local rich = State.cash() >= cost
		line(1, "In this town… you can always start again.", C.purple, 30, true)
		local function pct(x: number): number
			return math.floor(x * 100 + 0.5)
		end
		line(2, ("Moved %d times: +%d%% cash, +%d%% luck, +%d%% distance"):format(r, pct(r * cfg.incomeBonus), pct(r * cfg.luckBonus), pct(r * cfg.distanceBonus)), C.ink, 24)
		line(3, "TO MOVE AGAIN", C.yellow, 28, true)
		line(4, ("%s  Reach %s  (you: %s)"):format(if reached then "[DONE]" else "[  ]", Config.DISTRICTS[need].name, Config.DISTRICTS[data.runBest].name), if reached then C.greenDark else C.redDark, 24)
		line(5, ("%s  Pay %s"):format(if rich then "[DONE]" else "[  ]", NumberFormat.cash(cost)), if rich then C.greenDark else C.redDark, 24)
		line(6, "YOU GET", C.green, 28, true)
		line(7, ("+%d%% cash, +%d%% luck and +%d%% distance forever"):format(pct(cfg.incomeBonus), pct(cfg.luckBonus), pct(cfg.distanceBonus)), C.ink, 24)
		line(8, "You keep your birds, the index and your best throw.", C.ink, 22)
		line(9, "Cash, Arm Strength, Lucky Feathers and breads start over.", C.ink, 22)
		Widgets.setButtonColor(button, if reached and rich then C.purple else C.grey)
	end
	register("rebirth", frame, content, redraw)
end

------------------------------------------------------------------------------------------------
-- INDEX
------------------------------------------------------------------------------------------------

do
	local frame, content = Root.makePanel("BIRD INDEX", C.pink, Vector2.new(820, 540))
	local stats = textLabel({ Text = "", Size = UDim2.new(1, 0, 0, 40), TextSize = 28, Parent = content })
	local body: Frame = Widgets.make("Frame", { BackgroundTransparency = 1, Position = UDim2.fromOffset(0, 48), Size = UDim2.new(1, 0, 1, -48), Parent = content })
	local grid = Root.makeScroller(body, Vector2.new(140, 186), 10)
	local rarityOdds = Rolls.tierOdds(Config.RARITIES :: any, 1)

	local function redraw(data: any)
		clear(grid)
		local found = Formula.indexCount(data.index)
		stats.Text = ("Found %d / %d birds  ·  +%d%% cash"):format(found, #Config.SPECIES, math.floor(found * Config.INDEX_BONUS * 100 + 0.5))
		for i, species in Config.SPECIES do
			local have = data.index[species.id] ~= nil
			local rarity = Config.RARITY_BY_ID[species.rarity]
			local color = rgb(rarity.color)
			local card: Frame = Widgets.make("Frame", {
				BackgroundColor3 = if have then color:Lerp(Color3.new(1, 1, 1), 0.6) else C.panelDark,
				LayoutOrder = i,
				Parent = grid,
			})
			Widgets.corner(card, 14)
			Widgets.stroke(card, 3)
			local holder: Frame = Widgets.make("Frame", { BackgroundTransparency = 1, Position = UDim2.fromOffset(6, 4), Size = UDim2.new(1, -12, 0, 96), Parent = card })
			BirdView.make(holder, { s = species.id, m = "None", z = "Normal" }, nil, not have)
			Widgets.label({ Text = if have then species.name else "???", Position = UDim2.fromOffset(4, 100), Size = UDim2.new(1, -8, 0, 40), TextWrapped = true, TextSize = 20, Parent = card })
			Widgets.label({ Text = species.rarity, TextColor3 = color, Position = UDim2.fromOffset(4, 140), Size = UDim2.new(1, -8, 0, 20), TextSize = 18, Parent = card })
			local pool = Config.SPECIES_BY_RARITY[species.rarity]
			local p = (rarityOdds[species.rarity] or 0) / #pool
			textLabel({ Text = NumberFormat.odds(p), Position = UDim2.fromOffset(4, 162), Size = UDim2.new(1, -8, 0, 18), TextSize = 16, Parent = card })
		end
	end
	register("index", frame, content, redraw)
end

------------------------------------------------------------------------------------------------
-- CODES
------------------------------------------------------------------------------------------------

do
	local frame, content = Root.makePanel("CODES", C.green, Vector2.new(520, 320))
	textLabel({ Text = "Codes are hidden in In This Town videos!", Size = UDim2.new(1, 0, 0, 30), TextSize = 24, Parent = content })
	local box: TextBox = Widgets.make("TextBox", {
		PlaceholderText = "type a code",
		Text = "",
		ClearTextOnFocus = false,
		Font = Widgets.FONT,
		TextSize = 34,
		TextColor3 = C.ink,
		PlaceholderColor3 = C.grey,
		BackgroundColor3 = C.white,
		AnchorPoint = Vector2.new(0.5, 0),
		Position = UDim2.new(0.5, 0, 0, 46),
		Size = UDim2.new(1, -40, 0, 64),
		Parent = content,
	})
	Widgets.corner(box, 14)
	Widgets.stroke(box, 3)
	local function redeem()
		local code = box.Text
		if code:gsub("%s", "") == "" then
			return
		end
		if State.action("code", code) then
			box.Text = ""
			Effects.confetti(Root.overlay, 60)
			Effects.sound("ping", 0.7, 1.4)
		end
	end
	Widgets.button({
		Text = "REDEEM",
		Color = C.green,
		AnchorPoint = Vector2.new(0.5, 0),
		Position = UDim2.new(0.5, 0, 0, 128),
		Size = UDim2.fromOffset(240, 64),
		TextSize = 34,
		OnClick = redeem,
		Parent = content,
	})
	box.FocusLost:Connect(function(enter: boolean)
		if enter then
			redeem()
		end
	end)
	register("codes", frame, content, function() end)
end

------------------------------------------------------------------------------------------------
-- "Welcome back" card
------------------------------------------------------------------------------------------------

function Panels.showOffline(info: any)
	if type(info) ~= "table" or type(info.cash) ~= "number" then
		return
	end
	local card: Frame = Widgets.make("Frame", {
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.fromScale(0.5, 0.45),
		Size = UDim2.fromOffset(500, 300),
		BackgroundColor3 = C.panel,
		ZIndex = 5,
		Parent = Root.overlay,
	})
	Widgets.corner(card, 24)
	Widgets.stroke(card, 5)
	Widgets.label({ Text = "WELCOME BACK!", TextColor3 = C.yellow, Position = UDim2.fromOffset(20, 16), Size = UDim2.new(1, -40, 0, 54), TextSize = 50, ZIndex = 6, Parent = card })
	textLabel({ Text = ("Your birds kept working for %s and earned"):format(NumberFormat.time(info.seconds or 0)), Position = UDim2.fromOffset(20, 80), Size = UDim2.new(1, -40, 0, 54), TextWrapped = true, TextSize = 24, ZIndex = 6, Parent = card })
	Widgets.label({ Text = NumberFormat.cash(info.cash), TextColor3 = Color3.fromRGB(120, 255, 120), Position = UDim2.fromOffset(20, 136), Size = UDim2.new(1, -40, 0, 64), TextSize = 60, ZIndex = 6, Parent = card })
	Widgets.button({
		Text = "NICE!",
		Color = C.green,
		AnchorPoint = Vector2.new(0.5, 1),
		Position = UDim2.new(0.5, 0, 1, -18),
		Size = UDim2.fromOffset(220, 64),
		TextSize = 36,
		ZIndex = 6,
		OnClick = function()
			card:Destroy()
		end,
		Parent = card,
	})
	Widgets.pop(card, 0.5)
	Effects.confetti(Root.overlay, 50)
	Effects.sound("ping", 0.7, 1.2)
end

return Panels
