$ErrorActionPreference = "Stop"
Set-Location -LiteralPath $PSScriptRoot
python release.py
if ($LASTEXITCODE -ne 0) { throw "Web release assets failed" }
& "$PSScriptRoot/windows.ps1"
Set-Location -LiteralPath "$PSScriptRoot/.."
& "./node_modules/.bin/tauri.cmd" bundle --debug --bundles nsis --features notebook --config edition/bundle.json --ci --no-sign
if ($LASTEXITCODE -ne 0) { throw "Windows installer build failed" }
[IO.File]::Copy("$PSScriptRoot/../src-tauri/target/debug/bundle/nsis/Peace Out_0.1.0_x64-setup.exe","$PSScriptRoot/windows/Peace-Out-Setup.exe",$true)
Set-Location -LiteralPath $PSScriptRoot
python release_vercel.py
if ($LASTEXITCODE -ne 0) { throw "Public release folder failed" }
