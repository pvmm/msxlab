import { ProjectFile } from '../types/msx';
import { pruneMsxProject } from './pruner';

export interface CCompileError {
  file?: string;
  line: number;
  message: string;
}

export interface CCompileResult {
  ok: boolean;
  romBytes?: Uint8Array;
  ihx?: string;
  asm?: string;
  fileCount: number;
  codeSize: number;
  romSize: number;
  dataSize: number;
  durationMs: number;
  prunedCrt0Count?: number;
  prunedUserCount?: number;
  prunedSymbols?: string[];
  errors: CCompileError[];
  warnings: string[];
  logs: string[];
}

export interface CCompileOptions {
  onProgress?: (stage: string) => void;
  optimize?: 'size' | 'speed';
  /** ROM bank size floor in bytes (16384 or 32768). */
  minRomSize?: number;
  /** Strip unreachable user C code/data and unused crt0.s helpers (default true). */
  prune?: boolean;
}

export interface MsxCHelperDoc {
  label: string;
  detail: string;
  info: string;
}

export const MSX_C_HELPERS: MsxCHelperDoc[] = [
  { label: 'msx_chgmod', detail: '(uint8_t mode)', info: 'Switch screen mode (0=40x24, 1=32x24, 2=256x192, 3=64x48)' },
  { label: 'msx_color', detail: '(uint8_t fg, uint8_t bg, uint8_t bd)', info: 'Set foreground, background, and border colors (0-15)' },
  { label: 'msx_cls', detail: '()', info: 'Clear the current text or graphics screen' },
  { label: 'msx_chput', detail: '(char c)', info: 'Print a single character via BIOS CHPUT' },
  { label: 'msx_posit', detail: '(uint8_t x, uint8_t y)', info: 'Move text cursor to column x, row y (1-based)' },
  { label: 'msx_print', detail: '(const char *s)', info: 'Print a null-terminated string at the cursor' },
  { label: 'msx_print_u16', detail: '(uint16_t n)', info: 'Print an unsigned 16-bit integer in decimal' },
  { label: 'msx_print_hex8', detail: '(uint8_t v)', info: 'Print an 8-bit value as two hex digits' },
  { label: 'msx_beep', detail: '()', info: 'Play the standard MSX BIOS beep sound' },
  { label: 'msx_gicini', detail: '()', info: 'Initialize the AY-3-8910 PSG sound chip' },
  { label: 'msx_wrtpsg', detail: '(uint8_t reg, uint8_t val)', info: 'Write value to PSG register (0-15)' },
  { label: 'msx_rdpsg', detail: '(uint8_t reg)', info: 'Read current value of PSG register (0-15)' },
  { label: 'msx_wait_vblank', detail: '()', info: 'Wait for next vertical blank interrupt (HALT)' },
  { label: 'msx_gtstck', detail: '(uint8_t id)', info: 'Read joystick/cursors (0=keys, 1=port1, 2=port2)' },
  { label: 'msx_gttrig', detail: '(uint8_t id)', info: 'Read trigger button (0=Space, 1-4=joystick buttons)' },
  { label: 'msx_chget', detail: '()', info: 'Wait for a key press and return its ASCII code' },
  { label: 'msx_chsns', detail: '()', info: 'Return 1 if a key is waiting in buffer, 0 otherwise' },
  { label: 'msx_snsmat', detail: '(uint8_t row)', info: 'Read raw keyboard matrix row (0=pressed bit)' },
  { label: 'msx_kilbuf', detail: '()', info: 'Clear the BIOS keyboard buffer' },
  { label: 'msx_wrtvrm', detail: '(uint16_t addr, uint8_t val)', info: 'Write one byte to VDP VRAM address' },
  { label: 'msx_rdvrm', detail: '(uint16_t addr)', info: 'Read one byte from VDP VRAM address' },
  { label: 'msx_filvrm', detail: '(uint16_t addr, uint16_t len, uint8_t val)', info: 'Fill a region of VDP VRAM with a byte' },
  { label: 'msx_ldirvm', detail: '(uint16_t vram_dst, const void *src, uint16_t len)', info: 'Copy bytes from RAM/ROM to VDP VRAM' },
  { label: 'msx_wrtvdp', detail: '(uint8_t reg, uint8_t val)', info: 'Write value to VDP register' },
  { label: 'msx_sprite_clear', detail: '()', info: 'Clear all 32 hardware sprite planes and patterns (BIOS CLRSPR)' },
  { label: 'msx_sprite_mode', detail: '(uint8_t mode)', info: 'Set sprite size/magnification (SPRITE_8X8, SPRITE_16X16, *_MAG)' },
  { label: 'msx_sprite_pattern', detail: '(uint8_t id, const uint8_t *data)', info: 'Upload 8-byte (8x8) or 32-byte (16x16) sprite pattern' },
  { label: 'msx_sprite_put', detail: '(uint8_t plane, uint8_t x, uint8_t y, uint8_t pat, uint8_t color)', info: 'Position and color a sprite plane (0-31); supports SPRITE_EC' },
  { label: 'msx_sprite_hide', detail: '(uint8_t plane)', info: 'Hide a single sprite plane off-screen without hiding higher planes' },
  { label: 'msx_sprite_collision', detail: '()', info: 'Return 1 if VDP detected a hardware sprite collision (no ID or X/Y)' },
  { label: 'msx_sprite_fifth', detail: '()', info: 'MSX1 (TMS9918A): return 5th-sprite plane (0-31) dropped on a scanline, or SPRITE_NONE (0xFF)' },
  { label: 'msx_box_overlap', detail: '(x1, y1, w1, h1, x2, y2, w2, h2)', info: 'Overflow-safe 8-bit AABB collision check (returns 1 if overlapping)' },
  { label: 'msx_rect_overlap', detail: '(const MsxRect *a, const MsxRect *b)', info: 'Check overlap between two MsxRect hitboxes (returns 1 if overlapping)' },
  { label: 'msx_sprite_overlap', detail: '(x1, y1, x2, y2, size)', info: 'Check overlap between two square sprites of size 8 or 16' },
  { label: 'msx_pattern_base', detail: '()', info: 'Return active VRAM Pattern Generator Table base address (CGPBAS)' },
  { label: 'msx_tile_pattern', detail: '(uint8_t ch, const uint8_t *data)', info: 'Redefine one 8x8 tile/character pattern (8 bytes)' },
  { label: 'msx_tile_patterns', detail: '(uint8_t first_ch, uint16_t count, const uint8_t *data)', info: 'Redefine multiple consecutive 8x8 tile patterns' },
  { label: 'msx_tile_pattern_bank', detail: '(uint8_t bank, uint8_t ch, const uint8_t *data)', info: 'Redefine a tile pattern in SCREEN 2 bank 0-2 (or 0xFF for all 3)' },
  { label: 'msx_tile_color_group', detail: '(uint8_t group, uint8_t fg, uint8_t bg)', info: 'Set SCREEN 1 colors for 8-char group (group = ch >> 3)' },
  { label: 'msx_tile_color_bank', detail: '(uint8_t bank, uint8_t ch, const uint8_t *colors)', info: 'Set 8 color bytes for a tile in SCREEN 2 bank 0-2 (or 0xFF for all 3)' },
];

