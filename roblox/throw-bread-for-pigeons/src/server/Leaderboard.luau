--!strict
-- Leaderboard: an all-time "Farthest throw" board on the plaza, saved in an OrderedDataStore.
-- In an unpublished place (no DataStores) the board says how to turn it on instead.

local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local NumberFormat = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("NumberFormat"))

local Leaderboard = {}

local STORE_NAME = "PigeonBestThrow_v1"
local REFRESH_SECONDS = 90
local ROWS = 10

local store: OrderedDataStore? = nil
local names: { [number]: string } = {}
local lastWritten: { [number]: number } = {}

local function nameFor(userId: number): string
	local cached = names[userId]
	if cached then
		return cached
	end
	local player = Players:GetPlayerByUserId(userId)
	if player then
		names[userId] = player.DisplayName
		return player.DisplayName
	end
	local ok, result = pcall(function()
		return Players:GetNameFromUserIdAsync(userId)
	end)
	local name = if ok and type(result) == "string" then result else "Player"
	names[userId] = name
	return name
end

local function makeRows(board: BasePart): { TextLabel }
	local gui = Instance.new("SurfaceGui")
	gui.Face = Enum.NormalId.Front
	gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud
	gui.PixelsPerStud = 20
	gui.LightInfluence = 0
	gui.Parent = board
	local list = Instance.new("Frame")
	list.Size = UDim2.fromScale(1, 1)
	list.BackgroundTransparency = 1
	list.Parent = gui
	local layout = Instance.new("UIListLayout")
	layout.Padding = UDim.new(0, 6)
	layout.SortOrder = Enum.SortOrder.LayoutOrder
	layout.Parent = list
	local pad = Instance.new("UIPadding")
	pad.PaddingTop = UDim.new(0, 16)
	pad.PaddingLeft = UDim.new(0, 20)
	pad.PaddingRight = UDim.new(0, 20)
	pad.Parent = list
	local rows = {}
	for i = 0, ROWS + 1 do
		local label = Instance.new("TextLabel")
		label.LayoutOrder = i
		label.Size = UDim2.new(1, 0, 0, if i == 0 then 70 else 42)
		label.BackgroundTransparency = 1
		label.Font = Enum.Font.FredokaOne
		label.TextScaled = true
		label.TextXAlignment = if i == 0 then Enum.TextXAlignment.Center else Enum.TextXAlignment.Left
		label.TextColor3 = if i == 0 then Color3.fromRGB(255, 220, 110) elseif i <= 3 then Color3.fromRGB(255, 255, 255) else Color3.fromRGB(220, 220, 235)
		label.Text = if i == 0 then "FARTHEST THROWS" else ""
		local stroke = Instance.new("UIStroke")
		stroke.Thickness = 2
		stroke.Parent = label
		label.Parent = list
		table.insert(rows, label)
	end
	return rows
end

function Leaderboard.start(board: BasePart?, bestOf: (Player) -> number?)
	if not board then
		return
	end
	local rows = makeRows(board)
	local ok = pcall(function()
		store = DataStoreService:GetOrderedDataStore(STORE_NAME)
	end)
	if not ok then
		store = nil
	end

	local function refresh()
		local s = store
		if not s then
			rows[2].Text = "Publish the game and turn on"
			rows[3].Text = "API Services to see the top 10"
			return
		end
		-- write everyone's best (only when it went up)
		for _, player in Players:GetPlayers() do
			local best = bestOf(player)
			if best and best > (lastWritten[player.UserId] or 0) then
				local value = math.floor(best * 10)
				local wrote = pcall(function()
					s:SetAsync(tostring(player.UserId), value)
				end)
				if wrote then
					lastWritten[player.UserId] = best
				end
			end
		end
		local readOk, pages = pcall(function()
			return s:GetSortedAsync(false, ROWS)
		end)
		if not readOk or not pages then
			rows[2].Text = "The board fills in once the game is"
			rows[3].Text = "published with API Services on"
			return
		end
		local entries = (pages :: DataStorePages):GetCurrentPage()
		for i = 1, ROWS do
			local entry = entries[i]
			local label = rows[i + 1]
			if entry then
				local userId = tonumber(entry.key) or 0
				label.Text = ("%d. %s  —  %s"):format(i, nameFor(userId), NumberFormat.meters(entry.value / 10))
			else
				label.Text = if i == 1 then "Be the first on the board!" else ""
			end
		end
		rows[ROWS + 2].Text = ""
	end

	task.spawn(function()
		task.wait(5)
		while true do
			local okRefresh, err = pcall(refresh)
			if not okRefresh then
				warn("[Leaderboard] " .. tostring(err))
			end
			task.wait(REFRESH_SECONDS)
		end
	end)
end

return Leaderboard
