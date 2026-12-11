-- Server: the whole game runs here. Clients only ask ("start my throw", "buy this") and draw.
-- Everything that matters (distance, which bird comes, cash, prices) is decided on the server.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Formula = require(Shared:WaitForChild("Formula"))
local NumberFormat = require(Shared:WaitForChild("NumberFormat"))
local PetModels = require(Shared:WaitForChild("PetModels"))
local Remotes = require(Shared:WaitForChild("Remotes"))

local DataService = require(script:WaitForChild("DataService"))
local World = require(script:WaitForChild("World"))
local Events = require(script:WaitForChild("Events"))
local Leaderboard = require(script:WaitForChild("Leaderboard"))

World.build()

local TEMPLATE = {
	cash = 0,
	totalEarned = 0,
	arm = 1,
	luckLevel = 0,
	slots = Config.SLOTS.start,
	rebirths = 0,
	bestDistance = 0, -- all-time, meters
	runBest = 1, -- best district reached since the last rebirth
	bread = "crumbs",
	breads = { crumbs = true },
	pets = {},
	nextPetId = 1,
	index = {}, -- species id -> true once caught
	throws = 0,
	codes = {},
	boosts = {}, -- kind -> os.time() it ends
	lastOnline = 0,
}
DataService.setTemplate(TEMPLATE)

type Session = {
	player: Player,
	data: any,
	saving: boolean,
	plot: World.Plot?,
	coop: { string },
	baseIncome: number, -- $/s before events and boosts
	throwStart: number?,
	busyUntil: number,
	lastAction: number,
}

local sessions: { [Player]: Session } = {}

local evState = Remotes.event("State")
local evNotify = Remotes.event("Notify")
local evThrowResult = Remotes.event("ThrowResult")
local evBreadFlight = Remotes.event("BreadFlight")
local evAnnounce = Remotes.event("Announce")
local evOffline = Remotes.event("Offline")
local evStopThrow = Remotes.event("StopThrow")
local fnStartThrow = Remotes.func("StartThrow")
local fnAction = Remotes.func("Action")
local fnGetState = Remotes.func("GetState")

------------------------------------------------------------------------------------------------
-- Helpers
------------------------------------------------------------------------------------------------

local function now(): number
	return Workspace:GetServerTimeNow()
end

local function boostMult(data: any, kind: string): number
	local ends = data.boosts[kind]
	if type(ends) == "number" and os.time() < ends then
		return Config.BOOSTS[kind].mult
	end
	return 1
end

local function boostSeconds(data: any): { [string]: number }
	local out = {}
	for kind, ends in data.boosts do
		local left = ends - os.time()
		if left > 0 then
			out[kind] = left
		end
	end
	return out
end

local function findPet(data: any, id: string): (any, number?)
	for i, pet in data.pets do
		if pet.id == id then
			return pet, i
		end
	end
	return nil, nil
end

local function recompute(session: Session)
	local data = session.data
	session.coop = Formula.coopIds(data.pets, data.slots)
	session.baseIncome = Formula.income({ pets = data.pets, slots = data.slots, rebirths = data.rebirths, index = data.index })
end

local function effectiveIncome(session: Session): number
	return session.baseIncome * Events.mult("income") * boostMult(session.data, "income")
end

local function stateFor(session: Session)
	local data = session.data
	local pets = {}
	for _, pet in data.pets do
		table.insert(pets, { id = pet.id, s = pet.s, m = pet.m, z = pet.z, d = pet.d, inc = Formula.petIncome(pet) })
	end
	local codes = {}
	for code in data.codes do
		table.insert(codes, code)
	end
	return {
		cash = data.cash,
		arm = data.arm,
		luckLevel = data.luckLevel,
		slots = data.slots,
		rebirths = data.rebirths,
		bestDistance = data.bestDistance,
		runBest = data.runBest,
		bread = data.bread,
		breads = data.breads,
		pets = pets,
		coop = session.coop,
		index = data.index,
		throws = data.throws,
		codes = codes,
		boosts = boostSeconds(data),
		baseIncome = session.baseIncome,
		saving = session.saving,
	}
end

local function sendState(session: Session)
	if session.player.Parent then
		evState:FireClient(session.player, stateFor(session))
	end
