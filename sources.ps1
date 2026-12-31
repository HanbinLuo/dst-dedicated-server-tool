# Shared by the installer, the update command and the Workshop manager.
function Get-DstLibraries {
    $steamPath = (Get-ItemProperty -LiteralPath 'HKCU:\Software\Valve\Steam' -ErrorAction SilentlyContinue).SteamPath
    if (!$steamPath) {
        $steamPath = (Get-ItemProperty -LiteralPath 'HKLM:\SOFTWARE\WOW6432Node\Valve\Steam' -ErrorAction SilentlyContinue).InstallPath
    }
    if (!$steamPath) { return }
    $dirs = @([IO.Path]::GetFullPath($steamPath))
    $vdf = Join-Path $steamPath 'steamapps\libraryfolders.vdf'
    if ([IO.File]::Exists($vdf)) {
        foreach ($line in [IO.File]::ReadLines($vdf)) {
            if ($line -match '^\s*"path"\s+"([a-z]:[^"]+)"') {
                $dir = [IO.Path]::GetFullPath($Matches[1].Replace('\\','\'))
                if ($dirs -notcontains $dir) { $dirs += $dir }
            }
        }
    }
    foreach ($dir in $dirs) {
        $apps = Join-Path $dir 'steamapps'
        if ([IO.Directory]::Exists($apps)) { $apps }
    }
}

function Test-DstServer([string]$Folder) {
    foreach ($file in 'bin64\dontstarve_dedicated_server_nullrenderer_x64.exe','bin64\steam_api64.dll','bin64\fmodex64.dll','data\databundles\scripts.zip','version.txt') {
        $path = Join-Path $Folder $file
        if (![IO.File]::Exists($path) -or (Get-Item -LiteralPath $path).Length -eq 0) { return $false }
    }
    return ([IO.File]::ReadAllText("$Folder\version.txt").Trim() -match '^\d+$')
}

function Find-DstServer {
    $libraries = @(Get-DstLibraries)
    $options = foreach ($app in '343050','322330') {
        foreach ($apps in $libraries) {
            $manifest = Join-Path $apps "appmanifest_$app.acf"
            if (![IO.File]::Exists($manifest)) { continue }
            $acf = [IO.File]::ReadAllText($manifest)
            if ($acf -notmatch '(?m)^\s*"StateFlags"\s+"4"' -or $acf -notmatch '(?m)^\s*"installdir"\s+"([^"\\/:]+)"') { continue }
            $name = $Matches[1]
            if ($name -in '.','..') { continue }
            $folder = Join-Path $apps "common\$name"
            if (Test-DstServer $folder) {
                [pscustomobject]@{Path=$folder; App=$app; Version=[long][IO.File]::ReadAllText("$folder\version.txt").Trim()}
            }
        }
    }
    $options | Sort-Object Version,App -Descending | Select-Object -First 1
}

function Copy-DstServer($Source, [string]$Target) {
    if (!$Source -or !(Test-DstServer $Source.Path)) { throw '请先在 Steam 库中完成游戏或专服工具的安装和更新。' }
    $from = $Source.Path
    if ([IO.Path]::GetFullPath($Target).TrimEnd('\') -eq [IO.Path]::GetFullPath($from).TrimEnd('\')) { throw '专服需要独立的目标目录。' }
    if ((Test-DstServer $Target) -and [long][IO.File]::ReadAllText("$Target\version.txt").Trim() -gt $Source.Version) {
        throw '本机 Steam 库版本较旧，请先在 Steam 更新游戏或专服工具。'
    }
    Write-Host "复用 Steam 库中的专服程序 v$($Source.Version)（$($Source.App)），同步到独立目录。"
    foreach ($sub in 'bin64','mods','data') { [IO.Directory]::CreateDirectory("$Target\$sub") | Out-Null }
    Write-Host '正在复制游戏数据，首次复制约 4 GB，可能需要几分钟。'
    & "$env:windir\System32\robocopy.exe" "$from\data" "$Target\data" /E /XJ /R:2 /W:1 /MT:8 /NFL /NDL /NJH /NJS /NP | Out-Host
    if ($LASTEXITCODE -ge 8) { throw "复制游戏数据失败（代码 $LASTEXITCODE），请检查磁盘空间后重试。" }
    foreach ($file in 'dontstarve_dedicated_server_nullrenderer_x64.exe','CrashReporter.exe','avutil-ttv-51.dll','fmod_event64.dll','fmodex64.dll','libEGL.dll','libGLESv2.dll','libmp3lame-ttv.dll','steam_api64.dll','swresample-ttv-0.dll','steamclient64.dll','tier0_s64.dll','vstdlib_s64.dll') {
        Get-ChildItem -LiteralPath "$from\bin64" -Filter $file -File | Copy-Item -Destination "$Target\bin64" -Force
    }
    [IO.File]::WriteAllText("$Target\bin64\steam_appid.txt",'322330',[Text.Encoding]::ASCII)
    if (!(Test-Path -LiteralPath "$Target\mods\modsettings.lua")) { [IO.File]::WriteAllText("$Target\mods\modsettings.lua",'') }
    if ([long][IO.File]::ReadAllText("$from\version.txt").Trim() -ne $Source.Version) { throw '复制时 Steam 版本发生变化，请稍后重试。' }
    Copy-Item -LiteralPath "$from\version.txt" -Destination $Target -Force
    if (!(Test-DstServer $Target)) { throw '专服文件不完整，请先在 Steam 中验证文件。' }
}

function Get-DstWorkshop([string[]]$Ids) {
    foreach ($apps in Get-DstLibraries) {
        $cache = "$apps\workshop"
        if (![IO.File]::Exists("$cache\appworkshop_322330.acf")) { continue }
        $complete = $true
        foreach ($id in $Ids) {
            $item = "$cache\content\322330\$id"
            if (![IO.File]::Exists("$item\modinfo.lua") -and !([IO.Directory]::Exists($item) -and [IO.Directory]::GetFiles($item,'*_legacy.bin').Length)) {
                $complete = $false
                break
            }
        }
        if ($complete) { return $cache }
    }
}

function Install-DstSteamCmd([string]$Root) {
    if (Test-Path -LiteralPath "$Root\steamcmd\steamcmd.exe") { return }
    Write-Host '正在从 Steam 官方下载 SteamCMD，无需手动安装或登录。'
    [IO.Directory]::CreateDirectory("$Root\steamcmd") | Out-Null
    $archive = "$Root\steamcmd\steamcmd.zip"
    Invoke-WebRequest -UseBasicParsing -Uri 'https://steamcdn-a.akamaihd.net/client/installer/steamcmd.zip' -OutFile $archive
    Expand-Archive -LiteralPath $archive -DestinationPath "$Root\steamcmd" -Force
    if (!(Test-Path -LiteralPath "$Root\steamcmd\steamcmd.exe")) { throw 'SteamCMD 安装失败，请检查网络后重试。' }
}

function Read-DstTokenFile([string]$Path) {
    $path = $Path.Trim().Trim('"')
    if (![IO.File]::Exists($path)) { throw '未找到文件，请确认路径。' }
    if ([IO.Path]::GetExtension($path) -eq '.txt') {
        if ((Get-Item -LiteralPath $path).Length -gt 4096) { throw '令牌文件过大。' }
        return [IO.File]::ReadAllText($path).Trim()
    }
    if ([IO.Path]::GetExtension($path) -ne '.zip') { throw '请提供 Klei 的 ZIP 配置包或令牌 TXT 文件。' }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [IO.Compression.ZipFile]::OpenRead($path)
    try {
        $matchesInZip = @($archive.Entries | Where-Object { $_.FullName -match '(^|[/\\])cluster_token\.txt$' })
        if ($matchesInZip.Count -ne 1 -or $matchesInZip[0].Length -gt 4096) {
            throw '包内应只有一份 cluster_token.txt，请确认所选的服务器配置包。'
        }
        $reader = [IO.StreamReader]::new($matchesInZip[0].Open())
        try { return $reader.ReadToEnd().Trim() } finally { $reader.Dispose() }
    } finally { $archive.Dispose() }
}

function Get-DstSourceMode([string]$Root) {
    $file = Join-Path $Root 'source.txt'
    if ([IO.File]::Exists($file) -and [IO.File]::ReadAllText($file).Trim() -eq 'Local') { return 'Local' }
    if (Test-Path -LiteralPath "$Root\steamcmd\steamcmd.exe") { return 'SteamCMD' }
    return 'Local'
}
