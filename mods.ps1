param([string]$Items, [switch]$DownloadOnly, [switch]$InstallOnly, [ValidateSet('Auto','Local','SteamCMD')] [string]$Source = 'Auto', [switch]$Deploy, [ValidatePattern('^[a-f0-9]{24}$')] [string]$Stage)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\sources.ps1"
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
$modSource = Join-Path $PSScriptRoot 'mod-source.txt'
if ($Source -eq 'Auto') {
    $Source = Get-DstSourceMode $PSScriptRoot
    if ($Source -eq 'Local' -and [IO.File]::Exists($modSource) -and [IO.File]::ReadAllText($modSource).Trim() -eq 'SteamCMD') {
        $Source = 'SteamCMD'
    }
}
if ($Source -eq 'Local') {
    $localCache = Get-DstWorkshop $ids
    if ($localCache) {
        Write-Host "复用本机创意工坊缓存，共 $(@($ids).Count) 个模组。"
        $workshop = $localCache
    } else {
        $missing = @($ids | Where-Object { !(Get-DstWorkshop @($_)) })
        $hint = if ($missing.Count) { $missing -join ', ' } else { '请将模组安装到同一个 Steam 库' }
        if (!$Deploy) { throw "本机创意工坊文件不全，请在 Steam 订阅并完成下载后重试。$hint" }
        Write-Host "本机缺少以下模组或缓存不完整：$hint"
        $answer = Read-Host '请在 Steam 订阅后重新部署，或输入 Y 改用 SteamCMD 下载和更新模组。回车退出'
        if ($answer -ne 'Y') { throw '已保留本机配置，下载完成后重新部署即可。' }
        $Source = 'SteamCMD'
    }
}
if ($Source -eq 'SteamCMD' -and !$InstallOnly) {
    if ($Deploy) { Install-DstSteamCmd $PSScriptRoot }
    $commands = @('+login','anonymous')
    foreach ($id in $ids) { $commands += @('+workshop_download_item','322330',$id,'validate') }
    $commands += '+quit'
    $output = & "$PSScriptRoot\steamcmd\steamcmd.exe" @commands
    if ($Stage) {
        foreach ($id in $ids) {
            if (!($output -match "Success\.\s+Downloaded item $id\b")) { throw "Steam did not confirm item $id" }
        }
    } else { $output | Out-Host }
    if ($LASTEXITCODE -ne 0) { throw "SteamCMD returned $LASTEXITCODE" }
}
if ($Stage) {
    $server = Join-Path $PSScriptRoot "ModUpdate\$Stage"
    if (Test-Path -LiteralPath $server) { throw 'Update staging directory already exists.' }
    [IO.Directory]::CreateDirectory("$server\mods") | Out-Null
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
foreach ($id in $ids) {
    $itemDir = Join-Path $workshop "content\322330\$id"
    $legacy = Get-ChildItem -LiteralPath $itemDir -Filter '*_legacy.bin' | Select-Object -First 1
    if (!$legacy -and !(Test-Path -LiteralPath "$itemDir\modinfo.lua")) { throw "Workshop item $id missing" }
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
        if ($Stage) {
            # Windows PowerShell's Copy-Item can fail beyond MAX_PATH in staging.
            & "$env:windir\System32\robocopy.exe" $itemDir $dest /E /XJ /R:1 /W:1 /NFL /NDL /NJH /NJS /NP | Out-Null
            if ($LASTEXITCODE -ge 8) { throw "Cannot stage Workshop item $id" }
        } else {
            Get-ChildItem -LiteralPath $itemDir -Force | Copy-Item -Destination $dest -Force -Recurse
        }
        Copy-Item -LiteralPath "$workshop\appworkshop_322330.acf" -Destination $ugc -Force
    }
}
if (!$Stage -and !$Items -and !$DownloadOnly -and !$InstallOnly) {
    [IO.File]::WriteAllText($modSource,$Source,[Text.Encoding]::ASCII)
}
