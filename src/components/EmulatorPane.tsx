import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Gamepad2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Terminal,
  Trash2,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { MSX_PALETTE } from '../emulator/vdp';
import {
  ConsoleEntry,
  EmulatorSettings,
  InspectorTab,
  PenMode,
  RuntimeStatus,
  SpeedPreset,
  VdpSnapshot,
  Z80Registers,
} from '../types/msx';

interface EmulatorPaneProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  status: RuntimeStatus;
  mode: PenMode;
  settings: EmulatorSettings;
  consoleEntries: ConsoleEntry[];
  vdpSnapshot: VdpSnapshot;
  z80Regs: Z80Registers;
  audioLevels: number[];
  directCmd: string;
  onDirectCmdChange: (v: string) => void;
  onDirectCmdSubmit: () => void;
  onSettingsChange: (patch: Partial<EmulatorSettings>) => void;
  onReset: () => void;
  onTogglePause: () => void;
  onScreenshot: () => void;
  onClearConsole: () => void;
  onJumpToLine: (line: number) => void;
  onVirtualInput: (dir: number | null, trigger: boolean | null) => void;
  onCanvasKeyDown: (e: React.KeyboardEvent) => void;
  onCanvasKeyUp: (e: React.KeyboardEvent) => void;
}

const SPEED_OPTIONS: SpeedPreset[] = ['1x', '4x', 'max'];

