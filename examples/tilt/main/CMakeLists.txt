idf_component_register(SRCS "tilt.c" INCLUDE_DIRS "." REQUIRES esp_timer esp_driver_gpio esp_driver_i2c esp_driver_spi)
if(ESPVEX_BSP_DIR)
  target_include_directories(${COMPONENT_LIB} PRIVATE "${ESPVEX_BSP_DIR}")
else()
  target_include_directories(${COMPONENT_LIB} PRIVATE "${CMAKE_CURRENT_LIST_DIR}/../../../packs/szp-s3")
endif()

# Opt in only on the physical reference board. The simulator stays deterministic.
if(ESPVEX_EVENT_SOURCE)
  target_compile_definitions(${COMPONENT_LIB} PRIVATE ESPVEX_EVENT_SOURCE=1)
  if(ESPVEX_EV3)
    target_compile_definitions(${COMPONENT_LIB} PRIVATE ESPVEX_EV3=1)
  endif()
endif()
