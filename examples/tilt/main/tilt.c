#include <stdio.h>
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
    ESP_ERROR_CHECK(gpio_set_level(39, dc));
    spi_transaction_t tx = {.length = n * 8, .tx_buffer = p};
    ESP_ERROR_CHECK(spi_device_polling_transmit(lcd, &tx));
}

static void command(uint8_t cmd) {
    send_bytes(0, &cmd, 1);
}

static void panel_init(void) {
    ESP_ERROR_CHECK(gpio_set_direction(42, GPIO_MODE_OUTPUT));
    ESP_ERROR_CHECK(gpio_set_level(42, 1));
    ESP_ERROR_CHECK(gpio_set_direction(39, GPIO_MODE_OUTPUT));
    spi_bus_config_t pins = {
        .mosi_io_num = 40, .sclk_io_num = 41, .miso_io_num = -1,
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
    write_reg(io, 1, 5); // Camera asleep, PA off, display deselected
    write_reg(io, 3, 0xf8);
    // The deselected display must ignore this command.
    command(0x28);
    write_reg(io, 1, 4);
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
    ESP_ERROR_CHECK(gpio_set_level(42, 0));
}

#ifdef ESPVEX_MEDIA
#ifdef ESPVEX_SZP
static int direction;
void speaker(bool enabled) {
    write_reg(io, 1, enabled ? 6 : 4);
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
    i2c_master_bus_config_t cfg = {
        .i2c_port = I2C_NUM_0, .scl_io_num = 2, .sda_io_num = 1,
        .clk_source = I2C_CLK_SRC_DEFAULT, .glitch_ignore_cnt = 7,
        .flags.enable_internal_pullup = true,
    };
    i2c_master_bus_handle_t bus;
    ESP_ERROR_CHECK(i2c_new_master_bus(&cfg, &bus));
    i2c_device_config_t dev = {
        .dev_addr_length = I2C_ADDR_BIT_LEN_7, .device_address = 0x19, .scl_speed_hz = 100000,
    };
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus, &dev, &io));
    dev.device_address = 0x6a;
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
    dev.device_address = 0x41;
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus, &dev, &adc));
    dev.device_address = 0x18;
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus, &dev, &codec));
    dev.device_address = 0x38;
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
    for (unsigned i = 0; i < 30; i++) {
        vTaskDelay(pdMS_TO_TICKS(250));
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
        printf("TILT FRAME %u %d %d\n", i, x, active);
    }
    write_reg(io, 1, 5);
    printf("TILT DONE\n");
#endif
}
