#include <stdio.h>
#include <string.h>
#include "driver/sdmmc_host.h"
#include "esp_vfs_fat.h"
#include "sdmmc_cmd.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

// Synthetic test media only. A card without the expected marker is never written.
static bool matches(const char *path, const char *expected) {
    char buf[32];
    FILE *f = fopen(path, "rb");
    if (!f) return false;
    size_t n = fread(buf, 1, sizeof(buf), f);
    fclose(f);
    return n == strlen(expected) && !memcmp(buf, expected, n);
}

void app_main(void) {
    sdmmc_host_t host = SDMMC_HOST_DEFAULT();
    host.slot = SDMMC_HOST_SLOT_1;
    host.max_freq_khz = SDMMC_FREQ_DEFAULT;
    sdmmc_slot_config_t pins = SDMMC_SLOT_CONFIG_DEFAULT();
    pins.width = 1;
    pins.clk = 14;
    pins.cmd = 15;
    pins.d0 = 2;
    pins.flags |= SDMMC_SLOT_FLAG_INTERNAL_PULLUP;
    esp_vfs_fat_sdmmc_mount_config_t opts = {.max_files = 3, .format_if_mount_failed = false};
    sdmmc_card_t *card;
    esp_err_t rc = esp_vfs_fat_sdmmc_mount("/sd", &host, &pins, &opts, &card);
    if (rc != ESP_OK) {
        printf("SLOT NO_MEDIA %d\n", rc);
        return;
    }
    if (!matches("/sd/KEEP.TXT", "protected")) {
        printf("SLOT FOREIGN\n");
        goto out;
    }
    const char *path = "/sd/PROBE.TXT";
    const char *payload = "EspVex SDMMC";
    if (matches(path, payload)) {
        printf("SLOT RESTORED\n");
    } else {
        FILE *f = fopen(path, "wb");
        bool ok = f && fwrite(payload, 1, strlen(payload), f) == strlen(payload);
        if (f && fclose(f)) ok = false;
        printf("SLOT %s\n", ok && matches(path, payload) ? "COMMITTED" : "REJECTED");
    }
    printf("SLOT CHECK\n");
    vTaskDelay(pdMS_TO_TICKS(300));
    static uint32_t sector[128];
    rc = sdmmc_read_sectors(card, sector, 0, 1);
    printf("SLOT %s\n", rc == ESP_OK ? "PRESENT" : "REMOVED");
out:
    esp_vfs_fat_sdcard_unmount("/sd", card);
    printf("SLOT END\n");
}
