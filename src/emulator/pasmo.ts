import type { AssembleResult, AsmError } from './z80';

type PasmoFactory = (options: {
  instantiateWasm: (
    imports: WebAssembly.Imports,
    success: (instance: WebAssembly.Instance, module: WebAssembly.Module) => void
  ) => object;
  print?: (text: string) => void;
  printErr?: (text: string) => void;
}) => Promise<PasmoModule>;

interface PasmoModule {
  FS: {
    writeFile: (path: string, data: string | Uint8Array) => void;
    readFile: (path: string, options?: { encoding?: 'utf8' }) => Uint8Array | string;
  };
  callMain: (args: string[]) => number;
}

let factoryPromise: Promise<PasmoFactory> | null = null;
let wasmBytesPromise: Promise<Uint8Array> | null = null;

function getFactory(baseUrl: string): Promise<PasmoFactory> {
  if (!factoryPromise) {
    const jsUrl = new URL('pasmo/pasmo.js', baseUrl).href;
    factoryPromise = import(/* @vite-ignore */ jsUrl).then((mod) => mod.default as PasmoFactory);
  }
  return factoryPromise;
}

function getWasmBytes(baseUrl: string): Promise<Uint8Array> {
  if (!wasmBytesPromise) {
    const wasmUrl = new URL('pasmo/pasmo.wasm', baseUrl).href;
    wasmBytesPromise = fetch(wasmUrl)
      .then((response) => {
        if (!response.ok) throw new Error(`Failed to load Pasmo WASM (${response.status})`);
        return response.arrayBuffer();
      })
      .then((buffer) => new Uint8Array(buffer));
  }
  return wasmBytesPromise;
}

function parseOrigin(source: string): number {
  const match = source.match(/^\s*(?:[A-Za-z_][A-Za-z0-9_]*\s*:?\s*)?ORG\s+([^;\s]+)/im);
  if (!match) return 0x4000;
  const raw = match[1].trim();
  if (/^0x[0-9a-f]+$/i.test(raw)) return parseInt(raw.slice(2), 16);
  if (/^&H[0-9a-f]+$/i.test(raw)) return parseInt(raw.slice(2), 16);
  if (/^\$[0-9a-f]+$/i.test(raw)) return parseInt(raw.slice(1), 16);
  if (/^[0-9][0-9a-f]*H$/i.test(raw)) return parseInt(raw.slice(0, -1), 16);
  if (/^\d+$/.test(raw)) return parseInt(raw, 10);
  return 0x4000;
}

function prepareSource(source: string): string {
  return source.replace(
    /^(\s*(?:[A-Za-z_][A-Za-z0-9_]*\s*:?\s*)?ORG\s+)(?:0x4000|4000h)\b/im,
    (_match, prefix: string) => `${prefix}0x4010`
  );
}

function parseErrors(output: string[]): AsmError[] {
  const errors: AsmError[] = [];
  for (const line of output) {
    const match = line.match(/(?:^|\/)(?:input\.asm):(\d+):\s*(?:error:\s*)?(.*)$/i);
    if (match) {
      errors.push({ line: Number(match[1]), message: match[2].trim() || line.trim() });
      continue;
    }
    if (/error/i.test(line) && line.trim()) {
      errors.push({ line: 1, message: line.trim() });
    }
  }
  return errors;
}

function buildRomBytes(bytes: Uint8Array): Uint8Array {
  if (bytes.length >= 2 && bytes[0] === 0x41 && bytes[1] === 0x42) {
    return bytes;
  }
  const romBytes = new Uint8Array(16384);
  romBytes[0] = 0x41;
  romBytes[1] = 0x42;
  romBytes[2] = 0x10;
  romBytes[3] = 0x40;
  romBytes.set(bytes.slice(0, 16384 - 16), 16);
  return romBytes;
}

export async function assemblePasmo(source: string, baseUrl: string): Promise<AssembleResult> {
  const createPasmo = await getFactory(baseUrl);
  const wasmBytes = await getWasmBytes(baseUrl);
  const stderr: string[] = [];
  const stdout: string[] = [];
  const module = await createPasmo({
    instantiateWasm(imports, success) {
      WebAssembly.instantiate(wasmBytes, imports).then(({ instance, module }) =>
        success(instance, module)
      );
      return {};
    },
    print: (text) => stdout.push(text),
    printErr: (text) => stderr.push(text),
  });

  const preparedSource = prepareSource(source);
  module.FS.writeFile('/input.asm', preparedSource);
  const exitCode = module.callMain([
    '--bin',
    '/input.asm',
    '/output.bin',
    '/output.sym',
  ]);
  if (exitCode !== 0) {
    const errors = parseErrors([...stderr, ...stdout]);
    return {
      ok: false,
      bytes: new Uint8Array(),
      origin: parseOrigin(preparedSource),
      symbols: {},
      errors: errors.length > 0 ? errors : [{ line: 1, message: 'Pasmo assembly failed.' }],
      romBytes: new Uint8Array(),
    };
  }

  const output = module.FS.readFile('/output.bin') as Uint8Array;
  const bytes = new Uint8Array(output);
  const origin = parseOrigin(preparedSource);
  return {
    ok: true,
    bytes,
    origin,
    symbols: {},
    errors: [],
    romBytes: buildRomBytes(bytes),
  };
}
