param(
  [Parameter(Position = 0)]
  [string]$Url = "",
  [string]$ListFile = "",
  [double]$Menit = 5,
  [int]$Detik = 0,
  [string]$OutDir = "",
  [string]$Quality = "720",
  [string]$Resolusi = "",
  [switch]$Playlist,
  [switch]$KeepSource,
  [switch]$Json
)
$ErrorActionPreference = "Stop"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$entry = Join-Path $scriptDir "potong-youtube.mjs"
$qVal = if ($Resolusi -ne "") { $Resolusi } else { $Quality }
$argsList = @($entry)
if ($Url -ne "") { $argsList += $Url }
if ($ListFile -ne "") { $argsList += @("--list", $ListFile) }
$argsList += @("--menit", $Menit, "--resolusi", $qVal)
if ($Detik -gt 0) { $argsList += @("--detik", $Detik) }
if ($OutDir -ne "") { $argsList += @("--out", $OutDir) }
if ($Playlist) { $argsList += "--playlist" }
if ($KeepSource) { $argsList += "--keep-source" }
if ($Json) { $argsList += "--json" }
& node @argsList
exit $LASTEXITCODE