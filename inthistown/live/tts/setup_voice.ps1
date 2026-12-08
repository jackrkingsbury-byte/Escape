# In This Town LIVE - install the ONE neural voice (the young, bright "In this town" narrator from our videos).
#
#   Run it from the live folder:   npm run setup-voice
#   (or: powershell -NoProfile -ExecutionPolicy Bypass -File tts\setup_voice.ps1)
#
# What it does (safe to run again - every step it already did is skipped):
#   1. finds Python 3.10 - 3.13 (tells you how to install it if it is missing)
#   2. makes a private Python folder for the voice: live\tts\.venv
#   3. installs kokoro-onnx, pyworld, soundfile, numpy into it (ready-made packages, no compiler needed)
#   4. downloads the voice model files from the official kokoro-onnx release into live\tts\models
#      (skipped when they are already there, or already in the repo's ..\models folder):
#        voices-v1.0.bin (28 MB) and kokoro-v1.0.int8.onnx (92 MB)   [+ the full model kokoro-v1.0.onnx (310 MB) with -Fast]
#   5. says a test line and tells you how fast this PC makes it
#
# Switches:  -Fast     also get the 310 MB full model (the worker then uses it; try it if the test line below takes
#                      more than ~1 s per second of speech: on some CPUs it is quicker than the small int8 model)
#            -Force    reinstall the Python packages
#   e.g.  npm run setup-voice -- -Fast
# Nothing here needs an account, a key or a password. Nothing is written outside the live folder.
param([switch]$Fast, [switch]$Force)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'      # downloads are many times faster without PowerShell's progress bar
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch { }

$Here = Split-Path -Parent $MyInvocation.MyCommand.Path          # ...\live\tts
$Live = Split-Path -Parent $Here                                  # ...\live
$Venv = Join-Path $Here '.venv'
$VPy = Join-Path $Venv 'Scripts\python.exe'
$Models = Join-Path $Here 'models'
$RepoModels = Join-Path (Split-Path -Parent $Live) 'models'       # ...\models next to the live folder
$Release = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0'
$Files = @(
  @{ Name = 'voices-v1.0.bin';       Size = 28214398;  Sha = 'bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d'; Fast = $false },
  @{ Name = 'kokoro-v1.0.int8.onnx'; Size = 92361271;  Sha = '6e742170d309016e5891a994e1ce1559c702a2ccd0075e67ef7157974f6406cb'; Fast = $false },
  @{ Name = 'kokoro-v1.0.onnx';      Size = 325532387; Sha = '7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5'; Fast = $true }
)
# setuptools < 81: pyworld 0.3.5 still imports pkg_resources (removed from newer setuptools; Python 3.12+ venvs have none)
$Packages = @('kokoro-onnx==0.6.1', 'pyworld==0.3.5', 'soundfile', 'numpy', 'setuptools<81')

function Step($n, $text) { Write-Host ''; Write-Host "[$n/5] $text" -ForegroundColor Cyan }
function Ok($text) { Write-Host "      OK  $text" -ForegroundColor Green }
function Info($text) { Write-Host "      $text" }
function Stop-Setup($text) {
  Write-Host ''
  Write-Host "  !! $text" -ForegroundColor Red
  Write-Host '     Nothing is broken: the overlay keeps using the Windows voices until this works.' -ForegroundColor Yellow
  Write-Host ''
  exit 1
}

Write-Host ''
Write-Host '  In This Town LIVE - installing the neural voice (one time)' -ForegroundColor Yellow
Write-Host "  Folder: $Live"

