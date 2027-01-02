import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  Download,
  FileCode2,
  FilePlus,
  ListOrdered,
  Loader2,
  Monitor,
  Pencil,
  Play,
  RotateCcw,
  Save,
  Share2,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import { CodeEditor, CodeEditorHandle } from './components/CodeEditor';
import { ExamplesView, ReferenceView, SavedPensView } from './components/DrawerViews';
import { WebMsxHandle, WebMsxPane } from './components/WebMsxPane';
import { EXAMPLE_PENS } from './data/examples';
import { renumberBasic } from './emulator/basic';
import {
  CRT0_C_SOURCE,
  CRT0_SOURCE,
  DEFAULT_BUILD_PROFILE_ID,
  DEFAULT_TOOLCHAIN_ID,
  FALLBACK_TOOLCHAIN_MANIFEST,
  formatProfileSummary,
  getBuildProfile,
  isCSourceFile,
  isHeaderFile,
  loadToolchainRegistry,
  MSX_H_SOURCE,
  normalizeProjectPath,
  SDCC_BUILD_PROFILES,
  type SdccToolchainManifest,
} from './emulator/sdcc';
import { assemblePasmoInWorker, compileMsxCInWorker } from './emulator/compileWorkerClient';
import {
  ConsoleEntry,
  DockPosition,
  EmulatorLayout,
  EmulatorSettings,
  ExamplePen,
  MsxMachine,
  NavTab,
  PenMode,
  ProjectFile,
  SavedPen,
} from './types/msx';
import {
  type CachedCompilation,
  createZipBlob,
  decodePenFromHash,
  encodePenToHash,
  hashBuildInput,
  loadDraft,
  loadLastCompilation,
  loadLayout,
  loadSavedPens,
  loadSettings,
  saveDraft,
  saveLastCompilation,
  saveLayout,
  savePens,
  saveSettings,
  triggerDownload,
} from './utils/storage';

const SDK_CACHE_SIG = hashBuildInput(`${CRT0_SOURCE}\0${MSX_H_SOURCE}`);

const THEME_OPTIONS: Array<{ value: EmulatorSettings['theme']; label: string }> = [
  { value: 'dark', label: 'Dark' },
  { value: 'bright', label: 'Bright' },
  { value: 'solarized', label: 'Solarized Light' },
  { value: 'solarized-dark', label: 'Solarized Dark' },
  { value: 'gnome', label: 'GNOME colors' },
];

const PROJECT_MAKEFILE = `SHELL := /bin/sh

SDCC ?= sdcc
SDASZ80 ?= sdasz80
HEX2BIN ?= hex2bin
OPENMSX ?= openmsx

PROGRAM ?= program
IHX := $(PROGRAM).ihx
BIN := $(PROGRAM).bin
ROM := $(PROGRAM).rom
C_SOURCES := $(shell find . -type f -name '*.c' ! -name 'crt0.c' -print)
REL_OBJECTS := $(C_SOURCES:.c=.rel)
C_ASM_FILES := $(C_SOURCES:.c=.asm)
C_LST_FILES := $(C_SOURCES:.c=.lst)
C_SYM_FILES := $(C_SOURCES:.c=.sym)

.PHONY: all c asm rom run clean

all: rom

c: $(IHX)

$(IHX): crt0.s crt0.c $(REL_OBJECTS)
	$(SDASZ80) -g -o crt0.rel crt0.s
	$(SDCC) -mz80 --std-c11 --opt-code-size -I. -c crt0.c -o crt0_c.rel
	$(SDCC) -mz80 --no-std-crt0 --code-loc 0x4010 --data-loc 0xC000 \\
	  crt0.rel crt0_c.rel $(REL_OBJECTS) -o $(IHX)

%.rel: %.c
	$(SDCC) -mz80 --std-c11 --opt-code-size -I. -c $< -o $@

$(BIN): $(IHX)
	$(HEX2BIN) $(IHX)

rom: $(BIN)
	cp $(BIN) $(ROM)

run: rom
	$(OPENMSX) -cart $(ROM)

asm:
	$(SDASZ80) -g -o main.rel main.asm
	$(SDASZ80) -g -o crt0.rel crt0.s
	$(SDCC) -mz80 --no-std-crt0 --code-loc 0x4010 --data-loc 0xC000 \\
	  crt0.rel main.rel -o $(IHX)
	$(HEX2BIN) $(IHX)
	cp $(BIN) $(ROM)

clean:
	rm -f crt0.rel crt0_c.rel crt0_c.asm crt0_c.lst crt0_c.sym \\
	  $(REL_OBJECTS) $(C_ASM_FILES) $(C_LST_FILES) $(C_SYM_FILES) \\
	  $(IHX) $(BIN) $(ROM) main.rel
	find . -type f \\( -name '*.lk' -o -name '*.map' -o -name '*.noi' \\) -delete
`;

function buildCCompileKey(
  files: ProjectFile[],
  profileId?: string,
  toolchainId?: string
): string {
  const normalized: Array<{ name: string; content: string }> = [];
  const seen = new Set<string>();
  for (const f of files) {
    const name = normalizeProjectPath(f.name);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    normalized.push({
      name,
      content: f.content.endsWith('\n') ? f.content : `${f.content}\n`,
    });
  }
  return hashBuildInput(
    JSON.stringify({
      mode: 'c',
      files: normalized,
      profileId: profileId ?? DEFAULT_BUILD_PROFILE_ID,
      toolchainId: toolchainId ?? DEFAULT_TOOLCHAIN_ID,
      sdk: SDK_CACHE_SIG,
    })
  );
}

function buildAsmKey(source: string): string {
  return hashBuildInput(JSON.stringify({ mode: 'asm', source }));
}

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
    bios_chgmod(1);
    bios_color(MSX_WHITE, MSX_DARK_BLUE, MSX_DARK_BLUE);
    bios_cls();
    bios_posit(8, 10);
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
        JR DONE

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

function makeNewCFileContent(filename: string): string {
  if (isHeaderFile(filename)) {
    const guard = filename
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .toUpperCase() || 'HEADER_H';
    return `#ifndef ${guard}\n#define ${guard}\n\n#include <stdint.h>\n\n#endif\n`;
  }
  return `#include <stdint.h>\n#include "msx.h"\n\n`;
}

function getFileDisplayBase(path: string): string {
  const parts = path.split('/');
  return parts[parts.length - 1] || path;
}

function pickDefaultActiveFile(files: ProjectFile[], preferred?: string): string {
  if (preferred && files.some((f) => f.name === preferred)) return preferred;
  const mainFile = files.find((f) => f.name === 'main.c');
  if (mainFile) return mainFile.name;
  const firstC = files.find((f) => isCSourceFile(f.name));
  if (firstC) return firstC.name;
  return files[0]?.name ?? 'main.c';
}

function filesEqual(a: ProjectFile[] | undefined, b: ProjectFile[] | undefined): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return a.every((f, idx) => f.name === b[idx].name && f.content === b[idx].content);
}

