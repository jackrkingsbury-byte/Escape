--!nocheck
-- crash_test.luau: runs the real server and client scripts of the game outside Roblox, in Lune
-- (https://lune-org.github.io/docs), with small fake versions of the Roblox services. A bot then
-- joins, throws bread, clicks every button it can see, types codes, runs the test commands and
-- leaves. Any script error is printed and the run fails.
--
--   lune run tools/crash_test.luau [nostore|store] [seconds]
--
-- "nostore" plays like Studio without API access (nothing saves). "store" uses a pretend
-- DataStore that already holds an old save, so loading, offline cash and saving all run.
--
-- What it catches: wrong property or method names, wrong value types (Lune checks them against
-- the real Roblox API list), nil errors, bad require paths, remote payloads Roblox would mangle,
-- and code that waits forever. What it does NOT check: how things look, physics, timing on a
-- real server. It is a smoke test, not a replacement for pressing Play in Studio.

local fs = require("@lune/fs")
local luau = require("@lune/luau")
local process = require("@lune/process")
local roblox = require("@lune/roblox")
local realTask = require("@lune/task")

local MODE = process.args[1] or "nostore"
local SECONDS = tonumber(process.args[2]) or 75
local ROOT = "."

local RInstance = roblox.Instance
local Vector2, Vector3, CFrame = roblox.Vector2, roblox.Vector3, roblox.CFrame
-- Roblox enum items are one value each, so they work as table keys; Lune makes a new value per
-- lookup. Hand out the same value every time.
local Enum = (function()
	local real = roblox.Enum
	local enums = {}
	local root = {}
	setmetatable(root, {
		__index = function(_, enumName)
			if enumName == "GetEnums" then
				return function()
					return real:GetEnums()
				end
			end
			local cached = enums[enumName]
			if cached then
				return cached
			end
			local realEnum = real[enumName] -- errors for an enum that doesn't exist
			local items = {}
			cached = setmetatable({}, {
				__index = function(_, itemName)
					if itemName == "GetEnumItems" then
						return function()
							local list = {}
							for _, item in realEnum:GetEnumItems() do
								local name = item.Name
								items[name] = items[name] or item
								table.insert(list, items[name])
							end
							return list
						end
					end
					local item = items[itemName]
					if not item then
						item = realEnum[itemName] -- errors for an item that doesn't exist
						items[itemName] = item
					end
					return item
				end,
				__tostring = function()
					return "Enum." .. enumName
				end,
			})
			enums[enumName] = cached
			return cached
		end,
	})
	return root
end)()

------------------------------------------------------------------------------------------------
-- Error reporting
------------------------------------------------------------------------------------------------

local errors: { string } = {}
local seen: { [string]: boolean } = {}
local harnessGaps: { [string]: boolean } = {}

local function report(kind: string, msg: string)
	msg = tostring(msg)
	-- properties Lune has no default for are gaps in this harness, not bugs in the game
	local gap = msg:match("Failed to get property '([%w_]+)' %- missing default value")
	if gap then
		if not harnessGaps[gap] then
			harnessGaps[gap] = true
			print("\27[33m[harness gap]\27[0m no default for property " .. gap .. "\n" .. msg)
		end
		return
	end
	local key = kind .. msg:sub(1, 300)
	if seen[key] then
		return
	end
	seen[key] = true
	table.insert(errors, kind .. ": " .. msg)
	print("\27[31m[ERROR]\27[0m " .. kind .. ": " .. msg)
end

local function traceback(e: any): string
	return debug.traceback(tostring(e), 2)
end

local function wrap(fn: (...any) -> ...any, label: string): (...any) -> ()
	return function(...)
		local ok, err = xpcall(fn, traceback, ...)
		if not ok then
			report(label, err)
		end
	end
end

------------------------------------------------------------------------------------------------
-- Stable ids for instances (Lune hands out a new userdata each time an instance is fetched, so
-- instances can't be table keys; an attribute gives each one a key)
------------------------------------------------------------------------------------------------

local ID_ATTR = "HarnessId"
local nextId = 0
local byId: { [number]: any } = {}

local function idOf(inst: any): number
	local id = inst:GetAttribute(ID_ATTR)
	if id and byId[id] and byId[id] == inst then
		return id
	end
	-- new instance, or a Clone() that copied the original's id
	nextId += 1
	inst:SetAttribute(ID_ATTR, nextId)
	byId[nextId] = inst
	return nextId
end

------------------------------------------------------------------------------------------------
-- Signals
------------------------------------------------------------------------------------------------

local Signal = {}
Signal.__index = Signal

function Signal.new(name: string)
	return setmetatable({ name = name, handlers = {}, waiting = {} }, Signal)
end

function Signal:Connect(fn)
	assert(type(fn) == "function", "Connect expects a function for " .. self.name)
	local entry = { fn = fn, dead = false }
	table.insert(self.handlers, entry)
	local conn = { Connected = true }
	function conn.Disconnect(c)
		c.Connected = false
		entry.dead = true
	end
	conn.disconnect = conn.Disconnect
	return conn
end

function Signal:Once(fn)
	local conn
	conn = self:Connect(function(...)
		conn:Disconnect()
		fn(...)
	end)
	return conn
end

function Signal:Wait()
	local co = coroutine.running()
	table.insert(self.waiting, co)
	return coroutine.yield()
end

function Signal:Fire(...)
	for _, h in table.clone(self.handlers) do
		if not h.dead then
			realTask.spawn(wrap(h.fn, "handler for " .. self.name), ...)
		end
	end
	local waiting = self.waiting
	self.waiting = {}
	for _, co in waiting do
		realTask.spawn(co, ...)
	end
end

local signals: { [string]: any } = {}
local function signalFor(inst: any, name: string): any
	local key = idOf(inst) .. ":" .. name
	local s = signals[key]
	if not s then
		s = Signal.new(inst.Name .. "." .. name)
		signals[key] = s
	end
	return s
end

local EVENTS = {
	"Activated", "MouseButton1Down", "MouseButton1Up", "MouseButton1Click", "MouseEnter", "MouseLeave",
	"InputBegan", "InputEnded", "InputChanged", "FocusLost", "Focused", "Triggered",
	"OnServerEvent", "OnClientEvent", "PlayerAdded", "PlayerRemoving", "CharacterAdded",
	"CharacterRemoving", "Chatted", "Heartbeat", "RenderStepped", "Stepped", "Destroying",
	"ChildRemoved", "DescendantRemoving", "Died", "Touched",
	"AncestryChanged", "MessageReceived",
}
for _, name in EVENTS do
	roblox.implementProperty("Instance", name, function(inst)
		return signalFor(inst, name)
	end)
end

-- property / attribute change signals are found by checking the values every frame
local watches: { any } = {}
local function readProp(inst: any, prop: string): any
	return inst[prop]
end
roblox.implementMethod("Instance", "GetPropertyChangedSignal", function(inst, prop)
	assert(type(prop) == "string", "GetPropertyChangedSignal expects a property name")
	-- a wrong name errors here just like in Roblox
	local current = readProp(inst, prop)
	local key = "P:" .. prop
	local s = signalFor(inst, key)
	table.insert(watches, { inst = inst, read = function()
		return inst[prop]
	end, last = current, signal = s })
	return s
end)
roblox.implementMethod("Instance", "GetAttributeChangedSignal", function(inst, attr)
	assert(type(attr) == "string", "GetAttributeChangedSignal expects an attribute name")
	local s = signalFor(inst, "A:" .. attr)
	table.insert(watches, { inst = inst, read = function()
		return inst:GetAttribute(attr)
	end, last = inst:GetAttribute(attr), signal = s })
	return s
end)

-- ChildAdded / DescendantAdded: compared against the last look a few times a second
local treeWatches: { any } = {}
local function snapshot(inst: any, deep: boolean): { [number]: any }
	local out = {}
	for _, d in (if deep then inst:GetDescendants() else inst:GetChildren()) do
		out[idOf(d)] = d
	end
	return out
end
local function watchTree(inst: any)
	local id = idOf(inst)
	if treeWatches[id] then
		return
	end
	treeWatches[id] = { inst = inst, kids = snapshot(inst, false), all = snapshot(inst, true) }
end
local function pollTrees()
	for id, w in treeWatches do
		local inst = w.inst
		if not inst.Parent and inst.ClassName ~= "DataModel" then
			continue
		end
		local kids = snapshot(inst, false)
		local all = snapshot(inst, true)
		for k, child in kids do
			if not w.kids[k] then
				signals[id .. ":ChildAdded"]:Fire(child)
			end
		end
		for k, d in all do
			if not w.all[k] then
				signals[id .. ":DescendantAdded"]:Fire(d)
			end
		end
		w.kids, w.all = kids, all
	end
end
for _, name in { "ChildAdded", "DescendantAdded" } do
	-- these start a watch on the tree when used
	roblox.implementProperty("Instance", name, function(inst)
		local s = signalFor(inst, name)
		local id = idOf(inst)
		signals[id .. ":ChildAdded"] = signals[id .. ":ChildAdded"] or Signal.new(inst.Name .. ".ChildAdded")
		signals[id .. ":DescendantAdded"] = signals[id .. ":DescendantAdded"] or Signal.new(inst.Name .. ".DescendantAdded")
		watchTree(inst)
		return s
	end)
end

------------------------------------------------------------------------------------------------
-- Defaults for properties Lune has no value for until they are set
------------------------------------------------------------------------------------------------

local DEFAULTS: { [string]: { [string]: any } } = {
	BasePart = {
		Position = Vector3.zero, Orientation = Vector3.zero, Rotation = Vector3.zero,
		AssemblyLinearVelocity = Vector3.zero, AssemblyAngularVelocity = Vector3.zero,
	},
	Model = { WorldPivot = CFrame.identity },
	GuiBase2d = { AbsoluteSize = Vector2.new(200, 50), AbsolutePosition = Vector2.zero, AbsoluteRotation = 0 },
	TextLabel = { TextBounds = Vector2.new(80, 20), TextFits = true },
	TextButton = { TextBounds = Vector2.new(80, 20), TextFits = true },
	TextBox = { TextBounds = Vector2.new(80, 20), TextFits = true },
	ScreenGui = { IgnoreGuiInset = false },
	LayerCollector = { AbsoluteSize = Vector2.new(1280, 720) },
	Sound = { IsPlaying = false, IsLoaded = true, TimeLength = 1, TimePosition = 0 },
	Camera = { ViewportSize = Vector2.new(1280, 720) },
	Humanoid = { MoveDirection = Vector3.zero },
	UIListLayout = { AbsoluteContentSize = Vector2.new(200, 400) },
	UIGridLayout = { AbsoluteContentSize = Vector2.new(400, 400), AbsoluteCellSize = Vector2.new(100, 100), AbsoluteCellCount = Vector2.new(4, 4) },
	ScrollingFrame = { AbsoluteCanvasSize = Vector2.new(200, 400), AbsoluteWindowSize = Vector2.new(200, 300) },
}

local function applyDefaults(inst: any)
	for class, props in DEFAULTS do
		if inst:IsA(class) then
			for k, v in props do
				local ok = pcall(function()
					local _ = inst[k]
				end)
				if not ok then
					pcall(function()
						inst[k] = v
					end)
				end
			end
		end
	end
end

local function newInstance(className: string, parent: any?)
	local inst = RInstance.new(className)
	applyDefaults(inst)
	if parent ~= nil then
		inst.Parent = parent
	end
	return inst
end

------------------------------------------------------------------------------------------------
-- Datatypes Lune doesn't provide
------------------------------------------------------------------------------------------------

local function enumIs(item: any, enumName: string): boolean
	return typeof(item) == "EnumItem" and tostring(item):find("Enum." .. enumName .. ".", 1, true) == 1
end

local TweenInfo = {}
function TweenInfo.new(time: number?, style: any?, direction: any?, repeatCount: number?, reverses: boolean?, delayTime: number?)
	assert(time == nil or type(time) == "number", "TweenInfo.new: time must be a number")
	assert(style == nil or enumIs(style, "EasingStyle"), "TweenInfo.new: 2nd argument must be an Enum.EasingStyle, got " .. tostring(style))
	assert(direction == nil or enumIs(direction, "EasingDirection"), "TweenInfo.new: 3rd argument must be an Enum.EasingDirection, got " .. tostring(direction))
	assert(repeatCount == nil or type(repeatCount) == "number", "TweenInfo.new: repeatCount must be a number")
	assert(reverses == nil or type(reverses) == "boolean", "TweenInfo.new: reverses must be a boolean")
	assert(delayTime == nil or type(delayTime) == "number", "TweenInfo.new: delayTime must be a number")
	return table.freeze({ Time = time or 1, EasingStyle = style, EasingDirection = direction, RepeatCount = repeatCount or 0, Reverses = reverses or false, DelayTime = delayTime or 0, __tweeninfo = true })
end

local RandomMT = {}
RandomMT.__index = RandomMT
local Random = {}
local seedCounter = 0
function Random.new(seed: number?)
	seedCounter += 1
	local state = (seed or (os.clock() * 1e6 + seedCounter)) % 2147483647
	if state <= 0 then
		state += 2147483646
	end
	return setmetatable({ state = math.floor(state) }, RandomMT)
end
function RandomMT:_next(): number
	self.state = (self.state * 48271) % 2147483647
	return self.state / 2147483647
end
function RandomMT:NextNumber(min: number?, max: number?): number
	min, max = min or 0, max or 1
	assert(type(min) == "number" and type(max) == "number", "NextNumber expects numbers")
	return min + (max - min) * self:_next()
end
function RandomMT:NextInteger(min: number, max: number): number
	assert(type(min) == "number" and type(max) == "number", "NextInteger expects two numbers")
	assert(min <= max, ("NextInteger: min %s > max %s"):format(min, max))
	min, max = math.ceil(min), math.floor(max)
	return min + math.floor(self:_next() * (max - min + 1))
end
function RandomMT:NextUnitVector()
	return Vector3.new(self:NextNumber(-1, 1), self:NextNumber(-1, 1), self:NextNumber(-1, 1)).Unit
end
function RandomMT:Shuffle(t)
	for i = #t, 2, -1 do
		local j = self:NextInteger(1, i)
		t[i], t[j] = t[j], t[i]
	end
end
function RandomMT:Clone()
	return setmetatable({ state = self.state }, RandomMT)
end

------------------------------------------------------------------------------------------------
-- Remote payload check: Roblox copies tables sent through remotes and silently drops data in
-- some cases (mixed keys, gaps in arrays, non-string keys, functions). Flag those.
------------------------------------------------------------------------------------------------

local function marshal(value: any, path: string, depth: number?): any
	depth = depth or 0
	local t = type(value)
	if t == "function" or t == "thread" then
		report("remote payload", path .. " is a " .. t .. " (can't be sent through a remote)")
		return nil
	end
	if t ~= "table" then
		return value
	end
	if depth > 40 then
		report("remote payload", path .. " nests too deep (cycle?)")
		return nil
	end
	if getmetatable(value) ~= nil then
		report("remote payload", path .. " has a metatable (dropped by remotes)")
	end
	local n = #value
	local hasArray, hasDict = n > 0, false
	local count = 0
	for k in value do
		count += 1
		if type(k) == "number" then
			if k < 1 or k > n or k % 1 ~= 0 then
				hasDict = true
				report("remote payload", path .. " has number key " .. tostring(k) .. " outside 1.." .. n .. " (sparse array or number-keyed map; Roblox mangles it)")
			end
		elseif type(k) == "string" then
			hasDict = true
		else
			report("remote payload", path .. " has a " .. typeof(k) .. " key (Roblox turns it into a string)")
		end
	end
	if hasArray and hasDict then
		report("remote payload", path .. " mixes array items and named keys (Roblox drops part of it)")
	end
	local out = {}
	for k, v in value do
		out[k] = marshal(v, path .. "." .. tostring(k), depth + 1)
	end
	return out
end

local function marshalAll(path: string, ...: any): ...any
	local packed = table.pack(...)
	for i = 1, packed.n do
		packed[i] = marshal(packed[i], path .. "[" .. i .. "]")
	end
	return table.unpack(packed, 1, packed.n)
end

------------------------------------------------------------------------------------------------
-- The place
------------------------------------------------------------------------------------------------

local game = RInstance.new("DataModel")
pcall(function()
	game.JobId = ""
end)
local Workspace = game:GetService("Workspace")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerScriptService = game:GetService("ServerScriptService")
local StarterPlayer = game:GetService("StarterPlayer")
local TextChatService = game:GetService("TextChatService")
local Lighting = game:GetService("Lighting")
for _, s in { "SoundService", "TweenService", "HttpService", "DataStoreService", "StarterGui", "Debris" } do
	game:GetService(s)
end
local camera = newInstance("Camera", Workspace)
Workspace.CurrentCamera = camera
for k, v in { TouchEnabled = false, KeyboardEnabled = true, MouseEnabled = true, GamepadEnabled = false, VREnabled = false } do
	pcall(function()
		UserInputService[k] = v
	end)
end

local CURRENT_REALM = "server"
local PLAYER: any = nil

roblox.implementMethod("RunService", "IsServer", function()
	return CURRENT_REALM == "server"
end)
roblox.implementMethod("RunService", "IsClient", function()
	return CURRENT_REALM ~= "server"
end)
roblox.implementMethod("RunService", "IsStudio", function()
	return true
end)
roblox.implementMethod("RunService", "IsRunning", function()
	return true
end)
local renderSteps: { [string]: { priority: number, fn: any } } = {}
roblox.implementMethod("RunService", "BindToRenderStep", function(_, name, priority, fn)
	assert(type(name) == "string", "BindToRenderStep: name must be a string")
	assert(type(priority) == "number", "BindToRenderStep: priority must be a number (use Enum.RenderPriority.X.Value)")
	assert(type(fn) == "function", "BindToRenderStep: needs a function")
	renderSteps[name] = { priority = priority, fn = fn }
end)
roblox.implementMethod("RunService", "UnbindFromRenderStep", function(_, name)
	renderSteps[name] = nil
end)

local startClock = os.clock()
roblox.implementMethod("Workspace", "GetServerTimeNow", function()
	return 1.7e9 + (os.clock() - startClock)
end)
roblox.implementMethod("DataModel", "BindToClose", function(_, fn)
	assert(type(fn) == "function", "BindToClose needs a function")
	game:SetAttribute("HarnessHasClose", true)
	signalFor(game, "Close"):Connect(fn)
end)

roblox.implementMethod("Players", "GetPlayers", function()
	if PLAYER and PLAYER.Parent then
		return { PLAYER }
	end
	return {}
end)
roblox.implementMethod("Players", "GetPlayerByUserId", function(_, userId)
	if PLAYER and PLAYER.Parent and PLAYER.UserId == userId then
		return PLAYER
	end
	return nil
end)
roblox.implementMethod("Players", "GetNameFromUserIdAsync", function(_, userId)
	assert(type(userId) == "number", "GetNameFromUserIdAsync expects a number")
	realTask.wait(0.05)
	if userId <= 0 then
		error("Players:GetNameFromUserIdAsync() failed: Unknown user")
	end
	return "Player" .. userId
end)
roblox.implementMethod("Player", "Kick", function(player, message)
	report("kick", "player was kicked: " .. tostring(message))
	player.Parent = nil
end)
roblox.implementMethod("Player", "GetMouse", function()
	return { Hit = CFrame.identity, Target = nil, X = 0, Y = 0, Button1Down = Signal.new("Mouse.Button1Down"), Button1Up = Signal.new("Mouse.Button1Up"), Move = Signal.new("Mouse.Move") }
end)

roblox.implementMethod("HttpService", "GenerateGUID", function(_, braces)
	local s = ("%08x-%04x-4%03x-a%03x-%06x%06x"):format(math.random(0, 0x7fffffff), math.random(0, 0xffff), math.random(0, 0xfff), math.random(0, 0xfff), math.random(0, 0xffffff), math.random(0, 0xffffff))
	return if braces == false then s else "{" .. s .. "}"
end)

roblox.implementMethod("SoundService", "PlayLocalSound", function(_, sound)
	assert(typeof(sound) == "Instance" and sound:IsA("Sound"), "PlayLocalSound expects a Sound")
end)
roblox.implementMethod("StarterGui", "SetCoreGuiEnabled", function(_, kind, enabled)
	assert(enumIs(kind, "CoreGuiType"), "SetCoreGuiEnabled expects an Enum.CoreGuiType")
	assert(type(enabled) == "boolean", "SetCoreGuiEnabled expects a boolean")
end)
roblox.implementMethod("StarterGui", "SetCore", function() end)
roblox.implementMethod("Sound", "Play", function(sound)
	sound.TimePosition = 0
end)
roblox.implementMethod("Sound", "Stop", function() end)
roblox.implementMethod("Sound", "Pause", function() end)
roblox.implementMethod("Sound", "Resume", function() end)
roblox.implementMethod("ParticleEmitter", "Emit", function(_, n)
	assert(n == nil or type(n) == "number", "Emit expects a number")
end)
roblox.implementMethod("ParticleEmitter", "Clear", function() end)
roblox.implementMethod("Debris", "AddItem", function(_, inst, life)
	realTask.delay(life or 10, function()
		pcall(function()
			inst:Destroy()
		end)
	end)
end)
roblox.implementMethod("Humanoid", "MoveTo", function() end)
roblox.implementMethod("Humanoid", "GetState", function()
	return Enum.HumanoidStateType.Running
end)
roblox.implementMethod("Humanoid", "ChangeState", function() end)
roblox.implementMethod("TextBox", "CaptureFocus", function() end)
roblox.implementMethod("TextBox", "ReleaseFocus", function() end)
roblox.implementMethod("TextBox", "IsFocused", function()
	return false
end)
roblox.implementMethod("UserInputService", "GetMouseLocation", function()
	return Vector2.new(640, 360)
end)
roblox.implementMethod("UserInputService", "GetFocusedTextBox", function()
	return nil
end)
roblox.implementMethod("UserInputService", "IsKeyDown", function()
	return false
end)
roblox.implementMethod("UserInputService", "IsMouseButtonPressed", function()
	return false
end)

-- WaitForChild: waits a while, then reports (in Roblox an endless wait just hangs the script)
roblox.implementMethod("Instance", "WaitForChild", function(inst, name, timeout)
	assert(type(name) == "string", "WaitForChild expects a name")
	local started = os.clock()
	local limit = timeout or 12
	while true do
		local found = inst:FindFirstChild(name)
		if found then
			return found
		end
		if os.clock() - started > limit then
			if timeout == nil then
				report("infinite yield", "WaitForChild(\"" .. name .. "\") on " .. inst:GetFullName() .. " never found it")
				-- hang like Roblox would, so the rest of that script doesn't run on bad data
				while true do
					realTask.wait(3600)
				end
			end
			return nil
		end
		realTask.wait(0.05)
	end
end)

-- pivots: a part's pivot is its CFrame; a model's is its PrimaryPart's, else its WorldPivot
local function partsOf(inst: any): { any }
	local list = {}
	if inst:IsA("BasePart") then
		table.insert(list, inst)
	end
	for _, d in inst:GetDescendants() do
		if d:IsA("BasePart") then
			table.insert(list, d)
		end
	end
	return list
end
local function getPivot(inst: any): any
	if inst:IsA("BasePart") then
		return inst.CFrame
	end
	if inst:IsA("Model") then
		if inst.PrimaryPart then
			return inst.PrimaryPart.CFrame
		end
		return inst.WorldPivot
	end
	error("GetPivot: " .. inst.ClassName .. " is not a PVInstance")
end
roblox.implementMethod("PVInstance", "GetPivot", getPivot)
roblox.implementMethod("PVInstance", "PivotTo", function(inst, cf)
	assert(typeof(cf) == "CFrame", "PivotTo expects a CFrame, got " .. typeof(cf))
	local old = getPivot(inst)
	local delta = cf * old:Inverse()
	for _, p in partsOf(inst) do
		p.CFrame = delta * p.CFrame
		p.Position = p.CFrame.Position
	end
	if inst:IsA("Model") and not inst.PrimaryPart then
		inst.WorldPivot = cf
	end
end)
roblox.implementMethod("Model", "GetBoundingBox", function(inst)
	local parts = partsOf(inst)
	if #parts == 0 then
		return getPivot(inst), Vector3.zero
	end
	local lo, hi = Vector3.one * math.huge, Vector3.one * -math.huge
	for _, p in parts do
		local pos, half = p.CFrame.Position, p.Size / 2
		lo, hi = lo:Min(pos - half), hi:Max(pos + half)
	end
	return CFrame.new((lo + hi) / 2), hi - lo
end)
roblox.implementMethod("Model", "GetExtentsSize", function(inst)
	local _, size = inst:GetBoundingBox()
	return size
end)
roblox.implementMethod("Model", "GetScale", function(inst)
	return inst:GetAttribute("HarnessScale") or 1
end)
roblox.implementMethod("Model", "ScaleTo", function(inst, s)
	assert(type(s) == "number" and s > 0, "ScaleTo expects a positive number")
	local old = inst:GetAttribute("HarnessScale") or 1
	local k = s / old
	local pivot = getPivot(inst)
	for _, p in partsOf(inst) do
		p.Size *= k
		local rel = pivot:ToObjectSpace(p.CFrame)
		p.CFrame = pivot * (rel - rel.Position + rel.Position * k)
	end
	inst:SetAttribute("HarnessScale", s)
end)

-- TweenService: applies the goal at once (which checks the property names and types)
roblox.implementMethod("TweenService", "Create", function(_, inst, info, goals)
	assert(typeof(inst) == "Instance", "TweenService:Create: 1st argument must be an Instance")
	assert(type(info) == "table" and info.__tweeninfo, "TweenService:Create: 2nd argument must be a TweenInfo")
	assert(type(goals) == "table", "TweenService:Create: 3rd argument must be a table of goals")
	for k, v in goals do
		local current = inst[k] -- errors for a property that doesn't exist
		if typeof(current) ~= typeof(v) and not (type(current) == "number" and type(v) == "number") then
			error(("TweenService:Create: %s.%s is a %s but the goal is a %s"):format(inst.ClassName, k, typeof(current), typeof(v)))
		end
		if type(v) == "boolean" or type(v) == "string" or typeof(v) == "Instance" or typeof(v) == "EnumItem" then
			error(("TweenService:Create: %s.%s can't be tweened (%s)"):format(inst.ClassName, k, typeof(v)))
		end
	end
	local tween = { Instance = inst, PlaybackState = Enum.PlaybackState.Begin, Completed = Signal.new("Tween.Completed"), cancelled = false }
	function tween.Play(self)
		self.PlaybackState = Enum.PlaybackState.Playing
		local playId = {}
		self.playId = playId
		realTask.delay(math.min(info.Time + info.DelayTime, 3), function()
			if self.playId ~= playId or self.cancelled then
				return
			end
			for k, v in goals do
				local ok, err = pcall(function()
					inst[k] = v
				end)
				if not ok and inst.Parent then
					report("tween", tostring(err))
				end
			end
			self.PlaybackState = Enum.PlaybackState.Completed
			self.Completed:Fire(Enum.PlaybackState.Completed)
		end)
	end
	function tween.Cancel(self)
		self.cancelled = true
		self.PlaybackState = Enum.PlaybackState.Cancelled
		self.Completed:Fire(Enum.PlaybackState.Cancelled)
	end
	function tween.Pause(self)
		self.PlaybackState = Enum.PlaybackState.Paused
	end
	function tween.Destroy(self)
		self.cancelled = true
	end
	return tween
end)

------------------------------------------------------------------------------------------------
-- Remotes (one server, one client, same process)
------------------------------------------------------------------------------------------------

local remoteCounts: { [string]: number } = {}
local function count(name: string)
	remoteCounts[name] = (remoteCounts[name] or 0) + 1
end

local invokeHandlers: { [number]: any } = {}
local clientInvokeHandlers: { [number]: any } = {}
roblox.implementProperty("RemoteFunction", "OnServerInvoke", function(inst)
	return invokeHandlers[idOf(inst)]
end, function(inst, fn)
	invokeHandlers[idOf(inst)] = fn
end)
roblox.implementProperty("RemoteFunction", "OnClientInvoke", function(inst)
	return clientInvokeHandlers[idOf(inst)]
end, function(inst, fn)
	clientInvokeHandlers[idOf(inst)] = fn
end)

roblox.implementMethod("RemoteEvent", "FireServer", function(remote, ...)
	assert(PLAYER, "FireServer with no player")
	count("FireServer " .. remote.Name)
	signalFor(remote, "OnServerEvent"):Fire(PLAYER, marshalAll("FireServer " .. remote.Name, ...))
end)
roblox.implementMethod("RemoteEvent", "FireClient", function(remote, player, ...)
	assert(typeof(player) == "Instance" and player:IsA("Player"), "FireClient: 1st argument must be a Player, got " .. typeof(player))
	count("FireClient " .. remote.Name)
	signalFor(remote, "OnClientEvent"):Fire(marshalAll("FireClient " .. remote.Name, ...))
end)
roblox.implementMethod("RemoteEvent", "FireAllClients", function(remote, ...)
	count("FireAllClients " .. remote.Name)
	signalFor(remote, "OnClientEvent"):Fire(marshalAll("FireAllClients " .. remote.Name, ...))
end)
roblox.implementMethod("RemoteFunction", "InvokeServer", function(remote, ...)
	count("InvokeServer " .. remote.Name)
	if remote.Name == "Action" then
		count("  Action " .. tostring((...)))
	end
	local args = table.pack(marshalAll("InvokeServer " .. remote.Name, ...))
	local started = os.clock()
	while not invokeHandlers[idOf(remote)] do
		if os.clock() - started > 10 then
			report("infinite yield", "InvokeServer " .. remote.Name .. ": the server never set OnServerInvoke")
			return nil
		end
		realTask.wait(0.05)
	end
	realTask.wait(0.03) -- a little network delay
	local results = table.pack(xpcall(invokeHandlers[idOf(remote)], traceback, PLAYER, table.unpack(args, 1, args.n)))
	if not results[1] then
		report("OnServerInvoke " .. remote.Name, results[2])
		error("server error in " .. remote.Name, 2) -- the client sees an error too
	end
	return marshalAll("result of " .. remote.Name, table.unpack(results, 2, results.n))
end)

------------------------------------------------------------------------------------------------
-- DataStores
------------------------------------------------------------------------------------------------

local storeData: { [string]: { [string]: any } } = {}
local function checkStorable(value: any, path: string)
	local t = type(value)
	if t == "number" then
		if value ~= value or value == math.huge or value == -math.huge then
			report("datastore", path .. " is NaN or infinite (can't be saved)")
		end
	elseif t == "table" then
		marshal(value, path)
		for k, v in value do
			checkStorable(v, path .. "." .. tostring(k))
		end
	elseif t ~= "string" and t ~= "boolean" then
		report("datastore", path .. " is a " .. typeof(value) .. " (DataStores only save plain data)")
	end
end
local function deepCopy(v: any): any
	if type(v) ~= "table" then
		return v
	end
	local out = {}
	for k, x in v do
		out[k] = deepCopy(x)
	end
	return out
end
local function makeStore(name: string, ordered: boolean)
	storeData[name] = storeData[name] or {}
	local data = storeData[name]
	local store = {}
	local function check()
		if MODE ~= "store" then
			error("502: API Services rejected request with error. Error code: 0 Reason: Studio access to APIs is not allowed.")
		end
		realTask.wait(0.05)
	end
	function store.GetAsync(_, key)
		check()
		return deepCopy(data[key])
	end
	function store.SetAsync(_, key, value)
		assert(type(key) == "string", "SetAsync: key must be a string")
		check()
		if ordered and (type(value) ~= "number" or value % 1 ~= 0) then
			error("OrderedDataStore:SetAsync: value must be an integer, got " .. tostring(value))
		end
		checkStorable(value, name .. "[" .. key .. "]")
		data[key] = deepCopy(value)
	end
	function store.UpdateAsync(_, key, fn)
		assert(type(key) == "string", "UpdateAsync: key must be a string")
		assert(type(fn) == "function", "UpdateAsync: needs a function")
		check()
		local new = fn(deepCopy(data[key]))
		if new ~= nil then
			if ordered and (type(new) ~= "number" or new % 1 ~= 0) then
				error("OrderedDataStore:UpdateAsync: value must be an integer")
			end
			checkStorable(new, name .. "[" .. key .. "]")
			data[key] = deepCopy(new)
		end
		return deepCopy(data[key])
	end
	function store.RemoveAsync(_, key)
		check()
		local old = data[key]
		data[key] = nil
		return old
	end
	function store.IncrementAsync(_, key, delta)
		check()
		data[key] = (data[key] or 0) + (delta or 1)
		return data[key]
	end
	if ordered then
		function store.GetSortedAsync(_, ascending, pageSize)
			assert(type(ascending) == "boolean", "GetSortedAsync: 1st argument must be a boolean")
			assert(type(pageSize) == "number" and pageSize >= 1 and pageSize <= 100, "GetSortedAsync: page size must be 1-100")
			check()
			local rows = {}
			for k, v in data do
				table.insert(rows, { key = k, value = v })
			end
			table.sort(rows, function(a, b)
				return if ascending then a.value < b.value else a.value > b.value
			end)
			local page = {}
			for i = 1, math.min(pageSize, #rows) do
				page[i] = rows[i]
			end
			return {
				IsFinished = true,
				GetCurrentPage = function()
					return page
				end,
				AdvanceToNextPageAsync = function() end,
			}
		end
	end
	return store
end
roblox.implementMethod("DataStoreService", "GetDataStore", function(_, name)
	assert(type(name) == "string", "GetDataStore expects a name")
	if MODE ~= "store" then
		error("You must publish this place to the web to access DataStore.")
	end
	return makeStore(name, false)
end)
roblox.implementMethod("DataStoreService", "GetOrderedDataStore", function(_, name)
	assert(type(name) == "string", "GetOrderedDataStore expects a name")
	if MODE ~= "store" then
		error("You must publish this place to the web to access DataStore.")
	end
	return makeStore(name, true)
end)

------------------------------------------------------------------------------------------------
-- Scripts: the Rojo layout, rebuilt as instances; require() runs the files
------------------------------------------------------------------------------------------------

local PATH_ATTR = "HarnessPath"

local function buildFromDir(dir: string, name: string): any
	local inst
	if fs.isFile(dir .. "/init.server.luau") then
		inst = RInstance.new("Script")
		inst:SetAttribute(PATH_ATTR, dir .. "/init.server.luau")
	elseif fs.isFile(dir .. "/init.client.luau") then
		inst = RInstance.new("LocalScript")
		inst:SetAttribute(PATH_ATTR, dir .. "/init.client.luau")
	elseif fs.isFile(dir .. "/init.luau") then
		inst = RInstance.new("ModuleScript")
		inst:SetAttribute(PATH_ATTR, dir .. "/init.luau")
	else
		inst = RInstance.new("Folder")
	end
	inst.Name = name
	local entries = fs.readDir(dir)
	table.sort(entries)
	for _, entry in entries do
		local full = dir .. "/" .. entry
		if fs.isDir(full) then
			buildFromDir(full, entry).Parent = inst
		elseif entry:match("%.luau$") and not entry:match("^init%.") then
			local m = RInstance.new("ModuleScript")
			m.Name = entry:gsub("%.luau$", "")
			m:SetAttribute(PATH_ATTR, full)
			m.Parent = inst
		end
	end
	return inst
end

buildFromDir(ROOT .. "/src/shared", "Shared").Parent = ReplicatedStorage
buildFromDir(ROOT .. "/src/server", "Server").Parent = ServerScriptService
local starterScripts = RInstance.new("StarterPlayerScripts")
starterScripts.Parent = StarterPlayer
buildFromDir(ROOT .. "/src/client", "Client").Parent = starterScripts

local BASE_ENV = getfenv(1)
local taskFor
local caches: { [string]: { [string]: { value: any } } } = {}
local loadingNow: { [string]: boolean } = {}
local makeEnv

local function requireModule(realm: string, target: any): any
	if typeof(target) ~= "Instance" then
		error("require expects a ModuleScript, got " .. typeof(target) .. " " .. tostring(target), 2)
	end
	if not target:IsA("ModuleScript") then
		error("require expects a ModuleScript, got a " .. target.ClassName, 2)
	end
	local path = target:GetAttribute(PATH_ATTR)
	assert(path, "ModuleScript has no source: " .. target:GetFullName())
	caches[realm] = caches[realm] or {}
	local cached = caches[realm][path]
	if cached then
		return cached.value
	end
	local key = realm .. "|" .. path
	if loadingNow[key] then
		error("require loop: " .. path .. " is required while it is still loading", 2)
	end
	loadingNow[key] = true
	local chunk = luau.load(fs.readFile(path), { debugName = path, environment = makeEnv(target, realm), injectGlobals = false })
	local previous = CURRENT_REALM
	CURRENT_REALM = realm
	local results = table.pack(chunk())
	CURRENT_REALM = previous
	loadingNow[key] = nil
	if results.n ~= 1 then
		error(("module %s returned %d values (it must return exactly 1)"):format(path, results.n))
	end
	caches[realm][path] = { value = results[1] }
	return results[1]
end

function taskFor(label: string)
	local t = {}
	local function asThread(f: any, where: string)
		if type(f) == "function" then
			return wrap(f, where)
		end
		return f
	end
	function t.spawn(f, ...)
		return realTask.spawn(asThread(f, label .. " task.spawn"), ...)
	end
	function t.defer(f, ...)
		return realTask.defer(asThread(f, label .. " task.defer"), ...)
	end
	function t.delay(seconds, f, ...)
		assert(seconds == nil or type(seconds) == "number", "task.delay: 1st argument must be a number")
		return realTask.delay(seconds or 0, asThread(f, label .. " task.delay"), ...)
	end
	function t.wait(seconds)
		assert(seconds == nil or type(seconds) == "number", "task.wait: argument must be a number")
		return realTask.wait(math.max(seconds or 0, 1 / 60))
	end
	function t.cancel(thread)
		assert(type(thread) == "thread", "task.cancel expects a thread")
		return realTask.cancel(thread)
	end
	function t.synchronize() end
	function t.desynchronize() end
	return t
end

local GLOBALS = {
	game = game,
	workspace = Workspace,
	Enum = Enum,
	Instance = { new = newInstance },
	Vector2 = Vector2,
	Vector3 = Vector3,
	CFrame = CFrame,
	Color3 = roblox.Color3,
	UDim = roblox.UDim,
	UDim2 = roblox.UDim2,
	BrickColor = roblox.BrickColor,
	ColorSequence = roblox.ColorSequence,
	ColorSequenceKeypoint = roblox.ColorSequenceKeypoint,
	NumberSequence = roblox.NumberSequence,
	NumberSequenceKeypoint = roblox.NumberSequenceKeypoint,
	NumberRange = roblox.NumberRange,
	Font = roblox.Font,
	Rect = roblox.Rect,
	Ray = roblox.Ray,
	Region3 = roblox.Region3,
	PhysicalProperties = roblox.PhysicalProperties,
	Faces = roblox.Faces,
	Axes = roblox.Axes,
	TweenInfo = TweenInfo,
	Random = Random,
	warn = function(...)
		print("\27[33m[warn]\27[0m", ...)
	end,
}

function makeEnv(scriptInst: any, realm: string)
	local env = {
		script = scriptInst,
		task = taskFor(scriptInst.Name),
		require = function(target)
			return requireModule(realm, target)
		end,
	}
	return setmetatable(env, {
		__index = function(_, k)
			local g = GLOBALS[k]
			if g ~= nil then
				return g
			end
			return BASE_ENV[k]
		end,
	})
end

local function runScript(inst: any, realm: string)
	local path = inst:GetAttribute(PATH_ATTR)
	local chunk = luau.load(fs.readFile(path), { debugName = path, environment = makeEnv(inst, realm), injectGlobals = false })
	realTask.spawn(wrap(function()
		CURRENT_REALM = realm
		chunk()
	end, "script " .. path))
end

------------------------------------------------------------------------------------------------
-- Frames
------------------------------------------------------------------------------------------------

local frames = 0
local function stepFrame(dt: number)
	frames += 1
	signalFor(RunService, "Stepped"):Fire(os.clock() - startClock, dt)
	signalFor(RunService, "Heartbeat"):Fire(dt)
	local list = {}
	for name, entry in renderSteps do
		table.insert(list, { name = name, priority = entry.priority, fn = entry.fn })
	end
	table.sort(list, function(a, b)
		return a.priority < b.priority
	end)
	for _, entry in list do
		local ok, err = xpcall(entry.fn, traceback, dt)
		if not ok then
			report("render step " .. entry.name, err)
		end
	end
	signalFor(RunService, "RenderStepped"):Fire(dt)
	for i = #watches, 1, -1 do
		local w = watches[i]
		local ok, value = pcall(w.read)
		if ok and value ~= w.last then
			w.last = value
			w.signal:Fire()
		end
	end
	if frames % 10 == 0 then
		pollTrees()
	end
end

local running = true
realTask.spawn(function()
	local last = os.clock()
	while running do
		realTask.wait(1 / 30)
		local now = os.clock()
		stepFrame(now - last)
		last = now
	end
end)

------------------------------------------------------------------------------------------------
-- The bot
------------------------------------------------------------------------------------------------

local function log(...)
	print(("\27[36m[bot %5.1fs]\27[0m"):format(os.clock() - startClock), ...)
end

local function input(kind: any, key: any?, state: any?)
	return {
		UserInputType = kind,
		KeyCode = key or Enum.KeyCode.Unknown,
		UserInputState = state or Enum.UserInputState.Begin,
		Position = Vector3.new(640, 360, 0),
		Delta = Vector3.zero,
	}
end

local function pressKey(key: any, hold: number)
	signalFor(UserInputService, "InputBegan"):Fire(input(Enum.UserInputType.Keyboard, key), false)
	realTask.wait(hold)
	signalFor(UserInputService, "InputEnded"):Fire(input(Enum.UserInputType.Keyboard, key, Enum.UserInputState.End), false)
end

local function visibleUnsafe(gui: any): boolean
	local node = gui
	while node and node ~= PLAYER do
		if node:IsA("GuiObject") and not node.Visible then
			return false
		end
		if node:IsA("LayerCollector") and not node.Enabled then
			return false
		end
		if node:IsA("PlayerGui") then
			return true
		end
		node = node.Parent
	end
	return false
end

local function visible(gui: any): boolean
	local ok, result = pcall(visibleUnsafe, gui)
	return ok and result
end

local function visibleButtons(): { any }
	local list = {}
	local gui = PLAYER:FindFirstChildOfClass("PlayerGui")
	if not gui then
		return list
	end
	for _, d in gui:GetDescendants() do
		if d:IsA("GuiButton") and d.Active ~= false and visible(d) then
			table.insert(list, d)
		end
	end
	return list
end

local function alive(inst: any): boolean
	local ok, parent = pcall(function()
		return inst.Parent
	end)
	return ok and parent ~= nil
end

local function fireOn(inst: any, event: string, ...)
	-- the UI may have been rebuilt by an earlier handler of the same click
	if alive(inst) then
		signalFor(inst, event):Fire(...)
	end
end

local function click(button: any)
	if not alive(button) then
		return
	end
	local mouse = input(Enum.UserInputType.MouseButton1)
	signalFor(UserInputService, "InputBegan"):Fire(mouse, true)
	fireOn(button, "MouseEnter", 640, 360)
	fireOn(button, "MouseButton1Down", 640, 360)
	realTask.wait(0.05)
	fireOn(button, "MouseButton1Up", 640, 360)
	fireOn(button, "MouseButton1Click")
	fireOn(button, "Activated", mouse, 1)
	signalFor(UserInputService, "InputEnded"):Fire(input(Enum.UserInputType.MouseButton1, nil, Enum.UserInputState.End), true)
	fireOn(button, "MouseLeave", 640, 360)
end

local function label(button: any): string
	local ok, parent = pcall(function()
		return button.Parent
	end)
	if not ok or not parent then
		return ""
	end
	local text = if button:IsA("TextButton") then button.Text else ""
	if text == "" then
		local t = button:FindFirstChildWhichIsA("TextLabel", true)
		text = if t then t.Text else ""
	end
	return button.Name .. (if text ~= "" then " \"" .. text:gsub("\n", " ") .. "\"" else "")
end

local function findButton(pattern: string): any?
	for _, b in visibleButtons() do
		local text = label(b):upper()
		if text:find(pattern, 1, true) then
			return b
		end
	end
	return nil
end

local MENUS = { "SHOP", "BIRDS", "REBIRTH", "INDEX", "CODES" }

local function chatCommand(message: string)
	-- new chat: the client turns a TextChatCommand into a remote call
	local folder = TextChatService:FindFirstChild("PigeonTestCommands")
	local name = message:match("^/(%w+)")
	local cmd = folder and folder:FindFirstChild(name)
	if cmd then
		signalFor(cmd, "Triggered"):Fire({ UserId = PLAYER.UserId, Name = PLAYER.Name }, message)
	else
		report("bot", "no TextChatCommand for " .. message)
		signalFor(PLAYER, "Chatted"):Fire(message)
	end
	realTask.wait(0.3)
end

local function throwOnce(hold: number)
	pressKey(Enum.KeyCode.E, hold)
	-- flight, landing, then the reveal card
	local started = os.clock()
	while os.clock() - started < 9 do
		realTask.wait(0.25)
	end
	-- tap to close the card if it is still up
	pressKey(Enum.KeyCode.E, 0.05)
	realTask.wait(1.2)
end

local function joinPlayer(userId: number)
	local player = RInstance.new("Player")
	player.Name = "BreadTester"
	player.UserId = userId
	player.DisplayName = "Bread Tester"
	pcall(function()
		player.AccountAge = 100
	end)
	newInstance("PlayerGui", player)
	newInstance("Backpack", player)
	local playerScripts = newInstance("PlayerScripts", player)
	PLAYER = player
	player.Parent = Players
	Players.LocalPlayer = player
	signalFor(Players, "PlayerAdded"):Fire(player)

	-- character
	local char = newInstance("Model")
	char.Name = player.Name
	local root = newInstance("Part", char)
	root.Name = "HumanoidRootPart"
	root.Size = Vector3.new(2, 2, 1)
	root.CFrame = CFrame.new(0, 5, 0)
	root.Position = Vector3.new(0, 5, 0)
	local head = newInstance("Part", char)
	head.Name = "Head"
	head.CFrame = CFrame.new(0, 6.5, 0)
	head.Position = Vector3.new(0, 6.5, 0)
	local hum = newInstance("Humanoid", char)
	char.PrimaryPart = root
	char.Parent = Workspace
	player.Character = char
	signalFor(player, "CharacterAdded"):Fire(char)

	-- the client scripts start once the player is in
	realTask.wait(0.5)
	local client = starterScripts:FindFirstChild("Client"):Clone()
	client.Parent = playerScripts
	runScript(client, "client")
	return player, hum
end

local function seedOldSave(userId: number)
	storeData.PigeonPlayers_v1 = {
		["p_" .. userId] = {
			cash = 1234.5,
			lastOnline = os.time() - 3 * 3600,
			bread = "no-such-bread", -- an odd value the server should fix
			breads = { crumbs = true, toast = true },
			nextPetId = 4,
			pets = {
				{ id = "p1", s = "pigeon", m = "None", z = "Normal", d = 1, t = os.time() - 9000 },
				{ id = "p2", s = "pigeon", m = "Golden", z = "Big", d = 2, t = os.time() - 8000 },
				{ id = "p3", s = "pigeon", m = "None", z = "Normal", d = 3, t = os.time() - 7000 },
			},
			coop = { "p2", "p1" },
			index = { pigeon = true },
			_lock = "some-other-server",
			_lockTime = os.time() - 4000, -- stale lock: must be taken over
		},
	}
end

------------------------------------------------------------------------------------------------
-- Run
------------------------------------------------------------------------------------------------

print(("crash test: mode=%s, up to %ds"):format(MODE, SECONDS))
local USER_ID = 4242
if MODE == "store" then
	seedOldSave(USER_ID)
end

runScript(ServerScriptService:FindFirstChild("Server"), "server")
realTask.wait(2)
log("player joins")
joinPlayer(USER_ID)
realTask.wait(5)

local deadline = startClock + SECONDS
local function timeLeft(): boolean
	return os.clock() < deadline
end

local ok, botErr = xpcall(function()
	log("buttons on screen:", #visibleButtons())
	log("throw 1 (short hold)")
	throwOnce(0.35)
	log("throw 2 (long hold)")
	throwOnce(0.9)

	log("test commands")
	for _, c in { "/cash 1e12", "/arm 30", "/luck 12", "/give pigeon Galaxy Colossal 12", "/event golden" } do
		chatCommand(c)
	end
	realTask.wait(1)
	log("throw 3 (with a strong arm, during an event)")
	throwOnce(0.6)

	-- every menu, and every button inside it
	chatCommand("/rebirth")
	for _, name in MENUS do
		if not timeLeft() then
			break
		end
		local b = findButton(name)
		if not b then
			report("bot", "couldn't find the " .. name .. " menu button")
			continue
		end
		log("open " .. name)
		click(b)
		realTask.wait(0.4)
		if name == "CODES" then
			local gui = PLAYER:FindFirstChildOfClass("PlayerGui")
			for _, d in gui:GetDescendants() do
				if d:IsA("TextBox") and visible(d) then
					for _, code in { "INTHISTOWN", "pigeon", "HUSS", "NOTACODE", "INTHISTOWN" } do
						d.Text = code
						signalFor(d, "FocusLost"):Fire(true, nil)
						realTask.wait(0.3)
					end
				end
			end
		end
		-- panels redraw after most clicks, so look again before every click
		local clicked = 0
		for i = 1, 60 do
			if not timeLeft() then
				break
			end
			local list = {}
			for _, btn in visibleButtons() do
				local text = label(btn):upper()
				-- the throw button, the close X and the dimmed backdrop are tested elsewhere
				local skip = text:find("THROW", 1, true) ~= nil or text:find("\"X\"", 1, true) ~= nil or btn.Name == "Dim"
				for _, menu in MENUS do
					if text:find("\"" .. menu .. "\"", 1, true) then
						skip = true
					end
				end
				if not skip then
					table.insert(list, btn)
				end
			end
			if #list == 0 then
				break
			end
			local btn = list[(i - 1) % #list + 1]
			click(btn)
			clicked += 1
			realTask.wait(0.08)
			-- confirm buttons need a second press
			if alive(btn) and visible(btn) and label(btn):upper():find("SURE", 1, true) then
				click(btn)
				realTask.wait(0.08)
			end
		end
		log(("  clicked %d buttons in %s"):format(clicked, name))
		-- close the panel again if it is still open
		local again = findButton(name)
		if again then
			click(again)
		end
		realTask.wait(0.3)
	end

	log("every event")
	for _, ev in { "gravity", "party", "blink", "mayor" } do
		chatCommand("/event " .. ev .. " 4")
		realTask.wait(0.5)
	end
	if timeLeft() then
		log("throw 4 (after rebirth/shop)")
		throwOnce(0.5)
	end

	log("random clicking")
	local rng = Random.new(7)
	for _ = 1, 60 do
		if not timeLeft() then
			break
		end
		local list = visibleButtons()
		if #list == 0 then
			break
		end
		click(list[rng:NextInteger(1, #list)])
		realTask.wait(0.1)
	end
	signalFor(UserInputService, "InputEnded"):Fire(input(Enum.UserInputType.MouseButton1, nil, Enum.UserInputState.End), false)
	realTask.wait(1)
	chatCommand("/reset")
	if timeLeft() then
		log("throw 5 (after /reset)")
		throwOnce(0.4)
	end
end, traceback)
if not ok then
	report("bot", botErr)
end

log("player leaves")
local leaving = PLAYER
signalFor(Players, "PlayerRemoving"):Fire(leaving)
realTask.wait(0.2)
leaving.Parent = nil
realTask.wait(1)
log("server closes")
signalFor(game, "Close"):Fire()
realTask.wait(2)
running = false

if MODE == "store" then
	local saved = storeData.PigeonPlayers_v1 and storeData.PigeonPlayers_v1["p_" .. USER_ID]
	if not saved then
		report("save", "nothing was saved for the player")
	elseif saved._lock then
		report("save", "the session lock was not released on leave")
	else
		log(("saved: cash %.0f, %d birds, best %s"):format(saved.cash or -1, #(saved.pets or {}), tostring(saved.bestDistance)))
	end
end

local names = {}
for name in remoteCounts do
	table.insert(names, name)
end
table.sort(names)
print("\nremote traffic:")
for _, name in names do
	print(("  %-28s %d"):format(name, remoteCounts[name]))
end
if (remoteCounts["FireClient ThrowResult"] or 0) < 3 then
	report("bot", "fewer than 3 throws reached the server and came back")
end
if (remoteCounts["FireClient State"] or 0) < 1 then
	report("bot", "the client never got its state")
end
print(("\nframes: %d, harness gaps: %d"):format(frames, (function()
	local n = 0
	for _ in harnessGaps do
		n += 1
	end
	return n
end)()))
if #errors > 0 then
	print(("\27[31mCRASH TEST FAILED: %d problem(s)\27[0m"):format(#errors))
	process.exit(1)
end
print("\27[32mCRASH TEST PASSED\27[0m")
process.exit(0)
