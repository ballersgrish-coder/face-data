$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
Set-Location -LiteralPath $root

function Find-Chrome {
    $cmd = Get-Command chrome.exe -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    $candidates = @(
        (Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'),
        (Join-Path ${env:ProgramFiles(x86)} 'Google\Chrome\Application\chrome.exe'),
        (Join-Path $env:LOCALAPPDATA 'Google\Chrome\Application\chrome.exe')
    )
    foreach ($candidate in $candidates) { if ($candidate -and (Test-Path -LiteralPath $candidate)) { return $candidate } }
    return $null
}

function Open-Chrome([string]$url) {
    $chrome = Find-Chrome
    if ($chrome) { Start-Process -FilePath $chrome -ArgumentList $url; Write-Host "Opened $url in Google Chrome." -ForegroundColor Green }
    else { Write-Host "Google Chrome was not found. Open this URL in Chrome: $url" -ForegroundColor Yellow }
}

function Test-Api {
    try { return (Invoke-RestMethod -Uri 'http://127.0.0.1:3001/api/health' -TimeoutSec 2).status -eq 'ok' }
    catch { return $false }
}

function Find-ViteUrl {
    foreach ($port in 5173..5200) {
        try {
            $null = Invoke-WebRequest -Uri "http://127.0.0.1:$port/@vite/client" -TimeoutSec 1 -UseBasicParsing
            return "http://127.0.0.1:$port/"
        } catch { }
    }
    return $null
}

Write-Host 'Starting the Student Profile Recognition website...' -ForegroundColor Cyan
$npm = Get-Command npm.cmd -ErrorAction SilentlyContinue
if (-not $npm) {
    Write-Host 'ERROR: npm was not found. Install Node.js 18 or later, then double-click this file again.' -ForegroundColor Red
    return
}
if (-not (Test-Path -LiteralPath (Join-Path $root 'node_modules\vite\bin\vite.js'))) {
    Write-Host 'ERROR: Project dependencies are missing. In this folder, run: npm install' -ForegroundColor Red
    Write-Host 'Then double-click START WEBSITE.bat again.' -ForegroundColor Yellow
    return
}

if (-not (Test-Api)) {
    Write-Host 'Starting the API and database server in a second terminal...' -ForegroundColor Cyan
    $backendCommand = "cd /d `"$root`" && `"$($npm.Source)`" run server"
    Start-Process -FilePath $env:ComSpec -ArgumentList @('/k', $backendCommand) -WorkingDirectory $root | Out-Null
    $apiReady = $false
    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Seconds 1
        if (Test-Api) { $apiReady = $true; break }
    }
    if (-not $apiReady) { Write-Host 'ERROR: The API did not become ready. Check the API terminal for details.' -ForegroundColor Red; return }
} else {
    Write-Host 'An API server is already running; reusing it.' -ForegroundColor Green
}

$url = Find-ViteUrl
if ($url) {
    Write-Host "A Vite website is already running at $url; reusing it." -ForegroundColor Green
    Open-Chrome $url
    Write-Host 'This launcher window will remain open. Close it when you are done.' -ForegroundColor DarkGray
    return
}

$log = Join-Path $env:TEMP ("face-data-vite-{0}.log" -f $PID)
$err = Join-Path $env:TEMP ("face-data-vite-{0}.err" -f $PID)
Remove-Item -LiteralPath $log,$err -Force -ErrorAction SilentlyContinue
Write-Host 'Starting Vite. Waiting for its ready URL...' -ForegroundColor Cyan
$frontend = Start-Process -FilePath $npm.Source -ArgumentList @('run','dev','--','--host','127.0.0.1') -WorkingDirectory $root -PassThru -RedirectStandardOutput $log -RedirectStandardError $err
$shownOut = 0
$shownErr = 0
$url = $null
for ($i = 0; $i -lt 90; $i++) {
    Start-Sleep -Milliseconds 1000
    foreach ($pair in @(@($log, [ref]$shownOut), @($err, [ref]$shownErr))) {
        $file = $pair[0]
        $cursor = $pair[1]
        if (Test-Path -LiteralPath $file) {
            $lines = @(Get-Content -LiteralPath $file -ErrorAction SilentlyContinue)
            while ($cursor.Value -lt $lines.Count) { Write-Host $lines[$cursor.Value]; $cursor.Value++ }
            $match = [regex]::Match(($lines -join "`n"), 'http://(?:localhost|127\.0\.0\.1):\d+/?')
            if ($match.Success -and -not $url) { $url = $match.Value.TrimEnd('/') + '/' }
        }
    }
    if ($url) { break }
    if ($frontend.HasExited) { break }
}

if ($url) {
    Open-Chrome $url
    Write-Host 'Live Vite output follows. This window stays open while the server runs.' -ForegroundColor DarkGray
    while (-not $frontend.HasExited) {
        Start-Sleep -Milliseconds 500
        foreach ($entry in @(@($log, [ref]$shownOut), @($err, [ref]$shownErr))) {
            $file = $entry[0]
            $cursor = $entry[1]
            if (Test-Path -LiteralPath $file) {
                $lines = @(Get-Content -LiteralPath $file -ErrorAction SilentlyContinue)
                while ($cursor.Value -lt $lines.Count) { Write-Host $lines[$cursor.Value]; $cursor.Value++ }
            }
        }
    }
    Write-Host 'Vite has stopped.' -ForegroundColor Yellow
} else {
    Write-Host 'ERROR: Vite did not report a ready URL. Review the output above for errors.' -ForegroundColor Red
    if (Test-Path -LiteralPath $err) { Get-Content -LiteralPath $err | Write-Host }
    if (-not $frontend.HasExited) { Write-Host 'The Vite process is still running; check the log files in %TEMP%.' -ForegroundColor Yellow }
}
Write-Host 'This launcher window will remain open. Close it when you are done.' -ForegroundColor DarkGray
