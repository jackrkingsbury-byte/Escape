-- Client entry point: builds the HUD and menus, connects the server's messages to them and
-- starts the little animations. Everything the player sees is made in code (no assets needed).

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local StarterGui = game:GetService("StarterGui")
local TextChatService = game:GetService("TextChatService")
local Workspace = game:GetService("Workspace")

local Remotes = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Remotes"))

local State = require(script.State)
local PetAnimator = require(script.PetAnimator)
local Root = require(script.UI.Root)
local Widgets = require(script.UI.Widgets)
local Panels = require(script.UI.Panels)
local Hud = require(script.UI.Hud)

local C = Widgets.COLORS
local TOAST_COLORS: { [string]: Color3 } = {
	good = C.greenDark,
	bad = C.redDark,
	warn = C.yellowDark,
	info = C.blueDark,
}

State.setToast(function(text: string, kind: string?)
	Root.toast(text, if kind then TOAST_COLORS[kind] else nil)
end)

Remotes.event("Notify").OnClientEvent:Connect(function(text: any, kind: any)
	if type(text) == "string" then
		Root.toast(text, if type(kind) == "string" then TOAST_COLORS[kind] else nil)
	end
end)

Remotes.event("Offline").OnClientEvent:Connect(function(info: any)
	Panels.showOffline(info)
end)

-- the backpack bar is not used in this game
pcall(function()
	StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.Backpack, false)
end)

-- coop birds bob around
task.spawn(function()
	local town = Workspace:WaitForChild("Town", 30)
	if town then
		PetAnimator.watch(town)
	end
end)

-- Studio test commands (/cash, /give ...) typed in the new chat: pass them to the server
if RunService:IsStudio() then
	task.spawn(function()
		local folder = TextChatService:WaitForChild("PigeonTestCommands", 15)
		local remote = folder and folder:WaitForChild("TestCommand", 5)
		if not folder or not remote or not remote:IsA("RemoteEvent") then
			return
		end
		for _, c in folder:GetChildren() do
			if c:IsA("TextChatCommand") then
				c.Triggered:Connect(function(source: TextSource, message: string)
					if source.UserId == Players.LocalPlayer.UserId then
						remote:FireServer(message)
					end
				end)
			end
		end
	end)
end

Hud.start()
