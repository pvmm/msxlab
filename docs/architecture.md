# Architecture Overview

MSXLab is a single-page React + TypeScript application designed to run statically from any host (local dev server, custom domain, or GitHub Pages repository subpath).

## Workspace Layout & Persistent Emulator

- **Editor Workspace (`src/App.tsx`)**: Measures the main split area using a `ResizeObserver` (`wsRect`) and computes exact fixed coordinates for the WebMSX pane.
- **Zero-Reload Rearranging**: When docked (`left`, `right`, `top`, `bottom`), a flex spacer reserves space beside the CodeMirror pane while the single persistent `<WebMsxPane />` overlays that exact rectangle (`position: fixed`). Dragging its title bar switches smoothly to `floating` mode, and dropping near any workspace edge snaps it back into a dock without resetting the emulator state.
- **Fullscreen**: Expands the persistent WebMSX container to `100vw × 100vh` (`zIndex: 60`) with `object-fit: contain` CSS inside `public/webmsx/frame.html` so it fills the entire viewport even inside embedded or sandboxed contexts. Press `Esc` to exit.

## WebMSX 6.0 Bridge (`public/webmsx/frame.html` & `src/components/WebMsxPane.tsx`)

`public/webmsx/frame.html` hosts the official embedded WebMSX 6.0 bundle (`wmsx.js`) inside a same-origin iframe and exposes `window.MSXLAB_BRIDGE`:

- `runBasic(source, clearFirst)` — Temporarily engages turbo speed, injects `NEW`, normalized BASIC lines, and `RUN` via WebMSX `MachineControls.TYPE_STRING`, then restores normal speed.
- `loadRom(bytes, filename)` — Mounts compiled `.rom` binaries (`Uint8Array`) directly into Cartridge Slot 1 via `WMSX.room.fileLoader.loadFromContent`.
- `loadMedia(bytes, filename)` — Auto-loads user-selected `.rom`, `.mx1`, `.mx2`, `.dsk`, `.cas`, `.zip`, or `.wst` files.
- `loadAutoexecBasic(source)` — Recreates the WebMSX iframe session with current settings, creates `AUTOEXEC.BAS` inside a virtual disk, inserts it, and reboots the new instance so the BASIC program runs automatically.
- `typeText`, `reset`, `togglePause`, `setMuted`, `setSpeed`, `setControlBar`, `triggerResize`, `getScreenshotDataUrl`, and `focus`.

## Code Editor (`src/components/CodeEditor.tsx` & `src/editor/msxLanguages.ts`)

- Built on **CodeMirror 6** with `Compartment` reconfiguration when switching between `basic`, `asm`, and `c`.
- Highlights active runtime/compiler error rows via a custom `StateField` (`errorRowField`) and resolves MSX BASIC line numbers (e.g., `120`) to physical editor row numbers.
- External document updates (loading examples, saved pens, file imports, or starter templates) run inside a `syncingExternalRef` guard so `isDirty` only reflects genuine user edits.

## SDCC Compiler & Profiles (`src/emulator/sdcc/` & `public/sdcc/`)

- Toolchains are stored under `public/sdcc/<version>/` with a `manifest.json` and registered in `public/sdcc/toolchains.json` so multiple SDCC versions can coexist side by side.
- `src/emulator/sdcc/` splits the pipeline into `types.ts`, `profiles.ts`, `sdk.ts` (imports `docs/sdk/msx.h`, `docs/sdk/crt0.c`, and `docs/sdk/crt0.s` via `?raw`), `toolchain.ts`, `romLinker.ts`, `pruner.ts`, and `compiler.ts`.
- See [`docs/sdcc-toolchains-and-profiles.md`](./sdcc-toolchains-and-profiles.md) for adding profiles and upgrading SDCC.

## Local Persistence & URL Sharing (`src/utils/storage.ts`)

- `msxlab_settings_v2` — Machine generation, mute state, turbo speed, CRT scanlines (`false` by default), native WebMSX control bar toggle, and active SDCC build profile (`sdccProfileId`) / toolchain (`sdccToolchainId`).
- `msxlab_layout_v1` — Dock edge, split percentages (`splitH` / `splitV`), floating rectangle, and minimized state.
- `msxlab_saved_pens_v1` — Saved programs (`id`, `title`, `mode`, `code`, `updatedAt`).
- `msxlab_active_draft_v1` — Auto-saved active editor buffer.
- `#pen=<base64url>` — Self-contained URL hash payload encoding `{ t: title, m: mode, c: code }` for backend-free sharing.
