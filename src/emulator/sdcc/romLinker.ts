import { SdccToolchainManifest } from './types';

export function normalizeProjectPath(raw: string): string {
  const parts = raw
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .split('/')
    .filter((p) => p.length > 0 && p !== '.');
  if (parts.some((p) => p === '..')) return '';
  return parts.join('/');
}

export function isCSourceFile(filename: string): boolean {
  return /\.c$/i.test(filename);
}

export function isHeaderFile(filename: string): boolean {
  return /\.h$/i.test(filename);
}

export function getDirname(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx === -1 ? '' : path.slice(0, idx);
}

export function parseLineDiagnostic(
  raw: string,
  fallbackFile: string
): { file: string; line: number; message: string; isWarning: boolean } {
  const cleaned = raw.trim();
  const m1 = cleaned.match(
    /^(?:\/(?:project|include)\/)?([A-Za-z0-9_./-]+\.[chCH])[:(](\d+)(?:[,:]\d+)?[):]?\s*(.*)/
  );
  if (m1) {
    const line = parseInt(m1[2], 10);
    const msg = m1[3] || cleaned;
    return {
      file: normalizeProjectPath(m1[1]) || fallbackFile,
      line: Number.isFinite(line) ? line : 1,
      message: msg,
      isWarning: /\bwarning\b/i.test(msg) && !/\berror\b/i.test(msg),
    };
  }
  const m2 = cleaned.match(/"(?:\/(?:project|include)\/)?([^"]+\.[chCH])",\s*line\s+(\d+):\s*(.*)/i);
  if (m2) {
    const line = parseInt(m2[2], 10);
    const msg = m2[3] || cleaned;
    return {
      file: normalizeProjectPath(m2[1]) || fallbackFile,
      line: Number.isFinite(line) ? line : 1,
      message: msg,
      isWarning: /\bwarning\b/i.test(msg) && !/\berror\b/i.test(msg),
    };
  }
  const m3 = cleaned.match(/line\s+(\d+):\s*(.*)/i);
  if (m3) {
    const line = parseInt(m3[1], 10);
    const msg = m3[2] || cleaned;
    return {
      file: fallbackFile,
      line: Number.isFinite(line) ? line : 1,
      message: msg,
      isWarning: /\bwarning\b/i.test(msg) && !/\berror\b/i.test(msg),
    };
  }
  return {
    file: fallbackFile,
    line: 1,
    message: cleaned,
    isWarning: /\bwarning\b/i.test(cleaned) && !/\berror\b/i.test(cleaned),
  };
}

export function buildLinkScript(
  manifest: SdccToolchainManifest,
  relPaths: string[]
): string {
  const libFileName = manifest.z80Lib.split('/').pop() || 'z80.lib';
  const libBaseName = libFileName.replace(/\.lib$/i, '');
  return (
    [
      ...manifest.ldFlags,
      '-i /main.ihx',
      '-k /lib',
      `-l ${libBaseName}`,
      '/crt0.rel',
      ...relPaths,
      '-e',
    ].join('\n') + '\n'
  );
}

export function ihxToRom(
  ihx: string,
  baseAddr = 0x4000,
  minRomSize = 16384
): { romBytes: Uint8Array; maxOffset: number } {
  const bytes = new Map<number, number>();
  let extAddr = 0;
  let maxEnd = 0;

  for (const rawLine of ihx.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith(':')) continue;
    const byteCount = parseInt(line.slice(1, 3), 16);
    const addr = parseInt(line.slice(3, 7), 16);
    const recordType = parseInt(line.slice(7, 9), 16);

    if (recordType === 0x00) {
      const absBase = extAddr + addr;
      for (let i = 0; i < byteCount; i++) {
        const value = parseInt(line.slice(9 + i * 2, 11 + i * 2), 16);
        const offset = absBase + i - baseAddr;
        if (offset >= 0 && offset < 0xc000) {
          bytes.set(offset, value);
          if (offset + 1 > maxEnd) maxEnd = offset + 1;
        }
      }
    } else if (recordType === 0x04) {
      extAddr = parseInt(line.slice(9, 13), 16) << 16;
    } else if (recordType === 0x01) {
      break;
    }
  }

  let romSize = minRomSize;
  if (maxEnd > 16384 && maxEnd <= 32768) {
    romSize = 32768;
  } else if (maxEnd > 32768) {
    romSize = 49152;
  }

  const romBytes = new Uint8Array(romSize);
  // Fill unused cartridge space with 0xFF (standard EPROM convention)
  romBytes.fill(0xff);
  for (const [offset, value] of bytes) {
    if (offset < romBytes.length) {
      romBytes[offset] = value;
    }
  }

  return { romBytes, maxOffset: maxEnd };
}

export function parseMapSizes(mapText: string): { codeSize: number; dataSize: number } {
  const codeMatch = mapText.match(/^\s*([0-9A-F]{8})\s+l__CODE\b/m);
  const initerMatch = mapText.match(/^\s*([0-9A-F]{8})\s+l__INITIALIZER\b/m);
  const dataMatch = mapText.match(/^\s*([0-9A-F]{8})\s+l__DATA\b/m);
  const initdMatch = mapText.match(/^\s*([0-9A-F]{8})\s+l__INITIALIZED\b/m);

  const codeSize =
    (codeMatch ? parseInt(codeMatch[1], 16) : 0) +
    (initerMatch ? parseInt(initerMatch[1], 16) : 0) +
    16; // AB header
  const dataSize =
    (dataMatch ? parseInt(dataMatch[1], 16) : 0) +
    (initdMatch ? parseInt(initdMatch[1], 16) : 0);
  return { codeSize, dataSize };
}