export const MSX_H_SOURCE = `#ifndef MSX_H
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
`;

const CRT0_SOURCE = `
    .module crt0
    .globl _main
    .globl l__DATA
    .globl s__DATA
    .globl l__INITIALIZER
    .globl s__INITIALIZED
    .globl s__INITIALIZER

    .area _HEADER (ABS)
    .org 0x4000
    .db 0x41, 0x42
    .dw init
    .dw 0x0000, 0x0000, 0x0000
    .dw 0x0000, 0x0000, 0x0000

    .area _HOME
    .area _CODE
    .area _INITIALIZER
    .area _GSINIT
    .area _GSFINAL
    .area _DATA
    .area _INITIALIZED
    .area _BSEG
    .area _BSS
    .area _HEAP

    .area _CODE
init:
    di
    ld sp, #0xF380
    ; Zero uninitialized RAM (_DATA)
    ld bc, #l__DATA
    ld a, b
    or c
    jr z, skip_zero
    ld hl, #s__DATA
    ld (hl), #0x00
    dec bc
    ld a, b
    or c
    jr z, skip_zero
    ld de, #s__DATA + 1
    ldir
skip_zero:
    ; Copy initialized globals from ROM (_INITIALIZER) to RAM (_INITIALIZED)
    ld bc, #l__INITIALIZER
    ld a, b
    or c
    jr z, skip_init
    ld hl, #s__INITIALIZER
    ld de, #s__INITIALIZED
    ldir
skip_init:
    ei
    call gsinit
    call _main
halt_loop:
    halt
    jr halt_loop

    .area _GSINIT
gsinit:
    .area _GSFINAL
    ret

    .area _CODE
; All MSX BIOS wrappers follow SDCC 4.x __sdcccall(1) ABI.
; Functions with stack args must perform callee-cleanup before returning.

_msx_cls::
    push ix
    xor a
    call 0x00C3
    pop ix
    ret

_msx_chgmod::
    push ix
    call 0x005F
    pop ix
    ret

_msx_color::
    ld (0xF3E9), a
    ld a, l
    ld (0xF3EA), a
    ld hl, #2
    add hl, sp
    ld a, (hl)
    ld (0xF3EB), a
    push ix
    call 0x0062
    pop ix
    pop hl
    inc sp
    jp (hl)

_msx_chput::
    push ix
    call 0x00A2
    pop ix
    ret

_msx_posit::
    ld h, a
    push ix
    call 0x00C6
    pop ix
    ret

_msx_print::
    push ix
msx_print_loop:
    ld a, (hl)
    or a
    jr z, msx_print_done
    call 0x00A2
    inc hl
    jr msx_print_loop
msx_print_done:
    pop ix
    ret

_msx_print_hex8::
    push ix
    push af
    rrca
    rrca
    rrca
    rrca
    call msx_hex_nibble
    pop af
    call msx_hex_nibble
    pop ix
    ret
msx_hex_nibble:
    and #0x0F
    add a, #0x30
    cp #0x3A
    jr c, msx_hex_emit
    add a, #0x07
msx_hex_emit:
    jp 0x00A2

_msx_print_u16::
    ; HL = value
    push ix
    ld b, #0
    ld de, #10000
    call msx_div_digit
    ld de, #1000
    call msx_div_digit
    ld de, #100
    call msx_div_digit
    ld de, #10
    call msx_div_digit
    ld a, l
    add a, #0x30
    call 0x00A2
    pop ix
    ret
msx_div_digit:
    xor a
msx_div_sub:
    or a
    sbc hl, de
    jr c, msx_div_add
    inc a
    jr msx_div_sub
msx_div_add:
    add hl, de
    or a
    jr nz, msx_div_show
    bit 0, b
    ret z
msx_div_show:
    set 0, b
    add a, #0x30
    call 0x00A2
    ret

_msx_beep::
    push ix
    call 0x00C0
    pop ix
    ret

_msx_gicini::
    push ix
    call 0x0090
    pop ix
    ret

_msx_wrtpsg::
    ; A = reg, L = val -> BIOS expects A = reg, E = val
    ld e, l
    push ix
    call 0x0093
    pop ix
    ret

_msx_rdpsg::
    push ix
    call 0x0096
    pop ix
    ret

_msx_wait_vblank::
    halt
    ret

_msx_gtstck::
    push ix
    call 0x00D5
    pop ix
    ret

_msx_gttrig::
    push ix
    call 0x00D8
    pop ix
    ret

_msx_chget::
    push ix
    call 0x009F
    pop ix
    ret

_msx_chsns::
    push ix
    call 0x009C
    pop ix
    ld a, #0
    ret z
    inc a
    ret

_msx_snsmat::
    push ix
    call 0x0141
    pop ix
    ret

_msx_kilbuf::
    push ix
    call 0x0156
    pop ix
    ret

_msx_wrtvrm::
    ; HL = addr, (sp+2) = val (1 byte, callee-cleanup)
    ex de, hl
    ld hl, #2
    add hl, sp
    ld a, (hl)
    ex de, hl
    push ix
    call 0x004D
    pop ix
    pop hl
    inc sp
    jp (hl)

_msx_rdvrm::
    push ix
    call 0x004A
    pop ix
    ret

_msx_filvrm::
    ; HL = addr, DE = len, (sp+2) = val (1 byte, callee-cleanup)
    ld b, d
    ld c, e
    push hl
    ld hl, #4
    add hl, sp
    ld a, (hl)
    pop hl
    push ix
    call 0x0056
    pop ix
    pop hl
    inc sp
    jp (hl)

_msx_ldirvm::
    ; HL = vram_dst, DE = ram_src, (sp+2) = len (2 bytes, callee-cleanup)
    push ix
    ld ix, #0
    add ix, sp
    ld c, 4(ix)
    ld b, 5(ix)
    ex de, hl
    call 0x005C
    pop ix
    pop hl
    inc sp
    inc sp
    jp (hl)

_msx_wrtvdp::
    ; A = reg, L = val -> BIOS expects B = val, C = reg
    ld c, a
    ld b, l
    push ix
    call 0x0047
    pop ix
    ret

; --- Sprites (TMS9918A hardware planes 0-31) ---

_msx_sprite_clear::
    push ix
    call 0x0069         ; CLRSPR
    pop ix
    ret

_msx_sprite_mode::
    ; A = mode (bits 0-1: 0=8x8, 1=8x8 mag, 2=16x16, 3=16x16 mag)
    and #0x03
    ld b, a
    ld a, (0xF3E0)      ; RG1SAV
    and #0xFC
    or b
    ld b, a
    ld c, #1            ; VDP R#1
    push ix
    call 0x0047         ; WRTVDP (updates RG1SAV)
    pop ix
    ret

_msx_sprite_pattern::
    ; A = pattern id, DE = RAM/ROM src (8 bytes for 8x8, 32 bytes for 16x16)
    push de
    push ix
    call 0x0084         ; CALPAT: A = id -> HL = VRAM dst
    pop ix
    pop de              ; DE = src
    ex de, hl           ; HL = src, DE = VRAM dst
    ld bc, #8
    ld a, (0xF3E0)      ; RG1SAV bit 1 = 16x16 sprite mode
    and #0x02
    jr z, msx_sp_copy
    ld c, #32
msx_sp_copy:
    push ix
    call 0x005C         ; LDIRVM: HL=src, DE=VRAM dst, BC=len
    pop ix
    ret

_msx_sprite_put::
    ; A = plane, L = x, (sp+2) = y, (sp+3) = pattern, (sp+4) = color
    push ix
    ld ix, #0
    add ix, sp          ; IX+2=ret, IX+4=y, IX+5=pattern, IX+6=color
    ld d, l             ; save x in D
    push de
    call 0x0087         ; CALATR: A = plane -> HL = SAT VRAM addr
    pop de              ; D = x
    ld a, 4(ix)         ; y
    dec a               ; TMS9918A displays sprites at Y+1
    cp #0xD0            ; avoid accidental 0xD0 list terminator
    jr nz, msx_sp_y_ok
    inc a               ; 0xD0 -> 0xD1
msx_sp_y_ok:
    ld e, a             ; E = y_hw, D = x
    ld a, 5(ix)         ; pattern
    ld c, a
    ld a, (0xF3E0)      ; RG1SAV bit 1 = 16x16 sprite mode
    and #0x02
    ld a, c
    jr z, msx_sp_pat_ok
    add a, a            ; 16x16 SAT uses pattern index * 4
    add a, a
msx_sp_pat_ok:
    ld c, a             ; C = pat_hw
    ld b, 6(ix)         ; B = color (may include SPRITE_EC bit 7)
    push bc             ; [pat_hw, color]
    push de             ; [y_hw, x] -> SP = [y_hw, x, pat_hw, color]
    ex de, hl           ; DE = SAT VRAM addr
    ld hl, #0
    add hl, sp          ; HL = stack buffer
    ld bc, #4
    call 0x005C         ; LDIRVM
    pop hl              ; discard DE
    pop hl              ; discard BC
    pop ix
    pop hl              ; return address
    inc sp              ; callee cleanup: y
    inc sp              ; callee cleanup: pattern
    inc sp              ; callee cleanup: color
    jp (hl)

_msx_sprite_hide::
    ; A = plane (writes 0xD1 to Y so higher planes remain visible)
    push ix
    call 0x0087         ; CALATR: A = plane -> HL = SAT VRAM addr
    ld a, #0xD1
    call 0x004D         ; WRTVRM
    pop ix
    ret

_msx_sprite_collision::
    ld a, (0xF3E7)      ; STATFL (VDP S#0 mirror)
    and #0x20           ; bit 5 = sprite coincidence
    ret z
    ld a, #1
    ret

_msx_sprite_fifth::
    ; MSX1 (TMS9918A) only: returns 5th-sprite plane (0-31) or SPRITE_NONE (0xFF)
    ld a, (0xF3E7)      ; STATFL (VDP S#0 mirror)
    bit 6, a            ; bit 6 = 5S (>4 sprites on a scanline)
    jr z, msx_sf_none
    and #0x1F           ; FS4..FS0 = offending sprite plane
    ret
msx_sf_none:
    ld a, #0xFF
    ret

; --- Tile / Character Pattern Redefinition ---

_msx_pattern_base::
    ld hl, (0xF924)     ; CGPBAS
    ret

_msx_tile_pattern::
    ; A = ch, DE = 8-byte pattern pointer
    ld l, a
    ld h, #0
    add hl, hl
    add hl, hl
    add hl, hl          ; HL = ch * 8
    ld bc, (0xF924)     ; CGPBAS
    add hl, bc          ; HL = VRAM dst
    ex de, hl           ; HL = src, DE = VRAM dst
    ld bc, #8
    push ix
    call 0x005C         ; LDIRVM
    pop ix
    ret

_msx_tile_patterns::
    ; A = first_ch, DE = count, (sp+2..3) = data pointer
    ld l, a
    ld h, #0
    add hl, hl
    add hl, hl
    add hl, hl          ; HL = first_ch * 8
    ld bc, (0xF924)     ; CGPBAS
    add hl, bc          ; HL = VRAM dst
    ex de, hl           ; DE = VRAM dst, HL = count
    add hl, hl
    add hl, hl
    add hl, hl          ; HL = count * 8
    ld b, h
    ld c, l             ; BC = byte count
    push ix
    ld ix, #0
    add ix, sp          ; IX+4=data_lo, IX+5=data_hi
    ld a, b
    or c
    jr z, msx_tp_done
    ld l, 4(ix)
    ld h, 5(ix)         ; HL = src
    call 0x005C         ; LDIRVM
msx_tp_done:
    pop ix
    pop hl              ; return address
    inc sp              ; callee cleanup: data (2 bytes)
    inc sp
    jp (hl)

_msx_tile_pattern_bank::
    ; A = bank (0-2 or 0xFF for all 3), L = ch, (sp+2..3) = data
    ld bc, (0xF924)     ; CGPBAS
    jr msx_write_bank_8

_msx_tile_color_bank::
    ; A = bank (0-2 or 0xFF for all 3), L = ch, (sp+2..3) = colors
    ld bc, (0xF3C9)     ; GRPCOL
msx_write_bank_8:
    push ix
    ld ix, #0
    add ix, sp          ; IX+4=src_lo, IX+5=src_hi
    ld h, #0
    add hl, hl
    add hl, hl
    add hl, hl          ; HL = ch * 8
    add hl, bc          ; HL = base + ch * 8
    ex de, hl           ; DE = bank 0 VRAM dst
    cp #0xFF
    jr z, msx_wb8_all
    and #0x03
    rlca
    rlca
    rlca                ; bank * 8 added to D (+bank * 0x0800)
    add a, d
    ld d, a
    ld l, 4(ix)
    ld h, 5(ix)
    ld bc, #8
    push ix
    call 0x005C         ; LDIRVM
    pop ix
    jr msx_wb8_done
msx_wb8_all:
    ld b, #3
msx_wb8_loop:
    push bc
    push de
    ld l, 4(ix)
    ld h, 5(ix)
    ld bc, #8
    push ix
    call 0x005C         ; LDIRVM
    pop ix
    pop de
    ld a, d
    add a, #0x08
    ld d, a
    pop bc
    djnz msx_wb8_loop
msx_wb8_done:
    pop ix
    pop hl              ; return address
    inc sp              ; callee cleanup: data (2 bytes)
    inc sp
    jp (hl)

_msx_tile_color_group::
    ; A = group (0-31, ch >> 3), L = fg, (sp+2) = bg (1 byte)
    ld e, a
    ld a, l
    and #0x0F
    rlca
    rlca
    rlca
    rlca
    ld b, a             ; B = fg << 4
    ld hl, #2
    add hl, sp
    ld a, (hl)
    and #0x0F
    or b                ; A = (fg << 4) | bg
    ld hl, (0xF3BF)     ; T32COL
    ld d, #0
    add hl, de          ; HL = T32COL + group
    push ix
    call 0x004D         ; WRTVRM
    pop ix
    pop hl              ; return address
    inc sp              ; callee cleanup: bg (1 byte)
    jp (hl)
`;

