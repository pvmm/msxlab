# AGENTS.md

Guidelines and technical invariants for coding agents and contributors working in MSXLab.

## Core Principles

- **100% Client-Side Static App**: MSXLab must run completely in the browser with **no server-side components**, API backends, or databases. All emulation (WebMSX 6.0), Z80 assembly, and C compilation (SDCC 4.6.0 WebAssembly) execute locally on the client.
- **GitHub Pages Subpath Compatibility**:
  - `vite.config.ts` sets `base: './'`.
  - `public/.nojekyll` must remain present so Jekyll does not alter static assets.
  - Never reference `public/` assets using root-leading paths like `/webmsx/...` or `/sdcc/...`. Always resolve them against `import.meta.env.BASE_URL` (and `window.location.href` when building full URLs for WebAssembly `fetch` / `locateFile`).
- **UI & Aesthetic Consistency**: Preserve the Obsidian dark-mode palette (`#0B0D11`, `#10131A`, `#1F2430`, `#E5A034`) and typography (`Bricolage Grotesque`, `DM Sans`, `JetBrains Mono`). Do not use `window.alert`, `window.confirm`, or `window.open`.

## Repository Map

| Path | Role |
| --- | --- |
| `src/App.tsx` | Main studio shell, workspace toolbar, layout/docking controller, save-on-switch dialog, and run/export orchestration |
| `src/components/CodeEditor.tsx` | CodeMirror 6 wrapper with dynamic language switching (`basic` / `asm` / `c`), error-line highlighting, and cursor/shortcut hooks |
| `src/components/WebMsxPane.tsx` | Draggable, resizable, dockable WebMSX 6.0 panel and collapsible console |
| `src/components/DrawerViews.tsx` | `ExamplesView`, `SavedPensView`, and `ReferenceView` |
| `src/editor/msxLanguages.ts` | CodeMirror 6 `StreamLanguage` grammars, Obsidian highlight style, and completion sources for MSX BASIC, Z80 ASM, and C |
| `src/emulator/sdcc.ts` | Lazy-loaded SDCC 4.6.0 WASM compiler pipeline (`compileMsxCProject` for multi-file `.c`/`.h` builds), `crt0` MSX ROM startup, `msx.h` virtual header, and `.ihx` → `.rom` linker |
| `src/emulator/z80.ts` | Built-in Z80 assembler (`assembleZ80`) producing padded 16KB MSX `.rom` images |
| `src/emulator/basic.ts` | BASIC line renumbering utility (`renumberBasic`) |
| `src/data/examples.ts` | Built-in `EXAMPLE_PENS` demos (including multi-file C) and `REFERENCE_ITEMS` docs |
| `src/utils/storage.ts` | `localStorage` persistence (`msxlab_*`), `#pen=...` URL hash encoder/decoder (supporting multi-file C `files`), and pure-TS `.zip` archive export (`createZipBlob`) |
| `public/webmsx/` | Self-hosted WebMSX 6.0 (`wmsx.js` + `frame.html` exposing `window.MSXLAB_BRIDGE`) |
| `public/sdcc/` | Self-hosted SDCC 4.6.0 WebAssembly binaries (`mcpp`, `sdcc`, `sdasz80`, `sdld`), `include/`, and `lib/z80/z80.lib` |
| `.github/workflows/deploy.yml` | GitHub Actions build and deploy pipeline for GitHub Pages |

Note: `src/components/EmulatorPane.tsx` and the pure-JS VDP/PSG modules (`src/emulator/vdp.ts`, `src/emulator/psg.ts`, `src/emulator/font.ts`) are legacy artifacts superseded by `WebMsxPane.tsx`; do not wire new UI features to them.

## Critical Architectural Invariants

1. **Single Persistent WebMSX Instance**
   - `App.tsx` renders `<WebMsxPane />` in a single `position: fixed` container sized from `wsRect` (`ResizeObserver` on `workspaceRef`).
   - Switching between `left`, `right`, `top`, `bottom`, `floating`, `minimized`, `fullscreen`, or changing nav tabs (`Examples`, `Saved Pens`, `Reference`) must never unmount `<WebMsxPane />` or change the `iframe` `src`—only changing `settings.machine` (`MSX1` / `MSX2` / `MSX2P` / `MSXTR`) intentionally reboots the iframe.
2. **Default Emulator Settings**
   - Scanlines (`crtScanlines`) and vignette (`crtVignette`) default to `false` in `DEFAULT_SETTINGS` (`SETTINGS_KEY = 'msxlab_settings_v2'`).
3. **CodeMirror 6 Programmatic Sync vs Dirty State**
   - `CodeEditor.tsx` guards programmatic `code` prop updates with `syncingExternalRef` so loading examples, saved pens, imported files, or starter templates does not fire `onChange` or falsely mark `isDirty` in `App.tsx`.
   - `StreamLanguage` token names must map to tags defined in `msxLabHighlightStyle` (e.g., `variableName.standard`, `variableName.special`, `keyword`, `typeName`, `meta`, `labelName`).
4. **SDCC ABI & Runtime (`src/emulator/sdcc.ts`)**
   - Compiled C files target SDCC 4.x default `__sdcccall(1)` calling convention. Any assembly helper in `CRT0_SOURCE` taking stack arguments must perform callee stack cleanup before returning.
   - `msx.h` and standard headers are written into Emscripten MEMFS under `/include`; project files are mounted under `/project/<path>` with `-I/project -I/include` so local headers and subdirectories resolve naturally and override built-ins if desired. C inputs are normalized with a trailing newline before passing to `mcpp` to prevent EOF preprocessor warnings.
   - `public/sdcc/` WASM artifacts must remain excluded from Vite bundling (`public/` static serving + `import(/* @vite-ignore */ ...)`).

## Verification

Before finishing any change:
- Run `npm run lint` (`tsc --noEmit`).
- Run `npm run build` (`vite build`) and verify `dist/` includes `index.html`, `.nojekyll`, `webmsx/`, and `sdcc/`.
- If modifying `CRT0_SOURCE` or `MSX_H_SOURCE` in `src/emulator/sdcc.ts`, verify that C examples compile through all 4 WASM stages (`mcpp`, `sdcc`, `sdasz80`, `sdld`) with exit code `0`.
