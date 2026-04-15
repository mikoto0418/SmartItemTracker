@echo off
setlocal

set "CLIENT_PORT=3010"
set "SERVER_PORT=5010"

echo [1/2] Stopping app processes on ports %CLIENT_PORT% and %SERVER_PORT%...
for %%P in (%CLIENT_PORT% %SERVER_PORT%) do (
  for /f "tokens=5" %%I in ('netstat -ano ^| findstr /R /C:":%%P .*LISTENING"') do (
    taskkill /PID %%I /F >nul 2>&1
  )
)

echo [2/2] Stopping project containers...
docker stop tracker-postgres-alt tracker-redis tracker-minio >nul 2>&1

echo.
echo SmartItemTracker has been stopped.
