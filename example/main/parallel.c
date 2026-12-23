#include <stdio.h>
#include "driver/parlio_tx.h"
#include "esp_attr.h"

static volatile unsigned completions;
static DMA_ATTR uint8_t pattern[4] = {0xa5, 0x3c, 0x55, 0x81};

static bool IRAM_ATTR complete(parlio_tx_unit_handle_t unit,
                               const parlio_tx_done_event_data_t *event, void *context) {
    completions++;
    return false;
}

void app_main(void) {
    parlio_tx_unit_config_t config = {
        .clk_src = PARLIO_CLK_SRC_DEFAULT,
        .clk_in_gpio_num = GPIO_NUM_NC,
        .output_clk_freq_hz = 10000000,
        .data_width = 4,
        .clk_out_gpio_num = GPIO_NUM_5,
        .valid_gpio_num = GPIO_NUM_NC,
        .trans_queue_depth = 1,
        .max_transfer_size = 64,
        .sample_edge = PARLIO_SAMPLE_EDGE_POS,
        .bit_pack_order = PARLIO_BIT_PACK_ORDER_MSB,
    };
    for (unsigned i = 0; i < 4; ++i) config.data_gpio_nums[i] = GPIO_NUM_NC;
    config.data_gpio_nums[0] = GPIO_NUM_4;
    parlio_tx_unit_handle_t unit = NULL;
    ESP_ERROR_CHECK(parlio_new_tx_unit(&config, &unit));
    const parlio_tx_event_callbacks_t events = {.on_trans_done = complete};
    ESP_ERROR_CHECK(parlio_tx_unit_register_event_callbacks(unit, &events, NULL));
    ESP_ERROR_CHECK(parlio_tx_unit_enable(unit));
    for (unsigned i = 1; i <= 3; ++i) {
        const parlio_transmit_config_t tx = {0};
        pattern[0] = i;
        ESP_ERROR_CHECK(parlio_tx_unit_transmit(unit, pattern, 32, &tx));
        ESP_ERROR_CHECK(parlio_tx_unit_wait_all_done(unit, 250));
        printf("TX %u callback %u\n", i, completions);
    }
    ESP_ERROR_CHECK(parlio_tx_unit_disable(unit));
    ESP_ERROR_CHECK(parlio_del_tx_unit(unit));
    puts("TX complete");
}