const STD_HEADERS = [
  'stdint.h',
  'stddef.h',
  'stdbool.h',
  'limits.h',
  'string.h',
  'stdlib.h',
  'ctype.h',
  'stdarg.h',
  'inttypes.h',
  'iso646.h',
  'errno.h',
  'float.h',
  'math.h',
  'sdcc-lib.h',
  'asm/default/features.h',
  'asm/z80/features.h',
];

interface EmscriptenFS {
  mkdirTree(path: string): void;
  writeFile(path: string, data: string | Uint8Array): void;
  readFile(path: string, opts?: { encoding?: 'utf8' }): Uint8Array | string;
}

interface EmscriptenModule {
  FS: EmscriptenFS;
  callMain(args: string[]): number;
}

type ModuleFactory = (opts: Record<string, unknown>) => Promise<EmscriptenModule>;

interface ToolchainCache {
  createMcpp: ModuleFactory;
  createSdcc: ModuleFactory;
  createSdasz80: ModuleFactory;
  createSdldz80: ModuleFactory;
  wasm: {
    mcpp: ArrayBuffer;
    sdcc: ArrayBuffer;
    sdasz80: ArrayBuffer;
    sdld: ArrayBuffer;
  };
  headers: Record<string, Uint8Array>;
  z80Lib: Uint8Array;
  crt0Rel: Uint8Array;
  crt0Cache: Map<string, Uint8Array>;
}

