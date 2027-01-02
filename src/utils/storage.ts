import { EmulatorLayout, EmulatorSettings, PenMode, ProjectFile, SavedPen } from '../types/msx';

const PENS_KEY = 'msxlab_saved_pens_v1';
const SETTINGS_KEY = 'msxlab_settings_v2';
const LAYOUT_KEY = 'msxlab_layout_v1';
const DRAFT_KEY = 'msxlab_active_draft_v1';
const LAST_BUILD_KEY = 'msxlab_last_build_v1';

export const DEFAULT_SETTINGS: EmulatorSettings = {
  theme: 'dark',
  crtScanlines: false,
  crtVignette: false,
  soundEnabled: true,
  volume: 0.8,
  speed: '1x',
  scaleMode: 'fit',
  showBorder: true,
  showJoypad: false,
  machine: 'MSX1',
  showWmsxBar: false,
  sdccProfileId: 'compact',
  sdccToolchainId: 'sdcc-4.6.0',
};

export const DEFAULT_LAYOUT: EmulatorLayout = {
  dock: 'right',
  splitH: 48,
  splitV: 56,
  floatRect: { x: 640, y: 120, w: 560, h: 460 },
  minimized: false,
};

export function loadLayout(): EmulatorLayout {
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    if (!raw) return { ...DEFAULT_LAYOUT };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_LAYOUT,
      ...parsed,
      floatRect: { ...DEFAULT_LAYOUT.floatRect, ...(parsed?.floatRect || {}) },
    };
  } catch {
    return { ...DEFAULT_LAYOUT };
  }
}

export function saveLayout(layout: EmulatorLayout): void {
  try {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout));
  } catch {
    // Ignore
  }
}

