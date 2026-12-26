idf_component_register(SRCS "../../media/main/media.c" "../../tilt/main/tilt.c" INCLUDE_DIRS "." REQUIRES esp_driver_i2s esp_driver_gpio esp_driver_i2c esp_driver_spi fatfs sdmmc esp_driver_sdmmc)
target_compile_definitions(${COMPONENT_LIB} PRIVATE ESPVEX_MEDIA=1 ESPVEX_SZP=1)
