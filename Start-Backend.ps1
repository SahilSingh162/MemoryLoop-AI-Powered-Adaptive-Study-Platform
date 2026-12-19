# Windows only. Run from the MemoryLoop folder, using Windows PowerShell.
param(
    [ValidateRange(1024,65535)] [int] $Port = 8000,
    [switch] $CheckOnly,
    [switch] $UpdateSecrets
)
$ErrorActionPreference = 'Stop'
if ($env:OS -ne 'Windows_NT') { throw 'This local launcher requires Windows.' }
if ($Port -eq 5173) { throw 'Port 5173 belongs to React.' }
$owners = @(Get-NetTCPConnection -State Listen |
    Where-Object { $_.LocalPort -eq $Port } |
    Select-Object -ExpandProperty OwningProcess -Unique)
if ($owners.Count -gt 0) {
    foreach ($ownerId in $owners) {
        $app = Get-CimInstance Win32_Process -Filter "ProcessId = $ownerId" -ErrorAction SilentlyContinue
        $name = 'Unidentified application'
        if ($app) { $name = $app.Name }
        if ($app.CommandLine -match 'com\.memoryloop\.MemoryLoopApplication\b|memoryloop-[^\s"]+\.jar') {
            $name = 'Likely MemoryLoop'
        }
        Write-Warning "Port $Port is occupied by $name (PID $ownerId)."
    }
    Write-Warning 'Nothing was stopped. Use Ctrl+C in the old backend terminal if you recognize it, or use another port for both launchers.'
    return
}
Write-Host "Port $Port is free."
if ($CheckOnly) { return }

$backend = Join-Path $PSScriptRoot 'BACKEND_MEMORYLOOP'
if (-not (Test-Path (Join-Path $backend 'pom.xml'))) { throw 'Place this script next to BACKEND_MEMORYLOOP.' }
if (-not (Get-Command mvn.cmd -ErrorAction SilentlyContinue)) { throw 'Install Maven or add its bin folder to PATH.' }
$folder = Join-Path $env:LOCALAPPDATA 'MemoryLoop'
$file = Join-Path $folder 'database-and-ai.xml'
$signingFile = Join-Path $folder 'signing-key.xml'
New-Item -ItemType Directory -Force -Path $folder | Out-Null

# PowerShell encrypts SecureString fields for this Windows account on this computer.
if ($UpdateSecrets -or -not (Test-Path $file)) {
    $user = Read-Host 'PostgreSQL login role (Enter for postgres)'
    if ([string]::IsNullOrWhiteSpace($user)) { $user = 'postgres' }
    $password = Read-Host 'PostgreSQL password' -AsSecureString
    $key = Read-Host 'Replacement Gemini API key' -AsSecureString
    if ($password.Length -eq 0 -or $key.Length -eq 0) { throw 'Both values are required.' }
    @{ Login = $user.Trim(); Password = $password; Gemini = $key } | Export-Clixml -LiteralPath $file
}
if (-not (Test-Path $signingFile)) {
    $bytes = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    $jwt = ConvertTo-SecureString -String ([Convert]::ToBase64String($bytes)) -AsPlainText -Force
    $jwt | Export-Clixml -LiteralPath $signingFile
    Write-Host 'Created a local signing key. Sign in again after startup.'
}

$config = Import-Clixml -LiteralPath $file
$jwt = Import-Clixml -LiteralPath $signingFile
function Get-MemoryLoopValue([System.Security.SecureString]$value) {
    return [System.Net.NetworkCredential]::new('', $value).Password
}
$old = @{}
foreach ($name in 'DB_USERNAME','DB_PASSWORD','GEMINI_API_KEY','JWT_SECRET','SERVER_PORT') {
    $old[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}
Push-Location $backend
try {
    $env:DB_USERNAME = $config.Login
    $env:DB_PASSWORD = Get-MemoryLoopValue $config.Password
    $env:GEMINI_API_KEY = Get-MemoryLoopValue $config.Gemini
    $env:JWT_SECRET = Get-MemoryLoopValue $jwt
    $env:SERVER_PORT = "$Port"
    & mvn.cmd spring-boot:run
    if ($LASTEXITCODE -ne 0) { throw 'Spring Boot stopped. Read the first error above.' }
} finally {
    Pop-Location
    foreach ($name in $old.Keys) {
        [Environment]::SetEnvironmentVariable($name, $old[$name], 'Process')
    }
}
