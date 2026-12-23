param([ValidateSet(1,2)][int]$Factor=1,[string]$Name="edge$Factor")
$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot/.."
if(!$env:IDF_PATH -or !$env:IDF_PYTHON_ENV_PATH){throw 'Activate ESP-IDF first'}
$env:IDF_COMPONENT_MANAGER='0'
$env:CMAKE_BUILD_PARALLEL_LEVEL='2'
$build="$PWD\.local\build"
$py="$env:IDF_PYTHON_ENV_PATH\Scripts\python.exe"
& cmake -G Ninja -S example -B $build "-DPYTHON=$py" -DIDF_TARGET=esp32c3 "-DSDKCONFIG=$build/sdkconfig" "-DEDGE_FACTOR=$Factor" "-DPROJECT_VER=1.0.$Factor"
if($LASTEXITCODE){throw 'configure'}
& ninja -C $build -j2
if($LASTEXITCODE){throw 'compile'}
& node tools/import.mjs $build $Name
if($LASTEXITCODE){throw 'import'}
& node --no-liftoff --no-wasm-lazy-compilation tools/debug.mjs "edge.direct-$Name"
if($LASTEXITCODE){throw 'debug'}
