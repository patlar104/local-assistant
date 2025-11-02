# Check GPU usage in LM Studio
# Queries LM Studio API and displays model configuration

$ErrorActionPreference = "Continue"

Write-Host "════════════════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host "  LM Studio GPU Configuration Check" -ForegroundColor White
Write-Host "════════════════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host ""

# Check if LM Studio is running
try {
    $models = Invoke-RestMethod -Uri "http://127.0.0.1:1234/v1/models" -TimeoutSec 3
    Write-Host "✓ LM Studio is running on port 1234" -ForegroundColor Green
    Write-Host ""
    
    Write-Host "Loaded models:" -ForegroundColor Yellow
    foreach ($model in $models.data) {
        Write-Host "  • $($model.id)" -ForegroundColor White
    }
    Write-Host ""
    
} catch {
    Write-Host "✗ Cannot connect to LM Studio on port 1234" -ForegroundColor Red
    Write-Host "  Make sure LM Studio is running with a model loaded" -ForegroundColor Yellow
    exit 1
}

Write-Host "To check GPU usage in LM Studio:" -ForegroundColor White
Write-Host "  1. Open LM Studio application" -ForegroundColor Gray
Write-Host "  2. Look at the bottom status bar" -ForegroundColor Gray
Write-Host "  3. Check for GPU indicator (e.g., 'GPU: NVIDIA RTX...')" -ForegroundColor Gray
Write-Host "  4. Go to Settings > Hardware to configure GPU layers" -ForegroundColor Gray
Write-Host ""

Write-Host "Alternative: Check GPU usage via Task Manager" -ForegroundColor White
Write-Host "  • Press Ctrl+Shift+Esc" -ForegroundColor Gray
Write-Host "  • Go to Performance tab" -ForegroundColor Gray
Write-Host "  • Look for GPU usage when generating responses" -ForegroundColor Gray
Write-Host ""

# Try to detect NVIDIA GPU
$gpu = Get-CimInstance -ClassName Win32_VideoController | Where-Object { $_.Name -like "*NVIDIA*" -or $_.Name -like "*AMD*" -or $_.Name -like "*Intel*Arc*" }

if ($gpu) {
    Write-Host "Detected GPU(s):" -ForegroundColor Yellow
    foreach ($card in $gpu) {
        Write-Host "  • $($card.Name)" -ForegroundColor White
        Write-Host "    VRAM: $([Math]::Round($card.AdapterRAM / 1GB, 2)) GB" -ForegroundColor Gray
    }
    Write-Host ""
    
    if ($gpu.Name -like "*NVIDIA*") {
        Write-Host "NVIDIA GPU detected. To check real-time usage:" -ForegroundColor White
        Write-Host "  Run: nvidia-smi" -ForegroundColor Cyan
        Write-Host ""
        
        # Try to run nvidia-smi
        try {
            $nvidiaSmi = & nvidia-smi --query-gpu=name,utilization.gpu,memory.used,memory.total --format=csv,noheader 2>$null
            if ($nvidiaSmi) {
                Write-Host "Current GPU status:" -ForegroundColor Yellow
                Write-Host "  $nvidiaSmi" -ForegroundColor White
            }
        } catch {
            Write-Host "  nvidia-smi not found in PATH" -ForegroundColor Gray
            Write-Host "  Install NVIDIA drivers to enable GPU monitoring" -ForegroundColor Gray
        }
    }
} else {
    Write-Host "⚠ No dedicated GPU detected" -ForegroundColor Yellow
    Write-Host "  CPU-only mode (slower inference)" -ForegroundColor Gray
}

Write-Host ""
Write-Host "════════════════════════════════════════════════════════════" -ForegroundColor Cyan
