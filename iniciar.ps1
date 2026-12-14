param(
    [string]$Python = 'python',
    [string]$Caddy,
    [ValidateRange(0, 30000)][int]$AtrasoMs = 650,
    [switch]$SomenteOrigem
)

$ErrorActionPreference = 'Stop'
$pythonCandidates = @(Get-Command $Python -CommandType Application | Select-Object -ExpandProperty Source)
$pythonExe = ($pythonCandidates | Where-Object { $_ -notlike '*\WindowsApps\*' } | Select-Object -First 1)
if (-not $pythonExe) { $pythonExe = $pythonCandidates[0] }
$originFile = Join-Path $PSScriptRoot 'origem/servidor.py'

if ($SomenteOrigem) {
    & $pythonExe $originFile --atraso-ms $AtrasoMs
    exit $LASTEXITCODE
}

if (-not $Caddy) {
    $localCaddy = Join-Path $PSScriptRoot 'borda-cdn/caddy.exe'
    $Caddy = if (Test-Path -LiteralPath $localCaddy) { $localCaddy } else { 'caddy' }
}
$caddyExe = @(Get-Command $Caddy -CommandType Application | Select-Object -ExpandProperty Source)[0]
$config = Join-Path $PSScriptRoot 'borda-cdn/Caddyfile'
$previousHash = $env:CDN_PASSWORD_HASH
$origin = $null

try {
    if (-not $env:CDN_PASSWORD_HASH) {
        $env:CDN_PASSWORD_HASH = & $caddyExe hash-password --plaintext '1234'
        if ($LASTEXITCODE -ne 0 -or -not $env:CDN_PASSWORD_HASH) {
            throw 'O Caddy nao conseguiu gerar a senha de demonstracao.'
        }
    }
    $originLog = Join-Path ([IO.Path]::GetTempPath()) "redelab-origem-$PID.log"
    $startupLog = Join-Path ([IO.Path]::GetTempPath()) "redelab-pronto-$PID.log"
    $origin = Start-Process -FilePath $pythonExe -WindowStyle Hidden -PassThru `
        -ArgumentList @('-u', ('"' + $originFile + '"'), '--atraso-ms', $AtrasoMs) `
        -RedirectStandardError $originLog -RedirectStandardOutput $startupLog
    $deadline = [DateTime]::UtcNow.AddSeconds(5)
    while ((Get-Item -LiteralPath $startupLog).Length -eq 0) {
        if ($origin.HasExited -or [DateTime]::UtcNow -ge $deadline) {
            throw "A origem nao iniciou. Consulte $originLog."
        }
        Start-Sleep -Milliseconds 100
    }

    Write-Host 'Player: https://cdn.poli.upe.br:8443/player.html'
    Write-Host 'Alternativa local: https://localhost:8443/player.html'
    Write-Host "Log da origem: $originLog"
    Write-Host 'Pressione Ctrl+C para encerrar.'
    & $caddyExe run --config $config --adapter caddyfile
    if ($LASTEXITCODE -ne 0) { throw "Caddy encerrou com codigo $LASTEXITCODE." }
} finally {
    if ($origin -and -not $origin.HasExited) { Stop-Process -InputObject $origin }
    $env:CDN_PASSWORD_HASH = $previousHash
}
