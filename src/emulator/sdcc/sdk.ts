import msxHSourceRaw from '../../../docs/sdk/msx.h?raw';
import crt0CSourceRaw from '../../../docs/sdk/crt0.c?raw';
import crt0SourceRaw from '../../../docs/sdk/crt0.s?raw';
import { MsxCHelperDoc } from './types';

/**
 * Single source of truth: loaded directly from `docs/sdk/msx.h`, `docs/sdk/crt0.c`, and `docs/sdk/crt0.s`
 * so the browser compiler and standalone exported SDK stay permanently in sync.
 */
export const MSX_H_SOURCE = msxHSourceRaw;
export const CRT0_C_SOURCE = crt0CSourceRaw;
export const CRT0_SOURCE = crt0SourceRaw;

export const MSX_C_HELPERS: MsxCHelperDoc[] = [
  { label: 'bios_chgmod', detail: '(uint8_t mode)', info: 'Switch screen mode (0=40x24, 1=32x24, 2=256x192, 3=64x48)' },
  { label: 'bios_color', detail: '(uint8_t fg, uint8_t bg, uint8_t bd)', info: 'Set foreground, background, and border colors (0-15)' },
  { label: 'bios_cls', detail: '()', info: 'Clear the current text or graphics screen' },
  { label: 'bios_chput', detail: '(char c)', info: 'Print a single character via BIOS CHPUT' },
  { label: 'bios_posit', detail: '(uint8_t x, uint8_t y)', info: 'Move text cursor to column x, row y (1-based)' },
  { label: 'msx_print', detail: '(const char *s)', info: 'Print a null-terminated string at the cursor' },
  { label: 'msx_print_u16', detail: '(uint16_t n)', info: 'Print an unsigned 16-bit integer in decimal' },
  { label: 'msx_print_hex8', detail: '(uint8_t v)', info: 'Print an 8-bit value as two hex digits' },
  { label: 'msx_debug', detail: '(const char *format, ...)', info: 'Send variadic debug argument pointer to OpenMSX debug device ports 0x2E/0x2F' },
  { label: 'bios_beep', detail: '()', info: 'Play the standard MSX BIOS beep sound' },
  { label: 'bios_gicini', detail: '()', info: 'Initialize the AY-3-8910 PSG sound chip' },
  { label: 'bios_wrtpsg', detail: '(uint8_t reg, uint8_t val)', info: 'Write value to PSG register (0-15)' },
  { label: 'bios_rdpsg', detail: '(uint8_t reg)', info: 'Read current value of PSG register (0-15)' },
  { label: 'msx_wait_vblank', detail: '()', info: 'Wait for next vertical blank interrupt (HALT)' },
  { label: 'msx_machine', detail: '()', info: 'Return MSX machine type (0=MSX1, 1=MSX2, 2=MSX2+, 3=turbo R)' },
  { label: 'msx_vblank_set', detail: '(MsxVblankFn fn)', info: 'Call a C or Z80 assembly routine on every VBLANK via H.TIMI (NULL clears)' },
  { label: 'msx_vblank_clear', detail: '()', info: 'Uninstall the VBLANK hook and restore the original BIOS H.TIMI' },
  { label: 'bios_gtstck', detail: '(uint8_t id)', info: 'Read joystick/cursors (0=keys, 1=port1, 2=port2)' },
  { label: 'bios_gttrig', detail: '(uint8_t id)', info: 'Read trigger button (0=Space, 1-4=joystick buttons)' },
  { label: 'bios_chget', detail: '()', info: 'Wait for a key press and return its ASCII code' },
  { label: 'bios_chsns', detail: '()', info: 'Return 1 if a key is waiting in buffer, 0 otherwise' },
  { label: 'bios_snsmat', detail: '(uint8_t row)', info: 'Read raw keyboard matrix row (0=pressed bit)' },
  { label: 'bios_kilbuf', detail: '()', info: 'Clear the BIOS keyboard buffer' },
  { label: 'bios_wrtvrm', detail: '(uint16_t addr, uint8_t val)', info: 'Write one byte to VDP VRAM address' },
  { label: 'vdp_poke', detail: '(uint16_t addr, uint8_t val)', info: 'Direct V9938/V9958 16-bit VRAM byte write via R#14 (avoids 14-bit 0x3FFF wraparound)' },
  { label: 'vdp_fill16', detail: '(uint16_t addr, uint16_t len, uint8_t val)', info: 'Direct V9938/V9958 16-bit VRAM fill via R#14' },
  { label: 'bios_rdvrm', detail: '(uint16_t addr)', info: 'Read one byte from VDP VRAM address' },
  { label: 'bios_filvrm', detail: '(uint16_t addr, uint16_t len, uint8_t val)', info: 'Fill a region of VDP VRAM with a byte' },
  { label: 'bios_ldirvm', detail: '(uint16_t vram_dst, const void *src, uint16_t len)', info: 'Copy bytes from RAM/ROM to VDP VRAM' },
  { label: 'bios_wrtvdp', detail: '(uint8_t reg, uint8_t val)', info: 'Write value to VDP register' },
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
