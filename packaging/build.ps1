param([Parameter(Mandatory=$true)][string]$Zip)
$ErrorActionPreference='Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$Zip=(Resolve-Path -LiteralPath $Zip).Path
if((Split-Path $Zip -Leaf) -notmatch '^EspVex-[0-9a-f]{12}-win-x64\.zip$'){throw 'Generic x64 package required'}
if((Get-FileHash $Zip).Hash -ne (Get-Content "$Zip.sha256" -Raw).Trim()){throw 'Package digest'}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive=[IO.Compression.ZipFile]::OpenRead($Zip)
try{
  foreach($entry in $archive.Entries){
    $key=$entry.FullName.Replace('\','/')
    if($key -notmatch '^EspVex/' -or $key -match '(\.local|\.git|\.elf$|\.wasm$|\.bin$|\.pem$|\.key$|\.env|\.log$|\.vcd$|/demo/|\.map$|\.pdb$)'){throw "Unexpected entry $key"}
    if($key -match '\.exe$' -and $key -ne 'EspVex/node.exe'){throw 'Unexpected binary'}
  }
}finally{$archive.Dispose()}
$out=Join-Path (Split-Path $Zip) 'release'
New-Item -ItemType Directory -Path $out|Out-Null
$version=(Get-Content VERSION -Raw).Trim()
if($version -notmatch '^\d+\.\d+\.\d+$' -or !(Select-String -Path packaging/Setup.cs -SimpleMatch "EspVex-$version`"")){throw 'Version mismatch'}
$exe=Join-Path $out "EspVex-$version-win-x64-Setup.exe"
$compiler=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $compiler /nologo /target:exe /platform:x64 /optimize+ /debug- /win32manifest:packaging\asInvoker.manifest /reference:System.IO.Compression.dll /reference:System.IO.Compression.FileSystem.dll /reference:System.Windows.Forms.dll "/resource:$Zip,payload.zip" "/resource:$Zip.sha256,payload.sha256" "/out:$exe" packaging\Setup.cs | Out-Host
if($LASTEXITCODE){throw 'Compiler'}
Copy-Item $Zip "$out/EspVex-$version-win-x64.zip"
Copy-Item plugins/thermometer.json "$out/thermometer.json"
$hashes=Get-ChildItem $out -File|Sort-Object Name|ForEach-Object { (Get-FileHash $_.FullName).Hash.ToLowerInvariant()+'  '+$_.Name }
($hashes -join "`n")|Set-Content "$out/SHA256SUMS" -Encoding Ascii
Write-Output $out
