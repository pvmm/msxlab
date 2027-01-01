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

/* Joystick directions from msx_gtstck() */
#define STICK_CENTER    0
#define STICK_UP        1
#define STICK_UP_RIGHT  2
#define STICK_RIGHT     3
#define STICK_DN_RIGHT  4
#define STICK_DOWN      5
#define STICK_DN_LEFT   6
#define STICK_LEFT      7
#define STICK_UP_LEFT   8

/* Screen & text */
void msx_chgmod(uint8_t mode);
void msx_color(uint8_t fg, uint8_t bg, uint8_t bd);
void msx_cls(void);
void msx_chput(char c);
void msx_posit(uint8_t x, uint8_t y);
void msx_print(const char *s);
void msx_print_u16(uint16_t n);
void msx_print_hex8(uint8_t v);

/* Timing & PSG sound */
void msx_wait_vblank(void);
void msx_beep(void);
void msx_gicini(void);
void msx_wrtpsg(uint8_t reg, uint8_t val);
uint8_t msx_rdpsg(uint8_t reg);

/* Input */
uint8_t msx_gtstck(uint8_t id);
uint8_t msx_gttrig(uint8_t id);
char msx_chget(void);
uint8_t msx_chsns(void);
uint8_t msx_snsmat(uint8_t row);
void msx_kilbuf(void);

/* VDP / VRAM */
void msx_wrtvrm(uint16_t addr, uint8_t val);
uint8_t msx_rdvrm(uint16_t addr);
void msx_filvrm(uint16_t addr, uint16_t len, uint8_t val);
void msx_ldirvm(uint16_t vram_dst, const void *src, uint16_t len);
void msx_wrtvdp(uint8_t reg, uint8_t val);

#endif
