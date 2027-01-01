import { CStandard, SdccBuildProfile, SdccToolchainManifest } from './types';

export const DEFAULT_TOOLCHAIN_ID = 'sdcc-4.6.0';
export const DEFAULT_BUILD_PROFILE_ID = 'compact';

/**
 * Built-in fallback manifest matching `public/sdcc/4.6.0/manifest.json`.
 * Used when the toolchain registry JSON has not been fetched yet or is unavailable offline.
 */
export const FALLBACK_TOOLCHAIN_MANIFEST: SdccToolchainManifest = {
  id: 'sdcc-4.6.0',
  version: '4.6.0',
  label: 'SDCC 4.6.0',
  basePath: 'sdcc/4.6.0/',
  sdccMacro: '4_6_0',
  sdccCall: 1,
  defaultStd: 'c11',
  supportedStds: ['c99', 'c11', 'c23'],
  tools: {
    mcpp: { js: 'mcpp.js', wasm: 'mcpp.wasm' },
    sdcc: { js: 'sdcc.js', wasm: 'sdcc.wasm' },
    sdasz80: { js: 'sdasz80.js', wasm: 'sdasz80.wasm' },
    sdld: { js: 'sdld.js', wasm: 'sdld.wasm' },
  },
  includeDir: 'include',
  libDir: 'lib',
  z80Lib: 'lib/z80/z80.lib',
  stdHeaders: [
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
  ],
  mcppDefines: ['-D__SDCC_z80', '-D__SDCC_CHAR_UNSIGNED'],
  sdccFlags: ['-mz80', '--c1mode', '--no-std-crt0', '--no-c-code-in-asm'],
  ldFlags: ['-mjwx', '-b _CODE=0x4010', '-b _DATA=0xC000'],
};

/**
 * Curated SDCC build profiles exposed in MSXLab and usable programmatically.
 */
export const SDCC_BUILD_PROFILES: SdccBuildProfile[] = [
  {
    id: 'compact',
    label: 'Compact ROM',
    shortLabel: 'Compact',
    description: 'C11, optimize for size, prune unused code & crt0 helpers',
    std: 'c11',
    optimize: 'size',
    prune: true,
  },
  {
    id: 'speed',
    label: 'Fast Code',
    shortLabel: 'Fast',
    description: 'C11, optimize for speed, prune unused code & crt0 helpers',
    std: 'c11',
    optimize: 'speed',
    prune: true,
  },
  {
    id: 'debug',
    label: 'Full / Debug',
    shortLabel: 'Full',
    description: 'C11, optimize for size, keep full crt0 & all user symbols',
    std: 'c11',
    optimize: 'size',
    prune: false,
  },
  {
    id: 'c99',
    label: 'C99 Compat',
    shortLabel: 'C99',
    description: 'C99 standard, optimize for size, prune unused code & crt0',
    std: 'c99',
    optimize: 'size',
    prune: true,
  },
];

const STDC_VERSION_MAP: Record<CStandard, string> = {
  c99: '199901L',
  c11: '201112L',
  c23: '202311L',
};

const STD_FLAG_MAP: Record<CStandard, string> = {
  c99: '--std-c99',
  c11: '--std-c11',
  c23: '--std-c23',
};

export function getBuildProfile(id?: string): SdccBuildProfile {
  if (!id) return SDCC_BUILD_PROFILES[0];
  return SDCC_BUILD_PROFILES.find((p) => p.id === id) ?? SDCC_BUILD_PROFILES[0];
}

export function resolveCStandard(
  requested: CStandard,
  manifest: SdccToolchainManifest
): CStandard {
  if (manifest.supportedStds.includes(requested)) {
    return requested;
  }
  return manifest.defaultStd;
}

export function buildMcppArgs(
  manifest: SdccToolchainManifest,
  std: CStandard,
  sourcePath: string,
  outputPath: string,
  extraDefines: string[] = []
): string[] {
  const effectiveStd = resolveCStandard(std, manifest);
  return [
    '-I/project',
    '-I/include',
    `-D__SDCC=${manifest.sdccMacro}`,
    ...manifest.mcppDefines,
    `-D__STDC_VERSION__=${STDC_VERSION_MAP[effectiveStd]}`,
    ...extraDefines,
    sourcePath,
    outputPath,
  ];
}

export function buildSdccArgs(
  manifest: SdccToolchainManifest,
  std: CStandard,
  optimize: 'size' | 'speed',
  outputAsmPath: string,
  options: { sdccCall?: 0 | 1; extraFlags?: string[] } = {}
): string[] {
  const effectiveStd = resolveCStandard(std, manifest);
  const optFlag = optimize === 'speed' ? '--opt-code-speed' : '--opt-code-size';
  const args = [
    ...manifest.sdccFlags,
    STD_FLAG_MAP[effectiveStd],
    optFlag,
  ];
  if (options.sdccCall !== undefined && options.sdccCall !== manifest.sdccCall) {
    args.push(`--sdcccall`, String(options.sdccCall));
  }
  if (options.extraFlags && options.extraFlags.length > 0) {
    args.push(...options.extraFlags);
  }
  args.push('-o', outputAsmPath);
  return args;
}

export function formatProfileSummary(
  profile: SdccBuildProfile,
  manifest?: SdccToolchainManifest
): string {
  const std = manifest ? resolveCStandard(profile.std, manifest) : profile.std;
  const opt = profile.optimize === 'speed' ? '--opt-code-speed' : '--opt-code-size';
  return `--std-${std} · ${opt} · ${profile.prune ? 'prune on' : 'prune off'}`;
}
