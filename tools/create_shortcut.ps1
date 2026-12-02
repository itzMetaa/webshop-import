# Creates "Webshop import.lnk" (with the app icon) pointing to start.bat.
# Usage:  powershell -ExecutionPolicy Bypass -File tools\create_shortcut.ps1 [-Desktop]
param([switch]$Desktop)

$root = Split-Path -Parent $PSScriptRoot
$dest = if ($Desktop) { [Environment]::GetFolderPath('Desktop') } else { $root }
$lnk = Join-Path $dest 'Webshop import.lnk'

$sh = New-Object -ComObject WScript.Shell
$s = $sh.CreateShortcut($lnk)
$s.TargetPath = Join-Path $root 'start.bat'
$s.WorkingDirectory = $root
$s.IconLocation = (Join-Path $root 'assets\icon.ico') + ',0'
$s.Description = 'Webshop import - beszallitoi arlista atalakito'
$s.WindowStyle = 7   # minimized console; the browser comes to the front
$s.Save()
Write-Output "Shortcut created: $lnk"
