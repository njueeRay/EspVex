#include "espvex_board.h"

#include <stdbool.h>
#include <stdint.h>

// PCA9557 bit 2 keeps the camera asleep across every output transition.
static uint8_t outputs(bool selected, bool amp) {
    return 4 | ((selected != ESPVEX_SELECT_LOW) << ESPVEX_SELECT_BIT)
             | ((amp != ESPVEX_AMP_LOW) << ESPVEX_AMP_BIT);
}
#include <stdio.h>
#ifdef ESPVEX_EVENT_SOURCE
#include "esp_timer.h"
static unsigned sequence;
#ifdef ESPVEX_EV3
#define EVENT(fmt, ...) printf("EV3 %u %lld " fmt "\n", sequence++, (long long)esp_timer_get_time(), ##__VA_ARGS__)
#else
#define EVENT(fmt, ...) printf("EV2 %u %lld " fmt "\n", sequence++, (long long)esp_timer_get_time(), ##__VA_ARGS__)
#endif
#endif
#include "driver/i2c_master.h"
#include "driver/spi_master.h"
#include "driver/gpio.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

static i2c_master_dev_handle_t io, imu;
static spi_device_handle_t lcd;

static void write_reg(i2c_master_dev_handle_t device, uint8_t reg, uint8_t value) {
    uint8_t bytes[] = {reg, value};
    ESP_ERROR_CHECK(i2c_master_transmit(device, bytes, 2, 100));
}

static void send_bytes(int dc, const uint8_t *p, unsigned n) {
    ESP_ERROR_CHECK(gpio_set_level(ESPVEX_DC, dc));
    spi_transaction_t tx = {.length = n * 8, .tx_buffer = p};
    ESP_ERROR_CHECK(spi_device_polling_transmit(lcd, &tx));
}

static void command(uint8_t cmd) {
    send_bytes(0, &cmd, 1);
}

static void panel_init(void) {
    // Select the GPIO function explicitly, including pads shared with JTAG.
    ESP_ERROR_CHECK(gpio_reset_pin(ESPVEX_BL));
    ESP_ERROR_CHECK(gpio_reset_pin(ESPVEX_DC));
    ESP_ERROR_CHECK(gpio_set_direction(ESPVEX_BL, GPIO_MODE_OUTPUT));
    ESP_ERROR_CHECK(gpio_set_level(ESPVEX_BL, ESPVEX_BACKLIGHT_LOW));
    ESP_ERROR_CHECK(gpio_set_direction(ESPVEX_DC, GPIO_MODE_OUTPUT));
    spi_bus_config_t pins = {
        .mosi_io_num = ESPVEX_MOSI, .sclk_io_num = ESPVEX_CLK, .miso_io_num = -1,
        .quadwp_io_num = -1, .quadhd_io_num = -1,
    };
    spi_device_interface_config_t device = {
        .clock_speed_hz = 10000000, .mode = 2, .spics_io_num = -1, .queue_size = 1,
    };
#ifdef ESPVEX_MEDIA
    pins.max_transfer_sz = 7680;
    ESP_ERROR_CHECK(spi_bus_initialize(SPI3_HOST, &pins, SPI_DMA_CH_AUTO));
#else
    ESP_ERROR_CHECK(spi_bus_initialize(SPI3_HOST, &pins, SPI_DMA_DISABLED));
#endif
    ESP_ERROR_CHECK(spi_bus_add_device(SPI3_HOST, &device, &lcd));
    write_reg(io, 1, outputs(false, false)); // Camera asleep, PA off, display deselected
    write_reg(io, 3, 0xff ^ (4 | (1 << ESPVEX_SELECT_BIT) | (1 << ESPVEX_AMP_BIT)));
    // The deselected display must ignore this command.
    command(0x28);
    write_reg(io, 1, outputs(true, false));
    command(1);
    vTaskDelay(pdMS_TO_TICKS(150));
    command(0x11);
    vTaskDelay(pdMS_TO_TICKS(150));
    command(0x36);
    send_bytes(1, (uint8_t[]){0x60}, 1);
    command(0x3a);
    send_bytes(1, (uint8_t[]){0x55}, 1);
    command(0x21);
    command(0x29);
    ESP_ERROR_CHECK(gpio_set_level(ESPVEX_BL, !ESPVEX_BACKLIGHT_LOW));
}

#ifdef ESPVEX_MEDIA
#ifdef ESPVEX_SZP
static int direction;
void speaker(bool enabled) {
    write_reg(io, 1, outputs(true, enabled));
}

