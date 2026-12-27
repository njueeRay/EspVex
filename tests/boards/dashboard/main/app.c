#include "lvgl.h"
#include "nvs_flash.h"
#include "nvs.h"

static nvs_handle_t store;
static lv_obj_t *slider, *value, *edit, *save;
static uint8_t level = 25;

static void update(lv_event_t *event) {
    level = lv_slider_get_value(slider);
    lv_label_set_text_fmt(value, "%u %%", (unsigned)level);
}

static void change(lv_event_t *event) {
    puts("EVX1 CLICK");
    bool editing = lv_event_get_target_obj(event) == edit;
    if (!editing) {
        ESP_ERROR_CHECK(nvs_set_u8(store, "level", level));
        ESP_ERROR_CHECK(nvs_commit(store));
        printf("saved %u\n", level);
    }
    lv_obj_set_flag(edit, LV_OBJ_FLAG_HIDDEN, editing);
    lv_obj_set_flag(save, LV_OBJ_FLAG_HIDDEN, !editing);
    lv_obj_set_flag(slider, LV_OBJ_FLAG_HIDDEN, !editing);
}

static lv_obj_t *button(const char *caption) {
    lv_obj_t *b = lv_button_create(lv_screen_active());
    lv_obj_set_size(b, 160, 42);
    lv_obj_align(b, LV_ALIGN_CENTER, 0, 72);
    lv_obj_t *label = lv_label_create(b);
    lv_label_set_text(label, caption);
    lv_obj_center(label);
    lv_obj_add_event_cb(b, change, LV_EVENT_CLICKED, NULL);
    return b;
}

void make_ui(void) {
    puts("EVX1 READY");
    ESP_ERROR_CHECK(nvs_flash_init());
    ESP_ERROR_CHECK(nvs_open("display", NVS_READWRITE, &store));
    esp_err_t err = nvs_get_u8(store, "level", &level);
    if (err != ESP_ERR_NVS_NOT_FOUND) ESP_ERROR_CHECK(err);
    printf("level %u\n", level);
    lv_obj_t *screen = lv_screen_active();
    lv_obj_set_style_bg_color(screen, lv_color_hex(0x102433), 0);
    lv_obj_set_style_text_color(screen, lv_color_hex(0xd9f6ff), 0);
    lv_obj_t *title = lv_label_create(screen);
    lv_label_set_text(title, "DISPLAY    /    BRIGHTNESS");
    lv_obj_align(title, LV_ALIGN_TOP_MID, 0, 24);
    value = lv_label_create(screen);
    lv_obj_align(value, LV_ALIGN_CENTER, 0, -44);
    slider = lv_slider_create(screen);
    lv_obj_set_size(slider, 200, 14);
    lv_obj_center(slider);
    lv_slider_set_value(slider, level, LV_ANIM_OFF);
    lv_obj_add_event_cb(slider, update, LV_EVENT_VALUE_CHANGED, NULL);
    update(NULL);
    edit = button("Settings");
    save = button("Save");
    lv_obj_add_flag(slider, LV_OBJ_FLAG_HIDDEN);
    lv_obj_add_flag(save, LV_OBJ_FLAG_HIDDEN);
}
