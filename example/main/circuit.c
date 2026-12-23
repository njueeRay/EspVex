#include <stdio.h>
#include "driver/i2c_master.h"

void app_main(void) {
    i2c_master_bus_config_t config = {
        .i2c_port = I2C_NUM_0, .scl_io_num = 9, .sda_io_num = 8,
        .clk_source = I2C_CLK_SRC_DEFAULT, .glitch_ignore_cnt = 7,
        .flags.enable_internal_pullup = true,
    };
    i2c_master_bus_handle_t bus;
    ESP_ERROR_CHECK(i2c_new_master_bus(&config, &bus));
    i2c_device_config_t chip = {
        .dev_addr_length = I2C_ADDR_BIT_LEN_7,
        .device_address = 0x50, .scl_speed_hz = 100000,
    };
    i2c_master_dev_handle_t memory;
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus, &chip, &memory));
    uint8_t write[] = {3, 0x5a}, value = 0;
    ESP_ERROR_CHECK(i2c_master_transmit(memory, write, sizeof(write), 1000));
    ESP_ERROR_CHECK(i2c_master_transmit_receive(memory, write, 1, &value, 1, 1000));
    printf("EEPROM read %02x\n", value);
}