let cachedToolchain: ToolchainCache | null = null;
let loadingPromise: Promise<ToolchainCache> | null = null;

function sdccAssetUrl(path: string): string {
  const base = new URL(import.meta.env.BASE_URL, window.location.href);
  return new URL(`sdcc/${path}`, base).href;
}

async function fetchBinary(path: string): Promise<ArrayBuffer> {
  const res = await fetch(sdccAssetUrl(path));
  if (!res.ok) {
    throw new Error(`Failed to fetch SDCC asset: ${path} (${res.status})`);
  }
  return res.arrayBuffer();
}

async function loadFactory(filename: string): Promise<ModuleFactory> {
  const mod = (await import(/* @vite-ignore */ sdccAssetUrl(filename))) as {
    default: ModuleFactory;
  };
  if (typeof mod.default !== 'function') {
    throw new Error(`Invalid SDCC module export in ${filename}`);
  }
  return mod.default;
}

async function ensureToolchain(onProgress?: (stage: string) => void): Promise<ToolchainCache> {
  if (cachedToolchain) return cachedToolchain;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    onProgress?.('Downloading SDCC 4.6.0 WebAssembly compiler...');

    const [
      createMcpp,
      createSdcc,
      createSdasz80,
      createSdldz80,
      mcppWasm,
      sdccWasm,
      sdasz80Wasm,
      sdldWasm,
      z80LibBuf,
      ...headerBufs
    ] = await Promise.all([
      loadFactory('mcpp.js'),
      loadFactory('sdcc.js'),
      loadFactory('sdasz80.js'),
      loadFactory('sdld.js'),
      fetchBinary('mcpp.wasm'),
      fetchBinary('sdcc.wasm'),
      fetchBinary('sdasz80.wasm'),
      fetchBinary('sdld.wasm'),
      fetchBinary('lib/z80/z80.lib'),
      ...STD_HEADERS.map((h) => fetchBinary(`include/${h}`)),
    ]);

    const headers: Record<string, Uint8Array> = {};
    STD_HEADERS.forEach((name, idx) => {
      headers[name] = new Uint8Array(headerBufs[idx]);
    });

    onProgress?.('Preparing MSX C runtime (crt0)...');
    const asMod = await createSdasz80({
      wasmBinary: sdasz80Wasm.slice(0),
      locateFile: (file: string) => sdccAssetUrl(file),
      print: () => {},
      printErr: () => {},
    });
    asMod.FS.writeFile('/crt0.s', CRT0_SOURCE);
    const crt0Exit = asMod.callMain(['-g', '-o', '/crt0.rel', '/crt0.s']);
    if (crt0Exit !== 0) {
      throw new Error('Internal error: failed to assemble MSX crt0.s');
    }
    const crt0Rel = asMod.FS.readFile('/crt0.rel') as Uint8Array;

    const tc: ToolchainCache = {
      createMcpp,
      createSdcc,
      createSdasz80,
      createSdldz80,
      wasm: {
        mcpp: mcppWasm,
        sdcc: sdccWasm,
        sdasz80: sdasz80Wasm,
        sdld: sdldWasm,
      },
      headers,
      z80Lib: new Uint8Array(z80LibBuf),
      crt0Rel: new Uint8Array(crt0Rel),
      crt0Cache: new Map(),
    };
    cachedToolchain = tc;
    return tc;
  })().catch((err) => {
    loadingPromise = null;
    throw err;
  });

  return loadingPromise;
}

