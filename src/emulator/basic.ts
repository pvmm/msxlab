import { MsxPsg } from './psg';
import { MsxVdp } from './vdp';
import { HardwareInputState, SpeedPreset } from '../types/msx';

type Val = number | string;

interface ProgramLine {
  lineNum: number;
  text: string;
}

interface ForFrame {
  varName: string;
  endVal: number;
  stepVal: number;
  lineIdx: number;
  stmtIdx: number;
}

interface WhileFrame {
  condText: string;
  lineIdx: number;
  stmtIdx: number;
}

interface GosubFrame {
  lineIdx: number;
  stmtIdx: number;
}

interface ArrayEntry {
  dims: number[];
  data: Val[];
}

export interface BasicCallbacks {
  onOutput?: (msg: string, kind?: 'info' | 'output' | 'error' | 'system', line?: number) => void;
  onStatusChange?: (status: 'idle' | 'running' | 'paused' | 'waiting_input' | 'error') => void;
  onScreenDirty?: () => void;
}

export class MsxBasicError extends Error {
  public lineNum?: number;
  constructor(message: string, lineNum?: number) {
    super(lineNum !== undefined ? `${message} in ${lineNum}` : message);
    this.lineNum = lineNum;
  }
}

// Renumber utility for MSX BASIC source code
export function renumberBasic(source: string, start = 10, step = 10): string {
  const rawLines = source.replace(/\r\n/g, '\n').split('\n');
  const map = new Map<number, number>();
  let nextNum = start;

  const parsed = rawLines.map((line) => {
    const m = line.match(/^\s*(\d+)(\s*)(.*)$/);
    if (m) {
      const oldNum = parseInt(m[1], 10);
      const newNum = nextNum;
      nextNum += step;
      map.set(oldNum, newNum);
      return { isNumbered: true, newNum, sep: m[2] || ' ', body: m[3] };
    }
    return { isNumbered: false, raw: line };
  });

  const replaceTargets = (code: string): string => {
    // Only replace outside quoted strings and REM/' comments
    let out = '';
    let i = 0;
    while (i < code.length) {
      const ch = code[i];
      if (ch === '"') {
        const end = code.indexOf('"', i + 1);
        if (end === -1) {
          out += code.slice(i);
          break;
        }
        out += code.slice(i, end + 1);
        i = end + 1;
        continue;
      }
      if (ch === "'") {
        out += code.slice(i);
        break;
      }
      const remMatch = code.slice(i).match(/^(\b(?:GOTO|GOSUB|THEN|ELSE|RESTORE|RESUME)\b\s*)(\d+(?:\s*,\s*\d+)*)/i);
      if (remMatch) {
        const prefix = remMatch[1];
        const nums = remMatch[2].replace(/\d+/g, (nStr) => {
          const old = parseInt(nStr, 10);
          return map.has(old) ? String(map.get(old)!) : nStr;
        });
        out += prefix + nums;
        i += remMatch[0].length;
        continue;
      }
      out += ch;
      i++;
    }
    return out;
  };

  return parsed
    .map((p) => {
      if (!p.isNumbered) return p.raw;
      return `${p.newNum}${p.sep}${replaceTargets(p.body!)}`;
    })
    .join('\n');
}

export class MsxBasicInterpreter {
  private vdp: MsxVdp;
  private psg: MsxPsg;
  private input: HardwareInputState;
  private cb: BasicCallbacks;

  private lines: ProgramLine[] = [];
  private lineMap = new Map<number, number>();
  private vars = new Map<string, Val>();
  private arrays = new Map<string, ArrayEntry>();
  private forStack: ForFrame[] = [];
  private whileStack: WhileFrame[] = [];
  private gosubStack: GosubFrame[] = [];
  private dataItems: Val[] = [];
  private dataPtr = 0;

  private curLineIdx = 0;
  private curStmtIdx = 0;
  private running = false;
  private paused = false;
  private waitingInput = false;
  private inputPrompt = '';
  private inputBuffer = '';
  private inputResolve: ((line: string) => void) | null = null;
  private speed: SpeedPreset = '1x';
  private startTime = performance.now();
  private spriteCallbackLine: number | null = null;
  private lastSpriteCheck = false;
  private runToken = 0;
  private rngSeed = 1234567;
  private fnDefs = new Map<string, { param: string; expr: string }>();

  constructor(vdp: MsxVdp, psg: MsxPsg, input: HardwareInputState, cb: BasicCallbacks = {}) {
    this.vdp = vdp;
    this.psg = psg;
    this.input = input;
    this.cb = cb;
  }

  public setSpeed(speed: SpeedPreset): void {
    this.speed = speed;
  }

  public isRunning(): boolean {
    return this.running;
  }

  public isWaitingInput(): boolean {
    return this.waitingInput;
  }

  public pause(): void {
    if (this.running && !this.paused) {
      this.paused = true;
      this.cb.onStatusChange?.('paused');
    }
  }

  public resume(): void {
    if (this.running && this.paused) {
      this.paused = false;
      this.cb.onStatusChange?.(this.waitingInput ? 'waiting_input' : 'running');
    }
  }

  public stop(silent = false): void {
    this.runToken++;
    this.running = false;
    this.paused = false;
    this.waitingInput = false;
    this.psg.stopAll();
    if (this.inputResolve) {
      const r = this.inputResolve;
      this.inputResolve = null;
      r('');
    }
    if (!silent) {
      this.cb.onStatusChange?.('idle');
    }
  }

  public submitKeyForInput(key: string): boolean {
    if (!this.waitingInput || !this.inputResolve) return false;
    if (key === 'Enter') {
      this.vdp.print('\n');
      const resolve = this.inputResolve;
      const result = this.inputBuffer;
      this.inputResolve = null;
      this.waitingInput = false;
      this.inputBuffer = '';
      this.cb.onStatusChange?.('running');
      this.cb.onScreenDirty?.();
      resolve(result);
      return true;
    }
    if (key === 'Backspace') {
      if (this.inputBuffer.length > 0) {
        this.inputBuffer = this.inputBuffer.slice(0, -1);
        this.vdp.putChar('\b');
        this.cb.onScreenDirty?.();
      }
      return true;
    }
    if (key.length === 1) {
      this.inputBuffer += key;
      this.vdp.putChar(key);
      this.cb.onScreenDirty?.();
      return true;
    }
    return false;
  }

  public loadSource(source: string): void {
    const rawLines = source.replace(/\r\n/g, '\n').split('\n');
    const parsed: ProgramLine[] = [];
    let autoNum = 10;

    for (const raw of rawLines) {
      const trimmed = raw.trim();
      if (!trimmed) continue;
      const m = trimmed.match(/^(\d+)\s*(.*)$/);
      if (m) {
        const lineNum = parseInt(m[1], 10);
        const body = m[2];
        const existingIdx = parsed.findIndex((p) => p.lineNum === lineNum);
        if (body.length === 0) {
          if (existingIdx >= 0) parsed.splice(existingIdx, 1);
        } else if (existingIdx >= 0) {
          parsed[existingIdx].text = body;
        } else {
          parsed.push({ lineNum, text: body });
        }
        autoNum = Math.max(autoNum, lineNum + 10);
      } else {
        // Support unnumbered BASIC lines gracefully by auto-numbering them
        parsed.push({ lineNum: autoNum, text: trimmed });
        autoNum += 10;
      }
    }

    parsed.sort((a, b) => a.lineNum - b.lineNum);
    this.lines = parsed;
    this.lineMap.clear();
    this.lines.forEach((l, idx) => this.lineMap.set(l.lineNum, idx));
    this.collectData();
  }

