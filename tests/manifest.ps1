$ErrorActionPreference='Stop'
$version=(Get-Content -LiteralPath "$PSScriptRoot/../VERSION" -Raw).Trim()
$dir=Join-Path $PSScriptRoot "../.local/manifest-$([guid]::NewGuid())"
New-Item -ItemType Directory -Path $dir -Force|Out-Null
foreach($name in @("EspVex-$version-win-x64-Setup.exe","EspVex-$version-win-x64.zip","EspVex-$version-linux-x64.tar.gz","thermometer.json","SHA256SUMS")){
  Set-Content -LiteralPath "$dir/$name" -Value $name
}
& "$PSScriptRoot/../packaging/manifest.ps1" -Directory $dir
$lines=Get-Content -LiteralPath "$dir/SHA256SUMS"
if($lines.Count -ne 4){throw 'Missing assets'}
foreach($line in $lines){
  $digest,$name=$line -split '  ',2
  if($digest -ne (Get-FileHash -LiteralPath "$dir/$name").Hash){throw 'Bad digest'}
}
Set-Content -LiteralPath "$dir/extra" -Value 'not in release'
try{& "$PSScriptRoot/../packaging/manifest.ps1" -Directory $dir;throw 'Unexpected acceptance'}
catch{if($_.Exception.Message -notlike 'Unexpected release assets*'){throw}}
'MANIFEST PASS'
