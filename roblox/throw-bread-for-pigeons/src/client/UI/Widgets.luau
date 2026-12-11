--!strict
-- Widgets: small helpers that build the chunky, readable simulator UI entirely from code
-- (no image assets needed). Layouts are designed for a 1280x720 screen and scaled with UIScale.

local TweenService = game:GetService("TweenService")
local SoundService = game:GetService("SoundService")

local Widgets = {}

Widgets.FONT = Enum.Font.FredokaOne
Widgets.FONT_BODY = Enum.Font.GothamBold

Widgets.COLORS = {
	ink = Color3.fromRGB(28, 22, 40),
	white = Color3.fromRGB(255, 255, 255),
	cream = Color3.fromRGB(255, 248, 232),
	panel = Color3.fromRGB(255, 244, 222),
	panelDark = Color3.fromRGB(236, 214, 178),
	green = Color3.fromRGB(64, 200, 92),
	greenDark = Color3.fromRGB(32, 140, 60),
	blue = Color3.fromRGB(62, 150, 255),
	blueDark = Color3.fromRGB(30, 92, 200),
	yellow = Color3.fromRGB(255, 205, 50),
	yellowDark = Color3.fromRGB(214, 146, 18),
	red = Color3.fromRGB(255, 84, 84),
	redDark = Color3.fromRGB(196, 40, 52),
	purple = Color3.fromRGB(160, 92, 255),
	purpleDark = Color3.fromRGB(100, 48, 196),
	pink = Color3.fromRGB(255, 110, 190),
	pinkDark = Color3.fromRGB(200, 50, 140),
	grey = Color3.fromRGB(150, 150, 160),
	greyDark = Color3.fromRGB(96, 96, 110),
}

export type Props = { [string]: any }

-- create an instance, set properties, parent children
function Widgets.make(className: string, props: Props?, children: { Instance }?): any
	local inst = Instance.new(className)
	local parent: Instance? = nil
	if props then
		for k, v in props do
			if k == "Parent" then
				parent = v
			else
				(inst :: any)[k] = v
			end
		end
	end
	if children then
		for _, child in children do
			child.Parent = inst
		end
	end
	if parent then
		inst.Parent = parent
	end
	return inst
end

function Widgets.corner(parent: Instance, radius: number?): UICorner
	return Widgets.make("UICorner", { CornerRadius = UDim.new(0, radius or 14), Parent = parent })
end

function Widgets.stroke(parent: Instance, thickness: number?, color: Color3?, contextual: boolean?): UIStroke
	return Widgets.make("UIStroke", {
		Thickness = thickness or 3,
		Color = color or Widgets.COLORS.ink,
		ApplyStrokeMode = if contextual then Enum.ApplyStrokeMode.Contextual else Enum.ApplyStrokeMode.Border,
		LineJoinMode = Enum.LineJoinMode.Round,
		Parent = parent,
	})
end

function Widgets.gradient(parent: Instance, top: Color3, bottom: Color3, rotation: number?): UIGradient
	return Widgets.make("UIGradient", {
		Color = ColorSequence.new(top, bottom),
		Rotation = rotation or 90,
		Parent = parent,
	})
end

function Widgets.padding(parent: Instance, px: number)
	Widgets.make("UIPadding", {
		PaddingTop = UDim.new(0, px),
		PaddingBottom = UDim.new(0, px),
		PaddingLeft = UDim.new(0, px),
		PaddingRight = UDim.new(0, px),
		Parent = parent,
	})
end

-- text with a dark outline (readable on any background)
function Widgets.label(props: Props): TextLabel
	local outline = props.Outline
	props.Outline = nil
	local base: Props = {
		BackgroundTransparency = 1,
		Font = Widgets.FONT,
		TextColor3 = Widgets.COLORS.white,
		TextScaled = true,
		Text = "",
	}
	for k, v in props do
		base[k] = v
	end
	local label = Widgets.make("TextLabel", base)
	local constraint = Widgets.make("UITextSizeConstraint", { MaxTextSize = props.TextSize or 40, MinTextSize = 8 })
	constraint.Parent = label
	if outline ~= false then
		Widgets.stroke(label, if type(outline) == "number" then outline else 2.5, Widgets.COLORS.ink, true)
	end
	return label