export function isSdccLoaded(): boolean {
  return cachedToolchain !== null;
}

export function normalizeProjectPath(raw: string): string {
  const parts = raw
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .split('/')
    .filter((p) => p.length > 0 && p !== '.');
  if (parts.some((p) => p === '..')) return '';
  return parts.join('/');
}

export function isCSourceFile(filename: string): boolean {
  return /\.c$/i.test(filename);
}

export function isHeaderFile(filename: string): boolean {
  return /\.h$/i.test(filename);
}

function getDirname(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx === -1 ? '' : path.slice(0, idx);
}

function parseLineDiagnostic(
  raw: string,
  fallbackFile: string
): { file: string; line: number; message: string; isWarning: boolean } {
  const cleaned = raw.trim();
  // Match "/project/src/foo.c:12: error ...", "/include/msx.h:4: ...", "foo.c:12: ..."
  const m1 = cleaned.match(/^(?:\/(?:project|include)\/)?([A-Za-z0-9_./-]+\.[chCH])[:(](\d+)(?:[,:]\d+)?[):]?\s*(.*)/);
  if (m1) {
    const line = parseInt(m1[2], 10);
    const msg = m1[3] || cleaned;
    return {
      file: normalizeProjectPath(m1[1]) || fallbackFile,
      line: Number.isFinite(line) ? line : 1,
      message: msg,
      isWarning: /\bwarning\b/i.test(msg) && !/\berror\b/i.test(msg),
    };
  }
  // Match mcpp style: "foo.c", line 12: ...
  const m2 = cleaned.match(/"(?:\/(?:project|include)\/)?([^"]+\.[chCH])",\s*line\s+(\d+):\s*(.*)/i);
  if (m2) {
    const line = parseInt(m2[2], 10);
    const msg = m2[3] || cleaned;
    return {
      file: normalizeProjectPath(m2[1]) || fallbackFile,
      line: Number.isFinite(line) ? line : 1,
      message: msg,
      isWarning: /\bwarning\b/i.test(msg) && !/\berror\b/i.test(msg),
    };
  }
  const m3 = cleaned.match(/line\s+(\d+):\s*(.*)/i);
  if (m3) {
    const line = parseInt(m3[1], 10);
    const msg = m3[2] || cleaned;
    return {
      file: fallbackFile,
      line: Number.isFinite(line) ? line : 1,
      message: msg,
      isWarning: /\bwarning\b/i.test(msg) && !/\berror\b/i.test(msg),
    };
  }
  return {
    file: fallbackFile,
    line: 1,
    message: cleaned,
    isWarning: /\bwarning\b/i.test(cleaned) && !/\berror\b/i.test(cleaned),
  };
}

