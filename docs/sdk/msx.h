#ifndef MSX_H
#define MSX_H

#include <stdint.h>

/* MSX color indices */
#define MSX_TRANSPARENT 0
#define MSX_BLACK       1
#define MSX_MED_GREEN   2
#define MSX_LIGHT_GREEN 3
#define MSX_DARK_BLUE   4
#define MSX_LIGHT_BLUE  5
#define MSX_DARK_RED    6
#define MSX_CYAN        7
#define MSX_MED_RED     8
#define MSX_LIGHT_RED   9
#define MSX_DARK_YELLOW 10
#define MSX_LIGHT_YELLOW 11
#define MSX_DARK_GREEN  12
#define MSX_MAGENTA     13
#define MSX_GRAY        14
#define MSX_WHITE       15

/* Joystick directions from bios_gtstck() */
#define STICK_CENTER    0
#define STICK_UP        1
#define STICK_UP_RIGHT  2
#define STICK_RIGHT     3
#define STICK_DN_RIGHT  4
#define STICK_DOWN      5
#define STICK_DN_LEFT   6
#define STICK_LEFT      7
#define STICK_UP_LEFT   8

/* Sprite size & attribute flags */
#define SPRITE_8X8          0x00
#define SPRITE_8X8_MAG      0x01
#define SPRITE_16X16        0x02
#define SPRITE_16X16_MAG    0x03
#define SPRITE_END_Y        0xD0
#define SPRITE_HIDE_Y       0xD1
#define SPRITE_EC           0x80  /* Early clock: shift sprite left 32 px */
#define SPRITE_NONE         0xFF  /* Returned by msx_sprite_fifth() when clear */

/* Default MSX1 VRAM table addresses (SCREEN 1 & SCREEN 2) */
#define VRAM_T32_PATTERN    0x0000
#define VRAM_T32_NAMETABLE  0x1800
#define VRAM_T32_SPR_ATTR   0x1B00
#define VRAM_T32_COLOR      0x2000
#define VRAM_T32_SPR_PAT    0x3800

#define VRAM_GRP_PATTERN    0x0000
#define VRAM_GRP_NAMETABLE  0x1800
#define VRAM_GRP_SPR_ATTR   0x1B00
#define VRAM_GRP_COLOR      0x2000
#define VRAM_GRP_SPR_PAT    0x3800

/* Screen & text */
void bios_chgmod(uint8_t mode);
void bios_color(uint8_t fg, uint8_t bg, uint8_t bd);
void bios_cls(void);
void bios_chput(char c);
void bios_posit(uint8_t x, uint8_t y);
void msx_print(const char *s);
void msx_print_u16(uint16_t n);
void msx_print_hex8(uint8_t v);
void msx_debug(const char *format, ...); /* OpenMSX debug device: send variadic argument pointer */

/* Timing & PSG sound */
typedef void (*MsxVblankFn)(void);

uint8_t msx_machine(void);
void msx_wait_vblank(void);
void msx_vblank_set(MsxVblankFn fn);   /* Call C or Z80 asm routine on VBLANK (NULL clears) */
void msx_vblank_clear(void);           /* Restore original BIOS H.TIMI hook */
void bios_beep(void);
void bios_gicini(void);
void bios_wrtpsg(uint8_t reg, uint8_t val);
uint8_t bios_rdpsg(uint8_t reg);

/* Input */
uint8_t bios_gtstck(uint8_t id);
uint8_t bios_gttrig(uint8_t id);
char bios_chget(void);
uint8_t bios_chsns(void);
uint8_t bios_snsmat(uint8_t row);
void bios_kilbuf(void);

/* VDP / VRAM */
void bios_wrtvrm(uint16_t addr, uint8_t val);
void vdp_poke(uint16_t addr, uint8_t val);
void vdp_fill16(uint16_t addr, uint16_t len, uint8_t val);
uint8_t bios_rdvrm(uint16_t addr);
void bios_filvrm(uint16_t addr, uint16_t len, uint8_t val);
void bios_ldirvm(uint16_t vram_dst, const void *src, uint16_t len);
void bios_wrtvdp(uint8_t reg, uint8_t val);

/* Sprites (TMS9918A hardware planes 0-31) */
void msx_sprite_clear(void);
void msx_sprite_mode(uint8_t mode);
void msx_sprite_pattern(uint8_t id, const uint8_t *data);
void msx_sprite_put(uint8_t plane, uint8_t x, uint8_t y, uint8_t pattern, uint8_t color);
void msx_sprite_hide(uint8_t plane);
uint8_t msx_sprite_collision(void);
uint8_t msx_sprite_fifth(void);

/* Software bounding-box (AABB) collision helpers */
typedef struct {
    uint8_t x;
    uint8_t y;
    uint8_t w;
    uint8_t h;
} MsxRect;

static inline uint8_t msx_box_overlap(
    uint8_t x1, uint8_t y1, uint8_t w1, uint8_t h1,
    uint8_t x2, uint8_t y2, uint8_t w2, uint8_t h2
) {
    uint8_t ox = (x1 < x2) ? ((uint8_t)(x2 - x1) < w1) : ((uint8_t)(x1 - x2) < w2);
    uint8_t oy = (y1 < y2) ? ((uint8_t)(y2 - y1) < h1) : ((uint8_t)(y1 - y2) < h2);
    return ox && oy && w1 && h1 && w2 && h2;
}

static inline uint8_t msx_rect_overlap(const MsxRect *a, const MsxRect *b) {
    return msx_box_overlap(a->x, a->y, a->w, a->h, b->x, b->y, b->w, b->h);
}

static inline uint8_t msx_sprite_overlap(
    uint8_t x1, uint8_t y1, uint8_t x2, uint8_t y2, uint8_t size
) {
    return msx_box_overlap(x1, y1, size, size, x2, y2, size, size);
}

/* Tile / character pattern redefinition */
uint16_t msx_pattern_base(void);
void msx_tile_pattern(uint8_t ch, const uint8_t *data);
void msx_tile_patterns(uint8_t first_ch, uint16_t count, const uint8_t *data);
void msx_tile_pattern_bank(uint8_t bank, uint8_t ch, const uint8_t *data);
void msx_tile_color_group(uint8_t group, uint8_t fg, uint8_t bg);
void msx_tile_color_bank(uint8_t bank, uint8_t ch, const uint8_t *colors);

#endif
