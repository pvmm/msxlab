import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Download,
  ListOrdered,
  Loader2,
  Monitor,
  Play,
  RotateCcw,
  Save,
  Share2,
  Upload,
  X,
} from 'lucide-react';
import { CodeEditor, CodeEditorHandle } from './components/CodeEditor';
import { ExamplesView, ReferenceView, SavedPensView } from './components/DrawerViews';
import { WebMsxHandle, WebMsxPane } from './components/WebMsxPane';
import { EXAMPLE_PENS } from './data/examples';
import { renumberBasic } from './emulator/basic';
import { compileMsxC } from './emulator/sdcc';
import { assembleZ80 } from './emulator/z80';
import {
  ConsoleEntry,
  DockPosition,
  EmulatorLayout,
  EmulatorSettings,
  ExamplePen,
  MsxMachine,
  NavTab,
  PenMode,
  SavedPen,
} from './types/msx';
import {
  decodePenFromHash,
  encodePenToHash,
  loadDraft,
  loadLayout,
  loadSavedPens,
  loadSettings,
  saveDraft,
  saveLayout,
  savePens,
  saveSettings,
  triggerDownload,
} from './utils/storage';

function makeTimestamp(): string {
  return new Date().toTimeString().slice(0, 8);
}

type SnapTarget = 'left' | 'right' | 'top' | 'bottom' | null;

function detectSnapTarget(clientX: number, clientY: number, rect: DOMRect): SnapTarget {
  const edgeX = Math.min(72, rect.width * 0.08);
  const edgeY = Math.min(56, rect.height * 0.09);
  if (clientX >= rect.left && clientX <= rect.left + edgeX) return 'left';
  if (clientX <= rect.right && clientX >= rect.right - edgeX) return 'right';
  if (clientY >= rect.top && clientY <= rect.top + edgeY) return 'top';
  if (clientY <= rect.bottom && clientY >= rect.bottom - edgeY) return 'bottom';
  return null;
}

function getStarterTemplate(mode: PenMode): { title: string; code: string } {
  if (mode === 'c') {
    return {
      title: 'Untitled C Program',
      code: `#include <stdint.h>
#include "msx.h"

void main(void) {
    msx_chgmod(1);
    msx_color(MSX_WHITE, MSX_DARK_BLUE, MSX_DARK_BLUE);
    msx_cls();
    msx_posit(8, 10);
    msx_print("HELLO MSX C!");

    while (1) {
        msx_wait_vblank();
    }
}`,
    };
  }
  if (mode === 'asm') {
    return {
      title: 'Untitled Z80 ROM',
      code: `; === New Z80 Assembly ROM ===
        ORG 0x4000

CLS:    EQU 0x00C3
POSIT:  EQU 0x00C6
CHPUT:  EQU 0x00A2

START:
        CALL CLS
        LD H, 10
        LD L, 10
        CALL POSIT
        LD HL, MSG
LOOP:
        LD A, (HL)
        OR A
        JR Z, DONE
        CALL CHPUT
        INC HL
        JR LOOP
DONE:
        HALT

MSG:    DB "HELLO Z80!", 0`,
    };
  }
  return {
    title: 'Untitled BASIC',
    code: `10 REM === New MSX BASIC Program ===
20 SCREEN 0 : COLOR 15,4,4 : CLS
30 LOCATE 10,10 : PRINT "HELLO MSX!"
40 END`,
  };
}