static void read_device(i2c_master_dev_handle_t dev, uint8_t reg, uint8_t *out, size_t len) {
    ESP_ERROR_CHECK(i2c_master_transmit_receive(dev, &reg, 1, out, len, 100));
}
#endif
// Twenty stripes, each requiring at least two DMA descriptors.
static void background(void) {
    static uint8_t stripe[7680] __attribute__((aligned(4)));
    command(0x2a);
    send_bytes(1, (uint8_t[]){0,0,1,63}, 4);
    command(0x2b);
    send_bytes(1, (uint8_t[]){0,0,0,239}, 4);
    command(0x2c);
    for (int y = 0; y < 240; y += 12) {
        for (int n = 0; n < 3840; n++) {
            int x = n % 320;
            int row = y + n / 320;
            unsigned color = ((x / 10) << 11) | ((row / 4) << 5) | ((x + row) & 31);
#ifdef ESPVEX_SZP
            if (row >= 104 && row < 136 && x >= 144 + direction*80 && x < 176 + direction*80)
                color = (uint16_t[]){0xf800,0x07e0,0x001f}[direction + 1];
#endif
            stripe[n*2] = color >> 8;
            stripe[n*2+1] = color;
        }
        send_bytes(1, stripe, sizeof(stripe));
    }
    printf("MEDIA DISPLAY\n");
}
#else
// A three-position indicator. One row per non-DMA transaction.
#ifdef ESPVEX_EVENT_SOURCE
static void bars(void) {
    uint8_t row[64];
    command(0x2a);
    send_bytes(1, (uint8_t[]){0,0,1,63}, 4);
    command(0x2b);
    send_bytes(1, (uint8_t[]){0,0,0,239}, 4);
    command(0x2c);
    for (int band = 0; band < 4; band++) {
        uint16_t color = (uint16_t[]){0xf800,0x0000,0x0000,0x001f}[band];
        for (int i = 0; i < 64; i += 2) {
            row[i] = color >> 8;
            row[i+1] = color;
        }
        for (int i = 0; i < 600; i++) send_bytes(1, row, sizeof(row));
    }
}
#endif

static void render(int active) {
    uint8_t row[64];
    for (int tile = 0; tile < 3; tile++) {
        int left = 64 + tile * 80;
        uint16_t color = tile == active ? (uint16_t[]){0xf800,0x07e0,0x001f}[tile] : 0x2104;
        for (int x = 0; x < 64; x += 2) {
            row[x] = color >> 8;
            row[x + 1] = color;
        }
        command(0x2a);
        send_bytes(1, (uint8_t[]){0,left,0,left+31}, 4);
        command(0x2b);
        send_bytes(1, (uint8_t[]){0,104,0,135}, 4);
        command(0x2c);
        for (int y = 0; y < 32; y++) send_bytes(1, row, sizeof(row));
    }
}

#endif
#ifdef ESPVEX_MEDIA
void display_start(void) {
#else
void app_main(void) {
#endif
    __asm__ volatile ("" : : "r"(ESPVEX_BSP_MARKER));
    i2c_master_bus_config_t cfg = {
        .i2c_port = I2C_NUM_0, .scl_io_num = ESPVEX_SCL, .sda_io_num = ESPVEX_SDA,
        .clk_source = I2C_CLK_SRC_DEFAULT, .glitch_ignore_cnt = 7,
        .flags.enable_internal_pullup = true,
    };
    i2c_master_bus_handle_t bus;
    ESP_ERROR_CHECK(i2c_new_master_bus(&cfg, &bus));
    i2c_device_config_t dev = {
        .dev_addr_length = I2C_ADDR_BIT_LEN_7, .device_address = ESPVEX_IO_ADDR, .scl_speed_hz = 100000,
    };
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus, &dev, &io));
    dev.device_address = ESPVEX_IMU_ADDR;
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus, &dev, &imu));
    uint8_t reg = 0, id = 0;
    ESP_ERROR_CHECK(i2c_master_transmit_receive(imu, &reg, 1, &id, 1, 100));
    printf("TILT ID %u\n", id);
    if (id != 5) return;
    write_reg(imu, 8, 0);
    write_reg(imu, 2, 0x40);
    write_reg(imu, 3, 0x15);
    write_reg(imu, 8, 1);
    panel_init();
