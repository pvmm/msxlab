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
| `src/emulator/sdcc/` | Modular, manifest-driven SDCC WASM compiler package (`profiles.ts`, `toolchain.ts`, `sdk.ts`, `romLinker.ts`, `pruner.ts`, `compiler.ts`, `index.ts`) |
| `src/emulator/pasmo.ts` | Pasmo Z80 assembler WebAssembly executable loader, MEMFS input/output, and padded 16KB MSX `.rom` image creation |
| `src/emulator/z80.ts` | Z80 CPU emulator; legacy custom `assembleZ80` remains unused by the assembly compile path |
| `src/emulator/basic.ts` | BASIC line renumbering utility (`renumberBasic`) |
| `src/data/examples.ts` | Built-in `EXAMPLE_PENS` demos (including multi-file C) and `REFERENCE_ITEMS` docs |
| `src/utils/storage.ts` | `localStorage` persistence (`msxlab_*`), `#pen=...` URL hash encoder/decoder (supporting multi-file C `files`), and pure-TS `.zip` archive export (`createZipBlob`) |
| `public/webmsx/` | Self-hosted WebMSX 6.0 (`wmsx.js` + `frame.html` exposing `window.MSXLAB_BRIDGE`) |
| `public/sdcc/` | Toolchain registry (`toolchains.json`) + versioned SDCC WebAssembly folders (e.g. `4.6.0/` with `manifest.json`, WASM binaries, `include/`, and `lib/z80/z80.lib`) |
| `docs/sdk/` | Single source of truth for `msx.h`, `crt0.c`, and `crt0.s` (imported via Vite `?raw` by `src/emulator/sdcc/sdk.ts` and downloadable for local desktop builds) |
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
4. **SDCC ABI, Versioned Toolchains & SDK (`src/emulator/sdcc/`, `docs/sdk/`)**
   - Compiled C files target the toolchain manifest's `__sdcccall` ABI (`1` for SDCC 4.x). Any assembly helper in `docs/sdk/crt0.s` taking stack arguments must perform callee stack cleanup before returning.
   - `docs/sdk/msx.h`, `docs/sdk/crt0.c`, and `docs/sdk/crt0.s` are the **single source of truth**, imported via `?raw` in `src/emulator/sdcc/sdk.ts`—do not duplicate them inline in TypeScript.
   - `msx.h` and standard headers are written into Emscripten MEMFS under `/include`; project files are mounted under `/project/<path>` with `-I/project -I/include` so local headers and subdirectories resolve naturally and override built-ins if desired. C inputs are normalized with a trailing newline before passing to `mcpp` to prevent EOF preprocessor warnings.
   - `public/sdcc/<version>/` WASM artifacts must remain excluded from Vite bundling (`public/` static serving + `import(/* @vite-ignore */ ...)`). See `docs/sdcc-toolchains-and-profiles.md` before upgrading SDCC.
   - **SDK Documentation & Reference Synchronization**: Whenever any new C SDK function or assembly helper is created in `docs/sdk/msx.h`, `docs/sdk/crt0.c`, or `docs/sdk/crt0.s`, you must simultaneously update `src/emulator/sdcc/sdk.ts` (`MSX_C_HELPERS`) and `src/data/examples.ts` (`REFERENCE_ITEMS`).

## Verification

Before finishing any change:
- Run `npm run lint` (`tsc --noEmit`).
- Run `npm run build` (`vite build`) and verify `dist/` includes `index.html`, `.nojekyll`, `webmsx/`, `sdcc/toolchains.json`, and `sdcc/<version>/manifest.json`.
- If modifying `docs/sdk/crt0.c`, `docs/sdk/crt0.s`, `docs/sdk/msx.h`, or `src/emulator/sdcc/pruner.ts`, verify that C examples compile through all stages (`mcpp`, `sdcc`, `pruner`, `sdasz80`, `sdld`) with exit code `0`.

## Commit Scope

- Never commit unrelated changes into the same commit. Keep each commit focused on one request or one independent fix.
- Before committing, inspect `git status` and `git diff`, and stage only files/changes belonging to that commit.
