#pragma once
#include "driver/i2s_std.h"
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