#ifdef ESPVEX_MEDIA
#ifdef ESPVEX_SZP
    i2c_master_dev_handle_t adc, codec, touch;
    dev.device_address = ESPVEX_ADC_ADDR;
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus, &dev, &adc));
    dev.device_address = ESPVEX_CODEC_ADDR;
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus, &dev, &codec));
    dev.device_address = ESPVEX_TOUCH_ADDR;
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus, &dev, &touch));
    uint8_t a[2], b[2], xy[5];
    read_device(adc, 0x3d, a, 2);
    read_device(codec, 0xfd, b, 2);
    ESP_ERROR_CHECK(a[0]==0x72 && a[1]==0x10 && b[0]==0x83 && b[1]==0x11 ? ESP_OK : ESP_FAIL);
    read_device(imu, 0x35, a, 2);
    int x = (int16_t)(a[0] | (a[1] << 8));
    direction = x < -2048 ? -1 : x > 2048 ? 1 : 0;
    printf("SZP ID 7210 8311 X %d\n", x);
#endif
    background();
#ifdef ESPVEX_SZP
    do {
        vTaskDelay(pdMS_TO_TICKS(50));
        read_device(touch, 2, xy, sizeof(xy));
    } while ((xy[0] & 15) != 1);
    printf("SZP TOUCH %u %u\n", ((xy[1]&15)<<8)|xy[2], ((xy[3]&15)<<8)|xy[4]);
#endif
#else
#ifdef ESPVEX_EVENT_SOURCE
    bars();
    ESP_ERROR_CHECK(gpio_set_level(ESPVEX_BL, ESPVEX_BACKLIGHT_LOW));
    vTaskDelay(pdMS_TO_TICKS(500));
    ESP_ERROR_CHECK(gpio_set_level(ESPVEX_BL, !ESPVEX_BACKLIGHT_LOW));
    // Reference board BOOT button. Send edges and raw samples, never card data.
    ESP_ERROR_CHECK(gpio_reset_pin(GPIO_NUM_0));
    ESP_ERROR_CHECK(gpio_set_direction(GPIO_NUM_0, GPIO_MODE_INPUT));
    ESP_ERROR_CHECK(gpio_set_pull_mode(GPIO_NUM_0, GPIO_PULLUP_ONLY));
    bool down = false;
    i2c_master_dev_handle_t pad;
    dev.device_address = ESPVEX_TOUCH_ADDR;
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus, &dev, &pad));
    bool touching = false;
    printf("EV1 SOURCE READY\n");
    for (unsigned i = 0; ; i++) {
        bool pressed = !gpio_get_level(GPIO_NUM_0);
#ifdef ESPVEX_EV3
        if (pressed != down) EVENT("KEY %s", pressed ? "down" : "up");
#else
        if (pressed && !down) EVENT("KEY press");
#endif
        down = pressed;
        uint8_t pos[5], status = 2;
        if (i2c_master_transmit_receive(pad, &status, 1, pos, 5, 100) == ESP_OK) {
            bool contact = (pos[0] & 15) == 1;
#ifdef ESPVEX_EV3
            static int last_x, last_y;
            int tx = ((pos[1]&15)<<8)|pos[2], ty = ((pos[3]&15)<<8)|pos[4];
            if (contact && (!touching || tx != last_x || ty != last_y))
                EVENT("TOUCH %s %d %d", touching ? "move" : "down", tx, ty);
            if (!contact && touching) EVENT("TOUCH up");
            last_x = tx;
            last_y = ty;
#else
            if (contact && !touching) EVENT("TOUCH %u %u",
                ((pos[1]&15)<<8)|pos[2], ((pos[3]&15)<<8)|pos[4]);
#endif
            touching = contact;
        }
#ifdef ESPVEX_EV3
        else if (touching) {
            EVENT("TOUCH cancel");
            touching = false;
        }
        vTaskDelay(pdMS_TO_TICKS(20));
        if (i % 10) continue;
#endif
#else
    for (unsigned i = 0; i < 30; i++) {
#endif
#ifndef ESPVEX_EV3
        vTaskDelay(pdMS_TO_TICKS(250));
#endif
        uint8_t xyz[6];
        reg = 0x35;
        esp_err_t rc = i2c_master_transmit_receive(imu, &reg, 1, xyz, sizeof(xyz), 100);
        if (rc != ESP_OK) {
            printf("TILT RETRY %u %d\n", i, (int)rc);
            continue;
        }
        int x = (int16_t)(xyz[0] | (xyz[1] << 8));
        int active = x < -2048 ? 0 : x > 2048 ? 2 : 1;
        render(active);
#ifdef ESPVEX_EVENT_SOURCE
#ifdef ESPVEX_EV3
        EVENT("ACCEL %d %d %d", x, (int16_t)(xyz[2] | (xyz[3]<<8)), (int16_t)(xyz[4] | (xyz[5]<<8)));
#else
        EVENT("IMU %d", x);
#endif
#else
        printf("TILT FRAME %u %d %d\n", i, x, active);
#endif
    }
    write_reg(io, 1, outputs(false, false));
    printf("TILT DONE\n");
#endif
}