end

local clickSound: Sound? = nil
function Widgets.click()
	if not clickSound then
		local s = Instance.new("Sound")
		s.SoundId = "rbxasset://sounds/button.wav"
		s.Volume = 0.5
		s.Parent = SoundService
		clickSound = s
	end
	local s = clickSound :: Sound
	SoundService:PlayLocalSound(s)
end

-- a big rounded button with a light-to-dark gradient, outline and a squish when pressed
function Widgets.button(props: Props): TextButton
	local color: Color3 = props.Color or Widgets.COLORS.green
	local dark: Color3 = props.Dark or color:Lerp(Color3.new(0, 0, 0), 0.35)
	local onClick: (() -> ())? = props.OnClick
	local text: string = props.Text or ""
	local button: TextButton = Widgets.make("TextButton", {
		Name = props.Name or "Button",
		Size = props.Size or UDim2.fromOffset(160, 56),
		Position = props.Position or UDim2.new(),
		AnchorPoint = props.AnchorPoint or Vector2.new(0, 0),
		BackgroundColor3 = Color3.new(1, 1, 1),
		AutoButtonColor = false,
		Text = "",
		LayoutOrder = props.LayoutOrder or 0,
		ZIndex = props.ZIndex or 1,
		Parent = props.Parent,
	})
	Widgets.corner(button, props.Radius or 16)
	local grad = Widgets.gradient(button, color, dark)
	Widgets.stroke(button, 3)
	local scale = Widgets.make("UIScale", { Parent = button })
	Widgets.label({
		Name = "Label",
		Text = text,
		Size = UDim2.new(1, -14, 1, -8),
		Position = UDim2.fromScale(0.5, 0.5),
		AnchorPoint = Vector2.new(0.5, 0.5),
		TextSize = props.TextSize or 30,
		ZIndex = (props.ZIndex or 1) + 1,
		Parent = button,
	})
	local function tweenScale(to: number)
		TweenService:Create(scale, TweenInfo.new(0.08, Enum.EasingStyle.Quad), { Scale = to }):Play()
	end
	button.MouseEnter:Connect(function()
		tweenScale(1.05)
	end)
	button.MouseLeave:Connect(function()
		tweenScale(1)
	end)
	button.MouseButton1Down:Connect(function()
		tweenScale(0.92)
	end)
	button.MouseButton1Up:Connect(function()
		tweenScale(1.05)
	end)
	button.Activated:Connect(function()
		if button:GetAttribute("Disabled") then
			return
		end
		Widgets.click()
		if onClick then
			onClick()
		end
	end)
	-- recolor helper used by shops ("Buy" green vs. "Too expensive" grey)
	button:SetAttribute("Color", color)
	button:GetAttributeChangedSignal("Color"):Connect(function()
		local c = button:GetAttribute("Color")
		if typeof(c) == "Color3" then
			grad.Color = ColorSequence.new(c, c:Lerp(Color3.new(0, 0, 0), 0.35))
		end
	end)
	return button
end

function Widgets.setButtonText(button: TextButton, text: string)
	local label = button:FindFirstChild("Label") :: TextLabel?
	if label then
		label.Text = text
	end
end

function Widgets.setButtonColor(button: TextButton, color: Color3)
	button:SetAttribute("Color", color)
end

-- pop-in animation for frames
function Widgets.pop(gui: GuiObject, from: number?)
	local scale = gui:FindFirstChildOfClass("UIScale") or Widgets.make("UIScale", { Parent = gui })
	scale.Scale = from or 0.6
	TweenService:Create(scale, TweenInfo.new(0.35, Enum.EasingStyle.Back, Enum.EasingDirection.Out), { Scale = 1 }):Play()
end

function Widgets.tween(inst: Instance, seconds: number, goal: { [string]: any }, style: Enum.EasingStyle?, direction: Enum.EasingDirection?): Tween
	local t = TweenService:Create(inst, TweenInfo.new(seconds, style or Enum.EasingStyle.Quad, direction or Enum.EasingDirection.Out), goal)
	t:Play()
	return t
end

return Widgets
