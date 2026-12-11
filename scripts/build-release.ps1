#Requires -Version 7.0
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidatePattern('^\d+\.\d+\.\d+(?:\.\d+)?$')][string]$Version,
    [string]$LocalAppRoot,
    [string]$MediaPackage,
    [string]$InnoCompiler
)

$ErrorActionPreference = 'Stop'
$desktopRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$bin = Join-Path $desktopRoot 'bin'
$settingsPath = Join-Path $bin 'installer-build.local.json'
$installer = Join-Path $bin "installers/KicauMania-Setup-$Version-x64.exe"
if ((Test-Path -LiteralPath $installer) -or (Test-Path -LiteralPath "$installer.sha256")) {
    throw "Installer versi $Version sudah ada. Gunakan nomor versi baru."
}

$settings = $null
if (Test-Path -LiteralPath $settingsPath) {
    $settings = Get-Content -LiteralPath $settingsPath -Raw | ConvertFrom-Json
}

if (!$LocalAppRoot) { $LocalAppRoot = $settings.LocalAppRoot }
if (!$LocalAppRoot) { $LocalAppRoot = Join-Path $desktopRoot '../../go/kicau-mania/local-app' }
if (!$MediaPackage) { $MediaPackage = $settings.MediaPackage }
if (!$MediaPackage) { throw 'Build pertama memerlukan -MediaPackage yang menunjuk ke paket portable Local App dengan dependensi dan lisensi media.' }
if (!$InnoCompiler) {
    $InnoCompiler = $settings.InnoCompiler
    if (!$InnoCompiler) {
        $compiler = Get-Command ISCC.exe -CommandType Application -ErrorAction SilentlyContinue
        if ($compiler) {
            $InnoCompiler = $compiler.Source
        } else {
            $InnoCompiler = @(
                "$env:LOCALAPPDATA/Programs/Inno Setup 6/ISCC.exe",
                "${env:ProgramFiles(x86)}/Inno Setup 6/ISCC.exe",
                "$env:ProgramFiles/Inno Setup 6/ISCC.exe"
            ) | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
        }
    }
}
if (!$InnoCompiler) { throw 'ISCC.exe belum ditemukan. Masukkan lokasi compiler Inno Setup dengan -InnoCompiler.' }

$localApp = (Resolve-Path -LiteralPath $LocalAppRoot).Path
$media = (Resolve-Path -LiteralPath $MediaPackage).Path
$compilerPath = (Get-Command $InnoCompiler -CommandType Application).Source
$portableBuild = Join-Path $localApp 'scripts/package-portable.ps1'
if (!(Test-Path -LiteralPath $portableBuild -PathType Leaf)) {
    throw 'Folder Local App harus menunjuk ke source local-app yang bisa dibangun.'
}

$stage = Join-Path $bin ('release-build-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $stage -Force | Out-Null
$previousOS = $env:GOOS
$previousArch = $env:GOARCH
try {
    $env:GOOS = 'windows'
    $env:GOARCH = 'amd64'
    $portable = Join-Path $stage 'local-app'
    $desktop = Join-Path $stage 'desktop'

    Write-Host 'Membangun Local App dari source...'
    & $portableBuild -FFmpegPath (Join-Path $media 'bin/ffmpeg.exe') `
        -FFprobePath (Join-Path $media 'bin/ffprobe.exe') `
        -MediaMTXPath (Join-Path $media 'bin/mediamtx.exe') `
        -FFmpegLicenseDirectory (Join-Path $media 'licenses/ffmpeg') -OutputDirectory $portable

    Write-Host 'Membangun Desktop dari source...'
    & (Join-Path $PSScriptRoot 'build.ps1') -OutputDirectory $desktop

    Write-Host "Mengemas installer versi $Version..."
    & (Join-Path $PSScriptRoot 'build-installer.ps1') -Version $Version `
        -LocalAppPackage $portable -DesktopDirectory $desktop -InnoCompiler $compilerPath

    @{
        LocalAppRoot = $localApp
        MediaPackage = $media
        InnoCompiler = $compilerPath
    } | ConvertTo-Json | Set-Content -LiteralPath $settingsPath -Encoding utf8
} finally {
    $env:GOOS = $previousOS
    $env:GOARCH = $previousArch
    $resolved = (Resolve-Path -LiteralPath $stage).Path
    if ([IO.Path]::GetDirectoryName($resolved) -eq $bin -and [IO.Path]::GetFileName($resolved) -match '^release-build-[0-9a-f]{32}$') {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}
