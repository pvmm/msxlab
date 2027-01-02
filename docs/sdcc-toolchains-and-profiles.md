# SDCC Toolchains & Compiler Profiles

MSXLab separates the **compiler engine** (`src/emulator/sdcc/`), the **MSX C SDK** (`docs/sdk/`), and **versioned SDCC WebAssembly binaries** (`public/sdcc/<version>/`) so upgrading to a new SDCC release is a self-contained folder drop rather than a code rewrite.

## Directory Layout

```text
public/sdcc/
├── toolchains.json           # Registry index of installed versions + default ID
└── 4.6.0/                    # Versioned, self-contained SDCC bundle
    ├── manifest.json         # Flags, ABI, macros, header list, and binary paths
    ├── mcpp.js / mcpp.wasm
    ├── sdcc.js / sdcc.wasm
    ├── sdasz80.js / sdasz80.wasm
    ├── sdld.js / sdld.wasm
    ├── include/              # Bundled C standard headers
    └── lib/z80/z80.lib       # Z80 runtime library

src/emulator/sdcc/
├── index.ts                  # Public barrel exports
├── types.ts                  # Manifest, profile, and compile result types
├── profiles.ts               # Build profiles (Compact/Fast/Full/C99) + arg builders
├── sdk.ts                    # Imports docs/sdk/msx.h, crt0.c & crt0.s via ?raw (single source)
├── toolchain.ts              # Registry discovery + per-version WASM/crt0 cache
├── romLinker.ts              # Diagnostics, link script builder, .ihx → .rom, .map sizing
├── pruner.ts                 # Dead-code, dead-data, and unused crt0.s pruner
└── compiler.ts               # End-to-end compileMsxCProject() orchestrator

docs/sdk/
├── msx.h                     # Single source of truth for browser & exported SDK
├── crt0.c                    # C runtime library helpers
└── crt0.s                    # MSX cartridge startup & __sdcccall(1) BIOS wrappers
```

Because `src/emulator/sdcc/sdk.ts` imports `docs/sdk/msx.h`, `docs/sdk/crt0.c`, and `docs/sdk/crt0.s` using Vite `?raw` imports, editing the SDK automatically updates both the in-browser compiler and the standalone files downloaded for local compilation.

## Compiler Build Profiles

In **C (SDCC)** mode, click the profile dropdown button next to **Save** in the top toolbar to choose how your project is compiled. Your selection is saved in `localStorage` (`msxlab_settings_v2`).

| Profile ID | Label | C Standard | Optimization | Pruning | Best For |
| --- | --- | --- | --- | --- | --- |
| `compact` | **Compact ROM** *(default)* | C11 | `--opt-code-size` | On | Smallest MSX `.rom` cartridge |
| `speed` | **Fast Code** | C11 | `--opt-code-speed` | On | Faster Z80 game loops while still stripping dead code & unused `crt0` |
| `debug` | **Full / Debug** | C11 | `--opt-code-size` | Off | Keeps every user symbol and all `crt0.s` routines unpruned |
| `c99` | **C99 Compat** | C99 | `--opt-code-size` | On | Older C99 MSX codebases |

You can also pass overrides programmatically to `compileMsxCProject(files, options)`:

```ts
await compileMsxCProject(files, {
  profileId: 'speed',         // 'compact' | 'speed' | 'debug' | 'c99'
  toolchainId: 'sdcc-4.6.0',  // Select a specific installed SDCC release
  std: 'c23',                 // Optional override (if supported by manifest)
  optimize: 'size',           // Optional override
  prune: true,                // Optional override
  extraSdccFlags: ['--max-allocs-per-node', '10000'],
});
```

### Adding a New Build Profile

Add an entry to `SDCC_BUILD_PROFILES` in `src/emulator/sdcc/profiles.ts`:

```ts
{
  id: 'c23-fast',
  label: 'C23 Fast',
  shortLabel: 'C23',
  description: 'C23 standard, optimize for speed, prune unused code',
  std: 'c23',
  optimize: 'speed',
  prune: true,
}
```

It automatically appears in the toolbar dropdown and respects the active toolchain's `supportedStds` list.

## Upgrading SDCC to a New Version

You can test a new SDCC WebAssembly release (for example **4.7.0**) **side by side** without overwriting `4.6.0` or editing TypeScript code:

### 1. Add the Versioned Folder

