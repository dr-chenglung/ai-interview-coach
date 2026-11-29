# Stop the agent, frontend and public tunnel started by start.ps1,
# and close their windows.
# taskkill /T ends each window together with everything it started
# (uv, python, node), so no program is left running in the background.

$root    = $PSScriptRoot
$pidFile = "$root\.run-pids.txt"

if (Test-Path $pidFile) {
    foreach ($id in Get-Content $pidFile) {
        if (-not $id) { continue }
        if (Get-Process -Id $id -ErrorAction SilentlyContinue) {
            taskkill /PID $id /T /F | Out-Null
            Write-Host "Stopped window $id"
        } else {
            Write-Host "Window $id was already closed"
        }
    }
} else {
    Write-Host 'No .run-pids.txt found. Checking for leftover processes only.'
}

# Safety net: end a leftover server on port 3000, but only if it belongs to
# THIS project (other LiveKit projects use the same port).
$left = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
foreach ($c in $left) {
    $cmd = (Get-CimInstance Win32_Process -Filter "ProcessId=$($c.OwningProcess)").CommandLine
    if ($cmd -and $cmd.Contains($root)) {
        taskkill /PID $c.OwningProcess /T /F | Out-Null
        Write-Host "Stopped leftover process on port 3000 ($($c.OwningProcess))"
    }
}

Remove-Item $pidFile -ErrorAction SilentlyContinue
Write-Host 'Done.'