end

local function notify(player: Player, text: string, color: string?)
	evNotify:FireClient(player, text, color)
end

local function updateLeaderstats(session: Session)
	local stats = session.player:FindFirstChild("leaderstats")
	if not stats then
		return
	end
	local data = session.data
	local cash = stats:FindFirstChild("Cash") :: StringValue?
	local best = stats:FindFirstChild("Best") :: StringValue?
	local rebirths = stats:FindFirstChild("Rebirths") :: IntValue?
	if cash then
		cash.Value = NumberFormat.cash(data.cash)
	end
	if best then
		best.Value = NumberFormat.meters(data.bestDistance)
	end
	if rebirths then
		rebirths.Value = data.rebirths
	end
end

------------------------------------------------------------------------------------------------
-- Coop: show the birds that earn
------------------------------------------------------------------------------------------------

local function refreshCoop(session: Session)
	local plot = session.plot
	if not plot then
		return
	end
	local data = session.data
	local wanted = {}
	for n, id in session.coop do
		wanted[id] = n
	end
	for _, model in plot.pets:GetChildren() do
		local id = model:GetAttribute("PetId")
		if not id or not wanted[id] then
			model:Destroy()
		end
	end
	for n, id in session.coop do
		local model = plot.pets:FindFirstChild(id) :: Model?
		local cf = World.perchCFrame(plot, n)
		if not model then
			local pet = findPet(data, id)
			local species = pet and Config.SPECIES_BY_ID[pet.s]
			if pet and species then
				local size = Config.SIZE_BY_ID[pet.z] or Config.SIZES[1]
				local built = PetModels.build(species.look :: any, if pet.m ~= "None" then pet.m else nil, size.scale)
				built.Name = id
				built:SetAttribute("Pet", true)
				built:SetAttribute("PetId", id)
				built:SetAttribute("BaseCFrame", cf)
				built:PivotTo(cf)
				built.Parent = plot.pets
			end
		elseif model:GetAttribute("BaseCFrame") ~= cf then
			model:SetAttribute("BaseCFrame", cf)
			model:PivotTo(cf)
		end
	end
	plot.income.Text = NumberFormat.cash(session.baseIncome) .. "/s"
end

local function claimPlot(session: Session)
	for _, plot in World.plots do
		if not plot.owner then
			World.setPlotOwner(plot, session.player)
			session.plot = plot
			session.player:SetAttribute("Coop", plot.index)
			return
		end
	end
end

------------------------------------------------------------------------------------------------
-- Pets
------------------------------------------------------------------------------------------------

-- keeps the bag under its size by selling the worst bird that is not in the coop
local function trimBag(session: Session): (string?, number?)
	local data = session.data
	if #data.pets <= Config.BAG_SIZE then
		return nil, nil
	end
	local inCoop = {}
	for _, id in Formula.coopIds(data.pets, data.slots) do
		inCoop[id] = true
	end
	local worstIndex, worstIncome = nil, math.huge
	for i, pet in data.pets do
		if not inCoop[pet.id] then
			local inc = Formula.petIncome(pet)
			if inc < worstIncome then
				worstIndex, worstIncome = i, inc
			end
		end
	end
	if not worstIndex then
		return nil, nil
	end
	local pet = table.remove(data.pets, worstIndex)
	local price = Formula.sellPrice(pet)
	data.cash += price
	return Formula.petName(pet), price
end

local function isAnnounceWorthy(pet: any): boolean
	local species = Config.SPECIES_BY_ID[pet.s]
	local a = Config.ANNOUNCE
	if Config.RARITY_ORDER[species.rarity] >= Config.RARITY_ORDER[a.rarity] then
		return true
	end
	if Config.MUTATION_ORDER[pet.m] >= Config.MUTATION_ORDER[a.mutation] then
		return true
	end
	if Config.SIZE_ORDER[pet.z] >= Config.SIZE_ORDER[a.size] then
		return true
	end
	return Formula.baseChance(pet.s, pet.m, pet.z) < 1 / a.oneIn
end

------------------------------------------------------------------------------------------------
-- Throwing
------------------------------------------------------------------------------------------------

local launchPad = Vector3.new(0, 4, 6)

