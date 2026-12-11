--!strict
-- Root: the ScreenGui, its auto-scaling, the layers everything else draws into, the single
-- "open panel" slot (opening one menu closes the other) and the toast messages.

local Players = game:GetService("Players")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")

local Widgets = require(script.Parent.Widgets)

local Root = {}

local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui") :: PlayerGui

local gui: ScreenGui = Widgets.make("ScreenGui", {
	Name = "GameUI",
	ResetOnSpawn = false,
	IgnoreGuiInset = true,
	ZIndexBehavior = Enum.ZIndexBehavior.Sibling,
	Parent = playerGui,
})
Root.gui = gui

-- everything is laid out for 1280x720 and scaled to the real screen
local canvas: Frame = Widgets.make("Frame", {
	Name = "Canvas",
	BackgroundTransparency = 1,
	AnchorPoint = Vector2.new(0.5, 0.5),
	Position = UDim2.fromScale(0.5, 0.5),
	Size = UDim2.fromOffset(1280, 720),
	Parent = gui,
})
local uiScale: UIScale = Widgets.make("UIScale", { Parent = canvas })
Root.canvas = canvas

local function rescale()
	local camera = Workspace.CurrentCamera
	if not camera then
		return
	end
	local vp = camera.ViewportSize
	local s = math.min(vp.X / 1280, vp.Y / 720)
	s = math.clamp(s, 0.45, 1.6)
	uiScale.Scale = s
	-- stretch the canvas so it always covers the whole screen at this scale
	canvas.Size = UDim2.fromOffset(vp.X / s, vp.Y / s)
end
local function watchCamera()
	local camera = Workspace.CurrentCamera
	if camera then
		camera:GetPropertyChangedSignal("ViewportSize"):Connect(rescale)
	end
	rescale()
end
Workspace:GetPropertyChangedSignal("CurrentCamera"):Connect(watchCamera)
watchCamera()

local function layer(name: string, z: number): Frame
	return Widgets.make("Frame", {
		Name = name,
		BackgroundTransparency = 1,
		Size = UDim2.fromScale(1, 1),
		ZIndex = z,
		Parent = canvas,
	})
end

Root.hud = layer("Hud", 1)
Root.panels = layer("Panels", 20)
Root.overlay = layer("Overlay", 40)
Root.toasts = layer("Toasts", 60)

-- dims the screen behind an open panel; clicking it closes the panel
local dim: TextButton = Widgets.make("TextButton", {
	Name = "Dim",
	Text = "",
	AutoButtonColor = false,
	BackgroundColor3 = Color3.new(0, 0, 0),
	BackgroundTransparency = 1,
	Size = UDim2.fromScale(1, 1),
	Visible = false,
	ZIndex = 0,
	Parent = Root.panels,
})

local openPanel: Frame? = nil
local onCloseCallbacks: { [Frame]: () -> () } = {}

function Root.closePanel()
	local panel = openPanel
	if not panel then
		return
	end
	openPanel = nil
	panel.Visible = false
	dim.Visible = false
	dim.BackgroundTransparency = 1
	local cb = onCloseCallbacks[panel]
	if cb then
		cb()
	end
end

function Root.isOpen(panel: Frame): boolean
	return openPanel == panel
end

function Root.anyOpen(): boolean
	return openPanel ~= nil
end

function Root.openPanel(panel: Frame, onClose: (() -> ())?)
	if openPanel == panel then
		Root.closePanel()
		return
	end
	Root.closePanel()
	openPanel = panel
	if onClose then
		onCloseCallbacks[panel] = onClose
	end
	dim.Visible = true
	Widgets.tween(dim, 0.2, { BackgroundTransparency = 0.55 })
	panel.Visible = true
	Widgets.pop(panel, 0.7)
end

dim.Activated:Connect(Root.closePanel)

