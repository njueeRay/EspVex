#pragma once
#include "esp_vfs_fat.h"
#include "driver/sdmmc_host.h"
#include "sdmmc_cmd.h"

#ifndef VOICE_BENCH
static bool mount_card(void) {
    sdmmc_host_t host = SDMMC_HOST_DEFAULT();
    host.slot = SDMMC_HOST_SLOT_1;
    sdmmc_slot_config_t pins = SDMMC_SLOT_CONFIG_DEFAULT();
    pins.width = 1;
    pins.clk = ESPVEX_SDCLK;
    pins.cmd = ESPVEX_CMD;
    pins.d0 = ESPVEX_D0;
    pins.flags |= SDMMC_SLOT_FLAG_INTERNAL_PULLUP;
    esp_vfs_fat_sdmmc_mount_config_t opts = {.max_files = 3, .format_if_mount_failed = false};
    sdmmc_card_t *card;
    return esp_vfs_fat_sdmmc_mount("/sd", &host, &pins, &opts, &card) == ESP_OK;
}
#else
// Isolated hardware fixture. Only drive 0 backed by private SRAM is formatted.
// Never register an SD host, activate the microphone or enable the amplifier.
#include "diskio_impl.h"
#define SECTORS 128
static uint8_t *disk;
static DSTATUS status(BYTE p) { return 0; }
static DRESULT load(BYTE p, BYTE *buf, DWORD sector, UINT n) {
    if (sector >= SECTORS || n > SECTORS-sector) return RES_PARERR;
    memcpy(buf, disk + sector*512, n*512);
    return RES_OK;
}
static DRESULT store(BYTE p, const BYTE *buf, DWORD sector, UINT n) {
    if (sector >= SECTORS || n > SECTORS-sector) return RES_PARERR;
    memcpy(disk + sector*512, buf, n*512);
    return RES_OK;
}
static DRESULT ioctl_ram(BYTE p, BYTE cmd, void *buf) {
    switch (cmd) {
        case CTRL_SYNC: break;
        case GET_SECTOR_COUNT: *(DWORD *)buf = SECTORS; break;
        case GET_SECTOR_SIZE: *(WORD *)buf = 512; break;
        case GET_BLOCK_SIZE: *(DWORD *)buf = 1; break;
        default: return RES_PARERR;
    }
    return RES_OK;
}
static bool mount_card(void) {
    static const ff_diskio_impl_t ops = {status, status, load, store, ioctl_ram};
    BYTE drive;
    if (ff_diskio_get_drive(&drive) != ESP_OK || drive != 0) return false;
    disk = calloc(SECTORS, 512);
    if (!disk) return false;
    ff_diskio_register(drive, &ops);
    FATFS *fs;
    esp_vfs_fat_conf_t conf = {"/sd", "0:", 3};
    if (esp_vfs_fat_register_cfg(&conf, &fs) != ESP_OK) return false;
    MKFS_PARM params = {.fmt=FM_FAT|FM_SFD, .n_root=32, .au_size=512};
    uint8_t scratch[1024];
    return f_mkfs("0:", &params, scratch, sizeof(scratch)) == FR_OK && f_mount(fs,"0:",1) == FR_OK;
}
#endif
