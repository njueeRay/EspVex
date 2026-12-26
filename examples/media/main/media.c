#include "espvex_board.h"
#include <stdio.h>
#include <fcntl.h>
#include <unistd.h>
#include <errno.h>
#include <string.h>
#include <sys/stat.h>
#include "driver/i2s_std.h"
#include "driver/sdmmc_host.h"
#include "esp_vfs_fat.h"
#include "sdmmc_cmd.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

void display_start(void);
#ifdef ESPVEX_SZP
void speaker(bool enabled);
#endif
#define FINAL "/sd/TAKE.WAV"
#define TEMP "/sd/TAKE.TMP"
#define BLOCKS 8
#define BYTES 640

// Fixed PCM format for this synthetic fixture only.
static const struct __attribute__((packed)) {
    char riff[4];
    uint32_t size;
    char wave[8];
    uint32_t fmt_size;
    uint16_t codec, channels;
    uint32_t rate, bytes_per_second;
    uint16_t align, bits;
    char data[4];
    uint32_t length;
} header = {"RIFF", 36 + BLOCKS*BYTES, "WAVEfmt ", 16, 1, 2, 16000, 64000,
            4, 16, "data", BLOCKS*BYTES};

static i2s_chan_handle_t sound(bool play) {
    i2s_chan_handle_t ch;
    i2s_chan_config_t cfg = I2S_CHANNEL_DEFAULT_CONFIG(I2S_NUM_0, I2S_ROLE_MASTER);
    cfg.dma_frame_num = 160;
    ESP_ERROR_CHECK(i2s_new_channel(&cfg, play ? &ch : NULL, play ? NULL : &ch));
    i2s_std_config_t std = {
        .clk_cfg = I2S_STD_CLK_DEFAULT_CONFIG(16000),
        .slot_cfg = I2S_STD_PHILIPS_SLOT_DEFAULT_CONFIG(I2S_DATA_BIT_WIDTH_16BIT, I2S_SLOT_MODE_STEREO),
#ifdef ESPVEX_SZP
        .gpio_cfg = {.mclk = ESPVEX_MCLK, .bclk = ESPVEX_BCLK, .ws = ESPVEX_WS, .dout = ESPVEX_DOUT, .din = ESPVEX_DIN},
#else
        .gpio_cfg = {.mclk = I2S_GPIO_UNUSED, .bclk = 4, .ws = 5, .dout = 6, .din = 7},
#endif
    };
    ESP_ERROR_CHECK(i2s_channel_init_std_mode(ch, &std));
    ESP_ERROR_CHECK(i2s_channel_enable(ch));
    return ch;
}

static void stop(i2s_chan_handle_t ch) {
    ESP_ERROR_CHECK(i2s_channel_disable(ch));
    ESP_ERROR_CHECK(i2s_del_channel(ch));
}

static bool transfer(FILE *file, bool play) {
    static uint8_t block[BYTES];
    i2s_chan_handle_t ch = sound(play);
#ifdef ESPVEX_SZP
    if (play) speaker(true);
#endif
    bool ok = true;
    for (int i = 0; i < BLOCKS && ok; ++i) {
        size_t count = 0;
        if (play) {
            ok = fread(block, 1, BYTES, file) == BYTES &&
                i2s_channel_write(ch, block, BYTES, &count, 500) == ESP_OK && count == BYTES;
        } else {
            ok = i2s_channel_read(ch, block, BYTES, &count, 500) == ESP_OK &&
                count == BYTES && fwrite(block, 1, BYTES, file) == BYTES && !fflush(file);
            if (ok && i == 0) {
                if (fsync(fileno(file))) { ok = false; break; }
                printf("MEDIA RECORDING\n");
                vTaskDelay(pdMS_TO_TICKS(20));
            }
        }
    }
    if (play) vTaskDelay(pdMS_TO_TICKS(150));
    stop(ch);
#ifdef ESPVEX_SZP
    if (play) speaker(false);
#endif
    return ok;
}

