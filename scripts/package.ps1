param([string]$LocalAppPackage,[string]$DesktopDirectory,[switch]$SkipBuild)
$ErrorActionPreference='Stop'
$root=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
if ($DesktopDirectory -and !$SkipBuild) { throw 'Gunakan -SkipBuild dengan folder hasil build yang dipilih.' }
if (!$SkipBuild) { & (Join-Path $PSScriptRoot 'build.ps1') }
if (!$DesktopDirectory) { $DesktopDirectory=Join-Path $root 'bin' }
$desktop=@('kicau-mania-desktop.exe','vlc','README.md') | ForEach-Object { Join-Path $DesktopDirectory $_ }
$desktopArchive=Join-Path $root 'bin/kicau-mania-desktop-windows-amd64.zip'
Compress-Archive -LiteralPath $desktop -DestinationPath $desktopArchive -Force
Write-Output $desktopArchive
if ($LocalAppPackage) {
    $source=(Resolve-Path -LiteralPath $LocalAppPackage).Path
    $engineFiles=@('local-server.exe','bin/ffmpeg.exe','bin/ffprobe.exe','bin/mediamtx.exe','licenses/mediamtx-LICENSE')
    foreach ($relative in $engineFiles) {
        if (!(Test-Path -LiteralPath (Join-Path $source $relative) -PathType Leaf)) { throw "File paket Local App tidak ditemukan: $relative" }
    }
    $ffmpegLicenses=Join-Path $source 'licenses/ffmpeg'
    if (!(Test-Path -LiteralPath $ffmpegLicenses -PathType Container)) { throw 'Folder lisensi dan source notice FFmpeg tidak ditemukan.' }
    $stage=Join-Path $root ('bin/package-'+[guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $stage | Out-Null
    try {
        Copy-Item -LiteralPath $desktop -Destination $stage -Recurse
        foreach ($relative in $engineFiles) {
            $dest=Join-Path $stage "local-app/$relative"
            New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dest) | Out-Null
            Copy-Item -LiteralPath (Join-Path $source $relative) -Destination $dest
        }
        Copy-Item -LiteralPath $ffmpegLicenses -Destination (Join-Path $stage 'local-app/licenses/ffmpeg') -Recurse
        $archive=Join-Path $root 'bin/kicau-mania-desktop-local-app-windows-amd64.zip'
        $items=Get-ChildItem -LiteralPath $stage | Select-Object -ExpandProperty FullName
        Compress-Archive -LiteralPath $items -DestinationPath $archive -Force
        Write-Output $archive
    } finally {
        $resolved=(Resolve-Path -LiteralPath $stage).Path
        if ([IO.Path]::GetDirectoryName($resolved) -eq (Join-Path $root 'bin') -and [IO.Path]::GetFileName($resolved) -match '^package-[0-9a-f]{32}$') {
            Remove-Item -LiteralPath $resolved -Recurse -Force
        }
    }
}
