$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$dst = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Klei\DoNotStarveTogether'
$install = Join-Path $dst 'DedicatedServer'
$cluster = Join-Path $dst 'Cluster_1'
$server = Join-Path $install 'server'
$steam = Join-Path $install 'steamcmd\steamcmd.exe'
$node = Join-Path $install 'runtime\node.exe'
$utf8 = [Text.UTF8Encoding]::new($false)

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
    Write-Host "新房间密码为 $password ，可在面板修改。"
}

function Initialize-Account {
    $file = Join-Path $cluster 'cluster_token.txt'
    if (!(Test-Path -LiteralPath $file) -or !([IO.File]::ReadAllText($file).Trim())) {
        Write-Host '用 Steam 登录 https://accounts.klei.com/account/game/servers?game=DontStarveTogether 并创建服务器。'
        $secret = Read-Host '粘贴服务器令牌，输入时隐藏' -AsSecureString
        $value = [Net.NetworkCredential]::new('', $secret).Password.Trim()
        if ($value -notmatch '^pds-[^\s]+\^KU_[a-zA-Z0-9_-]+\^[^\s]+$') { throw '令牌格式错误，请重新运行部署脚本。' }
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
        Invoke-WebRequest -UseBasicParsing -Uri 'https://nodejs.org/dist/v24.24.0/win-x64/node.exe' -OutFile "$node.tmp"
        if ((Get-FileHash "$node.tmp").Hash -ne '48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e') { throw 'Node.js 文件校验失败' }
        [IO.File]::Move("$node.tmp",$node)
    }
    if (!(Test-Path $steam)) {
        $archive = "$install\steamcmd\steamcmd.zip"
        Invoke-WebRequest -UseBasicParsing -Uri 'https://steamcdn-a.akamaihd.net/client/installer/steamcmd.zip' -OutFile $archive
        Expand-Archive -LiteralPath $archive -DestinationPath "$install\steamcmd" -Force
    }
}

function Install-Server {
    $workshopScript = "$server\mods\dedicated_server_mods_setup.lua"
    $previous = if (Test-Path $workshopScript) { [IO.File]::ReadAllText($workshopScript) }
    try {
        & $steam +force_install_dir $server +login anonymous +app_update 343050 validate +quit
        if ($LASTEXITCODE -ne 0 -or !(Test-Path "$server\bin64\dontstarve_dedicated_server_nullrenderer_x64.exe")) {
            throw 'Steam 安装未完成，重新运行部署可续传。'
        }
    } finally {
        if ($null -ne $previous) { [IO.File]::WriteAllText($workshopScript,$previous,$utf8) }
    }
    if (!$previous -or $previous -notmatch '(?m)^\s*ServerModSetup\(') {
        $raw = [IO.File]::ReadAllText("$cluster\Master\modoverrides.lua")
        $calls = foreach ($entry in [regex]::Matches($raw,'(?s)\["workshop-(\d+)"\]\s*=\s*\{.*?enabled\s*=\s*(true|false)\s*\}')) {
            if ($entry.Groups[2].Value -eq 'true') { 'ServerModSetup("' + $entry.Groups[1].Value + '")' }
        }
        [IO.File]::WriteAllLines($workshopScript,[string[]]@($calls | Where-Object { $_ }),$utf8)
    }
    & "$install\mods.ps1"
}

function Install-Panel {
    if (!(Test-Path "$install\panel")) { New-Item -Path "$install\panel" -ItemType Directory | Out-Null }
    Copy-Item "$PSScriptRoot\panel\*" -Destination "$install\panel" -Force
    foreach ($file in 'control.ps1','panel.ps1','mods.ps1','启动服务器.cmd','保存并关服.cmd','更新服务器.cmd','打开管理面板.cmd') {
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
New-Item -ItemType Directory -Path "$install\steamcmd","$install\runtime" -Force | Out-Null
Initialize-World
Initialize-Account
Install-Tools
Install-Panel
Install-Server
$exe = "$server\bin64\dontstarve_dedicated_server_nullrenderer_x64.exe"
$answer = Read-Host '是否在 Windows 专用网络放行游戏 UDP 10999 和 11000？输入 Y 放行，回车跳过'
if ($answer -eq 'Y') {
    $rule = "advfirewall firewall add rule name=""DST Dedicated Server Cluster 1 UDP"" dir=in action=allow profile=private protocol=UDP localport=10999,11000 program=""$exe"" enable=yes"
    $result = Start-Process "$env:windir\System32\netsh.exe" -Verb RunAs -ArgumentList $rule -WindowStyle Hidden -PassThru -Wait
    if ($result.ExitCode -ne 0) { Write-Warning '请手动检查 Windows 防火墙设置。' }
}
Write-Host "安装完成。目录为 $install ，点击面板中的启动服务器即可开服。"
& "$install\panel.ps1"
