# C Programming with SDCC & `msx.h`

MSXLab includes **SDCC 4.6.0** compiled to WebAssembly (`public/sdcc/4.6.0/`), managed through a versioned toolchain registry (`public/sdcc/toolchains.json`) and selectable **compiler profiles** (`Compact ROM`, `Fast Code`, `Full / Debug`, `C99 Compat`). See [`docs/sdcc-toolchains-and-profiles.md`](./sdcc-toolchains-and-profiles.md) for profile details and how to upgrade SDCC to a new version.

## Compilation Pipeline

When you press **Run** or **Export → MSX Cartridge (.rom)** in **C (SDCC)** mode, `src/emulator/sdcc/` downloads and caches the selected WASM toolchain on first use, then executes five stages in Emscripten MEMFS:

1. **`mcpp`** — Preprocesses each `.c` translation unit against `/project` (all files in your C project, including nested paths like `src/game.c` or `math/add.h`), bundled headers (`<stdint.h>`, `<stdbool.h>`, `<stddef.h>`, `<string.h>`, `<stdlib.h>`, `<limits.h>`, `<math.h>`, etc.), and the built-in `"msx.h"` (loaded directly from `docs/sdk/msx.h`).
2. **`sdcc`** — Compiles each preprocessed `.c` file into Z80 assembly using flags from the toolchain `manifest.json` and active build profile.
3. **Whole-program pruner (`src/emulator/sdcc/pruner.ts`)** — Performs reachability analysis from `main()`, startup code, `_GSINIT`, and absolute segments to strip unreachable user functions, unused `const` tables, string literals, uninitialized/initialized globals (keeping `_INITIALIZED`/`_INITIALIZER` pairs synchronized), and unused `crt0.s` BIOS helper routines. Disabled automatically in the **Full / Debug** profile.
4. **`sdasz80`** — Assembles the Z80 modules alongside the MSX cartridge startup file (`docs/sdk/crt0.s`).
5. **`sdld` + `z80.lib`** — Links `crt0.rel`, every compiled `.rel` object, and SDCC's Z80 runtime library into Intel HEX (`.ihx`), then converts it into a `0xFF`-padded **16KB** (or **32KB** / **48KB**) MSX `.rom` image.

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

- `void bios_chgmod(uint8_t mode)` — Switch TMS9918A video mode (`0` = 40×24 text, `1` = 32×24 tiles, `2` = 256×192 graphics, `3` = 64×48 multicolor).
- `void bios_color(uint8_t fg, uint8_t bg, uint8_t bd)` — Set foreground, background, and border colors (`0`–`15`).
- `void bios_cls(void)` — Clear active screen.
- `void bios_posit(uint8_t x, uint8_t y)` — Set cursor to 1-based column `x`, row `y`.
- `void bios_chput(char c)` — Print a single character via BIOS `CHPUT`.
- `void msx_print(const char *s)` — Print a null-terminated string.
- `void msx_print_u16(uint16_t n)` — Print an unsigned 16-bit integer in decimal.
- `void msx_print_hex8(uint8_t v)` — Print an 8-bit value as two uppercase hex digits.
- `void msx_debug(const char *format, ...)` — Send the variadic debug argument pointer to the OpenMSX debug device through ports `0x2E`/`0x2F`. This is intended for OpenMSX debug-device output, not standard MSX hardware.

### VDP / VRAM

- `void bios_wrtvrm(uint16_t addr, uint8_t val)` — Write one byte to VRAM address `addr`.
- `void vdp_poke(uint16_t addr, uint8_t val)` — Write one byte through direct 16-bit V9938/V9958 R#14 banking. Use this for addresses above the BIOS 14-bit VRAM range and in SCREEN 5+ code where 14-bit wrapping would be incorrect.
- `void vdp_fill16(uint16_t addr, uint16_t len, uint8_t val)` — Fill `len` bytes through direct 16-bit V9938/V9958 R#14 banking. This library routine is implemented in `crt0.c`.
- `uint8_t bios_rdvrm(uint16_t addr)` — Read one byte from VRAM address `addr`.
- `void bios_filvrm(uint16_t addr, uint16_t len, uint8_t val)` — Fill `len` VRAM bytes starting at BIOS-compatible 14-bit address `addr` with `val`.
- `void bios_ldirvm(uint16_t vram_dst, const void *src, uint16_t len)` — Copy `len` bytes from RAM/ROM `src` to VRAM `vram_dst`.
- `void bios_wrtvdp(uint8_t reg, uint8_t val)` — Write value to VDP register `reg`.

