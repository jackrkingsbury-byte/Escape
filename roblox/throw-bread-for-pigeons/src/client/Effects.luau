--!strict
-- Effects: screen shake, confetti, light rays, floating "+$" text and short sounds.
-- Everything is made from plain UI frames and built-in sounds, so no uploaded assets are needed.

local RunService = game:GetService("RunService")
local SoundService = game:GetService("SoundService")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")

local Effects = {}

local shakeUntil = 0
local shakePower = 0
local shakeOffset = CFrame.new()

-- shake the camera for `seconds` with strength `power` (studs of wobble)
function Effects.shake(power: number, seconds: number)
	shakePower = math.max(shakePower * math.clamp(shakeUntil - os.clock(), 0, 1), power)
	shakeUntil = math.max(shakeUntil, os.clock() + seconds)
end

RunService:BindToRenderStep("ItyShake", Enum.RenderPriority.Camera.Value + 1, function()
	local camera = Workspace.CurrentCamera
	if not camera then
		return
	end
	-- undo last frame's offset is not needed: the camera scripts set the CFrame fresh every frame
	local remaining = shakeUntil - os.clock()
	if remaining <= 0 then
		shakeOffset = CFrame.new()
		return
	end
	local p = shakePower * math.clamp(remaining, 0, 1)
	local t = os.clock() * 40
	shakeOffset = CFrame.new(math.noise(t, 0, 0) * p, math.noise(0, t, 0) * p, 0) * CFrame.Angles(0, 0, math.noise(0, 0, t) * p * 0.02)
	camera.CFrame = camera.CFrame * shakeOffset
end)

-- built-in sounds that ship with every Roblox client
Effects.SOUNDS = {
	click = "rbxasset://sounds/button.wav",
	ping = "rbxasset://sounds/electronicpingshort.wav",
	whoosh = "rbxasset://sounds/swordlunge.wav",
	splat = "rbxasset://sounds/splat.wav",
} :: { [string]: string }

local soundCache: { [string]: Sound } = {}
function Effects.sound(name: string, volume: number?, pitch: number?)
	local id = Effects.SOUNDS[name]
	if not id then
		return
	end
	local key = name .. ":" .. tostring(pitch or 1)
	local s = soundCache[key]
	if not s then
		local snd = Instance.new("Sound")
		snd.SoundId = id
		snd.Volume = volume or 0.6
		snd.PlaybackSpeed = pitch or 1
		snd.Parent = SoundService
		soundCache[key] = snd
		s = snd
	end
	local snd = s :: Sound
	snd.Volume = volume or snd.Volume
	SoundService:PlayLocalSound(snd)
end

local CONFETTI_COLORS = {
	Color3.fromRGB(255, 84, 84),
	Color3.fromRGB(255, 205, 50),
	Color3.fromRGB(64, 200, 92),
	Color3.fromRGB(62, 150, 255),
	Color3.fromRGB(160, 92, 255),
	Color3.fromRGB(255, 110, 190),
}

