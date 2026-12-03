# Creates .env.local by asking for each value, one at a time.
# Handy over SSH / on a phone, where pasting multi-line text is fragile.
#
#   powershell -ExecutionPolicy Bypass -File scripts\setup-env.ps1
#
# Values are written to .env.local only (git-ignored) and never printed.
param(
  [string]$Path = (Join-Path (Split-Path $PSScriptRoot -Parent) ".env.local")
)
$ErrorActionPreference = "Stop"

if (Test-Path $Path) {
  $answer = Read-Host ".env.local already exists. Overwrite it? (y/N)"
  if ($answer -ne "y") { Write-Host "Nothing changed."; exit 0 }
}

$keys = @(
  @{ Name = "NEXT_PUBLIC_SUPABASE_URL";      Hint = "Supabase Project URL (https://xxxx.supabase.co)" },
  @{ Name = "NEXT_PUBLIC_SUPABASE_ANON_KEY"; Hint = "Supabase anon / publishable key" },
  @{ Name = "SUPABASE_SERVICE_ROLE_KEY";     Hint = "Supabase service_role / secret key" },
  @{ Name = "ADMIN_PASSWORD";                Hint = "Password for /admin (make one up)" }
)

$lines = foreach ($k in $keys) {
  do {
    Write-Host ""
    Write-Host $k.Hint
    # Trim spaces and accidental quotes (straight or curly, as phone keyboards add them).
    $value = (Read-Host $k.Name).Trim().Trim([char[]]@('"', "'", 0x2018, 0x2019, 0x201C, 0x201D))
    if (-not $value) { Write-Host "  Empty - please paste the value." -ForegroundColor Yellow }
  } while (-not $value)

  if ($k.Name -eq "NEXT_PUBLIC_SUPABASE_URL") {
    $value = ($value.TrimEnd("/") -replace "/(rest|auth|realtime|storage)/v[0-9]+$", "")
    if ($value -notmatch '^https://') {
      Write-Host "  Warning: URL should start with https://" -ForegroundColor Yellow
    }
  }
  "$($k.Name)=$value"
}

# UTF-8 without BOM: a BOM would corrupt the first variable name.
[IO.File]::WriteAllLines($Path, [string[]]$lines)
Write-Host ""
Write-Host "Saved $Path ($($lines.Count) values, not shown)." -ForegroundColor Green
Write-Host "Restart 'npm run dev' so Next.js picks it up."
