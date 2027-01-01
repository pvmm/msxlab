export type CStandard = 'c99' | 'c11' | 'c23';

export type OptimizeMode = 'size' | 'speed';

export interface SdccToolBinary {
  js: string;
  wasm: string;
}

/**
 * Self-describing manifest stored at `public/sdcc/<version>/manifest.json`.
 * Adding a new SDCC release only requires dropping the new binaries + manifest
 * into `public/sdcc/<version>/` and listing it in `public/sdcc/toolchains.json`.
 */
export interface SdccToolchainManifest {
  id: string;
  version: string;
  label: string;
  /** Relative path under `public/` (resolved against `import.meta.env.BASE_URL`). */
  basePath: string;
  /** Value for `-D__SDCC=<sdccMacro>` passed to mcpp (e.g. `"4_6_0"`). */
  sdccMacro: string;
  /** Default calling convention ABI (`1` = SDCC 4.2+ `__sdcccall(1)`). */
  sdccCall: 0 | 1;
  defaultStd: CStandard;
  supportedStds: CStandard[];
  tools: {
    mcpp: SdccToolBinary;
    sdcc: SdccToolBinary;
    sdasz80: SdccToolBinary;
    sdld: SdccToolBinary;
  };
  includeDir: string;
  libDir: string;
  z80Lib: string;
  stdHeaders: string[];
  mcppDefines: string[];
  sdccFlags: string[];
  ldFlags: string[];
}

export interface SdccToolchainRegistryFile {
  defaultToolchain: string;
  toolchains: Array<{
    id: string;
    manifest: string;
  }>;
}

/**
 * Reusable compiler build profile preset (optimization, C standard, pruning, extra flags).
 */
export interface SdccBuildProfile {
  id: string;
  label: string;
  shortLabel: string;
  description: string;
  std: CStandard;
  optimize: OptimizeMode;
  prune: boolean;
  /** Optional explicit `--sdcccall` override (`undefined` uses toolchain default). */
  sdccCall?: 0 | 1;
  extraSdccFlags?: string[];
  extraMcppDefines?: string[];
}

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
  toolchainId?: string;
  toolchainLabel?: string;
  profileId?: string;
  profileLabel?: string;
  prunedCrt0Count?: number;
  prunedUserCount?: number;
  prunedSymbols?: string[];
  errors: CCompileError[];
  warnings: string[];
  logs: string[];
}

export interface CCompileOptions {
  onProgress?: (stage: string) => void;
  /** Build profile ID (`compact`, `speed`, `debug`, `c99`). Defaults to `compact`. */
  profileId?: string;
  /** Toolchain manifest ID (e.g. `sdcc-4.6.0`). Defaults to registry default. */
  toolchainId?: string;
  /** Optional per-call overrides on top of the selected build profile. */
  std?: CStandard;
  optimize?: OptimizeMode;
  prune?: boolean;
  extraSdccFlags?: string[];
  extraMcppDefines?: string[];
  /** ROM bank size floor in bytes (16384 or 32768). */
  minRomSize?: number;
  /** Resolved application root URL (used inside Web Workers where window.location is unavailable). */
  baseUrl?: string;
}

export interface MsxCHelperDoc {
  label: string;
  detail: string;
  info: string;
}

export interface EmscriptenFS {
  mkdirTree(path: string): void;
  writeFile(path: string, data: string | Uint8Array): void;
  readFile(path: string, opts?: { encoding?: 'utf8' }): Uint8Array | string;
}

export interface EmscriptenModule {
  FS: EmscriptenFS;
  callMain(args: string[]): number;
}

export type ModuleFactory = (opts: Record<string, unknown>) => Promise<EmscriptenModule>;

export interface LoadedToolchain {
  manifest: SdccToolchainManifest;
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
