#pragma once
#include <fcntl.h>
#include <unistd.h>
#include <sys/stat.h>
#include <errno.h>
#include <stdatomic.h>
#include "esp_crc.h"
#define ESPVEX_SZP 1
#include "../../../../examples/media/main/audio.h"
extern void panel_amp(bool enabled);

#define BLOCK 640
#define LIMIT 200
#define SLOTS 3
#ifdef VOICE_BENCH
#define RESERVE 16
#else
#define RESERVE LIMIT
#endif

typedef struct {
    char riff[4];
    uint32_t size;
    char fmt[8];
    uint32_t fmt_size;
    uint16_t codec, channels;
    uint32_t rate, bytes_per_second;
    uint16_t align, bits;
    char data[4];
    uint32_t length;
} wav_t;
_Static_assert(sizeof(wav_t)==44, "WAV header");

static wav_t header(unsigned bytes) {
    return (wav_t){"RIFF",36+bytes,"WAVEfmt ",16,1,2,16000,64000,4,16,"data",bytes};
}

static void path(char *out, unsigned slot, bool tmp) {
    snprintf(out, 24, "/sd/CLIP%u.%s", slot+1, tmp?"TMP":"WAV");
}

static bool valid(FILE *f, unsigned bytes, bool pending) {
    wav_t got, complete = header(bytes), initial = header(0);
    return bytes && bytes<=LIMIT*BLOCK && bytes%BLOCK==0 &&
        fread(&got,1,sizeof(got),f)==sizeof(got) &&
        (!memcmp(&got,&complete,sizeof(got)) || (pending && !memcmp(&got,&initial,sizeof(got))));
}

// The temporary file is already synced. Repair only complete blocks of this
// format. A second reboot after header sync can safely repeat the same step.
static bool commit_clip(unsigned slot, bool recovery) {
    char tmp[24], final[24];
    path(tmp,slot,true);
    path(final,slot,false);
    struct stat st;
    if (!stat(final,&st) || errno!=ENOENT || stat(tmp,&st) || st.st_size<=44) return false;
    FILE *f=fopen(tmp,"r+b");
    if (!f) return false;
    wav_t h=header(st.st_size-44);
    bool ok=valid(f,h.length,true) && !fseek(f,0,SEEK_SET) &&
        fwrite(&h,1,44,f)==44 && !fflush(f) && !fsync(fileno(f));
    if (fclose(f) || !ok) return false;
    if (recovery) {
        printf("repair synced %u\n",slot+1);
        vTaskDelay(pdMS_TO_TICKS(1200));
    }
    return rename(tmp,final)==0;
}

typedef enum {IDLE, RECORD, PLAY, SAVED, PLAYED, FAILED, REPAIR} state_t;
static _Atomic state_t state;
static atomic_bool finish;
static atomic_uint blocks;
static unsigned selected;

static bool transfer(unsigned slot, bool play) {
    char name[24];
    path(name,slot,!play);
    int fd=open(name,play?O_RDONLY:O_CREAT|O_EXCL|O_WRONLY,0600);
    if (fd<0) return false;
    FILE *f=fdopen(fd,play?"rb":"wb");
    if (!f) {close(fd);return false;}
    struct stat st;
    wav_t h=header(0);
    bool ok=play?(!stat(name,&st) && st.st_size>44 && valid(f,st.st_size-44,false)):
        fwrite(&h,1,44,f)==44;
    if (!ok) {fclose(f);return false;}
    unsigned n=play?(st.st_size-44)/BLOCK:LIMIT;
    uint32_t crc=0;
    uint8_t data[BLOCK];
    i2s_chan_handle_t ch=NULL;
#ifdef VOICE_BENCH
    if (play) ch=sound(true);
    else n=RESERVE;
#else
    ch=sound(play);
    if (play) panel_amp(true);
#endif
    for (unsigned i=0;ok && i<n;i++) {
        size_t count=0;
        if (play) {
            ok=fread(data,1,BLOCK,f)==BLOCK &&
                i2s_channel_write(ch,data,BLOCK,&count,500)==ESP_OK && count==BLOCK;
        } else {
#ifdef VOICE_BENCH
            for (unsigned j=0;j<BLOCK;j+=4) {
                int16_t pair[2]={1234+i,-2345};
                memcpy(data+j,pair,4);
            }
            vTaskDelay(pdMS_TO_TICKS(10));
#else
            ok=i2s_channel_read(ch,data,BLOCK,&count,500)==ESP_OK && count==BLOCK;
#endif
            ok=ok && fwrite(data,1,BLOCK,f)==BLOCK && !fflush(f) && !fsync(fd);
        }
        if (!ok) break;
        crc=esp_crc32_le(crc,data,BLOCK);
        blocks=i+1;
        if (!play && finish) break;
    }
    if (play) vTaskDelay(pdMS_TO_TICKS(120));
    if (ch) stop(ch);
#ifndef VOICE_BENCH
    if (play) panel_amp(false);
#endif
    if (fclose(f) || !ok || (!play && !commit_clip(slot,false))) return false;
    printf("%s %u %u %08lx\n",play?"played":"saved",slot+1,(unsigned)blocks*BLOCK,(unsigned long)crc);
    return true;
}

static void worker(void *arg) {
    for (;;) {
        ulTaskNotifyTake(pdTRUE,portMAX_DELAY);
        bool play=state==PLAY;
        if (state==REPAIR) state=commit_clip(selected,true)?SAVED:FAILED;
        else state=transfer(selected,play)?(play?PLAYED:SAVED):FAILED;
    }
}