export function loadSavedPens(): SavedPen[] {
  try {
    const raw = localStorage.getItem(PENS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePens(pens: SavedPen[]): void {
  try {
    localStorage.setItem(PENS_KEY, JSON.stringify(pens));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSettings(): EmulatorSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: EmulatorSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export interface DraftData {
  title: string;
  mode: PenMode;
  code: string;
  files?: ProjectFile[];
  activeFile?: string;
}

function sanitizeFilesList(raw: unknown): ProjectFile[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: ProjectFile[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (
      item &&
      typeof item === 'object' &&
      typeof (item as ProjectFile).name === 'string' &&
      typeof (item as ProjectFile).content === 'string'
    ) {
      const clean = (item as ProjectFile).name.trim().replace(/^\/+/, '').replace(/\\/g, '/');
      if (!clean || clean.includes('..') || seen.has(clean)) continue;
      seen.add(clean);
      out.push({ name: clean, content: (item as ProjectFile).content });
    }
  }
  return out.length > 0 ? out : undefined;
}

export function loadDraft(): DraftData | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.code === 'string') {
      const files = sanitizeFilesList(parsed.files);
      return {
        title: typeof parsed.title === 'string' ? parsed.title : 'Untitled Pen',
        mode: parsed.mode === 'asm' || parsed.mode === 'c' ? parsed.mode : 'basic',
        code: parsed.code,
        files,
        activeFile: typeof parsed.activeFile === 'string' ? parsed.activeFile : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveDraft(draft: DraftData): void {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Ignore
  }
}

export interface CachedCompilation {
  key: string;
  mode: 'asm' | 'c';
  romBytes: Uint8Array;
  codeSize: number;
  romSize: number;
  dataSize: number;
  fileCount: number;
  toolchainLabel?: string;
  profileLabel?: string;
  prunedCrt0Count?: number;
  prunedUserCount?: number;
  warnings: string[];
}

export function hashBuildInput(input: string): string {
  // Dual independent 32-bit FNV-1a passes + length to make collisions vanishingly unlikely
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((i & 0xff) << 8);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}:${input.length}`;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function loadLastCompilation(): CachedCompilation | null {
  try {
    const raw = localStorage.getItem(LAST_BUILD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed.key !== 'string' ||
      (parsed.mode !== 'asm' && parsed.mode !== 'c') ||
      typeof parsed.romB64 !== 'string'
    ) {
      return null;
    }
    const romBytes = base64ToBytes(parsed.romB64);
    if (romBytes.length === 0) return null;
    return {
      key: parsed.key,
      mode: parsed.mode,
      romBytes,
      codeSize: typeof parsed.codeSize === 'number' ? parsed.codeSize : 0,
      romSize: typeof parsed.romSize === 'number' ? parsed.romSize : romBytes.length,
      dataSize: typeof parsed.dataSize === 'number' ? parsed.dataSize : 0,
      fileCount: typeof parsed.fileCount === 'number' ? parsed.fileCount : 1,
      toolchainLabel: typeof parsed.toolchainLabel === 'string' ? parsed.toolchainLabel : undefined,
      profileLabel: typeof parsed.profileLabel === 'string' ? parsed.profileLabel : undefined,
      prunedCrt0Count: typeof parsed.prunedCrt0Count === 'number' ? parsed.prunedCrt0Count : undefined,
      prunedUserCount: typeof parsed.prunedUserCount === 'number' ? parsed.prunedUserCount : undefined,
      warnings: Array.isArray(parsed.warnings)
        ? parsed.warnings.filter((w: unknown): w is string => typeof w === 'string')
        : [],
    };
  } catch {
    return null;
  }
}

export function saveLastCompilation(build: CachedCompilation): void {
  try {
    const payload = JSON.stringify({
      key: build.key,
      mode: build.mode,
      romB64: bytesToBase64(build.romBytes),
      codeSize: build.codeSize,
      romSize: build.romSize,
      dataSize: build.dataSize,
      fileCount: build.fileCount,
      toolchainLabel: build.toolchainLabel,
      profileLabel: build.profileLabel,
      prunedCrt0Count: build.prunedCrt0Count,
      prunedUserCount: build.prunedUserCount,
      warnings: build.warnings,
    });
    localStorage.setItem(LAST_BUILD_KEY, payload);
  } catch {
    // Ignore storage quota errors — in-memory cache still holds the build
  }
}

// URL hash encoding for zero-backend instant sharing
export function encodePenToHash(draft: DraftData): string {
  const payloadObj: Record<string, unknown> = {
    t: draft.title,
    m: draft.mode,
    c: draft.code,
  };
  if (draft.mode === 'c' && draft.files && draft.files.length > 0) {
    payloadObj.f = draft.files.map((f) => ({ n: f.name, c: f.content }));
  }
  const payload = JSON.stringify(payloadObj);
  const bytes = new TextEncoder().encode(payload);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `#pen=${b64}`;
}

export function decodePenFromHash(): DraftData | null {
  try {
    const hash = window.location.hash;
    if (!hash || !hash.startsWith('#pen=')) return null;
    const b64 = hash.slice(5).replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
    const binary = atob(b64 + pad);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = JSON.parse(new TextDecoder().decode(bytes));
    if (json && typeof json.c === 'string') {
      const mode: PenMode = json.m === 'asm' || json.m === 'c' ? json.m : 'basic';
      let files: ProjectFile[] | undefined;
      if (mode === 'c' && Array.isArray(json.f)) {
        files = sanitizeFilesList(
          json.f.map((item: { n?: unknown; c?: unknown }) => ({ name: item?.n, content: item?.c }))
        );
      }
      return {
        title: typeof json.t === 'string' ? json.t : 'Shared Pen',
        mode,
        code: json.c,
        files,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function triggerDownload(filename: string, content: BlobPart, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Pure TypeScript uncompressed (STORE) ZIP builder for exporting multi-file C projects
let crcTable: Uint32Array | null = null;

function getCrcTable(): Uint32Array {
  if (crcTable) return crcTable;
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  crcTable = table;
  return table;
}

function crc32(data: Uint8Array): number {
  const table = getCrcTable();
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = table[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function createZipBlob(files: ProjectFile[]): Blob {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = enc.encode(file.name);
    const dataBytes = enc.encode(file.content);
    const checksum = crc32(dataBytes);

    // Local file header (30 bytes + name)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // local file header sig
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 flag
    lv.setUint16(8, 0, true); // STORE (no compression)
    lv.setUint16(10, 0, true); // mod time
    lv.setUint16(12, 0x21, true); // mod date
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    // Central directory header (46 bytes + name)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // central dir sig
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // STORE
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x21, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    localParts.push(localHeader, dataBytes);
    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((acc, part) => acc + part.length, 0);
  const endRecord = new Uint8Array(22);
  const ev = new DataView(endRecord.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const blobParts: BlobPart[] = [...localParts, ...centralParts, endRecord].map(
    (part) => new Uint8Array(part)
  );
  return new Blob(blobParts, { type: 'application/zip' });
}
