-- State: the client's copy of "my progress", sent by the server after every change.
-- UI code reads State.data and listens with State.onChange. Cash and income tick every second
-- through player attributes (cheap), everything else comes with the State remote.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local State = {}

local player = Players.LocalPlayer
State.data = nil :: any
local listeners: { (any) -> () } = {}

function State.set(data: any)
	State.data = data
	for _, fn in listeners do
		task.spawn(fn, data)
	end
end

-- calls fn now (if state already arrived) and after every change
function State.onChange(fn: (any) -> ())
	table.insert(listeners, fn)
	if State.data then
		task.spawn(fn, State.data)
	end
end

function State.cash(): number
	local c = player:GetAttribute("Cash")
	if type(c) == "number" then
		return c
	end
	return if State.data then State.data.cash else 0
end

function State.income(): number
	local c = player:GetAttribute("Income")
	return if type(c) == "number" then c else 0
end

local actionFn = Remotes.func("Action")
local toastFn: ((string, string?) -> ())? = nil

function State.setToast(fn: (string, string?) -> ())
	toastFn = fn
end

-- asks the server to do something (buy, sell, rebirth...). Shows the server's message.
function State.action(kind: string, arg: any?): boolean
	local ok, result = pcall(function()
		return actionFn:InvokeServer(kind, arg)
	end)
	if not ok or type(result) ~= "table" then
		return false
	end
	if result.msg and toastFn then
		toastFn(result.msg, if result.ok then "good" else "bad")
	end
	return result.ok == true
end

Remotes.event("State").OnClientEvent:Connect(function(data)
	State.set(data)
end)

task.spawn(function()
	local fn = Remotes.func("GetState")
	for _ = 1, 30 do
		if State.data then
			return
		end
		local ok, data = pcall(function()
			return fn:InvokeServer()
		end)
		if ok and data then
			if not State.data then
				State.set(data)
			end
			return
		end
		task.wait(1)
	end
end)

return State