function ihxToRom(
  ihx: string,
  baseAddr = 0x4000,
  minRomSize = 16384
): { romBytes: Uint8Array; maxOffset: number } {
  const bytes = new Map<number, number>();
  let extAddr = 0;
  let maxEnd = 0;

  for (const rawLine of ihx.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith(':')) continue;
    const byteCount = parseInt(line.slice(1, 3), 16);
    const addr = parseInt(line.slice(3, 7), 16);
    const recordType = parseInt(line.slice(7, 9), 16);

    if (recordType === 0x00) {
      const absBase = extAddr + addr;
      for (let i = 0; i < byteCount; i++) {
        const value = parseInt(line.slice(9 + i * 2, 11 + i * 2), 16);
        const offset = absBase + i - baseAddr;
        if (offset >= 0 && offset < 0xc000) {
          bytes.set(offset, value);
          if (offset + 1 > maxEnd) maxEnd = offset + 1;
        }
      }
    } else if (recordType === 0x04) {
      extAddr = parseInt(line.slice(9, 13), 16) << 16;
    } else if (recordType === 0x01) {
      break;
    }
  }

  let romSize = minRomSize;
  if (maxEnd > 16384 && maxEnd <= 32768) {
    romSize = 32768;
  } else if (maxEnd > 32768) {
    romSize = 49152;
  }

  const romBytes = new Uint8Array(romSize);
  // Fill unused cartridge space with 0xFF (standard EPROM convention)
  romBytes.fill(0xff);
  for (const [offset, value] of bytes) {
    if (offset < romBytes.length) {
      romBytes[offset] = value;
    }
  }

  return { romBytes, maxOffset: maxEnd };
}

function parseMapSizes(mapText: string): { codeSize: number; dataSize: number } {
  const codeMatch = mapText.match(/^\s*([0-9A-F]{8})\s+l__CODE\b/m);
  const initerMatch = mapText.match(/^\s*([0-9A-F]{8})\s+l__INITIALIZER\b/m);
  const dataMatch = mapText.match(/^\s*([0-9A-F]{8})\s+l__DATA\b/m);
  const initdMatch = mapText.match(/^\s*([0-9A-F]{8})\s+l__INITIALIZED\b/m);

  const codeSize =
    (codeMatch ? parseInt(codeMatch[1], 16) : 0) +
    (initerMatch ? parseInt(initerMatch[1], 16) : 0) +
    16; // AB header
  const dataSize =
    (dataMatch ? parseInt(dataMatch[1], 16) : 0) +
    (initdMatch ? parseInt(initdMatch[1], 16) : 0);
  return { codeSize, dataSize };
}

