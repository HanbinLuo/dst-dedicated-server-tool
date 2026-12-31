param([ValidateSet('Auto','Local','SteamCMD')] [string]$Source = 'Auto', [switch]$Check)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\sources.ps1"
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$dst = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Klei\DoNotStarveTogether'
$install = Join-Path $dst 'DedicatedServer'
$cluster = Join-Path $dst 'Cluster_1'
$server = Join-Path $install 'server'
$steam = Join-Path $install 'steamcmd\steamcmd.exe'
$node = Join-Path $install 'runtime\node.exe'
$utf8 = [Text.UTF8Encoding]::new($false)

if ($Check) {
    Write-Host '安装环境检查（仅读取，不修改文件）'
    if (Test-DstServer $server) {
        Write-Host "已有独立专服。更新来源：$(Get-DstSourceMode $install)"
    }
    $candidate = Find-DstServer
    if ($candidate) { Write-Host "可复用 Steam 库：App $($candidate.App)，版本 $($candidate.Version)" }
    else { Write-Host '未找到完整的 Steam 库专服程序。新装时可选 SteamCMD。' }
    $ids = @([regex]::Matches([IO.File]::ReadAllText("$PSScriptRoot\preset\dedicated_server_mods_setup.lua"),'ServerModSetup\("(\d+)"\)') | ForEach-Object { $_.Groups[1].Value })
    if (Get-DstWorkshop $ids) { Write-Host "本地创意工坊已备齐预设的 $($ids.Count) 个模组。" }
    else { Write-Host '本地预设模组不齐。可以先订阅下载，或在部署时选择 SteamCMD。' }
    if ((Test-Path -LiteralPath $node)) { Write-Host '已有管理面板运行时。' }
    else { Write-Host '需从 Node.js 官网下载管理面板运行时。' }
    return
}