-- a standard menu window: title bar, close button, and a content frame to fill
function Root.makePanel(title: string, color: Color3, size: Vector2): (Frame, Frame)
	local panel: Frame = Widgets.make("Frame", {
		Name = title .. "Panel",
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.fromScale(0.5, 0.52),
		Size = UDim2.fromOffset(size.X, size.Y),
		BackgroundColor3 = Widgets.COLORS.panel,
		Visible = false,
		ZIndex = 2,
		Parent = Root.panels,
	})
	Widgets.corner(panel, 22)
	Widgets.stroke(panel, 4)
	local bar: Frame = Widgets.make("Frame", {
		Name = "TitleBar",
		Size = UDim2.new(1, 0, 0, 64),
		BackgroundColor3 = Color3.new(1, 1, 1),
		ZIndex = 3,
		Parent = panel,
	})
	Widgets.corner(bar, 22)
	Widgets.gradient(bar, color, color:Lerp(Color3.new(0, 0, 0), 0.3))
	Widgets.stroke(bar, 4)
	Widgets.label({
		Text = title,
		Size = UDim2.new(1, -140, 0, 48),
		Position = UDim2.new(0.5, 0, 0, 8),
		AnchorPoint = Vector2.new(0.5, 0),
		TextSize = 40,
		ZIndex = 4,
		Parent = bar,
	})
	Widgets.button({
		Text = "X",
		Color = Widgets.COLORS.red,
		Size = UDim2.fromOffset(52, 52),
		Position = UDim2.new(1, -8, 0, 6),
		AnchorPoint = Vector2.new(1, 0),
		TextSize = 30,
		ZIndex = 5,
		OnClick = Root.closePanel,
		Parent = bar,
	})
	local content: Frame = Widgets.make("Frame", {
		Name = "Content",
		BackgroundTransparency = 1,
		Position = UDim2.fromOffset(16, 76),
		Size = UDim2.new(1, -32, 1, -90),
		ZIndex = 3,
		Parent = panel,
	})
	return panel, content
end

-- scrolling list/grid helper
function Root.makeScroller(parent: Instance, cell: Vector2?, padding: number?): ScrollingFrame
	local scroller: ScrollingFrame = Widgets.make("ScrollingFrame", {
		BackgroundTransparency = 1,
		BorderSizePixel = 0,
		Size = UDim2.fromScale(1, 1),
		CanvasSize = UDim2.new(),
		AutomaticCanvasSize = Enum.AutomaticSize.Y,
		ScrollBarThickness = 10,
		ScrollBarImageColor3 = Widgets.COLORS.ink,
		ScrollingDirection = Enum.ScrollingDirection.Y,
		ZIndex = 3,
		Parent = parent,
	})
	if cell then
		Widgets.make("UIGridLayout", {
			CellSize = UDim2.fromOffset(cell.X, cell.Y),
			CellPadding = UDim2.fromOffset(padding or 10, padding or 10),
			SortOrder = Enum.SortOrder.LayoutOrder,
			HorizontalAlignment = Enum.HorizontalAlignment.Center,
			Parent = scroller,
		})
	else
		Widgets.make("UIListLayout", {
			Padding = UDim.new(0, padding or 10),
			SortOrder = Enum.SortOrder.LayoutOrder,
			HorizontalAlignment = Enum.HorizontalAlignment.Center,
			Parent = scroller,
		})
	end
	Widgets.make("UIPadding", { PaddingTop = UDim.new(0, 6), PaddingBottom = UDim.new(0, 6), Parent = scroller })
	return scroller
end

-- toasts: small messages stacked at the right side
local toastList: Frame = Widgets.make("Frame", {
	Name = "ToastList",
	BackgroundTransparency = 1,
	AnchorPoint = Vector2.new(1, 0),
	Position = UDim2.new(1, -16, 0, 120),
	Size = UDim2.fromOffset(360, 400),
	Parent = Root.toasts,
})
Widgets.make("UIListLayout", {
	Padding = UDim.new(0, 8),
	SortOrder = Enum.SortOrder.LayoutOrder,
	HorizontalAlignment = Enum.HorizontalAlignment.Right,
	Parent = toastList,
})
local toastCount = 0

function Root.toast(text: string, color: Color3?)
	toastCount += 1
	local box: Frame = Widgets.make("Frame", {
		Size = UDim2.fromOffset(340, 52),
		BackgroundColor3 = color or Widgets.COLORS.ink,
		BackgroundTransparency = 0.05,
		LayoutOrder = toastCount,
		Parent = toastList,
	})
	Widgets.corner(box, 14)
	Widgets.stroke(box, 3)
	local label = Widgets.label({
		Text = text,
		Size = UDim2.new(1, -20, 1, -10),
		Position = UDim2.fromOffset(10, 5),
		TextSize = 24,
		TextWrapped = true,
		Parent = box,
	})
	Widgets.pop(box, 0.5)
	local children = toastList:GetChildren()
	local frames = 0
	for _, c in children do
		if c:IsA("Frame") then
			frames += 1
		end
	end
	if frames > 5 then
		for _, c in children do
			if c:IsA("Frame") and c ~= box then
				c:Destroy()
				break
			end
		end
	end
	task.delay(3.2, function()
		if box.Parent then
			TweenService:Create(box, TweenInfo.new(0.3), { BackgroundTransparency = 1 }):Play()
			TweenService:Create(label, TweenInfo.new(0.3), { TextTransparency = 1 }):Play()
			task.wait(0.32)
			box:Destroy()
		end
	end)
end

return Root
