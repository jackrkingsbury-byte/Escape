-- Thrower: hold to charge the power meter, let go to throw. The server decides how far the bread
-- goes and which bird comes; this file shows it: the bread flight, the camera that follows it,
-- the bird swooping down and the reveal card.
--
-- Timing trick: the meter is drawn from the moment you press (no waiting for the server), and
-- when you let go we tell the server "the server's start time + how long I held". So the meter
-- you see is exactly the meter you get, whatever your ping.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Formula = require(Shared:WaitForChild("Formula"))
local Remotes = require(Shared:WaitForChild("Remotes"))

local Effects = require(script.Parent.Effects)
local Flights = require(script.Parent.Flights)
local State = require(script.Parent.State)
local Root = require(script.Parent.UI.Root)
local Reveal = require(script.Parent.UI.Reveal)

local Thrower = {}

local player = Players.LocalPlayer

local fnStartThrow = Remotes.func("StartThrow")
local evStopThrow = Remotes.event("StopThrow")
local evThrowResult = Remotes.event("ThrowResult")

-- idle -> charging -> waiting (for the server) -> flying -> revealing -> idle
local state = "idle"
local pressedAt = 0 -- os.clock() when the meter started
local serverStart: number? = nil -- server time the server started our meter
local heldFor: number? = nil -- set when released before the server answered
local holding = false
local attempt = 0

-- the HUD fills these in to show the meter, distance counter and pop-ups
Thrower.hooks = {
	stateChanged = nil :: ((string) -> ())?,
	flightStart = nil :: ((any) -> ())?,
	flightStep = nil :: ((number, number) -> ())?, -- meters so far, district index
	landed = nil :: ((any) -> ())?,
	finished = nil :: ((any) -> ())?,
}

local function setState(s: string)
	state = s
	local hook = Thrower.hooks.stateChanged
	if hook then
		task.spawn(hook, s)
	end
end

function Thrower.state(): string
	return state
end

-- 0..1 position of the meter right now (only meaningful while charging)
function Thrower.meter(): number
	if state ~= "charging" then
		return 0
	end
	return Formula.meterPosition(os.clock() - pressedAt)
end

function Thrower.isFirstThrow(): boolean
	return State.data ~= nil and State.data.throws == 0
end

local function sendStop()
	if serverStart and heldFor then
		setState("waiting")
		evStopThrow:FireServer(serverStart + heldFor)
		Effects.sound("whoosh", 0.6, 1.1)
		local myAttempt = attempt
		-- if the server never answers (it can't happen normally), don't get stuck
		task.delay(6, function()
			if state == "waiting" and attempt == myAttempt then
				setState("idle")
			end
		end)
	end
end

function Thrower.press()
	holding = true
	if state == "revealing" then
		-- pressing throw on the reveal card skips it (and, still held, throws again)
		Reveal.tryClose()
		return
	end
	if state ~= "idle" then
		return
	end
	attempt += 1
	local myAttempt = attempt
	pressedAt = os.clock()
	serverStart = nil
	heldFor = nil
	setState("charging")
	task.spawn(function()
		local tries = 0
		while tries < 3 do
			tries += 1
			local ok, result = pcall(function()
				return fnStartThrow:InvokeServer()
			end)
			if attempt ~= myAttempt then
				return
			end
			if ok and type(result) == "table" and result.ok then
				-- the server's meter started when our request arrived (about half a ping after we
				-- pressed); we stop it at "its start + how long we held", so both meters agree
				serverStart = result.start
				sendStop()
				return
			end
			if ok and type(result) == "table" and type(result.wait) == "number" and result.wait < 3 then
				task.wait(result.wait + 0.05)
			else
				break
			end
		end
		if attempt == myAttempt and state == "charging" then
			setState("idle")
		end
	end)
end

function Thrower.release()
	holding = false
	if state ~= "charging" or heldFor then
		return
	end
	heldFor = math.min(os.clock() - pressedAt, Config.THROW.maxMeterHold)
	-- freeze the meter where it stopped (the HUD reads Thrower.frozenMeter)
	Thrower.frozenMeter = Formula.meterPosition(heldFor)
	sendStop()
end

Thrower.frozenMeter = 0

function Thrower.isHolding(): boolean
	return holding
end

-- nobody holds a button for 20 seconds on purpose
RunService.Heartbeat:Connect(function()
	if state == "charging" and not heldFor and os.clock() - pressedAt > Config.THROW.maxMeterHold then
		Thrower.release()
	end
end)

------------------------------------------------------------------------------------------------
-- The flight
------------------------------------------------------------------------------------------------

local CAMERA_BIND = "PigeonFlightCamera"

local function easeOut(x: number): number
	return 1 - (1 - math.clamp(x, 0, 1)) ^ 3
end