local function launchPoint(player: Player): Vector3
	local character = player.Character
	local root = character and character:FindFirstChild("HumanoidRootPart") :: BasePart?
	if root and (root.Position - launchPad).Magnitude < 400 and root.Position.Z > -60 then
		return root.Position + Vector3.new(0, 2.5, 0)
	end
	return launchPad
end

fnStartThrow.OnServerInvoke = function(player: Player)
	local session = sessions[player]
	if not session then
		return nil
	end
	local t = now()
	if t < session.busyUntil then
		return { ok = false, wait = session.busyUntil - t }
	end
	session.throwStart = t
	return { ok = true, start = t, period = Config.THROW.meterPeriod, first = session.data.throws == 0 }
end

local function doThrow(session: Session, clientTime: any)
	local player = session.player
	local data = session.data
	local start = session.throwStart
	if not start then
		return
	end
	session.throwStart = nil
	local t = now()
	local stopAt = if type(clientTime) == "number" and clientTime == clientTime then clientTime else t
	-- the client says when it let go; trust it only within a small window (ping)
	stopAt = math.clamp(stopAt, math.max(start, t - 1), t)
	local meter = Formula.meterPosition(stopAt - start)
	if stopAt - start > Config.THROW.maxMeterHold then
		meter = 0.5
	end
	local first = data.throws == 0
	if first then
		meter = 1 -- the very first throw is always perfect
	end

	local rng = Random.new()
	local function roll(): number
		return rng:NextNumber()
	end
	local lucky = (not first) and rng:NextNumber() < Config.THROW.luckyChance * Events.mult("lucky")
	local distance = Formula.throwDistance({
		arm = data.arm,
		rebirths = data.rebirths,
		meter = meter,
		variance = rng:NextNumber(),
		lucky = lucky,
		eventDistance = Events.mult("distance"),
	})
	local district = Formula.districtIndex(distance)
	local luck = Formula.luck({
		district = district,
		bread = data.bread,
		luckLevel = data.luckLevel,
		rebirths = data.rebirths,
		lucky = lucky,
		eventLuck = Events.mult("luck"),
		boostLuck = boostMult(data, "luck"),
	})
	local result = Formula.rollBird(luck, roll, Events.mult("mutation"), if first then Config.THROW.firstThrowRarity else nil)
	local pet = { id = "p" .. data.nextPetId, s = result.s, m = result.m, z = result.z, d = district, t = os.time() }
	data.nextPetId += 1
	table.insert(data.pets, pet)
	local isNew = not data.index[pet.s]
	data.index[pet.s] = true
	data.throws += 1
	local newBest = distance > data.bestDistance
	if newBest then
		data.bestDistance = distance
	end
	local newDistrict = district > data.runBest
	if newDistrict then
		data.runBest = district
	end
	local soldName, soldPrice = trimBag(session)
	DataService.markDirty(player)

	local flight = Formula.flightTime(distance)
	session.busyUntil = t + flight + Config.THROW.cooldown
	local from = launchPoint(player)
	local to = World.landingPosition(distance, rng:NextNumber(-22, 22))
	local odds = Formula.baseChance(pet.s, pet.m, pet.z)

	evThrowResult:FireClient(player, {
		distance = distance,
		district = district,
		meter = meter,
		perfect = Formula.isPerfect(meter),
		lucky = lucky,
		luck = luck,
		flight = flight,
		from = from,
		to = to,
		bread = data.bread,
		pet = { id = pet.id, s = pet.s, m = pet.m, z = pet.z, d = pet.d, inc = Formula.petIncome(pet) },
		isNew = isNew,
		odds = odds,
		newBest = newBest,
		newDistrict = newDistrict,
		soldName = soldName,
		soldPrice = soldPrice,
	})
	for _, other in Players:GetPlayers() do
		if other ~= player then
			evBreadFlight:FireClient(other, { userId = player.UserId, from = from, to = to, flight = flight, bread = data.bread })
		end
	end

	-- the bird "arrives" when the bread lands: then update the coop, income and everyone's view
	task.delay(flight + 0.4, function()
		if sessions[player] ~= session then
			return
		end
		recompute(session)
		refreshCoop(session)
		updateLeaderstats(session)
		sendState(session)
		if isAnnounceWorthy(pet) then
			local species = Config.SPECIES_BY_ID[pet.s]
			evAnnounce:FireAllClients({
				name = player.DisplayName,
				pet = Formula.petName(pet),
				rarity = species.rarity,
				mutation = pet.m,
				odds = NumberFormat.odds(odds),
			})
		end
	end)
