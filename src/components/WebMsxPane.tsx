import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  FolderOpen,
  GripHorizontal,
  Maximize2,
  Minimize2,
  Minus,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Terminal,
  Trash2,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ConsoleEntry,
  DockPosition,
  EmulatorSettings,
  MsxMachine,
} from '../types/msx';

interface WmsxBridge {
  isReady: () => boolean;
  getMachine: () => string;
  savePreferences?: () => void;
  focus: () => void;
  typeText: (text: string) => boolean;
  runBasic: (source: string, clearFirst?: boolean) => boolean;
  loadRom: (bytes: Uint8Array, filename: string) => boolean;
  loadMedia: (bytes: Uint8Array, filename: string) => boolean;
  loadAutoexecBasic: (source: string) => boolean;
  reset: () => void;
  togglePause: () => boolean;
  setMuted: (muted: boolean) => boolean;
  setSpeed: (preset: string) => void;
  setControlBar: (visible: boolean) => void;
  triggerResize: () => void;
  getScreenshotDataUrl: () => string | null;
}

export interface WebMsxHandle {
  isReady: () => boolean;
  runBasic: (source: string) => boolean;
  loadRom: (bytes: Uint8Array, filename: string) => boolean;
  loadMedia: (bytes: Uint8Array, filename: string) => boolean;
  loadAutoexecBasic: (source: string) => Promise<boolean>;
  typeText: (text: string) => boolean;
  reset: () => void;
  togglePause: () => boolean;
  getScreenshotDataUrl: () => string | null;
  focus: () => void;
}

interface WebMsxPaneProps {
  settings: EmulatorSettings;
  dock: DockPosition;
  isDraggingOrResizing: boolean;
  consoleEntries: ConsoleEntry[];
  directCmd: string;
  onDirectCmdChange: (v: string) => void;
  onDirectCmdSubmit: () => void;
  onSettingsChange: (patch: Partial<EmulatorSettings>) => void;
  onDockChange: (dock: DockPosition) => void;
  onMinimize: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onStartDrag: (e: React.PointerEvent) => void;
  onStartResize: (e: React.PointerEvent) => void;
  onClearConsole: () => void;
  onJumpToLine: (line: number, file?: string) => void;
  onReady: (machine: MsxMachine) => void;
  onLoadMediaFile: (file: File) => void;
  onScreenshot: () => void;
  onNotify: (msg: string) => void;
}

const MACHINES: Array<{ id: MsxMachine; label: string }> = [
  { id: 'MSX1', label: 'MSX1' },
  { id: 'MSX2', label: 'MSX2' },
  { id: 'MSX2P', label: 'MSX2+' },
  { id: 'MSXTR', label: 'turbo R' },
];

