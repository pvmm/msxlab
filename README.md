# MSXLab Code Editor

MSXLab is a modern, dark-mode MSX coding studio inspired by [msxpen.com](https://msxpen.com), running **100% client-side in the browser** with no backend or server-side compilation required.

Write and run **MSX BASIC**, **Z80 Assembly**, and **C (SDCC)** programs directly inside an integrated **WebMSX 6.0** emulator.

## Features

- **Three MSX Languages in One Editor**
  - **MSX BASIC** — Typed directly into the WebMSX BIOS keyboard buffer with automatic line renumbering (`10, 20, 30...`).
  - **Z80 Assembly** — Pasmo Z80 assembler compiled to a WebAssembly executable, targeting `ORG 0x4000` (`AB` cartridge ROM header) and booting straight into WebMSX.
  - **C (SDCC WebAssembly)** — Real client-side C compiler (`mcpp` → `sdcc -mz80` → dead-code/`crt0` pruner → `sdasz80` → `sdld`) with selectable build profiles (`Compact`, `Fast`, `Full / Debug`, `C99`), versioned toolchains (currently SDCC 4.6.0), and `msx.h` BIOS/VDP/PSG library.
- **Modern CodeMirror 6 Editor**
  - Custom syntax highlighting for MSX BASIC, Z80 Assembly, and C (`msx.h`).
  - Line numbers, bracket matching, search (`Ctrl+F`), clickable error-line highlighting, and context-aware auto-completion (`Ctrl+Space`).
  - Unsaved-changes guard when switching languages so you can save before starting a fresh starter file.
- **Rearrangeable WebMSX 6.0 Emulator**
  - Switch between **MSX1**, **MSX2**, **MSX2+**, and **turbo R** hardware models.
  - Drag the WebMSX title bar to float freely, resize, minimize, or snap/dock to **Left**, **Right**, **Top**, or **Bottom** without interrupting or reloading the running machine.
  - True full-window fullscreen (`Esc` to exit), turbo speed toggle, audio mute, optional CRT scanlines (disabled by default), native WebMSX bar toggle, and PNG screenshot capture.
- **Zero-Backend Persistence & Sharing**
  - Save pens locally in `localStorage`, import/export `.bas`, `.asm`, `.c`, `.rom`, `.dsk`, or `.cas` files, and share programs via URL hash links (`#pen=...`).

## Quick Start

```bash
npm install --legacy-peer-deps
npm run dev
```

Open `http://localhost:3000` in your browser.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite development server on port `3000` |
| `npm run lint` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run build` | Build production static site into `dist/` |
| `npm run preview` | Preview the built `dist/` folder locally |

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+Enter` / `Cmd+Enter` or `F5` | Run current program / compile & load `.rom` |
| `Ctrl+S` / `Cmd+S` | Save current pen locally |
| `Ctrl+Space` | Trigger auto-completion |
| `Ctrl+F` / `Cmd+F` | Search inside editor |
| `Esc` | Exit fullscreen WebMSX or dismiss save prompt |

## Hosting on GitHub Pages

MSXLab is configured for zero-config static hosting on GitHub Pages (both `https://<user>.github.io/` and `https://<user>.github.io/<repo>/`):

1. Push the repository to GitHub with `main` as your default branch.
2. In your GitHub repository, open **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. Pushes to `main` (or manual runs from the **Actions** tab) trigger `.github/workflows/deploy.yml`, which builds `dist/` and deploys it to GitHub Pages.

## Documentation

- [`AGENTS.md`](./AGENTS.md) — Engineering conventions, architecture invariants, and verification workflow for contributors and AI coding agents.
- [`docs/architecture.md`](./docs/architecture.md) — Workspace layout, persistent WebMSX iframe bridge, editor internals, and persistence details.
- [`docs/c-and-msx-h.md`](./docs/c-and-msx-h.md) — Client-side SDCC WebAssembly C toolchain pipeline, ROM memory map, full `msx.h` API reference, and step-by-step instructions for compiling exported `.c` files locally.
- [`docs/sdcc-toolchains-and-profiles.md`](./docs/sdcc-toolchains-and-profiles.md) — Versioned SDCC directory layout, compiler build profiles, `manifest.json` reference, and step-by-step guide for upgrading SDCC.
- [`docs/sdk/`](./docs/sdk/) — Standalone `msx.h`, `crt0.c`, and `crt0.s` files (single source of truth for both the browser compiler and local desktop SDCC builds).

## TODO

* [x] Downloading zip should add msx.h and crt0.c to the package (also adds crt0.s);
* [ ] Add a Makefile to zip package that expects tools (like Pasmo and hex2bin) to be in PATH. Add note to compilation instructions;
* [x] Remove screen capture from export button;
