$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$zip=(& ./tools/portable.ps1 | Select-Object -Last 1)
if((Get-Content "$zip.sha256") -ne (Get-FileHash $zip).Hash){throw 'ZIP digest'}
$out=Join-Path (Split-Path $zip) 'smoke test'
$release=(& ./packaging/build.ps1 -Zip $zip|Select-Object -Last 1)
$version=(Get-Content VERSION -Raw).Trim()
$setup=Join-Path $release "EspVex-$version-win-x64-Setup.exe"
& $setup $out
if($LASTEXITCODE){throw 'Installer'}
$launcher=Join-Path $out 'EspVex.cmd'
$before=(Get-FileHash $launcher).Hash
& $setup $out
if(!$LASTEXITCODE -or (Get-FileHash $launcher).Hash -ne $before){throw 'Overwrite guard'}
$global:LASTEXITCODE=0
Push-Location $out
$previous=$env:PATH
try{
  $env:PATH="$env:SystemRoot\System32"
  if(Test-Path .local){throw 'Unexpected local data'}
  & ./node.exe tests/fabric.mjs
  if($LASTEXITCODE){throw 'Stand-alone fabric'}
  $plugin=Join-Path $release 'thermometer.json'
  & ./node.exe tools/plugin.mjs install $plugin (Get-FileHash $plugin).Hash
  if($LASTEXITCODE){throw 'Install plugin'}
  & ./node.exe tools/plugin.mjs remove virtual.temp
  if($LASTEXITCODE){throw 'Remove plugin'}
  Write-Output 'SETUP PASS'
  $env:ESPVEX_IDLE_SECONDS='2'
  & ./node.exe tools/portable.mjs
  if($LASTEXITCODE){throw 'Standalone server'}
}finally{
  $env:PATH=$previous
  Pop-Location
}
