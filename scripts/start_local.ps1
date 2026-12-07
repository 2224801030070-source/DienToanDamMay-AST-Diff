# One-click local startup script for AST Format Detector (without Docker)
$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot
$BackendDir = Join-Path $RootDir "backend"
$FrontendDir = Join-Path $RootDir "frontend"

Write-Host "=== Starting AST Format Detector (Local Mode) ===" -ForegroundColor Cyan

# Ensure Alembic migrations are up to date
Push-Location $BackendDir
& ".\.venv\Scripts\alembic.exe" upgrade head
Pop-Location

# Start Backend FastAPI in a new PowerShell window
Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-Command",
    "Set-Location '$BackendDir'; .\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000"
)

# Start Frontend Vite dev server in a new PowerShell window
Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-Command",
    "Set-Location '$FrontendDir'; npm run dev"
)

Start-Sleep -Seconds 3
Write-Host "Backend API:  http://localhost:8000/docs" -ForegroundColor Green
Write-Host "Frontend App: http://localhost:5173" -ForegroundColor Green
Start-Process "http://localhost:5173"

