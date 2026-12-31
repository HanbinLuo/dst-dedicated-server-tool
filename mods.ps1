param([string]$Items, [switch]$DownloadOnly, [switch]$InstallOnly)
$ErrorActionPreference = 'Stop'
$server = Join-Path $PSScriptRoot 'server'
$setup = Join-Path $server 'mods\dedicated_server_mods_setup.lua'
$workshop = Join-Path $PSScriptRoot 'steamcmd\steamapps\workshop'
if ($Items) {
    $ids = $Items.Split(',')
} else {
    $ids = [regex]::Matches([IO.File]::ReadAllText($setup),'(?m)^\s*ServerModSetup\("(\d+)"\)') | ForEach-Object { $_.Groups[1].Value }
}
if (!$ids) { return }
foreach ($id in $ids) {
    if ($id -notmatch '^\d{6,12}$') { throw 'Invalid Workshop ID' }
}
if (!$InstallOnly) {
    $commands = @('+login','anonymous')
    foreach ($id in $ids) { $commands += @('+workshop_download_item','322330',$id,'validate') }
    $commands += '+quit'
    & "$PSScriptRoot\steamcmd\steamcmd.exe" @commands
    if ($LASTEXITCODE -ne 0) { throw "SteamCMD returned $LASTEXITCODE" }
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
foreach ($id in $ids) {
    $source = Join-Path $workshop "content\322330\$id"
    $legacy = Get-ChildItem -LiteralPath $source -Filter '*_legacy.bin' | Select-Object -First 1
    if (!$legacy -and !(Test-Path -LiteralPath "$source\modinfo.lua")) { throw "Workshop item $id missing" }
    if ($DownloadOnly) { continue }
    if ($legacy) {
        $target = Join-Path $server "mods\workshop-$id"
        $temp = "$target.$([guid]::NewGuid().ToString('N'))"
        [IO.Compression.ZipFile]::ExtractToDirectory($legacy.FullName, $temp)
        if (!(Test-Path -LiteralPath "$temp\modinfo.lua")) { throw "Not a DST mod: $id" }
        if (Test-Path -LiteralPath $target) {
            $history = Join-Path $PSScriptRoot 'Backups\mods'
            [IO.Directory]::CreateDirectory($history) | Out-Null
            [IO.Directory]::Move($target, "$history\$id-$([guid]::NewGuid().ToString('N'))")
        }
        [IO.Directory]::Move($temp, $target)
    }
    foreach ($shard in 'Master','Caves') {
        $ugc = Join-Path $server "ugc_mods\Cluster_1\$shard"
        $dest = Join-Path $ugc "content\322330\$id"
        [IO.Directory]::CreateDirectory($dest) | Out-Null
        Get-ChildItem -LiteralPath $source -Force | Copy-Item -Destination $dest -Force -Recurse
        Copy-Item -LiteralPath "$workshop\appworkshop_322330.acf" -Destination $ugc -Force
    }
}
