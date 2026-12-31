import { FONT_8X8, getGlyph } from './font';
import { SpriteEntry, VdpSnapshot } from '../types/msx';

// Authentic TMS9918A 16-color MSX palette
export const MSX_PALETTE: ReadonlyArray<{
  index: number;
  name: string;
  hex: string;
  r: number;
  g: number;
  b: number;
}> = [
  { index: 0, name: 'Transparent', hex: '#000000', r: 0, g: 0, b: 0 },
  { index: 1, name: 'Black', hex: '#0A0B0E', r: 10, g: 11, b: 14 },
  { index: 2, name: 'Medium Green', hex: '#21C842', r: 33, g: 200, b: 66 },
  { index: 3, name: 'Light Green', hex: '#5EDC78', r: 94, g: 220, b: 120 },
  { index: 4, name: 'Dark Blue', hex: '#5455ED', r: 84, g: 85, b: 237 },
  { index: 5, name: 'Light Blue', hex: '#7D76FC', r: 125, g: 118, b: 252 },
  { index: 6, name: 'Dark Red', hex: '#D4524D', r: 212, g: 82, b: 77 },
  { index: 7, name: 'Cyan', hex: '#42EBF5', r: 66, g: 235, b: 245 },
  { index: 8, name: 'Medium Red', hex: '#FC5554', r: 252, g: 85, b: 84 },
  { index: 9, name: 'Light Red', hex: '#FF7978', r: 255, g: 121, b: 120 },
  { index: 10, name: 'Dark Yellow', hex: '#D4C154', r: 212, g: 193, b: 84 },
  { index: 11, name: 'Light Yellow', hex: '#E6CE80', r: 230, g: 206, b: 128 },
  { index: 12, name: 'Dark Green', hex: '#21B03B', r: 33, g: 176, b: 59 },
  { index: 13, name: 'Magenta', hex: '#C95BBA', r: 201, g: 91, b: 186 },
  { index: 14, name: 'Gray', hex: '#CCCCCC', r: 204, g: 204, b: 204 },
  { index: 15, name: 'White', hex: '#FFFFFF', r: 255, g: 255, b: 255 },
];

export const SCREEN_WIDTH = 256;
export const SCREEN_HEIGHT = 192;
export const BORDER_X = 14;
export const BORDER_Y = 12;

export class MsxVdp {
  public vram = new Uint8Array(16384);
  public ram = new Uint8Array(65536);

  // Screen state
  public screenMode = 0; // 0 = 40x24 text, 1 = 32x24 tile, 2 = 256x192 bitmap, 3 = 64x48 multicolor
  public fgColor = 15;
  public bgColor = 4;
  public borderColor = 4;
  public cursorX = 0;
  public cursorY = 0;
  public textCols = 40;
  public textRows = 24;
  public cursorVisible = true;
  public cursorBlinkOn = true;
  public lastX = 0;
  public lastY = 0;

  // Text buffer (used by SCREEN 0 and SCREEN 1)
  public textBuffer = new Uint8Array(40 * 24);
  public textColorBuffer = new Uint8Array(40 * 24);

  // High-res pixel buffer storing MSX palette indices 0..15 (256x192)
  public pixelBuffer = new Uint8Array(SCREEN_WIDTH * SCREEN_HEIGHT);

  // Low-res multi-color buffer (64x48)
  public multiBuffer = new Uint8Array(64 * 48);

  // Hardware sprites (32 sprites, 64 pattern slots)
  public spriteSize = 8; // 8 (1x1) or 16 (2x2)
  public spriteMagnify = 1; // 1 or 2
  public sprites: SpriteEntry[] = Array.from({ length: 32 }, () => ({
    x: 0,
    y: 208,
    pattern: 0,
    color: 15,
    visible: false,
  }));
  public spritePatterns: Uint8Array[] = Array.from({ length: 64 }, () => new Uint8Array(32));
  public spriteCollision = false;

  // DRAW turtle state
  private drawAngle = 0;
  private drawScale = 1;
  private drawColor = 15;

  // Active ImageData buffer for fast blitting
  private imageData: ImageData | null = null;
  private offscreenCanvas: HTMLCanvasElement | null = null;
  private offscreenCtx: CanvasRenderingContext2D | null = null;