export const EmulatorPane: React.FC<EmulatorPaneProps> = ({
  canvasRef,
  status,
  mode,
  settings,
  consoleEntries,
  vdpSnapshot,
  z80Regs,
  audioLevels,
  directCmd,
  onDirectCmdChange,
  onDirectCmdSubmit,
  onSettingsChange,
  onReset,
  onTogglePause,
  onScreenshot,
  onClearConsole,
  onJumpToLine,
  onVirtualInput,
  onCanvasKeyDown,
  onCanvasKeyUp,
}) => {
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('console');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [screenFocused, setScreenFocused] = useState(false);
  const monitorRef = useRef<HTMLDivElement | null>(null);
  const logEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (inspectorOpen && inspectorTab === 'console') {
      logEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [consoleEntries.length, inspectorOpen, inspectorTab]);

  useEffect(() => {
    if (mode === 'asm' && inspectorTab === 'vdp') {
      setInspectorTab('cpu');
    }
  }, [mode, inspectorTab]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = () => {
    const el = monitorRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const statusLabel =
    status === 'running'
      ? 'Running'
      : status === 'paused'
      ? 'Paused'
      : status === 'waiting_input'
      ? 'Waiting for input'
      : status === 'error'
      ? 'Error'
      : 'Ready';

  const statusColor =
    status === 'running'
      ? 'text-emerald-400'
      : status === 'waiting_input'
      ? 'text-[#E5A034]'
      : status === 'error'
      ? 'text-red-400'
      : 'text-[#8B95A8]';

  const hex2 = (n: number) => (n & 0xff).toString(16).toUpperCase().padStart(2, '0');
  const hex4 = (n: number) => (n & 0xffff).toString(16).toUpperCase().padStart(4, '0');

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#0B0D11]">
      {/* Emulator Toolbar */}
      <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-[#1F2430] bg-[#10131A] px-3">
        <div className="flex min-w-0 items-center gap-2 text-xs text-[#8B95A8]">
          <span className={`font-medium whitespace-nowrap ${statusColor}`}>{statusLabel}</span>
          <span aria-hidden="true" className="text-[#363D4E]">·</span>
          <span className="font-mono tabular-nums whitespace-nowrap">
            {mode === 'asm' ? 'Z80' : `SCREEN ${vdpSnapshot.screenMode}`}
          </span>
          {vdpSnapshot.activeSprites > 0 && (
            <>
              <span aria-hidden="true" className="text-[#363D4E]">·</span>
              <span className="font-mono tabular-nums whitespace-nowrap">
                {vdpSnapshot.activeSprites} sprites
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1">
          {/* Speed Selector */}
          <div className="mr-1 hidden items-center rounded-md border border-[#242936] bg-[#0B0D11] p-0.5 sm:flex">
            {SPEED_OPTIONS.map((sp) => (
              <button
                key={sp}
                onClick={() => onSettingsChange({ speed: sp })}
                className={`rounded px-2 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap transition-colors ${
                  settings.speed === sp
                    ? 'bg-[#1D222E] text-[#E5A034]'
                    : 'text-[#6E7A91] hover:text-[#CBD3E1]'
                }`}
                title={`Execution speed: ${sp}`}
              >
                {sp}
              </button>
            ))}
          </div>

          <button
            onClick={onTogglePause}
            disabled={status !== 'running' && status !== 'paused' && status !== 'waiting_input'}
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#8B95A8] transition-colors hover:bg-[#1A1F2B] hover:text-[#E6E9F0] disabled:opacity-35"
            title={status === 'paused' ? 'Resume emulator' : 'Pause emulator'}
            aria-label={status === 'paused' ? 'Resume emulator' : 'Pause emulator'}
          >
            {status === 'paused' ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
          </button>

          <button
            onClick={onReset}
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#8B95A8] transition-colors hover:bg-[#1A1F2B] hover:text-[#E6E9F0]"
            title="Cold reset emulator"
            aria-label="Reset emulator"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            onClick={() => onSettingsChange({ soundEnabled: !settings.soundEnabled })}
            className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-[#1A1F2B] ${
              settings.soundEnabled ? 'text-[#8B95A8] hover:text-[#E6E9F0]' : 'text-red-400'
            }`}
            title={settings.soundEnabled ? 'Mute audio' : 'Unmute audio'}
            aria-label={settings.soundEnabled ? 'Mute audio' : 'Unmute audio'}
          >
            {settings.soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>

          <button
            onClick={() => onSettingsChange({ crtScanlines: !settings.crtScanlines })}
            className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-[#1A1F2B] ${
              settings.crtScanlines ? 'text-[#E5A034]' : 'text-[#8B95A8] hover:text-[#E6E9F0]'
            }`}
            title="Toggle CRT scanlines"
            aria-label="Toggle CRT scanlines"
          >
            <Tv className="h-3.5 w-3.5" />
          </button>

          <button
            onClick={() => onSettingsChange({ showJoypad: !settings.showJoypad })}
            className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-[#1A1F2B] ${
              settings.showJoypad ? 'text-[#E5A034]' : 'text-[#8B95A8] hover:text-[#E6E9F0]'
            }`}
            title="Toggle virtual joypad"
            aria-label="Toggle virtual joypad"
          >
            <Gamepad2 className="h-3.5 w-3.5" />
          </button>

          <button
            onClick={onScreenshot}
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#8B95A8] transition-colors hover:bg-[#1A1F2B] hover:text-[#E6E9F0]"
            title="Save PNG screenshot"
            aria-label="Save screenshot"
          >
            <Camera className="h-3.5 w-3.5" />
          </button>

          <button
            onClick={toggleFullscreen}
            className="flex h-7 w-7 items-center justify-center rounded-md text-[#8B95A8] transition-colors hover:bg-[#1A1F2B] hover:text-[#E6E9F0]"
            title="Toggle fullscreen display"
            aria-label="Toggle fullscreen"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Main Retro Monitor Viewport */}
      <div
        ref={monitorRef}
        className="relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden bg-[#08090D] p-4 sm:p-6"
      >
        {/* Sleek Monitor Frame */}
        <div
          tabIndex={0}
          onFocus={() => setScreenFocused(true)}
          onBlur={() => setScreenFocused(false)}
          onKeyDown={onCanvasKeyDown}
          onKeyUp={onCanvasKeyUp}
          aria-label="MSX emulator display — click to focus keyboard input"
          className={`relative flex aspect-[4/3] max-h-full w-full max-w-[700px] items-center justify-center overflow-hidden rounded-lg border bg-[#050608] outline-none transition-colors ${
            screenFocused
              ? 'border-[#E5A034]/60 shadow-[0_0_0_1px_rgba(229,160,52,0.2)]'
              : 'border-[#242936]'
          }`}
        >
          <canvas
            ref={canvasRef}
            className={`msx-pixelated h-full w-full ${
              settings.scaleMode === 'pixel' ? 'object-scale-down' : 'object-contain'
            }`}
          />
          {settings.crtScanlines && <div className="msx-scanlines absolute inset-0" />}
          {settings.crtVignette && <div className="msx-vignette absolute inset-0" />}
        </div>

        {/* Subtle keyboard focus hint + PSG 3-channel audio meters */}
        <div className="mt-3 flex w-full max-w-[700px] items-center justify-between gap-4 text-[11px] text-[#636D82]">
          <span className="truncate">
            {status === 'waiting_input'
              ? 'Click the screen and type your answer, then press Enter.'
              : screenFocused
              ? 'Keyboard active · Arrows/WASD to steer · Space for trigger'
              : 'Click display for keyboard control · Arrows/WASD & Space'}
          </span>
          {/* Live PSG audio level bars */}
          <div className="flex shrink-0 items-center gap-2 font-mono tabular-nums">
            <span>PSG</span>
            <div className="flex h-3 items-end gap-1" aria-label="AY-3-8910 audio channel levels">
              {[0, 1, 2].map((ch) => (
                <div key={ch} className="h-3 w-1.5 overflow-hidden rounded-[1px] bg-[#181C26]">
                  <div
                    className="w-full bg-[#E5A034] transition-transform duration-75"
                    style={{
                      height: '100%',
                      transform: `scaleY(${Math.max(0.08, Math.min(1, audioLevels[ch] || 0))})`,
                      transformOrigin: 'bottom',
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Optional On-Screen Virtual Joypad */}
        {settings.showJoypad && (
          <div className="mt-3 flex w-full max-w-[700px] items-center justify-between rounded-lg border border-[#242936] bg-[#11151E] px-5 py-3">
            <div className="grid grid-cols-3 gap-1">
              <div />
              <button
                onPointerDown={() => onVirtualInput(1, null)}
                onPointerUp={() => onVirtualInput(0, null)}
                onPointerLeave={() => onVirtualInput(0, null)}
                className="flex h-9 w-9 items-center justify-center rounded border border-[#2D3446] bg-[#191E2A] text-xs text-[#CBD3E1] active:bg-[#E5A034] active:text-[#0B0D11]"
                aria-label="Up"
              >
                ▲
              </button>
              <div />
              <button
                onPointerDown={() => onVirtualInput(7, null)}
                onPointerUp={() => onVirtualInput(0, null)}
                onPointerLeave={() => onVirtualInput(0, null)}
                className="flex h-9 w-9 items-center justify-center rounded border border-[#2D3446] bg-[#191E2A] text-xs text-[#CBD3E1] active:bg-[#E5A034] active:text-[#0B0D11]"
                aria-label="Left"
              >
                ◀
              </button>
              <div className="h-9 w-9 rounded border border-[#1E2433] bg-[#121620]" />
              <button
                onPointerDown={() => onVirtualInput(3, null)}
                onPointerUp={() => onVirtualInput(0, null)}
                onPointerLeave={() => onVirtualInput(0, null)}
                className="flex h-9 w-9 items-center justify-center rounded border border-[#2D3446] bg-[#191E2A] text-xs text-[#CBD3E1] active:bg-[#E5A034] active:text-[#0B0D11]"
                aria-label="Right"
              >
                ▶
              </button>
              <div />
              <button
                onPointerDown={() => onVirtualInput(5, null)}
                onPointerUp={() => onVirtualInput(0, null)}
                onPointerLeave={() => onVirtualInput(0, null)}
                className="flex h-9 w-9 items-center justify-center rounded border border-[#2D3446] bg-[#191E2A] text-xs text-[#CBD3E1] active:bg-[#E5A034] active:text-[#0B0D11]"
                aria-label="Down"
              >
                ▼
              </button>
              <div />
            </div>

            <div className="flex items-center gap-3">
              <button
                onPointerDown={() => onVirtualInput(null, true)}
                onPointerUp={() => onVirtualInput(null, false)}
                onPointerLeave={() => onVirtualInput(null, false)}
                className="flex h-12 w-12 items-center justify-center rounded-full border border-[#E5A034]/60 bg-[#E5A034]/15 font-mono text-xs font-semibold text-[#E5A034] active:bg-[#E5A034] active:text-[#0B0D11]"
              >
                TRIG
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Inspector Drawer */}
      <div className="flex shrink-0 flex-col border-t border-[#1F2430] bg-[#10131A]">
        <div className="flex h-9 items-center justify-between px-3">
          <div className="flex items-center gap-4">
            <button
              onClick={() => {
                setInspectorTab('console');
                setInspectorOpen(true);
              }}
              className={`border-b-2 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                inspectorOpen && inspectorTab === 'console'
                  ? 'border-[#E5A034] text-[#E6E9F0]'
                  : 'border-transparent text-[#6E7A91] hover:text-[#CBD3E1]'
              }`}
            >
              Console
            </button>
            <button
              onClick={() => {
                setInspectorTab('vdp');
                setInspectorOpen(true);
              }}
              className={`border-b-2 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                inspectorOpen && inspectorTab === 'vdp'
                  ? 'border-[#E5A034] text-[#E6E9F0]'
                  : 'border-transparent text-[#6E7A91] hover:text-[#CBD3E1]'
              }`}
            >
              Palette &amp; Sprites
            </button>
            <button
              onClick={() => {
                setInspectorTab('cpu');
                setInspectorOpen(true);
              }}
              className={`border-b-2 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                inspectorOpen && inspectorTab === 'cpu'
                  ? 'border-[#E5A034] text-[#E6E9F0]'
                  : 'border-transparent text-[#6E7A91] hover:text-[#CBD3E1]'
              }`}
            >
              Z80 Registers
            </button>
          </div>

          <div className="flex items-center gap-1">
            {inspectorOpen && inspectorTab === 'console' && consoleEntries.length > 0 && (
              <button
                onClick={onClearConsole}
                className="flex h-6 w-6 items-center justify-center rounded text-[#6E7A91] transition-colors hover:bg-[#1A1F2B] hover:text-[#CBD3E1]"
                title="Clear console"
                aria-label="Clear console"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              onClick={() => setInspectorOpen((o) => !o)}
              className="flex h-6 w-6 items-center justify-center rounded text-[#6E7A91] transition-colors hover:bg-[#1A1F2B] hover:text-[#CBD3E1]"
              aria-label={inspectorOpen ? 'Collapse inspector' : 'Expand inspector'}
            >
              {inspectorOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {inspectorOpen && (
          <div className="h-44 overflow-hidden border-t border-[#1F2430] bg-[#0B0D11]">
            {inspectorTab === 'console' && (
              <div className="flex h-full flex-col">
                <div className="flex-1 overflow-y-auto px-3.5 py-2.5 font-mono text-[12px] leading-5">
                  {consoleEntries.length === 0 ? (
                    <p className="text-[#4E5668]">
                      Press Run (Ctrl+Enter) or type a direct MSX BASIC command below.
                    </p>
                  ) : (
                    consoleEntries.map((entry) => (
                      <div key={entry.id} className="flex items-baseline gap-2.5">
                        <span className="shrink-0 tabular-nums text-[#454D5E]">{entry.timestamp}</span>
                        {entry.line !== undefined ? (
                          <button
                            onClick={() => onJumpToLine(entry.line!)}
                            className="text-left text-red-400 underline-offset-2 hover:underline"
                          >
                            {entry.message}
                          </button>
                        ) : (
                          <span
                            className={
                              entry.kind === 'error'
                                ? 'text-red-400'
                                : entry.kind === 'system'
                                ? 'text-[#8B95A8]'
                                : 'text-[#CBD3E1]'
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

                {/* Direct MSX Command Prompt */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onDirectCmdSubmit();
                  }}
                  className="flex shrink-0 items-center gap-2 border-t border-[#1F2430] bg-[#0E1117] px-3 py-1.5"
                >
                  <Terminal className="h-3.5 w-3.5 shrink-0 text-[#636D82]" />
                  <input
                    type="text"
                    value={directCmd}
                    onChange={(e) => onDirectCmdChange(e.target.value)}
                    placeholder="Direct command (e.g. PRINT 2+2, COLOR 15,2,2, BEEP)"
                    className="w-full bg-transparent font-mono text-[12px] text-[#E6E9F0] placeholder-[#4E5668] outline-none"
                  />
                  <button
                    type="submit"
                    className="shrink-0 rounded px-2 py-0.5 text-[11px] font-medium text-[#8B95A8] transition-colors hover:bg-[#1D222E] hover:text-[#E6E9F0]"
                  >
                    Enter
                  </button>
                </form>
              </div>
            )}

            {inspectorTab === 'vdp' && (
              <div className="grid h-full grid-cols-1 gap-4 overflow-y-auto px-4 py-3 sm:grid-cols-2">
                <div>
                  <h4 className="mb-2 text-[12px] font-medium text-[#8B95A8]">
                    TMS9918A Palette (16 colors)
                  </h4>
                  <div className="grid grid-cols-8 gap-1.5">
                    {MSX_PALETTE.map((c) => (
                      <div key={c.index} className="flex flex-col items-center gap-1" title={`${c.index}: ${c.name} (${c.hex})`}>
                        <div
                          className={`h-5 w-full rounded border ${
                            c.index === vdpSnapshot.fgColor || c.index === vdpSnapshot.bgColor
                              ? 'border-[#E5A034]'
                              : 'border-[#242936]'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                        <span className="font-mono text-[10px] tabular-nums text-[#6E7A91]">{c.index}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="mb-2 text-[12px] font-medium text-[#8B95A8]">
                    Active Sprites ({vdpSnapshot.activeSprites} · {vdpSnapshot.spriteSize}×{vdpSnapshot.spriteSize})
                  </h4>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-[11px] tabular-nums">
                    {vdpSnapshot.sprites
                      .map((sp, i) => ({ sp, i }))
                      .filter((x) => x.sp.visible)
                      .slice(0, 8)
                      .map(({ sp, i }) => (
                        <div key={i} className="flex items-center justify-between border-b border-[#1A1F2B] py-0.5 text-[#CBD3E1]">
                          <span className="text-[#6E7A91]">#{i}</span>
                          <span>
                            ({sp.x}, {sp.y})
                          </span>
                          <span className="text-[#8B95A8]">p{sp.pattern}</span>
                        </div>
                      ))}
                    {vdpSnapshot.activeSprites === 0 && (
                      <p className="col-span-2 text-xs font-sans text-[#4E5668]">
                        No visible sprites. Run Starfield Runner to see hardware sprites in action.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {inspectorTab === 'cpu' && (
              <div className="grid h-full grid-cols-2 gap-x-6 gap-y-2 overflow-y-auto px-4 py-3 font-mono text-[12px] tabular-nums sm:grid-cols-4">
                {[
                  ['AF', `${hex2(z80Regs.A)}${hex2(z80Regs.F)}`],
                  ['BC', `${hex2(z80Regs.B)}${hex2(z80Regs.C)}`],
                  ['DE', `${hex2(z80Regs.D)}${hex2(z80Regs.E)}`],
                  ['HL', `${hex2(z80Regs.H)}${hex2(z80Regs.L)}`],
                  ['PC', hex4(z80Regs.PC)],
                  ['SP', hex4(z80Regs.SP)],
                  ['IX', hex4(z80Regs.IX)],
                  ['IY', hex4(z80Regs.IY)],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between border-b border-[#1A1F2B] py-1">
                    <span className="text-[#6E7A91]">{label}</span>
                    <span className="text-[#E6E9F0]">0x{value}</span>
                  </div>
                ))}
                <div className="col-span-2 flex items-center gap-4 pt-1 text-[11px] text-[#8B95A8] sm:col-span-4">
                  <span>Flags:</span>
                  <span>S {(z80Regs.F & 0x80) ? '1' : '0'}</span>
                  <span>Z {(z80Regs.F & 0x40) ? '1' : '0'}</span>
                  <span>H {(z80Regs.F & 0x10) ? '1' : '0'}</span>
                  <span>C {(z80Regs.F & 0x01) ? '1' : '0'}</span>
                  <span aria-hidden="true" className="text-[#363D4E]">·</span>
                  <span>Cycles: {z80Regs.cycles.toLocaleString()}</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
