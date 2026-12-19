param([ValidateRange(1024,65535)] [int] $Port = 8000)
$ErrorActionPreference = 'Stop'
if ($Port -eq 5173) { throw 'The backend and React must use separate ports.' }
$old = $env:MEMORYLOOP_PORT
Push-Location (Join-Path $PSScriptRoot 'REACT_MEMORYLOOP')
try {
    $env:MEMORYLOOP_PORT = "$Port"
    if (-not (Test-Path 'node_modules/.bin/vite.cmd')) {
        & npm.cmd ci
        if ($LASTEXITCODE -ne 0) { throw 'npm ci failed.' }
    }
    & npm.cmd run dev
} finally {
    Pop-Location
    $env:MEMORYLOOP_PORT = $old
}
