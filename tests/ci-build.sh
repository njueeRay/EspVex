#!/usr/bin/env bash
set -euo pipefail
case "$1" in 1|2) ;; *) exit 64 ;; esac
export IDF_COMPONENT_MANAGER=0 CMAKE_BUILD_PARALLEL_LEVEL=2
cmake -G Ninja -S example -B .local/build \
  -DPYTHON="$(command -v python)" -DIDF_TARGET=esp32c3 \
  -DSDKCONFIG="$PWD/.local/build/sdkconfig" \
  -DEDGE_FACTOR="$1" -DPROJECT_VER="1.0.$1"
ninja -C .local/build -j2