-- covers the screen (cover = true) or uncovers it, to hide the camera jumping back
local function fade(seconds: number, cover: boolean)
	local f = Root.overlay:FindFirstChild("Fade") :: Frame?
	if not f then
		local frame = Instance.new("Frame")
		frame.Name = "Fade"
		frame.BackgroundColor3 = Color3.fromRGB(255, 250, 240)
		frame.BorderSizePixel = 0
		frame.Size = UDim2.fromScale(1, 1)
		frame.BackgroundTransparency = 1
		frame.ZIndex = 100
		frame.Parent = Root.overlay
		f = frame
	end
	local frame = f :: Frame
	local tween = game:GetService("TweenService"):Create(frame, TweenInfo.new(seconds), { BackgroundTransparency = if cover then 0 else 1 })
	tween:Play()
	tween.Completed:Wait()
end

local function follow(result: any)
	local camera = Workspace.CurrentCamera
	if not camera then
		return
	end
	local from: Vector3 = result.from
	local to: Vector3 = result.to
	local flight: number = result.flight
	local started = os.clock()
	local startCF = camera.CFrame
	local landedAt: number? = nil
	local landingCF = CFrame.lookAt(to + Vector3.new(9, 8, 20), to + Vector3.new(0, 1.5, 0))
	camera.CameraType = Enum.CameraType.Scriptable
	pcall(function()
		RunService:UnbindFromRenderStep(CAMERA_BIND)
	end)
	RunService:BindToRenderStep(CAMERA_BIND, Enum.RenderPriority.Camera.Value, function()
		local t = os.clock() - started
		local alpha = math.clamp(t / flight, 0, 1)
		local pos = Flights.positionAt(from, to, alpha)
		local height = Flights.arcHeight(from, to)
		local behind = 26 + math.min(height * 0.12, 24)
		local followCF = CFrame.lookAt(pos + Vector3.new(0, 9 + height * 0.04, behind), pos + Vector3.new(0, -1, -22))
		local cf: CFrame
		if alpha < 1 then
			cf = startCF:Lerp(followCF, easeOut(t / 0.4))
		else
			if not landedAt then
				landedAt = os.clock()
			end
			cf = followCF:Lerp(landingCF, easeOut((os.clock() - (landedAt :: number)) / 0.7))
		end
		camera.CFrame = cf
	end)
end

local function stopFollow()
	pcall(function()
		RunService:UnbindFromRenderStep(CAMERA_BIND)
	end)
	local camera = Workspace.CurrentCamera
	if camera then
		camera.CameraType = Enum.CameraType.Custom
		local character = player.Character
		local humanoid = character and character:FindFirstChildOfClass("Humanoid")
		if humanoid then
			camera.CameraSubject = humanoid
		end
	end
end

local function rgb(c: { number }): Color3
	return Color3.fromRGB(c[1], c[2], c[3])
end

evThrowResult.OnClientEvent:Connect(function(result: any)
	if type(result) ~= "table" then
		return
	end
	attempt += 1
	setState("flying")
	local hooks = Thrower.hooks
	if hooks.flightStart then
		task.spawn(hooks.flightStart, result)
	end
	follow(result)

	local lastDistrict = 1
	local breadModel: Model? = nil
	local birdModel: Model? = nil
	breadModel = Flights.fly(result.from, result.to, result.flight, result.bread, function(pos: Vector3, alpha: number)
		local studs = -pos.Z
		local meters = if alpha >= 1 then result.distance else math.min(Formula.distanceAtOffset(studs), result.distance)
		local district = Formula.districtIndex(meters)
		if district > lastDistrict then
			lastDistrict = district
		end
		if hooks.flightStep then
			hooks.flightStep(meters, lastDistrict)
		end
	end, function()
		-- landed
		local bread = Config.BREAD_BY_ID[result.bread] or Config.BREADS[1]
		Effects.sound("splat", 0.7, 1)
		Effects.worldBurst(result.to + Vector3.new(0, 1, 0), rgb(bread.color), 24)
		Effects.shake(0.25, 0.25)
		if hooks.landed then
			task.spawn(hooks.landed, result)
		end
		birdModel = Flights.birdArrives(result.pet, result.to, 0.9)
		task.delay(1.05, function()
			setState("revealing")
			Effects.worldBurst(result.to + Vector3.new(0, 2, 0), Color3.new(1, 1, 1), 18)
			Reveal.show(result, function()
				-- back to the plaza
				fade(0.22, true)
				stopFollow()
				Flights.cleanup(breadModel)
				Flights.cleanup(birdModel)
				task.wait(0.05)
				fade(0.3, false)
				setState("idle")
				if hooks.finished then
					task.spawn(hooks.finished, result)
				end
				-- still holding the button? start the next throw right away
				if holding then
					Thrower.press()
				end
			end)
		end)
	end)
end)

-- if the character respawns mid-flight, make sure the camera is not stuck
player.CharacterAdded:Connect(function()
	if state == "idle" then
		stopFollow()
	end
end)

------------------------------------------------------------------------------------------------
-- Other players' throws: just the bread arc, so the street feels busy
------------------------------------------------------------------------------------------------

local others = 0
Remotes.event("BreadFlight").OnClientEvent:Connect(function(info: any)
	if type(info) ~= "table" or others >= 6 then
		return
	end
	others += 1
	Flights.fly(info.from, info.to, info.flight, info.bread, nil, function(model: Model)
		task.delay(2.5, function()
			Flights.cleanup(model)
			others -= 1
		end)
	end)
end)

return Thrower
