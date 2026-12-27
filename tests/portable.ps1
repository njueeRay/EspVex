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
  if((& $launcher --version) -ne $version){throw 'CLI version'}
  & $launcher doctor
  if($LASTEXITCODE){throw 'Offline diagnosis'}
  $previousData=$env:ESPVEX_DATA_HOME
  $env:ESPVEX_DATA_HOME=Join-Path (Split-Path $out) 'private data'
  try{
    & $launcher test --board szp-s3
    if($LASTEXITCODE -or (Test-Path .local)){throw 'Read-only workspace'}
    if(!(Get-ChildItem $env:ESPVEX_DATA_HOME -Filter cli.mjs -Recurse)){throw 'Missing workspace'}
  }finally{$env:ESPVEX_DATA_HOME=$previousData}
  $report=& $launcher doctor --json|ConvertFrom-Json
  if(!$report.ok -or $report.runtime -ne 'missing'){throw 'Expected empty cache'}
  New-Item -ItemType Directory -Path .local/runtime -Force|Out-Null
  Set-Content .local/runtime/package.json 'invalid'
  $report=& $launcher doctor debug --json|ConvertFrom-Json
  if($report.ok -or $report.runtime -ne 'modified'){throw 'Expected damaged cache'}
  & $launcher install README.md
  if(!$LASTEXITCODE -or (Get-Content .local/runtime/package.json) -ne 'invalid'){throw 'Archive rejection'}
  & $launcher doctor firmware
  if(!$LASTEXITCODE){throw 'Expected missing dependencies'}
  & $launcher unknown
  if(!$LASTEXITCODE){throw 'Unknown command accepted'}
  & $launcher board create lab-c6 c6-display
  if($LASTEXITCODE){throw 'Create board'}
  & $launcher board install lab-c6
  if($LASTEXITCODE){throw 'Install board'}
  & $launcher test --board lab-c6
  if($LASTEXITCODE){throw 'Run board'}
  $report=& $launcher board report lab-c6 | ConvertFrom-Json
  if($LASTEXITCODE -or !$report.ok -or $report.lastStep -ne 10){throw 'Report'}
  & $launcher board remove lab-c6
  if($LASTEXITCODE){throw 'Remove board'}
  & $launcher test
  if($LASTEXITCODE -or !(Test-Path examples/media/main/media.c)){throw 'CLI self test'}
  if(!(& $launcher examples | Select-String 'media')){throw 'Missing example'}
  foreach($asset in 'examples/voice/main/app.c','examples/gui/panel.c','tests/fetch-lvgl.mjs'){
    if(!(Test-Path $asset)){throw "Missing $asset"}
  }
  & ./node.exe tests/fabric.mjs
  if($LASTEXITCODE){throw 'Stand-alone fabric'}
  $plugin=Join-Path $release 'thermometer.json'
  & ./node.exe tools/plugin.mjs install $plugin (Get-FileHash $plugin).Hash
  if($LASTEXITCODE){throw 'Install plugin'}
  & ./node.exe tools/plugin.mjs remove virtual.temp
  if($LASTEXITCODE){throw 'Remove plugin'}
  Write-Output 'SETUP PASS'
  $env:ESPVEX_IDLE_SECONDS='2'
  Set-Content .local/active.json 'preserved'
  & $launcher studio
  if((Get-Content .local/active.json) -ne 'preserved'){throw 'Project isolation'}
  if($LASTEXITCODE){throw 'Standalone server'}
}finally{
  $env:PATH=$previous
  Pop-Location
}
