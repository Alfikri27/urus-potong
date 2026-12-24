$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$binDir = Join-Path $root "bin"
New-Item -ItemType Directory -Force -Path $binDir, (Join-Path $root "hasil") | Out-Null
Write-Host "=== Installer Urus Potong Windows ===" -ForegroundColor Yellow
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
} else {
  Write-Host "[OK] Node.js: $(node -v)" -ForegroundColor Green
}
$ytdlp = Join-Path $binDir "yt-dlp.exe"
if (-not (Test-Path $ytdlp)) {
  Invoke-WebRequest -Uri "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe" -OutFile $ytdlp
}
Write-Host "[OK] yt-dlp: $(& $ytdlp --version)" -ForegroundColor Green
if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) {
  winget install -e --id Gyan.FFmpeg --accept-package-agreements --accept-source-agreements
} else {
  Write-Host "[OK] FFmpeg: $((& ffmpeg -version | Select-Object -First 1))" -ForegroundColor Green
}
Write-Host "Urus Potong siap dipakai!" -ForegroundColor Green