Fixed-call examples:

```c
vdp_poke(VRAM_SPR_ATTR + 1, x);
vdp_fill16(VRAM_SPR_COL, 512, 0x00);
bios_wrtvdp(25, 0x02);
```

### Sound (AY-3-8910 PSG) & Timing

- `void msx_wait_vblank(void)` — Halt Z80 CPU until the next vertical blank interrupt.
- `MsxVblankFn` — Callback signature `typedef void (*MsxVblankFn)(void);` accepted by `msx_vblank_set()`.
- `void msx_vblank_set(MsxVblankFn fn)` — Hook MSX BIOS `H.TIMI` (`0xFD9F`) to invoke a C function or Z80 assembly routine (`__naked` / external label ending in `RET`) on every VBLANK interrupt. All main registers (`AF`, `BC`, `DE`, `HL`, `IX`, `IY`) are saved and restored around the callback, and the original `H.TIMI` hook is chained automatically. Passing `NULL` uninstalls the hook.
- `void msx_vblank_clear(void)` — Uninstall the VBLANK hook and restore the original 5-byte `H.TIMI` hook.
- `void bios_beep(void)` — Play standard MSX BIOS beep.
- `void bios_gicini(void)` — Initialize the AY-3-8910 PSG chip.
- `void bios_wrtpsg(uint8_t reg, uint8_t val)` — Write `val` to PSG register `0`–`15`.
- `uint8_t bios_rdpsg(uint8_t reg)` — Read PSG register `0`–`15`.

### Input

- `uint8_t bios_gtstck(uint8_t id)` — Read direction (`0` = cursor keys, `1` = joystick 1, `2` = joystick 2).
- `uint8_t bios_gttrig(uint8_t id)` — Read trigger (`0` = Space key, `1`–`4` = joystick buttons).
- `char bios_chget(void)` — Block until a key is pressed and return its ASCII code.
- `uint8_t bios_chsns(void)` — Non-blocking check returning `1` if a key is waiting, `0` otherwise.
- `uint8_t bios_snsmat(uint8_t row)` — Read raw keyboard matrix row.
- `void bios_kilbuf(void)` — Clear the BIOS keyboard buffer.

### Sprites (TMS9918A Hardware Planes 0–31)

- `void msx_sprite_clear(void)` — Clear all 32 hardware sprite planes and patterns (BIOS `CLRSPR`).
- `void msx_sprite_mode(uint8_t mode)` — Set sprite size and magnification (`SPRITE_8X8`, `SPRITE_8X8_MAG`, `SPRITE_16X16`, `SPRITE_16X16_MAG`).
- `void msx_sprite_pattern(uint8_t id, const uint8_t *data)` — Upload an 8-byte (8×8) or 32-byte (16×16) sprite bitmap via BIOS `CALPAT`.
- `void msx_sprite_put(uint8_t plane, uint8_t x, uint8_t y, uint8_t pattern, uint8_t color)` — Position and color sprite `plane` (`0`–`31`). In 16×16 mode, `pattern` is automatically multiplied by 4 to match `msx_sprite_pattern()` and MSX BASIC `PUT SPRITE`. OR `SPRITE_EC` into `color` to shift left by 32 pixels; `Y = 0xD0` is nudged to `0xD1` so higher planes are never hidden accidentally.
- `void msx_sprite_hide(uint8_t plane)` — Move a single sprite plane off-screen (`Y = 0xD1`) without hiding higher planes.
- `uint8_t msx_sprite_collision(void)` — Return `1` if the VDP detected a hardware sprite collision (`STATFL` bit 5), `0` otherwise. Note: TMS9918A hardware only exposes this single boolean flag—it does **not** report which sprites collided or their `(x, y)` coordinates, and triggers false positives on layered multi-color sprites.
- `uint8_t msx_sprite_fifth(void)` — **MSX1 (TMS9918A) only:** check `STATFL` bit 6 (`5S`). Returns the plane number (`0`–`31`) of the 5th sprite dropped on a scanline, or `SPRITE_NONE` (`0xFF`) when clear. *(On MSX2 V9938, `S#0` bit 6 is vertical retrace rather than the 5th-sprite flag.)*

### Software Bounding-Box (AABB) Collision Helpers

Implemented as overflow-safe `static inline` C11 helpers in `msx.h` (zero call overhead when unused and no `crt0.s` dependency):