  constructor() {
    this.reset();
  }

  public reset(showBanner = true): void {
    this.vram.fill(0);
    this.screenMode = 0;
    this.fgColor = 15;
    this.bgColor = 4;
    this.borderColor = 4;
    this.textCols = 40;
    this.textRows = 24;
    this.cursorX = 0;
    this.cursorY = 0;
    this.lastX = 0;
    this.lastY = 0;
    this.spriteSize = 8;
    this.spriteMagnify = 1;
    this.spriteCollision = false;
    this.drawAngle = 0;
    this.drawScale = 1;
    this.drawColor = 15;

    for (let i = 0; i < 32; i++) {
      this.sprites[i] = { x: 0, y: 208, pattern: 0, color: 15, visible: false };
    }
    for (let i = 0; i < 64; i++) {
      this.spritePatterns[i].fill(0);
    }

    // Load default font into VRAM pattern table (0x0000 for SCREEN 1 convenience)
    for (let code = 32; code < 128; code++) {
      const glyph = FONT_8X8[code];
      if (glyph) {
        for (let r = 0; r < 8; r++) {
          this.vram[code * 8 + r] = glyph[r];
        }
      }
    }

    this.cls();
    if (showBanner) {
      this.printLine('MSX BASIC version 1.0');
      this.printLine('Copyright 1983 by Microsoft');
      this.printLine('28815 Bytes free');
      this.printLine('');
      this.printLine('Ok');
    }
  }

  public setScreenMode(mode: number, spriteSpec?: number): void {
    const m = Math.max(0, Math.min(3, Math.floor(mode)));
    this.screenMode = m;
    if (m === 0) {
      this.textCols = 40;
      this.textRows = 24;
    } else if (m === 1) {
      this.textCols = 32;
      this.textRows = 24;
    } else if (m === 2) {
      this.textCols = 32;
      this.textRows = 24;
    } else {
      this.textCols = 32;
      this.textRows = 24;
    }

    if (spriteSpec !== undefined) {
      if (spriteSpec === 0) {
        this.spriteSize = 8;
        this.spriteMagnify = 1;
      } else if (spriteSpec === 1) {
        this.spriteSize = 8;
        this.spriteMagnify = 2;
      } else if (spriteSpec === 2) {
        this.spriteSize = 16;
        this.spriteMagnify = 1;
      } else if (spriteSpec === 3) {
        this.spriteSize = 16;
        this.spriteMagnify = 2;
      }
    }

    this.cls();
  }

  public setColor(fg?: number, bg?: number, border?: number): void {
    if (fg !== undefined && !Number.isNaN(fg)) {
      this.fgColor = ((Math.floor(fg) % 16) + 16) % 16;
      this.drawColor = this.fgColor;
    }
    if (bg !== undefined && !Number.isNaN(bg)) {
      this.bgColor = ((Math.floor(bg) % 16) + 16) % 16;
    }
    if (border !== undefined && !Number.isNaN(border)) {
      this.borderColor = ((Math.floor(border) % 16) + 16) % 16;
    }
  }

  public cls(): void {
    this.textBuffer.fill(32);
    this.textColorBuffer.fill((this.fgColor << 4) | this.bgColor);
    this.pixelBuffer.fill(this.bgColor);
    this.multiBuffer.fill(this.bgColor);
    this.cursorX = 0;
    this.cursorY = 0;
    // Clear VRAM name tables matching SCREEN 0 (0x0000) and SCREEN 1 (0x1800)
    if (this.screenMode === 0) {
      this.vram.fill(32, 0x0000, 0x0000 + 40 * 24);
    } else if (this.screenMode === 1) {
      this.vram.fill(32, 0x1800, 0x1800 + 32 * 24);
    }
    // Hide sprites on CLS
    for (let i = 0; i < 32; i++) {
      this.sprites[i].visible = false;
      this.sprites[i].y = 208;
    }
  }

  public clearSprites(): void {
    for (let i = 0; i < 32; i++) {
      this.sprites[i].visible = false;
      this.sprites[i].y = 208;
    }
  }