# ---------------------------------------------------------------- 1. Python
Step 1 'Looking for Python 3 (3.10 - 3.13)...'
$Py = $null
function Test-Py([string[]]$cmd) {
  try {
    $exe = $cmd[0]; $rest = @(); if ($cmd.Count -gt 1) { $rest = $cmd[1..($cmd.Count - 1)] }
    $v = & $exe @rest -c "import sys; print('%d.%d' % sys.version_info[:2])" 2>$null
    if ($LASTEXITCODE -eq 0 -and "$v".Trim() -match '^3\.(1[0-3])$') { return "$v".Trim() }
  } catch { }
  return $null
}
if (Test-Path $VPy) {
  $v = Test-Py @($VPy)
  if ($v) { $Py = @($VPy); Ok "the voice's own Python is already there (Python $v)" }
}
if (-not $Py) {
  foreach ($ver in @('3.12', '3.13', '3.11', '3.10')) {
    $v = Test-Py @('py', "-$ver")
    if ($v) { $Py = @('py', "-$ver"); break }
  }
}
if (-not $Py) {
  foreach ($c in @('python', 'python3')) {
    $v = Test-Py @($c)
    if ($v) { $Py = @($c); break }
  }
}
if (-not $Py) {
  Write-Host ''
  Write-Host '  Python 3 is not installed (or not a version the voice works with: 3.10 - 3.13).' -ForegroundColor Red
  Write-Host '  Install it ONE of these ways, then CLOSE this window, open a new one and run  npm run setup-voice  again:' -ForegroundColor Yellow
  Write-Host '    a) in this window type:   winget install Python.Python.3.12'
  Write-Host '    b) or download "Python 3.12" from https://www.python.org/downloads/windows/'
  Write-Host '       and tick  "Add python.exe to PATH"  on the first screen of the installer.'
  Write-Host ''
  exit 1
}
if ($Py[0] -ne $VPy) { Ok "found Python $v ($($Py -join ' '))" }

# ---------------------------------------------------------------- 2. venv
Step 2 'Making the voice its own Python folder (live\tts\.venv)...'
if (Test-Path $VPy) {
  Ok 'already there'
} else {
  $exe = $Py[0]; $rest = @(); if ($Py.Count -gt 1) { $rest = $Py[1..($Py.Count - 1)] }
  & $exe @rest -m venv "$Venv"
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path $VPy)) { Stop-Setup 'Could not make live\tts\.venv (python -m venv failed). Re-install Python from python.org and try again.' }
  Ok 'made live\tts\.venv'
}

# ---------------------------------------------------------------- 3. packages
Step 3 'Installing the voice packages (kokoro-onnx, pyworld, soundfile, numpy)...'
# single quotes only inside: Windows PowerShell 5.1 strips inner double quotes when it passes an argument to a program
$check = 'import warnings; warnings.simplefilter(''ignore''); import kokoro_onnx, pyworld, onnxruntime, numpy, soundfile; print(''ok'')'
$have = $false
if (-not $Force) { try { $r = & $VPy -c $check 2>$null; $have = ($LASTEXITCODE -eq 0 -and "$r".Trim() -eq 'ok') } catch { $have = $false } }
if ($have) {
  Ok 'already installed'
} else {
  Info 'downloading about 60 MB of packages, this takes a minute or two...'
  & $VPy -m pip install --disable-pip-version-check --upgrade pip *> $null
  & $VPy -m pip install --disable-pip-version-check --only-binary=:all: @Packages
  if ($LASTEXITCODE -ne 0) { Stop-Setup 'pip could not install the packages. Check the internet connection and run npm run setup-voice again.' }
  $r = & $VPy -c $check 2>$null
  if ($LASTEXITCODE -ne 0 -or "$r".Trim() -ne 'ok') { Stop-Setup 'The packages installed, but Python cannot load them. Try: npm run setup-voice -- -Force' }
  Ok 'installed'
}

