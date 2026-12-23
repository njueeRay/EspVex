param([Parameter(Mandatory=$true)][string]$Directory)
$ErrorActionPreference='Stop'
$version=(Get-Content -LiteralPath "$PSScriptRoot/../VERSION" -Raw).Trim()
$expected=@("EspVex-$version-win-x64-Setup.exe","EspVex-$version-win-x64.zip","EspVex-$version-linux-x64.tar.gz","thermometer.json")
$files=@(Get-ChildItem -LiteralPath $Directory -Force | Where-Object Name -ne 'SHA256SUMS')
if($files.Count -ne $expected.Count -or (Compare-Object $expected $files.Name -CaseSensitive)){
  throw "Unexpected release assets: $($files.Name -join ', ')"
}
$rows=foreach($f in ($files|Sort-Object Name)){
  if($f.PSIsContainer -or $f.LinkType -or !$f.Length){throw "Invalid asset $($f.Name)"}
  (Get-FileHash -LiteralPath $f.FullName -Algorithm SHA256).Hash.ToLowerInvariant()+'  '+$f.Name
}
[IO.File]::WriteAllText((Join-Path (Resolve-Path -LiteralPath $Directory).Path 'SHA256SUMS'),($rows -join "`n")+"`n",[Text.Encoding]::ASCII)