Copy the new WebAssembly build artifacts into `public/sdcc/<version>/`:

- `mcpp.js` / `mcpp.wasm`
- `sdcc.js` / `sdcc.wasm`
- `sdasz80.js` / `sdasz80.wasm`
- `sdld.js` / `sdld.wasm`
- `include/` (headers for that SDCC release)
- `lib/z80/z80.lib`

### 2. Create `public/sdcc/<version>/manifest.json`

Copy `public/sdcc/4.6.0/manifest.json` and update version-specific fields:

| Field | Example | Purpose |
| --- | --- | --- |
| `id` | `"sdcc-4.7.0"` | Unique cache & selector key |
| `version` | `"4.7.0"` | Semantic version string |
| `label` | `"SDCC 4.7.0"` | Display label in toolbar & console logs |
| `basePath` | `"sdcc/4.7.0/"` | Static path relative to `public/` (resolved against `import.meta.env.BASE_URL`) |
| `sdccMacro` | `"4_7_0"` | Value passed to `mcpp` as `-D__SDCC=<sdccMacro>` |
| `sdccCall` | `1` | Default calling convention (`1` = `__sdcccall(1)`) |
| `defaultStd` | `"c11"` | Fallback C standard if a requested profile standard isn't supported |
| `supportedStds` | `["c99", "c11", "c23"]` | Standards accepted by this SDCC release |
| `tools` | `{ mcpp, sdcc, sdasz80, sdld }` | Relative `.js` and `.wasm` filenames |
| `includeDir` / `libDir` / `z80Lib` | `"include"`, `"lib"`, `"lib/z80/z80.lib"` | Header and library locations inside `basePath` |
| `stdHeaders` | `[...]` | Headers preloaded into Emscripten MEMFS `/include` |
| `mcppDefines` | `["-D__SDCC_z80", ...]` | Preprocessor defines passed to `mcpp` |
| `sdccFlags` | `["-mz80", "--c1mode", ...]` | Base flags passed to `sdcc` |
| `ldFlags` | `["-mjwx", "-b _CODE=0x4010", ...]` | Base flags passed to `sdld` |

### 3. Register It in `public/sdcc/toolchains.json`

Add the new release to `toolchains`:

```json
{
  "defaultToolchain": "sdcc-4.6.0",
  "toolchains": [
    { "id": "sdcc-4.6.0", "manifest": "4.6.0/manifest.json" },
    { "id": "sdcc-4.7.0", "manifest": "4.7.0/manifest.json" }
  ]
}
```

When more than one toolchain is registered, the **Toolchain** section inside the profile dropdown automatically turns into a switcher so you can compare builds across versions directly in the browser. Each toolchain has its own isolated WASM and pruned `crt0` cache.

### 4. Promote the New Default & Retire Old Versions

Once verified:

1. Change `"defaultToolchain"` in `public/sdcc/toolchains.json` to `"sdcc-4.7.0"`.
2. Update `DEFAULT_TOOLCHAIN_ID` and `FALLBACK_TOOLCHAIN_MANIFEST` in `src/emulator/sdcc/profiles.ts` (and `sdccToolchainId` default in `src/utils/storage.ts`) so the offline fallback matches.
3. Optionally remove the old `public/sdcc/4.6.0/` folder and its entry in `toolchains.json`.

### Upgrade Compatibility Checklist

- **Calling convention (`__sdcccall`)**: `docs/sdk/crt0.s` uses SDCC 4.x's `__sdcccall(1)` ABI. If a future SDCC changes the default ABI, either set `"sdccFlags": [..., "--sdcccall", "1"]` in `manifest.json` or update the register/stack cleanup conventions in `docs/sdk/crt0.s`.
- **Assembly format for the pruner**: `src/emulator/sdcc/pruner.ts` expects standard `sdasz80` `.area` blocks, `::`/`:` labels, and `__xinit_<sym>` pairs for `_INITIALIZED`/`_INITIALIZER`. If a future SDCC alters these conventions, the pruner automatically falls back to an unpruned build with a console warning—and you can always test with the **Full / Debug** profile.
- **Verification**: Run `npm run lint` and `npm run build`, confirm `dist/sdcc/toolchains.json` and `dist/sdcc/<version>/` exist, and compile both single-file and multi-file C examples (`c-star-dodge`, `c-sprite-collision`).
