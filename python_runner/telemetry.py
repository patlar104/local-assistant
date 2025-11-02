import os
import psutil
import time
from datetime import datetime
from pathlib import Path
from typing import Dict, Any

TELEMETRY_ENABLED = os.getenv("TELEMETRY_ENABLED", "true").lower() == "true"
LOG_DIR = Path(os.getenv("DATA_DIR", "data")) / "logs"
LOG_DIR.mkdir(parents=True, exist_ok=True)

class SystemMonitor:
    def __init__(self):
        self.process = psutil.Process()
        self.start_time = time.time()
        
    def get_snapshot(self) -> Dict[str, Any]:
        """Capture current system metrics."""
        if not TELEMETRY_ENABLED:
            return {}
            
        try:
            cpu_percent = self.process.cpu_percent(interval=0.1)
            mem_info = self.process.memory_info()
            mem_mb = mem_info.rss / 1024 / 1024
            
            # System-wide metrics
            sys_cpu = psutil.cpu_percent(interval=0.1)
            sys_mem = psutil.virtual_memory()
            
            return {
                "timestamp": datetime.now().isoformat(),
                "uptime_seconds": time.time() - self.start_time,
                "process": {
                    "cpu_percent": round(cpu_percent, 2),
                    "memory_mb": round(mem_mb, 2),
                    "threads": self.process.num_threads()
                },
                "system": {
                    "cpu_percent": round(sys_cpu, 2),
                    "memory_percent": round(sys_mem.percent, 2),
                    "memory_available_mb": round(sys_mem.available / 1024 / 1024, 2)
                }
            }
        except Exception as e:
            return {"error": str(e)}
    
    def check_health(self) -> Dict[str, Any]:
        """Health check with resource warnings."""
        snapshot = self.get_snapshot()
        warnings = []
        
        if snapshot.get("process", {}).get("memory_mb", 0) > 2048:
            warnings.append("High memory usage (>2GB)")
        if snapshot.get("system", {}).get("cpu_percent", 0) > 90:
            warnings.append("System CPU critical (>90%)")
        if snapshot.get("system", {}).get("memory_percent", 0) > 90:
            warnings.append("System RAM critical (>90%)")
            
        return {
            "status": "warning" if warnings else "healthy",
            "warnings": warnings,
            "metrics": snapshot
        }

monitor = SystemMonitor()