export default function App() {
  const initialShared = decodePenFromHash();
  const initialDraft = initialShared ?? loadDraft();
  const defaultExample = EXAMPLE_PENS[1]; // Horizon Sunset
  const initialSavedPens = loadSavedPens();
  const initialTitle = initialDraft?.title ?? defaultExample.title;
  const initialMode = initialDraft?.mode ?? defaultExample.mode;
  const initialFiles: ProjectFile[] =
    initialMode === 'c'
      ? initialDraft?.files && initialDraft.files.length > 0
        ? initialDraft.files
        : [{ name: 'main.c', content: initialDraft?.code ?? getStarterTemplate('c').code }]
      : [{ name: 'main.c', content: getStarterTemplate('c').code }];
  const initialActiveFile =
    initialMode === 'c'
      ? pickDefaultActiveFile(initialFiles, initialDraft?.activeFile)
      : 'main.c';
  const initialCode =
    initialMode === 'c'
      ? initialFiles.find((f) => f.name === initialActiveFile)?.content ?? initialFiles[0].content
      : initialDraft?.code ?? defaultExample.code;
  const matchesKnownSource =
    initialMode === 'c'
      ? EXAMPLE_PENS.some((ex) => {
          if (ex.mode !== 'c') return false;
          const exFiles = ex.files?.length ? ex.files : [{ name: 'main.c', content: ex.code }];
          return filesEqual(exFiles, initialFiles);
        }) ||
        initialSavedPens.some((p) => {
          if (p.mode !== 'c') return false;
          const pFiles = p.files?.length ? p.files : [{ name: 'main.c', content: p.code }];
          return filesEqual(pFiles, initialFiles);
        }) ||
        (initialFiles.length === 1 &&
          initialFiles[0].name === 'main.c' &&
          initialFiles[0].content === getStarterTemplate('c').code)
      : EXAMPLE_PENS.some((ex) => ex.mode === initialMode && ex.code === initialCode) ||
        initialSavedPens.some((p) => p.mode === initialMode && p.code === initialCode) ||
        getStarterTemplate(initialMode).code === initialCode;

  const [activeTab, setActiveTab] = useState<NavTab>('editor');
  const [title, setTitle] = useState<string>(initialTitle);
  const [mode, setMode] = useState<PenMode>(initialMode);
  const [code, setCode] = useState<string>(initialCode);
  const [projectFiles, setProjectFiles] = useState<ProjectFile[]>(initialFiles);
  const [activeFile, setActiveFile] = useState<string>(initialActiveFile);
  const [isAddingFile, setIsAddingFile] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [renamingFile, setRenamingFile] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [pendingDeleteFile, setPendingDeleteFile] = useState<string | null>(null);

  const [isDirty, setIsDirty] = useState<boolean>(!matchesKnownSource && !initialShared);
  const [pendingModeSwitch, setPendingModeSwitch] = useState<PenMode | null>(null);
  const [savedPens, setSavedPens] = useState<SavedPen[]>(() => initialSavedPens);
  const [settings, setSettings] = useState<EmulatorSettings>(() => loadSettings());
  const [layout, setLayout] = useState<EmulatorLayout>(() => loadLayout());

  const [errorLoc, setErrorLoc] = useState<{ file?: string; line: number } | null>(null);
  const [consoleEntries, setConsoleEntries] = useState<ConsoleEntry[]>([]);
  const [directCmd, setDirectCmd] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const [exportMenuPosition, setExportMenuPosition] = useState({ top: 0, right: 0 });
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [themeMenuPosition, setThemeMenuPosition] = useState({ top: 0, right: 0 });
  const [profileOpen, setProfileOpen] = useState(false);
  const [sdccToolchains, setSdccToolchains] = useState<SdccToolchainManifest[]>([
    FALLBACK_TOOLCHAIN_MANIFEST,
  ]);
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
  const newFileInputRef = useRef<HTMLInputElement | null>(null);
  const renameInputRef = useRef<HTMLInputElement | null>(null);
  const skipNewFileBlurRef = useRef(false);
  const skipRenameBlurRef = useRef(false);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const exportButtonRef = useRef<HTMLButtonElement | null>(null);
  const exportDropdownRef = useRef<HTMLDivElement | null>(null);
  const themeMenuRef = useRef<HTMLDivElement | null>(null);
  const themeButtonRef = useRef<HTMLButtonElement | null>(null);
  const themeDropdownRef = useRef<HTMLDivElement | null>(null);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const logIdRef = useRef(1);
  const toastTimerRef = useRef<number | null>(null);

  const dragOffsetRef = useRef({ dx: 0, dy: 0 });
  const resizeStartRef = useRef({ x: 0, y: 0, w: 560, h: 460 });
  const pendingRunRef = useRef<{ code: string; mode: PenMode; files?: ProjectFile[] } | null>(null);
  const lastBuildRef = useRef<CachedCompilation | null | undefined>(undefined);
  const compilingRef = useRef(false);

  const getCachedBuild = useCallback((key: string): CachedCompilation | null => {
    if (lastBuildRef.current === undefined) {
      lastBuildRef.current = loadLastCompilation();
    }
    return lastBuildRef.current && lastBuildRef.current.key === key ? lastBuildRef.current : null;
  }, []);

  const storeCachedBuild = useCallback((build: CachedCompilation) => {
    lastBuildRef.current = build;
    saveLastCompilation(build);
  }, []);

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
    (message: string, kind: ConsoleEntry['kind'] = 'output', line?: number, file?: string) => {
      setConsoleEntries((prev) => [
        ...prev.slice(-199),
        { id: logIdRef.current++, kind, message, line, file, timestamp: makeTimestamp() },
      ]);
      if (kind === 'error' && line !== undefined) {
        setErrorLoc({ file, line });
      }
    },
    []
  );

  // Focus inline file inputs when opened
  useEffect(() => {
    if (isAddingFile) {
      requestAnimationFrame(() => newFileInputRef.current?.focus());
    }
  }, [isAddingFile]);

  useEffect(() => {
    if (renamingFile) {
      requestAnimationFrame(() => {
        renameInputRef.current?.focus();
        renameInputRef.current?.select();
      });
    }
  }, [renamingFile]);

  // Exit full-window WebMSX mode or dismiss modals/inline inputs on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && pendingDeleteFile) {
        setPendingDeleteFile(null);
        return;
      }
      if (e.key === 'Escape' && pendingModeSwitch) {
        setPendingModeSwitch(null);
        return;
      }
      if (e.key === 'Escape' && isAddingFile) {
        setIsAddingFile(false);
        setNewFileName('');
        return;
      }
      if (e.key === 'Escape' && renamingFile) {
        setRenamingFile(null);
        setRenameDraft('');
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
  }, [isFullscreen, pendingModeSwitch, pendingDeleteFile, isAddingFile, renamingFile]);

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
    const t = window.setTimeout(
      () =>
        saveDraft(
          mode === 'c'
            ? { title, mode, code, files: projectFiles, activeFile }
            : { title, mode, code }
        ),
      300
    );
    return () => window.clearTimeout(t);
  }, [title, mode, code, projectFiles, activeFile]);

  // Discover installed SDCC toolchain manifests from public/sdcc/toolchains.json
  useEffect(() => {
    if (mode !== 'c') return;
    let active = true;
    loadToolchainRegistry().then(({ defaultId, manifests }) => {
      if (!active) return;
      setSdccToolchains(manifests);
      setSettings((prev) => {
        if (prev.sdccToolchainId && manifests.some((m) => m.id === prev.sdccToolchainId)) {
          return prev;
        }
        return { ...prev, sdccToolchainId: defaultId };
      });
    });
    return () => {
      active = false;
    };
  }, [mode]);

  // Close dropdown menus on outside click or Escape
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(e.target as Node) &&
        (!exportDropdownRef.current || !exportDropdownRef.current.contains(e.target as Node))
      ) {
        setExportOpen(false);
      }
      if (
        themeMenuRef.current &&
        !themeMenuRef.current.contains(e.target as Node) &&
        (!themeDropdownRef.current || !themeDropdownRef.current.contains(e.target as Node))
      ) {
        setThemeMenuOpen(false);
      }
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setExportOpen(false);
        setThemeMenuOpen(false);
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKeyDown);
    };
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
    async (targetCode: string, targetMode: PenMode, targetFiles?: ProjectFile[]) => {
      const bridge = webmsxRef.current;
      if (!bridge || !bridge.isReady()) {
        pendingRunRef.current = { code: targetCode, mode: targetMode, files: targetFiles };
        pushLog('WebMSX is booting — program queued to run automatically', 'system');
        return;
      }

      setErrorLoc(null);
      setLayout((prev) => (prev.minimized ? { ...prev, minimized: false } : prev));

      if (targetMode === 'asm') {
        const slug = (title.trim() || 'program').toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const asmKey = buildAsmKey(targetCode);
        const cached = getCachedBuild(asmKey);
        if (cached) {
          const loaded = bridge.loadRom(cached.romBytes, `${slug}.rom`);
          if (loaded) {
            pushLog(
              `Loaded cached ROM (${cached.codeSize} bytes) → ${slug}.rom into WebMSX`,
              'system'
            );
            showToast('ROM loaded in WebMSX (cached)');
          }
          return;
        }
        if (compilingRef.current) return;
        compilingRef.current = true;
        setIsCompiling(true);
        try {
          const result = await assemblePasmoInWorker(targetCode);
          if (!result.ok) {
            setErrorLoc(result.errors[0] ? { line: result.errors[0].line } : null);
            result.errors.forEach((er) => pushLog(`Line ${er.line}: ${er.message}`, 'error', er.line));
            showToast('Assembly failed');
            return;
          }
          storeCachedBuild({
            key: asmKey,
            mode: 'asm',
            romBytes: result.romBytes,
            codeSize: result.bytes.length,
            romSize: result.romBytes.length,
            dataSize: 0,
            fileCount: 1,
            warnings: [],
          });
          const loaded = bridge.loadRom(result.romBytes, `${slug}.rom`);
          if (loaded) {
            pushLog(
              `Assembled ${result.bytes.length} bytes → loaded ${slug}.rom into WebMSX`,
              'system'
            );
            showToast('ROM loaded in WebMSX');
          }
        } catch (err) {
          pushLog(
            `Assembly failed: ${err instanceof Error ? err.message : String(err)}`,
            'error'
          );
          showToast('Assembly failed');
        } finally {
          compilingRef.current = false;
          setIsCompiling(false);
        }
      } else if (targetMode === 'c') {
        const filesToCompile =
          targetFiles && targetFiles.length > 0
            ? targetFiles
            : mode === 'c'
            ? projectFiles
            : [{ name: 'main.c', content: targetCode }];
        const slug = (title.trim() || 'program').toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const cKey = buildCCompileKey(
          filesToCompile,
          settings.sdccProfileId,
          settings.sdccToolchainId
        );
        const cached = getCachedBuild(cKey);
        if (cached) {
          cached.warnings.forEach((w) => pushLog(w, 'info'));
          const loaded = bridge.loadRom(cached.romBytes, `${slug}.rom`);
          if (loaded) {
            const fileLabel = cached.fileCount > 1 ? ` · ${cached.fileCount} files` : '';
            const pruneParts: string[] = [];
            if (cached.prunedCrt0Count) pruneParts.push(`${cached.prunedCrt0Count} crt0`);
            if (cached.prunedUserCount) pruneParts.push(`${cached.prunedUserCount} dead`);
            const pruneLabel = pruneParts.length > 0 ? ` · pruned ${pruneParts.join(' + ')}` : '';
            const buildTag =
              cached.toolchainLabel && cached.profileLabel
                ? ` [${cached.toolchainLabel} · ${cached.profileLabel}]`
                : '';
            pushLog(
              `Loaded cached C build${buildTag} (${cached.codeSize} B code, ${cached.dataSize} B RAM${fileLabel}${pruneLabel}) → ${slug}.rom (${cached.romSize / 1024}KB)`,
              'system'
            );
            showToast('C ROM loaded (cached)');
          }
          return;
        }
        if (compilingRef.current) return;
        compilingRef.current = true;
        setIsCompiling(true);
        try {
          const result = await compileMsxCInWorker(filesToCompile, {
            profileId: settings.sdccProfileId,
            toolchainId: settings.sdccToolchainId,
            onProgress: (stage) => pushLog(stage, 'system'),
          });
          result.warnings.forEach((w) => pushLog(w, 'info'));
          if (!result.ok || !result.romBytes) {
            const firstErr = result.errors[0];
            setErrorLoc(firstErr ? { file: firstErr.file, line: firstErr.line } : null);
            result.errors.forEach((er) =>
              pushLog(
                `${er.file ? `${er.file}: ` : ''}Line ${er.line}: ${er.message}`,
                'error',
                er.line,
                er.file
              )
            );
            showToast('C compilation failed');
            return;
          }
          storeCachedBuild({
            key: cKey,
            mode: 'c',
            romBytes: result.romBytes,
            codeSize: result.codeSize,
            romSize: result.romSize,
            dataSize: result.dataSize,
            fileCount: result.fileCount,
            toolchainLabel: result.toolchainLabel,
            profileLabel: result.profileLabel,
            prunedCrt0Count: result.prunedCrt0Count,
            prunedUserCount: result.prunedUserCount,
            warnings: result.warnings,
          });
          const loaded = bridge.loadRom(result.romBytes, `${slug}.rom`);
          if (loaded) {
            const fileLabel = result.fileCount > 1 ? ` · ${result.fileCount} files` : '';
            const pruneParts: string[] = [];
            if (result.prunedCrt0Count) pruneParts.push(`${result.prunedCrt0Count} crt0`);
            if (result.prunedUserCount) pruneParts.push(`${result.prunedUserCount} dead`);
            const pruneLabel = pruneParts.length > 0 ? ` · pruned ${pruneParts.join(' + ')}` : '';
            const buildTag =
              result.toolchainLabel && result.profileLabel
                ? ` [${result.toolchainLabel} · ${result.profileLabel}]`
                : '';
            pushLog(
              `Compiled C${buildTag} (${result.codeSize} B code, ${result.dataSize} B RAM${fileLabel}${pruneLabel}) in ${result.durationMs}ms → loaded ${slug}.rom (${result.romSize / 1024}KB)`,
              'system'
            );
            showToast('C ROM loaded in WebMSX');
          }
        } catch (err) {
          pushLog(
            `C compilation failed: ${err instanceof Error ? err.message : String(err)}`,
            'error'
          );
          showToast('C compilation failed');
        } finally {
          compilingRef.current = false;
          setIsCompiling(false);
        }
      } else {
        const loaded = await bridge.loadAutoexecBasic(targetCode);
        if (loaded) {
          pushLog(
            `Created AUTOEXEC.BAS (${targetCode.split('\n').length} BASIC lines) and rebooted WebMSX`,
            'system'
          );
          showToast('BASIC program loaded via AUTOEXEC.BAS');
        } else {
          showToast('Failed to create AUTOEXEC.BAS');
        }
      }
    },
    [
      getCachedBuild,
      mode,
      projectFiles,
      pushLog,
      settings.sdccProfileId,
      settings.sdccToolchainId,
      showToast,
      storeCachedBuild,
      title,
    ]
  );

  const handleRun = useCallback(
    (overrideCode?: string, overrideMode?: PenMode, overrideFiles?: ProjectFile[]) => {
      const targetCode = overrideCode ?? code;
      const targetMode = overrideMode ?? mode;
      setActiveTab('editor');
      executeRun(targetCode, targetMode, overrideFiles);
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
        window.setTimeout(() => executeRun(pending.code, pending.mode, pending.files), 250);
      }
    },
    [executeRun, pushLog]
  );

  const handleSave = useCallback(() => {
    const cleanTitle = title.trim() || 'Untitled Pen';
    const primaryCode =
      mode === 'c'
        ? projectFiles.find((f) => f.name === 'main.c')?.content ??
          projectFiles.find((f) => isCSourceFile(f.name))?.content ??
          code
        : code;
    const savedFiles = mode === 'c' ? projectFiles.map((f) => ({ ...f })) : undefined;
    setSavedPens((prev) => {
      const existing = prev.find((p) => p.title.toLowerCase() === cleanTitle.toLowerCase());
      const next = existing
        ? prev.map((p) =>
            p.id === existing.id
              ? { ...p, title: cleanTitle, mode, code: primaryCode, files: savedFiles, updatedAt: Date.now() }
              : p
          )
        : [
            {
              id: `pen_${Date.now()}`,
              title: cleanTitle,
              mode,
              code: primaryCode,
              files: savedFiles,
              updatedAt: Date.now(),
            },
            ...prev,
          ];
      savePens(next);
      return next;
    });
    setIsDirty(false);
    showToast(`Saved "${cleanTitle}"`);
  }, [title, mode, code, projectFiles, showToast]);

  const applyNewLanguageFile = useCallback((nextMode: PenMode) => {
    const starter = getStarterTemplate(nextMode);
    setMode(nextMode);
    setTitle(starter.title);
    setCode(starter.code);
    if (nextMode === 'c') {
      setProjectFiles([{ name: 'main.c', content: starter.code }]);
      setActiveFile('main.c');
    }
    setIsAddingFile(false);
    setNewFileName('');
    setRenamingFile(null);
    setRenameDraft('');
    setErrorLoc(null);
    setIsDirty(false);
    setPendingModeSwitch(null);
    requestAnimationFrame(() => editorRef.current?.focus());
  }, []);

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
    const primaryCode =
      mode === 'c'
        ? projectFiles.find((f) => f.name === 'main.c')?.content ??
          projectFiles.find((f) => isCSourceFile(f.name))?.content ??
          code
        : code;
    const hash = encodePenToHash(
      mode === 'c'
        ? { title, mode, code: primaryCode, files: projectFiles }
        : { title, mode, code: primaryCode }
    );
    const url = `${window.location.origin}${window.location.pathname}${hash}`;
    window.history.replaceState(null, '', hash);
    navigator.clipboard?.writeText(url).then(
      () => showToast('Share link copied to clipboard'),
      () => showToast('Share URL updated in address bar')
    );
  }, [title, mode, code, projectFiles, showToast]);

  const handleRenumber = useCallback(() => {
    if (mode !== 'basic') return;
    setCode(renumberBasic(code, 10, 10));
    setErrorLoc(null);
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

  const handleSelectProjectFile = useCallback(
    (fileName: string) => {
      const found = projectFiles.find((f) => f.name === fileName);
      if (!found) return;
      setActiveFile(found.name);
      setCode(found.content);
    },
    [projectFiles]
  );

  const handleCreateProjectFile = useCallback(() => {
    const raw = newFileName.trim();
    if (!raw) {
      setIsAddingFile(false);
      return;
    }
    const normalized = normalizeProjectPath(raw);
    if (!normalized) {
      showToast('Invalid file path');
      return;
    }
    const finalName = isCSourceFile(normalized) || isHeaderFile(normalized)
      ? normalized
      : `${normalized}.h`;
    if (projectFiles.some((f) => f.name === finalName)) {
      showToast(`"${finalName}" already exists`);
      return;
    }
    const content = makeNewCFileContent(finalName);
    setProjectFiles((prev) => [...prev, { name: finalName, content }]);
    setActiveFile(finalName);
    setCode(content);
    setIsAddingFile(false);
    setNewFileName('');
    setIsDirty(true);
    requestAnimationFrame(() => editorRef.current?.focus());
    showToast(`Added ${finalName}`);
  }, [newFileName, projectFiles, showToast]);

  const handleCommitRename = useCallback(
    (oldName: string) => {
      const raw = renameDraft.trim();
      setRenamingFile(null);
      setRenameDraft('');
      if (!raw || raw === oldName) return;
      const normalized = normalizeProjectPath(raw);
      if (!normalized || (!isCSourceFile(normalized) && !isHeaderFile(normalized))) {
        showToast('File name must end with .c or .h');
        return;
      }
      if (projectFiles.some((f) => f.name === normalized)) {
        showToast(`"${normalized}" already exists`);
        return;
      }
      const nextFiles = projectFiles.map((f) =>
        f.name === oldName ? { ...f, name: normalized } : f
      );
      if (!nextFiles.some((f) => isCSourceFile(f.name))) {
        showToast('At least one .c source file is required');
        return;
      }
      setProjectFiles(nextFiles);
      if (activeFile === oldName) {
        setActiveFile(normalized);
      }
      setErrorLoc((prev) => (prev && prev.file === oldName ? { ...prev, file: normalized } : prev));
      setIsDirty(true);
      showToast(`Renamed to ${normalized}`);
    },
    [activeFile, projectFiles, renameDraft, showToast]
  );

  const confirmDeleteFile = useCallback(
    (fileName: string) => {
      const nextFiles = projectFiles.filter((f) => f.name !== fileName);
      if (!nextFiles.some((f) => isCSourceFile(f.name))) {
        showToast('At least one .c source file is required');
        setPendingDeleteFile(null);
        return;
      }
      setProjectFiles(nextFiles);
      if (activeFile === fileName) {
        const fallback = pickDefaultActiveFile(nextFiles);
        setActiveFile(fallback);
        setCode(nextFiles.find((f) => f.name === fallback)?.content ?? '');
      }
      setErrorLoc((prev) => (prev && prev.file === fileName ? null : prev));
      setPendingDeleteFile(null);
      setIsDirty(true);
      showToast(`Removed ${fileName}`);
    },
    [activeFile, projectFiles, showToast]
  );

  const handleRequestDeleteFile = useCallback(
    (fileName: string) => {
      const remaining = projectFiles.filter((f) => f.name !== fileName);
      if (!remaining.some((f) => isCSourceFile(f.name))) {
        showToast('At least one .c source file is required');
        return;
      }
      const target = projectFiles.find((f) => f.name === fileName);
      if (!target || !target.content.trim()) {
        confirmDeleteFile(fileName);
        return;
      }
      setPendingDeleteFile(fileName);
    },
    [confirmDeleteFile, projectFiles, showToast]
  );

  const handleExportSource = useCallback(() => {
    if (mode === 'c') {
      const downloadName = getFileDisplayBase(activeFile);
      triggerDownload(downloadName, code);
      setExportOpen(false);
      showToast(`Exported ${downloadName}`);
      return;
    }
    const ext = mode === 'asm' ? 'asm' : 'bas';
    const slug = (title.trim() || 'program').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    triggerDownload(`${slug}.${ext}`, code);
    setExportOpen(false);
    showToast(`Exported ${slug}.${ext}`);
  }, [activeFile, code, mode, title, showToast]);

  const handleExportZip = useCallback(() => {
    const slug = (title.trim() || 'msx-c-project').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const sdkFiles: ProjectFile[] = [
      { name: 'msx.h', content: MSX_H_SOURCE },
      { name: 'crt0.c', content: CRT0_C_SOURCE },
      { name: 'crt0.s', content: CRT0_SOURCE },
      { name: 'Makefile', content: PROJECT_MAKEFILE },
    ];
    const existingNames = new Set(projectFiles.map((file) => file.name));
    const exportFiles = [
      ...projectFiles,
      ...sdkFiles.filter((file) => !existingNames.has(file.name)),
    ];
    const blob = createZipBlob(exportFiles);
    triggerDownload(`${slug}.zip`, blob, 'application/zip');
    setExportOpen(false);
    showToast(`Exported ${slug}.zip (${exportFiles.length} files)`);
  }, [projectFiles, title, showToast]);

  const handleExportRom = useCallback(async () => {
    setExportOpen(false);
    const slug = (title.trim() || 'cartridge').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (mode === 'c') {
      const cKey = buildCCompileKey(
        projectFiles,
        settings.sdccProfileId,
        settings.sdccToolchainId
      );
      const cached = getCachedBuild(cKey);
      if (cached) {
        triggerDownload(
          `${slug}.rom`,
          new Blob([new Uint8Array(cached.romBytes)], { type: 'application/octet-stream' }),
          'application/octet-stream'
        );
        showToast(`Exported ${cached.romSize / 1024}KB ${slug}.rom (cached)`);
        return;
      }
      if (compilingRef.current) return;
      compilingRef.current = true;
      setIsCompiling(true);
      try {
        const result = await compileMsxCInWorker(projectFiles, {
          profileId: settings.sdccProfileId,
          toolchainId: settings.sdccToolchainId,
          onProgress: (stage) => pushLog(stage, 'system'),
        });
        if (!result.ok || !result.romBytes) {
          const firstErr = result.errors[0];
          setErrorLoc(firstErr ? { file: firstErr.file, line: firstErr.line } : null);
          result.errors.forEach((er) =>
            pushLog(
              `ROM build failed (${er.file ? `${er.file}: ` : ''}line ${er.line}): ${er.message}`,
              'error',
              er.line,
              er.file
            )
          );
          return;
        }
        storeCachedBuild({
          key: cKey,
          mode: 'c',
          romBytes: result.romBytes,
          codeSize: result.codeSize,
          romSize: result.romSize,
          dataSize: result.dataSize,
          fileCount: result.fileCount,
          toolchainLabel: result.toolchainLabel,
          profileLabel: result.profileLabel,
          prunedCrt0Count: result.prunedCrt0Count,
          prunedUserCount: result.prunedUserCount,
          warnings: result.warnings,
        });
        triggerDownload(
          `${slug}.rom`,
          new Blob([new Uint8Array(result.romBytes)], { type: 'application/octet-stream' }),
          'application/octet-stream'
        );
        showToast(`Exported ${result.romSize / 1024}KB ${slug}.rom`);
      } catch (err) {
        pushLog(
          `ROM build failed: ${err instanceof Error ? err.message : String(err)}`,
          'error'
        );
        showToast('ROM export failed');
      } finally {
        compilingRef.current = false;
        setIsCompiling(false);
      }
      return;
    }

    const asmKey = buildAsmKey(code);
    const cachedAsm = getCachedBuild(asmKey);
    if (cachedAsm) {
      triggerDownload(
        `${slug}.rom`,
        new Blob([new Uint8Array(cachedAsm.romBytes)], { type: 'application/octet-stream' }),
        'application/octet-stream'
      );
      showToast(`Exported ${cachedAsm.romSize / 1024}KB ${slug}.rom (cached)`);
      return;
    }
    if (compilingRef.current) return;
    compilingRef.current = true;
    setIsCompiling(true);
    try {
      const result = await assemblePasmoInWorker(code);
      if (!result.ok) {
        setErrorLoc(result.errors[0] ? { line: result.errors[0].line } : null);
        pushLog(`ROM build failed: ${result.errors[0]?.message}`, 'error', result.errors[0]?.line);
        showToast('ROM export failed');
        return;
      }
      storeCachedBuild({
        key: asmKey,
        mode: 'asm',
        romBytes: result.romBytes,
        codeSize: result.bytes.length,
        romSize: result.romBytes.length,
        dataSize: 0,
        fileCount: 1,
        warnings: [],
      });
      triggerDownload(
        `${slug}.rom`,
        new Blob([new Uint8Array(result.romBytes)], { type: 'application/octet-stream' }),
        'application/octet-stream'
      );
      showToast(`Exported 16KB ${slug}.rom`);
    } catch (err) {
      pushLog(
        `ROM build failed: ${err instanceof Error ? err.message : String(err)}`,
        'error'
      );
      showToast('ROM export failed');
    } finally {
      compilingRef.current = false;
      setIsCompiling(false);
    }
  }, [
    code,
    getCachedBuild,
    mode,
    projectFiles,
    pushLog,
    settings.sdccProfileId,
    settings.sdccToolchainId,
    showToast,
    storeCachedBuild,
    title,
  ]);

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files ?? []);
    if (fileList.length === 0) return;

    if (fileList.length === 1 && /\.(rom|mx1|mx2|dsk|cas|zip|wst)$/i.test(fileList[0].name)) {
      handleLoadMediaFile(fileList[0]);
      e.target.value = '';
      return;
    }

    const cFiles = fileList.filter((f) => /\.(c|h)$/i.test(f.name));
    if (cFiles.length > 0) {
      Promise.all(
        cFiles.map(
          (f) =>
            new Promise<ProjectFile>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => {
                const name = normalizeProjectPath(f.name) || f.name;
                resolve({ name, content: String(reader.result ?? '') });
              };
              reader.onerror = () => reject(reader.error);
              reader.readAsText(f);
            })
        )
      )
        .then((imported) => {
          if (mode === 'c') {
            setProjectFiles((prev) => {
              const map = new Map(prev.map((p) => [p.name, p]));
              for (const item of imported) {
                map.set(item.name, item);
              }
              return Array.from(map.values());
            });
            setActiveFile(imported[0].name);
            setCode(imported[0].content);
            setIsDirty(true);
            showToast(
              imported.length === 1
                ? `Added ${imported[0].name}`
                : `Imported ${imported.length} C files`
            );
          } else {
            const firstActive = pickDefaultActiveFile(imported);
            setMode('c');
            setProjectFiles(imported);
            setActiveFile(firstActive);
            setCode(imported.find((f) => f.name === firstActive)?.content ?? imported[0].content);
            setTitle(imported[0].name.replace(/\.[^.]+$/, ''));
            setIsDirty(false);
            showToast(
              imported.length === 1
                ? `Imported ${imported[0].name}`
                : `Created C project with ${imported.length} files`
            );
          }
          setErrorLoc(null);
          setActiveTab('editor');
        })
        .catch(() => showToast('Failed to read imported file'));
      e.target.value = '';
      return;
    }

    const file = fileList[0];
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      const isAsm = /\.(asm|z80|s)$/i.test(file.name);
      setMode(isAsm ? 'asm' : 'basic');
      setCode(text);
      setTitle(file.name.replace(/\.[^.]+$/, ''));
      setErrorLoc(null);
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
    const machineRank: Record<MsxMachine, number> = {
      MSX1: 0,
      MSX2: 1,
      MSX2P: 2,
      MSXTR: 3,
    };
    const machineLabel: Record<MsxMachine, string> = {
      MSX1: 'MSX1',
      MSX2: 'MSX2',
      MSX2P: 'MSX2+',
      MSXTR: 'turbo R',
    };
    const targetMachine = example.machine;
    const needsMachineSwitch = Boolean(
      targetMachine && machineRank[settings.machine] < machineRank[targetMachine]
    );

    if (needsMachineSwitch && targetMachine) {
      setWmsxReady(false);
      setSettings((prev) => ({ ...prev, machine: targetMachine }));
      pushLog(`Switching WebMSX to ${machineLabel[targetMachine]} for "${example.title}"`, 'system');
      showToast(`Switching WebMSX to ${machineLabel[targetMachine]}`);
    }

    setTitle(example.title);
    setMode(example.mode);
    setIsAddingFile(false);
    setNewFileName('');
    setRenamingFile(null);
    setRenameDraft('');
    setErrorLoc(null);
    setIsDirty(false);
    setActiveTab('editor');
    if (example.mode === 'c') {
      const files =
        example.files && example.files.length > 0
          ? example.files.map((f) => ({ ...f }))
          : [{ name: 'main.c', content: example.code }];
      const nextActive = pickDefaultActiveFile(files);
      const nextCode = files.find((f) => f.name === nextActive)?.content ?? files[0].content;
      setProjectFiles(files);
      setActiveFile(nextActive);
      setCode(nextCode);
      if (autoRun) {
        if (needsMachineSwitch) {
          pendingRunRef.current = { code: nextCode, mode: example.mode, files };
          setLayout((prev) => (prev.minimized ? { ...prev, minimized: false } : prev));
        } else {
          window.setTimeout(() => executeRun(nextCode, example.mode, files), 40);
        }
      }
    } else {
      setCode(example.code);
      if (autoRun) {
        if (needsMachineSwitch) {
          pendingRunRef.current = { code: example.code, mode: example.mode };
          setLayout((prev) => (prev.minimized ? { ...prev, minimized: false } : prev));
        } else {
          window.setTimeout(() => executeRun(example.code, example.mode), 40);
        }
      }
    }
  };

  const handleOpenSavedPen = (pen: SavedPen) => {
    setTitle(pen.title);
    setMode(pen.mode);
    setIsAddingFile(false);
    setNewFileName('');
    setRenamingFile(null);
    setRenameDraft('');
    setErrorLoc(null);
    setIsDirty(false);
    setActiveTab('editor');
    if (pen.mode === 'c') {
      const files =
        pen.files && pen.files.length > 0
          ? pen.files.map((f) => ({ ...f }))
          : [{ name: 'main.c', content: pen.code }];
      const nextActive = pickDefaultActiveFile(files);
      setProjectFiles(files);
      setActiveFile(nextActive);
      setCode(files.find((f) => f.name === nextActive)?.content ?? files[0].content);
    } else {
      setCode(pen.code);
    }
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
    if (snippetMode === 'c') {
      if (mode !== 'c') {
        const starter = getStarterTemplate('c');
        const nextCode = `${starter.code}\n${snippet}`;
        setMode('c');
        setProjectFiles([{ name: 'main.c', content: nextCode }]);
        setActiveFile('main.c');
        setCode(nextCode);
      } else {
        const nextCode = code.trim() ? `${code.trimEnd()}\n${snippet}` : snippet;
        setCode(nextCode);
        setProjectFiles((prev) =>
          prev.map((f) => (f.name === activeFile ? { ...f, content: nextCode } : f))
        );
      }
    } else {
      setMode(snippetMode);
      setCode((prev) => (prev.trim() ? `${prev.trimEnd()}\n${snippet}` : snippet));
    }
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

  const handleJumpToLine = (lineNum: number, file?: string) => {
    setActiveTab('editor');
    if (file && mode === 'c') {
      const target = projectFiles.find((f) => f.name === file);
      if (target && target.name !== activeFile) {
        setActiveFile(target.name);
        setCode(target.content);
        requestAnimationFrame(() =>
          requestAnimationFrame(() => editorRef.current?.jumpToLine(lineNum))
        );
        return;
      }
    }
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
    <div className={`flex h-screen w-screen flex-col overflow-hidden bg-[#0B0D11] text-[#E6E9F0] theme-${settings.theme}`}>
      <input
        ref={fileInputRef}
        type="file"
        multiple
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
          ).map(([tab, label]) => {
            const isTabDisabled = isCompiling && (tab === 'examples' || tab === 'saved');
            return (
              <button
                key={tab}
                type="button"
                disabled={isTabDisabled}
                onClick={() => setActiveTab(tab)}
                title={isTabDisabled ? 'Unavailable while compiling' : undefined}
                className={`border-b-2 py-4 whitespace-nowrap shrink-0 transition-colors ${
                  activeTab === tab
                    ? 'border-[#E5A034] text-[#E6E9F0]'
                    : 'border-transparent text-[#8B95A8] hover:text-[#E6E9F0]'
                } disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:text-[#8B95A8]`}
              >
                {label}
              </button>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <div ref={themeMenuRef} className="relative">
            <button
              ref={themeButtonRef}
              type="button"
              onClick={() => {
                const rect = themeButtonRef.current?.getBoundingClientRect();
                if (rect) {
                  setThemeMenuPosition({
                    top: rect.bottom + 6,
                    right: Math.max(8, window.innerWidth - rect.right),
                  });
                }
                setThemeMenuOpen((o) => !o);
              }}
              aria-label="Theme"
              aria-haspopup="listbox"
              aria-expanded={themeMenuOpen}
              title="Theme"
              className="flex h-8 items-center gap-1.5 rounded-md border border-[#242936] bg-[#141822] px-2.5 text-xs font-medium text-[#CBD3E1] whitespace-nowrap outline-none transition-colors hover:bg-[#1C2230]"
            >
              <span>
                {THEME_OPTIONS.find((opt) => opt.value === settings.theme)?.label ?? 'Dark'}
              </span>
              <ChevronDown className="h-3 w-3 text-[#6E7A91]" />
            </button>
            {themeMenuOpen &&
              createPortal(
                <div
                  ref={themeDropdownRef}
                  role="listbox"
                  aria-label="Select theme"
                  style={{
                    top: themeMenuPosition.top,
                    right: themeMenuPosition.right,
                  }}
                  className={`export-menu theme-${settings.theme} fixed z-[90] w-44 rounded-md border border-[#242936] bg-[#141822] py-1 shadow-xl`}
                >
                  {THEME_OPTIONS.map((opt) => {
                    const selected = opt.value === settings.theme;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => {
                          setSettings((prev) => ({ ...prev, theme: opt.value }));
                          setThemeMenuOpen(false);
                        }}
                        className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs transition-colors ${
                          selected ? 'export-menu-item-active font-medium' : ''
                        }`}
                      >
                        <Check
                          className={`h-3.5 w-3.5 shrink-0 ${
                            selected ? 'export-menu-check' : 'text-transparent'
                          }`}
                        />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>,
                document.body
              )}
          </div>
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
        <div className="workspace-toolbar flex h-11 shrink-0 items-center justify-between gap-3 border-b border-[#1F2430] bg-[#10131A] px-4">
          <div className="flex min-w-0 items-center gap-3">
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setIsDirty(true);
              }}
              aria-label="Program title"
              className="workspace-title-input w-40 min-w-0 truncate rounded bg-transparent px-1.5 py-1 text-sm font-medium text-[#E6E9F0] outline-none transition-colors hover:bg-[#191E2A] focus:bg-[#191E2A] sm:w-52"
            />
            <div className="workspace-mode-switcher flex items-center rounded-md border border-[#242936] bg-[#0B0D11] p-0.5">
              <button
                onClick={() => handleRequestModeChange('basic')}
                className={`workspace-mode-btn rounded px-2.5 py-0.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  mode === 'basic' ? 'workspace-mode-btn-active bg-[#1D222E] text-[#E6E9F0]' : 'text-[#6E7A91] hover:text-[#CBD3E1]'
                }`}
              >
                MSX BASIC
              </button>
              <button
                onClick={() => handleRequestModeChange('asm')}
                className={`workspace-mode-btn rounded px-2.5 py-0.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  mode === 'asm' ? 'workspace-mode-btn-active bg-[#1D222E] text-[#E6E9F0]' : 'text-[#6E7A91] hover:text-[#CBD3E1]'
                }`}
              >
                Z80 ASM
              </button>
              <button
                onClick={() => handleRequestModeChange('c')}
                className={`workspace-mode-btn rounded px-2.5 py-0.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  mode === 'c' ? 'workspace-mode-btn-active bg-[#1D222E] text-[#E6E9F0]' : 'text-[#6E7A91] hover:text-[#CBD3E1]'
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
                className="workspace-action-btn hidden items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-[#8B95A8] whitespace-nowrap transition-colors hover:bg-[#1A1F2B] hover:text-[#E6E9F0] md:flex"
                title="Renumber BASIC lines (10, 20, 30...)"
              >
                <ListOrdered className="h-3.5 w-3.5" />
                Renumber
              </button>
            )}
            {mode === 'c' && (() => {
              const activeProfile = getBuildProfile(settings.sdccProfileId);
              const activeToolchain =
                sdccToolchains.find((t) => t.id === settings.sdccToolchainId) ??
                sdccToolchains[0] ??
                FALLBACK_TOOLCHAIN_MANIFEST;
              return (
                <div ref={profileMenuRef} className="relative">
                  <button
                    onClick={() => setProfileOpen((o) => !o)}
                    className="workspace-pill-btn flex items-center gap-1.5 rounded-md border border-[#242936] bg-[#141822] px-2.5 py-1 text-xs font-medium text-[#CBD3E1] whitespace-nowrap transition-colors hover:bg-[#1C2230]"
                    title={`SDCC compiler profile: ${activeToolchain.label} · ${activeProfile.label}`}
                  >
                    <SlidersHorizontal className="workspace-profile-icon h-3.5 w-3.5 text-[#E5A034]" />
                    <span className="hidden md:inline">{activeProfile.shortLabel}</span>
                    <ChevronDown className="workspace-chevron h-3 w-3 text-[#6E7A91]" />
                  </button>
                  {profileOpen && (
                    <div className="workspace-profile-menu absolute right-0 z-30 mt-1.5 w-72 rounded-md border border-[#242936] bg-[#141822] py-1.5 shadow-xl">
                      <div className="workspace-profile-heading px-3 pb-1 text-[10px] font-semibold tracking-wider text-[#6E7A91] uppercase">
                        Build Profile
                      </div>
                      {SDCC_BUILD_PROFILES.map((profile) => {
                        const selected = profile.id === activeProfile.id;
                        return (
                          <button
                            key={profile.id}
                            onClick={() => {
                              setSettings((prev) => ({ ...prev, sdccProfileId: profile.id }));
                              setProfileOpen(false);
                              showToast(`SDCC profile: ${profile.label}`);
                            }}
                            className={`workspace-profile-item flex w-full items-start gap-2 px-3 py-1.5 text-left transition-colors ${
                              selected
                                ? 'workspace-profile-item-selected bg-[#1D222E] text-[#E6E9F0]'
                                : 'text-[#CBD3E1] hover:bg-[#1A2030]'
                            }`}
                          >
                            <Check
                              className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                                selected ? 'workspace-profile-check text-[#E5A034]' : 'text-transparent'
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-medium">{profile.label}</div>
                              <div className="workspace-profile-meta font-mono text-[10px] text-[#6E7A91]">
                                {formatProfileSummary(profile, activeToolchain)}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                      <div className="workspace-profile-divider my-1.5 border-t border-[#242936]" />
                      <div className="workspace-profile-heading px-3 pb-1 text-[10px] font-semibold tracking-wider text-[#6E7A91] uppercase">
                        Toolchain
                      </div>
                      {sdccToolchains.length > 1 ? (
                        sdccToolchains.map((tc) => {
                          const selected = tc.id === activeToolchain.id;
                          return (
                            <button
                              key={tc.id}
                              onClick={() => {
                                setSettings((prev) => ({ ...prev, sdccToolchainId: tc.id }));
                                setProfileOpen(false);
                                showToast(`Switched to ${tc.label}`);
                              }}
                              className={`workspace-profile-item flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs transition-colors ${
                                selected
                                  ? 'workspace-profile-item-selected bg-[#1D222E] text-[#E6E9F0]'
                                  : 'text-[#CBD3E1] hover:bg-[#1A2030]'
                              }`}
                            >
                              <Check
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  selected ? 'workspace-profile-check text-[#E5A034]' : 'text-transparent'
                                }`}
                              />
                              <span className="font-medium">{tc.label}</span>
                              <span className="workspace-profile-meta ml-auto font-mono text-[10px] text-[#6E7A91]">
                                __sdcccall({tc.sdccCall})
                              </span>
                            </button>
                          );
                        })
                      ) : (
                        <div className="workspace-profile-meta flex items-center justify-between px-3 py-1 text-xs text-[#8B95A8]">
                          <span>{activeToolchain.label}</span>
                          <span className="workspace-profile-meta font-mono text-[10px] text-[#6E7A91]">
                            __sdcccall({activeToolchain.sdccCall})
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}
            <button
              onClick={handleSave}
              className="workspace-action-btn relative flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-[#8B95A8] whitespace-nowrap transition-colors hover:bg-[#1A1F2B] hover:text-[#E6E9F0]"
              title="Save pen locally (Ctrl+S)"
            >
              <Save className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Save</span>
              {isDirty && (
                <span
                  aria-label="Unsaved changes"
                  className="workspace-dirty-dot h-1.5 w-1.5 rounded-full bg-[#E5A034]"
                />
              )}
            </button>
            <button
              onClick={handleShare}
              className="workspace-action-btn flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-[#8B95A8] whitespace-nowrap transition-colors hover:bg-[#1A1F2B] hover:text-[#E6E9F0]"
              title="Copy shareable link"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Share</span>
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="workspace-action-btn hidden items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-[#8B95A8] whitespace-nowrap transition-colors hover:bg-[#1A1F2B] hover:text-[#E6E9F0] lg:flex"
              title="Import .bas, .asm, multiple .c/.h, .rom, .dsk, or .cas files"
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
              className="workspace-action-btn hidden items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-[#8B95A8] whitespace-nowrap transition-colors hover:bg-[#1A1F2B] hover:text-[#E6E9F0] xl:flex"
              title="Reset WebMSX layout to default split view"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Layout
            </button>

            <div ref={exportMenuRef} className="relative">
              <button
                ref={exportButtonRef}
                onClick={() => {
                  const rect = exportButtonRef.current?.getBoundingClientRect();
                  if (rect) {
                    setExportMenuPosition({
                      top: rect.bottom + 6,
                      right: Math.max(8, window.innerWidth - rect.right),
                    });
                  }
                  setExportOpen((o) => !o);
                }}
                className="workspace-pill-btn flex items-center gap-1 rounded-md border border-[#242936] bg-[#141822] px-2.5 py-1 text-xs font-medium text-[#CBD3E1] whitespace-nowrap transition-colors hover:bg-[#1C2230]"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Export</span>
                <ChevronDown className="workspace-chevron h-3 w-3 text-[#6E7A91]" />
              </button>
              {exportOpen &&
                createPortal(
                  <div
                    ref={exportDropdownRef}
                    style={{
                      top: exportMenuPosition.top,
                      right: exportMenuPosition.right,
                    }}
                    className={`export-menu theme-${settings.theme} fixed z-[90] w-52 rounded-md border border-[#242936] bg-[#141822] py-1 shadow-xl`}
                  >
                  <button
                    onClick={handleExportSource}
                    className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-xs text-[#CBD3E1] hover:bg-[#1E2433]"
                  >
                    <span className="truncate">
                      {mode === 'c' ? 'Current file' : 'Source file'}
                    </span>
                    <span className="shrink-0 font-mono text-[#6E7A91]">
                      {mode === 'c'
                        ? getFileDisplayBase(activeFile)
                        : `.${mode === 'asm' ? 'asm' : 'bas'}`}
                    </span>
                  </button>
                  {mode === 'c' && (
                    <button
                      onClick={handleExportZip}
                      className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-xs text-[#CBD3E1] hover:bg-[#1E2433]"
                    >
                      <span>Project archive</span>
                      <span className="font-mono text-[#6E7A91]">.zip</span>
                    </button>
                  )}
                  {(mode === 'asm' || mode === 'c') && (
                    <button
                      onClick={handleExportRom}
                      disabled={isCompiling}
                      className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-xs text-[#CBD3E1] hover:bg-[#1E2433] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <span>MSX Cartridge</span>
                      <span className="font-mono text-[#6E7A91]">.rom</span>
                    </button>
                  )}
                  </div>,
                  document.body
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
            {/* Multi-file Tab Bar (C / SDCC projects) */}
            {mode === 'c' && (
              <div className="solarized-filter flex h-9 shrink-0 items-stretch border-b border-[#1F2430] bg-[#0E1117]">
                <div className="flex min-w-0 flex-1 items-stretch overflow-x-auto">
                  {projectFiles.map((file) => {
                    const isActive = file.name === activeFile;
                    const isHeader = isHeaderFile(file.name);
                    const hasError = errorLoc?.file === file.name;
                    const isRenaming = renamingFile === file.name;
                    return (
                      <div
                        key={file.name}
                        className={`group flex shrink-0 items-center border-r border-[#1F2430] px-2.5 text-xs transition-colors ${
                          isActive
                            ? 'border-b-2 border-b-[#E5A034] bg-[#141822] text-[#E6E9F0]'
                            : 'border-b-2 border-b-transparent text-[#7C879C] hover:bg-[#12161E] hover:text-[#CBD3E1]'
                        }`}
                      >
                        {isRenaming ? (
                          <input
                            ref={renameInputRef}
                            type="text"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onBlur={() => {
                              if (skipRenameBlurRef.current) {
                                skipRenameBlurRef.current = false;
                                return;
                              }
                              handleCommitRename(file.name);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleCommitRename(file.name);
                              if (e.key === 'Escape') {
                                e.stopPropagation();
                                skipRenameBlurRef.current = true;
                                setRenamingFile(null);
                                setRenameDraft('');
                              }
                            }}
                            aria-label="Rename file"
                            className="w-28 rounded bg-[#0B0D11] px-1 py-0.5 font-mono text-[11px] text-[#E6E9F0] outline-none ring-1 ring-[#E5A034]/60"
                          />
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => handleSelectProjectFile(file.name)}
                              onDoubleClick={() => {
                                setRenamingFile(file.name);
                                setRenameDraft(file.name);
                              }}
                              title={`${file.name} (double-click to rename)`}
                              className="flex items-center gap-1.5 py-1 font-mono text-[11px] whitespace-nowrap"
                            >
                              <FileCode2
                                className={`h-3 w-3 shrink-0 ${
                                  hasError
                                    ? 'text-[#F87171]'
                                    : isHeader
                                    ? 'text-[#7DD3FC]'
                                    : 'text-[#E5A034]'
                                }`}
                              />
                              <span className={hasError ? 'text-[#FCA5A5]' : undefined}>
                                {file.name}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingFile(file.name);
                                setRenameDraft(file.name);
                              }}
                              title={`Rename ${file.name}`}
                              aria-label={`Rename ${file.name}`}
                              className="ml-1.5 hidden rounded p-0.5 text-[#566074] hover:bg-[#232A38] hover:text-[#CBD3E1] group-hover:inline-flex"
                            >
                              <Pencil className="h-2.5 w-2.5" />
                            </button>
                            {projectFiles.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRequestDeleteFile(file.name)}
                                title={`Remove ${file.name}`}
                                aria-label={`Remove ${file.name}`}
                                className="ml-0.5 rounded p-0.5 text-[#566074] opacity-70 hover:bg-[#232A38] hover:text-[#F87171] group-hover:opacity-100"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })}

                  {isAddingFile && (
                    <div className="flex shrink-0 items-center border-r border-[#1F2430] bg-[#141822] px-2">
                      <input
                        ref={newFileInputRef}
                        type="text"
                        value={newFileName}
                        placeholder="player.h or src/game.c"
                        onChange={(e) => setNewFileName(e.target.value)}
                        onBlur={() => {
                          if (skipNewFileBlurRef.current) {
                            skipNewFileBlurRef.current = false;
                            return;
                          }
                          handleCreateProjectFile();
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleCreateProjectFile();
                          if (e.key === 'Escape') {
                            e.stopPropagation();
                            skipNewFileBlurRef.current = true;
                            setIsAddingFile(false);
                            setNewFileName('');
                          }
                        }}
                        aria-label="New C file path"
                        className="w-36 rounded bg-[#0B0D11] px-1.5 py-0.5 font-mono text-[11px] text-[#E6E9F0] placeholder-[#4B5568] outline-none ring-1 ring-[#E5A034]/60"
                      />
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsAddingFile(true);
                    setNewFileName('');
                  }}
                  title="Add .c or .h file to project"
                  aria-label="Add C project file"
                  className="flex shrink-0 items-center gap-1 border-l border-[#1F2430] px-2.5 text-[11px] font-medium text-[#8B95A8] transition-colors hover:bg-[#171C27] hover:text-[#E5A034]"
                >
                  <FilePlus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Add file</span>
                </button>
              </div>
            )}

            <div className="status-bar flex h-9 shrink-0 items-center justify-between border-b border-[#1F2430] bg-[#10131A] px-4 text-xs text-[#6E7A91]">
              <div className="status-values flex items-center gap-2 font-mono tabular-nums">
                <span>Ln {cursorPos.line}, Col {cursorPos.col}</span>
                <span aria-hidden="true" className="status-separator text-[#363D4E]">·</span>
                <span>{code.split('\n').length} lines</span>
                <span aria-hidden="true" className="status-separator text-[#363D4E]">·</span>
                <span>{code.length} bytes</span>
                {mode === 'c' && projectFiles.length > 1 && (
                  <>
                    <span aria-hidden="true" className="status-separator text-[#363D4E]">·</span>
                    <span>{projectFiles.length} files</span>
                  </>
                )}
              </div>
              <span className="status-hint hidden truncate text-[#566074] sm:inline">
                Ctrl+Space complete · Ctrl+F find · Drag WebMSX header to move
              </span>
            </div>
            <div className="min-h-0 flex-1">
              <CodeEditor
                ref={editorRef}
                code={code}
                mode={mode}
                theme={settings.theme}
                errorLine={
                  errorLoc && (mode !== 'c' || !errorLoc.file || errorLoc.file === activeFile)
                    ? errorLoc.line
                    : null
                }
                onChange={(next) => {
                  setCode(next);
                  if (mode === 'c') {
                    setProjectFiles((prev) =>
                      prev.map((f) => (f.name === activeFile ? { ...f, content: next } : f))
                    );
                  }
                  setIsDirty(true);
                  if (errorLoc !== null) setErrorLoc(null);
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
                className={`workspace-split-handle order-2 shrink-0 bg-[#1F2430] transition-colors hover:bg-[#E5A034]/60 ${
                  isDockedHorizontal ? 'w-1 cursor-col-resize' : 'h-1 cursor-row-resize'
                }`}
              />
              {/* Placeholder reserving exact space for the fixed persistent WebMSX window */}
              <div
                style={spacerStyle}
                className={`workspace-emulator-spacer ${spacerOrderClass} shrink-0 bg-[#050608]`}
                aria-hidden="true"
              />
            </>
          )}
        </div>
      </main>

      {/* Single Persistent WebMSX 6.0 Instance (never unmounts when dragged, docked, minimized, fullscreen, or switching tabs!) */}
      <div
        style={emulatorContainerStyle}
        className={`webmsx-emulator-container ${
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

      {/* Remove File Confirmation Modal */}
      {pendingDeleteFile && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]"
          onClick={() => setPendingDeleteFile(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-file-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-lg border border-[#242936] bg-[#10131A] p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="delete-file-title" className="font-display text-base font-semibold text-[#E6E9F0]">
                  Remove file from project?
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[#8B95A8]">
                  Delete <span className="font-mono text-[#E6E9F0]">{pendingDeleteFile}</span> from this C project? This cannot be undone unless you have a saved copy.
                </p>
              </div>
              <button
                onClick={() => setPendingDeleteFile(null)}
                className="rounded p-1 text-[#6E7A91] transition-colors hover:bg-[#191E2A] hover:text-[#E6E9F0]"
                aria-label="Cancel file removal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                onClick={() => setPendingDeleteFile(null)}
                className="rounded-md border border-[#242936] px-3.5 py-1.5 text-xs font-medium text-[#8B95A8] transition-colors hover:bg-[#191E2A] hover:text-[#E6E9F0]"
              >
                Cancel
              </button>
              <button
                onClick={() => confirmDeleteFile(pendingDeleteFile)}
                className="rounded-md bg-[#DC2626] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#EF4444]"
              >
                Remove File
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
