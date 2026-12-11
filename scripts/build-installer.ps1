#Requires -Version 7.0
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidatePattern('^\d+\.\d+\.\d+(?:\.\d+)?$')][string]$Version,
    [Parameter(Mandatory)][string]$LocalAppPackage,
    [string]$InnoCompiler = 'ISCC.exe',
    [string]$DesktopDirectory
)
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$compiler = (Get-Command $InnoCompiler -CommandType Application).Source
$localApp = (Resolve-Path -LiteralPath $LocalAppPackage).Path
$bin = Join-Path $root 'bin'
$releases = Join-Path $bin 'installers'
$stage = Join-Path $bin ('installer-build-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $stage,$releases -Force | Out-Null
Push-Location $root
try {
    if (!$DesktopDirectory) {
        & (Join-Path $PSScriptRoot 'build.ps1')
        $DesktopDirectory = $bin
    }
    $desktop = Join-Path $stage 'desktop'
    New-Item -ItemType Directory -Path $desktop | Out-Null
    Copy-Item -LiteralPath (Join-Path $DesktopDirectory 'kicau-mania-desktop.exe'),(Join-Path $DesktopDirectory 'vlc') -Destination $desktop -Recurse
    New-Item -ItemType File -Path (Join-Path $desktop 'installed-runtime') | Out-Null
    $engine = Join-Path $stage 'local-app'
    foreach ($relative in @('local-server.exe','bin/ffmpeg.exe','bin/ffprobe.exe','bin/mediamtx.exe','licenses/mediamtx-LICENSE')) {
        $target = Join-Path $engine $relative
        New-Item -ItemType Directory -Force -Path (Split-Path $target -Parent) | Out-Null
        Copy-Item -LiteralPath (Join-Path $localApp $relative) -Destination $target
    }
    $ffmpegLicenses = Join-Path $localApp 'licenses/ffmpeg'
    if (!(Get-ChildItem -LiteralPath $ffmpegLicenses -File -Recurse | Select-Object -First 1)) {
        throw 'Paket portable harus memuat lisensi dan informasi sumber FFmpeg.'
    }
    Copy-Item -LiteralPath $ffmpegLicenses -Destination (Join-Path $engine 'licenses/ffmpeg') -Recurse
    & go build -trimpath -ldflags '-H windowsgui' -o (Join-Path $stage 'setup-config.exe') ./cmd/setup-config
    if ($LASTEXITCODE -ne 0) { throw 'Build pengaturan installer gagal.' }
    & $compiler "/DAppVersion=$Version" "/DPayload=$stage" "/DInstallerOutput=$releases" 'installer/KicauMania.iss'
    if ($LASTEXITCODE -ne 0) { throw 'Build Inno Setup gagal.' }
    $name = "KicauMania-Setup-$Version-x64.exe"
    $result = Join-Path $releases $name
    $hash = (Get-FileHash -LiteralPath $result -Algorithm SHA256).Hash.ToLowerInvariant()
    Set-Content -LiteralPath "$result.sha256" -Encoding ascii -Value "$hash  $name"
    Write-Output $result
    Write-Output "$result.sha256"
} finally {
    Pop-Location
    $resolved = (Resolve-Path -LiteralPath $stage).Path
    if ([IO.Path]::GetDirectoryName($resolved) -eq $bin -and [IO.Path]::GetFileName($resolved) -match '^installer-build-[0-9a-f]{32}$') {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}

