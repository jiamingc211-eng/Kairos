$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Set-Location (Split-Path -Parent $PSScriptRoot)

$pkg = Get-Content -Raw -Path 'package.json' -Encoding UTF8 | ConvertFrom-Json
$ver = $pkg.version

Write-Host "====================================================" -ForegroundColor Cyan
Write-Host "  Kairos Auto-Release Script (v$ver)" -ForegroundColor Cyan
Write-Host "====================================================" -ForegroundColor Cyan
Write-Host ""

$changes = git status --porcelain
if ($changes) {
  Write-Host "[1/3] Committing local changes..." -ForegroundColor Green
  git add .
  git commit -m "Release Kairos v$ver"
} else {
  Write-Host "[1/3] Working tree clean, skipping commit." -ForegroundColor Yellow
}

Write-Host "[2/3] Tagging v$ver ..." -ForegroundColor Green
git tag -f "v$ver"

Write-Host "[3/3] Pushing main branch and tag v$ver to GitHub..." -ForegroundColor Green
git push -u origin main
git push origin "v$ver" --force

Write-Host ""
Write-Host "Done! Cloud build & release progress:" -ForegroundColor Green
Write-Host "https://github.com/jiamingc211-eng/Kairos/actions" -ForegroundColor Cyan
Write-Host "https://github.com/jiamingc211-eng/Kairos/releases" -ForegroundColor Cyan
