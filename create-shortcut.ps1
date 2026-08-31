$WshShell = New-Object -ComObject WScript.Shell
$targetExe = (Resolve-Path "dist\Muhammad's Stopwatch-win32-arm64\Muhammad's Stopwatch.exe").Path
$workDir = (Resolve-Path "dist\Muhammad's Stopwatch-win32-arm64").Path

# Project Root Shortcut
$shortcut1 = $WshShell.CreateShortcut((Join-Path (Get-Location) "Muhammad's Stopwatch.lnk"))
$shortcut1.TargetPath = $targetExe
$shortcut1.WorkingDirectory = $workDir
$shortcut1.IconLocation = "$targetExe,0"
$shortcut1.Description = "Muhammad's Stopwatch Desktop App"
$shortcut1.Save()

# Desktop Shortcut
$desktop = [System.Environment]::GetFolderPath('Desktop')
$shortcut2 = $WshShell.CreateShortcut((Join-Path $desktop "Muhammad's Stopwatch.lnk"))
$shortcut2.TargetPath = $targetExe
$shortcut2.WorkingDirectory = $workDir
$shortcut2.IconLocation = "$targetExe,0"
$shortcut2.Description = "Muhammad's Stopwatch Desktop App"
$shortcut2.Save()

Write-Host "Shortcuts created successfully!"
