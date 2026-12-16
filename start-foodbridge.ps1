param(
    [switch]$Rebuild,
    [int]$Port = 8080
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$JarPath = Join-Path $RootDir "backend\target\foodbridge-0.0.1-SNAPSHOT.jar"

if ($Rebuild -or -not (Test-Path $JarPath)) {
    Write-Host "Packaging FoodBridge executable..." -ForegroundColor Cyan
    & (Join-Path $RootDir "build-executable.ps1")
}

if (-not $env:PORT) {
    $env:PORT = "$Port"
}

Write-Host "Starting FoodBridge Full-Stack Server on http://localhost:$($env:PORT) ..." -ForegroundColor Green
Write-Host "Press Ctrl+C to stop the server." -ForegroundColor DarkGray

Push-Location (Join-Path $RootDir "backend")
try {
    java -jar $JarPath
} finally {
    Pop-Location
}