# ---------------------------------------------------------------- 4. model files
Step 4 'Getting the voice model files...'
New-Item -ItemType Directory -Force -Path $Models | Out-Null
function Find-Model($name, $size) {
  foreach ($d in @($Models, $RepoModels)) {
    $f = Join-Path $d $name
    if (-not (Test-Path $f)) { continue }
    $len = -1
    try { $s = [IO.File]::OpenRead($f); $len = $s.Length; $s.Close() } catch { }   # (follows a link / shortcut target)
    if ($len -eq $size) { return $f }
  }
  return $null
}
foreach ($m in $Files) {
  if ($m.Fast -and -not $Fast -and -not (Find-Model $m.Name $m.Size)) { continue }
  $found = Find-Model $m.Name $m.Size
  if ($found) { Ok "$($m.Name) is already there ($found)"; continue }
  $dest = Join-Path $Models $m.Name
  $part = "$dest.part"
  $mb = [math]::Round($m.Size / 1MB)
  Info "downloading $($m.Name) ($mb MB) from the kokoro-onnx GitHub release..."
  try {
    Invoke-WebRequest -UseBasicParsing -Uri "$Release/$($m.Name)" -OutFile $part
  } catch {
    if (Test-Path $part) { Remove-Item -Force $part }
    if ($m.Fast) { Info "could not download the full model ($($_.Exception.Message)). The small model works too (a bit slower)."; continue }
    Stop-Setup "Could not download $($m.Name): $($_.Exception.Message)"
  }
  $len = (Get-Item $part).Length
  $sha = (Get-FileHash -Algorithm SHA256 -Path $part).Hash.ToLower()
  if ($len -ne $m.Size -or $sha -ne $m.Sha) {
    Remove-Item -Force $part
    if ($m.Fast) { Info 'the full model download was incomplete; skipped (the small model works too).'; continue }
    Stop-Setup "$($m.Name) did not download completely ($len bytes). Run npm run setup-voice again."
  }
  Move-Item -Force $part $dest
  Ok "$($m.Name) downloaded and checked"
}
$Voices = Find-Model 'voices-v1.0.bin' 28214398
$Model = Find-Model 'kokoro-v1.0.onnx' 325532387
if (-not $Model) { $Model = Find-Model 'kokoro-v1.0.int8.onnx' 92361271 }
if (-not $Voices -or -not $Model) { Stop-Setup 'The model files are missing. Run npm run setup-voice again.' }

# ---------------------------------------------------------------- 5. test line
Step 5 'Saying a test line (the first start loads the model: up to ~30 s on a slow PC)...'
$Worker = Join-Path $Here 'voice_server.py'
$TestWav = Join-Path $Models 'setup_test.wav'
$req = '{"id": 1, "text": "In this town, the new voice works. Welcome!", "out": "' + ($TestWav -replace '\\', '/') + '"}'
$OutputEncoding = New-Object System.Text.UTF8Encoding $false     # the request goes to Python as UTF-8 (a user name like Jose with an accent)
$sw = [Diagnostics.Stopwatch]::StartNew()
$out = $req | & $VPy -u $Worker --model "$Model" --voices "$Voices" 2>$null
$sw.Stop()
$ready = $null; $line = $null
foreach ($l in @($out)) {
  try { $j = $l | ConvertFrom-Json } catch { continue }
  if ($j.type -eq 'ready') { $ready = $j }
  if ($j.type -eq 'fatal') { Stop-Setup "The voice did not start: $($j.error)" }
  if ($j.id -eq 1) { $line = $j }
}
if (-not $ready -or -not $line -or -not $line.ok) { Stop-Setup 'The voice did not answer. Run npm run setup-voice again; if it keeps failing, use -Force.' }
Ok ("model {0}, {1} threads, loaded in {2:N1} s" -f $ready.model, $ready.threads, ($ready.loadMs / 1000))
Ok ("test line: {0:N1} s of speech made in {1:N1} s  (about {2:N2} s of work per second of speech)" -f $line.dur, ($line.ms / 1000), ($line.ms / 1000 / [math]::Max(0.1, $line.dur)))
Info "listen to it: $TestWav"

Write-Host ''
Write-Host '  Done! The neural voice is installed.' -ForegroundColor Green
Write-Host '  Start the overlay as usual (npm start). The server window says:  Voice: neural voice ready'
Write-Host '  Your LIVE Studio link stays the same:  http://127.0.0.1:8787/?narrator=windows&preset=low'
Write-Host ''
exit 0
