# Builds desktop-pos\out\LoveTeePOS-<version>.msi:
#   1. the web frontend (npm run build) -> frontend\dist
#   2. the Windows app (dotnet publish, .NET Framework 4.8) -> out\app
#   3. frontend\dist -> out\app\wwwroot
#   4. the installer (WiX 5) -> out\LoveTeePOS-<version>.msi
# Needs Node.js (frontend dependencies installed with npm install) and the .NET SDK. Run from any folder:
#   powershell -ExecutionPolicy Bypass -File desktop-pos\build-msi.ps1 [-SkipFrontend]
param([switch]$SkipFrontend)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$here = $PSScriptRoot
$out = Join-Path $here 'out'
$appDir = Join-Path $out 'app'

[xml]$project = Get-Content (Join-Path $here 'LoveTee.Pos\LoveTee.Pos.csproj')
$version = ($project.Project.PropertyGroup | Where-Object { $_.Version } | Select-Object -First 1).Version
Write-Host "LoveTee POS $version"

if (-not $SkipFrontend) {
    Write-Host '1/4 Frontend (npm run build)'
    Push-Location (Join-Path $root 'frontend')
    try {
        npm run build
        if ($LASTEXITCODE -ne 0) { throw 'npm run build failed' }
    } finally { Pop-Location }
}
$dist = Join-Path $root 'frontend\dist'
if (-not (Test-Path (Join-Path $dist 'index.html'))) { throw "Missing $dist\index.html: build the frontend first" }

Write-Host '2/4 App (dotnet publish)'
if (Test-Path $appDir) { Remove-Item $appDir -Recurse -Force }
dotnet publish (Join-Path $here 'LoveTee.Pos\LoveTee.Pos.csproj') -c Release -o $appDir --nologo
if ($LASTEXITCODE -ne 0) { throw 'dotnet publish failed' }

Write-Host '3/4 wwwroot'
Copy-Item $dist (Join-Path $appDir 'wwwroot') -Recurse

Write-Host '4/4 MSI (WiX)'
dotnet build (Join-Path $here 'LoveTee.Pos.Installer\LoveTee.Pos.Installer.wixproj') -c Release --nologo `
    "-p:ProductVersion=$version" "-p:AppDir=$appDir\" "-p:OutputPath=$out\"
if ($LASTEXITCODE -ne 0) { throw 'MSI build failed' }

$msi = Join-Path $out "LoveTeePOS-$version.msi"
Write-Host "Done: $msi ($([math]::Round((Get-Item $msi).Length / 1MB, 1)) MB)"
