import { DEFAULT_TOOLCHAIN_ID, FALLBACK_TOOLCHAIN_MANIFEST } from './profiles';
import { CRT0_SOURCE } from './sdk';
import {
  LoadedToolchain,
  ModuleFactory,
  SdccToolchainManifest,
  SdccToolchainRegistryFile,
} from './types';

let registryPromise: Promise<{ defaultId: string; manifests: SdccToolchainManifest[] }> | null =
  null;
const toolchainCache = new Map<string, LoadedToolchain>();
const loadingPromises = new Map<string, Promise<LoadedToolchain>>();
let configuredBaseUrl: string | null = null;

export function setToolchainBaseUrl(url?: string): void {
  if (url) {
    configuredBaseUrl = url;
  }
}

function resolvePublicUrl(relPath: string): string {
  const cleanRel = relPath.replace(/^\/+/, '');
  if (configuredBaseUrl) {
    return new URL(cleanRel, configuredBaseUrl).href;
  }
  const refUrl = typeof window !== 'undefined' ? window.location.href : globalThis.location.href;
  const base = new URL(import.meta.env.BASE_URL, refUrl);
  return new URL(cleanRel, base).href;
}

export function resolveToolchainAssetUrl(
  manifest: SdccToolchainManifest,
  relPath: string
): string {
  const basePath = manifest.basePath.endsWith('/') ? manifest.basePath : `${manifest.basePath}/`;
  return resolvePublicUrl(`${basePath}${relPath.replace(/^\/+/, '')}`);
}

async function fetchJson<T>(relPath: string): Promise<T> {
  const res = await fetch(resolvePublicUrl(relPath));
  if (!res.ok) {
    throw new Error(`Failed to fetch ${relPath} (${res.status})`);
  }
  return (await res.json()) as T;
}

