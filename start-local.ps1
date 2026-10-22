# start-local.ps1
# Sets execution policy for this session, copies .env, installs dependencies, and runs dev servers.
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope Process -Force
Push-Location -Path $PSScriptRoot

if (Test-Path .env.example -PathType Leaf) {
    Write-Host "Copying .env.example to .env"
    Copy-Item .env.example .env -Force
}

Write-Host "Running npm install..."
npm install
if ($LASTEXITCODE -ne 0) {
    Write-Host "npm install failed with exit code $LASTEXITCODE" -ForegroundColor Red
    Exit $LASTEXITCODE
}

Write-Host "Starting dev servers (npm run dev)..."
npm run dev

Pop-Location
