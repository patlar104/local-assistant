# Test crash recovery system
# Simulates Python runner crash and verifies watchdog auto-restart

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot

Write-Host "[test-crash-recovery] Starting crash recovery test..." -ForegroundColor Cyan
Write-Host ""

# 1. Verify both services are running
Write-Host "[1/5] Checking services..." -ForegroundColor Yellow
try {
    $health = Invoke-RestMethod -Uri "http://127.0.0.1:3030/health" -TimeoutSec 2
    Write-Host "  ✓ Orchestrator running" -ForegroundColor Green
} catch {
    Write-Host "  ✗ Orchestrator not running. Start it first." -ForegroundColor Red
    exit 1
}

try {
    $pyHealth = Invoke-RestMethod -Uri "http://127.0.0.1:8000/health" -TimeoutSec 2
    Write-Host "  ✓ Python runner running" -ForegroundColor Green
} catch {
    Write-Host "  ✗ Python runner not running. Start it first." -ForegroundColor Red
    exit 1
}

# 2. Send a test request to create a checkpoint
Write-Host ""
Write-Host "[2/5] Creating checkpoint with test request..." -ForegroundColor Yellow
$body = @{
    messages = @(
        @{ role = "user"; content = "Test checkpoint before crash" }
    )
} | ConvertTo-Json -Depth 3

try {
    $result = Invoke-RestMethod -Method POST -Uri "http://127.0.0.1:3030/chat" -ContentType "application/json" -Body $body -TimeoutSec 10
    Write-Host "  ✓ Request completed: $($result.message.Substring(0, [Math]::Min(50, $result.message.Length)))..." -ForegroundColor Green
} catch {
    Write-Host "  ✗ Request failed: $_" -ForegroundColor Red
    exit 1
}

# 3. Kill Python runner process
Write-Host ""
Write-Host "[3/5] Simulating crash (killing Python runner)..." -ForegroundColor Yellow
$pythonProc = Get-Process python -ErrorAction SilentlyContinue | Where-Object {
    $_.Path -like "*local-assistant\.venv*"
}

if ($pythonProc) {
    $pythonProc | Stop-Process -Force
    Write-Host "  ✓ Python runner killed (PID: $($pythonProc.Id))" -ForegroundColor Green
} else {
    Write-Host "  ✗ Python runner process not found" -ForegroundColor Red
    exit 1
}

# 4. Wait for watchdog to detect failure (30s timeout + 5s poll interval)
Write-Host ""
Write-Host "[4/5] Waiting for watchdog to detect failure (up to 35 seconds)..." -ForegroundColor Yellow
$maxWait = 40
$waited = 0

while ($waited -lt $maxWait) {
    Start-Sleep -Seconds 5
    $waited += 5
    Write-Host "  ... ${waited}s elapsed" -ForegroundColor Gray
    
    # Check if Python runner is back up
    try {
        $pyHealth = Invoke-RestMethod -Uri "http://127.0.0.1:8000/health" -TimeoutSec 2 -ErrorAction SilentlyContinue
        Write-Host "  ✓ Python runner restarted automatically!" -ForegroundColor Green
        break
    } catch {
        # Still down, continue waiting
    }
}

if ($waited -ge $maxWait) {
    Write-Host "  ✗ Python runner did not restart within ${maxWait}s" -ForegroundColor Red
    Write-Host "  Check orchestrator logs and data/logs/restarts.jsonl" -ForegroundColor Yellow
    exit 1
}

# 5. Check restart log
Write-Host ""
Write-Host "[5/5] Checking restart log..." -ForegroundColor Yellow
$restartLog = Join-Path $ProjectRoot "data\logs\restarts.jsonl"

if (Test-Path $restartLog) {
    $lastRestart = Get-Content $restartLog -Tail 1 | ConvertFrom-Json
    Write-Host "  ✓ Last restart: $($lastRestart.timestamp)" -ForegroundColor Green
    Write-Host "    Reason: $($lastRestart.reason)" -ForegroundColor Gray
    Write-Host "    Attempts: $($lastRestart.restartAttempts)" -ForegroundColor Gray
} else {
    Write-Host "  ⚠ Restart log not found at $restartLog" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "═══════════════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host "✓ CRASH RECOVERY TEST PASSED" -ForegroundColor Green
Write-Host "═══════════════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host ""
Write-Host "Summary:" -ForegroundColor White
Write-Host "  • Watchdog detected Python runner failure" -ForegroundColor Gray
Write-Host "  • Auto-restart executed successfully" -ForegroundColor Gray
Write-Host "  • System recovered within ${waited} seconds" -ForegroundColor Gray
Write-Host ""
Write-Host "Next steps:" -ForegroundColor White
Write-Host "  • Review logs: data\logs\restarts.jsonl" -ForegroundColor Gray
Write-Host "  • Test incomplete checkpoints: Invoke-RestMethod http://127.0.0.1:8000/checkpoints/incomplete" -ForegroundColor Gray
Write-Host ""
