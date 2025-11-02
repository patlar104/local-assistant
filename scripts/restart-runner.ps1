# Restart Python runner gracefully
# Called by orchestrator watchdog on failure detection

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot

Write-Host "[restart-runner] Stopping existing Python processes..."
Get-Process python -ErrorAction SilentlyContinue | Where-Object {
    $_.MainModule.FileName -like "*local-assistant\.venv*"
} | Stop-Process -Force

Start-Sleep -Seconds 2

Write-Host "[restart-runner] Starting Python runner..."
$venvActivate = Join-Path $ProjectRoot ".venv\Scripts\Activate.ps1"
$appPath = Join-Path $ProjectRoot "python_runner\app.py"

if (!(Test-Path $venvActivate)) {
    Write-Error "Virtual environment not found at $venvActivate"
    exit 1
}

# Load .env variables
$envFile = Join-Path $ProjectRoot ".env"
if (Test-Path $envFile) {
    Get-Content $envFile | ForEach-Object {
        if ($_ -match '^([^=]+)=(.*)$') {
            [System.Environment]::SetEnvironmentVariable($matches[1], $matches[2], "Process")
        }
    }
}

# Start in new window
Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-Command",
    "cd '$ProjectRoot'; . '$venvActivate'; `$env:DATA_DIR='$ProjectRoot\data'; python '$appPath'"
)

Write-Host "[restart-runner] Python runner restarted in new window"
exit 0
