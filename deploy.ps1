# MindForge one-step deploy to GitHub Pages (free, permanent HTTPS).
# Prerequisite (once): a PUBLIC repository (GitHub Pages is free only for public repos) with Pages set to the gh-pages branch
# Then run:  powershell -ExecutionPolicy Bypass -File .\deploy.ps1
param([string]$Owner = "chess0master1-lang", [string]$Repo = "MindForge")
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
npm run build
if ($LASTEXITCODE -ne 0) { throw "Build failed" }
$remote = "https://github.com/$Owner/$Repo.git"
if (-not (git remote 2>$null | Select-String -Quiet "^origin$")) { git remote add origin $remote }
git branch -M main
git push -u origin main
# Publish the built site to the gh-pages branch (GitHub enables Pages for it automatically).
$tmp = Join-Path $env:TEMP "mindforge-pages"
if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }
Copy-Item -Recurse dist $tmp
New-Item -ItemType File -Path (Join-Path $tmp ".nojekyll") | Out-Null
Push-Location $tmp
git init -q; git checkout -q -b gh-pages; git add -A; git commit -qm "Deploy MindForge`n`nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"; git push -f $remote gh-pages
Pop-Location
Write-Host "Deployed. Your app will be live in about a minute at: https://$Owner.github.io/$Repo/"
