import { EmulatorLayout, EmulatorSettings, PenMode, SavedPen } from '../types/msx';

const PENS_KEY = 'msxlab_saved_pens_v1';
const SETTINGS_KEY = 'msxlab_settings_v2';
const LAYOUT_KEY = 'msxlab_layout_v1';
const DRAFT_KEY = 'msxlab_active_draft_v1';

export const DEFAULT_SETTINGS: EmulatorSettings = {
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
}

export function loadDraft(): DraftData | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.code === 'string') {
      return {
        title: typeof parsed.title === 'string' ? parsed.title : 'Untitled Pen',
        mode: parsed.mode === 'asm' || parsed.mode === 'c' ? parsed.mode : 'basic',
        code: parsed.code,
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

// URL hash encoding for zero-backend instant sharing
export function encodePenToHash(draft: DraftData): string {
  const payload = JSON.stringify({ t: draft.title, m: draft.mode, c: draft.code });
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
      return {
        title: typeof json.t === 'string' ? json.t : 'Shared Pen',
        mode: json.m === 'asm' || json.m === 'c' ? json.m : 'basic',
        code: json.c,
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