  public locate(x?: number, y?: number): void {
    if (x !== undefined && !Number.isNaN(x)) {
      this.cursorX = Math.max(0, Math.min(this.textCols - 1, Math.floor(x)));
    }
    if (y !== undefined && !Number.isNaN(y)) {
      this.cursorY = Math.max(0, Math.min(this.textRows - 1, Math.floor(y)));
    }
  }

  public scrollUp(): void {
    const cols = this.textCols;
    const rows = this.textRows;
    for (let y = 0; y < rows - 1; y++) {
      for (let x = 0; x < cols; x++) {
        this.textBuffer[y * cols + x] = this.textBuffer[(y + 1) * cols + x];
        this.textColorBuffer[y * cols + x] = this.textColorBuffer[(y + 1) * cols + x];
      }
    }
    for (let x = 0; x < cols; x++) {
      this.textBuffer[(rows - 1) * cols + x] = 32;
      this.textColorBuffer[(rows - 1) * cols + x] = (this.fgColor << 4) | this.bgColor;
    }
    if (this.screenMode === 2) {
      // Shift pixel buffer up by 8 rows
      this.pixelBuffer.copyWithin(0, 8 * SCREEN_WIDTH);
      this.pixelBuffer.fill(this.bgColor, (SCREEN_HEIGHT - 8) * SCREEN_WIDTH);
    }
    this.cursorY = rows - 1;
  }

  public putChar(ch: string): void {
    const code = ch.charCodeAt(0);
    if (code === 13 || code === 10) {
      this.cursorX = 0;
      this.cursorY++;
      if (this.cursorY >= this.textRows) {
        this.scrollUp();
      }
      return;
    }
    if (code === 8) {
      if (this.cursorX > 0) {
        this.cursorX--;
      } else if (this.cursorY > 0) {
        this.cursorY--;
        this.cursorX = this.textCols - 1;
      }
      const idx = this.cursorY * this.textCols + this.cursorX;
      this.textBuffer[idx] = 32;
      return;
    }
    if (code === 12) {
      this.cls();
      return;
    }

    if (this.screenMode === 2) {
      this.drawGlyphToBitmap(this.cursorX * 8, this.cursorY * 8, code, this.fgColor, this.bgColor);
    } else {
      const idx = this.cursorY * this.textCols + this.cursorX;
      this.textBuffer[idx] = code & 0xff;
      this.textColorBuffer[idx] = (this.fgColor << 4) | this.bgColor;
      if (this.screenMode === 0 && idx < 960) {
        this.vram[idx] = code & 0xff;
      } else if (this.screenMode === 1 && idx < 768) {
        this.vram[0x1800 + idx] = code & 0xff;
      }
    }

    this.cursorX++;
    if (this.cursorX >= this.textCols) {
      this.cursorX = 0;
      this.cursorY++;
      if (this.cursorY >= this.textRows) {
        this.scrollUp();
      }
    }
  }

  public print(text: string): void {
    for (let i = 0; i < text.length; i++) {
      this.putChar(text[i]);
    }
  }

  public printLine(text: string): void {
    this.print(text + '\n');
  }

  public drawTextAt(x: number, y: number, text: string, fg?: number, bg?: number): void {
    const colorFg = fg !== undefined ? fg & 15 : this.fgColor;
    const colorBg = bg !== undefined ? bg & 15 : -1;
    let cx = Math.floor(x);
    const cy = Math.floor(y);
    for (let i = 0; i < text.length; i++) {
      this.drawGlyphToBitmap(cx, cy, text.charCodeAt(i), colorFg, colorBg);
      cx += 8;
    }
  }

  private drawGlyphToBitmap(px: number, py: number, code: number, fg: number, bg: number): void {
    const glyph = getGlyph(code);
    for (let row = 0; row < 8; row++) {
      const bits = glyph[row];
      for (let col = 0; col < 8; col++) {
        const isSet = (bits & (0x80 >> col)) !== 0;
        const x = px + col;
        const y = py + row;
        if (x >= 0 && x < SCREEN_WIDTH && y >= 0 && y < SCREEN_HEIGHT) {
          if (isSet) {
            this.pixelBuffer[y * SCREEN_WIDTH + x] = fg;
          } else if (bg >= 0) {
            this.pixelBuffer[y * SCREEN_WIDTH + x] = bg;
          }
        }
      }
    }
  }

