$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$FrontendDir = Join-Path $RootDir "frontend"
$BackendDir = Join-Path $RootDir "backend"
$StaticDir = Join-Path $BackendDir "src\main\resources\static"

Write-Host "==> [1/3] Building FoodBridge React frontend..." -ForegroundColor Cyan
Push-Location $FrontendDir
try {
    if (-not (Test-Path (Join-Path $FrontendDir "node_modules"))) {
        npm install
        if ($LASTEXITCODE -ne 0) { throw "npm install failed" }
    }
    npm run lint
    if ($LASTEXITCODE -ne 0) { throw "Frontend lint failed" }
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "Frontend build failed" }
} finally {
    Pop-Location
}

Write-Host "==> [2/3] Syncing frontend bundle into Spring Boot static resources..." -ForegroundColor Cyan
if (Test-Path $StaticDir) {
    Remove-Item -LiteralPath $StaticDir -Recurse -Force
}
New-Item -ItemType Directory -Path $StaticDir -Force | Out-Null
Copy-Item -Path (Join-Path $FrontendDir "dist\*") -Destination $StaticDir -Recurse -Force

Write-Host "==> [3/3] Testing & packaging Spring Boot executable JAR..." -ForegroundColor Cyan
$TargetStaticDir = Join-Path $BackendDir "target\classes\static"
if (Test-Path $TargetStaticDir) {
    Remove-Item -LiteralPath $TargetStaticDir -Recurse -Force -ErrorAction SilentlyContinue
}
Push-Location $BackendDir
try {
    & .\mvnw.cmd package
    if ($LASTEXITCODE -ne 0) { throw "Maven package failed" }
} finally {
    Pop-Location
}

$JarPath = Join-Path $BackendDir "target\foodbridge-0.0.1-SNAPSHOT.jar"
Write-Host ""
Write-Host "Build complete! Executable JAR ready at:" -ForegroundColor Green
Write-Host "  $JarPath" -ForegroundColor White
Write-Host "Run it with: .\start-foodbridge.ps1" -ForegroundColor Yellow
