export type PenMode = 'basic' | 'asm' | 'c';

export type NavTab = 'editor' | 'examples' | 'saved' | 'reference';

export type RuntimeStatus = 'idle' | 'running' | 'paused' | 'waiting_input' | 'error';

export type SpeedPreset = '1x' | '4x' | 'max';

export type ScaleMode = 'fit' | 'pixel';

export type ThemeMode = 'dark' | 'bright' | 'solarized' | 'solarized-dark' | 'gnome';

export type InspectorTab = 'console' | 'vdp' | 'cpu';

export type MsxMachine = 'MSX1' | 'MSX2' | 'MSX2P' | 'MSXTR';

export type DockPosition = 'right' | 'left' | 'top' | 'bottom' | 'floating';

export interface FloatRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface EmulatorLayout {
  dock: DockPosition;
  splitH: number; // Horizontal split % (left/right)
  splitV: number; // Vertical split % (top/bottom)
  floatRect: FloatRect;
  minimized: boolean;
}

export interface ProjectFile {
  name: string;
  content: string;
}

export interface ConsoleEntry {
  id: number;
  kind: 'info' | 'output' | 'error' | 'system';
  message: string;
  line?: number;
  file?: string;
  timestamp: string;
}

export interface EmulatorSettings {
  theme: ThemeMode;
  crtScanlines: boolean;
  crtVignette: boolean;
  soundEnabled: boolean;
  volume: number;
  speed: SpeedPreset;
  scaleMode: ScaleMode;
  showBorder: boolean;
  showJoypad: boolean;
  machine: MsxMachine;
  showWmsxBar: boolean;
  sdccProfileId?: string;
  sdccToolchainId?: string;
}

export interface SavedPen {
  id: string;
  title: string;
  mode: PenMode;
  code: string;
  files?: ProjectFile[];
  updatedAt: number;
  description?: string;
}

export interface ExamplePen {
  id: string;
  title: string;
  mode: PenMode;
  category: 'Games' | 'Graphics' | 'Audio' | 'Starter' | 'Assembly' | 'C (SDCC)';
  screenMode: string;
  machine?: MsxMachine;
  description: string;
  controls?: string;
  code: string;
  files?: ProjectFile[];
}

export interface SpriteEntry {
  x: number;
  y: number;
  pattern: number;
  color: number;
  visible: boolean;
}

export interface Z80Registers {
  A: number;
  F: number;
  B: number;
  C: number;
  D: number;
  E: number;
  H: number;
  L: number;
  IX: number;
  IY: number;
  SP: number;
  PC: number;
  halted: boolean;
  cycles: number;
}

export interface ReferenceItem {
  name: string;
  syntax: string;
  category: string;
  description: string;
  snippet: string;
  mode: PenMode;
}

export interface VdpSnapshot {
  screenMode: number;
  fgColor: number;
  bgColor: number;
  borderColor: number;
  cursorX: number;
  cursorY: number;
  spriteSize: number;
  activeSprites: number;
  sprites: SpriteEntry[];
  spritePatterns: Uint8Array[];
}

export interface HardwareInputState {
  keysPressed: Set<string>;
  keyQueue: string[];
  stick0: number;
  stick1: number;
  strig0: boolean;
  strig1: boolean;
}
