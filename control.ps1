param([ValidateSet('Start','Stop','Run','Update','CheckStopped')] [string]$Action = 'Start')
$ErrorActionPreference = 'Stop'
$server = Join-Path $PSScriptRoot 'server'
$bin = Join-Path $server 'bin64'
$exe = Join-Path $bin 'dontstarve_dedicated_server_nullrenderer_x64.exe'
$configDir = Split-Path -Parent $PSScriptRoot
$klei = Split-Path -Parent $configDir
$cluster = Join-Path $configDir 'Cluster_1'
$stopFile = Join-Path $PSScriptRoot 'stop.request'
$log = Join-Path $PSScriptRoot 'control.log'
$lock = Join-Path $PSScriptRoot 'control.lock'
$request = Join-Path $PSScriptRoot 'panel.request'
$restoreLock = Join-Path $PSScriptRoot 'restore.pending'

function Send-PanelCommand {
    if (![IO.File]::Exists($request)) { return }
    $line = [IO.File]::ReadAllText($request)
    [IO.File]::Delete($request)
    if ($line -cnotmatch '^(pause|resume|snapshot) ([a-f0-9]{24}) (\d+)$') { return }
    $operation = $Matches[1]
    $tag = $Matches[2]
    if ([long]$Matches[3] -lt [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()) { return }
    # The browser can only request these fixed operations.
    $command = switch ($operation) {
        'pause' { 'TheSim:SetTimeScale(0)' }
        'resume' { 'TheSim:SetTimeScale(1)' }
        'snapshot' { 'ShardGameIndex:SaveCurrent()' }
    }
    $command += ' print("DST_PANEL_' + $tag + '",TheSim:GetTimeScale(),GetTime(),TheNet:GetCurrentSnapshot())'
    foreach ($process in $master,$caves) {
        $process.StandardInput.WriteLine($command)
        $process.StandardInput.Flush()
    }
}

function Get-ShardProcesses {
    Get-Process -Name 'dontstarve_dedicated_server_nullrenderer_x64' -ErrorAction SilentlyContinue |
        Where-Object { $_.Path -eq $exe }
}

function Start-Shard([string]$name) {
    $info = New-Object System.Diagnostics.ProcessStartInfo
    $info.FileName = $exe
    $info.WorkingDirectory = $bin
    $info.Arguments = "-persistent_storage_root ""$klei"" -conf_dir DoNotStarveTogether -cluster Cluster_1 -shard $name -console"
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.RedirectStandardInput = $true
    [Diagnostics.Process]::Start($info)
}

function Stop-Shard($process) {
    if ($process -and !$process.HasExited) {
        $process.StandardInput.WriteLine('TheSim:SetTimeScale(1) c_shutdown(true)')
        $process.StandardInput.Flush()
        if (!$process.WaitForExit(60000)) {
            throw "Save and shutdown timed out for PID $($process.Id)."
        }
    }
}

if ($Action -eq 'Stop') {
    if (!(Get-ShardProcesses)) { Write-Host 'Server already stopped.'; return }
    New-Item -Path $stopFile -ItemType File -Force | Out-Null
    Write-Host 'Saving and shutting down...'
    for ($i = 0; $i -lt 130; $i++) {
        if (!(Get-ShardProcesses)) { Write-Host 'Server stopped.'; return }
        Start-Sleep -Seconds 1
    }
    throw 'Shutdown pending. Check control.log and shard logs.'
}

if (Test-Path $restoreLock) { throw 'A world restore is pending. Open the panel to recover.' }
if (Get-ShardProcesses) { throw 'Server is running. Stop it first.' }
if ($Action -eq 'CheckStopped') {
    $check = [IO.File]::Open($lock, 'OpenOrCreate', 'ReadWrite', 'None')
    $check.Dispose()
    return
}
if ($Action -eq 'Start') {
    $worker = Start-Process -FilePath "$PSHOME\powershell.exe" -WindowStyle Hidden -PassThru -WorkingDirectory $PSScriptRoot -ArgumentList "-NoProfile -ExecutionPolicy RemoteSigned -File ""$PSCommandPath"" Run"
    Start-Sleep -Seconds 5
    if ($worker.HasExited -or @(Get-ShardProcesses).Count -ne 2) {
        throw 'Startup failed. Check control.log and the two server_log.txt files.'
    }
    Write-Host 'Master and Caves started. Allow time for world generation and authentication.'
    return
}

$handle = [IO.File]::Open($lock, 'OpenOrCreate', 'ReadWrite', 'None')
try {
    if ($Action -eq 'Update') {
        . "$PSScriptRoot\sources.ps1"
        if ((Get-DstSourceMode $PSScriptRoot) -eq 'Local') {
            Copy-DstServer (Find-DstServer) $server
            & "$PSScriptRoot\mods.ps1"
            Write-Host '已从本机 Steam 库同步专服文件和模组。'
            return
        }
        $setup = Join-Path $server 'mods\dedicated_server_mods_setup.lua'
        $previous = if (Test-Path $setup) { [IO.File]::ReadAllBytes($setup) }
        try {
            & "$PSScriptRoot\steamcmd\steamcmd.exe" +force_install_dir $server +login anonymous +app_update 343050 validate +quit
            if ($LASTEXITCODE -ne 0) { throw "SteamCMD exit code $LASTEXITCODE" }
        } finally {
            if ($null -ne $previous) { [IO.File]::WriteAllBytes($setup,$previous) }
        }
        return
    }
    if (!(Test-Path $exe)) { throw 'Run the Steam update first.' }
    if (!(Get-Item "$cluster\cluster_token.txt").Length) { throw 'Klei token missing.' }
    if (Test-Path $stopFile) { Remove-Item -LiteralPath $stopFile }
    if ([IO.File]::Exists($request)) { [IO.File]::Delete($request) }
    $master = Start-Shard Master
    $caves = Start-Shard Caves
    Add-Content $log "$(Get-Date -Format s) Master $($master.Id), Caves $($caves.Id)"
    while (!$master.HasExited -and !$caves.HasExited -and !(Test-Path $stopFile)) {
        Send-PanelCommand
        Start-Sleep -Milliseconds 350
    }
    if (!(Test-Path $stopFile)) { Add-Content $log "$(Get-Date -Format s) Unexpected shard exit. Check server_log.txt." }
} catch {
    Add-Content $log "$(Get-Date -Format s) $($_.Exception.Message)"
    throw
} finally {
    try {
        if ($Action -eq 'Run') {
            try { Stop-Shard $caves } finally { Stop-Shard $master }
            Add-Content $log "$(Get-Date -Format s) Stopped"
        }
    } catch {
        Add-Content $log "$(Get-Date -Format s) $($_.Exception.Message)"
        throw
    } finally {
        $handle.Dispose()
    }
}
