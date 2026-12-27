#pragma once
#include "driver/i2c_master.h"
#include "driver/spi_master.h"
#include "driver/gpio.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

static spi_device_handle_t lcd;
static i2c_master_bus_handle_t bus;

static i2c_master_dev_handle_t device(unsigned addr) {
    i2c_master_dev_handle_t d;
    i2c_device_config_t c = {.device_address = addr, .scl_speed_hz = 100000};
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus, &c, &d));
    return d;
}

static void reg_write(i2c_master_dev_handle_t d, uint8_t reg, uint8_t value) {
    uint8_t pair[] = {reg, value};
    ESP_ERROR_CHECK(i2c_master_transmit(d, pair, sizeof(pair), 100));
}

static void transfer(int dc, const uint8_t *bytes, unsigned count) {
    ESP_ERROR_CHECK(gpio_set_level(39, dc));
    spi_transaction_t tx = {.tx_buffer = bytes, .length = count * 8};
    ESP_ERROR_CHECK(spi_device_polling_transmit(lcd, &tx));
}

static void cmd(uint8_t op) { transfer(0, &op, 1); }

static void display_init(void) {
    i2c_master_bus_config_t cfg = {.i2c_port = 0, .sda_io_num = 1, .scl_io_num = 2,
        .clk_source = I2C_CLK_SRC_DEFAULT, .glitch_ignore_cnt = 7, .flags.enable_internal_pullup = true};
    ESP_ERROR_CHECK(i2c_new_master_bus(&cfg, &bus));
    i2c_master_dev_handle_t io = device(0x19);
    reg_write(io, 1, 4);
    reg_write(io, 3, 0xf8);
    gpio_reset_pin(42);
    gpio_reset_pin(39);
    gpio_set_direction(42, GPIO_MODE_OUTPUT);
    gpio_set_direction(39, GPIO_MODE_OUTPUT);
    gpio_set_level(42, 0);
    spi_bus_config_t pins = {.mosi_io_num = 40, .sclk_io_num = 41, .miso_io_num = -1,
        .quadwp_io_num = -1, .quadhd_io_num = -1};
    spi_device_interface_config_t dev = {.clock_speed_hz = 10000000, .mode = 2,
        .spics_io_num = -1, .queue_size = 1};
    ESP_ERROR_CHECK(spi_bus_initialize(SPI3_HOST, &pins, SPI_DMA_DISABLED));
    ESP_ERROR_CHECK(spi_bus_add_device(SPI3_HOST, &dev, &lcd));
    cmd(0x11);
    vTaskDelay(pdMS_TO_TICKS(150));
    cmd(0x36);
    transfer(1, (uint8_t[]){0x60}, 1);
    cmd(0x3a);
    transfer(1, (uint8_t[]){0x55}, 1);
    cmd(0x29);
}

static void square(uint16_t color) {
    uint8_t row[64];
    for (int i = 0; i < 64; i += 2) {
        row[i] = color >> 8;
        row[i + 1] = color;
    }
    cmd(0x2a);
    transfer(1, (uint8_t[]){0,144,0,175}, 4);
    cmd(0x2b);
    transfer(1, (uint8_t[]){0,104,0,135}, 4);
    cmd(0x2c);
    for (int y = 0; y < 32; y++) transfer(1, row, sizeof(row));
}