-- confetti pieces falling across `layer` (a full-screen Frame)
function Effects.confetti(layer: GuiObject, count: number, colors: { Color3 }?)
	local palette = colors or CONFETTI_COLORS
	local rng = Random.new()
	for _ = 1, count do
		local piece = Instance.new("Frame")
		piece.BorderSizePixel = 0
		piece.Size = UDim2.fromOffset(rng:NextInteger(8, 14), rng:NextInteger(12, 22))
		piece.BackgroundColor3 = palette[rng:NextInteger(1, #palette)]
		piece.AnchorPoint = Vector2.new(0.5, 0.5)
		piece.Position = UDim2.new(rng:NextNumber(0.05, 0.95), 0, -0.05, -rng:NextInteger(0, 200))
		piece.Rotation = rng:NextNumber(0, 360)
		piece.ZIndex = 50
		piece.Parent = layer
		local fall = rng:NextNumber(1.6, 2.8)
		local goal = {
			Position = UDim2.new(piece.Position.X.Scale + rng:NextNumber(-0.15, 0.15), 0, 1.1, 0),
			Rotation = piece.Rotation + rng:NextNumber(-540, 540),
		}
		TweenService:Create(piece, TweenInfo.new(fall, Enum.EasingStyle.Quad, Enum.EasingDirection.In), goal):Play()
		task.delay(fall + 0.1, function()
			piece:Destroy()
		end)
	end
end

-- spinning light rays behind a reveal card; returns the frame (destroy it to stop)
function Effects.rays(parent: GuiObject, color: Color3, size: number): Frame
	local holder = Instance.new("Frame")
	holder.Name = "Rays"
	holder.BackgroundTransparency = 1
	holder.AnchorPoint = Vector2.new(0.5, 0.5)
	holder.Position = UDim2.fromScale(0.5, 0.5)
	holder.Size = UDim2.fromOffset(size, size)
	holder.ZIndex = 1
	holder.Parent = parent
	for i = 0, 11 do
		local ray = Instance.new("Frame")
		ray.BorderSizePixel = 0
		ray.BackgroundColor3 = color
		ray.BackgroundTransparency = 0.55
		ray.AnchorPoint = Vector2.new(0.5, 1)
		ray.Position = UDim2.fromScale(0.5, 0.5)
		ray.Size = UDim2.new(0, size * 0.09, 0.5, 0)
		ray.Rotation = i * 30
		ray.ZIndex = 1
		local grad = Instance.new("UIGradient")
		grad.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1), NumberSequenceKeypoint.new(1, 0.2) })
		grad.Rotation = 90
		grad.Parent = ray
		ray.Parent = holder
	end
	local spin = TweenService:Create(holder, TweenInfo.new(6, Enum.EasingStyle.Linear, Enum.EasingDirection.InOut, -1), { Rotation = 360 })
	spin:Play()
	holder.Destroying:Connect(function()
		spin:Cancel()
	end)
	return holder
end

-- floating text that rises and fades (e.g. "+$1.2K") at a screen position
function Effects.floatText(layer: GuiObject, text: string, position: UDim2, color: Color3?)
	local label = Instance.new("TextLabel")
	label.BackgroundTransparency = 1
	label.Font = Enum.Font.FredokaOne
	label.Text = text
	label.TextColor3 = color or Color3.fromRGB(120, 255, 120)
	label.TextSize = 28
	label.Size = UDim2.fromOffset(240, 40)
	label.AnchorPoint = Vector2.new(0.5, 0.5)
	label.Position = position
	label.ZIndex = 40
	local stroke = Instance.new("UIStroke")
	stroke.Thickness = 2.5
	stroke.Color = Color3.fromRGB(28, 22, 40)
	stroke.Parent = label
	label.Parent = layer
	TweenService:Create(label, TweenInfo.new(1.1, Enum.EasingStyle.Quad), {
		Position = position - UDim2.fromOffset(0, 60),
		TextTransparency = 1,
	}):Play()
	TweenService:Create(stroke, TweenInfo.new(1.1, Enum.EasingStyle.Quad), { Transparency = 1 }):Play()
	task.delay(1.2, function()
		label:Destroy()
	end)
end

-- a burst of particles in the world (hatch spot)
function Effects.worldBurst(position: Vector3, color: Color3, amount: number)
	local anchor = Instance.new("Part")
	anchor.Anchored = true
	anchor.CanCollide = false
	anchor.CanQuery = false
	anchor.CanTouch = false
	anchor.Transparency = 1
	anchor.Size = Vector3.new(1, 1, 1)
	anchor.Position = position
	anchor.Parent = Workspace
	local emitter = Instance.new("ParticleEmitter")
	emitter.Rate = 0
	emitter.Lifetime = NumberRange.new(0.8, 1.6)
	emitter.Speed = NumberRange.new(18, 40)
	emitter.SpreadAngle = Vector2.new(180, 180)
	emitter.Acceleration = Vector3.new(0, -30, 0)
	emitter.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1.4), NumberSequenceKeypoint.new(1, 0) })
	emitter.LightEmission = 0.8
	emitter.Color = ColorSequence.new(color)
	emitter.Parent = anchor
	emitter:Emit(amount)
	task.delay(2, function()
		anchor:Destroy()
	end)
end

return Effects