export default function App() {
  const initialShared = decodePenFromHash();
  const initialDraft = initialShared ?? loadDraft();
  const defaultExample = EXAMPLE_PENS[1]; // Horizon Sunset
  const initialSavedPens = loadSavedPens();
  const initialTitle = initialDraft?.title ?? defaultExample.title;
  const initialMode = initialDraft?.mode ?? defaultExample.mode;
  const initialCode = initialDraft?.code ?? defaultExample.code;
  const matchesKnownSource =
    EXAMPLE_PENS.some((ex) => ex.mode === initialMode && ex.code === initialCode) ||
    initialSavedPens.some((p) => p.mode === initialMode && p.code === initialCode) ||
    getStarterTemplate(initialMode).code === initialCode;

  const [activeTab, setActiveTab] = useState<NavTab>('editor');
  const [title, setTitle] = useState<string>(initialTitle);
  const [mode, setMode] = useState<PenMode>(initialMode);
  const [code, setCode] = useState<string>(initialCode);
  const [isDirty, setIsDirty] = useState<boolean>(!matchesKnownSource && !initialShared);
  const [pendingModeSwitch, setPendingModeSwitch] = useState<PenMode | null>(null);
  const [savedPens, setSavedPens] = useState<SavedPen[]>(() => initialSavedPens);
  const [settings, setSettings] = useState<EmulatorSettings>(() => loadSettings());
  const [layout, setLayout] = useState<EmulatorLayout>(() => loadLayout());

  const [errorLine, setErrorLine] = useState<number | null>(null);
  const [consoleEntries, setConsoleEntries] = useState<ConsoleEntry[]>([]);
  const [directCmd, setDirectCmd] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [cursorPos, setCursorPos] = useState<{ line: number; col: number }>({ line: 1, col: 1 });
  const [wmsxReady, setWmsxReady] = useState(false);
  const [isCompiling, setIsCompiling] = useState(false);

  // Drag / Resize / Snap state for rearranging WebMSX anywhere on screen
  const [isDraggingWindow, setIsDraggingWindow] = useState(false);
  const [isResizingWindow, setIsResizingWindow] = useState(false);
  const [isSplitting, setIsSplitting] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [snapPreview, setSnapPreview] = useState<SnapTarget>(null);
  const [wsRect, setWsRect] = useState<{ left: number; top: number; width: number; height: number }>({
    left: 0,
    top: 100,
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? Math.max(300, window.innerHeight - 100) : 620,
  });

  const webmsxRef = useRef<WebMsxHandle | null>(null);
  const editorRef = useRef<CodeEditorHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const logIdRef = useRef(1);
  const toastTimerRef = useRef<number | null>(null);

  const dragOffsetRef = useRef({ dx: 0, dy: 0 });
  const resizeStartRef = useRef({ x: 0, y: 0, w: 560, h: 460 });
  const pendingRunRef = useRef<{ code: string; mode: PenMode } | null>(null);

  // Measure workspace bounds live for pixel-accurate docking of the persistent WebMSX window
  useEffect(() => {
    const el = workspaceRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setWsRect({ left: r.left, top: r.top, width: r.width, height: r.height });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [activeTab]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  const pushLog = useCallback(
    (message: string, kind: ConsoleEntry['kind'] = 'output', line?: number) => {
      setConsoleEntries((prev) => [
        ...prev.slice(-199),
        { id: logIdRef.current++, kind, message, line, timestamp: makeTimestamp() },
      ]);
      if (kind === 'error' && line !== undefined) {
        setErrorLine(line);
      }
    },
    []
  );

  // Exit full-window WebMSX mode or dismiss save prompt on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && pendingModeSwitch) {
        setPendingModeSwitch(null);
        return;
      }
      if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
        if (document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        }
      }
    };
    const onFsChange = () => {
      if (!document.fullscreenElement && isFullscreen) {
        // Keep full-window active only when user explicitly toggled it without native FS
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [isFullscreen, pendingModeSwitch]);

  const handleToggleFullscreen = useCallback(() => {
    setIsFullscreen((prev) => {
      const next = !prev;
      if (next) {
        setLayout((l) => (l.minimized ? { ...l, minimized: false } : l));
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
      return next;
    });
  }, []);

  // Persist settings, layout, and active draft
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveLayout(layout);
  }, [layout]);

  useEffect(() => {
    const t = window.setTimeout(() => saveDraft({ title, mode, code }), 300);
    return () => window.clearTimeout(t);
  }, [title, mode, code]);

  // Close export dropdown on outside click
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  // Keep floating window inside viewport on window resize
  useEffect(() => {
    const onResize = () => {
      setLayout((prev) => {
        if (prev.dock !== 'floating') return prev;
        const maxX = Math.max(0, window.innerWidth - prev.floatRect.w);
        const maxY = Math.max(56, window.innerHeight - prev.floatRect.h);
        const x = Math.max(0, Math.min(maxX, prev.floatRect.x));
        const y = Math.max(56, Math.min(maxY, prev.floatRect.y));
        if (x === prev.floatRect.x && y === prev.floatRect.y) return prev;
        return { ...prev, floatRect: { ...prev.floatRect, x, y } };
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Global pointer tracking for Split pane resizing
  useEffect(() => {
    if (!isSplitting) return;
    const onMove = (e: PointerEvent) => {
      const ws = workspaceRef.current;
      if (!ws) return;
      const rect = ws.getBoundingClientRect();
      setLayout((prev) => {
        if (prev.dock === 'left') {
          const pct = ((e.clientX - rect.left) / rect.width) * 100;
          return { ...prev, splitH: Math.max(22, Math.min(76, 100 - pct)) };
        }
        if (prev.dock === 'right') {
          const pct = ((e.clientX - rect.left) / rect.width) * 100;
          return { ...prev, splitH: Math.max(22, Math.min(76, pct)) };
        }
        if (prev.dock === 'top') {
          const pct = ((e.clientY - rect.top) / rect.height) * 100;
          return { ...prev, splitV: Math.max(22, Math.min(76, 100 - pct)) };
        }
        if (prev.dock === 'bottom') {
          const pct = ((e.clientY - rect.top) / rect.height) * 100;
          return { ...prev, splitV: Math.max(22, Math.min(76, pct)) };
        }
        return prev;
      });
    };
    const onUp = () => {
      setIsSplitting(false);
      document.body.style.cursor = '';
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [isSplitting]);

  // Global pointer tracking for Dragging WebMSX window & snapping to edges
  useEffect(() => {
    if (!isDraggingWindow) return;
    const onMove = (e: PointerEvent) => {
      const ws = workspaceRef.current;
      const snap = ws ? detectSnapTarget(e.clientX, e.clientY, ws.getBoundingClientRect()) : null;
      setSnapPreview(snap);

      setLayout((prev) => {
        const w = prev.floatRect.w;
        const h = prev.floatRect.h;
        const x = Math.max(0, Math.min(window.innerWidth - 120, e.clientX - dragOffsetRef.current.dx));
        const y = Math.max(56, Math.min(window.innerHeight - 60, e.clientY - dragOffsetRef.current.dy));
        return {
          ...prev,
          dock: 'floating',
          floatRect: { x, y, w, h },
        };
      });
    };
    const onUp = (e: PointerEvent) => {
      const ws = workspaceRef.current;
      const snap = ws ? detectSnapTarget(e.clientX, e.clientY, ws.getBoundingClientRect()) : null;
      if (snap) {
        setLayout((prev) => ({ ...prev, dock: snap, minimized: false }));
        showToast(`Docked WebMSX to ${snap}`);
      }
      setSnapPreview(null);
      setIsDraggingWindow(false);
      document.body.style.cursor = '';
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [isDraggingWindow, showToast]);

  // Global pointer tracking for Resizing Floating WebMSX window
  useEffect(() => {
    if (!isResizingWindow) return;
    const onMove = (e: PointerEvent) => {
      const dx = e.clientX - resizeStartRef.current.x;
      const dy = e.clientY - resizeStartRef.current.y;
      const w = Math.max(320, Math.min(window.innerWidth - 40, resizeStartRef.current.w + dx));
      const h = Math.max(260, Math.min(window.innerHeight - 80, resizeStartRef.current.h + dy));
      setLayout((prev) => ({
        ...prev,
        floatRect: { ...prev.floatRect, w, h },
      }));
    };
    const onUp = () => {
      setIsResizingWindow(false);
      document.body.style.cursor = '';
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [isResizingWindow]);

  const handleStartDrag = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const target = e.currentTarget.parentElement;
    const rect = target?.getBoundingClientRect();
    if (layout.dock === 'floating') {
      dragOffsetRef.current = {
        dx: e.clientX - layout.floatRect.x,
        dy: e.clientY - layout.floatRect.y,
      };
    } else {
      // Pop smoothly out of dock right under the pointer
      const w = Math.min(620, Math.max(420, Math.round((rect?.width ?? 560) * 0.9)));
      const h = Math.min(500, Math.max(340, Math.round((rect?.height ?? 440) * 0.85)));
      dragOffsetRef.current = { dx: Math.round(w * 0.5), dy: 20 };
      setLayout((prev) => ({
        ...prev,
        dock: 'floating',
        minimized: false,
        floatRect: {
          x: Math.max(0, e.clientX - Math.round(w * 0.5)),
          y: Math.max(56, e.clientY - 20),
          w,
          h,
        },
      }));
    }
    setIsDraggingWindow(true);
    document.body.style.cursor = 'grabbing';
  };

  const handleStartResize = (e: React.PointerEvent) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    resizeStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      w: layout.floatRect.w,
      h: layout.floatRect.h,
    };
    setIsResizingWindow(true);
    document.body.style.cursor = 'nwse-resize';
  };

  const handleDockChange = (nextDock: DockPosition) => {
    setLayout((prev) => {
      if (nextDock === 'floating') {
        const w = prev.floatRect.w || 560;
        const h = prev.floatRect.h || 460;
        return {
          ...prev,
          dock: 'floating',
          minimized: false,
          floatRect: {
            x: Math.max(16, Math.min(window.innerWidth - w - 24, prev.floatRect.x || window.innerWidth - w - 32)),
            y: Math.max(72, Math.min(window.innerHeight - h - 24, prev.floatRect.y || 108)),
            w,
            h,
          },
        };
      }
      return { ...prev, dock: nextDock, minimized: false };
    });
  };

  const executeRun = useCallback(
    async (targetCode: string, targetMode: PenMode) => {
      const bridge = webmsxRef.current;
      if (!bridge || !bridge.isReady()) {
        pendingRunRef.current = { code: targetCode, mode: targetMode };
        pushLog('WebMSX is booting — program queued to run automatically', 'system');
        return;
      }

      setErrorLine(null);
      setLayout((prev) => (prev.minimized ? { ...prev, minimized: false } : prev));

      if (targetMode === 'asm') {
        const result = assembleZ80(targetCode);
        if (!result.ok) {
          setErrorLine(result.errors[0]?.line ?? null);
          result.errors.forEach((er) => pushLog(`Line ${er.line}: ${er.message}`, 'error', er.line));
          return;
        }
        const slug = (title.trim() || 'program').toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const loaded = bridge.loadRom(result.romBytes, `${slug}.rom`);
        if (loaded) {
          pushLog(
            `Assembled ${result.bytes.length} bytes → loaded ${slug}.rom into WebMSX`,
            'system'
          );
          showToast('ROM loaded in WebMSX');
        }
      } else if (targetMode === 'c') {
        if (isCompiling) return;
        setIsCompiling(true);
        try {
          const result = await compileMsxC(targetCode, {
            onProgress: (stage) => pushLog(stage, 'system'),
          });
          result.warnings.forEach((w) => pushLog(w, 'info'));
          if (!result.ok || !result.romBytes) {
            setErrorLine(result.errors[0]?.line ?? null);
            result.errors.forEach((er) =>
              pushLog(`Line ${er.line}: ${er.message}`, 'error', er.line)
            );
            showToast('C compilation failed');
            return;
          }
          const slug = (title.trim() || 'program').toLowerCase().replace(/[^a-z0-9]+/g, '-');
          const loaded = bridge.loadRom(result.romBytes, `${slug}.rom`);
          if (loaded) {
            pushLog(
              `Compiled C (${result.codeSize} B code, ${result.dataSize} B RAM) in ${result.durationMs}ms → loaded ${slug}.rom (${result.romSize / 1024}KB)`,
              'system'
            );
            showToast('C ROM loaded in WebMSX');
          }
        } finally {
          setIsCompiling(false);
        }
      } else {
        const ok = bridge.runBasic(targetCode);
        if (ok) {
          pushLog(`Typing ${targetCode.split('\n').length} BASIC lines into WebMSX…`, 'system');
        }
      }
    },
    [isCompiling, pushLog, showToast, title]
  );

  const handleRun = useCallback(
    (overrideCode?: string, overrideMode?: PenMode) => {
      const targetCode = overrideCode ?? code;
      const targetMode = overrideMode ?? mode;
      setActiveTab('editor');
      executeRun(targetCode, targetMode);
    },
    [code, mode, executeRun]
  );

  const handleWebMsxReady = useCallback(
    (machine: MsxMachine) => {
      setWmsxReady(true);
      pushLog(`WebMSX ${machine} ready`, 'system');
      if (pendingRunRef.current) {
        const pending = pendingRunRef.current;
        pendingRunRef.current = null;
        window.setTimeout(() => executeRun(pending.code, pending.mode), 250);
      }
    },
    [executeRun, pushLog]
  );

  const handleSave = useCallback(() => {
    const cleanTitle = title.trim() || 'Untitled Pen';
    setSavedPens((prev) => {
      const existing = prev.find((p) => p.title.toLowerCase() === cleanTitle.toLowerCase());
      const next = existing
        ? prev.map((p) =>
            p.id === existing.id ? { ...p, title: cleanTitle, mode, code, updatedAt: Date.now() } : p
          )
        : [{ id: `pen_${Date.now()}`, title: cleanTitle, mode, code, updatedAt: Date.now() }, ...prev];
      savePens(next);
      return next;
    });
    setIsDirty(false);
    showToast(`Saved "${cleanTitle}"`);
  }, [title, mode, code, showToast]);

  const applyNewLanguageFile = useCallback(
    (nextMode: PenMode) => {
      const starter = getStarterTemplate(nextMode);
      setMode(nextMode);
      setTitle(starter.title);
      setCode(starter.code);
      setErrorLine(null);
      setIsDirty(false);
      setPendingModeSwitch(null);
      requestAnimationFrame(() => editorRef.current?.focus());
    },
    []
  );

  const handleRequestModeChange = useCallback(
    (nextMode: PenMode) => {
      if (nextMode === mode) return;
      if (isDirty) {
        setPendingModeSwitch(nextMode);
        return;
      }
      applyNewLanguageFile(nextMode);
    },
    [applyNewLanguageFile, isDirty, mode]
  );

  const handleShare = useCallback(() => {
    const hash = encodePenToHash({ title, mode, code });
    const url = `${window.location.origin}${window.location.pathname}${hash}`;
    window.history.replaceState(null, '', hash);
    navigator.clipboard?.writeText(url).then(
      () => showToast('Share link copied to clipboard'),
      () => showToast('Share URL updated in address bar')
    );
  }, [title, mode, code, showToast]);

  const handleRenumber = useCallback(() => {
    if (mode !== 'basic') return;
    setCode(renumberBasic(code, 10, 10));
    setErrorLine(null);
    setIsDirty(true);
    showToast('Renumbered lines (10, 20, 30...)');
  }, [code, mode, showToast]);

  const handleScreenshot = useCallback(() => {
    const dataUrl = webmsxRef.current?.getScreenshotDataUrl();
    if (!dataUrl) {
      showToast('Screenshot unavailable right now');
      return;
    }
    const slug = (title.trim() || 'webmsx-screen').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${slug}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast('Screenshot downloaded');
  }, [title, showToast]);

  const handleExportSource = useCallback(() => {
    const ext = mode === 'asm' ? 'asm' : mode === 'c' ? 'c' : 'bas';
    const slug = (title.trim() || 'program').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    triggerDownload(`${slug}.${ext}`, code);
    setExportOpen(false);
    showToast(`Exported ${slug}.${ext}`);
  }, [code, mode, title, showToast]);

  const handleExportRom = useCallback(async () => {
    setExportOpen(false);
    const slug = (title.trim() || 'cartridge').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (mode === 'c') {
      if (isCompiling) return;
      setIsCompiling(true);
      try {
        const result = await compileMsxC(code, {
          onProgress: (stage) => pushLog(stage, 'system'),
        });
        if (!result.ok || !result.romBytes) {
          setErrorLine(result.errors[0]?.line ?? null);
          result.errors.forEach((er) =>
            pushLog(`ROM build failed (line ${er.line}): ${er.message}`, 'error', er.line)
          );
          return;
        }
        triggerDownload(
          `${slug}.rom`,
          new Blob([new Uint8Array(result.romBytes)], { type: 'application/octet-stream' }),
          'application/octet-stream'
        );
        showToast(`Exported ${result.romSize / 1024}KB ${slug}.rom`);
      } finally {
        setIsCompiling(false);
      }
      return;
    }

    const result = assembleZ80(code);
    if (!result.ok) {
      setErrorLine(result.errors[0]?.line ?? null);
      pushLog(`ROM build failed: ${result.errors[0]?.message}`, 'error', result.errors[0]?.line);
      return;
    }
    triggerDownload(
      `${slug}.rom`,
      new Blob([new Uint8Array(result.romBytes)], { type: 'application/octet-stream' }),
      'application/octet-stream'
    );
    showToast(`Exported 16KB ${slug}.rom`);
  }, [code, isCompiling, mode, title, pushLog, showToast]);

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isBinary = /\.(rom|mx1|mx2|dsk|cas|zip|wst)$/i.test(file.name);
    if (isBinary) {
      handleLoadMediaFile(file);
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      const isAsm = /\.(asm|z80|s)$/i.test(file.name);
      const isC = /\.(c|h)$/i.test(file.name);
      setMode(isC ? 'c' : isAsm ? 'asm' : 'basic');
      setCode(text);
      setTitle(file.name.replace(/\.[^.]+$/, ''));
      setErrorLine(null);
      setIsDirty(false);
      setActiveTab('editor');
      showToast(`Imported ${file.name}`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleLoadMediaFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const buf = new Uint8Array(reader.result as ArrayBuffer);
      const ok = webmsxRef.current?.loadMedia(buf, file.name);
      if (ok) {
        setLayout((prev) => ({ ...prev, minimized: false }));
        pushLog(`Loaded ${file.name} (${buf.length.toLocaleString()} bytes) into WebMSX`, 'system');
        showToast(`Loaded ${file.name}`);
      } else {
        showToast('WebMSX is still booting — try again shortly');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleLoadExample = (example: ExamplePen, autoRun: boolean) => {
    setTitle(example.title);
    setMode(example.mode);
    setCode(example.code);
    setErrorLine(null);
    setIsDirty(false);
    setActiveTab('editor');
    if (autoRun) {
      window.setTimeout(() => executeRun(example.code, example.mode), 40);
    }
  };

  const handleOpenSavedPen = (pen: SavedPen) => {
    setTitle(pen.title);
    setMode(pen.mode);
    setCode(pen.code);
    setErrorLine(null);
    setIsDirty(false);
    setActiveTab('editor');
    showToast(`Opened "${pen.title}"`);
  };

  const handleDeleteSavedPen = (id: string) => {
    setSavedPens((prev) => {
      const next = prev.filter((p) => p.id !== id);
      savePens(next);
      return next;
    });
  };

  const handleInsertSnippet = (snippet: string, snippetMode: PenMode) => {
    setMode(snippetMode);
    setCode((prev) => (prev.trim() ? `${prev.trimEnd()}\n${snippet}` : snippet));
    setIsDirty(true);
    setActiveTab('editor');
    showToast('Snippet inserted into editor');
  };

  const handleDirectCmdSubmit = () => {
    const cmd = directCmd.trim();
    if (!cmd) return;
    pushLog(`> ${cmd}`, 'info');
    setDirectCmd('');
    const ok = webmsxRef.current?.typeText(`${cmd}\r`);
    if (ok) {
      webmsxRef.current?.focus();
    } else {
      pushLog('WebMSX is still booting', 'system');
    }
  };

  const handleJumpToLine = (lineNum: number) => {
    setActiveTab('editor');
    requestAnimationFrame(() => editorRef.current?.jumpToLine(lineNum));
  };

  const isDockedHorizontal = layout.dock === 'left' || layout.dock === 'right';
  const isDockedVertical = layout.dock === 'top' || layout.dock === 'bottom';
  const isFloating = layout.dock === 'floating';
  const showDockedEmulator = !layout.minimized && !isFloating && activeTab === 'editor';
  const showFloatingEmulator = !layout.minimized && isFloating;

  // Compute exact pixel-perfect fixed coordinates for the single persistent WebMSX instance
  // so moving between Left / Right / Top / Bottom / Floating NEVER reloads or interrupts the emulator!
  const handleThickness = 4;
  const splitW = Math.round((wsRect.width * layout.splitH) / 100);
  const splitH = Math.round((wsRect.height * layout.splitV) / 100);

  let emulatorContainerStyle: React.CSSProperties;
  if (isFullscreen) {
    emulatorContainerStyle = {
      position: 'fixed',
      inset: 0,
      width: '100vw',
      height: '100vh',
      zIndex: 60,
    };
  } else if (layout.minimized || (!isFloating && activeTab !== 'editor')) {
    emulatorContainerStyle = { display: 'none' };
  } else if (isFloating) {
    emulatorContainerStyle = {
      position: 'fixed',
      left: `${layout.floatRect.x}px`,
      top: `${layout.floatRect.y}px`,
      width: `${layout.floatRect.w}px`,
      height: `${layout.floatRect.h}px`,
      zIndex: 40,
    };
  } else if (layout.dock === 'right') {
    emulatorContainerStyle = {
      position: 'fixed',
      left: `${wsRect.left + splitW + handleThickness}px`,
      top: `${wsRect.top}px`,
      width: `${Math.max(120, wsRect.width - splitW - handleThickness)}px`,
      height: `${wsRect.height}px`,
      zIndex: 20,
    };
  } else if (layout.dock === 'left') {
    const emuW = Math.max(120, wsRect.width - splitW - handleThickness);
    emulatorContainerStyle = {
      position: 'fixed',
      left: `${wsRect.left}px`,
      top: `${wsRect.top}px`,
      width: `${emuW}px`,
      height: `${wsRect.height}px`,
      zIndex: 20,
    };
  } else if (layout.dock === 'top') {
    const emuH = Math.max(120, wsRect.height - splitH - handleThickness);
    emulatorContainerStyle = {
      position: 'fixed',
      left: `${wsRect.left}px`,
      top: `${wsRect.top}px`,
      width: `${wsRect.width}px`,
      height: `${emuH}px`,
      zIndex: 20,
    };
  } else {
    // bottom
    emulatorContainerStyle = {
      position: 'fixed',
      left: `${wsRect.left}px`,
      top: `${wsRect.top + splitH + handleThickness}px`,
      width: `${wsRect.width}px`,
      height: `${Math.max(120, wsRect.height - splitH - handleThickness)}px`,
      zIndex: 20,
    };
  }

  const editorContainerStyle: React.CSSProperties =
    !showDockedEmulator
      ? { width: '100%', height: '100%' }
      : isDockedHorizontal
      ? { width: `${splitW}px`, height: '100%' }
      : { width: '100%', height: `${splitH}px` };

  const editorOrderClass =
    layout.dock === 'left' || layout.dock === 'top' ? 'order-3' : 'order-1';

  // Spacer div occupies the docked WebMSX area inside the flex container so the editor + resize handle align cleanly
  const spacerStyle: React.CSSProperties = isDockedHorizontal
    ? { width: `${Math.max(120, wsRect.width - splitW - handleThickness)}px`, height: '100%' }
    : { width: '100%', height: `${Math.max(120, wsRect.height - splitH - handleThickness)}px` };

  const spacerOrderClass =
    layout.dock === 'left' || layout.dock === 'top' ? 'order-1' : 'order-3';

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0B0D11] text-[#E6E9F0]">
      <input
        ref={fileInputRef}
        type="file"
        accept=".bas,.asm,.z80,.c,.h,.txt,.s,.rom,.mx1,.mx2,.dsk,.cas,.zip,.wst"
        onChange={handleImportFile}
        className="hidden"
      />

      {/* Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-8 border-b border-[#1F2430] bg-[#0B0D11] px-5">
        <button
          onClick={() => setActiveTab('editor')}
          className="font-display text-lg font-semibold tracking-tight text-[#E6E9F0] whitespace-nowrap shrink-0"
        >
          MSXLab
        </button>

        <nav className="flex items-center gap-6 overflow-x-auto text-sm font-medium">
          {(
            [
              ['editor', 'Editor'],
              ['examples', 'Examples'],
              ['saved', 'Saved Pens'],
              ['reference', 'Reference'],
            ] as Array<[NavTab, string]>
          ).map(([tab, label]) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`border-b-2 py-4 whitespace-nowrap shrink-0 transition-colors ${
                activeTab === tab
                  ? 'border-[#E5A034] text-[#E6E9F0]'
                  : 'border-transparent text-[#8B95A8] hover:text-[#E6E9F0]'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="flex shrink-0 items-center">
          <button
            onClick={() => handleRun()}
            disabled={isCompiling}
            className="flex items-center gap-1.5 rounded-md bg-[#E5A034] px-4 py-1.5 text-xs font-semibold text-[#0B0D11] whitespace-nowrap shrink-0 transition-colors hover:bg-[#F0B24C] disabled:opacity-70"
          >
            {isCompiling ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5 fill-current" />
            )}
            {isCompiling ? 'Compiling…' : wmsxReady ? 'Run' : 'Queue Run'}
          </button>
        </div>
      </header>

      {/* Secondary Views (Examples, Saved Pens, Reference) */}
      {activeTab === 'examples' && (
        <main className="min-h-0 flex-1 overflow-hidden">
          <ExamplesView onLoadExample={handleLoadExample} />
        </main>
      )}
      {activeTab === 'saved' && (
        <main className="min-h-0 flex-1 overflow-hidden">
          <SavedPensView
            pens={savedPens}
            onOpenPen={handleOpenSavedPen}
            onDeletePen={handleDeleteSavedPen}
            onNewPen={() => setActiveTab('editor')}
          />
        </main>
      )}
      {activeTab === 'reference' && (
        <main className="min-h-0 flex-1 overflow-hidden">
          <ReferenceView onInsertSnippet={handleInsertSnippet} />
        </main>
      )}

      {/* Main Editor + Rearrangeable WebMSX Workspace */}
      <main
        className={`min-h-0 flex-1 flex-col overflow-hidden ${
          activeTab === 'editor' ? 'flex' : 'hidden'
        }`}
      >
        {/* Workspace Toolbar */}
        <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-[#1F2430] bg-[#10131A] px-4">
          <div className="flex min-w-0 items-center gap-3">
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setIsDirty(true);
              }}
              aria-label="Program title"
              className="w-40 min-w-0 truncate rounded bg-transparent px-1.5 py-1 text-sm font-medium text-[#E6E9F0] outline-none transition-colors hover:bg-[#191E2A] focus:bg-[#191E2A] sm:w-52"
            />
            <div className="flex items-center rounded-md border border-[#242936] bg-[#0B0D11] p-0.5">
              <button
                onClick={() => handleRequestModeChange('basic')}
                className={`rounded px-2.5 py-0.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  mode === 'basic' ? 'bg-[#1D222E] text-[#E6E9F0]' : 'text-[#6E7A91] hover:text-[#CBD3E1]'
                }`}
              >
                MSX BASIC
              </button>
              <button
                onClick={() => handleRequestModeChange('asm')}
                className={`rounded px-2.5 py-0.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  mode === 'asm' ? 'bg-[#1D222E] text-[#E6E9F0]' : 'text-[#6E7A91] hover:text-[#CBD3E1]'
                }`}
              >
                Z80 ASM
              </button>
              <button
                onClick={() => handleRequestModeChange('c')}
                className={`rounded px-2.5 py-0.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  mode === 'c' ? 'bg-[#1D222E] text-[#E6E9F0]' : 'text-[#6E7A91] hover:text-[#CBD3E1]'
                }`}
              >
                C (SDCC)
              </button>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {mode === 'basic' && (
              <button
                onClick={handleRenumber}
                className="hidden items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-[#8B95A8] whitespace-nowrap transition-colors hover:bg-[#1A1F2B] hover:text-[#E6E9F0] md:flex"
                title="Renumber BASIC lines (10, 20, 30...)"
              >
                <ListOrdered className="h-3.5 w-3.5" />
                Renumber
              </button>
            )}
            <button
              onClick={handleSave}
              className="relative flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-[#8B95A8] whitespace-nowrap transition-colors hover:bg-[#1A1F2B] hover:text-[#E6E9F0]"
              title="Save pen locally (Ctrl+S)"
            >
              <Save className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Save</span>
              {isDirty && (
                <span
                  aria-label="Unsaved changes"
                  className="h-1.5 w-1.5 rounded-full bg-[#E5A034]"
                />
              )}
            </button>
            <button
              onClick={handleShare}
              className="flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-[#8B95A8] whitespace-nowrap transition-colors hover:bg-[#1A1F2B] hover:text-[#E6E9F0]"
              title="Copy shareable link"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Share</span>
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="hidden items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-[#8B95A8] whitespace-nowrap transition-colors hover:bg-[#1A1F2B] hover:text-[#E6E9F0] lg:flex"
              title="Import .bas, .asm, .c, .rom, .dsk, or .cas file"
            >
              <Upload className="h-3.5 w-3.5" />
              Import
            </button>
            <button
              onClick={() =>
                setLayout({
                  dock: 'right',
                  splitH: 48,
                  splitV: 56,
                  floatRect: { x: Math.max(24, window.innerWidth - 600), y: 112, w: 560, h: 460 },
                  minimized: false,
                })
              }
              className="hidden items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-[#8B95A8] whitespace-nowrap transition-colors hover:bg-[#1A1F2B] hover:text-[#E6E9F0] xl:flex"
              title="Reset WebMSX layout to default split view"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Layout
            </button>

            <div ref={exportMenuRef} className="relative">
              <button
                onClick={() => setExportOpen((o) => !o)}
                className="flex items-center gap-1 rounded-md border border-[#242936] bg-[#141822] px-2.5 py-1 text-xs font-medium text-[#CBD3E1] whitespace-nowrap transition-colors hover:bg-[#1C2230]"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Export</span>
                <ChevronDown className="h-3 w-3 text-[#6E7A91]" />
              </button>
              {exportOpen && (
                <div className="absolute right-0 z-30 mt-1.5 w-44 rounded-md border border-[#242936] bg-[#141822] py-1 shadow-xl">
                  <button
                    onClick={handleExportSource}
                    className="flex w-full items-center justify-between px-3 py-1.5 text-left text-xs text-[#CBD3E1] hover:bg-[#1E2433]"
                  >
                    <span>Source file</span>
                    <span className="font-mono text-[#6E7A91]">
                      .{mode === 'asm' ? 'asm' : mode === 'c' ? 'c' : 'bas'}
                    </span>
                  </button>
                  {(mode === 'asm' || mode === 'c') && (
                    <button
                      onClick={handleExportRom}
                      className="flex w-full items-center justify-between px-3 py-1.5 text-left text-xs text-[#CBD3E1] hover:bg-[#1E2433]"
                    >
                      <span>MSX Cartridge</span>
                      <span className="font-mono text-[#6E7A91]">.rom</span>
                    </button>
                  )}
                  <button
                    onClick={() => {
                      handleScreenshot();
                      setExportOpen(false);
                    }}
                    className="flex w-full items-center justify-between px-3 py-1.5 text-left text-xs text-[#CBD3E1] hover:bg-[#1E2433]"
                  >
                    <span>Screen capture</span>
                    <span className="font-mono text-[#6E7A91]">.png</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Dynamic Dockable Container (Left / Right / Top / Bottom / Floating) */}
        <div
          ref={workspaceRef}
          className={`relative flex min-h-0 flex-1 overflow-hidden ${
            isDockedVertical ? 'flex-col' : 'flex-row'
          }`}
        >
          {/* Edge Snap Drop Zone Preview while dragging WebMSX */}
          {isDraggingWindow && snapPreview && (
            <div
              className={`pointer-events-none absolute z-30 border-2 border-[#E5A034]/80 bg-[#E5A034]/12 transition-all duration-100 ${
                snapPreview === 'left'
                  ? 'inset-y-2 left-2 w-[45%] rounded-lg'
                  : snapPreview === 'right'
                  ? 'inset-y-2 right-2 w-[45%] rounded-lg'
                  : snapPreview === 'top'
                  ? 'inset-x-2 top-2 h-[42%] rounded-lg'
                  : 'inset-x-2 bottom-2 h-[42%] rounded-lg'
              }`}
            >
              <div className="flex h-full items-center justify-center font-medium text-xs text-[#FDE68A]">
                Snap WebMSX to {snapPreview}
              </div>
            </div>
          )}

          {/* Code Editor Pane */}
          <section
            style={editorContainerStyle}
            className={`${editorOrderClass} flex min-h-0 min-w-0 flex-col overflow-hidden`}
          >
            <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#1F2430] bg-[#10131A] px-4 text-xs text-[#6E7A91]">
              <div className="flex items-center gap-2 font-mono tabular-nums">
                <span>Ln {cursorPos.line}, Col {cursorPos.col}</span>
                <span aria-hidden="true" className="text-[#363D4E]">·</span>
                <span>{code.split('\n').length} lines</span>
                <span aria-hidden="true" className="text-[#363D4E]">·</span>
                <span>{code.length} bytes</span>
              </div>
              <span className="hidden truncate text-[#566074] sm:inline">
                Ctrl+Space complete · Ctrl+F find · Drag WebMSX header to move
              </span>
            </div>
            <div className="min-h-0 flex-1">
              <CodeEditor
                ref={editorRef}
                code={code}
                mode={mode}
                errorLine={errorLine}
                onChange={(next) => {
                  setCode(next);
                  setIsDirty(true);
                  if (errorLine !== null) setErrorLine(null);
                }}
                onRunShortcut={() => handleRun()}
                onSaveShortcut={handleSave}
                onCursorChange={setCursorPos}
              />
            </div>
          </section>

          {/* Resizable Split Handle (only when docked) */}
          {showDockedEmulator && (
            <>
              <div
                role="separator"
                aria-orientation={isDockedHorizontal ? 'vertical' : 'horizontal'}
                aria-label="Resize editor and WebMSX panes"
                onPointerDown={() => {
                  setIsSplitting(true);
                  document.body.style.cursor = isDockedHorizontal ? 'col-resize' : 'row-resize';
                }}
                className={`order-2 shrink-0 bg-[#1F2430] transition-colors hover:bg-[#E5A034]/60 ${
                  isDockedHorizontal ? 'w-1 cursor-col-resize' : 'h-1 cursor-row-resize'
                }`}
              />
              {/* Placeholder reserving exact space for the fixed persistent WebMSX window */}
              <div
                style={spacerStyle}
                className={`${spacerOrderClass} shrink-0 bg-[#050608]`}
                aria-hidden="true"
              />
            </>
          )}
        </div>
      </main>

      {/* Single Persistent WebMSX 6.0 Instance (never unmounts when dragged, docked, minimized, fullscreen, or switching tabs!) */}
      <div
        style={emulatorContainerStyle}
        className={`${
          isFullscreen || showFloatingEmulator || showDockedEmulator ? 'flex' : 'hidden'
        } min-h-0 min-w-0 flex-col overflow-hidden`}
      >
        <WebMsxPane
          ref={webmsxRef}
          settings={settings}
          dock={layout.dock}
          isDraggingOrResizing={isDraggingWindow || isResizingWindow || isSplitting}
          consoleEntries={consoleEntries}
          directCmd={directCmd}
          onDirectCmdChange={setDirectCmd}
          onDirectCmdSubmit={handleDirectCmdSubmit}
          onSettingsChange={(patch) => setSettings((s) => ({ ...s, ...patch }))}
          onDockChange={(nextDock) => {
            setIsFullscreen(false);
            if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
            handleDockChange(nextDock);
          }}
          onMinimize={() => {
            setIsFullscreen(false);
            if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
            setLayout((prev) => ({ ...prev, minimized: true }));
          }}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          onStartDrag={handleStartDrag}
          onStartResize={handleStartResize}
          onClearConsole={() => setConsoleEntries([])}
          onJumpToLine={handleJumpToLine}
          onReady={handleWebMsxReady}
          onLoadMediaFile={handleLoadMediaFile}
          onScreenshot={handleScreenshot}
          onNotify={showToast}
        />
      </div>

      {/* Restore Button when WebMSX is minimized */}
      {layout.minimized && (
        <button
          onClick={() => setLayout((prev) => ({ ...prev, minimized: false }))}
          className="fixed right-5 bottom-5 z-50 flex items-center gap-2 rounded-md border border-[#2D3446] bg-[#141822] px-3.5 py-2 text-xs font-medium text-[#E6E9F0] shadow-lg transition-colors hover:border-[#E5A034]/60 hover:bg-[#1B2130]"
        >
          <Monitor className="h-3.5 w-3.5 text-[#E5A034]" />
          Restore WebMSX ({settings.machine})
        </button>
      )}

      {/* Save Before Switching Language Modal */}
      {pendingModeSwitch && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
          onClick={() => setPendingModeSwitch(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="save-switch-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-lg border border-[#242936] bg-[#10131A] p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="save-switch-title" className="font-display text-base font-semibold text-[#E6E9F0]">
                  Save current source file?
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[#8B95A8]">
                  You have unsaved edits in <span className="font-medium text-[#E6E9F0]">{title.trim() || 'Untitled Pen'}</span>. Save it to Saved Pens before creating a new{' '}
                  {pendingModeSwitch === 'c' ? 'C (SDCC)' : pendingModeSwitch === 'asm' ? 'Z80 ASM' : 'MSX BASIC'} file?
                </p>
              </div>
              <button
                onClick={() => setPendingModeSwitch(null)}
                className="rounded p-1 text-[#6E7A91] transition-colors hover:bg-[#191E2A] hover:text-[#E6E9F0]"
                aria-label="Cancel language switch"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <button
                onClick={() => setPendingModeSwitch(null)}
                className="rounded-md border border-[#242936] px-3.5 py-1.5 text-xs font-medium text-[#8B95A8] transition-colors hover:bg-[#191E2A] hover:text-[#E6E9F0]"
              >
                Cancel
              </button>
              <button
                onClick={() => applyNewLanguageFile(pendingModeSwitch)}
                className="rounded-md border border-[#2A3142] bg-[#151923] px-3.5 py-1.5 text-xs font-medium text-[#CBD3E1] transition-colors hover:bg-[#1D2330]"
              >
                Discard &amp; New File
              </button>
              <button
                onClick={() => {
                  handleSave();
                  applyNewLanguageFile(pendingModeSwitch);
                }}
                className="flex items-center gap-1.5 rounded-md bg-[#E5A034] px-3.5 py-1.5 text-xs font-semibold text-[#0B0D11] transition-colors hover:bg-[#F0B24C]"
              >
                <Save className="h-3.5 w-3.5" />
                Save &amp; New File
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed left-5 bottom-5 z-50 flex items-center gap-2 rounded-md border border-[#2D3446] bg-[#161B26] px-3.5 py-2 text-xs font-medium text-[#E6E9F0] shadow-lg`}
        >
          <Check className="h-3.5 w-3.5 text-[#E5A034]" />
          {toast}
        </div>
      )}
    </div>
  );
}