- `MsxRect` — Struct `{ uint8_t x, y, w, h; }` for entity or inset hitboxes.
- `uint8_t msx_box_overlap(uint8_t x1, uint8_t y1, uint8_t w1, uint8_t h1, uint8_t x2, uint8_t y2, uint8_t w2, uint8_t h2)` — Return `1` when two arbitrary boxes overlap, `0` otherwise. Uses unsigned difference math so coordinates near `255` never wrap around.
- `uint8_t msx_rect_overlap(const MsxRect *a, const MsxRect *b)` — Return `1` when two `MsxRect` hitboxes overlap.
- `uint8_t msx_sprite_overlap(uint8_t x1, uint8_t y1, uint8_t x2, uint8_t y2, uint8_t size)` — Convenience wrapper for two square sprites (`8` or `16`).

### Tile / Character Pattern Redefinition

- `uint16_t msx_pattern_base(void)` — Return the active Pattern Generator Table VRAM base address (`CGPBAS`).
- `void msx_tile_pattern(uint8_t ch, const uint8_t *data)` — Redefine one 8×8 character/tile pattern (8 bytes) at `CGPBAS + ch * 8`.
- `void msx_tile_patterns(uint8_t first_ch, uint16_t count, const uint8_t *data)` — Batch-upload `count` consecutive 8×8 tile patterns (`count * 8` bytes).
- `void msx_tile_pattern_bank(uint8_t bank, uint8_t ch, const uint8_t *data)` — Redefine a tile pattern in SCREEN 2 third `bank` (`0`, `1`, `2`), or pass `0xFF` to update all 3 banks at once.
- `void msx_tile_color_group(uint8_t group, uint8_t fg, uint8_t bg)` — Set SCREEN 1 foreground/background colors for 8-character group `group` (`0`–`31`, where `group = ch >> 3`).
- `void msx_tile_color_bank(uint8_t bank, uint8_t ch, const uint8_t *colors)` — Write 8 per-row color bytes (`(fg << 4) | bg`) for a tile in SCREEN 2 third `bank` (`0`, `1`, `2`, or `0xFF` for all 3 banks).

### Built-in Constants

- **Palette colors**: `MSX_TRANSPARENT`, `MSX_BLACK`, `MSX_MED_GREEN`, `MSX_LIGHT_GREEN`, `MSX_DARK_BLUE`, `MSX_LIGHT_BLUE`, `MSX_DARK_RED`, `MSX_CYAN`, `MSX_MED_RED`, `MSX_LIGHT_RED`, `MSX_DARK_YELLOW`, `MSX_LIGHT_YELLOW`, `MSX_DARK_GREEN`, `MSX_MAGENTA`, `MSX_GRAY`, `MSX_WHITE`.
- **Stick directions**: `STICK_CENTER`, `STICK_UP`, `STICK_UP_RIGHT`, `STICK_RIGHT`, `STICK_DN_RIGHT`, `STICK_DOWN`, `STICK_DN_LEFT`, `STICK_LEFT`, `STICK_UP_LEFT`.
- **Sprites**: `SPRITE_8X8`, `SPRITE_8X8_MAG`, `SPRITE_16X16`, `SPRITE_16X16_MAG`, `SPRITE_END_Y` (`0xD0`), `SPRITE_HIDE_Y` (`0xD1`), `SPRITE_EC` (`0x80`), `SPRITE_NONE` (`0xFF`).
- **Default MSX1 VRAM tables**: `VRAM_T32_*` / `VRAM_GRP_*` (`PATTERN`, `NAMETABLE`, `SPR_ATTR`, `COLOR`, `SPR_PAT`).

---

## Compiling Exported `.c` Files Locally

When you click **Export → Current file**, MSXLab downloads the active `.c` or `.h` file. For multi-file C projects, click **Export → Project archive (`.zip`)** to download all project files with their directory layout preserved. Because `msx.h`, `crt0.c`, and `crt0.s` are injected automatically inside the browser, compiling locally on your computer requires **SDCC** plus the standalone runtime files in [`docs/sdk/`](./sdk/).

Project archive ZIP files include a `Makefile`. Run `make` to build the C project into `program.rom`, `make run` to build and launch `program.rom` with openMSX, `make asm` to assemble/link SDCC-format `main.asm` with `crt0.s` and produce `program.rom`, or `make clean` to remove generated build artifacts. The Makefile expects `sdcc`, `sdasz80`, `hex2bin`, and `openmsx` to be available in `PATH`.

### 1. Install SDCC (4.2 or newer)

