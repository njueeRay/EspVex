#include <stdio.h>
#include "espvex_board.h"
#include "driver/i2c_master.h"
#include "driver/spi_master.h"
#include "driver/gpio.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

#if CONFIG_IDF_TARGET_ESP32S3
static volatile unsigned observed;
__attribute__((noinline, noclone)) static void sample(void) {
    observed = xPortGetCoreID(); // CPU1_BREAK
    observed += 1;
}
__attribute__((noinline, noclone)) static void acquire(void) {
    sample();
    observed += 2;
}
static void worker(void *unused) {
    acquire();
    vTaskDelete(NULL);
}
#endif

void app_main(void) {
    __asm__ volatile ("" : : "r"(ESPVEX_BSP_MARKER));
    i2c_master_bus_config_t config = {
        .i2c_port = I2C_NUM_0, .scl_io_num = ESPVEX_SCL, .sda_io_num = ESPVEX_SDA,
        .clk_source = I2C_CLK_SRC_DEFAULT, .glitch_ignore_cnt = 7,
        .flags.enable_internal_pullup = true,
    };
    i2c_master_bus_handle_t bus;
    ESP_ERROR_CHECK(i2c_new_master_bus(&config, &bus));
    i2c_device_config_t chip = {
        .dev_addr_length = I2C_ADDR_BIT_LEN_7,
        .device_address = ESPVEX_EEPROM_ADDR, .scl_speed_hz = 100000,
    };
    i2c_master_dev_handle_t memory;
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus, &chip, &memory));
    uint8_t write[] = {3, 0x5a}, value = 0;
    ESP_ERROR_CHECK(i2c_master_transmit(memory, write, sizeof(write), 1000));
    ESP_ERROR_CHECK(i2c_master_transmit_receive(memory, write, 1, &value, 1, 1000));
    printf("EEPROM read %02x\n", value);
#if CONFIG_IDF_TARGET_ESP32S3
    if (xTaskCreatePinnedToCore(worker, "probe", 3072, NULL, 3, NULL, 1) != pdPASS) {
        abort();
    }
#endif
    uint8_t pointer = 7;
    esp_err_t result = i2c_master_transmit(memory, &pointer, 1, 100);
    printf("BUS reply %d\n", (int)result);
    chip.device_address = 0x6a;
    i2c_master_dev_handle_t imu;
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus, &chip, &imu));
    pointer = 0;
    if (i2c_master_transmit_receive(imu, &pointer, 1, &value, 1, 1000) != ESP_OK) {
        printf("IMU absent\n");
        return;
    }
    printf("IMU id %02x\n", value);
    ESP_ERROR_CHECK(gpio_set_direction(GPIO_NUM_7, GPIO_MODE_OUTPUT));
    ESP_ERROR_CHECK(gpio_set_level(GPIO_NUM_7, 0));
    spi_bus_config_t pins = {
        .mosi_io_num = 4, .sclk_io_num = 5, .miso_io_num = -1,
        .quadwp_io_num = -1, .quadhd_io_num = -1,
    };
    spi_device_interface_config_t device = {
        .clock_speed_hz = 1000000, .spics_io_num = 6, .queue_size = 1,
    };
    spi_device_handle_t panel;
    ESP_ERROR_CHECK(spi_bus_initialize(SPI2_HOST, &pins, SPI_DMA_DISABLED));
    ESP_ERROR_CHECK(spi_bus_add_device(SPI2_HOST, &device, &panel));
    spi_transaction_t tx = {
        .flags = SPI_TRANS_USE_TXDATA, .length = 8, .tx_data = {0x11},
    };
    ESP_ERROR_CHECK(spi_device_polling_transmit(panel, &tx));
    printf("BUS done\n");
}