  public vpoke(addr: number, val: number): void {
    const a = ((Math.floor(addr) % 16384) + 16384) % 16384;
    const v = Math.floor(val) & 0xff;
    this.vram[a] = v;

    // Mirror VRAM writes into visible SCREEN 0 / SCREEN 1 name tables for Z80 ASM & BASIC VPOKE demos!
    if (this.screenMode === 0 && a >= 0x0000 && a < 960) {
      this.textBuffer[a] = v;
      this.textColorBuffer[a] = (this.fgColor << 4) | this.bgColor;
    } else if (this.screenMode === 1 && a >= 0x1800 && a < 0x1800 + 768) {
      const idx = a - 0x1800;
      this.textBuffer[idx] = v;
      this.textColorBuffer[idx] = (this.fgColor << 4) | this.bgColor;
    }
  }

  public vpeek(addr: number): number {
    const a = ((Math.floor(addr) % 16384) + 16384) % 16384;
    return this.vram[a];
  }

  // Graphics primitives
  public pset(x: number, y: number, color?: number): void {
    const ix = Math.round(x);
    const iy = Math.round(y);
    const c = color !== undefined ? ((Math.floor(color) % 16) + 16) % 16 : this.fgColor;
    this.lastX = ix;
    this.lastY = iy;
    if (this.screenMode === 3) {
      const mx = Math.floor(ix / 4);
      const my = Math.floor(iy / 4);
      if (mx >= 0 && mx < 64 && my >= 0 && my < 48) {
        this.multiBuffer[my * 64 + mx] = c;
      }
      return;
    }
    if (ix >= 0 && ix < SCREEN_WIDTH && iy >= 0 && iy < SCREEN_HEIGHT) {
      this.pixelBuffer[iy * SCREEN_WIDTH + ix] = c;
    }
  }

  public preset(x: number, y: number, color?: number): void {
    this.pset(x, y, color !== undefined ? color : this.bgColor);
  }