export async function compileMsxCProject(
  inputFiles: ProjectFile[],
  options: CCompileOptions = {}
): Promise<CCompileResult> {
  const start = performance.now();
  const logs: string[] = [];
  const errors: CCompileError[] = [];
  const warnings: string[] = [];

  // Normalize paths and preserve unique project files
  const files: ProjectFile[] = [];
  const seenNames = new Set<string>();
  for (const f of inputFiles) {
    const name = normalizeProjectPath(f.name);
    if (!name || seenNames.has(name)) continue;
    seenNames.add(name);
    files.push({
      name,
      content: f.content.endsWith('\n') ? f.content : `${f.content}\n`,
    });
  }

  const cFiles = files.filter((f) => isCSourceFile(f.name));
  if (cFiles.length === 0) {
    return {
      ok: false,
      fileCount: 0,
      codeSize: 0,
      romSize: 0,
      dataSize: 0,
      durationMs: Math.round(performance.now() - start),
      errors: [{ line: 1, message: 'No .c source files in project. Add at least one .c file.' }],
      warnings,
      logs,
    };
  }

  let tc: ToolchainCache;
  try {
    tc = await ensureToolchain(options.onProgress);
  } catch (err) {
    return {
      ok: false,
      fileCount: cFiles.length,
      codeSize: 0,
      romSize: 0,
      dataSize: 0,
      durationMs: Math.round(performance.now() - start),
      errors: [{ line: 1, message: err instanceof Error ? err.message : String(err) }],
      warnings,
      logs,
    };
  }

  const optFlag = options.optimize === 'speed' ? '--opt-code-speed' : '--opt-code-size';
  const projectFileSet = new Set(files.map((f) => f.name));
  const compiledUnits: Array<{ sourceFile: ProjectFile; relPath: string; rawAsm: string }> = [];

  for (let i = 0; i < cFiles.length; i++) {
    const sourceFile = cFiles[i];
    const relPath = `/unit_${i}.rel`;
    const unitLabel = cFiles.length > 1 ? ` (${i + 1}/${cFiles.length})` : '';

    // Stage 1: Preprocess with mcpp
    options.onProgress?.(`Preprocessing ${sourceFile.name}${unitLabel}...`);
    const mcppErrs: string[] = [];
    const mcpp = await tc.createMcpp({
      wasmBinary: tc.wasm.mcpp.slice(0),
      locateFile: (file: string) => sdccAssetUrl(file),
      print: (line: string) => logs.push(line),
      printErr: (line: string) => mcppErrs.push(line),
    });

    mcpp.FS.mkdirTree('/include/asm/default');
    mcpp.FS.mkdirTree('/include/asm/z80');
    for (const [name, data] of Object.entries(tc.headers)) {
      mcpp.FS.writeFile(`/include/${name}`, data);
    }
    mcpp.FS.writeFile('/include/msx.h', MSX_H_SOURCE);

    mcpp.FS.mkdirTree('/project');
    for (const projFile of files) {
      const dir = getDirname(projFile.name);
      if (dir) {
        mcpp.FS.mkdirTree(`/project/${dir}`);
      }
      mcpp.FS.writeFile(`/project/${projFile.name}`, projFile.content);
    }

    const mcppExit = mcpp.callMain([
      '-I/project',
      '-I/include',
      '-D__SDCC=4_6_0',
      '-D__SDCC_z80',
      '-D__SDCC_CHAR_UNSIGNED',
      '-D__STDC_VERSION__=201112L',
      `/project/${sourceFile.name}`,
      '/out.i',
    ]);

    for (const raw of mcppErrs) {
      if (!raw.trim()) continue;
      const diag = parseLineDiagnostic(raw, sourceFile.name);
      const diagFile = projectFileSet.has(diag.file) ? diag.file : sourceFile.name;
      if (diag.isWarning && mcppExit === 0) {
        warnings.push(`${diagFile}:${diag.line}: ${diag.message}`);
      } else if (/error|fatal|not found|unterminated|illegal/i.test(raw) || mcppExit !== 0) {
        errors.push({ file: diagFile, line: diag.line, message: diag.message });
      }
    }

    if (mcppExit !== 0) {
      if (errors.length === 0) {
        errors.push({ file: sourceFile.name, line: 1, message: `Preprocessing ${sourceFile.name} failed.` });
      }
      return {
        ok: false,
        fileCount: cFiles.length,
        codeSize: 0,
        romSize: 0,
        dataSize: 0,
        durationMs: Math.round(performance.now() - start),
        errors,
        warnings,
        logs,
      };
    }

    const preprocessed = mcpp.FS.readFile('/out.i', { encoding: 'utf8' }) as string;
    const preBytes = new TextEncoder().encode(preprocessed);

    // Stage 2: Compile C to Z80 assembly with SDCC 4.6.0
    options.onProgress?.(`Compiling ${sourceFile.name}${unitLabel}...`);
    const sdccErrs: string[] = [];
    let stdinPos = 0;
    const sdcc = await tc.createSdcc({
      wasmBinary: tc.wasm.sdcc.slice(0),
      locateFile: (file: string) => sdccAssetUrl(file),
      stdin: () => (stdinPos < preBytes.length ? preBytes[stdinPos++] : null),
      print: (line: string) => logs.push(line),
      printErr: (line: string) => sdccErrs.push(line),
    });

    const sdccExit = sdcc.callMain([
      '-mz80',
      '--c1mode',
      '--std-c11',
      '--no-std-crt0',
      '--no-c-code-in-asm',
      optFlag,
      '-o',
      '/out.asm',
    ]);

    for (const raw of sdccErrs) {
      if (!raw.trim()) continue;
      const diag = parseLineDiagnostic(raw, sourceFile.name);
      const diagFile = projectFileSet.has(diag.file) ? diag.file : sourceFile.name;
      if (diag.isWarning) {
        warnings.push(`${diagFile}:${diag.line}: ${diag.message}`);
      } else if (/error|syntax|fatal|undefined/i.test(raw) || sdccExit !== 0) {
        errors.push({ file: diagFile, line: diag.line, message: diag.message });
      }
    }

    if (sdccExit !== 0) {
      if (errors.length === 0) {
        errors.push({ file: sourceFile.name, line: 1, message: `Compiling ${sourceFile.name} failed.` });
      }
      return {
        ok: false,
        fileCount: cFiles.length,
        codeSize: 0,
        romSize: 0,
        dataSize: 0,
        durationMs: Math.round(performance.now() - start),
        errors,
        warnings,
        logs,
      };
    }

    const asm = sdcc.FS.readFile('/out.asm', { encoding: 'utf8' }) as string;
    compiledUnits.push({ sourceFile, relPath, rawAsm: asm });
  }

  const assembleUnit = async (
    asm: string,
    relPath: string
  ): Promise<{ ok: true; data: Uint8Array } | { ok: false; errs: string[] }> => {
    const asErrs: string[] = [];
    const asMod = await tc.createSdasz80({
      wasmBinary: tc.wasm.sdasz80.slice(0),
      locateFile: (file: string) => sdccAssetUrl(file),
      print: (line: string) => logs.push(line),
      printErr: (line: string) => asErrs.push(line),
    });
    asMod.FS.writeFile('/out.asm', asm);
    const asExit = asMod.callMain(['-g', '-o', relPath, '/out.asm']);
    if (asExit !== 0) {
      return { ok: false, errs: asErrs.filter((l) => l.trim().length > 0) };
    }
    return { ok: true, data: new Uint8Array(asMod.FS.readFile(relPath) as Uint8Array) };
  };

  const linkAll = async (
    crt0Rel: Uint8Array,
    relObjects: Array<{ relPath: string; data: Uint8Array }>
  ): Promise<
    | { ok: true; ihx: string; mapText: string; ldWarnings: string[] }
    | { ok: false; errs: string[] }
  > => {
    const ldErrs: string[] = [];
    const ldMod = await tc.createSdldz80({
      wasmBinary: tc.wasm.sdld.slice(0),
      locateFile: (file: string) => sdccAssetUrl(file),
      print: (line: string) => logs.push(line),
      printErr: (line: string) => ldErrs.push(line),
    });

    ldMod.FS.mkdirTree('/lib');
    ldMod.FS.writeFile('/lib/z80.lib', tc.z80Lib);
    ldMod.FS.writeFile('/crt0.rel', crt0Rel);
    for (const obj of relObjects) {
      ldMod.FS.writeFile(obj.relPath, obj.data);
    }

    const linkScript =
      [
        '-mjwx',
        '-i /main.ihx',
        '-b _CODE=0x4010',
        '-b _DATA=0xC000',
        '-k /lib',
        '-l z80.lib',
        '/crt0.rel',
        ...relObjects.map((o) => o.relPath),
        '-e',
      ].join('\n') + '\n';
    ldMod.FS.writeFile('/link.lk', linkScript);

    const ldExit = ldMod.callMain(['-nf', '/link.lk']);
    const meaningfulLdErrs = ldErrs.filter((l) => l.trim().length > 0);
    if (ldExit !== 0) {
      return { ok: false, errs: meaningfulLdErrs };
    }

    const ihx = ldMod.FS.readFile('/main.ihx', { encoding: 'utf8' }) as string;
    let mapText = '';
    try {
      mapText = ldMod.FS.readFile('/main.map', { encoding: 'utf8' }) as string;
    } catch {
      mapText = '';
    }
    return { ok: true, ihx, mapText, ldWarnings: meaningfulLdErrs };
  };

  const assembleAndLink = async (
    unitAsmList: string[],
    crt0Rel: Uint8Array,
    labelPrefix: string
  ): Promise<
    | { ok: true; ihx: string; mapText: string; ldWarnings: string[]; asmText: string }
    | { ok: false; stage: 'as'; file: string; errs: string[]; asmText: string }
    | { ok: false; stage: 'ld'; errs: string[]; asmText: string }
  > => {
    const relObjects: Array<{ relPath: string; data: Uint8Array }> = [];
    const asmChunks: string[] = [];

    for (let i = 0; i < compiledUnits.length; i++) {
      const { sourceFile, relPath } = compiledUnits[i];
      const unitAsm = unitAsmList[i];
      const unitLabel = compiledUnits.length > 1 ? ` (${i + 1}/${compiledUnits.length})` : '';
      asmChunks.push(`; === ${sourceFile.name} ===\n${unitAsm}`);
      options.onProgress?.(`${labelPrefix}${sourceFile.name}${unitLabel}...`);
      const asRes = await assembleUnit(unitAsm, relPath);
      if (!asRes.ok) {
        return { ok: false, stage: 'as', file: sourceFile.name, errs: asRes.errs, asmText: asmChunks.join('\n') };
      }
      relObjects.push({ relPath, data: asRes.data });
    }

    options.onProgress?.(
      cFiles.length > 1
        ? `Linking ${cFiles.length} object files into MSX ROM...`
        : 'Linking MSX ROM cartridge...'
    );
    const ldRes = await linkAll(crt0Rel, relObjects);
    if (!ldRes.ok) {
      return { ok: false, stage: 'ld', errs: ldRes.errs, asmText: asmChunks.join('\n') };
    }
    return { ...ldRes, asmText: asmChunks.join('\n') };
  };

  // Stage 2.5: Dead-code/data & unused crt0.s runtime pruning
  const rawAsmList = compiledUnits.map((u) => u.rawAsm);
  const shouldPrune = options.prune !== false;
  let prunedCrt0Count = 0;
  let prunedUserCount = 0;
  let prunedSymbols: string[] = [];
  let buildRes: Awaited<ReturnType<typeof assembleAndLink>>;

  if (shouldPrune) {
    options.onProgress?.('Pruning unused code, data, and crt0 routines...');
    const pruned = pruneMsxProject(rawAsmList, CRT0_SOURCE);
    let activeCrt0Rel = tc.crt0Rel;

    if (pruned.enabled) {
      if (pruned.prunedCrt0Symbols.length === 0) {
        activeCrt0Rel = tc.crt0Rel;
      } else {
        const cacheKey = pruned.keptCrt0Symbols.slice().sort().join(',');
        const cached = tc.crt0Cache.get(cacheKey);
        if (cached) {
          activeCrt0Rel = cached;
        } else {
          const crt0Res = await assembleUnit(pruned.prunedCrt0Asm, '/crt0.rel');
          if (crt0Res.ok) {
            tc.crt0Cache.set(cacheKey, crt0Res.data);
            activeCrt0Rel = crt0Res.data;
          } else {
            // Fall back to full crt0 if pruned runtime ever fails to assemble
            activeCrt0Rel = tc.crt0Rel;
          }
        }
      }

      buildRes = await assembleAndLink(pruned.prunedUserAsm, activeCrt0Rel, 'Assembling ');
      if (buildRes.ok) {
        prunedCrt0Count = activeCrt0Rel === tc.crt0Rel ? 0 : pruned.prunedCrt0Symbols.length;
        prunedUserCount = pruned.prunedUserSymbols.length;
        prunedSymbols = [
          ...(prunedCrt0Count > 0 ? pruned.prunedCrt0Symbols : []),
          ...pruned.prunedUserSymbols,
        ];
      } else {
        // Safety net: retry once unpruned so pruning can never break valid C code
        warnings.push('Pruning fallback: retrying unpruned build.');
        buildRes = await assembleAndLink(rawAsmList, tc.crt0Rel, 'Assembling ');
      }
    } else {
      buildRes = await assembleAndLink(rawAsmList, tc.crt0Rel, 'Assembling ');
    }
  } else {
    buildRes = await assembleAndLink(rawAsmList, tc.crt0Rel, 'Assembling ');
  }

  if (!buildRes.ok) {
    if (buildRes.stage === 'as') {
      for (const raw of buildRes.errs) {
        errors.push({ file: buildRes.file, line: 1, message: raw.trim() });
      }
      if (errors.length === 0) {
        errors.push({ file: buildRes.file, line: 1, message: `Assembling ${buildRes.file} failed.` });
      }
    } else {
      for (const raw of buildRes.errs) {
        errors.push({ line: 1, message: raw.trim() });
      }
      if (errors.length === 0) {
        errors.push({ line: 1, message: 'Linking failed (check undefined symbols or missing main()).' });
      }
    }
    return {
      ok: false,
      asm: buildRes.asmText,
      fileCount: cFiles.length,
      codeSize: 0,
      romSize: 0,
      dataSize: 0,
      durationMs: Math.round(performance.now() - start),
      errors,
      warnings,
      logs,
    };
  }

  for (const raw of buildRes.ldWarnings) {
    warnings.push(raw);
  }

  const { romBytes, maxOffset } = ihxToRom(buildRes.ihx, 0x4000, options.minRomSize ?? 16384);
  const { codeSize, dataSize } = parseMapSizes(buildRes.mapText);

  return {
    ok: true,
    romBytes,
    ihx: buildRes.ihx,
    asm: buildRes.asmText,
    fileCount: cFiles.length,
    codeSize: codeSize || maxOffset,
    romSize: romBytes.length,
    dataSize,
    durationMs: Math.round(performance.now() - start),
    prunedCrt0Count,
    prunedUserCount,
    prunedSymbols,
    errors: [],
    warnings,
    logs,
  };
}

export async function compileMsxC(
  source: string,
  options: CCompileOptions = {}
): Promise<CCompileResult> {
  return compileMsxCProject([{ name: 'main.c', content: source }], options);
}
