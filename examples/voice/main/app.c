#include <stdio.h>
#include <string.h>
#include "espvex_board.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "lvgl.h"
#include "storage.h"
#include "audio_io.h"

static lv_obj_t *rows[SLOTS], *labels[SLOTS], *action, *caption, *message;
static unsigned sizes[SLOTS], free_slot;
static TaskHandle_t task;
static state_t drawn=FAILED;
static bool mounted;
static const char *notice="Ready";

static void start(state_t job) {
    blocks=0;
    finish=false;
    state=job;
    xTaskNotifyGive(task);
}

static void index_card(void) {
    free_slot=SLOTS;
    unsigned repair=SLOTS;
    for (unsigned i=0;i<SLOTS;i++) {
        char name[24];
        struct stat st;
        path(name,i,false);
        if (!stat(name,&st)) {
            sizes[i]=st.st_size;
            continue;
        }
        if (errno!=ENOENT) {state=FAILED;return;}
        path(name,i,true);
        if (!stat(name,&st)) {
            if (repair==SLOTS) repair=i;
        } else if (errno!=ENOENT) {state=FAILED;return;}
        else if (free_slot==SLOTS) free_slot=i;
    }
    if (repair!=SLOTS) {
        selected=repair;
        start(REPAIR);
    }
}

static void render(void) {
    state_t view=state;
    if (view==SAVED || view==PLAYED) {
        notice=view==SAVED?"Saved":"Played";
        state=IDLE;
        index_card();
        view=state;
    }
    if (drawn==view && view!=IDLE) return;
    drawn=view;
    const char *info=view==FAILED?"Card error":view==REPAIR?"Recovering":
        view==RECORD?"Recording":view==PLAY?"Playing":notice;
    lv_label_set_text(message,info);
    for (unsigned i=0;i<SLOTS;i++) {
        if (sizes[i]>=44)
            lv_label_set_text_fmt(labels[i],"CLIP%u.WAV      %u ms       > ",i+1,(sizes[i]-44)/64);
        else lv_label_set_text_fmt(labels[i],"0%u       Empty",i+1);
        lv_obj_set_style_bg_color(rows[i],lv_color_hex(sizes[i]?0x175064:0x1b3344),0);
    }
    lv_label_set_text(caption,view==RECORD?"Stop":view==IDLE?"Record":
        view==FAILED?"Check card":"Busy");
    lv_obj_set_style_bg_color(action,lv_color_hex(view==RECORD?0xb53649:0x086b66),0);
    #ifdef VOICE_BENCH
    lv_obj_invalidate(lv_screen_active());
    #endif
    printf("view %s %u %u %u\n",info,sizes[0],sizes[1],sizes[2]);
}

static void click(lv_event_t *event) {
    lv_obj_t *target=lv_event_get_target_obj(event);
    // Count hit-tested rows without changing the active recording.
    if (target==rows[2]) printf("row3 click %u\n",(unsigned)state);
    if (state==RECORD && target==action) {finish=true;return;}
    if (state!=IDLE || !mounted) return;
    if (target==action) {
        uint64_t total,available;
        if (free_slot==SLOTS) notice="List full";
        else if (esp_vfs_fat_info("/sd",&total,&available)!=ESP_OK) state=FAILED;
        else if (available<RESERVE*BLOCK+1024) notice="Card full";
        else {selected=free_slot;start(RECORD);}
    } else {
        for (unsigned i=0;i<SLOTS;i++) if (target==rows[i] && sizes[i]) {
            selected=i;
            start(PLAY);
            break;
        }
    }
    render();
}

static lv_obj_t *button(int y,int height,lv_obj_t **label) {
    lv_obj_t *b=lv_button_create(lv_screen_active());
    lv_obj_set_size(b,284,height);
    lv_obj_set_pos(b,18,y);
    lv_obj_set_style_radius(b,9,0);
    *label=lv_label_create(b);
    lv_obj_center(*label);
    lv_obj_add_event_cb(b,click,LV_EVENT_CLICKED,NULL);
    return b;
}

static void update(lv_timer_t *timer) {
    if (state!=drawn) render();
}

#ifdef VOICE_BENCH
// Exercise the normal LVGL hit test with a repeatable pair of taps.
bool fixture_input(lv_indev_data_t *data) {
    static unsigned phase, ticks;
    if (phase==0 && ++ticks>=20) {phase++;ticks=0;}
    if (phase==2 && drawn==IDLE && sizes[0] && ++ticks>=15) {phase++;ticks=0;}
    if (phase==1 || phase==3) {
        data->point=(lv_point_t){160,phase==1?203:62};
        data->state=LV_INDEV_STATE_PRESSED;
        if (++ticks==3) {ticks=0;phase++;}
    }
    return phase<=4 && strcmp(notice,"Played");
}
#endif

void make_ui(void) {
    lv_obj_t *screen=lv_screen_active();
    lv_obj_set_style_bg_color(screen,lv_color_hex(0x0c2030),0);
    lv_obj_set_style_text_color(screen,lv_color_hex(0xe7f3fa),0);
    lv_obj_t *title=lv_label_create(screen);
    lv_label_set_text(title,"VOICE   /   16 kHz");
    lv_obj_set_pos(title,20,14);
    message=lv_label_create(screen);
    lv_obj_align(message,LV_ALIGN_TOP_RIGHT,-20,14);
    lv_obj_set_style_text_color(message,lv_color_hex(0x73e5cd),0);
    for (unsigned i=0;i<SLOTS;i++) rows[i]=button(43+i*44,37,&labels[i]);
    action=button(181,43,&caption);
    ESP_ERROR_CHECK(xTaskCreate(worker,"audio",8192,NULL,5,&task)==pdPASS?ESP_OK:ESP_ERR_NO_MEM);
    mounted=mount_card();
    if (mounted) index_card();
    else state=FAILED;
    drawn=PLAYED;
    render();
    lv_timer_create(update,20,NULL);
}
