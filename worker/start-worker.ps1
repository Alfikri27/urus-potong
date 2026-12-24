$ErrorActionPreference = "SilentlyContinue"
$nodeProc = Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match "urus-potong\\worker\\server.mjs" }
if (-not $nodeProc) {
  Start-Process -FilePath "node" -ArgumentList "C:\kerja\urus-potong\worker\server.mjs" -WorkingDirectory "C:\kerja\urus-potong\worker" -WindowStyle Hidden -RedirectStandardOutput "C:\kerja\urus-potong\worker\worker.log" -RedirectStandardError "C:\kerja\urus-potong\worker\worker.err.log"
}
$cfProc = Get-CimInstance Win32_Process -Filter "Name='cloudflared.exe'" | Where-Object { $_.CommandLine -match "potong-api.yml" }
if (-not $cfProc) {
  Start-Process -FilePath "C:\Program Files (x86)\cloudflared\cloudflared.exe" -ArgumentList "tunnel","--config","C:\kerja\urus-potong\publik\potong-api.yml","--protocol","http2","--logfile","C:\kerja\urus-potong\publik\tunnel-potong.log","run","urus-potong" -WindowStyle Hidden
}