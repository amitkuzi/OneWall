# Synchronize local metadata from release.json; this never invents a release date.
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$meta = Get-Content -LiteralPath (Join-Path $repoRoot 'release.json') -Raw | ConvertFrom-Json
if ($meta.status -notin @('candidate', 'released')) { throw 'Unknown release status' }
if ($meta.status -eq 'released' -and -not $meta.release_date) { throw 'Actual release date required for a released version' }
if ($meta.status -eq 'candidate' -and $meta.release_date) { throw 'A candidate must not have a release date' }
$stamp = "v$($meta.version)"
if ($meta.status -eq 'candidate') { $stamp += '-candidate' }
$date = [string]$meta.release_date
$planned = [string]$meta.planned_date
$html = Join-Path $repoRoot 'index.html'
$utf8 = [Text.UTF8Encoding]::new($false)
$content = [IO.File]::ReadAllText($html)
$replacement = '<span class="ver" data-date="' + $date + '" data-status="' + $meta.status + '" data-planned-date="' + $planned + '">' + $stamp + '</span>'
$content = [regex]::Replace($content, '<span class="ver"[^>]*>[^<]+</span>', $replacement)
[IO.File]::WriteAllText($html, $content, $utf8)
$pkgPath = Join-Path $repoRoot 'package.json'
$pkg = Get-Content -LiteralPath $pkgPath -Raw | ConvertFrom-Json
$pkg.version = $meta.version
[IO.File]::WriteAllText($pkgPath, ($pkg | ConvertTo-Json -Depth 8) + [Environment]::NewLine, $utf8)
$stamp