- **macOS (Homebrew)**: `brew install sdcc`
- **Ubuntu / Debian**: `sudo apt install sdcc`
- **Windows**: Download the installer from [sdcc.sourceforge.net](https://sdcc.sourceforge.net/) and ensure `sdcc` and `sdasz80` are on your `PATH`.

> **Important:** The BIOS stubs in `crt0.s` target SDCC 4.x's `__sdcccall(1)` calling convention (the default in SDCC 4.2+). Check your version with `sdcc --version`.

### 2. Copy the MSXLab SDK Files

Place [`docs/sdk/msx.h`](./sdk/msx.h), [`docs/sdk/crt0.c`](./sdk/crt0.c), and [`docs/sdk/crt0.s`](./sdk/crt0.s) in the same directory as your exported source files:

```text
my-msx-game/
├── crt0.s
├── crt0.c
├── msx.h
└── program.c
```

### 3. Assemble `crt0.s` and Compile Your C Files

Run `sdasz80` once on `crt0.s`, then compile and link your `.c` file into Intel HEX:

```bash
# 1. Assemble the MSX cartridge header & BIOS wrappers
sdasz80 -g -o crt0.rel crt0.s

# 2. Single-file project
sdcc -mz80 --std-c11 --no-std-crt0 --opt-code-size -I. \
  --code-loc 0x4010 --data-loc 0xC000 \
  crt0.rel crt0.c program.c -o program.ihx
```

For a **multi-file project** (for example `main.c`, `game.c`, and `audio.c`), compile each `.c` file into a `.rel` object with `-c`, then link them all together with `crt0.rel`:

```bash
sdcc -mz80 --std-c11 --opt-code-size -I. -c main.c -o main.rel
sdcc -mz80 --std-c11 --opt-code-size -I. -c game.c -o game.rel
sdcc -mz80 --std-c11 --opt-code-size -I. -c audio.c -o audio.rel

sdcc -mz80 --no-std-crt0 --code-loc 0x4010 --data-loc 0xC000 \
  crt0.rel main.rel game.rel audio.rel -o program.ihx
```

If you are using SDCC 4.2–4.5 and want to be explicit about the calling convention, you can also pass `--sdcccall 1`.

### 4. Convert `.ihx` into a Padded `.rom` Cartridge

MSX emulators and flashcarts expect a raw binary cartridge image mapped at `0x4000`, padded to **16 KB** (`16,384` bytes) or **32 KB** (`32,768` bytes) with `0xFF`:

#### Option A: Using GNU `objcopy` (Linux / WSL / Binutils)

```bash
# For ROMs up to 16 KB (0x4000..0x7FFF):
objcopy -I ihex -O binary --gap-fill 0xFF --pad-to 0x8000 program.ihx program.rom

# If your program exceeds 16 KB (up to 32 KB, 0x4000..0xBFFF):
objcopy -I ihex -O binary --gap-fill 0xFF --pad-to 0xC000 program.ihx program.rom
```

#### Option B: Using Python 3 (macOS / Linux / Windows)

If you don't have GNU `objcopy` installed, run this cross-platform script to turn `program.ihx` into a properly padded 16 KB / 32 KB / 48 KB `.rom`:

```bash
python3 - << 'EOF'
base = 0x4000
mem = {}
ext = 0
for line in open("program.ihx"):
    line = line.strip()
    if not line.startswith(":"):
        continue
    n = int(line[1:3], 16)
    addr = int(line[3:7], 16)
    rtype = int(line[7:9], 16)
    if rtype == 0:
        for i in range(n):
            off = ext + addr + i - base
            if 0 <= off < 0xC000:
                mem[off] = int(line[9 + i * 2 : 11 + i * 2], 16)
    elif rtype == 4:
        ext = int(line[9:13], 16) << 16
    elif rtype == 1:
        break

end = max(mem.keys(), default=0) + 1
size = 16384 if end <= 16384 else (32768 if end <= 32768 else 49152)
rom = bytearray([0xFF] * size)
for off, val in mem.items():
    if off < size:
        rom[off] = val
open("program.rom", "wb").write(rom)
print(f"Wrote program.rom ({size // 1024} KB, header={rom[:2].decode('ascii', 'ignore')})")
EOF
```

### 5. Run the `.rom`

Load `program.rom` directly in **openMSX**, **WebMSX**, on a real MSX flashcartridge, or drag/import it back into MSXLab via **Load Media** in the WebMSX toolbar.