// Only recover whole blocks of our deterministic stereo fixture. Never
// modify the source or replace an existing recording.
static bool recover(off_t size) {
    static uint8_t data[sizeof(header) + BLOCKS*BYTES];
    if (size < sizeof(header)+BYTES || size >= sizeof(data) ||
        (size-sizeof(header)) % BYTES) return false;
    FILE *f = fopen(TEMP, "rb");
    if (!f) return false;
    bool valid = fread(data, 1, size, f) == size && !memcmp(data, &header, sizeof(header));
    fclose(f);
    if (!valid) return false;
    for (size_t i = sizeof(header); i < size; i += 4) {
        int16_t pair[2];
        memcpy(pair, data+i, sizeof(pair));
        if (pair[0] < 1234 || pair[0] > 11233 || pair[1] != -2345) return false;
    }
    uint32_t length = size-8;
    memcpy(data+4, &length, 4);
    length = size-sizeof(header);
    memcpy(data+40, &length, 4);
    const char *path = "/sd/REPAIR.WAV";
    f = fopen(path, "rb");
    if (f) {
        for (int i=0; i<size; i++) if (fgetc(f)!=data[i]) { fclose(f); return false; }
        valid = fgetc(f)==EOF && !ferror(f);
        fclose(f);
        if (!valid) return false;
    } else {
        uint64_t total, available;
        if (errno != ENOENT) return false;
        const char *stage = "/sd/REPAIR.NEW";
        f = fopen(stage, "rb");
        if (f) {
            // Only resume a fully synced file matching this card's source.
            for (int i=0; i<size; i++) if (fgetc(f)!=data[i]) { fclose(f); return false; }
            valid = fgetc(f)==EOF && !ferror(f);
            fclose(f);
            if (!valid) return false;
        } else {
            if (errno != ENOENT || esp_vfs_fat_info("/sd", &total, &available) != ESP_OK ||
                available < size) return false;
            int fd = open(stage, O_WRONLY | O_CREAT | O_EXCL, 0600);
            if (fd < 0) return false;
            valid = write(fd, data, size)==size && !fsync(fd);
            if (close(fd) || !valid) return false;
            printf("MEDIA STAGED\n");
            vTaskDelay(pdMS_TO_TICKS(20));
        }
        if (rename(stage, path)) return false;
    }
    printf("MEDIA REPAIRED %u\n", (unsigned)length);
    return true;
}

static bool process(void) {
    char marker[10];
    FILE *f = fopen("/sd/KEEP.TXT", "rb");
    if (!f) return false;
    bool valid = fread(marker, 1, sizeof(marker), f) == 9 && !memcmp(marker, "protected", 9);
    fclose(f);
    if (!valid) return false;
    f = fopen(FINAL, "rb");
    if (f) {
        struct stat info;
        uint8_t raw[sizeof(header)];
        bool ok = !stat(FINAL, &info) && info.st_size == sizeof(header) + BLOCKS*BYTES &&
            fread(raw, 1, sizeof(raw), f) == sizeof(raw) && !memcmp(raw, &header, sizeof(raw))
            && transfer(f, true) && fgetc(f) == EOF;
        fclose(f);
        if (ok) printf("MEDIA PLAYED\n");
        return ok;
    }
    struct stat st;
    if (!stat(FINAL, &st) || errno != ENOENT) return false;
    if (!stat(TEMP, &st)) return recover(st.st_size);
    if (errno != ENOENT) return false;
    f = fopen(TEMP, "wb");
    if (!f) return false;
    bool ok = fwrite(&header, 1, sizeof(header), f) == sizeof(header) && transfer(f, false);
    if (fclose(f)) ok = false;
    if (ok && !rename(TEMP, FINAL)) {
        printf("MEDIA SAVED\n");
        return true;
    }
    return false;
}

void app_main(void) {
    display_start();
    for (int attempt = 0; attempt < 2; attempt++) {
        sdmmc_host_t host = SDMMC_HOST_DEFAULT();
        host.slot = SDMMC_HOST_SLOT_1;
        sdmmc_slot_config_t pins = SDMMC_SLOT_CONFIG_DEFAULT();
        pins.width = 1;
#ifdef ESPVEX_SZP
        pins.clk = ESPVEX_SDCLK;
        pins.cmd = ESPVEX_CMD;
        pins.d0 = ESPVEX_D0;
#else
        pins.clk = 14;
        pins.cmd = 15;
        pins.d0 = 16;
#endif
        pins.flags |= SDMMC_SLOT_FLAG_INTERNAL_PULLUP;
        esp_vfs_fat_sdmmc_mount_config_t opts = {.max_files = 3, .format_if_mount_failed = false};
        sdmmc_card_t *card;
        if (esp_vfs_fat_sdmmc_mount("/sd", &host, &pins, &opts, &card) == ESP_OK) {
            bool ok = process();
            ESP_ERROR_CHECK(esp_vfs_fat_sdcard_unmount("/sd", card));
            if (ok) return;
        }
        if (!attempt) {
            printf("MEDIA REMOUNT\n");
            vTaskDelay(pdMS_TO_TICKS(300));
        }
    }
    printf("MEDIA FAILED\n");
}
