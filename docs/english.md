# EspVex · ESP32 firmware workbench

[中文](../README.md) · [Downloads](https://github.com/njueeRay/EspVex/releases/latest) · [Examples](examples.md) · [Architecture](architecture.md)

Run ESP32-C3, C6 and S3 firmware on a local workbench powered by [Espressif esp-emulator](https://github.com/espressif/esp-emulator). EspVex is independently maintained. The UI is primarily in Chinese.

## Reproduce a public board

Run `./espvex test --board szp-s3` to replay a sensor disconnect and recovery. Open `./espvex studio --board szp-s3` to inspect the buses. With ESP-IDF 5.4.2 activated, run `./espvex test --board szp-s3 --firmware` for five frame checks. The [S3 reference](boards/szp.md) covers QMI8658A, expander chip select and active-low backlight. Audio identity reads do not validate sound. Use [board packs](boards/packs.md) to share data-only designs.

## Record and replay on the same board

With ESP-IDF activated, use `./espvex test --board szp-s3 --media` to build the recorder and test recovery. Start `./espvex run --board szp-s3 --media`, click the display to record, then click again to reboot with the same virtual card. Look for MEDIA SAVED and MEDIA PLAYED. The firmware reads the IMU, touch controller and codec IDs. The simulator compares digital PCM and checks amplifier enable. The analog microphone and speaker remain outside the model.

Use `./espvex board report szp-s3` for a path-free replay report. The [control mapping guide](boards/packs.md) covers polarity, GPIO and expander wiring. Existing tilt-only exports still work with --firmware.

## Try two I²C buses offline

Verify your [release](../packaging/release.md), then install or unpack into a new directory. Linux x64 requires glibc. On Windows x64 replace `./espvex` with `.\EspVex.cmd` in PowerShell.

~~~sh
./espvex test
./espvex studio
~~~

Expect FABRIC PASS and PARALLEL PASS. Open [Studio](http://127.0.0.1:42892/studio) and select **运行** (Run). The first transaction writes a byte. Two reads from the same address on different buses should return **12** and **ff**. No board, global Node installation or ESP-IDF is needed. Stop with Ctrl+C.

## Run firmware

In an activated ESP-IDF 5.4.2 shell with CMake, Ninja, curl, tar and the S3 compiler, use a path without spaces. The separate runtime download is pinned to 1.6.0.

~~~sh
./espvex install
./espvex doctor firmware --json
./espvex test media
~~~

Look for REPAIR RESTART PASS. Run `./espvex run media` for an interactive [session](http://127.0.0.1:42892/). The fixture uses a synthetic card and stereo markers. It tests logical behavior, not physical timing. Use only trusted local projects.

From source use Node 22 and substitute `node --no-liftoff --no-wasm-lazy-compilation tools/cli.mjs` for the launcher. See the [board template](boards/button.json), [contribution guide](../CONTRIBUTING.md) and [security policy](../SECURITY.md). Never attach private binaries, identifiers or full traces to issues.
