#include <stdio.h>
#include <assert.h>
#include "driver/i2s_std.h"
#include "driver/i2c_master.h"

// Digital fixture only, with synthetic I2C endpoints. No analog output.
static void codec(i2c_master_bus_handle_t bus, uint8_t addr, uint8_t reg, uint8_t id,
                  uint8_t control, uint8_t setting) {
    i2c_device_config_t cfg = {
        .dev_addr_length = I2C_ADDR_BIT_LEN_7, .device_address = addr, .scl_speed_hz = 100000,
    };
    i2c_master_dev_handle_t dev;
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus, &cfg, &dev));
    uint8_t value;
    ESP_ERROR_CHECK(i2c_master_transmit_receive(dev, &reg, 1, &value, 1, 100));
    assert(value == id);
    // Control register readback only, no analog power sequence.
    uint8_t bytes[] = {control, setting};
    ESP_ERROR_CHECK(i2c_master_transmit(dev, bytes, sizeof(bytes), 100));
    ESP_ERROR_CHECK(i2c_master_transmit_receive(dev, &control, 1, &value, 1, 100));
    assert(value == setting);
}

void app_main(void) {
    i2c_master_bus_config_t cfg = {
        .i2c_port = I2C_NUM_0, .scl_io_num = 7, .sda_io_num = 6,
        .clk_source = I2C_CLK_SRC_DEFAULT, .glitch_ignore_cnt = 7,
        .flags.enable_internal_pullup = true,
    };
    i2c_master_bus_handle_t bus;
    ESP_ERROR_CHECK(i2c_new_master_bus(&cfg, &bus));
    codec(bus, 0x18, 0xfd, 0x83, 0x32, 0x80);
    codec(bus, 0x41, 0x3d, 0x72, 0x43, 0x10);
    printf("LOOP ID OK\n");
    i2s_chan_handle_t tx, rx;
    i2s_chan_config_t channel = I2S_CHANNEL_DEFAULT_CONFIG(I2S_NUM_0, I2S_ROLE_MASTER);
    channel.dma_frame_num = 160;
    ESP_ERROR_CHECK(i2s_new_channel(&channel, &tx, &rx));
    i2s_std_config_t sound = {
        .clk_cfg = I2S_STD_CLK_DEFAULT_CONFIG(16000),
        .slot_cfg = I2S_STD_PHILIPS_SLOT_DEFAULT_CONFIG(I2S_DATA_BIT_WIDTH_16BIT, I2S_SLOT_MODE_STEREO),
        .gpio_cfg = { .mclk = I2S_GPIO_UNUSED, .bclk = 4, .ws = 5, .dout = 2, .din = 3 },
    };
    ESP_ERROR_CHECK(i2s_channel_init_std_mode(tx, &sound));
    ESP_ERROR_CHECK(i2s_channel_init_std_mode(rx, &sound));
    static int16_t pattern[320], received[320];
    for (int n = 0; n < 160; n++) {
        pattern[2*n] = 1200 + n;
        pattern[2*n+1] = -2300 - n;
    }
    ESP_ERROR_CHECK(i2s_channel_enable(rx));
    ESP_ERROR_CHECK(i2s_channel_enable(tx));
    int matched = 0;
    for (int i = 0; i < 20 && matched < 160; i++) {
        size_t sent = 0, got = 0;
        ESP_ERROR_CHECK(i2s_channel_write(tx, pattern, sizeof(pattern), &sent, 500));
        assert(sent == sizeof(pattern));
        ESP_ERROR_CHECK(i2s_channel_read(rx, received, sizeof(received), &got, 500));
        for (int j = 0; j < got/4 && matched < 160; j++) {
            if (received[j*2] == pattern[matched*2] && received[j*2+1] == pattern[matched*2+1]) matched++;
            else matched = 0;
        }
    }
    printf("LOOP MATCH %d\n", matched);
}