end

evStopThrow.OnServerEvent:Connect(function(player: Player, clientTime: any)
	local session = sessions[player]
	if session then
		doThrow(session, clientTime)
	end
end)

------------------------------------------------------------------------------------------------
-- Shop, birds, rebirth, codes
------------------------------------------------------------------------------------------------

local function spend(data: any, cost: number): boolean
	if data.cash < cost then
		return false
	end
	data.cash -= cost
	return true
end

local function short(n: number): string
	return NumberFormat.cash(n)
end

local actions: { [string]: (Session, any) -> (boolean, string?) } = {}

actions.buyArm = function(session)
	local data = session.data
	if data.arm >= Config.ARM.maxLevel then
		return false, "Your arm is already maxed!"
	end
	local cost = Formula.armCost(data.arm)
	if not spend(data, cost) then
		return false, "You need " .. short(cost - data.cash) .. " more"
	end
	data.arm += 1
	return true, nil
end

actions.buyLuck = function(session)
	local data = session.data
	if data.luckLevel >= Config.LUCK.maxLevel then
		return false, "Lucky Feathers are maxed!"
	end
	local cost = Formula.luckCost(data.luckLevel)
	if not spend(data, cost) then
		return false, "You need " .. short(cost - data.cash) .. " more"
	end
	data.luckLevel += 1
	return true, nil
end

actions.buySlot = function(session)
	local data = session.data
	if data.slots >= Config.SLOTS.max then
		return false, "Your coop is as big as it gets!"
	end
	local cost = Formula.slotCost(data.slots)
	if not spend(data, cost) then
		return false, "You need " .. short(cost - data.cash) .. " more"
	end
	data.slots += 1
	return true, "Coop space " .. data.slots .. "/" .. Config.SLOTS.max
end

actions.bread = function(session, id)
	local data = session.data
	local bread = type(id) == "string" and Config.BREAD_BY_ID[id]
	if not bread then
		return false, "That bread doesn't exist"
	end
	if not data.breads[id] then
		if not spend(data, bread.price) then
			return false, "You need " .. short(bread.price - data.cash) .. " more"
		end
		data.breads[id] = true
	end
	data.bread = id
	return true, bread.name .. " equipped!"
end

actions.sell = function(session, id)
	local data = session.data
	if type(id) ~= "string" then
		return false, nil
	end
	if #data.pets <= 1 then
		return false, "Keep at least one bird!"
	end
	local pet, i = findPet(data, id)
	if not pet or not i then
		return false, nil
	end
	table.remove(data.pets, i)
	local price = Formula.sellPrice(pet)
	data.cash += price
	return true, "Sold " .. Formula.petName(pet) .. " for " .. short(price)
end

actions.sellBag = function(session)
	local data = session.data
	local inCoop = {}
	for _, id in Formula.coopIds(data.pets, data.slots) do
		inCoop[id] = true
	end
	local keep, total, count = {}, 0, 0
	for _, pet in data.pets do
		if inCoop[pet.id] then
			table.insert(keep, pet)
		else
			total += Formula.sellPrice(pet)
			count += 1
		end
	end
	if count == 0 then
		return false, "Every bird is in your coop"
	end
	data.pets = keep
	data.cash += total
	return true, ("Sold %d birds for %s"):format(count, short(total))
end

actions.rebirth = function(session)
	local data = session.data
	local need = Formula.rebirthDistrict(data.rebirths)
	if data.runBest < need then
		return false, "Reach " .. Config.DISTRICTS[need].name .. " first"
	end
	local cost = Formula.rebirthCost(data.rebirths)
	if data.cash < cost then
		return false, "You need " .. short(cost - data.cash) .. " more"
	end
	data.rebirths += 1
	data.cash = 0
	data.arm = 1
	data.luckLevel = 0
	data.breads = { crumbs = true }
	data.bread = "crumbs"
	data.runBest = 1
	return true, "Welcome to your new town! Rebirth " .. data.rebirths