  private clearRuntimeState(): void {
    this.vars.clear();
    this.arrays.clear();
    this.forStack = [];
    this.whileStack = [];
    this.gosubStack = [];
    this.fnDefs.clear();
    this.dataPtr = 0;
    this.curLineIdx = 0;
    this.curStmtIdx = 0;
    this.startTime = performance.now();
    this.spriteCallbackLine = null;
    this.lastSpriteCheck = false;
    this.collectData();
  }

  private collectData(): void {
    this.dataItems = [];
    for (const line of this.lines) {
      const stmts = this.splitStatements(line.text);
      for (const stmt of stmts) {
        const m = stmt.trim().match(/^DATA\b(.*)$/i);
        if (m) {
          const parts = this.splitArgs(m[1]);
          for (const p of parts) {
            const t = p.trim();
            if (t.startsWith('"') && t.endsWith('"')) {
              this.dataItems.push(t.slice(1, -1));
            } else if (/^&H[0-9A-F]+$/i.test(t)) {
              this.dataItems.push(parseInt(t.slice(2), 16));
            } else if (/^&B[01]+$/i.test(t)) {
              this.dataItems.push(parseInt(t.slice(2), 2));
            } else if (/^[+-]?\d+(\.\d+)?(E[+-]?\d+)?$/i.test(t)) {
              this.dataItems.push(parseFloat(t));
            } else {
              this.dataItems.push(t);
            }
          }
        }
      }
    }
  }

  public async run(source: string): Promise<void> {
    this.stop(true);
    this.psg.unlock();
    this.vdp.reset(false);
    this.loadSource(source);
    this.clearRuntimeState();

    if (this.lines.length === 0) {
      this.vdp.printLine('Ok');
      this.cb.onScreenDirty?.();
      this.cb.onStatusChange?.('idle');
      return;
    }

    const token = ++this.runToken;
    this.running = true;
    this.paused = false;
    this.cb.onStatusChange?.('running');
    this.cb.onOutput?.(`Running ${this.lines.length} BASIC lines`, 'system');

    await this.executionLoop(token);
  }

