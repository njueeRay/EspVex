#include "display.h"

void app_main(void) {
    display_init();
    i2c_master_dev_handle_t imu = device(0x6a);
    reg_write(imu, 2, 0x40);
    reg_write(imu, 3, 0x15);
    reg_write(imu, 8, 1);
    int last = -1;
    while (true) {
        uint8_t reg = 0x35, raw[2];
        ESP_ERROR_CHECK(i2c_master_transmit_receive(imu, &reg, 1, raw, sizeof(raw), 100));
        int x = (int16_t)(raw[0] | (raw[1] << 8));
        int color = x < -2048 ? 0xf800 : x > 2048 ? 0x001f : 0x07e0;
        if (last != color) square(color);
        last = color;
        vTaskDelay(pdMS_TO_TICKS(20));
    }
}
