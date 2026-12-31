# Run with Windows PowerShell 5.1. All installation files are synthetic.
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\..\sources.ps1"
Add-Type -AssemblyName System.IO.Compression.FileSystem
$base = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\')
$temp = Join-Path $base ('dst-sources-' + [guid]::NewGuid().ToString('N'))
$apps = "$temp\Test Library\steamapps"
function Get-DstLibraries { $apps }
function New-TestFile([string]$Name, [string]$Value = 'fixture') {
    [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($Name)) | Out-Null
    [IO.File]::WriteAllText($Name,$Value)
}
try {
    $game = "$apps\common\Test Game"
    $acf = '"StateFlags" "4"' + [Environment]::NewLine + '"installdir" "Test Game"'
    New-TestFile "$apps\appmanifest_322330.acf" $acf
    if (Find-DstServer) { throw 'An incomplete installation was accepted.' }
    foreach ($file in 'bin64\dontstarve_dedicated_server_nullrenderer_x64.exe','bin64\steam_api64.dll','bin64\fmodex64.dll','data\databundles\scripts.zip') {
        New-TestFile "$game\$file"
    }
    New-TestFile "$game\version.txt" '100'
    if ((Find-DstServer).App -ne '322330') { throw 'Game discovery failed.' }
    New-TestFile "$apps\appmanifest_343050.acf" $acf
    if ((Find-DstServer).App -ne '343050') { throw 'Dedicated tool not preferred at equal versions.' }
    New-TestFile "$apps\appmanifest_343050.acf" $acf.Replace('"4"','"6"')
    if ((Find-DstServer).App -ne '322330') { throw 'Pending update was accepted.' }
    Copy-DstServer (Find-DstServer) "$temp\server"
    if (!(Test-DstServer "$temp\server")) { throw 'Local copy failed.' }
    New-TestFile "$apps\workshop\appworkshop_322330.acf"
    New-TestFile "$apps\workshop\content\322330\111111\modinfo.lua"
    New-TestFile "$apps\workshop\content\322330\222222\test_legacy.bin"
    if (!(Get-DstWorkshop @('111111','222222'))) { throw 'Local mod lookup failed.' }
    if (Get-DstWorkshop @('111111','333333')) { throw 'Missing mod not detected.' }
    New-TestFile "$temp\input\cluster\cluster_token.txt" 'dummy'
    New-TestFile "$temp\input\cluster\cluster.ini" 'ignore'
    [IO.Compression.ZipFile]::CreateFromDirectory("$temp\input","$temp\server.zip")
    if ((Read-DstTokenFile "$temp\server.zip") -cne 'dummy') { throw 'ZIP import failed.' }
    if ((Read-DstTokenFile "$temp\input\cluster\cluster_token.txt") -cne 'dummy') { throw 'TXT import failed.' }
    New-TestFile "$temp\input\cluster_token.txt"
    [IO.Compression.ZipFile]::CreateFromDirectory("$temp\input","$temp\duplicate.zip")
    $blocked = $false
    try { $null = Read-DstTokenFile "$temp\duplicate.zip" } catch { $blocked = $true }
    if (!$blocked) { throw 'Ambiguous ZIP accepted.' }
    New-TestFile "$temp\steamcmd\steamcmd.exe"
    if ((Get-DstSourceMode $temp) -ne 'SteamCMD') { throw 'Legacy installation misidentified.' }
    New-TestFile "$temp\source.txt" 'Local'
    if ((Get-DstSourceMode $temp) -ne 'Local') { throw 'Local source marker ignored.' }
    Write-Host 'Installation source tests passed.'
} finally {
    $resolved = (Resolve-Path -LiteralPath $temp).Path
    if ($resolved -eq $temp -and (Split-Path $resolved -Parent) -eq $base -and (Split-Path $resolved -Leaf) -match '^dst-sources-[0-9a-f]{32}$') {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}
