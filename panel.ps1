param([switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$node = Join-Path $PSScriptRoot 'runtime\node.exe'
$url = 'http://127.0.0.1:17888/'
function Test-LocalPanel {
    try {
        $response = Invoke-WebRequest -UseBasicParsing -Uri ($url + 'api/status') -TimeoutSec 3
        return $response.Content -match '"revision":"[0-9a-f]{64}"'
    } catch { return $false }
}
if (!(Test-LocalPanel)) {
    $process = Start-Process -FilePath $node -WorkingDirectory $PSScriptRoot -ArgumentList 'panel\server.mjs' -WindowStyle Hidden -PassThru -RedirectStandardError "$PSScriptRoot\panel-error.log"
    for ($i = 0; $i -lt 12; $i++) {
        Start-Sleep -Milliseconds 350
        if ($process.HasExited) { throw 'Panel failed to start. See panel-error.log and check port 17888.' }
        if (Test-LocalPanel) { break }
    }
    if (!(Test-LocalPanel)) { throw 'Cannot load local panel. Check Cluster_1 settings.' }
}
if (!$NoBrowser) { Start-Process $url }
Write-Host $url
