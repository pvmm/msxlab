# C Programming with SDCC & `msx.h`

MSXLab includes **SDCC 4.6.0** compiled to WebAssembly (`public/sdcc/`), allowing you to compile standard C11 code into playable MSX cartridge `.rom` files completely inside your browser.

## Compilation Pipeline

When you press **Run** or **Export → MSX Cartridge (.rom)** in **C (SDCC)** mode, `src/emulator/sdcc.ts` downloads and caches the WASM toolchain on first use, then executes four stages in Emscripten MEMFS:

1. **`mcpp`** — Preprocesses `main.c` against bundled headers (`<stdint.h>`, `<stdbool.h>`, `<stddef.h>`, `<string.h>`, `<stdlib.h>`, `<limits.h>`, `<math.h>`, etc.) and the built-in `"msx.h"`.
2. **`sdcc` (`-mz80 --c1mode --std-c11 --no-std-crt0 --opt-code-size`)** — Compiles preprocessed C into Z80 assembly.
3. **`sdasz80`** — Assembles the generated Z80 assembly alongside the MSX cartridge startup file (`crt0.s`).
4. **`sdld` + `z80.lib`** — Links `crt0.rel`, `main.rel`, and SDCC's Z80 runtime library into Intel HEX (`.ihx`), then converts it into a `0xFF`-padded **16KB** (or **32KB** / **48KB**) MSX `.rom` image.

## Cartridge Memory Map (`crt0.s`)

| Segment / Region | Address | Purpose |
| --- | --- | --- |
| `_HEADER` | `0x4000`–`0x400F` | 16-byte MSX cartridge header (`"AB"` + init entry vector) |
| `_CODE`, `_HOME`, `_INITIALIZER`, `_GSINIT` | `0x4010`+ | Cartridge ROM code, constants, and global initializers |
| `_DATA`, `_INITIALIZED` | `0xC000`+ | Zero-initialized and initialized RAM variables in MSX Page 3 |
| Stack (`SP`) | `0xF380` (grows down) | Standard MSX system RAM top before system work area |

At boot, `crt0.s` disables interrupts, sets `SP = 0xF380`, zeroes `_DATA`, copies `_INITIALIZER` ROM bytes into `_INITIALIZED` RAM, enables interrupts, runs `gsinit`, and calls `main()`.

## `msx.h` Reference

Include `"msx.h"` in any C pen (no external file upload needed).

### Screen & Text

- `void msx_chgmod(uint8_t mode)` — Switch TMS9918A video mode (`0` = 40×24 text, `1` = 32×24 tiles, `2` = 256×192 graphics, `3` = 64×48 multicolor).
- `void msx_color(uint8_t fg, uint8_t bg, uint8_t bd)` — Set foreground, background, and border colors (`0`–`15`).
- `void msx_cls(void)` — Clear active screen.
- `void msx_posit(uint8_t x, uint8_t y)` — Set cursor to 1-based column `x`, row `y`.
- `void msx_chput(char c)` — Print a single character via BIOS `CHPUT`.
- `void msx_print(const char *s)` — Print a null-terminated string.
- `void msx_print_u16(uint16_t n)` — Print an unsigned 16-bit integer in decimal.
- `void msx_print_hex8(uint8_t v)` — Print an 8-bit value as two uppercase hex digits.

### VDP / VRAM

- `void msx_wrtvrm(uint16_t addr, uint8_t val)` — Write one byte to VRAM address `addr`.
- `uint8_t msx_rdvrm(uint16_t addr)` — Read one byte from VRAM address `addr`.
- `void msx_filvrm(uint16_t addr, uint16_t len, uint8_t val)` — Fill `len` VRAM bytes starting at `addr` with `val`.
- `void msx_ldirvm(uint16_t vram_dst, const void *src, uint16_t len)` — Copy `len` bytes from RAM/ROM `src` to VRAM `vram_dst`.
- `void msx_wrtvdp(uint8_t reg, uint8_t val)` — Write value to VDP register `reg`.

### Sound (AY-3-8910 PSG) & Timing

- `void msx_wait_vblank(void)` — Halt Z80 CPU until the next vertical blank interrupt.
- `void msx_beep(void)` — Play standard MSX BIOS beep.
- `void msx_gicini(void)` — Initialize the AY-3-8910 PSG chip.
- `void msx_wrtpsg(uint8_t reg, uint8_t val)` — Write `val` to PSG register `0`–`15`.
- `uint8_t msx_rdpsg(uint8_t reg)` — Read PSG register `0`–`15`.

### Input

- `uint8_t msx_gtstck(uint8_t id)` — Read direction (`0` = cursor keys, `1` = joystick 1, `2` = joystick 2).
- `uint8_t msx_gttrig(uint8_t id)` — Read trigger (`0` = Space key, `1`–`4` = joystick buttons).
- `char msx_chget(void)` — Block until a key is pressed and return its ASCII code.
- `uint8_t msx_chsns(void)` — Non-blocking check returning `1` if a key is waiting, `0` otherwise.
- `uint8_t msx_snsmat(uint8_t row)` — Read raw keyboard matrix row.
- `void msx_kilbuf(void)` — Clear the BIOS keyboard buffer.

### Built-in Constants

- **Palette colors**: `MSX_TRANSPARENT`, `MSX_BLACK`, `MSX_MED_GREEN`, `MSX_LIGHT_GREEN`, `MSX_DARK_BLUE`, `MSX_LIGHT_BLUE`, `MSX_DARK_RED`, `MSX_CYAN`, `MSX_MED_RED`, `MSX_LIGHT_RED`, `MSX_DARK_YELLOW`, `MSX_LIGHT_YELLOW`, `MSX_DARK_GREEN`, `MSX_MAGENTA`, `MSX_GRAY`, `MSX_WHITE`.
- **Stick directions**: `STICK_CENTER`, `STICK_UP`, `STICK_UP_RIGHT`, `STICK_RIGHT`, `STICK_DN_RIGHT`, `STICK_DOWN`, `STICK_DN_LEFT`, `STICK_LEFT`, `STICK_UP_LEFT`.