export const WebMsxPane = React.forwardRef<WebMsxHandle, WebMsxPaneProps>(
  (
    {
      settings,
      dock,
      isDraggingOrResizing,
      consoleEntries,
      directCmd,
      onDirectCmdChange,
      onDirectCmdSubmit,
      onSettingsChange,
      onDockChange,
      onMinimize,
      isFullscreen,
      onToggleFullscreen,
      onStartDrag,
      onStartResize,
      onClearConsole,
      onJumpToLine,
      onReady,
      onLoadMediaFile,
      onScreenshot,
      onNotify,
    },
    ref
  ) => {
    const iframeRef = useRef<HTMLIFrameElement | null>(null);
    const mediaInputRef = useRef<HTMLInputElement | null>(null);
    const paneRef = useRef<HTMLDivElement | null>(null);
    const logEndRef = useRef<HTMLDivElement | null>(null);

    const [ready, setReady] = useState(false);
    const [paused, setPaused] = useState(false);
    const [consoleOpen, setConsoleOpen] = useState(true);
    const [machineKey, setMachineKey] = useState<MsxMachine>(settings.machine);
    const [sessionKey, setSessionKey] = useState(0);

    const getBridge = (): WmsxBridge | null => {
      try {
        const win = iframeRef.current?.contentWindow as (Window & { MSXLAB_BRIDGE?: WmsxBridge }) | null;
        return win?.MSXLAB_BRIDGE ?? null;
      } catch {
        return null;
      }
    };

    useImperativeHandle(ref, () => ({
      isReady: () => Boolean(getBridge()?.isReady()),
      runBasic: (source: string) => {
        const b = getBridge();
        if (!b || !b.isReady()) return false;
        setPaused(false);
        const ok = b.runBasic(source, true);
        if (ok) b.focus();
        return ok;
      },
      loadRom: (bytes: Uint8Array, filename: string) => {
        const b = getBridge();
        if (!b || !b.isReady()) return false;
        setPaused(false);
        const ok = b.loadRom(bytes, filename);
        if (ok) b.focus();
        return ok;
      },
      loadMedia: (bytes: Uint8Array, filename: string) => {
        const b = getBridge();
        if (!b || !b.isReady()) return false;
        setPaused(false);
        const ok = b.loadMedia(bytes, filename);
        if (ok) b.focus();
        return ok;
      },
      loadAutoexecBasic: async (source: string) => {
        setPaused(false);
        setReady(false);
        setSessionKey((key) => key + 1);
        const deadline = performance.now() + 10000;
        while (performance.now() < deadline) {
          await new Promise((resolve) => window.setTimeout(resolve, 50));
          const b = getBridge();
          if (b?.isReady()) {
            const ok = b.loadAutoexecBasic(source);
            if (ok) b.focus();
            return ok;
          }
        }
        return false;
      },
      typeText: (text: string) => {
        const b = getBridge();
        if (!b || !b.isReady()) return false;
        return b.typeText(text);
      },
      reset: () => {
        setPaused(false);
        getBridge()?.reset();
      },
      togglePause: () => {
        const b = getBridge();
        if (!b) return false;
        const p = b.togglePause();
        setPaused(p);
        return p;
      },
      getScreenshotDataUrl: () => getBridge()?.getScreenshotDataUrl() ?? null,
      focus: () => getBridge()?.focus(),
    }));

    // Listen for WebMSX boot ready signal
    useEffect(() => {
      const onMsg = (e: MessageEvent) => {
        if (e.data && e.data.type === 'wmsx-ready') {
          setReady(true);
          const b = getBridge();
          b?.setMuted(!settings.soundEnabled);
          b?.setControlBar(settings.showWmsxBar);
          b?.setSpeed(settings.speed);
          onReady(e.data.machine || settings.machine);
        }
      };
      window.addEventListener('message', onMsg);
      return () => window.removeEventListener('message', onMsg);
    }, [onReady, settings.machine, settings.showWmsxBar, settings.soundEnabled, settings.speed]);

    // Sync audio mute, control bar, and speed live without reloading WebMSX
    useEffect(() => {
      if (!ready) return;
      getBridge()?.setMuted(!settings.soundEnabled);
    }, [ready, settings.soundEnabled]);

    useEffect(() => {
      if (!ready) return;
      getBridge()?.setControlBar(settings.showWmsxBar);
    }, [ready, settings.showWmsxBar]);

    useEffect(() => {
      const body = iframeRef.current?.contentDocument?.body;
      if (!body) return;
      body.classList.toggle(
        'msxlab-themed-canvas',
        (settings.theme === 'bright' ||
          settings.theme === 'solarized' ||
          settings.theme === 'solarized-dark' ||
          settings.theme === 'gnome') &&
        !settings.showWmsxBar
      );
    }, [ready, settings.theme, settings.showWmsxBar]);

    useEffect(() => {
      if (!ready) return;
      getBridge()?.setSpeed(settings.speed);
    }, [ready, settings.speed]);

    // Reload iframe only when the user intentionally changes hardware generation (MSX1/2/2+/turbo R)
    useEffect(() => {
      if (settings.machine !== machineKey) {
        getBridge()?.savePreferences?.();
        setReady(false);
        setPaused(false);
        setMachineKey(settings.machine);
      }
    }, [settings.machine, machineKey]);

    useEffect(() => {
      if (consoleOpen) {
        logEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      }
    }, [consoleEntries.length, consoleOpen]);

    useEffect(() => {
      if (!ready) return;
      getBridge()?.triggerResize();
    }, [ready, isFullscreen, dock]);

    const toggleFullscreen = () => {
      onToggleFullscreen();
    };

    const iframeSrc = `${import.meta.env.BASE_URL}webmsx/frame.html?session=${sessionKey}&machine=${encodeURIComponent(
      machineKey
    )}&muted=${settings.soundEnabled ? '0' : '1'}&bar=${settings.showWmsxBar ? '1' : '0'}`;

    const isFloating = dock === 'floating';

    return (
      <div
        ref={paneRef}
        className={`webmsx-frame flex h-full w-full flex-col overflow-hidden ${
          settings.theme === 'bright'
            ? 'bg-[#F1F3F6]'
            : settings.theme === 'solarized'
            ? 'bg-[#FDF6E3]'
            : settings.theme === 'solarized-dark'
            ? 'bg-[#002B36]'
            : settings.theme === 'gnome'
            ? 'bg-[#F6F5F4]'
            : 'bg-[#08090D]'
        } ${
          isFloating && !isFullscreen
            ? 'rounded-lg border border-[#2F374A] shadow-[0_24px_60px_rgba(0,0,0,0.68)]'
            : ''
        }`}
      >
        <input
          ref={mediaInputRef}
          type="file"
          accept=".rom,.mx1,.mx2,.dsk,.cas,.zip,.bin,.wst"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onLoadMediaFile(f);
            e.target.value = '';
          }}
          className="hidden"
        />

        {/* Draggable Header / Window Title Bar */}
        <div
          onPointerDown={isFullscreen ? undefined : onStartDrag}
          title={isFullscreen ? 'Press Esc or click minimize icon to exit fullscreen' : 'Drag to move or snap WebMSX to any edge'}
          className={`webmsx-titlebar flex h-10 shrink-0 select-none items-center justify-between gap-2 border-b border-[#1F2430] bg-[#10131A] px-2.5 ${
            isFullscreen ? '' : 'cursor-grab active:cursor-grabbing'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2">
            <GripHorizontal className="webmsx-muted h-3.5 w-3.5 shrink-0 text-[#566074]" />
            <span className="webmsx-title truncate text-xs font-medium text-[#E6E9F0]">
              WebMSX
            </span>
            <span aria-hidden="true" className="webmsx-sep text-[#363D4E]">·</span>
            <select
              value={settings.machine}
              onPointerDown={(e) => e.stopPropagation()}
              onChange={(e) => onSettingsChange({ machine: e.target.value as MsxMachine })}
              aria-label="Select MSX hardware model"
              className="webmsx-select cursor-pointer rounded border border-[#242936] bg-[#0B0D11] px-1.5 py-0.5 font-mono text-[11px] text-[#CBD3E1] outline-none hover:border-[#3A4358]"
            >
              {MACHINES.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
            <span
              className={`hidden text-[11px] sm:inline ${
                ready ? 'webmsx-status-ready text-emerald-400' : 'webmsx-status-booting text-[#E5A034]'
              }`}
            >
              {ready ? (paused ? 'Paused' : 'Ready') : 'Booting…'}
            </span>
          </div>

          {/* Rearrange / Dock Position Controls */}
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="webmsx-dock-group flex shrink-0 items-center gap-0.5 rounded-md border border-[#242936] bg-[#0B0D11] p-0.5"
          >
            {(
              [
                ['left', PanelLeft, 'Dock Left'],
                ['right', PanelRight, 'Dock Right'],
                ['top', PanelTop, 'Dock Top'],
                ['bottom', PanelBottom, 'Dock Bottom'],
                ['floating', PictureInPicture2, 'Float Window'],
              ] as Array<[DockPosition, React.ElementType, string]>
            ).map(([pos, Icon, label]) => (
              <button
                key={pos}
                onClick={() => onDockChange(pos)}
                title={label}
                aria-label={label}
                className={`webmsx-btn flex h-6 w-6 items-center justify-center rounded transition-colors ${
                  dock === pos
                    ? 'webmsx-dock-btn-active bg-[#1D222E] text-[#E5A034]'
                    : 'text-[#6E7A91] hover:bg-[#171B24] hover:text-[#CBD3E1]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            ))}
            <button
              onClick={onMinimize}
              title="Minimize WebMSX"
              aria-label="Minimize WebMSX"
              className="webmsx-btn flex h-6 w-6 items-center justify-center rounded text-[#6E7A91] transition-colors hover:bg-[#171B24] hover:text-[#CBD3E1]"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Compact Emulator Controls Bar */}
        <div className="webmsx-controls flex h-9 shrink-0 items-center justify-between gap-2 border-b border-[#1A1F2B] bg-[#0D1017] px-2.5">
          <div className="flex items-center gap-1">
            <button
              onClick={() => mediaInputRef.current?.click()}
              className="webmsx-btn flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[#A5AEC0] whitespace-nowrap transition-colors hover:bg-[#181D28] hover:text-[#E6E9F0]"
              title="Load .rom, .dsk, .cas, .zip, or save state into WebMSX"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Load Media</span>
            </button>

            <button
              onClick={() => {
                setPaused(false);
                getBridge()?.reset();
                onNotify('WebMSX reset');
              }}
              className="webmsx-btn flex h-7 w-7 items-center justify-center rounded text-[#8B95A8] transition-colors hover:bg-[#181D28] hover:text-[#E6E9F0]"
              title="Reset MSX machine"
              aria-label="Reset MSX"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <button
              onClick={() => {
                const p = getBridge()?.togglePause() ?? false;
                setPaused(p);
              }}
              className={`webmsx-btn flex h-7 w-7 items-center justify-center rounded transition-colors hover:bg-[#181D28] ${
                paused ? 'webmsx-btn-active text-[#E5A034]' : 'text-[#8B95A8] hover:text-[#E6E9F0]'
              }`}
              title={paused ? 'Resume emulation' : 'Pause emulation'}
              aria-label={paused ? 'Resume' : 'Pause'}
            >
              {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            </button>

            <button
              onClick={() => onSettingsChange({ soundEnabled: !settings.soundEnabled })}
              className={`webmsx-btn flex h-7 w-7 items-center justify-center rounded transition-colors hover:bg-[#181D28] ${
                settings.soundEnabled ? 'text-[#8B95A8] hover:text-[#E6E9F0]' : 'webmsx-btn-danger text-red-400'
              }`}
              title={settings.soundEnabled ? 'Mute audio' : 'Unmute audio'}
              aria-label={settings.soundEnabled ? 'Mute' : 'Unmute'}
            >
              {settings.soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            </button>
          </div>

          <div className="flex items-center gap-1">
            {/* Speed toggle */}
            <button
              onClick={() => onSettingsChange({ speed: settings.speed === '1x' ? 'max' : '1x' })}
              className={`webmsx-btn rounded px-2 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap transition-colors hover:bg-[#181D28] ${
                settings.speed !== '1x' ? 'webmsx-btn-active text-[#E5A034]' : 'text-[#8B95A8]'
              }`}
              title="Toggle 10x turbo emulation speed"
            >
              {settings.speed === '1x' ? '1x' : 'Turbo'}
            </button>

            <button
              onClick={() => onSettingsChange({ crtScanlines: !settings.crtScanlines })}
              className={`webmsx-btn flex h-7 w-7 items-center justify-center rounded transition-colors hover:bg-[#181D28] ${
                settings.crtScanlines ? 'webmsx-btn-active text-[#E5A034]' : 'text-[#8B95A8] hover:text-[#E6E9F0]'
              }`}
              title="Toggle CRT scanline overlay"
              aria-label="Toggle CRT scanlines"
            >
              <Tv className="h-3.5 w-3.5" />
            </button>

            <button
              onClick={() => onSettingsChange({ showWmsxBar: !settings.showWmsxBar })}
              className={`webmsx-btn flex h-7 w-7 items-center justify-center rounded transition-colors hover:bg-[#181D28] ${
                settings.showWmsxBar ? 'webmsx-btn-active text-[#E5A034]' : 'text-[#8B95A8] hover:text-[#E6E9F0]'
              }`}
              title="Toggle native WebMSX control bar (disks, tapes, save states, settings)"
              aria-label="Toggle WebMSX native bar"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </button>

            <button
              onClick={onScreenshot}
              className="webmsx-btn flex h-7 w-7 items-center justify-center rounded text-[#8B95A8] transition-colors hover:bg-[#181D28] hover:text-[#E6E9F0]"
              title="Save PNG screenshot"
              aria-label="Save screenshot"
            >
              <Camera className="h-3.5 w-3.5" />
            </button>

            <button
              onClick={toggleFullscreen}
              className="webmsx-btn flex h-7 w-7 items-center justify-center rounded text-[#8B95A8] transition-colors hover:bg-[#181D28] hover:text-[#E6E9F0]"
              title="Toggle fullscreen"
              aria-label="Toggle fullscreen"
            >
              {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {/* Live WebMSX 6.0 Display Iframe */}
        <div className="relative min-h-0 flex-1 overflow-hidden bg-[#050608]">
          <iframe
            key={`${machineKey}-${sessionKey}`}
            ref={iframeRef}
            src={iframeSrc}
            title="WebMSX Emulator"
            allow="autoplay; fullscreen; gamepad"
            className={`h-full w-full border-0 bg-[#050608] ${
              isDraggingOrResizing ? 'pointer-events-none' : ''
            }`}
          />

          {/* Subtle loading scrim while BIOS boots */}
          {!ready && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-[#050608]/90 text-xs text-[#8B95A8]">
              <span className="font-mono text-[#E5A034]">Booting WebMSX {machineKey}…</span>
              <span className="mt-1 text-[11px] text-[#566074]">Initializing BIOS, VDP, and PSG audio</span>
            </div>
          )}

          {/* Optional CRT scanlines overlay */}
          {settings.crtScanlines && <div className="msx-scanlines absolute inset-0" />}

          {/* Shield during drag/resize so iframe never swallows pointer events */}
          {isDraggingOrResizing && <div className="absolute inset-0 z-20 cursor-grabbing bg-transparent" />}
        </div>

        {/* Collapsible Console & Direct Command Sender (hidden when floating small or fullscreen) */}
        {!isFloating && !isFullscreen && (
          <div className="webmsx-console flex shrink-0 flex-col border-t border-[#1F2430] bg-[#10131A]">
            <div className="webmsx-console-header flex h-8 items-center justify-between px-3">
              <div className="webmsx-console-title flex items-center gap-2 text-xs text-[#8B95A8]">
                <Terminal className="webmsx-muted h-3.5 w-3.5 text-[#636D82]" />
                <span className="font-medium">Console</span>
                {consoleEntries.length > 0 && (
                  <span className="webmsx-console-muted font-mono text-[11px] tabular-nums text-[#566074]">
                    ({consoleEntries.length})
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1">
                {consoleOpen && consoleEntries.length > 0 && (
                  <button
                    onClick={onClearConsole}
                    className="webmsx-btn flex h-6 w-6 items-center justify-center rounded text-[#6E7A91] hover:bg-[#1A1F2B] hover:text-[#CBD3E1]"
                    title="Clear console"
                    aria-label="Clear console"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
                <button
                  onClick={() => setConsoleOpen((o) => !o)}
                  className="webmsx-btn flex h-6 w-6 items-center justify-center rounded text-[#6E7A91] hover:bg-[#1A1F2B] hover:text-[#CBD3E1]"
                  aria-label={consoleOpen ? 'Collapse console' : 'Expand console'}
                >
                  {consoleOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            {consoleOpen && (
              <div className="webmsx-console-body flex h-32 flex-col border-t border-[#1F2430] bg-[#0B0D11]">
                <div className="flex-1 overflow-y-auto px-3 py-2 font-mono text-[12px] leading-5">
                  {consoleEntries.length === 0 ? (
                    <p className="webmsx-console-muted text-[#4E5668]">
                      WebMSX ready. Press Run to type BASIC or load assembled Z80 ROM.
                    </p>
                  ) : (
                    consoleEntries.map((entry) => (
                      <div key={entry.id} className="flex items-baseline gap-2.5">
                        <span className="webmsx-console-muted shrink-0 tabular-nums text-[#454D5E]">
                          {entry.timestamp}
                        </span>
                        {entry.line !== undefined ? (
                          <button
                            onClick={() => onJumpToLine(entry.line!, entry.file)}
                            className="webmsx-console-error text-left text-red-400 underline-offset-2 hover:underline"
                          >
                            {entry.message}
                          </button>
                        ) : (
                          <span
                            className={
                              entry.kind === 'error'
                                ? 'webmsx-console-error text-red-400'
                                : entry.kind === 'system'
                                ? 'webmsx-console-system text-[#8B95A8]'
                                : 'webmsx-console-text text-[#CBD3E1]'
                            }
                          >
                            {entry.message}
                          </span>
                        )}
                      </div>
                    ))
                  )}
                  <div ref={logEndRef} />
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onDirectCmdSubmit();
                  }}
                  className="webmsx-console-form flex shrink-0 items-center gap-2 border-t border-[#1F2430] bg-[#0E1117] px-3 py-1"
                >
                  <input
                    type="text"
                    value={directCmd}
                    onChange={(e) => onDirectCmdChange(e.target.value)}
                    placeholder="Send command to WebMSX (e.g. PRINT 2+2, COLOR 15,2,2, BEEP)"
                    className="webmsx-console-input w-full bg-transparent font-mono text-[12px] text-[#E6E9F0] placeholder-[#4E5668] outline-none"
                  />
                  <button
                    type="submit"
                    className="webmsx-btn shrink-0 rounded px-2 py-0.5 text-[11px] font-medium text-[#8B95A8] hover:bg-[#1D222E] hover:text-[#E6E9F0]"
                  >
                    Send
                  </button>
                </form>
              </div>
            )}
          </div>
        )}

        {/* Resize Corner Handle (Floating Mode) */}
        {isFloating && !isFullscreen && (
          <div
            onPointerDown={onStartResize}
            title="Drag to resize WebMSX window"
            aria-label="Resize floating WebMSX window"
            className="absolute right-0 bottom-0 z-30 flex h-5 w-5 cursor-nwse-resize items-end justify-end p-1 text-[#566074] hover:text-[#E5A034]"
          >
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
              <path d="M9 1L1 9M9 5L5 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </div>
        )}
      </div>
    );
  }
);

WebMsxPane.displayName = 'WebMsxPane';
