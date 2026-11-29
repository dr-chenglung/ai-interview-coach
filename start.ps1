# Start the AI interview coach: the interviewer agent, the web frontend and a
# public tunnel. Each one runs in its own window so you can read its log.
# Run .\stop.ps1 to stop them all and close the windows.
#
# The tunnel (Cloudflare quick tunnel, no account needed) gives a public
# https://xxxx.trycloudflare.com address, so students can practise from home.
# HTTPS is required: browsers only allow the microphone and camera on
# https:// pages or on localhost. The address changes on every start.
# The media itself goes through LiveKit Cloud, not through the tunnel.
#
#   start.bat          agent + frontend + public tunnel
#   start.bat -Local   agent + frontend only (http://localhost:3000)

param([switch]$Local)

$root      = $PSScriptRoot
$pidFile   = "$root\.run-pids.txt"
$tunnelLog = "$root\.tunnel.log"
$shell     = if (Get-Command pwsh -ErrorAction SilentlyContinue) { 'pwsh' } else { 'powershell' }

# Do not start twice: if the windows from the last start are still open, stop here.
if (Test-Path $pidFile) {
    $alive = Get-Content $pidFile | Where-Object { $_ -and (Get-Process -Id $_ -ErrorAction SilentlyContinue) }
    if ($alive) {
        Write-Host 'Already running. Run .\stop.ps1 first.'
        exit 1
    }
}

# Port 3000 is also used by the other LiveKit projects. If it is taken,
# Next.js would move to 3001 and the browser would open the other project.
if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) {
    Write-Host 'Port 3000 is already in use (another project may be running). Stop it first.'
    exit 1
}

$useTunnel = -not $Local
if ($useTunnel -and -not (Get-Command cloudflared -ErrorAction SilentlyContinue)) {
    Write-Host 'cloudflared is not installed, so there is no public address this time.'
    Write-Host 'Install it with: winget install Cloudflare.cloudflared'
    $useTunnel = $false
}

$pids = @()

# 1. Public tunnel first, so the frontend can be told its exact host name.
$publicUrl = $null
if ($useTunnel) {
    Remove-Item $tunnelLog -ErrorAction SilentlyContinue
    $tunnel = Start-Process $shell -PassThru -WorkingDirectory $root -ArgumentList @(
        '-NoExit', '-Command',
        "`$Host.UI.RawUI.WindowTitle = 'Interview Tunnel'; cloudflared tunnel --no-autoupdate --url http://localhost:3000 --logfile '$tunnelLog'"
    )
    $pids += $tunnel.Id
    Write-Host 'Waiting for the public address ...'
    for ($i = 0; $i -lt 30 -and -not $publicUrl; $i++) {
        if (Test-Path $tunnelLog) {
            $m = Select-String -Path $tunnelLog -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' |
                Select-Object -First 1
            if ($m) { $publicUrl = $m.Matches[0].Value }
        }
        if (-not $publicUrl) { Start-Sleep -Seconds 1 }
    }
    if (-not $publicUrl) {
        Write-Host 'Could not get a public address. Continuing on this machine only.'
    }
}

# 2. Interviewer agent (Python, uses agent/.venv through uv)
$agent = Start-Process $shell -PassThru -WorkingDirectory "$root\agent" -ArgumentList @(
    '-NoExit', '-Command',
    "`$Host.UI.RawUI.WindowTitle = 'Interview Agent'; uv run agent.py dev"
)
$pids += $agent.Id

# 3. Frontend (Next.js). Only this session's public host may load dev files.
$allowed = if ($publicUrl) { ([uri]$publicUrl).Host } else { '' }
$front = Start-Process $shell -PassThru -WorkingDirectory "$root\frontend" -ArgumentList @(
    '-NoExit', '-Command',
    "`$Host.UI.RawUI.WindowTitle = 'Interview Frontend'; `$env:ALLOWED_DEV_ORIGIN = '$allowed'; pnpm dev"
)
$pids += $front.Id

# Remember the windows so stop.ps1 can close them.
$pids | Set-Content $pidFile

# 4. Wait for the web server
Write-Host 'Waiting for http://localhost:3000 ...'
$ready = $false
for ($i = 0; $i -lt 60; $i++) {
    try {
        Invoke-WebRequest 'http://localhost:3000' -UseBasicParsing -TimeoutSec 2 | Out-Null
        $ready = $true
        break
    } catch {
        Start-Sleep -Seconds 2
    }
}
if (-not $ready) {
    Write-Host 'Frontend is not ready yet. Check the Interview Frontend window.'
    exit 1
}

if (-not $publicUrl) {
    Start-Process 'http://localhost:3000'
    Write-Host 'Opened http://localhost:3000'
    exit 0
}

# 5. A new public address can take a few seconds before it works.
for ($i = 0; $i -lt 20; $i++) {
    try {
        Invoke-WebRequest $publicUrl -UseBasicParsing -TimeoutSec 5 | Out-Null
        break
    } catch {
        Start-Sleep -Seconds 2
    }
}

Set-Clipboard -Value $publicUrl
Start-Process $publicUrl
Write-Host ''
Write-Host '============================================================'
Write-Host " Public address: $publicUrl"
Write-Host ' (copied to the clipboard; anyone with it can practise)'
Write-Host '============================================================'
Write-Host ''
Write-Host 'Run stop.bat to close everything and the public address.'
