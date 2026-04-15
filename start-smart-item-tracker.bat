@echo off
setlocal

set "APP_ROOT=%~dp0"
set "CLIENT_PORT=3010"
set "SERVER_PORT=5010"

cd /d "%APP_ROOT%"

echo [1/3] Starting project containers...
docker start tracker-postgres-alt tracker-redis tracker-minio >nul 2>&1

echo [2/3] Starting backend on port %SERVER_PORT%...
start "SmartItemTracker Server" cmd /k "cd /d ""%APP_ROOT%server"" && set ""PORT=%SERVER_PORT%"" && set ""CORS_ORIGIN=http://localhost:%CLIENT_PORT%"" && npm run dev"

echo [3/3] Starting frontend on port %CLIENT_PORT%...
start "SmartItemTracker Client" cmd /k "cd /d ""%APP_ROOT%client"" && set ""VITE_API_BASE_URL=http://localhost:%SERVER_PORT%/api"" && npm run dev -- --host 0.0.0.0 --port %CLIENT_PORT%"

echo.
echo SmartItemTracker start commands were sent.
echo Frontend: http://localhost:%CLIENT_PORT%
echo Backend:  http://localhost:%SERVER_PORT%
echo Health:   http://localhost:%SERVER_PORT%/api/health
echo MinIO:    http://localhost:9001
echo.
echo Default admin: admin / admin123
echo Default user:  user / user123
echo.
echo To stop the project, run stop-smart-item-tracker.bat
