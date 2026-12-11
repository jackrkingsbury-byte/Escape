--!strict
-- DataService: loads and saves each player's progress with DataStoreService.
--
-- * In an unpublished place (or with "Enable Studio Access to API Services" off) DataStores are not
--   available. The game then still runs, but nothing is saved, and the player is told so.
-- * In a live server, if loading fails after several tries the player is kicked with a friendly
--   message instead of playing on a blank profile that would overwrite their real save.
-- * A simple session lock stops two servers from saving the same player at the same time.

local DataStoreService = game:GetService("DataStoreService")
local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")

local DataService = {}

type Profile = {
	data: { [string]: any },
	loaded: boolean,
	saving: boolean, -- false when DataStores are unavailable: play continues, nothing is written
	dirty: boolean,
	lastSave: number,
}

local STORE_NAME = "PigeonPlayers_v1"
local AUTOSAVE_SECONDS = 90
local LOCK_STALE_SECONDS = 600
local SERVER_ID = if game.JobId ~= "" then game.JobId else ("studio-" .. HttpService:GenerateGUID(false))

local template: { [string]: any } = {}
local profiles: { [Player]: Profile } = {}
local store: DataStore? = nil
local storeAvailable = true
local onLoadedCallbacks: { (Player, { [string]: any }, boolean) -> () } = {}

local function deepCopy(value: any): any
	if type(value) ~= "table" then
		return value
	end
	local out = {}
	for k, v in value do
		out[k] = deepCopy(v)
	end
	return out
end

-- add any fields the template has but an older save is missing (keeps existing values)
local function reconcile(data: { [string]: any }, tmpl: { [string]: any })
	for k, v in tmpl do
		if data[k] == nil then
			data[k] = deepCopy(v)
		elseif type(v) == "table" and type(data[k]) == "table" and next(v) ~= nil and #v == 0 then
			reconcile(data[k], v)
		end
	end
end

local function withRetries<T>(what: string, tries: number, fn: () -> T): (boolean, T?)
	local lastErr: any = nil
	for attempt = 1, tries do
		local ok, result = pcall(fn)
		if ok then
			return true, result
		end
		lastErr = result
		if attempt < tries then
			task.wait(1.5 * attempt)
		end
	end
	warn(("[DataService] %s failed: %s"):format(what, tostring(lastErr)))
	return false, nil
end

local function getStore(): DataStore?
	if store or not storeAvailable then
		return store
	end
	local ok, result = pcall(function()
		return DataStoreService:GetDataStore(STORE_NAME)
	end)
	if ok then
		store = result
	else
		storeAvailable = false
		warn("[DataService] DataStores are not available here (publish the place and turn on API access to save).")
	end
	return store
end

local function keyFor(player: Player): string
	return "p_" .. player.UserId
end

function DataService.setTemplate(tmpl: { [string]: any })
	template = tmpl
end

function DataService.onLoaded(callback: (Player, { [string]: any }, boolean) -> ())
	table.insert(onLoadedCallbacks, callback)
end

function DataService.get(player: Player): { [string]: any }?
	local profile = profiles[player]
	if profile and profile.loaded then
		return profile.data
	end
	return nil
end

function DataService.isSaving(player: Player): boolean
	local profile = profiles[player]
	return profile ~= nil and profile.saving
end

function DataService.markDirty(player: Player)
	local profile = profiles[player]
	if profile then
		profile.dirty = true
	end
end

local function load(player: Player)
	local data: { [string]: any } = deepCopy(template)
	local saving = false
	local ds = getStore()
	if ds and player.UserId > 0 then
		local key = keyFor(player)
		local loadedOk = false
		for attempt = 1, 4 do
			local retryAfter: number? = nil
			local ok, result = withRetries("load " .. key, 3, function()
				return ds:UpdateAsync(key, function(old: any)
					local now = os.time()
					if type(old) == "table" and old._lock and old._lock ~= SERVER_ID
						and type(old._lockTime) == "number" and now - old._lockTime < LOCK_STALE_SECONDS
						and attempt < 4 then
						retryAfter = 3
						return nil -- another server still has this player; try again shortly
					end
					local saved = if type(old) == "table" then old else {}
					saved._lock = SERVER_ID
					saved._lockTime = now
					return saved
				end)
			end)
			if not ok then
				break
			end
			if retryAfter then
				task.wait(retryAfter :: number)
				continue
			end
			if type(result) == "table" then
				for k, v in result do
					data[k] = v
				end
			end
			loadedOk = true
			break
		end
		if loadedOk then
			saving = true
		elseif not RunService:IsStudio() then
			player:Kick("We couldn't load your save right now, so we stopped to keep it safe. Please rejoin in a minute!")
			return
		end
	end
	data._lock = nil
	data._lockTime = nil
	reconcile(data, template)
	if not player.Parent then
		return
	end
	profiles[player] = { data = data, loaded = true, saving = saving, dirty = false, lastSave = os.clock() }
	for _, cb in onLoadedCallbacks do
		task.spawn(cb, player, data, saving)
	end
end

local function save(player: Player, release: boolean): boolean
	local profile = profiles[player]
	if not profile or not profile.loaded or not profile.saving then
		return true
	end
	local ds = getStore()
	if not ds then
		return false
	end
	local snapshot = deepCopy(profile.data)
	local ok = withRetries("save " .. keyFor(player), 3, function()
		return ds:UpdateAsync(keyFor(player), function(old: any)
			if type(old) == "table" and old._lock and old._lock ~= SERVER_ID
				and type(old._lockTime) == "number" and os.time() - old._lockTime < LOCK_STALE_SECONDS then
				return nil -- another server took over this player; don't overwrite its newer data
			end
			if release then
				snapshot._lock = nil
				snapshot._lockTime = nil
			else
				snapshot._lock = SERVER_ID
				snapshot._lockTime = os.time()
			end
			return snapshot
		end)
	end)
	if ok then
		profile.dirty = false
		profile.lastSave = os.clock()
	end
	return ok
end

function DataService.start()
	Players.PlayerAdded:Connect(function(player)
		load(player)
	end)
	for _, player in Players:GetPlayers() do
		task.spawn(load, player)
	end
	Players.PlayerRemoving:Connect(function(player)
		save(player, true)
		profiles[player] = nil
	end)
	task.spawn(function()
		while true do
			task.wait(AUTOSAVE_SECONDS)
			for player, profile in profiles do
				if profile.saving then
					task.spawn(save, player, false)
				end
			end
		end
	end)
	game:BindToClose(function()
		local pending = 0
		for player in profiles do
			pending += 1
			task.spawn(function()
				save(player, true)
				pending -= 1
			end)
		end
		local started = os.clock()
		while pending > 0 and os.clock() - started < 25 do
			task.wait(0.2)
		end
	end)
end

return DataService
