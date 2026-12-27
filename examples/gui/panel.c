// Lichuang SZP S3. ST7789 landscape, FT6336 in native portrait coordinates.
#include "espvex_board.h"
#include "driver/gpio.h"
#include "driver/i2c_master.h"
#include "driver/spi_master.h"
#include "esp_lcd_panel_io.h"
#include "esp_lcd_panel_ops.h"
#include "esp_lcd_panel_vendor.h"
#include "esp_timer.h"
#include "esp_crc.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/semphr.h"
#include "lvgl.h"

static esp_lcd_panel_handle_t panel;
static i2c_master_dev_handle_t touch, io;
static SemaphoreHandle_t ready;
static DMA_ATTR uint16_t pixels[320 * 20];
extern void make_ui(void);

static bool done(esp_lcd_panel_io_handle_t io, esp_lcd_panel_io_event_data_t *event, void *ctx) {
    BaseType_t wake = pdFALSE;
    xSemaphoreGiveFromISR(ready, &wake);
    return wake == pdTRUE;
}

static void flush(lv_display_t *d, const lv_area_t *a, uint8_t *buf) {
    static uint32_t crc;
    size_t n = lv_area_get_size(a);
    lv_draw_sw_rgb565_swap(buf, n);
    ESP_ERROR_CHECK(esp_lcd_panel_draw_bitmap(panel, a->x1, a->y1, a->x2+1, a->y2+1, buf));
    ESP_ERROR_CHECK(xSemaphoreTake(ready, pdMS_TO_TICKS(500)) ? ESP_OK : ESP_ERR_TIMEOUT);
    crc = esp_crc32_le(crc, buf, 2*n);
    if (lv_display_flush_is_last(d)) {
        printf("refresh %08lx\n", (unsigned long)crc);
        crc = 0;
    }
    lv_display_flush_ready(d);
}

static uint8_t panel_outputs(bool enabled) {
    return 4 | ((!ESPVEX_SELECT_LOW) << ESPVEX_SELECT_BIT)
             | ((enabled != ESPVEX_AMP_LOW) << ESPVEX_AMP_BIT);
}

void panel_amp(bool enabled) {
    ESP_ERROR_CHECK(i2c_master_transmit(io, (uint8_t[]){1, panel_outputs(enabled)}, 2, 100));
}

// An optional test fixture can supply a finite pointer sequence.
__attribute__((weak)) bool fixture_input(lv_indev_data_t *data) { return false; }

static void read_touch(lv_indev_t *dev, lv_indev_data_t *data) {
    uint8_t reg = 2, b[5];
    data->state = LV_INDEV_STATE_RELEASED;
    if (fixture_input(data)) return;
    if (i2c_master_transmit_receive(touch, &reg, 1, b, 5, 50) != ESP_OK || (b[0]&15) != 1) return;
    int x = ((b[3]&15)<<8) | b[4], y = 239 - (((b[1]&15)<<8) | b[2]);
    if (x >= 320 || y < 0) return;
    data->point = (lv_point_t){x, y};
    data->state = LV_INDEV_STATE_PRESSED;
}

static uint32_t millis(void) { return esp_timer_get_time()/1000; }

static void gui(void *arg) {
    i2c_master_bus_handle_t bus;
    i2c_master_bus_config_t cfg = {.i2c_port=0, .clk_source=I2C_CLK_SRC_DEFAULT, .sda_io_num=ESPVEX_SDA, .scl_io_num=ESPVEX_SCL,
        .glitch_ignore_cnt=7, .flags.enable_internal_pullup=true};
    ESP_ERROR_CHECK(i2c_new_master_bus(&cfg, &bus));

    i2c_device_config_t device = {.device_address=ESPVEX_IO_ADDR, .scl_speed_hz=100000};
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus, &device, &io));
    ESP_ERROR_CHECK(i2c_master_transmit(io, (uint8_t[]){1,panel_outputs(false)}, 2, 100));
    ESP_ERROR_CHECK(i2c_master_transmit(io, (uint8_t[]){3,0xff ^ (4 | (1 << ESPVEX_SELECT_BIT) | (1 << ESPVEX_AMP_BIT))}, 2, 100));
    device.device_address = ESPVEX_TOUCH_ADDR;
    ESP_ERROR_CHECK(i2c_master_bus_add_device(bus, &device, &touch));

    ready = xSemaphoreCreateBinary();
    assert(ready);
    spi_bus_config_t spi = {.mosi_io_num=ESPVEX_MOSI, .sclk_io_num=ESPVEX_CLK, .miso_io_num=-1,
        .quadwp_io_num=-1, .quadhd_io_num=-1, .max_transfer_sz=sizeof(pixels)};
    ESP_ERROR_CHECK(spi_bus_initialize(SPI3_HOST, &spi, SPI_DMA_CH_AUTO));
    esp_lcd_panel_io_handle_t lcd;
    esp_lcd_panel_io_spi_config_t link = {.dc_gpio_num=ESPVEX_DC, .cs_gpio_num=-1, .pclk_hz=20000000,
        .spi_mode=2, .trans_queue_depth=2, .lcd_cmd_bits=8, .lcd_param_bits=8, .on_color_trans_done=done};
    ESP_ERROR_CHECK(esp_lcd_new_panel_io_spi(SPI3_HOST, &link, &lcd));
    esp_lcd_panel_dev_config_t conf = {.reset_gpio_num=-1, .bits_per_pixel=16};
    ESP_ERROR_CHECK(esp_lcd_new_panel_st7789(lcd, &conf, &panel));
    ESP_ERROR_CHECK(esp_lcd_panel_reset(panel));
    ESP_ERROR_CHECK(esp_lcd_panel_init(panel));
    ESP_ERROR_CHECK(esp_lcd_panel_swap_xy(panel, true));
    ESP_ERROR_CHECK(esp_lcd_panel_mirror(panel, true, false));
    ESP_ERROR_CHECK(esp_lcd_panel_invert_color(panel, true));
    ESP_ERROR_CHECK(esp_lcd_panel_disp_on_off(panel, true));
    ESP_ERROR_CHECK(gpio_set_direction(ESPVEX_BACKLIGHT_GPIO, GPIO_MODE_OUTPUT));
    ESP_ERROR_CHECK(gpio_set_level(ESPVEX_BACKLIGHT_GPIO, !ESPVEX_BACKLIGHT_LOW));

    lv_init();
    lv_tick_set_cb(millis);
    lv_display_t *d = lv_display_create(320, 240);
    lv_display_set_buffers(d, pixels, NULL, sizeof(pixels), LV_DISPLAY_RENDER_MODE_PARTIAL);
    lv_display_set_flush_cb(d, flush);
    lv_indev_t *input = lv_indev_create();
    lv_indev_set_type(input, LV_INDEV_TYPE_POINTER);
    lv_indev_set_read_cb(input, read_touch);
    make_ui();
    for (;;) {
        lv_timer_handler();
        vTaskDelay(1);
    }
}

void app_main(void) {
    __asm__ volatile ("" : : "r"(ESPVEX_BSP_MARKER));
    ESP_ERROR_CHECK(xTaskCreate(gui, "gui", 12288, NULL, 4, NULL) == pdPASS ? ESP_OK : ESP_ERR_NO_MEM);
}
