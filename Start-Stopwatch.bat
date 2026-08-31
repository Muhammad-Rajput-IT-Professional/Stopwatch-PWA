@echo off
if exist "dist\installers\win-arm64-unpacked\Muhammad's Stopwatch.exe" (
    start "" "dist\installers\win-arm64-unpacked\Muhammad's Stopwatch.exe"
) else if exist "dist\Muhammad's Stopwatch-win32-arm64\Muhammad's Stopwatch.exe" (
    start "" "dist\Muhammad's Stopwatch-win32-arm64\Muhammad's Stopwatch.exe"
) else (
    start "" npx electron .
)