end

actions.code = function(session, text)
	local data = session.data
	if type(text) ~= "string" then
		return false, nil
	end
	local code = text:upper():gsub("%s", "")
	local entry = Config.CODES[code]
	if not entry then
		return false, "That code doesn't work"
	end
	if data.codes[code] then
		return false, "You already used that code"
	end
	data.codes[code] = true
	if entry.cash then
		data.cash += entry.cash
	end
	if entry.boost then
		local current = data.boosts[entry.boost]
		local base = if type(current) == "number" and current > os.time() then current else os.time()
		data.boosts[entry.boost] = base + (entry.minutes or 5) * 60
	end
	return true, entry.text
end

fnAction.OnServerInvoke = function(player: Player, kind: any, arg: any)
	local session = sessions[player]
	if not session or type(kind) ~= "string" then
		return { ok = false }
	end
	-- a tiny rate limit so auto-clickers can't flood the server
	local t = os.clock()
	if t - session.lastAction < 0.08 then
		return { ok = false }
	end
	session.lastAction = t
	local action = actions[kind]
	if not action then
		return { ok = false }
	end
	local ok, msg = action(session, arg)
	if ok then
		DataService.markDirty(player)
		recompute(session)
		refreshCoop(session)
		updateLeaderstats(session)
		sendState(session)
	end
	return { ok = ok, msg = msg }
end

fnGetState.OnServerInvoke = function(player: Player)
	local session = sessions[player]
	return if session then stateFor(session) else nil
end

------------------------------------------------------------------------------------------------
-- Joining and leaving
------------------------------------------------------------------------------------------------

local function makeLeaderstats(player: Player)
	local stats = Instance.new("Folder")
	stats.Name = "leaderstats"
	local cash = Instance.new("StringValue")
	cash.Name = "Cash"
	cash.Parent = stats
	local best = Instance.new("StringValue")
	best.Name = "Best"
	best.Parent = stats
	local rebirths = Instance.new("IntValue")
	rebirths.Name = "Rebirths"
	rebirths.Parent = stats
	stats.Parent = player
end

DataService.onLoaded(function(player: Player, data: any, saving: boolean)
	-- fix up anything odd in an old save
	if type(data.pets) ~= "table" then
		data.pets = {}
	end
	if not Config.BREAD_BY_ID[data.bread] or not data.breads[data.bread] then
		data.bread = "crumbs"
	end
	data.breads.crumbs = true

	local session: Session = {
		player = player,
		data = data,
		saving = saving,
		plot = nil,
		coop = {},
		baseIncome = 0,
		throwStart = nil,
		busyUntil = 0,
		lastAction = 0,
	}
	sessions[player] = session
	makeLeaderstats(player)
	claimPlot(session)
	recompute(session)

	-- cash the birds earned while the player was away
	if data.lastOnline > 0 then
		local away = os.time() - data.lastOnline
		local earned = Formula.offlineEarnings(session.baseIncome, away)
		if earned > 0 then
			data.cash += earned
			data.totalEarned += earned
			task.delay(3, function()
				if player.Parent then
					evOffline:FireClient(player, { cash = earned, seconds = away })
				end
			end)
		end
	end
	data.lastOnline = os.time()

	refreshCoop(session)
	updateLeaderstats(session)
	player:SetAttribute("Cash", data.cash)
	player:SetAttribute("Income", effectiveIncome(session))
	sendState(session)
	if not saving then
		task.delay(4, function()
			if player.Parent then
				notify(player, "Progress is not saved here (Studio without API access)", "warn")
			end
		end)
	end
end)

Players.PlayerRemoving:Connect(function(player: Player)
	local session = sessions[player]
	if session then
		session.data.lastOnline = os.time()
		if session.plot then
			World.setPlotOwner(session.plot, nil)
		end
	end
	sessions[player] = nil
end)

DataService.start()
Events.run()
Leaderboard.start(World.leaderboardPart(), function(player: Player): number?
	local session = sessions[player]
	return if session then session.data.bestDistance else nil
end)

------------------------------------------------------------------------------------------------
-- Income: every second, every coop pays out
------------------------------------------------------------------------------------------------