  public async executeDirect(command: string): Promise<void> {
    const trimmed = command.trim();
    if (!trimmed) return;
    this.psg.unlock();

    const upper = trimmed.toUpperCase();
    if (upper === 'LIST') {
      if (this.lines.length === 0) {
        this.vdp.printLine('Ok');
      } else {
        for (const l of this.lines.slice(0, 22)) {
          this.vdp.printLine(`${l.lineNum} ${l.text}`);
        }
        this.vdp.printLine('Ok');
      }
      this.cb.onScreenDirty?.();
      return;
    }
    if (upper === 'NEW') {
      this.stop(true);
      this.lines = [];
      this.clearRuntimeState();
      this.vdp.reset(false);
      this.vdp.printLine('Ok');
      this.cb.onScreenDirty?.();
      return;
    }
    if (upper === 'RUN') {
      const src = this.lines.map((l) => `${l.lineNum} ${l.text}`).join('\n');
      await this.run(src);
      return;
    }

    const token = this.runToken;
    try {
      const stmts = this.splitStatements(trimmed);
      for (const s of stmts) {
        await this.execStatement(s.trim(), 0, token);
      }
      if (!this.running) {
        this.vdp.printLine('Ok');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.vdp.printLine(msg);
      this.cb.onOutput?.(msg, 'error');
    }
    this.cb.onScreenDirty?.();
  }

  private async executionLoop(token: number): Promise<void> {
    let stmtCount = 0;
    let frameStart = performance.now();

    const budgetMs = () => (this.speed === '1x' ? 12 : this.speed === '4x' ? 18 : 28);
    const maxOps = () => (this.speed === '1x' ? 180 : this.speed === '4x' ? 1200 : 6000);

    try {
      while (this.running && token === this.runToken) {
        if (this.paused) {
          await new Promise((r) => setTimeout(r, 40));
          frameStart = performance.now();
          continue;
        }

        if (this.curLineIdx < 0 || this.curLineIdx >= this.lines.length) {
          break;
        }

        const line = this.lines[this.curLineIdx];
        const stmts = this.splitStatements(line.text);

        if (this.curStmtIdx >= stmts.length) {
          this.curLineIdx++;
          this.curStmtIdx = 0;
          continue;
        }

        const stmt = stmts[this.curStmtIdx].trim();
        const prevLine = this.curLineIdx;
        const prevStmt = this.curStmtIdx;

        if (stmt.length > 0) {
          await this.execStatement(stmt, line.lineNum, token);
        }

        if (!this.running || token !== this.runToken) break;

        // Advance if the statement didn't jump
        if (this.curLineIdx === prevLine && this.curStmtIdx === prevStmt) {
          this.curStmtIdx++;
        }

        // Check sprite collision interrupt
        if (this.spriteCallbackLine !== null) {
          const hit = this.vdp.checkSpriteCollisions();
          if (hit && !this.lastSpriteCheck) {
            const target = this.lineMap.get(this.spriteCallbackLine);
            if (target !== undefined) {
              this.gosubStack.push({ lineIdx: this.curLineIdx, stmtIdx: this.curStmtIdx });
              this.curLineIdx = target;
              this.curStmtIdx = 0;
            }
          }
          this.lastSpriteCheck = hit;
        }

        stmtCount++;
        if (stmtCount >= maxOps() || performance.now() - frameStart >= budgetMs()) {
          this.cb.onScreenDirty?.();
          await new Promise<void>((resolve) => {
            if (this.speed === 'max') {
              setTimeout(resolve, 0);
            } else {
              requestAnimationFrame(() => resolve());
            }
          });
          stmtCount = 0;
          frameStart = performance.now();
        }
      }

      if (token === this.runToken) {
        this.running = false;
        this.cb.onScreenDirty?.();
        if (this.vdp.screenMode === 0) {
          this.vdp.printLine('Ok');
        }
        this.cb.onOutput?.('Program finished', 'system');
        this.cb.onStatusChange?.('idle');
      }
    } catch (err) {
      if (token !== this.runToken) return;
      this.running = false;
      this.psg.stopAll();
      const basicErr = err instanceof MsxBasicError ? err : new MsxBasicError(String(err));
      this.vdp.printLine(basicErr.message);
      this.cb.onOutput?.(basicErr.message, 'error', basicErr.lineNum);
      this.cb.onScreenDirty?.();
      this.cb.onStatusChange?.('error');
    }
  }

  private splitStatements(lineText: string): string[] {
    const out: string[] = [];
    let cur = '';
    let inStr = false;
    let i = 0;

    while (i < lineText.length) {
      const ch = lineText[i];
      if (ch === '"') {
        inStr = !inStr;
        cur += ch;
        i++;
        continue;
      }
      if (!inStr) {
        if (ch === "'") {
          break; // Inline comment to end of line
        }
        // Check if starting a REM statement
        if (cur.trim().length === 0 && /^REM\b/i.test(lineText.slice(i))) {
          break;
        }
        // If we encounter THEN/ELSE, keep remainder together so IF executes its entire branch
        const wordMatch = lineText.slice(i).match(/^(IF)\b/i);
        if (wordMatch && cur.trim().length === 0) {
          cur += lineText.slice(i);
          break;
        }
        if (ch === ':') {
          out.push(cur);
          cur = '';
          i++;
          continue;
        }
      }
      cur += ch;
      i++;
    }
    if (cur.trim().length > 0) out.push(cur);
    return out;
  }

  private splitArgs(str: string): string[] {
    const out: string[] = [];
    let cur = '';
    let depth = 0;
    let inStr = false;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === '"') inStr = !inStr;
      if (!inStr) {
        if (ch === '(') depth++;
        else if (ch === ')') depth = Math.max(0, depth - 1);
        else if (ch === ',' && depth === 0) {
          out.push(cur);
          cur = '';
          continue;
        }
      }
      cur += ch;
    }
    if (cur.length > 0 || str.endsWith(',')) out.push(cur);
    return out;
  }

  private findTopLevelKeyword(str: string, keyword: string): number {
    let inStr = false;
    let depth = 0;
    const kwUpper = keyword.toUpperCase();
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === '"') inStr = !inStr;
      if (inStr) continue;
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (depth === 0) {
        const beforeOk = i === 0 || !/[A-Za-z0-9_$]/.test(str[i - 1]);
        if (beforeOk && str.slice(i, i + kwUpper.length).toUpperCase() === kwUpper) {
          const afterIdx = i + kwUpper.length;
          const afterOk = afterIdx >= str.length || !/[A-Za-z0-9_$]/.test(str[afterIdx]);
          if (afterOk) return i;
        }
      }
    }
    return -1;
  }

  private async execStatement(stmt: string, lineNum: number, token: number): Promise<void> {
    if (!stmt || stmt.startsWith("'")) return;
    if (/^REM\b/i.test(stmt)) return;

    // Leading ? shorthand for PRINT
    let s = stmt;
    if (s.startsWith('?')) {
      s = 'PRINT ' + s.slice(1);
    }

    // Two-word keywords first
    const putSpriteMatch = s.match(/^PUT\s+SPRITE\b(.*)$/i);
    if (putSpriteMatch) {
      this.execPutSprite(putSpriteMatch[1], lineNum);
      return;
    }
    const lineInputMatch = s.match(/^LINE\s+INPUT\b(.*)$/i);
    if (lineInputMatch) {
      await this.execInput(lineInputMatch[1], true, lineNum, token);
      return;
    }
    const onSpriteMatch = s.match(/^ON\s+SPRITE\s+GOSUB\s+(\d+)/i);
    if (onSpriteMatch) {
      this.spriteCallbackLine = parseInt(onSpriteMatch[1], 10);
      return;
    }
    if (/^SPRITE\s+ON\b/i.test(s) || /^SPRITE\s+OFF\b/i.test(s) || /^KEY\s+OFF\b/i.test(s) || /^KEY\s+ON\b/i.test(s)) {
      return;
    }
    const defFnMatch = s.match(/^DEF\s+(FN[A-Z0-9_]*)\s*\(([^)]+)\)\s*=\s*(.+)$/i);
    if (defFnMatch) {
      this.fnDefs.set(defFnMatch[1].toUpperCase(), {
        param: defFnMatch[2].trim().toUpperCase(),
        expr: defFnMatch[3].trim(),
      });
      return;
    }
    if (/^DEF(INT|SNG|DBL|STR)\b/i.test(s) || /^CLEAR\b/i.test(s) || /^WIDTH\b/i.test(s)) {
      return;
    }

    // SPRITE$(n) = expr
    const spriteDefMatch = s.match(/^SPRITE\$\s*\((.+?)\)\s*=\s*(.+)$/i);
    if (spriteDefMatch) {
      const idx = this.evalNum(spriteDefMatch[1], lineNum);
      const data = String(this.evalExpr(spriteDefMatch[2], lineNum));
      this.vdp.setSpritePattern(idx, data);
      return;
    }

    // Match single leading command keyword
    const kwMatch = s.match(/^([A-Z]+)\b(.*)$/i);
    const kw = kwMatch ? kwMatch[1].toUpperCase() : '';
    const rest = kwMatch ? kwMatch[2].trim() : '';

    switch (kw) {
      case 'LET':
        this.execAssignment(rest, lineNum);
        return;
      case 'PRINT':
        this.execPrint(rest, lineNum);
        return;
      case 'CLS':
        this.vdp.cls();
        this.cb.onScreenDirty?.();
        return;
      case 'LOCATE': {
        const args = this.splitArgs(rest);
        const x = args[0]?.trim() ? this.evalNum(args[0], lineNum) : undefined;
        const y = args[1]?.trim() ? this.evalNum(args[1], lineNum) : undefined;
        this.vdp.locate(x, y);
        return;
      }
      case 'SCREEN': {
        const args = this.splitArgs(rest);
        const mode = args[0]?.trim() ? this.evalNum(args[0], lineNum) : 0;
        const sp = args[1]?.trim() ? this.evalNum(args[1], lineNum) : undefined;
        this.vdp.setScreenMode(mode, sp);
        this.cb.onScreenDirty?.();
        return;
      }
      case 'COLOR': {
        if (/^SPRITE/i.test(rest)) return;
        const args = this.splitArgs(rest);
        const fg = args[0]?.trim() ? this.evalNum(args[0], lineNum) : undefined;
        const bg = args[1]?.trim() ? this.evalNum(args[1], lineNum) : undefined;
        const bd = args[2]?.trim() ? this.evalNum(args[2], lineNum) : undefined;
        this.vdp.setColor(fg, bg, bd);
        this.cb.onScreenDirty?.();
        return;
      }
      case 'GOTO': {
        const targetLine = this.evalNum(rest, lineNum);
        const idx = this.lineMap.get(targetLine);
        if (idx === undefined) throw new MsxBasicError('Undefined line number', lineNum);
        this.curLineIdx = idx;
        this.curStmtIdx = 0;
        return;
      }
      case 'GOSUB': {
        const targetLine = this.evalNum(rest, lineNum);
        const idx = this.lineMap.get(targetLine);
        if (idx === undefined) throw new MsxBasicError('Undefined line number', lineNum);
        this.gosubStack.push({ lineIdx: this.curLineIdx, stmtIdx: this.curStmtIdx + 1 });
        this.curLineIdx = idx;
        this.curStmtIdx = 0;
        return;
      }
      case 'RETURN': {
        const frame = this.gosubStack.pop();
        if (!frame) throw new MsxBasicError('RETURN without GOSUB', lineNum);
        this.curLineIdx = frame.lineIdx;
        this.curStmtIdx = frame.stmtIdx;
        return;
      }
      case 'ON': {
        const gotoIdx = this.findTopLevelKeyword(rest, 'GOTO');
        const gosubIdx = this.findTopLevelKeyword(rest, 'GOSUB');
        const isGosub = gosubIdx >= 0 && (gotoIdx < 0 || gosubIdx < gotoIdx);
        const splitPos = isGosub ? gosubIdx : gotoIdx;
        if (splitPos < 0) return;
        const expr = rest.slice(0, splitPos).trim();
        const kwLen = isGosub ? 5 : 4;
        const targets = this.splitArgs(rest.slice(splitPos + kwLen));
        const val = Math.floor(this.evalNum(expr, lineNum));
        if (val >= 1 && val <= targets.length) {
          const targetNum = Math.floor(this.evalNum(targets[val - 1], lineNum));
          const idx = this.lineMap.get(targetNum);
          if (idx === undefined) throw new MsxBasicError('Undefined line number', lineNum);
          if (isGosub) {
            this.gosubStack.push({ lineIdx: this.curLineIdx, stmtIdx: this.curStmtIdx + 1 });
          }
          this.curLineIdx = idx;
          this.curStmtIdx = 0;
        }
        return;
      }
      case 'IF': {
        await this.execIf(rest, lineNum, token);
        return;
      }
      case 'FOR': {
        this.execFor(rest, lineNum);
        return;
      }
      case 'NEXT': {
        this.execNext(rest, lineNum);
        return;
      }
      case 'WHILE': {
        const cond = this.evalNum(rest, lineNum);
        if (cond !== 0) {
          this.whileStack.push({ condText: rest, lineIdx: this.curLineIdx, stmtIdx: this.curStmtIdx + 1 });
        } else {
          this.skipToWend(lineNum);
        }
        return;
      }
      case 'WEND': {
        const frame = this.whileStack[this.whileStack.length - 1];
        if (!frame) throw new MsxBasicError('WEND without WHILE', lineNum);
        const cond = this.evalNum(frame.condText, lineNum);
        if (cond !== 0) {
          this.curLineIdx = frame.lineIdx;
          this.curStmtIdx = frame.stmtIdx;
        } else {
          this.whileStack.pop();
        }
        return;
      }
      case 'DIM': {
        const defs = this.splitArgs(rest);
        for (const d of defs) {
          const m = d.trim().match(/^([A-Z][A-Z0-9_]*\$?)\s*\((.+)\)$/i);
          if (!m) throw new MsxBasicError('Syntax error', lineNum);
          const name = m[1].toUpperCase();
          const dims = this.splitArgs(m[2]).map((e) => Math.floor(this.evalNum(e, lineNum)) + 1);
          const total = dims.reduce((a, b) => a * b, 1);
          const defVal: Val = name.endsWith('$') ? '' : 0;
          this.arrays.set(name, { dims, data: new Array<Val>(total).fill(defVal) });
        }
        return;
      }
      case 'DATA':
        return;
      case 'READ': {
        const targets = this.splitArgs(rest);
        for (const t of targets) {
          if (this.dataPtr >= this.dataItems.length) {
            throw new MsxBasicError('Out of DATA', lineNum);
          }
          const val = this.dataItems[this.dataPtr++];
          this.assignTarget(t.trim(), val, lineNum);
        }
        return;
      }
      case 'RESTORE': {
        if (!rest) {
          this.dataPtr = 0;
        } else {
          const targetLine = Math.floor(this.evalNum(rest, lineNum));
          this.dataPtr = 0;
          for (const line of this.lines) {
            if (line.lineNum >= targetLine) break;
            const stmts = this.splitStatements(line.text);
            for (const st of stmts) {
              const m = st.trim().match(/^DATA\b(.*)$/i);
              if (m) this.dataPtr += this.splitArgs(m[1]).length;
            }
          }
        }
        return;
      }
      case 'SWAP': {
        const args = this.splitArgs(rest);
        if (args.length !== 2) throw new MsxBasicError('Syntax error', lineNum);
        const v1 = this.evalExpr(args[0], lineNum);
        const v2 = this.evalExpr(args[1], lineNum);
        this.assignTarget(args[0].trim(), v2, lineNum);
        this.assignTarget(args[1].trim(), v1, lineNum);
        return;
      }
      case 'INPUT':
        await this.execInput(rest, false, lineNum, token);
        return;
      case 'POKE': {
        const args = this.splitArgs(rest);
        if (args.length >= 2) {
          const addr = Math.floor(this.evalNum(args[0], lineNum)) & 0xffff;
          const val = Math.floor(this.evalNum(args[1], lineNum)) & 0xff;
          this.vdp.ram[addr] = val;
        }
        return;
      }
      case 'VPOKE': {
        const args = this.splitArgs(rest);
        if (args.length >= 2) {
          this.vdp.vpoke(this.evalNum(args[0], lineNum), this.evalNum(args[1], lineNum));
        }
        return;
      }
      case 'VDP': {
        return;
      }
      case 'PSET':
      case 'PRESET': {
        const args = this.parseGraphicsPoint(rest, lineNum);
        const color = args.restArgs[0]?.trim() ? this.evalNum(args.restArgs[0], lineNum) : undefined;
        if (kw === 'PSET') this.vdp.pset(args.x, args.y, color);
        else this.vdp.preset(args.x, args.y, color);
        return;
      }
      case 'LINE': {
        this.execLine(rest, lineNum);
        return;
      }
      case 'CIRCLE': {
        this.execCircle(rest, lineNum);
        return;
      }
      case 'PAINT': {
        const pt = this.parseGraphicsPoint(rest, lineNum);
        const fill = pt.restArgs[0]?.trim() ? this.evalNum(pt.restArgs[0], lineNum) : undefined;
        const border = pt.restArgs[1]?.trim() ? this.evalNum(pt.restArgs[1], lineNum) : undefined;
        this.vdp.paint(pt.x, pt.y, fill, border);
        return;
      }
      case 'DRAW': {
        const cmd = String(this.evalExpr(rest, lineNum));
        this.vdp.drawCommand(cmd);
        return;
      }
      case 'BEEP':
        this.psg.beep();
        return;
      case 'SOUND': {
        const args = this.splitArgs(rest);
        if (args.length >= 2) {
          this.psg.writeReg(this.evalNum(args[0], lineNum), this.evalNum(args[1], lineNum));
        }
        return;
      }
      case 'PLAY': {
        const channels = this.splitArgs(rest).map((c) => String(this.evalExpr(c, lineNum)));
        const durMs = this.psg.playMml(channels);
        if (durMs > 0) {
          // Wait briefly so sequential PLAY statements compose songs naturally
          const waitUntil = performance.now() + Math.min(durMs, 60000);
          while (this.running && token === this.runToken && performance.now() < waitUntil) {
            await new Promise((r) => setTimeout(r, 30));
          }
        }
        return;
      }
      case 'SLEEP':
      case 'PAUSE': {
        const ms = Math.max(0, Math.min(10000, this.evalNum(rest, lineNum)));
        await new Promise((r) => setTimeout(r, ms));
        return;
      }
      case 'TIME': {
        // TIME = expr resets timer
        const m = rest.match(/^=\s*(.+)$/);
        if (m) {
          const ticks = this.evalNum(m[1], lineNum);
          this.startTime = performance.now() - (ticks / 60) * 1000;
        }
        return;
      }
      case 'END':
      case 'STOP':
        this.running = false;
        return;
      default:
        // Assignment (var = expr)
        if (s.includes('=')) {
          this.execAssignment(s, lineNum);
          return;
        }
        throw new MsxBasicError(`Syntax error (${s})`, lineNum);
    }
  }

  private execPrint(rest: string, lineNum: number): void {
    if (!rest) {
      this.vdp.putChar('\n');
      return;
    }

    // Tokenize print items separated by ; or ,
    let i = 0;
    let newline = true;
    while (i < rest.length) {
      while (i < rest.length && rest[i] === ' ') i++;
      if (i >= rest.length) break;

      if (rest[i] === ';') {
        newline = false;
        i++;
        continue;
      }
      if (rest[i] === ',') {
        const nextZone = (Math.floor(this.vdp.cursorX / 14) + 1) * 14;
        if (nextZone >= this.vdp.textCols) this.vdp.putChar('\n');
        else this.vdp.cursorX = nextZone;
        newline = false;
        i++;
        continue;
      }

      // Extract expression until top-level ; or ,
      let expr = '';
      let depth = 0;
      let inStr = false;
      while (i < rest.length) {
        const ch = rest[i];
        if (ch === '"') inStr = !inStr;
        if (!inStr) {
          if (ch === '(') depth++;
          else if (ch === ')') depth = Math.max(0, depth - 1);
          else if (depth === 0 && (ch === ';' || ch === ',')) break;
        }
        expr += ch;
        i++;
      }

      newline = true;
      const e = expr.trim();
      if (!e) continue;

      const tabMatch = e.match(/^TAB\s*\((.+)\)$/i);
      if (tabMatch) {
        const col = Math.max(0, Math.min(this.vdp.textCols - 1, Math.floor(this.evalNum(tabMatch[1], lineNum))));
        while (this.vdp.cursorX < col) this.vdp.putChar(' ');
        continue;
      }
      const spcMatch = e.match(/^SPC\s*\((.+)\)$/i);
      if (spcMatch) {
        const count = Math.max(0, Math.floor(this.evalNum(spcMatch[1], lineNum)));
        this.vdp.print(' '.repeat(count));
        continue;
      }

      const val = this.evalExpr(e, lineNum);
      if (typeof val === 'number') {
        const formatted = Number.isInteger(val) ? String(val) : String(Number(val.toPrecision(7)));
        this.vdp.print(val >= 0 ? ` ${formatted} ` : `${formatted} `);
      } else {
        this.vdp.print(val);
      }
    }

    if (newline) this.vdp.putChar('\n');
  }

  private async execIf(rest: string, lineNum: number, token: number): Promise<void> {
    const thenIdx = this.findTopLevelKeyword(rest, 'THEN');
    const gotoIdx = this.findTopLevelKeyword(rest, 'GOTO');
    let condStr = '';
    let branchStart = '';

    if (thenIdx >= 0 && (gotoIdx < 0 || thenIdx < gotoIdx)) {
      condStr = rest.slice(0, thenIdx).trim();
      branchStart = rest.slice(thenIdx + 4).trim();
    } else if (gotoIdx >= 0) {
      condStr = rest.slice(0, gotoIdx).trim();
      branchStart = 'GOTO ' + rest.slice(gotoIdx + 4).trim();
    } else {
      throw new MsxBasicError('IF without THEN', lineNum);
    }

    // Split top-level ELSE outside strings
    let thenPart = branchStart;
    let elsePart = '';
    const elseIdx = this.findTopLevelKeyword(branchStart, 'ELSE');
    if (elseIdx >= 0) {
      thenPart = branchStart.slice(0, elseIdx).trim();
      elsePart = branchStart.slice(elseIdx + 4).trim();
    }

    const condVal = this.evalNum(condStr, lineNum);
    const chosen = condVal !== 0 ? thenPart : elsePart;
    if (!chosen) return;

    if (/^\d+$/.test(chosen)) {
      const targetNum = parseInt(chosen, 10);
      const idx = this.lineMap.get(targetNum);
      if (idx === undefined) throw new MsxBasicError('Undefined line number', lineNum);
      this.curLineIdx = idx;
      this.curStmtIdx = 0;
      return;
    }

    const subStmts = this.splitStatements(chosen);
    const origLine = this.curLineIdx;
    const origStmt = this.curStmtIdx;
    for (const sub of subStmts) {
      if (!this.running || token !== this.runToken) break;
      await this.execStatement(sub.trim(), lineNum, token);
      if (this.curLineIdx !== origLine || this.curStmtIdx !== origStmt) {
        return; // jumped!
      }
    }
  }

  private execFor(rest: string, lineNum: number): void {
    const eqIdx = rest.indexOf('=');
    const toIdx = this.findTopLevelKeyword(rest, 'TO');
    if (eqIdx < 0 || toIdx < 0) throw new MsxBasicError('Syntax error in FOR', lineNum);
    const varName = rest.slice(0, eqIdx).trim().toUpperCase();
    const startExpr = rest.slice(eqIdx + 1, toIdx).trim();
    const afterTo = rest.slice(toIdx + 2).trim();
    const stepIdx = this.findTopLevelKeyword(afterTo, 'STEP');
    const endExpr = stepIdx >= 0 ? afterTo.slice(0, stepIdx).trim() : afterTo;
    const stepExpr = stepIdx >= 0 ? afterTo.slice(stepIdx + 4).trim() : '1';

    const startVal = this.evalNum(startExpr, lineNum);
    const endVal = this.evalNum(endExpr, lineNum);
    const stepVal = this.evalNum(stepExpr, lineNum);

    this.vars.set(varName, startVal);
    // Remove any stale loop frame for the same variable
    const existing = this.forStack.findIndex((f) => f.varName === varName);
    if (existing >= 0) this.forStack.splice(existing, 1);

    this.forStack.push({
      varName,
      endVal,
      stepVal,
      lineIdx: this.curLineIdx,
      stmtIdx: this.curStmtIdx + 1,
    });
  }

  private execNext(rest: string, lineNum: number): void {
    const names = rest ? this.splitArgs(rest).map((s) => s.trim().toUpperCase()) : [''];
    for (const name of names) {
      let idx = this.forStack.length - 1;
      if (name) {
        while (idx >= 0 && this.forStack[idx].varName !== name) idx--;
      }
      if (idx < 0) throw new MsxBasicError('NEXT without FOR', lineNum);
      const frame = this.forStack[idx];
      this.forStack.length = idx + 1;

      const cur = Number(this.vars.get(frame.varName) ?? 0);
      const next = cur + frame.stepVal;
      this.vars.set(frame.varName, next);

      const done = frame.stepVal >= 0 ? next > frame.endVal + 1e-9 : next < frame.endVal - 1e-9;
      if (!done) {
        this.curLineIdx = frame.lineIdx;
        this.curStmtIdx = frame.stmtIdx;
        return;
      } else {
        this.forStack.pop();
      }
    }
  }

  private skipToWend(lineNum: number): void {
    let depth = 1;
    let lIdx = this.curLineIdx;
    let sIdx = this.curStmtIdx + 1;
    while (lIdx < this.lines.length) {
      const stmts = this.splitStatements(this.lines[lIdx].text);
      while (sIdx < stmts.length) {
        const st = stmts[sIdx].trim().toUpperCase();
        if (/^WHILE\b/.test(st)) depth++;
        else if (/^WEND\b/.test(st)) {
          depth--;
          if (depth === 0) {
            this.curLineIdx = lIdx;
            this.curStmtIdx = sIdx + 1;
            return;
          }
        }
        sIdx++;
      }
      lIdx++;
      sIdx = 0;
    }
    throw new MsxBasicError('WHILE without WEND', lineNum);
  }

  private async execInput(rest: string, isLineInput: boolean, lineNum: number, token: number): Promise<void> {
    let prompt = '? ';
    let varsStr = rest;
    const semiIdx = rest.indexOf(';');
    if (rest.startsWith('"') && semiIdx > 0) {
      const qEnd = rest.indexOf('"', 1);
      if (qEnd > 0) {
        prompt = rest.slice(1, qEnd) + (isLineInput ? '' : '? ');
        varsStr = rest.slice(semiIdx + 1).trim();
      }
    }

    this.vdp.print(prompt);
    this.inputPrompt = prompt;
    this.inputBuffer = '';
    this.waitingInput = true;
    this.cb.onStatusChange?.('waiting_input');
    this.cb.onScreenDirty?.();

    const response = await new Promise<string>((resolve) => {
      this.inputResolve = resolve;
    });

    if (!this.running || token !== this.runToken) return;

    const targets = isLineInput ? [varsStr] : this.splitArgs(varsStr);
    const parts = isLineInput ? [response] : response.split(',');
    targets.forEach((t, i) => {
      const cleanT = t.trim();
      const raw = (parts[i] ?? '').trim();
      if (cleanT.endsWith('$')) {
        this.assignTarget(cleanT, raw, lineNum);
      } else {
        this.assignTarget(cleanT, parseFloat(raw) || 0, lineNum);
      }
    });
  }

  private execPutSprite(rest: string, lineNum: number): void {
    // PUT SPRITE plane, (x, y), color, pattern
    const args = this.splitArgs(rest);
    const plane = this.evalNum(args[0] || '0', lineNum);
    const restAfterPlane = rest.slice(rest.indexOf(',') + 1).trim();
    const pt = this.parseGraphicsPoint(restAfterPlane, lineNum);
    const color = pt.restArgs[0]?.trim() ? this.evalNum(pt.restArgs[0], lineNum) : 15;
    const pattern = pt.restArgs[1]?.trim() ? this.evalNum(pt.restArgs[1], lineNum) : plane;
    this.vdp.putSprite(plane, pt.x, pt.y, color, pattern);
  }

  private parseGraphicsPoint(str: string, lineNum: number): { x: number; y: number; restArgs: string[] } {
    let s = str.trim();
    let isStep = false;
    if (/^STEP\b/i.test(s)) {
      isStep = true;
      s = s.slice(4).trim();
    }
    if (!s.startsWith('(')) {
      const args = this.splitArgs(s);
      return { x: this.vdp.lastX, y: this.vdp.lastY, restArgs: args };
    }
    let depth = 0;
    let end = -1;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '(') depth++;
      else if (s[i] === ')') {
        depth--;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
    if (end < 0) throw new MsxBasicError('Syntax error in coordinates', lineNum);
    const inner = s.slice(1, end);
    const xy = this.splitArgs(inner);
    let x = this.evalNum(xy[0] || '0', lineNum);
    let y = this.evalNum(xy[1] || '0', lineNum);
    if (isStep) {
      x += this.vdp.lastX;
      y += this.vdp.lastY;
    }
    let after = s.slice(end + 1).trim();
    if (after.startsWith(',')) after = after.slice(1);
    return { x, y, restArgs: after ? this.splitArgs(after) : [] };
  }

  private execLine(rest: string, lineNum: number): void {
    const dashIdx = this.findTopLevelChar(rest, '-');
    let x1 = this.vdp.lastX;
    let y1 = this.vdp.lastY;
    let right = rest;
    if (dashIdx >= 0) {
      const left = rest.slice(0, dashIdx).trim();
      if (left.length > 0) {
        const pt1 = this.parseGraphicsPoint(left, lineNum);
        x1 = pt1.x;
        y1 = pt1.y;
      }
      right = rest.slice(dashIdx + 1).trim();
    }
    const pt2 = this.parseGraphicsPoint(right, lineNum);
    const color = pt2.restArgs[0]?.trim() ? this.evalNum(pt2.restArgs[0], lineNum) : undefined;
    const mode = pt2.restArgs[1]?.trim().toUpperCase();
    this.vdp.line(x1, y1, pt2.x, pt2.y, color, mode);
  }

  private execCircle(rest: string, lineNum: number): void {
    const pt = this.parseGraphicsPoint(rest, lineNum);
    const r = pt.restArgs[0]?.trim() ? this.evalNum(pt.restArgs[0], lineNum) : 10;
    const color = pt.restArgs[1]?.trim() ? this.evalNum(pt.restArgs[1], lineNum) : undefined;
    const start = pt.restArgs[2]?.trim() ? this.evalNum(pt.restArgs[2], lineNum) : undefined;
    const end = pt.restArgs[3]?.trim() ? this.evalNum(pt.restArgs[3], lineNum) : undefined;
    const aspect = pt.restArgs[4]?.trim() ? this.evalNum(pt.restArgs[4], lineNum) : undefined;
    this.vdp.circle(pt.x, pt.y, r, color, start, end, aspect);
  }

  private findTopLevelChar(s: string, target: string): number {
    let depth = 0;
    let inStr = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === '"') inStr = !inStr;
      if (inStr) continue;
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (depth === 0 && ch === target && i > 0) {
        // Ensure dash in LINE isn't unary minus on first arg
        const prev = s.slice(0, i).trim();
        if (prev.endsWith(')')) return i;
      }
    }
    return -1;
  }

  private execAssignment(stmt: string, lineNum: number): void {
    const eqIdx = stmt.indexOf('=');
    if (eqIdx < 0) throw new MsxBasicError('Syntax error', lineNum);
    const lhs = stmt.slice(0, eqIdx).trim();
    const rhs = stmt.slice(eqIdx + 1).trim();
    const val = this.evalExpr(rhs, lineNum);
    this.assignTarget(lhs, val, lineNum);
  }

  private assignTarget(lhs: string, val: Val, lineNum: number): void {
    const arrMatch = lhs.match(/^([A-Z][A-Z0-9_]*\$?)\s*\((.+)\)$/i);
    if (arrMatch) {
      const name = arrMatch[1].toUpperCase();
      const idxs = this.splitArgs(arrMatch[2]).map((e) => Math.floor(this.evalNum(e, lineNum)));
      let entry = this.arrays.get(name);
      if (!entry) {
        const dims = idxs.map(() => 11);
        const total = dims.reduce((a, b) => a * b, 1);
        entry = { dims, data: new Array<Val>(total).fill(name.endsWith('$') ? '' : 0) };
        this.arrays.set(name, entry);
      }
      const flat = this.getArrayIndex(entry, idxs, lineNum);
      entry.data[flat] = name.endsWith('$') ? String(val) : Number(val);
      return;
    }

    const name = lhs.toUpperCase();
    this.vars.set(name, name.endsWith('$') ? String(val) : Number(val));
  }

  private getArrayIndex(entry: ArrayEntry, idxs: number[], lineNum: number): number {
    let flat = 0;
    let stride = 1;
    for (let i = idxs.length - 1; i >= 0; i--) {
      if (idxs[i] < 0 || idxs[i] >= entry.dims[i]) {
        throw new MsxBasicError('Subscript out of range', lineNum);
      }
      flat += idxs[i] * stride;
      stride *= entry.dims[i];
    }
    return flat;
  }

  private evalNum(expr: string, lineNum: number): number {
    const v = this.evalExpr(expr, lineNum);
    return typeof v === 'number' ? v : parseFloat(v) || 0;
  }

  private evalExpr(raw: string, lineNum: number): Val {
    const tokens = this.tokenize(raw.trim(), lineNum);
    let pos = 0;

    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    const parseImp = (): Val => parseOr();
    const parseOr = (): Val => {
      let left = parseAnd();
      while (peek()?.type === 'kw' && (peek()!.val === 'OR' || peek()!.val === 'XOR')) {
        const op = consume()!.val;
        const right = parseAnd();
        left = op === 'OR' ? (Number(left) | Number(right)) : (Number(left) ^ Number(right));
      }
      return left;
    };
    const parseAnd = (): Val => {
      let left = parseNot();
      while (peek()?.type === 'kw' && peek()!.val === 'AND') {
        consume();
        const right = parseNot();
        left = Number(left) & Number(right);
      }
      return left;
    };
    const parseNot = (): Val => {
      if (peek()?.type === 'kw' && peek()!.val === 'NOT') {
        consume();
        return ~Math.floor(Number(parseNot()));
      }
      return parseCompare();
    };
    const parseCompare = (): Val => {
      let left = parseAdd();
      while (peek()?.type === 'op' && ['=', '<>', '><', '<', '>', '<=', '>='].includes(peek()!.val)) {
        const op = consume()!.val;
        const right = parseAdd();
        let res = false;
        if (typeof left === 'string' || typeof right === 'string') {
          const l = String(left);
          const r = String(right);
          if (op === '=') res = l === r;
          else if (op === '<>' || op === '><') res = l !== r;
          else if (op === '<') res = l < r;
          else if (op === '>') res = l > r;
          else if (op === '<=') res = l <= r;
          else if (op === '>=') res = l >= r;
        } else {
          if (op === '=') res = left === right;
          else if (op === '<>' || op === '><') res = left !== right;
          else if (op === '<') res = left < right;
          else if (op === '>') res = left > right;
          else if (op === '<=') res = left <= right;
          else if (op === '>=') res = left >= right;
        }
        left = res ? -1 : 0; // Authentic MSX BASIC true = -1, false = 0
      }
      return left;
    };
    const parseAdd = (): Val => {
      let left = parseMod();
      while (peek()?.type === 'op' && (peek()!.val === '+' || peek()!.val === '-')) {
        const op = consume()!.val;
        const right = parseMod();
        if (op === '+' && (typeof left === 'string' || typeof right === 'string')) {
          left = String(left) + String(right);
        } else {
          left = op === '+' ? Number(left) + Number(right) : Number(left) - Number(right);
        }
      }
      return left;
    };
    const parseMod = (): Val => {
      let left = parseIntDiv();
      while (peek()?.type === 'kw' && peek()!.val === 'MOD') {
        consume();
        const right = Number(parseIntDiv());
        left = right === 0 ? 0 : Math.floor(Number(left)) % Math.floor(right);
      }
      return left;
    };
    const parseIntDiv = (): Val => {
      let left = parseMul();
      while (peek()?.type === 'op' && peek()!.val === '\\') {
        consume();
        const right = Math.floor(Number(parseMul()));
        if (right === 0) throw new MsxBasicError('Division by zero', lineNum);
        left = Math.trunc(Math.floor(Number(left)) / right);
      }
      return left;
    };
    const parseMul = (): Val => {
      let left = parseUnary();
      while (peek()?.type === 'op' && (peek()!.val === '*' || peek()!.val === '/')) {
        const op = consume()!.val;
        const right = Number(parseUnary());
        if (op === '/') {
          if (right === 0) throw new MsxBasicError('Division by zero', lineNum);
          left = Number(left) / right;
        } else {
          left = Number(left) * right;
        }
      }
      return left;
    };
    const parseUnary = (): Val => {
      if (peek()?.type === 'op' && (peek()!.val === '-' || peek()!.val === '+')) {
        const op = consume()!.val;
        const v = Number(parseUnary());
        return op === '-' ? -v : v;
      }
      return parsePow();
    };
    const parsePow = (): Val => {
      let left = parsePrimary();
      if (peek()?.type === 'op' && peek()!.val === '^') {
        consume();
        const right = parseUnary();
        left = Math.pow(Number(left), Number(right));
      }
      return left;
    };
    const parsePrimary = (): Val => {
      const tok = consume();
      if (!tok) return 0;
      if (tok.type === 'num') return parseFloat(tok.val);
      if (tok.type === 'str') return tok.val;
      if (tok.type === 'op' && tok.val === '(') {
        const v = parseImp();
        if (peek()?.type === 'op' && peek()!.val === ')') consume();
        return v;
      }
      if (tok.type === 'id') {
        const name = tok.val.toUpperCase();
        // Zero-arg built-ins
        if (name === 'INKEY$') {
          return this.input.keyQueue.shift() ?? '';
        }
        if (name === 'TIME') {
          return Math.floor(((performance.now() - this.startTime) / 1000) * 60);
        }
        if (name === 'PI') return Math.PI;
        if (name === 'FRE') return 28815;

        // Call or array lookup
        if (peek()?.type === 'op' && peek()!.val === '(') {
          consume(); // '('
          const args: Val[] = [];
          if (!(peek()?.type === 'op' && peek()!.val === ')')) {
            args.push(parseImp());
            while (peek()?.type === 'op' && peek()!.val === ',') {
              consume();
              args.push(parseImp());
            }
          }
          if (peek()?.type === 'op' && peek()!.val === ')') consume();

          // Built-in functions
          const builtIn = this.callBuiltIn(name, args, lineNum);
          if (builtIn !== undefined) return builtIn;

          // User DEF FN
          const fnDef = this.fnDefs.get(name);
          if (fnDef) {
            const saved = this.vars.get(fnDef.param);
            this.vars.set(fnDef.param, args[0] ?? 0);
            const result = this.evalExpr(fnDef.expr, lineNum);
            if (saved === undefined) this.vars.delete(fnDef.param);
            else this.vars.set(fnDef.param, saved);
            return result;
          }

          // Array element lookup
          const entry = this.arrays.get(name);
          if (entry) {
            const flat = this.getArrayIndex(entry, args.map((a) => Math.floor(Number(a))), lineNum);
            return entry.data[flat];
          }
          return name.endsWith('$') ? '' : 0;
        }

        // Plain variable
        const existing = this.vars.get(name);
        if (existing !== undefined) return existing;
        return name.endsWith('$') ? '' : 0;
      }
      return 0;
    };

    return parseImp();
  }

  private callBuiltIn(name: string, args: Val[], lineNum: number): Val | undefined {
    const n = (i: number) => Number(args[i] ?? 0);
    const s = (i: number) => String(args[i] ?? '');
    switch (name) {
      case 'ABS': return Math.abs(n(0));
      case 'INT': return Math.floor(n(0));
      case 'FIX': return Math.trunc(n(0));
      case 'SGN': return n(0) > 0 ? 1 : n(0) < 0 ? -1 : 0;
      case 'SQR': return Math.sqrt(Math.max(0, n(0)));
      case 'SIN': return Math.sin(n(0));
      case 'COS': return Math.cos(n(0));
      case 'TAN': return Math.tan(n(0));
      case 'ATN': return Math.atan(n(0));
      case 'LOG': return Math.log(Math.max(1e-12, n(0)));
      case 'EXP': return Math.exp(n(0));
      case 'CINT': return Math.round(n(0));
      case 'RND': {
        if (n(0) < 0) this.rngSeed = Math.abs(Math.floor(n(0) * 1000)) || 1;
        if (n(0) !== 0) {
          this.rngSeed = (this.rngSeed * 1664525 + 1013904223) >>> 0;
        }
        return this.rngSeed / 4294967296;
      }
      case 'LEN': return s(0).length;
      case 'ASC': return s(0).length > 0 ? s(0).charCodeAt(0) : 0;
      case 'CHR$': return String.fromCharCode(Math.floor(n(0)) & 0xff);
      case 'STR$': return n(0) >= 0 ? ` ${n(0)}` : String(n(0));
      case 'VAL': return parseFloat(s(0)) || 0;
      case 'LEFT$': return s(0).slice(0, Math.max(0, Math.floor(n(1))));
      case 'RIGHT$': {
        const count = Math.max(0, Math.floor(n(1)));
        return count === 0 ? '' : s(0).slice(-count);
      }
      case 'MID$': {
        const start = Math.max(0, Math.floor(n(1)) - 1);
        const len = args.length >= 3 ? Math.max(0, Math.floor(n(2))) : undefined;
        return len === undefined ? s(0).slice(start) : s(0).slice(start, start + len);
      }
      case 'STRING$': {
        const count = Math.max(0, Math.floor(n(0)));
        const ch = typeof args[1] === 'string' ? args[1][0] || ' ' : String.fromCharCode(Math.floor(n(1)) & 0xff);
        return ch.repeat(count);
      }
      case 'SPACE$': return ' '.repeat(Math.max(0, Math.floor(n(0))));
      case 'HEX$': return (Math.floor(n(0)) >>> 0).toString(16).toUpperCase();
      case 'OCT$': return (Math.floor(n(0)) >>> 0).toString(8);
      case 'BIN$': return (Math.floor(n(0)) >>> 0).toString(2);
      case 'INSTR': {
        const hasStart = args.length >= 3;
        const start = hasStart ? Math.max(1, Math.floor(n(0))) - 1 : 0;
        const hay = hasStart ? s(1) : s(0);
        const needle = hasStart ? s(2) : s(1);
        const idx = hay.indexOf(needle, start);
        return idx >= 0 ? idx + 1 : 0;
      }
      case 'PEEK': return this.vdp.ram[Math.floor(n(0)) & 0xffff];
      case 'VPEEK': return this.vdp.vpeek(n(0));
      case 'POINT': return this.vdp.point(n(0), n(1));
      case 'STICK': {
        const port = Math.floor(n(0));
        return port === 0 ? this.input.stick0 : this.input.stick1;
      }
      case 'STRIG': {
        const port = Math.floor(n(0));
        return (port === 0 ? this.input.strig0 : this.input.strig1) ? -1 : 0;
      }
      case 'POS': return this.vdp.cursorX;
      case 'CSRLIN': return this.vdp.cursorY;
      case 'FRE': return 28815;
      case 'TIME': return Math.floor(((performance.now() - this.startTime) / 1000) * 60);
      default:
        void lineNum;
        return undefined;
    }
  }

  private tokenize(expr: string, lineNum: number): Array<{ type: 'num' | 'str' | 'id' | 'kw' | 'op'; val: string }> {
    const out: Array<{ type: 'num' | 'str' | 'id' | 'kw' | 'op'; val: string }> = [];
    let i = 0;
    const kwSet = new Set(['AND', 'OR', 'XOR', 'NOT', 'MOD']);

    while (i < expr.length) {
      const ch = expr[i];
      if (/\s/.test(ch)) {
        i++;
        continue;
      }
      if (ch === '"') {
        let str = '';
        i++;
        while (i < expr.length && expr[i] !== '"') {
          str += expr[i++];
        }
        i++; // closing quote
        out.push({ type: 'str', val: str });
        continue;
      }
      if (ch === '&') {
        const next = (expr[i + 1] || '').toUpperCase();
        if (next === 'H') {
          i += 2;
          let hex = '';
          while (i < expr.length && /[0-9A-Fa-f]/.test(expr[i])) hex += expr[i++];
          out.push({ type: 'num', val: String(parseInt(hex || '0', 16)) });
          continue;
        }
        if (next === 'B') {
          i += 2;
          let bin = '';
          while (i < expr.length && /[01]/.test(expr[i])) bin += expr[i++];
          out.push({ type: 'num', val: String(parseInt(bin || '0', 2)) });
          continue;
        }
        if (next === 'O') {
          i += 2;
          let oct = '';
          while (i < expr.length && /[0-7]/.test(expr[i])) oct += expr[i++];
          out.push({ type: 'num', val: String(parseInt(oct || '0', 8)) });
          continue;
        }
      }
      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(expr[i + 1] || ''))) {
        let num = '';
        while (i < expr.length && /[0-9.]/.test(expr[i])) num += expr[i++];
        if ((expr[i] === 'E' || expr[i] === 'e') && /[0-9+-]/.test(expr[i + 1] || '')) {
          num += expr[i++];
          if (expr[i] === '+' || expr[i] === '-') num += expr[i++];
          while (i < expr.length && /[0-9]/.test(expr[i])) num += expr[i++];
        }
        out.push({ type: 'num', val: num });
        continue;
      }
      if (/[A-Za-z]/.test(ch)) {
        let id = '';
        while (i < expr.length && /[A-Za-z0-9_.$%#!]/.test(expr[i])) id += expr[i++];
        const up = id.toUpperCase();
        if (kwSet.has(up)) {
          out.push({ type: 'kw', val: up });
        } else {
          out.push({ type: 'id', val: up.replace(/[%#!]$/, '') });
        }
        continue;
      }
      const two = expr.slice(i, i + 2);
      if (['<=', '>=', '<>', '><'].includes(two)) {
        out.push({ type: 'op', val: two });
        i += 2;
        continue;
      }
      if ('+-*/^\\=<>(),'.includes(ch)) {
        out.push({ type: 'op', val: ch });
        i++;
        continue;
      }
      throw new MsxBasicError(`Unexpected character '${ch}'`, lineNum);
    }
    return out;
  }
}