function Initialize-World {
    if (Test-Path -LiteralPath $cluster) {
        if (!(Test-Path "$cluster\cluster.ini") -or !(Test-Path "$cluster\Master\modoverrides.lua") -or !(Test-Path "$cluster\Caves\modoverrides.lua")) {
            throw "已有其他 Cluster_1，请先备份并移走该目录。$cluster"
        }
        Write-Host "沿用已有世界 $cluster"
        return
    }
    $pending = Join-Path $install ('new-world-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $pending | Out-Null
    Copy-Item -LiteralPath "$PSScriptRoot\preset\Master","$PSScriptRoot\preset\Caves" -Destination $pending -Recurse
    $template = [IO.File]::ReadAllText("$PSScriptRoot\preset\cluster.ini.template")
    $password = [guid]::NewGuid().ToString('N').Substring(0,10)
    $text = $template.Replace('{{PASSWORD}}',$password).Replace('{{KEY}}',[guid]::NewGuid().ToString('N'))
    [IO.File]::WriteAllText("$pending\cluster.ini",$text,$utf8)
    [IO.Directory]::Move($pending,$cluster)
    Write-Host '已生成随机房间密码，请在面板的「服务器设置」中查看或修改。'
}

function Initialize-Account {
    $file = Join-Path $cluster 'cluster_token.txt'
    if (!(Test-Path -LiteralPath $file) -or !([IO.File]::ReadAllText($file).Trim())) {
        Write-Host 'Klei 服务器管理页 https://accounts.klei.com/account/game/servers?game=DontStarveTogether'
        Write-Host '生成专服配置后，可直接使用 MyDediServer.zip。只读取令牌，不导入里面的地图或房间设置。'
        do {
            $value = ''
            $tokenPath = Read-Host '输入或拖入配置 ZIP / cluster_token.txt 的路径，直接回车则手动粘贴令牌，Q 退出'
            if ($tokenPath -eq 'Q') { throw '已取消。' }
            if ($tokenPath.Trim()) {
                try { $value = Read-DstTokenFile $tokenPath }
                catch { Write-Warning '文件读取失败，请检查路径和包内唯一的 cluster_token.txt。'; continue }
            } else {
                $secret = Read-Host '粘贴服务器令牌，输入时隐藏' -AsSecureString
                $value = [Net.NetworkCredential]::new('', $secret).Password.Trim()
            }
            if ($value -notmatch '^pds-[^\s]+\^KU_[a-zA-Z0-9_-]+\^[^\s]+$') {
                Write-Warning '令牌格式错误，请重新选择文件或输入。'
                $value = ''
            }
        } until ($value)
        [IO.File]::WriteAllText($file,$value,$utf8)
    }
    if (!(Test-Path "$cluster\adminlist.txt")) {
        $line = Read-Host '管理员 Klei ID（可用逗号或空格分隔多个，回车跳过）'
        $ids = [Collections.Generic.List[string]]::new()
        foreach ($id in ($line -split '[,，;；\s]+')) {
            if (!$id -or $ids.Contains($id)) { continue }
            if ($id -cnotmatch '^KU_[a-zA-Z0-9_-]{8,32}$') { throw 'Klei ID 格式错误' }
            $ids.Add($id)
        }
        if ($ids.Count -gt 32) { throw '管理员最多 32 人' }
        [IO.File]::WriteAllLines("$cluster\adminlist.txt",$ids.ToArray(),$utf8)
    }
}

function Install-Tools {
    if (!(Test-Path $node)) {
        Write-Host '正在下载并校验管理面板所需的 Node.js 运行时。'
        Invoke-WebRequest -UseBasicParsing -Uri 'https://nodejs.org/dist/v24.24.0/win-x64/node.exe' -OutFile "$node.tmp"
        if ((Get-FileHash "$node.tmp").Hash -ne '48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e') { throw 'Node.js 文件校验失败' }
        [IO.File]::Move("$node.tmp",$node)
    }
}

function Install-Server {
    $workshopScript = "$server\mods\dedicated_server_mods_setup.lua"
    $previous = if (Test-Path $workshopScript) { [IO.File]::ReadAllText($workshopScript) }
    if ($reuse) {
        Write-Host '检测到已有专服文件，跳过程序下载。需要更新时请使用「更新服务器.cmd」。'
    } elseif ($mode -eq 'Local') {
        Copy-DstServer $localSource $server
    } else {
        Install-DstSteamCmd $install
        try {
            & $steam +force_install_dir $server +login anonymous +app_update 343050 validate +quit
            if ($LASTEXITCODE -ne 0 -or !(Test-DstServer $server)) {
                throw 'Steam 安装未完成，重新运行部署可续传。'
            }
        } finally {
            if ($null -ne $previous) { [IO.File]::WriteAllText($workshopScript,$previous,$utf8) }
        }
    }
    [IO.File]::WriteAllText("$install\source.txt",$mode,[Text.Encoding]::ASCII)
    if (!$previous -or $previous -notmatch '(?m)^\s*ServerModSetup\(') {
        $raw = [IO.File]::ReadAllText("$cluster\Master\modoverrides.lua")
        $calls = foreach ($entry in [regex]::Matches($raw,'(?s)\["workshop-(\d+)"\]\s*=\s*\{.*?enabled\s*=\s*(true|false)\s*\}')) {
            if ($entry.Groups[2].Value -eq 'true') { 'ServerModSetup("' + $entry.Groups[1].Value + '")' }
        }
        [IO.File]::WriteAllLines($workshopScript,[string[]]@($calls | Where-Object { $_ }),$utf8)
    }
    $modMode = if ($reuse) { 'Auto' } else { $mode }
    & "$install\mods.ps1" -Source $modMode -Deploy:($Source -ne 'Local')
}

function Install-Panel {
    if (!(Test-Path "$install\panel")) { New-Item -Path "$install\panel" -ItemType Directory | Out-Null }
    Copy-Item "$PSScriptRoot\panel\*" -Destination "$install\panel" -Force
    foreach ($file in 'control.ps1','panel.ps1','mods.ps1','sources.ps1','启动服务器.cmd','保存并关服.cmd','更新服务器.cmd','打开管理面板.cmd') {
        Copy-Item -LiteralPath "$PSScriptRoot\$file" -Destination $install -Force
    }
}

if (Get-Process 'dontstarve_dedicated_server_nullrenderer_x64' -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq "$server\bin64\dontstarve_dedicated_server_nullrenderer_x64.exe" }) {
    throw '请在控制台先保存并关服。'
}
if (Test-Path "$install\control.ps1") {
    $answer = Read-Host '发现已有专服。输入 YES 更新脚本与程序并沿用现有配置，其他输入退出'
    if ($answer -cne 'YES') { return }
}
$reuse = $Source -eq 'Auto' -and (Test-DstServer $server) -and !(Test-Path "$install\install.pending")
$mode = $Source
$localSource = $null
if ($reuse) {
    $mode = Get-DstSourceMode $install
} elseif ($Source -eq 'Auto' -and [IO.File]::Exists("$install\install.pending") -and [IO.File]::ReadAllText("$install\install.pending") -eq 'SteamCMD') {
    $mode = 'SteamCMD'
} elseif ($Source -ne 'SteamCMD') {
    $localSource = Find-DstServer
    if ($localSource) {
        $mode = 'Local'
    } elseif ($Source -eq 'Local') {
        throw '没有检测到可用的本机专服程序，请先在 Steam 中安装或更新饥荒联机版或其专服工具。'
    } else {
        Write-Host '未找到完整的本机专服。可以在 Steam 库中安装饥荒联机版或专服工具后重试。'
        $answer = Read-Host '回车自动安装 SteamCMD 并匿名下载专服，输入 Q 退出'
        if ($answer) { return }
        $mode = 'SteamCMD'
    }
}
Write-Host "安装来源：$mode"
New-Item -ItemType Directory -Path "$install\runtime" -Force | Out-Null
Write-Host '[1/4] 检查世界与 Klei 账号'
Initialize-World
Initialize-Account
Write-Host '[2/4] 检查管理面板运行环境'
Install-Tools
Install-Panel
Write-Host '[3/4] 准备专服和模组'
$pendingFile = "$install\install.pending"
if (!$reuse) { [IO.File]::WriteAllText($pendingFile,$mode) }
Install-Server
if (Test-Path -LiteralPath $pendingFile) { Remove-Item -LiteralPath $pendingFile }
Write-Host '[4/4] 检查网络并启动管理面板'
$exe = "$server\bin64\dontstarve_dedicated_server_nullrenderer_x64.exe"
$answer = Read-Host '是否在 Windows 专用网络放行游戏 UDP 10999 和 11000？输入 Y 放行，回车跳过'
if ($answer -eq 'Y') {
    $rule = "advfirewall firewall add rule name=""DST Dedicated Server Cluster 1 UDP"" dir=in action=allow profile=private protocol=UDP localport=10999,11000 program=""$exe"" enable=yes"
    $result = Start-Process "$env:windir\System32\netsh.exe" -Verb RunAs -ArgumentList $rule -WindowStyle Hidden -PassThru -Wait
    if ($result.ExitCode -ne 0) { Write-Warning '请手动检查 Windows 防火墙设置。' }
}
Write-Host "安装完成。目录为 $install ，点击面板中的启动服务器即可开服。"
& "$install\panel.ps1"