local lastBoostCheck = 0
task.spawn(function()
	local last = os.clock()
	while true do
		task.wait(1)
		local t = os.clock()
		local dt = math.min(t - last, 5)
		last = t
		local refreshBoosts = os.time() - lastBoostCheck >= 1
		for player, session in sessions do
			local data = session.data
			local income = effectiveIncome(session)
			local earned = income * dt
			data.cash += earned
			data.totalEarned += earned
			data.lastOnline = os.time()
			player:SetAttribute("Cash", data.cash)
			player:SetAttribute("Income", income)
			updateLeaderstats(session)
			if refreshBoosts then
				-- boosts that just ran out
				for kind, ends in data.boosts do
					if ends <= os.time() then
						data.boosts[kind] = nil
						sendState(session)
					end
				end
			end
		end
		if refreshBoosts then
			lastBoostCheck = os.time()
		end
	end
end)

------------------------------------------------------------------------------------------------
-- Studio-only test commands (type in chat): /cash 1e6  /arm 20  /luck 10  /event golden
-- /rebirth  /give mayor Galaxy Colossal 12  /reset
------------------------------------------------------------------------------------------------

if RunService:IsStudio() then
	local function command(player: Player, message: string)
		local session = sessions[player]
		if not session or message:sub(1, 1) ~= "/" then
			return
		end
		local words = string.split(message:sub(2), " ")
		local cmd = (words[1] or ""):lower()
		local data = session.data
		if cmd == "cash" then
			data.cash += tonumber(words[2]) or 1e6
		elseif cmd == "arm" then
			data.arm = math.clamp(tonumber(words[2]) or 20, 1, Config.ARM.maxLevel)
		elseif cmd == "luck" then
			data.luckLevel = math.clamp(tonumber(words[2]) or 10, 0, Config.LUCK.maxLevel)
		elseif cmd == "event" then
			Events.start(words[2], tonumber(words[3]))
		elseif cmd == "rebirth" then
			data.runBest = 12
			data.cash += Formula.rebirthCost(data.rebirths)
		elseif cmd == "give" then
			local s = words[2] or "pigeon"
			if Config.SPECIES_BY_ID[s] then
				local pet = { id = "p" .. data.nextPetId, s = s, m = words[3] or "None", z = words[4] or "Normal", d = tonumber(words[5]) or 1, t = os.time() }
				if not Config.MUTATION_BY_ID[pet.m] then
					pet.m = "None"
				end
				if not Config.SIZE_BY_ID[pet.z] then
					pet.z = "Normal"
				end
				data.nextPetId += 1
				table.insert(data.pets, pet)
				data.index[s] = true
			end
		elseif cmd == "reset" then
			for k, v in TEMPLATE do
				data[k] = if type(v) == "table" then table.clone(v) else v
			end
			data.breads = { crumbs = true }
			data.pets = {}
			data.index = {}
			data.codes = {}
			data.boosts = {}
		else
			return
		end
		recompute(session)
		refreshCoop(session)
		updateLeaderstats(session)
		sendState(session)
		notify(player, "Test command: " .. message, "info")
	end
	-- old chat: read the message directly
	local function hook(player: Player)
		player.Chatted:Connect(function(message)
			command(player, message)
		end)
	end
	Players.PlayerAdded:Connect(hook)
	for _, player in Players:GetPlayers() do
		hook(player)
	end
	-- new chat (TextChatService): slash commands are only seen as TextChatCommands, which fire on
	-- the typing player's computer; the client passes them here (Studio only)
	local TextChatService = game:GetService("TextChatService")
	local folder = Instance.new("Folder")
	folder.Name = "PigeonTestCommands"
	for _, name in { "cash", "arm", "luck", "event", "rebirth", "give", "reset" } do
		local c = Instance.new("TextChatCommand")
		c.Name = name
		c.PrimaryAlias = "/" .. name
		c.Parent = folder
	end
	local remote = Instance.new("RemoteEvent")
	remote.Name = "TestCommand"
	remote.Parent = folder
	remote.OnServerEvent:Connect(function(player: Player, message: any)
		if type(message) == "string" then
			command(player, message)
		end
	end)
	folder.Parent = TextChatService
end