  public point(x: number, y: number): number {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= SCREEN_WIDTH || iy < 0 || iy >= SCREEN_HEIGHT) {
      return -1;
    }
    if (this.screenMode === 3) {
      const mx = Math.floor(ix / 4);
      const my = Math.floor(iy / 4);
      return this.multiBuffer[my * 64 + mx];
    }
    return this.pixelBuffer[iy * SCREEN_WIDTH + ix];
  }

  public line(x1: number, y1: number, x2: number, y2: number, color?: number, mode?: string): void {
    const c = color !== undefined ? ((Math.floor(color) % 16) + 16) % 16 : this.fgColor;
    let ix1 = Math.round(x1);
    let iy1 = Math.round(y1);
    let ix2 = Math.round(x2);
    let iy2 = Math.round(y2);
    this.lastX = ix2;
    this.lastY = iy2;

    const m = (mode || '').toUpperCase();
    if (m === 'BF') {
      const minX = Math.max(0, Math.min(ix1, ix2));
      const maxX = Math.min(SCREEN_WIDTH - 1, Math.max(ix1, ix2));
      const minY = Math.max(0, Math.min(iy1, iy2));
      const maxY = Math.min(SCREEN_HEIGHT - 1, Math.max(iy1, iy2));
      for (let y = minY; y <= maxY; y++) {
        const offset = y * SCREEN_WIDTH;
        for (let x = minX; x <= maxX; x++) {
          this.pixelBuffer[offset + x] = c;
        }
      }
      return;
    }
    if (m === 'B') {
      this.drawRawLine(ix1, iy1, ix2, iy1, c);
      this.drawRawLine(ix2, iy1, ix2, iy2, c);
      this.drawRawLine(ix2, iy2, ix1, iy2, c);
      this.drawRawLine(ix1, iy2, ix1, iy1, c);
      return;
    }

    this.drawRawLine(ix1, iy1, ix2, iy2, c);
  }

  private drawRawLine(x0: number, y0: number, x1: number, y1: number, c: number): void {
    let dx = Math.abs(x1 - x0);
    let dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;

    while (true) {
      if (x0 >= 0 && x0 < SCREEN_WIDTH && y0 >= 0 && y0 < SCREEN_HEIGHT) {
        this.pixelBuffer[y0 * SCREEN_WIDTH + x0] = c;
      }
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        x0 += sx;
      }
      if (e2 < dx) {
        err += dx;
        y0 += sy;
      }
    }
  }

  public circle(
    cx: number,
    cy: number,
    radius: number,
    color?: number,
    startAngle?: number,
    endAngle?: number,
    aspect?: number
  ): void {
    const c = color !== undefined ? ((Math.floor(color) % 16) + 16) % 16 : this.fgColor;
    const r = Math.max(0, radius);
    const icx = Math.round(cx);
    const icy = Math.round(cy);
    const aRatio = aspect !== undefined && aspect > 0 ? aspect : 1;
    const rx = aRatio > 1 ? r / aRatio : r;
    const ry = aRatio < 1 ? r * aRatio : r;
    this.lastX = icx;
    this.lastY = icy;

    const start = startAngle !== undefined ? startAngle : 0;
    const end = endAngle !== undefined ? endAngle : Math.PI * 2;
    const steps = Math.max(24, Math.ceil(Math.max(rx, ry) * 6.5));

    if (startAngle !== undefined && start < 0) {
      const sx = icx + Math.cos(Math.abs(start)) * rx;
      const sy = icy - Math.sin(Math.abs(start)) * ry;
      this.drawRawLine(icx, icy, Math.round(sx), Math.round(sy), c);
    }

    const sAng = start < 0 ? -start : start;
    const eAng = end < 0 ? -end : end;
    let total = eAng - sAng;
    if (total <= 0) total += Math.PI * 2;

    for (let i = 0; i <= steps; i++) {
      const a = sAng + (total * i) / steps;
      const px = Math.round(icx + Math.cos(a) * rx);
      const py = Math.round(icy - Math.sin(a) * ry);
      if (px >= 0 && px < SCREEN_WIDTH && py >= 0 && py < SCREEN_HEIGHT) {
        this.pixelBuffer[py * SCREEN_WIDTH + px] = c;
      }
    }

    if (endAngle !== undefined && end < 0) {
      const ex = icx + Math.cos(Math.abs(end)) * rx;
      const ey = icy - Math.sin(Math.abs(end)) * ry;
      this.drawRawLine(icx, icy, Math.round(ex), Math.round(ey), c);
    }
  }

  public paint(startX: number, startY: number, fillColor?: number, borderColor?: number): void {
    const sx = Math.round(startX);
    const sy = Math.round(startY);
    if (sx < 0 || sx >= SCREEN_WIDTH || sy < 0 || sy >= SCREEN_HEIGHT) return;
    const fill = fillColor !== undefined ? fillColor & 15 : this.fgColor;
    const target = this.pixelBuffer[sy * SCREEN_WIDTH + sx];
    const border = borderColor !== undefined ? borderColor & 15 : -1;

    if (fill === target) return;
    if (border >= 0 && target === border) return;

    const stack: number[] = [sx, sy];
    let safety = 0;
    const maxOps = SCREEN_WIDTH * SCREEN_HEIGHT * 2;

    while (stack.length > 0 && safety < maxOps) {
      safety++;
      const y = stack.pop()!;
      const x = stack.pop()!;
      if (x < 0 || x >= SCREEN_WIDTH || y < 0 || y >= SCREEN_HEIGHT) continue;
      const idx = y * SCREEN_WIDTH + x;
      const cur = this.pixelBuffer[idx];
      if (border >= 0) {
        if (cur === border || cur === fill) continue;
      } else {
        if (cur !== target) continue;
      }
      this.pixelBuffer[idx] = fill;
      stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1);
    }
  }

  public drawCommand(cmd: string): void {
    let i = 0;
    const s = cmd.toUpperCase();
    const readNum = (fallback: number): number => {
      while (i < s.length && s[i] === ' ') i++;
      let numStr = '';
      if (s[i] === '+' || s[i] === '-') {
        numStr += s[i++];
      }
      while (i < s.length && /[0-9.]/.test(s[i])) {
        numStr += s[i++];
      }
      return numStr.length ? parseFloat(numStr) : fallback;
    };

    const dirMap: Record<string, [number, number]> = {
      U: [0, -1],
      D: [0, 1],
      L: [-1, 0],
      R: [1, 0],
      E: [1, -1],
      F: [1, 1],
      G: [-1, 1],
      H: [-1, -1],
    };

    while (i < s.length) {
      const ch = s[i++];
      if (ch === ' ' || ch === ';') continue;

      let noPlot = false;
      let returnPos = false;
      let op = ch;
      if (op === 'B') {
        noPlot = true;
        op = s[i++] || '';
      } else if (op === 'N') {
        returnPos = true;
        op = s[i++] || '';
      }

      if (op === 'C') {
        this.drawColor = Math.floor(readNum(this.fgColor)) & 15;
      } else if (op === 'S') {
        this.drawScale = Math.max(1, readNum(4) / 4);
      } else if (op === 'A') {
        this.drawAngle = (Math.floor(readNum(0)) % 4) * 90;
      } else if (op === 'M') {
        while (i < s.length && s[i] === ' ') i++;
        const rel = s[i] === '+' || s[i] === '-';
        const tx = readNum(0);
        if (s[i] === ',') i++;
        const ty = readNum(0);
        const nx = rel ? this.lastX + tx * this.drawScale : tx;
        const ny = rel ? this.lastY + ty * this.drawScale : ty;
        const ox = this.lastX;
        const oy = this.lastY;
        if (!noPlot) {
          this.drawRawLine(Math.round(ox), Math.round(oy), Math.round(nx), Math.round(ny), this.drawColor);
        }
        this.lastX = returnPos ? ox : nx;
        this.lastY = returnPos ? oy : ny;
      } else if (dirMap[op]) {
        const dist = readNum(1) * this.drawScale;
        let [dx, dy] = dirMap[op];
        // Apply rotation angle
        const steps = ((this.drawAngle / 90) % 4 + 4) % 4;
        for (let r = 0; r < steps; r++) {
          const tx = dx;
          dx = dy;
          dy = -tx;
        }
        const ox = this.lastX;
        const oy = this.lastY;
        const nx = ox + dx * dist;
        const ny = oy + dy * dist;
        if (!noPlot) {
          this.drawRawLine(Math.round(ox), Math.round(oy), Math.round(nx), Math.round(ny), this.drawColor);
        }
        this.lastX = returnPos ? ox : nx;
        this.lastY = returnPos ? oy : ny;
      }
    }
  }

  // Sprite helpers
  public setSpritePattern(index: number, data: string): void {
    const idx = Math.max(0, Math.min(63, Math.floor(index)));
    const buf = new Uint8Array(32);
    for (let i = 0; i < Math.min(32, data.length); i++) {
      buf[i] = data.charCodeAt(i) & 0xff;
    }
    this.spritePatterns[idx] = buf;
  }

  public putSprite(plane: number, x: number, y: number, color: number, pattern: number): void {
    const p = Math.max(0, Math.min(31, Math.floor(plane)));
    const sp = this.sprites[p];
    sp.x = Math.round(x);
    sp.y = Math.round(y);
    sp.color = ((Math.floor(color) % 16) + 16) % 16;
    sp.pattern = Math.max(0, Math.min(63, Math.floor(pattern)));
    sp.visible = sp.y < 208 && sp.color !== 0;
  }

  public checkSpriteCollisions(): boolean {
    const active = this.sprites.filter((s) => s.visible);
    const size = this.spriteSize * this.spriteMagnify;
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const a = active[i];
        const b = active[j];
        if (a.x < b.x + size && a.x + size > b.x && a.y < b.y + size && a.y + size > b.y) {
          this.spriteCollision = true;
          return true;
        }
      }
    }
    this.spriteCollision = false;
    return false;
  }

  public renderToCanvas(canvas: HTMLCanvasElement, showBorder = true, showCursor = false): void {
    const w = showBorder ? SCREEN_WIDTH + BORDER_X * 2 : SCREEN_WIDTH;
    const h = showBorder ? SCREEN_HEIGHT + BORDER_Y * 2 : SCREEN_HEIGHT;
    const ox = showBorder ? BORDER_X : 0;
    const oy = showBorder ? BORDER_Y : 0;

    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!this.offscreenCanvas) {
      this.offscreenCanvas = document.createElement('canvas');
      this.offscreenCanvas.width = SCREEN_WIDTH;
      this.offscreenCanvas.height = SCREEN_HEIGHT;
      this.offscreenCtx = this.offscreenCanvas.getContext('2d');
    }

    if (!this.offscreenCtx) return;

    if (!this.imageData || this.imageData.width !== SCREEN_WIDTH || this.imageData.height !== SCREEN_HEIGHT) {
      this.imageData = this.offscreenCtx.createImageData(SCREEN_WIDTH, SCREEN_HEIGHT);
    }

    const data = this.imageData.data;
    const bgCol = MSX_PALETTE[this.bgColor] || MSX_PALETTE[1];
    const borderCol = MSX_PALETTE[this.borderColor] || bgCol;

    // 1. Render main active screen (256x192)
    if (this.screenMode === 0) {
      // 40x24 text mode (each char 6x8, centered horizontally: 40*6 = 240px, left pad 8px)
      for (let i = 0; i < SCREEN_WIDTH * SCREEN_HEIGHT; i++) {
        const p = i * 4;
        data[p] = bgCol.r;
        data[p + 1] = bgCol.g;
        data[p + 2] = bgCol.b;
        data[p + 3] = 255;
      }

      for (let row = 0; row < 24; row++) {
        for (let col = 0; col < 40; col++) {
          const idx = row * 40 + col;
          const code = this.textBuffer[idx];
          const colorByte = this.textColorBuffer[idx];
          const fg = MSX_PALETTE[(colorByte >> 4) & 15] || MSX_PALETTE[15];
          const bg = MSX_PALETTE[colorByte & 15] || bgCol;
          const glyph = getGlyph(code);
          const baseX = 8 + col * 6;
          const baseY = row * 8;
          for (let gy = 0; gy < 8; gy++) {
            const bits = glyph[gy];
            const rowOff = (baseY + gy) * SCREEN_WIDTH;
            for (let gx = 0; gx < 6; gx++) {
              const set = (bits & (0x80 >> gx)) !== 0;
              const c = set ? fg : bg;
              const p = (rowOff + baseX + gx) * 4;
              data[p] = c.r;
              data[p + 1] = c.g;
              data[p + 2] = c.b;
              data[p + 3] = 255;
            }
          }
        }
      }

      // Blinking cursor
      if (showCursor && this.cursorVisible && this.cursorBlinkOn) {
        const fg = MSX_PALETTE[this.fgColor] || MSX_PALETTE[15];
        const bx = 8 + this.cursorX * 6;
        const by = this.cursorY * 8;
        for (let gy = 0; gy < 8; gy++) {
          for (let gx = 0; gx < 6; gx++) {
            const x = bx + gx;
            const y = by + gy;
            if (x >= 0 && x < SCREEN_WIDTH && y >= 0 && y < SCREEN_HEIGHT) {
              const p = (y * SCREEN_WIDTH + x) * 4;
              data[p] = fg.r;
              data[p + 1] = fg.g;
              data[p + 2] = fg.b;
              data[p + 3] = 255;
            }
          }
        }
      }
    } else if (this.screenMode === 1) {
      // 32x24 tile mode (8x8 cells)
      for (let row = 0; row < 24; row++) {
        for (let col = 0; col < 32; col++) {
          const idx = row * 32 + col;
          const code = this.textBuffer[idx];
          const colorByte = this.textColorBuffer[idx];
          const fg = MSX_PALETTE[(colorByte >> 4) & 15] || MSX_PALETTE[15];
          const bg = MSX_PALETTE[colorByte & 15] || bgCol;
          const baseX = col * 8;
          const baseY = row * 8;
          for (let gy = 0; gy < 8; gy++) {
            const bits = this.vram[code * 8 + gy];
            const rowOff = (baseY + gy) * SCREEN_WIDTH;
            for (let gx = 0; gx < 8; gx++) {
              const set = (bits & (0x80 >> gx)) !== 0;
              const c = set ? fg : bg;
              const p = (rowOff + baseX + gx) * 4;
              data[p] = c.r;
              data[p + 1] = c.g;
              data[p + 2] = c.b;
              data[p + 3] = 255;
            }
          }
        }
      }
    } else if (this.screenMode === 2) {
      // 256x192 bitmap mode
      for (let i = 0; i < SCREEN_WIDTH * SCREEN_HEIGHT; i++) {
        const idx = this.pixelBuffer[i];
        const col = idx === 0 ? bgCol : MSX_PALETTE[idx] || bgCol;
        const p = i * 4;
        data[p] = col.r;
        data[p + 1] = col.g;
        data[p + 2] = col.b;
        data[p + 3] = 255;
      }
    } else {
      // SCREEN 3: 64x48 multicolor blocks (4x4 pixels each)
      for (let y = 0; y < SCREEN_HEIGHT; y++) {
        const my = y >> 2;
        const rowOff = y * SCREEN_WIDTH;
        for (let x = 0; x < SCREEN_WIDTH; x++) {
          const mx = x >> 2;
          const idx = this.multiBuffer[my * 64 + mx];
          const col = idx === 0 ? bgCol : MSX_PALETTE[idx] || bgCol;
          const p = (rowOff + x) * 4;
          data[p] = col.r;
          data[p + 1] = col.g;
          data[p + 2] = col.b;
          data[p + 3] = 255;
        }
      }
    }

    // 2. Render sprites on top (SCREEN 1, 2, 3)
    if (this.screenMode >= 1) {
      const mag = this.spriteMagnify;
      const size = this.spriteSize;
      // Draw lower-priority planes first so plane 0 is on top
      for (let i = 31; i >= 0; i--) {
        const sp = this.sprites[i];
        if (!sp.visible || sp.color === 0) continue;
        const col = MSX_PALETTE[sp.color] || MSX_PALETTE[15];
        const pat = this.spritePatterns[sp.pattern] || this.spritePatterns[0];

        if (size === 8) {
          for (let py = 0; py < 8; py++) {
            const byte = pat[py];
            for (let px = 0; px < 8; px++) {
              if ((byte & (0x80 >> px)) !== 0) {
                this.stampSpritePixel(data, sp.x + px * mag, sp.y + py * mag, mag, col);
              }
            }
          }
        } else {
          // 16x16 MSX sprite pattern layout: TL(0..7), BL(8..15), TR(16..23), BR(24..31)
          for (let py = 0; py < 16; py++) {
            const leftByte = pat[py];
            const rightByte = pat[py + 16];
            for (let px = 0; px < 8; px++) {
              if ((leftByte & (0x80 >> px)) !== 0) {
                this.stampSpritePixel(data, sp.x + px * mag, sp.y + py * mag, mag, col);
              }
              if ((rightByte & (0x80 >> px)) !== 0) {
                this.stampSpritePixel(data, sp.x + (px + 8) * mag, sp.y + py * mag, mag, col);
              }
            }
          }
        }
      }
    }

    this.offscreenCtx.putImageData(this.imageData, 0, 0);

    // 3. Composite border + active screen onto main display canvas
    ctx.fillStyle = borderCol.hex;
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.offscreenCanvas, ox, oy);
  }

  private stampSpritePixel(
    data: Uint8ClampedArray,
    x: number,
    y: number,
    mag: number,
    col: { r: number; g: number; b: number }
  ): void {
    for (let dy = 0; dy < mag; dy++) {
      const sy = y + dy;
      if (sy < 0 || sy >= SCREEN_HEIGHT) continue;
      const rowOff = sy * SCREEN_WIDTH;
      for (let dx = 0; dx < mag; dx++) {
        const sx = x + dx;
        if (sx < 0 || sx >= SCREEN_WIDTH) continue;
        const p = (rowOff + sx) * 4;
        data[p] = col.r;
        data[p + 1] = col.g;
        data[p + 2] = col.b;
        data[p + 3] = 255;
      }
    }
  }

  public getSnapshot(): VdpSnapshot {
    return {
      screenMode: this.screenMode,
      fgColor: this.fgColor,
      bgColor: this.bgColor,
      borderColor: this.borderColor,
      cursorX: this.cursorX,
      cursorY: this.cursorY,
      spriteSize: this.spriteSize,
      activeSprites: this.sprites.filter((s) => s.visible).length,
      sprites: this.sprites.map((s) => ({ ...s })),
      spritePatterns: this.spritePatterns.slice(0, 12).map((p) => new Uint8Array(p)),
    };
  }
}
