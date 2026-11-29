# Alternative free host: Cloudflare Pages. Requires a free Cloudflare account; the first run opens a browser login.
Set-Location $PSScriptRoot
npm run build
npx wrangler@3 pages deploy dist --project-name mindforge --branch main
