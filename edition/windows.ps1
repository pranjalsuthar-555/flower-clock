$ErrorActionPreference = "Stop"
Set-Location -LiteralPath $PSScriptRoot
python build.py
if ($LASTEXITCODE) {throw "Browser build failed"}
[IO.Directory]::CreateDirectory("$PSScriptRoot/web") | Out-Null
[IO.File]::Copy("$PSScriptRoot/Kenzan.html","$PSScriptRoot/web/index.html",$true)
Set-Location -LiteralPath "$PSScriptRoot/../src-tauri"
$env:TAURI_CONFIG='{"productName":"Peace Out","identifier":"com.flowerclock.kenzan","build":{"frontendDist":"../edition/web"},"app":{"windows":[{"label":"main","title":"Peace Out","width":930,"height":820,"minWidth":360,"minHeight":480,"center":true,"visible":false},{"label":"bud","url":"index.html#bud","title":"Peace Out bud","width":280,"height":245,"visible":false,"focus":false,"focusable":false,"decorations":false,"transparent":true,"alwaysOnTop":true,"skipTaskbar":true,"resizable":false,"shadow":false}]}}'
[IO.File]::WriteAllText("$PSScriptRoot/bundle.json",$env:TAURI_CONFIG)
# A release build: small, fast, and with no terminal window behind the flower.
cargo build --release --offline --features notebook
if ($LASTEXITCODE) {throw "Windows build failed"}
[IO.Directory]::CreateDirectory("$PSScriptRoot/windows") | Out-Null
$output = "$PSScriptRoot/windows/Peace-Out.exe"
[IO.File]::Copy("$PSScriptRoot/../src-tauri/target/release/flower-clock.exe",$output,$true)
cargo test --offline --features notebook --lib -q
if ($LASTEXITCODE) {throw "Tests failed"}