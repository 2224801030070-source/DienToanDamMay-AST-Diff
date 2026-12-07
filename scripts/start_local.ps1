# One-click local startup script for AST Format Detector (without Docker)
$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot
$BackendDir = Join-Path $RootDir "backend"
$FrontendDir = Join-Path $RootDir "frontend"

Write-Host "=== Khoi dong AST Format Detector ===" -ForegroundColor Cyan

# Run Alembic migration cleanly
Push-Location $BackendDir
& ".\.venv\Scripts\alembic.exe" upgrade head
Pop-Location

$port8000 = Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue
if (-not $port8000) {
    Start-Process powershell -ArgumentList @(
        "-NoExit",
        "-Command",
        "Set-Location '$BackendDir'; .\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000"
    )
} else {
    Write-Host "Backend dang chay san tai cong 8000." -ForegroundColor Yellow
}

$port5173 = Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue
if (-not $port5173) {
    Start-Process powershell -ArgumentList @(
        "-NoExit",
        "-Command",
        "Set-Location '$FrontendDir'; npm run dev"
    )
} else {
    Write-Host "Frontend dang chay san tai cong 5173." -ForegroundColor Yellow
}

Start-Sleep -Seconds 3
Write-Host "Backend API:  http://localhost:8000/docs" -ForegroundColor Green
Write-Host "Frontend App: http://localhost:5173" -ForegroundColor Green
if (Test-Path "C:\Program Files\Google\Chrome\Application\chrome.exe") {
    Start-Process "C:\Program Files\Google\Chrome\Application\chrome.exe" -ArgumentList "http://localhost:5173"
} else {
    Start-Process "http://localhost:5173"
}
