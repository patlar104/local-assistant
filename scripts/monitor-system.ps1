# Monitor system performance metrics for post-crash correlation
# Run in background: .\scripts\monitor-system.ps1
# Output: data/logs/system-metrics.jsonl

$ErrorActionPreference = "Continue"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$LogFile = Join-Path $ProjectRoot "data\logs\system-metrics.jsonl"
$IntervalSeconds = 10

Write-Host "[monitor-system] Logging to $LogFile every ${IntervalSeconds}s (Ctrl+C to stop)"

while ($true) {
    $timestamp = Get-Date -Format "o"
    
    # CPU usage
    $cpuCounter = Get-Counter '\Processor(_Total)\% Processor Time' -ErrorAction SilentlyContinue
    $cpuPercent = if ($cpuCounter) { [math]::Round($cpuCounter.CounterSamples.CookedValue, 2) } else { -1 }
    
    # Memory usage
    $os = Get-CimInstance Win32_OperatingSystem
    $memTotal = [math]::Round($os.TotalVisibleMemorySize / 1MB, 2)
    $memFree = [math]::Round($os.FreePhysicalMemory / 1MB, 2)
    $memUsedPercent = [math]::Round((1 - $memFree / $memTotal) * 100, 2)
    
    # Disk I/O (optional, can be slow)
    # $diskCounter = Get-Counter '\PhysicalDisk(_Total)\Disk Bytes/sec' -ErrorAction SilentlyContinue
    
    $entry = @{
        timestamp = $timestamp
        cpu_percent = $cpuPercent
        memory_total_gb = $memTotal
        memory_used_percent = $memUsedPercent
        memory_free_gb = $memFree
    } | ConvertTo-Json -Compress
    
    Add-Content -Path $LogFile -Value $entry -Encoding UTF8
    
    Start-Sleep -Seconds $IntervalSeconds
}
