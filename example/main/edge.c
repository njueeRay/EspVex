#include <stdio.h>
#include "driver/gpio.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

void app_main(void) {
    gpio_set_direction(4, GPIO_MODE_INPUT);
    gpio_set_direction(5, GPIO_MODE_INPUT);
    gpio_set_direction(6, GPIO_MODE_OUTPUT);
    int prior = -1, sum = 0;
    printf("EDGE ready factor=%d\n", EDGE_FACTOR);
    for (;;) {
        int value = gpio_get_level(4) + 2 * gpio_get_level(5);
        if (value != prior) {
            sum += value * EDGE_FACTOR;
            gpio_set_level(6, sum & 1);
            printf("EDGE value=%d sum=%d\n", value, sum);
            prior = value;
        }
        vTaskDelay(1);
    }
}
