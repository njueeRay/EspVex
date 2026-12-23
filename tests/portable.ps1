$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$zip=(& ./tools/portable.ps1 | Select-Object -Last 1)
if((Get-Content "$zip.sha256") -ne (Get-FileHash $zip).Hash){throw 'ZIP digest'}
$out=Join-Path (Split-Path $zip) 'smoke test'
Expand-Archive -LiteralPath $zip -DestinationPath $out
Push-Location (Join-Path $out 'EspVex')
$previous=$env:PATH
try{
  $env:PATH="$env:SystemRoot\System32"
  if(Test-Path .local){throw 'Unexpected local data'}
  & ./node.exe tests/fabric.mjs
  if($LASTEXITCODE){throw 'Stand-alone fabric'}
  $env:ESPVEX_IDLE_SECONDS='2'
  & ./node.exe tools/portable.mjs
  if($LASTEXITCODE){throw 'Standalone server'}
}finally{
  $env:PATH=$previous
  Pop-Location
}
