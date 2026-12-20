@echo off
setlocal
set "NODE_HOME=C:\Users\hp\tools\node-v26.15.1-win-x64"
set "PATH=%NODE_HOME%;%PATH%"
cd /d "%~dp0"

echo Starting Transport Assistant (Vite dev server)...
echo Open http://localhost:5173/ in your browser if it does not open automatically.
echo Press Ctrl+C to stop the server.
echo.

call npm.cmd run dev
if errorlevel 1 (
  echo.
  echo The app stopped with an error. See the messages above.
  pause
)

endlocal
