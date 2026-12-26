param([string]$ExampleBuild)
$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$node=(Get-Command node.exe).Source
$license=Join-Path (Split-Path $node) 'LICENSE'
if(!(Test-Path $license) -or (& $node -p "process.versions.node.split('.')[0]") -ne '22'){throw 'Use a complete Node.js 22 distribution with LICENSE'}
$version=git rev-parse --short=12 HEAD
if($LASTEXITCODE){throw 'Expected a Git checkout'}
$label="EspVex-$version-win-"+(& $node -p 'process.arch')
if($ExampleBuild){$label+='-local-demo'}
$base=Join-Path $PWD ".local/packages/$label"
if(Test-Path $base){throw 'Build already exists. Keep it and use a new revision.'}
$root=Join-Path $base 'EspVex'
New-Item -ItemType Directory -Path $root|Out-Null
git archive --format=tar -o "$base/source.tar" HEAD -- LICENSE VERSION example examples packs sdk boards drivers models web tools plugins workbench.mjs serve.mjs tests/firmware.mjs tests/fabric.mjs tests/load.mjs tests/parallel.mjs tests/slot.mjs tests/loop.mjs tests/media.mjs tests/tilt.mjs
if($LASTEXITCODE){throw 'git archive'}
tar -xf "$base/source.tar" -C $root
if($LASTEXITCODE){throw 'extract'}
Copy-Item -LiteralPath $node -Destination "$root/node.exe"
Copy-Item -LiteralPath $license -Destination "$root/NODE-LICENSE.txt"
Copy-Item packaging/portable.md "$root/README.md"
if($ExampleBuild){
  & $node "$root/tools/import.mjs" $ExampleBuild demo
  if($LASTEXITCODE){throw 'demo import'}
  $meta=Get-Content "$root/.local/images/demo.json" -Raw|ConvertFrom-Json
  if($meta.project -ne 'edge_probe' -or $meta.chip -ne 'esp32c3'){throw 'expected a public C3 example'}
  Move-Item -LiteralPath "$root/.local/images" -Destination "$root/demo"
}
Set-Content -LiteralPath "$root/EspVex.cmd" -Encoding Ascii -Value @(
  '@echo off','"%~dp0node.exe" --no-liftoff --no-wasm-lazy-compilation "%~dp0tools\cli.mjs" %*','exit /b %errorlevel%'
)
if(!$ExampleBuild){
  & $node packaging/spdx.mjs $root
  if($LASTEXITCODE){throw 'SPDX inventory failed'}
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip=Join-Path $base "$label.zip"
[IO.Compression.ZipFile]::CreateFromDirectory($root,$zip,[IO.Compression.CompressionLevel]::Optimal,$true)
(Get-FileHash $zip -Algorithm SHA256).Hash|Set-Content "$zip.sha256" -Encoding Ascii
Write-Output $zip
