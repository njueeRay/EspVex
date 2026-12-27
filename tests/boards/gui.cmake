get_filename_component(lv "${CMAKE_CURRENT_LIST_DIR}/../../.local/deps/lvgl-9.5.0" ABSOLUTE)
if(NOT EXISTS "${lv}/lvgl.h")
    message(FATAL_ERROR "Run node tests/fetch-lvgl.mjs first")
endif()
file(GLOB_RECURSE sources "${lv}/src/*.c")
idf_component_register(SRCS "app.c" "../../panel.c" ${sources}
    "${lv}/examples/widgets/slider/lv_example_slider_1.c"
    INCLUDE_DIRS "${lv}" REQUIRES esp_lcd esp_driver_spi esp_driver_i2c esp_driver_gpio esp_timer nvs_flash ${gui_requires})
target_compile_definitions(${COMPONENT_LIB} PRIVATE LV_CONF_SKIP LV_KCONFIG_IGNORE LV_BUILD_EXAMPLES=1)
target_compile_options(${COMPONENT_LIB} PRIVATE -Wno-error=unused-function -Os)
