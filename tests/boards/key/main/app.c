#include "display.h"

void app_main(void) {
    display_init();
    gpio_reset_pin(0);
    gpio_set_direction(0, GPIO_MODE_INPUT);
    gpio_set_pull_mode(0, GPIO_PULLUP_ONLY);
    int last = -1;
    while (true) {
        int level = gpio_get_level(0);
        if (level != last) square(level ? 0x07e0 : 0xf800);
        last = level;
        vTaskDelay(pdMS_TO_TICKS(20));
    }
}
