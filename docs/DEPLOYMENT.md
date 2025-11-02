# Deployment Guide

## Overview

This guide covers running Local Assistant as persistent background services on Windows. While the quick-start instructions are great for development, production deployments benefit from:

- **Auto-start on boot** - Services restart automatically after system reboot
- **Crash recovery** - Built-in watchdog restarts Python runner on failure
- **Background operation** - No need to keep terminal windows open
- **Centralized logging** - All output directed to persistent log files

---

## Prerequisites

- Windows 11 (tested)
- Administrator access (required for service installation)
- Completed initial setup from main README
- **NSSM (Non-Sucking Service Manager)** for service management

---

## Installing NSSM

### Option 1: Chocolatey (Recommended)

```powershell
# Install Chocolatey if not already installed
# See: https://chocolatey.org/install

# Install NSSM
choco install nssm -y
```

### Option 2: Manual Installation

1. Download from: <https://nssm.cc/download>
2. Extract `nssm.exe` to a permanent location (e.g., `C:\Program Files\nssm\`)
3. Add to PATH or use full path in commands below

### Verify Installation

```powershell
nssm --version
# Should output: NSSM 2.24 or similar
```

---

## Service Configuration

### Step 1: Prepare Environment

Create a centralized configuration file that both services will use:

**File:** `C:\local-assistant\.env` (example production config)

```env
# Service ports
ORCH_PORT=3030
PY_PORT=8000

# Model configuration (choose one)
# Option A: LM Studio
LM_STUDIO_URL=http://127.0.0.1:1234/v1
LM_STUDIO_DEBUG=false
LM_STUDIO_WEB_SEARCH=false
MAX_OUTPUT_TOKENS=512
THREAD_LIMIT=2

# Option B: llama.cpp
# MODEL_PATH=C:\models\mistral-7b-instruct-v0.2.Q4_K_M.gguf
# GPU_LAYERS=35
# CONTEXT_WINDOW=2048
# CPU_THREADS=4

# Memory encryption (IMPORTANT: backup this passphrase!)
ENC_KEY=your-secure-passphrase-here

# Performance tuning
MAX_CONCURRENT_REQUESTS=3
MAX_CONTEXT_TOKENS=2048

# Data directory (absolute path required for service)
DATA_DIR=C:\local-assistant\data
```

**Security Note:** The `.env` file contains sensitive data. Set appropriate permissions:

```powershell
# Restrict to Administrators and SYSTEM
icacls C:\local-assistant\.env /inheritance:r
icacls C:\local-assistant\.env /grant:r "BUILTIN\Administrators:(F)"
icacls C:\local-assistant\.env /grant:r "NT AUTHORITY\SYSTEM:(F)"
```

---

## Installing Services

### Service 1: Python Model Runner

```powershell
# Run as Administrator
$projectRoot = "C:\local-assistant"
$pythonExe = "$projectRoot\.venv\Scripts\python.exe"
$appScript = "$projectRoot\python_runner\app.py"

# Install service
nssm install LocalAssistant-Python $pythonExe $appScript

# Configure environment
nssm set LocalAssistant-Python AppEnvironmentExtra "PY_PORT=8000"
nssm set LocalAssistant-Python AppEnvironmentExtra "DATA_DIR=$projectRoot\data"

# Set working directory
nssm set LocalAssistant-Python AppDirectory $projectRoot

# Configure logging
nssm set LocalAssistant-Python AppStdout "$projectRoot\data\logs\python-stdout.log"
nssm set LocalAssistant-Python AppStderr "$projectRoot\data\logs\python-stderr.log"

# Service description
nssm set LocalAssistant-Python DisplayName "Local Assistant - Python Runner"
nssm set LocalAssistant-Python Description "FastAPI model inference backend for Local Assistant"

# Start mode
nssm set LocalAssistant-Python Start SERVICE_AUTO_START

# Start the service
nssm start LocalAssistant-Python
```

### Service 2: Node.js Orchestrator

**Important:** The orchestrator depends on the Python runner, so configure a delayed start:

```powershell
# Run as Administrator
$projectRoot = "C:\local-assistant"
$nodeExe = "C:\Program Files\nodejs\node.exe"  # Adjust path if needed
$orchScript = "$projectRoot\orchestrator\index.js"

# Install service
nssm install LocalAssistant-Orchestrator $nodeExe $orchScript

# Configure environment
nssm set LocalAssistant-Orchestrator AppEnvironmentExtra "ORCH_PORT=3030"
nssm set LocalAssistant-Orchestrator AppEnvironmentExtra "PY_PORT=8000"

# Set working directory
nssm set LocalAssistant-Orchestrator AppDirectory $projectRoot

# Configure logging
nssm set LocalAssistant-Orchestrator AppStdout "$projectRoot\data\logs\orchestrator-stdout.log"
nssm set LocalAssistant-Orchestrator AppStderr "$projectRoot\data\logs\orchestrator-stderr.log"

# Service description
nssm set LocalAssistant-Orchestrator DisplayName "Local Assistant - Orchestrator"
nssm set LocalAssistant-Orchestrator Description "Express server and tool execution orchestrator"

# Delayed start (wait 10 seconds for Python runner)
nssm set LocalAssistant-Orchestrator Start SERVICE_AUTO_START
nssm set LocalAssistant-Orchestrator AppStartDelayMS 10000

# Dependency on Python service
nssm set LocalAssistant-Orchestrator DependOnService LocalAssistant-Python

# Start the service
nssm start LocalAssistant-Orchestrator
```

---

## Service Management

### Check Service Status

```powershell
# Both services
Get-Service LocalAssistant-*

# Detailed view
Get-Service LocalAssistant-Python | Format-List
```

### Start/Stop/Restart

```powershell
# Stop both services
Stop-Service LocalAssistant-Orchestrator
Stop-Service LocalAssistant-Python

# Start both services (start Python first)
Start-Service LocalAssistant-Python
Start-Sleep -Seconds 5
Start-Service LocalAssistant-Orchestrator

# Restart (useful after config changes)
Restart-Service LocalAssistant-Python
Start-Sleep -Seconds 5
Restart-Service LocalAssistant-Orchestrator
```

### Using NSSM GUI

```powershell
# Open service configuration GUI
nssm edit LocalAssistant-Python
nssm edit LocalAssistant-Orchestrator
```

### View Logs

```powershell
# Tail logs in real-time
Get-Content C:\local-assistant\data\logs\python-stdout.log -Wait -Tail 20
Get-Content C:\local-assistant\data\logs\orchestrator-stdout.log -Wait -Tail 20

# Check for errors
Get-Content C:\local-assistant\data\logs\python-stderr.log -Tail 50
Get-Content C:\local-assistant\data\logs\orchestrator-stderr.log -Tail 50
```

---

## Data Persistence & Backup

### Critical Directories

```
data/
├── logs/
│   ├── intent.jsonl           # Tool call audit log
│   ├── restarts.jsonl         # Watchdog restart history
│   ├── python-stdout.log      # Python service output
│   ├── python-stderr.log      # Python service errors
│   ├── orchestrator-stdout.log
│   └── orchestrator-stderr.log
├── checkpoints/
│   └── state.db              # Request recovery checkpoints
└── memory.db                 # Encrypted conversation memory
```

### Backup Strategy

**Daily automated backup:**

```powershell
# File: scripts/backup-data.ps1
$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$source = "C:\local-assistant\data"
$destination = "C:\Backups\local-assistant\$timestamp"

# Stop services for consistent backup
Stop-Service LocalAssistant-Orchestrator
Stop-Service LocalAssistant-Python

# Copy data directory
Copy-Item -Path $source -Destination $destination -Recurse

# Restart services
Start-Service LocalAssistant-Python
Start-Sleep -Seconds 5
Start-Service LocalAssistant-Orchestrator

Write-Host "Backup completed: $destination"
```

**Schedule with Task Scheduler:**

```powershell
# Run as Administrator
$action = New-ScheduledTaskAction -Execute "powershell.exe" `
  -Argument "-File C:\local-assistant\scripts\backup-data.ps1"

$trigger = New-ScheduledTaskTrigger -Daily -At "2:00AM"

$principal = New-ScheduledTaskPrincipal -UserId "SYSTEM" -RunLevel Highest

Register-ScheduledTask -TaskName "LocalAssistant-Backup" `
  -Action $action -Trigger $trigger -Principal $principal `
  -Description "Daily backup of Local Assistant data"
```

### Restore from Backup

```powershell
# Stop services
Stop-Service LocalAssistant-Orchestrator
Stop-Service LocalAssistant-Python

# Restore data directory
$backupPath = "C:\Backups\local-assistant\20251102-020000"
Remove-Item "C:\local-assistant\data" -Recurse -Force
Copy-Item -Path $backupPath -Destination "C:\local-assistant\data" -Recurse

# Restart services
Start-Service LocalAssistant-Python
Start-Sleep -Seconds 5
Start-Service LocalAssistant-Orchestrator
```

---

## Security Hardening

### 1. File Permissions

Restrict access to sensitive files:

```powershell
# .env file (already covered above)
icacls C:\local-assistant\.env /inheritance:r
icacls C:\local-assistant\.env /grant:r "BUILTIN\Administrators:(F)"

# Memory database
icacls C:\local-assistant\data\memory.db /inheritance:r
icacls C:\local-assistant\data\memory.db /grant:r "BUILTIN\Administrators:(F)"
icacls C:\local-assistant\data\memory.db /grant:r "NT AUTHORITY\SYSTEM:(F)"

# Backup directory
icacls C:\Backups\local-assistant /inheritance:r
icacls C:\Backups\local-assistant /grant:r "BUILTIN\Administrators:(F)"
```

### 2. Network Isolation

Services bind to `127.0.0.1` by default (localhost only). To enforce:

```powershell
# Verify listening ports
netstat -ano | findstr "3030 8000"

# Expected output (127.0.0.1 only):
# TCP    127.0.0.1:3030    0.0.0.0:0    LISTENING    1234
# TCP    127.0.0.1:8000    0.0.0.0:0    LISTENING    5678
```

**Never** configure services to listen on `0.0.0.0` unless behind a firewall with authentication.

### 3. Plugin Security

Audit enabled plugins in `orchestrator/plugins/index.js`:

```javascript
// Ensure dangerous plugins are disabled
register('shell', require('./adapters/shell'), false);  // DISABLED

// Review intent logs regularly
Get-Content C:\local-assistant\data\logs\intent.jsonl | ConvertFrom-Json | Where-Object { $_.tool -eq 'shell' }
```

---

## Monitoring & Maintenance

### Health Checks

Create a monitoring script:

**File:** `scripts/health-check.ps1`

```powershell
$orchHealth = Invoke-RestMethod -Uri "http://127.0.0.1:3030/health" -TimeoutSec 5
$pyHealth = Invoke-RestMethod -Uri "http://127.0.0.1:8000/health/beat" -TimeoutSec 5

if ($orchHealth.status -ne "ok" -or $pyHealth.status -ne "ok") {
    Write-Error "Health check failed!"
    # Send alert (email, Slack, etc.)
    exit 1
}

Write-Host "All services healthy"
exit 0
```

**Schedule every 5 minutes:**

```powershell
$action = New-ScheduledTaskAction -Execute "powershell.exe" `
  -Argument "-File C:\local-assistant\scripts\health-check.ps1"

$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 5)