async function fetchBinary(url: string, label: string): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch SDCC asset: ${label} (${res.status})`);
  }
  return res.arrayBuffer();
}

async function loadFactory(url: string, label: string): Promise<ModuleFactory> {
  const mod = (await import(/* @vite-ignore */ url)) as { default: ModuleFactory };
  if (typeof mod.default !== 'function') {
    throw new Error(`Invalid SDCC module export in ${label}`);
  }
  return mod.default;
}

function isValidManifest(m: unknown): m is SdccToolchainManifest {
  if (!m || typeof m !== 'object') return false;
  const obj = m as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    typeof obj.version === 'string' &&
    typeof obj.basePath === 'string' &&
    typeof obj.sdccMacro === 'string' &&
    typeof obj.z80Lib === 'string' &&
    Array.isArray(obj.stdHeaders) &&
    !!obj.tools
  );
}

/**
 * Discovers installed SDCC toolchains from `public/sdcc/toolchains.json`
 * and loads each `<version>/manifest.json`. Falls back to the built-in manifest
 * if the registry cannot be fetched.
 */
export async function loadToolchainRegistry(): Promise<{
  defaultId: string;
  manifests: SdccToolchainManifest[];
}> {
  if (registryPromise) return registryPromise;

  registryPromise = (async () => {
    try {
      const reg = await fetchJson<SdccToolchainRegistryFile>('sdcc/toolchains.json');
      if (!reg || !Array.isArray(reg.toolchains) || reg.toolchains.length === 0) {
        return { defaultId: DEFAULT_TOOLCHAIN_ID, manifests: [FALLBACK_TOOLCHAIN_MANIFEST] };
      }

      const loaded = await Promise.all(
        reg.toolchains.map(async (entry) => {
          try {
            const manifest = await fetchJson<SdccToolchainManifest>(`sdcc/${entry.manifest}`);
            return isValidManifest(manifest) ? manifest : null;
          } catch {
            return null;
          }
        })
      );

      const manifests = loaded.filter((m): m is SdccToolchainManifest => m !== null);
      if (manifests.length === 0) {
        return { defaultId: DEFAULT_TOOLCHAIN_ID, manifests: [FALLBACK_TOOLCHAIN_MANIFEST] };
      }

      const defaultId = manifests.some((m) => m.id === reg.defaultToolchain)
        ? reg.defaultToolchain
        : manifests[0].id;
      return { defaultId, manifests };
    } catch {
      return { defaultId: DEFAULT_TOOLCHAIN_ID, manifests: [FALLBACK_TOOLCHAIN_MANIFEST] };
    }
  })();

  return registryPromise;
}

export async function ensureToolchain(
  toolchainId?: string,
  onProgress?: (stage: string) => void
): Promise<LoadedToolchain> {
  const { defaultId, manifests } = await loadToolchainRegistry();
  const targetManifest =
    (toolchainId ? manifests.find((m) => m.id === toolchainId) : undefined) ??
    manifests.find((m) => m.id === defaultId) ??
    manifests[0] ??
    FALLBACK_TOOLCHAIN_MANIFEST;

  const cached = toolchainCache.get(targetManifest.id);
  if (cached) return cached;

  const inflight = loadingPromises.get(targetManifest.id);
  if (inflight) return inflight;

  const promise = (async () => {
    onProgress?.(`Downloading ${targetManifest.label} WebAssembly compiler...`);

    const asset = (p: string) => resolveToolchainAssetUrl(targetManifest, p);
    const incPrefix = targetManifest.includeDir.replace(/\/+$/, '');
    const { tools } = targetManifest;

    const [
      createMcpp,
      createSdcc,
      createSdasz80,
      createSdldz80,
      mcppWasm,
      sdccWasm,
      sdasz80Wasm,
      sdldWasm,
      z80LibBuf,
      ...headerBufs
    ] = await Promise.all([
      loadFactory(asset(tools.mcpp.js), tools.mcpp.js),
      loadFactory(asset(tools.sdcc.js), tools.sdcc.js),
      loadFactory(asset(tools.sdasz80.js), tools.sdasz80.js),
      loadFactory(asset(tools.sdld.js), tools.sdld.js),
      fetchBinary(asset(tools.mcpp.wasm), tools.mcpp.wasm),
      fetchBinary(asset(tools.sdcc.wasm), tools.sdcc.wasm),
      fetchBinary(asset(tools.sdasz80.wasm), tools.sdasz80.wasm),
      fetchBinary(asset(tools.sdld.wasm), tools.sdld.wasm),
      fetchBinary(asset(targetManifest.z80Lib), targetManifest.z80Lib),
      ...targetManifest.stdHeaders.map((h) => fetchBinary(asset(`${incPrefix}/${h}`), h)),
    ]);

    const headers: Record<string, Uint8Array> = {};
    targetManifest.stdHeaders.forEach((name, idx) => {
      headers[name] = new Uint8Array(headerBufs[idx]);
    });

    onProgress?.(`Preparing MSX C runtime (crt0) for ${targetManifest.label}...`);
    const asMod = await createSdasz80({
      wasmBinary: sdasz80Wasm.slice(0),
      locateFile: (file: string) => asset(file),
      print: () => {},
      printErr: () => {},
    });
    asMod.FS.writeFile('/crt0.s', CRT0_SOURCE);
    const crt0Exit = asMod.callMain(['-g', '-o', '/crt0.rel', '/crt0.s']);
    if (crt0Exit !== 0) {
      throw new Error(`Internal error: failed to assemble MSX crt0.s with ${targetManifest.label}`);
    }
    const crt0Rel = asMod.FS.readFile('/crt0.rel') as Uint8Array;

    const loaded: LoadedToolchain = {
      manifest: targetManifest,
      createMcpp,
      createSdcc,
      createSdasz80,
      createSdldz80,
      wasm: {
        mcpp: mcppWasm,
        sdcc: sdccWasm,
        sdasz80: sdasz80Wasm,
        sdld: sdldWasm,
      },
      headers,
      z80Lib: new Uint8Array(z80LibBuf),
      crt0Rel: new Uint8Array(crt0Rel),
      crt0Cache: new Map(),
    };

    toolchainCache.set(targetManifest.id, loaded);
    return loaded;
  })().catch((err) => {
    loadingPromises.delete(targetManifest.id);
    throw err;
  });

  loadingPromises.set(targetManifest.id, promise);
  return promise;
}

export function isSdccLoaded(toolchainId?: string): boolean {
  if (toolchainId) return toolchainCache.has(toolchainId);
  return toolchainCache.size > 0;
}