Register-ScheduledTask -TaskName "LocalAssistant-HealthCheck" `
  -Action $action -Trigger $trigger -Description "Monitor Local Assistant health"
```

### Log Rotation

Prevent logs from growing indefinitely:

**File:** `scripts/rotate-logs.ps1`

```powershell
$logDir = "C:\local-assistant\data\logs"
$maxSizeMB = 100

Get-ChildItem $logDir -Filter *.log | ForEach-Object {
    if ($_.Length -gt ($maxSizeMB * 1MB)) {
        $archive = "$($_.FullName).$((Get-Date).ToString('yyyyMMdd-HHmmss')).old"
        Move-Item $_.FullName $archive
        Write-Host "Rotated: $($_.Name)"
        
        # Restart service to create new log
        $serviceName = if ($_.Name -like "*python*") { "LocalAssistant-Python" } else { "LocalAssistant-Orchestrator" }
        Restart-Service $serviceName
    }
}
```

---

## Uninstalling Services

```powershell
# Run as Administrator

# Stop services
Stop-Service LocalAssistant-Orchestrator
Stop-Service LocalAssistant-Python

# Remove services
nssm remove LocalAssistant-Orchestrator confirm
nssm remove LocalAssistant-Python confirm

# Optionally delete data directory
# Remove-Item C:\local-assistant\data -Recurse -Force
```

---

## Troubleshooting Production Issues

### Service Won't Start

```powershell
# Check Windows Event Viewer
Get-EventLog -LogName System -Source "Service Control Manager" -Newest 20 | Where-Object { $_.Message -like "*LocalAssistant*" }

# Check NSSM logs
nssm status LocalAssistant-Python
nssm status LocalAssistant-Orchestrator

# Verify Python virtual environment
Test-Path C:\local-assistant\.venv\Scripts\python.exe

# Verify Node.js installation
node --version
```

### High Memory Usage

```powershell
# Check process memory
Get-Process | Where-Object { $_.ProcessName -like "*python*" -or $_.ProcessName -like "*node*" } | Select-Object ProcessName, WS

# Reduce context window in .env
# MAX_CONTEXT_TOKENS=1024
# MAX_OUTPUT_TOKENS=256

# Restart services after config change
Restart-Service LocalAssistant-Python
Restart-Service LocalAssistant-Orchestrator
```

### Watchdog Keeps Restarting Python

```powershell
# Check restart log
Get-Content C:\local-assistant\data\logs\restarts.jsonl | ConvertFrom-Json | Select-Object -Last 10

# Common causes:
# 1. LM Studio not running (if using LM Studio backend)
# 2. Model file missing (if using llama.cpp)
# 3. CUDA/GPU errors

# Check Python logs for root cause
Get-Content C:\local-assistant\data\logs\python-stderr.log -Tail 50
```

---

## See Also

- [Debugging Guide](./DEBUGGING.md) - Detailed troubleshooting steps
- [Model Configuration](./MODEL_CONFIGURATION.md) - Optimizing inference performance
- [Plugin Development](./PLUGIN_DEVELOPMENT.md) - Extending functionality
- NSSM documentation: <https://nssm.cc/usage>
- Windows Services: `services.msc` (GUI management)
