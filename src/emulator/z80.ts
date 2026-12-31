import { MsxPsg } from './psg';
import { MsxVdp } from './vdp';
import { HardwareInputState, Z80Registers } from '../types/msx';

export interface AsmError {
  line: number;
  message: string;
}

export interface AssembleResult {
  ok: boolean;
  bytes: Uint8Array;
  origin: number;
  symbols: Record<string, number>;
  errors: AsmError[];
  romBytes: Uint8Array;
}

// MSX1 Standard BIOS entry points
const MSX_BIOS: Record<string, number> = {
  CHKRAM: 0x0000,
  RDVRM: 0x004a,
  WRTVRM: 0x004d,
  SETRD: 0x0050,
  SETWRT: 0x0053,
  FILVRM: 0x0056,
  LDIRMV: 0x0059,
  LDIRVM: 0x005c,
  CHGMOD: 0x005f,
  CHGCLR: 0x0062,
  GICINI: 0x0090,
  WRTPSG: 0x0093,
  RDPSG: 0x0096,
  CHGET: 0x009f,
  CHPUT: 0x00a2,
  BEEP: 0x00c0,
  CLS: 0x00c3,
  POSIT: 0x00c6,
  ERAFNK: 0x00cc,
  DSPFNK: 0x00cf,
  GTSTCK: 0x00d5,
  GTTRIG: 0x00d8,
  KILBUF: 0x0156,
};

function parseNumberLiteral(raw: string, symbols: Record<string, number>): number | null {
  const s = raw.trim();
  if (!s) return null;
  if (s.startsWith("'") && s.endsWith("'") && s.length === 3) {
    return s.charCodeAt(1);
  }
  if (/^0x[0-9a-f]+$/i.test(s)) return parseInt(s.slice(2), 16);
  if (/^&H[0-9a-f]+$/i.test(s)) return parseInt(s.slice(2), 16);
  if (/^\$[0-9a-f]+$/i.test(s)) return parseInt(s.slice(1), 16);
  if (/^[0-9][0-9a-f]*H$/i.test(s)) return parseInt(s.slice(0, -1), 16);
  if (/^%[01]+$/.test(s)) return parseInt(s.slice(1), 2);
  if (/^[01]+B$/i.test(s)) return parseInt(s.slice(0, -1), 2);
  if (/^[+-]?\d+$/.test(s)) return parseInt(s, 10);
  const up = s.toUpperCase();
  if (symbols[up] !== undefined) return symbols[up];
  if (MSX_BIOS[up] !== undefined) return MSX_BIOS[up];
  return null;
}

function evalAsmExpr(raw: string, symbols: Record<string, number>, currentPc: number): number | null {
  let s = raw.trim();
  if (!s) return null;
  if (s === '$') return currentPc;
  // Simple + / - binary expression support
  const direct = parseNumberLiteral(s, symbols);
  if (direct !== null) return direct;
  const parts = s.split(/(\+|-)/).map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 3) {
    let acc = parts[0] === '$' ? currentPc : parseNumberLiteral(parts[0], symbols);
    if (acc === null) return null;
    for (let i = 1; i + 1 < parts.length; i += 2) {
      const op = parts[i];
      const rhs = parts[i + 1] === '$' ? currentPc : parseNumberLiteral(parts[i + 1], symbols);
      if (rhs === null) return null;
      acc = op === '+' ? acc + rhs : acc - rhs;
    }
    return acc;
  }
  return null;
}

function splitOperands(opStr: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuote = false;
  for (let i = 0; i < opStr.length; i++) {
    const ch = opStr[i];
    if (ch === '"' || ch === "'") inQuote = !inQuote;
    if (ch === ',' && !inQuote) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim().length > 0) out.push(cur.trim());
  return out;
}

// Lightweight 2-pass Z80 assembler supporting core MSX ROM instructions
export function assembleZ80(source: string): AssembleResult {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const symbols: Record<string, number> = { ...MSX_BIOS };
  const errors: AsmError[] = [];
  let origin = 0x4000;
  let bytes: number[] = [];

  const reg8: Record<string, number> = { B: 0, C: 1, D: 2, E: 3, H: 4, L: 5, '(HL)': 6, A: 7 };
  const reg16: Record<string, number> = { BC: 0, DE: 1, HL: 2, SP: 3 };
  const reg16Stack: Record<string, number> = { BC: 0, DE: 1, HL: 2, AF: 3 };
  const condCode: Record<string, number> = { NZ: 0, Z: 1, NC: 2, C: 3, PO: 4, PE: 5, P: 6, M: 7 };

  const stripComment = (line: string): string => {
    let inStr = false;
    let qChar = '';
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if ((ch === '"' || ch === "'") && (!inStr || ch === qChar)) {
        inStr = !inStr;
        qChar = inStr ? ch : '';
      } else if (ch === ';' && !inStr) {
        return line.slice(0, i);
      }
    }
    return line;
  };

  for (let pass = 1; pass <= 2; pass++) {
    let pc = origin;
    bytes = [];
    if (pass === 2) errors.length = 0;

    const emit = (...vals: number[]) => {
      for (const v of vals) {
        if (pass === 2) bytes.push(v & 0xff);
        pc++;
      }
    };
    const emit16 = (v: number) => emit(v & 0xff, (v >> 8) & 0xff);

    for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
      const cleaned = stripComment(lines[lineIdx]).trim();
      if (!cleaned) continue;

      let rest = cleaned;
      // Label handling
      const lblMatch = rest.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(.*)$/);
      if (lblMatch) {
        if (pass === 1) symbols[lblMatch[1].toUpperCase()] = pc;
        rest = lblMatch[2].trim();
        if (!rest) continue;
      }

      // EQU directive without colon
      const equMatch = rest.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+EQU\s+(.+)$/i);
      if (equMatch) {
        const val = evalAsmExpr(equMatch[2], symbols, pc);
        if (val !== null) symbols[equMatch[1].toUpperCase()] = val;
        else if (pass === 2) errors.push({ line: lineIdx + 1, message: `Invalid EQU expression: ${equMatch[2]}` });
        continue;
      }

      const m = rest.match(/^([A-Za-z]+)\s*(.*)$/);
      if (!m) continue;
      const mnem = m[1].toUpperCase();
      const opStr = m[2].trim();
      const ops = opStr ? splitOperands(opStr) : [];
      const u = (i: number) => (ops[i] || '').replace(/\s+/g, '').toUpperCase();
      const valOr0 = (i: number) => {
        const v = evalAsmExpr(ops[i] || '', symbols, pc);
        if (v === null && pass === 2) {
          errors.push({ line: lineIdx + 1, message: `Unknown symbol or expression '${ops[i]}'` });
        }
        return v ?? 0;
      };

      switch (mnem) {
        case 'ORG': {
          const newPc = evalAsmExpr(ops[0] || '', symbols, pc) ?? 0x4000;
          if (bytes.length === 0) origin = newPc;
          pc = newPc;
          break;
        }
        case 'DB':
        case 'DEFB': {
          for (const op of ops) {
            const t = op.trim();
            if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'") && t.length > 3)) {
              const s = t.slice(1, -1);
              for (let k = 0; k < s.length; k++) emit(s.charCodeAt(k));
            } else {
              const v = evalAsmExpr(t, symbols, pc);
              emit(v ?? 0);
            }
          }
          break;
        }
        case 'DW':
        case 'DEFW': {
          for (const op of ops) {
            emit16(evalAsmExpr(op, symbols, pc) ?? 0);
          }
          break;
        }
        case 'DS':
        case 'DEFS': {
          const count = Math.max(0, valOr0(0));
          const fill = ops[1] ? valOr0(1) : 0;
          for (let k = 0; k < count; k++) emit(fill);
          break;
        }
        case 'NOP': emit(0x00); break;
        case 'HALT': emit(0x76); break;
        case 'RET':
          if (ops.length === 0) emit(0xc9);
          else if (condCode[u(0)] !== undefined) emit(0xc0 | (condCode[u(0)] << 3));
          break;
        case 'DI': emit(0xf3); break;
        case 'EI': emit(0xfb); break;
        case 'EXX': emit(0xd9); break;
        case 'LDIR': emit(0xed, 0xb0); break;
        case 'LDDR': emit(0xed, 0xb8); break;
        case 'LDI': emit(0xed, 0xa0); break;
        case 'CPL': emit(0x2f); break;
        case 'SCF': emit(0x37); break;
        case 'CCF': emit(0x3f); break;
        case 'RLCA': emit(0x07); break;
        case 'RRCA': emit(0x0f); break;
        case 'RLA': emit(0x17); break;
        case 'RRA': emit(0x1f); break;
        case 'EX':
          if (u(0) === 'DE' && u(1) === 'HL') emit(0xeb);
          else if (u(0) === 'AF' && u(1) === "AF'") emit(0x08);
          break;
        case 'PUSH':
          if (reg16Stack[u(0)] !== undefined) emit(0xc5 | (reg16Stack[u(0)] << 4));
          else if (u(0) === 'IX') emit(0xdd, 0xe5);
          else if (u(0) === 'IY') emit(0xfd, 0xe5);
          break;
        case 'POP':
          if (reg16Stack[u(0)] !== undefined) emit(0xc1 | (reg16Stack[u(0)] << 4));
          else if (u(0) === 'IX') emit(0xdd, 0xe1);
          else if (u(0) === 'IY') emit(0xfd, 0xe1);
          break;
        case 'INC':
          if (reg8[u(0)] !== undefined) emit(0x04 | (reg8[u(0)] << 3));
          else if (reg16[u(0)] !== undefined) emit(0x03 | (reg16[u(0)] << 4));
          else if (u(0) === 'IX') emit(0xdd, 0x23);
          else if (u(0) === 'IY') emit(0xfd, 0x23);
          break;
        case 'DEC':
          if (reg8[u(0)] !== undefined) emit(0x05 | (reg8[u(0)] << 3));
          else if (reg16[u(0)] !== undefined) emit(0x0b | (reg16[u(0)] << 4));
          else if (u(0) === 'IX') emit(0xdd, 0x2b);
          else if (u(0) === 'IY') emit(0xfd, 0x2b);
          break;
        case 'ADD': {
          if (u(0) === 'HL' && reg16[u(1)] !== undefined) {
            emit(0x09 | (reg16[u(1)] << 4));
          } else {
            const rhs = ops.length === 2 ? u(1) : u(0);
            const rhsRaw = ops.length === 2 ? ops[1] : ops[0];
            if (reg8[rhs] !== undefined) emit(0x80 | reg8[rhs]);
            else {
              emit(0xc6, evalAsmExpr(rhsRaw, symbols, pc) ?? 0);
            }
          }
          break;
        }
        case 'SUB':
          if (reg8[u(0)] !== undefined) emit(0x90 | reg8[u(0)]);
          else emit(0xd6, valOr0(0));
          break;
        case 'AND':
          if (reg8[u(0)] !== undefined) emit(0xa0 | reg8[u(0)]);
          else emit(0xe6, valOr0(0));
          break;
        case 'XOR':
          if (reg8[u(0)] !== undefined) emit(0xa8 | reg8[u(0)]);
          else emit(0xee, valOr0(0));
          break;
        case 'OR':
          if (reg8[u(0)] !== undefined) emit(0xb0 | reg8[u(0)]);
          else emit(0xf6, valOr0(0));
          break;
        case 'CP':
          if (reg8[u(0)] !== undefined) emit(0xb8 | reg8[u(0)]);
          else emit(0xfe, valOr0(0));
          break;
        case 'LD': {
          const dst = u(0);
          const src = u(1);
          if (reg8[dst] !== undefined && reg8[src] !== undefined) {
            emit(0x40 | (reg8[dst] << 3) | reg8[src]);
          } else if (reg8[dst] !== undefined) {
            if (src === '(BC)' && dst === 'A') emit(0x0a);
            else if (src === '(DE)' && dst === 'A') emit(0x1a);
            else if (dst === 'A' && src.startsWith('(') && src.endsWith(')')) {
              emit(0x3a);
              emit16(evalAsmExpr(src.slice(1, -1), symbols, pc) ?? 0);
            } else {
              emit(0x06 | (reg8[dst] << 3), valOr0(1));
            }
          } else if (dst === '(BC)' && src === 'A') {
            emit(0x02);
          } else if (dst === '(DE)' && src === 'A') {
            emit(0x12);
          } else if (src === 'A' && dst.startsWith('(') && dst.endsWith(')')) {
            emit(0x32);
            emit16(evalAsmExpr(dst.slice(1, -1), symbols, pc) ?? 0);
          } else if (reg16[dst] !== undefined) {
            if (dst === 'HL' && src.startsWith('(') && src.endsWith(')')) {
              emit(0x2a);
              emit16(evalAsmExpr(src.slice(1, -1), symbols, pc) ?? 0);
            } else if (dst === 'SP' && src === 'HL') {
              emit(0xf9);
            } else {
              emit(0x01 | (reg16[dst] << 4));
              emit16(valOr0(1));
            }
          } else if (dst.startsWith('(') && dst.endsWith(')') && src === 'HL') {
            emit(0x22);
            emit16(evalAsmExpr(dst.slice(1, -1), symbols, pc) ?? 0);
          } else if (dst === 'IX') {
            emit(0xdd, 0x21);
            emit16(valOr0(1));
          } else if (dst === 'IY') {
            emit(0xfd, 0x21);
            emit16(valOr0(1));
          } else if (pass === 2) {
            errors.push({ line: lineIdx + 1, message: `Unsupported LD operands: ${ops[0]}, ${ops[1]}` });
          }
          break;
        }
        case 'JP':
          if (u(0) === '(HL)') emit(0xe9);
          else if (ops.length === 2 && condCode[u(0)] !== undefined) {
            emit(0xc2 | (condCode[u(0)] << 3));
            emit16(valOr0(1));
          } else {
            emit(0xc3);
            emit16(valOr0(0));
          }
          break;
        case 'JR': {
          if (ops.length === 2) {
            const c = u(0);
            const opc = c === 'NZ' ? 0x20 : c === 'Z' ? 0x28 : c === 'NC' ? 0x30 : c === 'C' ? 0x38 : 0x18;
            const target = evalAsmExpr(ops[1], symbols, pc) ?? pc + 2;
            emit(opc, (target - (pc + 2)) & 0xff);
          } else {
            const target = evalAsmExpr(ops[0], symbols, pc) ?? pc + 2;
            emit(0x18, (target - (pc + 2)) & 0xff);
          }
          break;
        }
        case 'DJNZ': {
          const target = evalAsmExpr(ops[0], symbols, pc) ?? pc + 2;
          emit(0x10, (target - (pc + 2)) & 0xff);
          break;
        }
        case 'CALL':
          if (ops.length === 2 && condCode[u(0)] !== undefined) {
            emit(0xc4 | (condCode[u(0)] << 3));
            emit16(valOr0(1));
          } else {
            emit(0xcd);
            emit16(valOr0(0));
          }
          break;
        case 'OUT':
          emit(0xd3, valOr0(1));
          break;
        case 'IN':
          emit(0xdb, valOr0(1));
          break;
        default:
          if (pass === 2) {
            errors.push({ line: lineIdx + 1, message: `Unknown instruction '${mnem}'` });
          }
      }
    }
  }

  // Build authentic 16KB MSX ROM cartridge image (header 'AB' at 0x4000)
  const romBytes = new Uint8Array(16384);
  const codeBytes = new Uint8Array(bytes);
  if (bytes.length >= 2 && bytes[0] === 0x41 && bytes[1] === 0x42) {
    romBytes.set(codeBytes.slice(0, 16384), 0);
  } else {
    romBytes[0] = 0x41; // 'A'
    romBytes[1] = 0x42; // 'B'
    romBytes[2] = origin & 0xff;
    romBytes[3] = (origin >> 8) & 0xff;
    const copyLen = Math.min(codeBytes.length, 16384 - 16);
    romBytes.set(codeBytes.slice(0, copyLen), 16);
  }

  return {
    ok: errors.length === 0,
    bytes: codeBytes,
    origin,
    symbols,
    errors,
    romBytes,
  };
}

// Fast Z80 Virtual CPU with MSX1 BIOS call interception
export class MsxZ80Cpu {
  private vdp: MsxVdp;
  private psg: MsxPsg;
  private input: HardwareInputState;
  private onDirty?: () => void;
  private onHalted?: (msg: string) => void;

  public regs: Z80Registers = {
    A: 0, F: 0, B: 0, C: 0, D: 0, E: 0, H: 0, L: 0,
    IX: 0, IY: 0, SP: 0xf380, PC: 0x4000, halted: false, cycles: 0,
  };

  private running = false;
  private runToken = 0;

  constructor(vdp: MsxVdp, psg: MsxPsg, input: HardwareInputState, onDirty?: () => void, onHalted?: (msg: string) => void) {
    this.vdp = vdp;
    this.psg = psg;
    this.input = input;
    this.onDirty = onDirty;
    this.onHalted = onHalted;
  }

  public stop(): void {
    this.runToken++;
    this.running = false;
  }

  public isRunning(): boolean {
    return this.running;
  }

  public loadAndRun(asm: AssembleResult): void {
    this.stop();
    this.psg.unlock();
    this.vdp.reset(false);
    this.vdp.ram.fill(0);

    let entry = asm.origin;
    if (asm.bytes.length >= 4 && asm.bytes[0] === 0x41 && asm.bytes[1] === 0x42) {
      entry = asm.bytes[2] | (asm.bytes[3] << 8);
    }
    this.vdp.ram.set(asm.bytes.slice(0, 65536 - asm.origin), asm.origin);

    this.regs = {
      A: 0, F: 0, B: 0, C: 0, D: 0, E: 0, H: 0, L: 0,
      IX: 0, IY: 0, SP: 0xf380, PC: entry, halted: false, cycles: 0,
    };

    const token = ++this.runToken;
    this.running = true;

    const tick = () => {
      if (!this.running || token !== this.runToken) return;
      for (let step = 0; step < 5000; step++) {
        if (!this.running || token !== this.runToken || this.regs.halted) break;
        this.step();
      }
      this.onDirty?.();
      if (this.regs.halted) {
        this.running = false;
        this.onHalted?.('CPU halted');
        return;
      }
      if (this.running && token === this.runToken) {
        requestAnimationFrame(tick);
      }
    };
    requestAnimationFrame(tick);
  }

  private getHL() { return (this.regs.H << 8) | this.regs.L; }
  private setHL(v: number) { this.regs.H = (v >> 8) & 0xff; this.regs.L = v & 0xff; }
  private getBC() { return (this.regs.B << 8) | this.regs.C; }
  private setBC(v: number) { this.regs.B = (v >> 8) & 0xff; this.regs.C = v & 0xff; }
  private getDE() { return (this.regs.D << 8) | this.regs.E; }
  private setDE(v: number) { this.regs.D = (v >> 8) & 0xff; this.regs.E = v & 0xff; }

  private setZ(val: number) {
    if ((val & 0xff) === 0) this.regs.F |= 0x40;
    else this.regs.F &= ~0x40;
  }
  private setFlagsAdd(a: number, b: number) {
    const sum = a + b;
    this.regs.F = 0;
    if ((sum & 0xff) === 0) this.regs.F |= 0x40;
    if (sum > 0xff) this.regs.F |= 0x01;
    if ((sum & 0x80) !== 0) this.regs.F |= 0x80;
  }
  private setFlagsSub(a: number, b: number) {
    const diff = a - b;
    this.regs.F = 0x02;
    if ((diff & 0xff) === 0) this.regs.F |= 0x40;
    if (diff < 0) this.regs.F |= 0x01;
    if ((diff & 0x80) !== 0) this.regs.F |= 0x80;
  }
  private testCond(cc: number): boolean {
    const Z = (this.regs.F & 0x40) !== 0;
    const C = (this.regs.F & 0x01) !== 0;
    const S = (this.regs.F & 0x80) !== 0;
    switch (cc) {
      case 0: return !Z;
      case 1: return Z;
      case 2: return !C;
      case 3: return C;
      case 6: return !S;
      case 7: return S;
      default: return true;
    }
  }

  private readReg8(id: number): number {
    switch (id) {
      case 0: return this.regs.B;
      case 1: return this.regs.C;
      case 2: return this.regs.D;
      case 3: return this.regs.E;
      case 4: return this.regs.H;
      case 5: return this.regs.L;
      case 6: return this.vdp.ram[this.getHL()];
      default: return this.regs.A;
    }
  }
  private writeReg8(id: number, v: number): void {
    const b = v & 0xff;
    switch (id) {
      case 0: this.regs.B = b; break;
      case 1: this.regs.C = b; break;
      case 2: this.regs.D = b; break;
      case 3: this.regs.E = b; break;
      case 4: this.regs.H = b; break;
      case 5: this.regs.L = b; break;
      case 6: this.vdp.ram[this.getHL()] = b; break;
      default: this.regs.A = b; break;
    }
  }

  private push16(v: number): void {
    this.regs.SP = (this.regs.SP - 1) & 0xffff;
    this.vdp.ram[this.regs.SP] = (v >> 8) & 0xff;
    this.regs.SP = (this.regs.SP - 1) & 0xffff;
    this.vdp.ram[this.regs.SP] = v & 0xff;
  }
  private pop16(): number {
    const lo = this.vdp.ram[this.regs.SP];
    this.regs.SP = (this.regs.SP + 1) & 0xffff;
    const hi = this.vdp.ram[this.regs.SP];
    this.regs.SP = (this.regs.SP + 1) & 0xffff;
    return (hi << 8) | lo;
  }

  private fetch8(): number {
    const v = this.vdp.ram[this.regs.PC];
    this.regs.PC = (this.regs.PC + 1) & 0xffff;
    return v;
  }
  private fetch16(): number {
    const lo = this.fetch8();
    const hi = this.fetch8();
    return (hi << 8) | lo;
  }

  private handleBiosCall(addr: number): boolean {
    switch (addr) {
      case 0x00a2: // CHPUT
        this.vdp.putChar(String.fromCharCode(this.regs.A));
        return true;
      case 0x00c3: // CLS
        this.vdp.cls();
        return true;
      case 0x00c0: // BEEP
        this.psg.beep();
        return true;
      case 0x00c6: // POSIT (H=col 1-based, L=row 1-based)
        this.vdp.locate(Math.max(0, this.regs.H - 1), Math.max(0, this.regs.L - 1));
        return true;
      case 0x005f: // CHGMOD
        this.vdp.setScreenMode(this.regs.A);
        return true;
      case 0x004d: // WRTVRM (HL=addr, A=val)
        this.vdp.vpoke(this.getHL(), this.regs.A);
        return true;
      case 0x004a: // RDVRM (HL=addr -> A)
        this.regs.A = this.vdp.vpeek(this.getHL());
        return true;
      case 0x0056: { // FILVRM (HL=addr, BC=len, A=val)
        const base = this.getHL();
        const len = this.getBC();
        for (let i = 0; i < len; i++) this.vdp.vpoke(base + i, this.regs.A);
        return true;
      }
      case 0x005c: { // LDIRVM (HL=RAM src, DE=VRAM dst, BC=len)
        const src = this.getHL();
        const dst = this.getDE();
        const len = this.getBC();
        for (let i = 0; i < len; i++) this.vdp.vpoke(dst + i, this.vdp.ram[(src + i) & 0xffff]);
        return true;
      }
      case 0x00d5: // GTSTCK
        this.regs.A = this.regs.A === 0 ? this.input.stick0 : this.input.stick1;
        return true;
      case 0x00d8: // GTTRIG
        this.regs.A = (this.regs.A === 0 ? this.input.strig0 : this.input.strig1) ? 0xff : 0x00;
        return true;
      case 0x0090: // GICINI
        this.psg.stopAll();
        return true;
      case 0x0093: // WRTPSG (A=reg, E=val)
        this.psg.writeReg(this.regs.A, this.regs.E);
        return true;
      case 0x009f: // CHGET
        this.regs.A = (this.input.keyQueue.shift() || '\0').charCodeAt(0);
        return true;
      default:
        return false;
    }
  }

  public step(): void {
    const op = this.fetch8();
    this.regs.cycles += 4;

    if (op === 0x00) return; // NOP
    if (op === 0x76) { this.regs.halted = true; return; } // HALT

    // LD r, r' (0x40..0x7F)
    if (op >= 0x40 && op <= 0x7f) {
      this.writeReg8((op >> 3) & 7, this.readReg8(op & 7));
      return;
    }
    // LD r, n
    if ((op & 0xc7) === 0x06) {
      this.writeReg8((op >> 3) & 7, this.fetch8());
      return;
    }
    // INC r
    if ((op & 0xc7) === 0x04) {
      const r = (op >> 3) & 7;
      const v = this.readReg8(r);
      this.setFlagsAdd(v, 1);
      this.writeReg8(r, v + 1);
      return;
    }
    // DEC r
    if ((op & 0xc7) === 0x05) {
      const r = (op >> 3) & 7;
      const v = this.readReg8(r);
      this.setFlagsSub(v, 1);
      this.writeReg8(r, v - 1);
      return;
    }
    // ALU r (0x80..0xBF)
    if (op >= 0x80 && op <= 0xbf) {
      const group = (op >> 3) & 7;
      const rhs = this.readReg8(op & 7);
      if (group === 0) { this.setFlagsAdd(this.regs.A, rhs); this.regs.A = (this.regs.A + rhs) & 0xff; }
      else if (group === 2) { this.setFlagsSub(this.regs.A, rhs); this.regs.A = (this.regs.A - rhs) & 0xff; }
      else if (group === 4) { this.regs.A &= rhs; this.setZ(this.regs.A); }
      else if (group === 5) { this.regs.A ^= rhs; this.setZ(this.regs.A); }
      else if (group === 6) { this.regs.A |= rhs; this.setZ(this.regs.A); }
      else if (group === 7) { this.setFlagsSub(this.regs.A, rhs); }
      return;
    }

    switch (op) {
      case 0x01: this.setBC(this.fetch16()); break;
      case 0x11: this.setDE(this.fetch16()); break;
      case 0x21: this.setHL(this.fetch16()); break;
      case 0x31: this.regs.SP = this.fetch16(); break;
      case 0x03: this.setBC((this.getBC() + 1) & 0xffff); break;
      case 0x13: this.setDE((this.getDE() + 1) & 0xffff); break;
      case 0x23: this.setHL((this.getHL() + 1) & 0xffff); break;
      case 0x0b: this.setBC((this.getBC() - 1) & 0xffff); break;
      case 0x1b: this.setDE((this.getDE() - 1) & 0xffff); break;
      case 0x2b: this.setHL((this.getHL() - 1) & 0xffff); break;
      case 0x02: this.vdp.ram[this.getBC()] = this.regs.A; break;
      case 0x12: this.vdp.ram[this.getDE()] = this.regs.A; break;
      case 0x0a: this.regs.A = this.vdp.ram[this.getBC()]; break;
      case 0x1a: this.regs.A = this.vdp.ram[this.getDE()]; break;
      case 0x32: this.vdp.ram[this.fetch16()] = this.regs.A; break;
      case 0x3a: this.regs.A = this.vdp.ram[this.fetch16()]; break;
      case 0x22: {
        const a = this.fetch16();
        this.vdp.ram[a] = this.regs.L;
        this.vdp.ram[(a + 1) & 0xffff] = this.regs.H;
        break;
      }
      case 0x2a: {
        const a = this.fetch16();
        this.regs.L = this.vdp.ram[a];
        this.regs.H = this.vdp.ram[(a + 1) & 0xffff];
        break;
      }
      case 0xeb: {
        const d = this.regs.D; const e = this.regs.E;
        this.regs.D = this.regs.H; this.regs.E = this.regs.L;
        this.regs.H = d; this.regs.L = e;
        break;
      }
      case 0x09: this.setHL((this.getHL() + this.getBC()) & 0xffff); break;
      case 0x19: this.setHL((this.getHL() + this.getDE()) & 0xffff); break;
      case 0x29: this.setHL((this.getHL() + this.getHL()) & 0xffff); break;
      case 0xc6: { const n = this.fetch8(); this.setFlagsAdd(this.regs.A, n); this.regs.A = (this.regs.A + n) & 0xff; break; }
      case 0xd6: { const n = this.fetch8(); this.setFlagsSub(this.regs.A, n); this.regs.A = (this.regs.A - n) & 0xff; break; }
      case 0xe6: { this.regs.A &= this.fetch8(); this.setZ(this.regs.A); break; }
      case 0xee: { this.regs.A ^= this.fetch8(); this.setZ(this.regs.A); break; }
      case 0xf6: { this.regs.A |= this.fetch8(); this.setZ(this.regs.A); break; }
      case 0xfe: { this.setFlagsSub(this.regs.A, this.fetch8()); break; }
      case 0x18: { const rel = (this.fetch8() << 24) >> 24; this.regs.PC = (this.regs.PC + rel) & 0xffff; break; }
      case 0x20: { const rel = (this.fetch8() << 24) >> 24; if (!this.testCond(0)) break; this.regs.PC = (this.regs.PC + rel) & 0xffff; break; }
      case 0x28: { const rel = (this.fetch8() << 24) >> 24; if (!this.testCond(1)) break; this.regs.PC = (this.regs.PC + rel) & 0xffff; break; }
      case 0x30: { const rel = (this.fetch8() << 24) >> 24; if (!this.testCond(2)) break; this.regs.PC = (this.regs.PC + rel) & 0xffff; break; }
      case 0x38: { const rel = (this.fetch8() << 24) >> 24; if (!this.testCond(3)) break; this.regs.PC = (this.regs.PC + rel) & 0xffff; break; }
      case 0x10: {
        const rel = (this.fetch8() << 24) >> 24;
        this.regs.B = (this.regs.B - 1) & 0xff;
        if (this.regs.B !== 0) this.regs.PC = (this.regs.PC + rel) & 0xffff;
        break;
      }
      case 0xc3: this.regs.PC = this.fetch16(); break;
      case 0xe9: this.regs.PC = this.getHL(); break;
      case 0xc2: case 0xca: case 0xd2: case 0xda: case 0xf2: case 0xfa: {
        const a = this.fetch16();
        if (this.testCond((op >> 3) & 7)) this.regs.PC = a;
        break;
      }
      case 0xcd: {
        const a = this.fetch16();
        if (!this.handleBiosCall(a)) {
          this.push16(this.regs.PC);
          this.regs.PC = a;
        }
        break;
      }
      case 0xc4: case 0xcc: case 0xd4: case 0xdc: {
        const a = this.fetch16();
        if (this.testCond((op >> 3) & 7)) {
          if (!this.handleBiosCall(a)) {
            this.push16(this.regs.PC);
            this.regs.PC = a;
          }
        }
        break;
      }
      case 0xc9: {
        if (this.regs.SP >= 0xf380) {
          this.regs.halted = true;
        } else {
          this.regs.PC = this.pop16();
        }
        break;
      }
      case 0xc0: case 0xc8: case 0xd0: case 0xd8: {
        if (this.testCond((op >> 3) & 7)) {
          if (this.regs.SP >= 0xf380) this.regs.halted = true;
          else this.regs.PC = this.pop16();
        }
        break;
      }
      case 0xc5: this.push16(this.getBC()); break;
      case 0xd5: this.push16(this.getDE()); break;
      case 0xe5: this.push16(this.getHL()); break;
      case 0xf5: this.push16((this.regs.A << 8) | this.regs.F); break;
      case 0xc1: this.setBC(this.pop16()); break;
      case 0xd1: this.setDE(this.pop16()); break;
      case 0xe1: this.setHL(this.pop16()); break;
      case 0xf1: { const af = this.pop16(); this.regs.A = (af >> 8) & 0xff; this.regs.F = af & 0xff; break; }
      case 0xed: {
        const sub = this.fetch8();
        if (sub === 0xb0) {
          let bc = this.getBC();
          let hl = this.getHL();
          let de = this.getDE();
          while (bc > 0) {
            this.vdp.ram[de] = this.vdp.ram[hl];
            hl = (hl + 1) & 0xffff;
            de = (de + 1) & 0xffff;
            bc--;
          }
          this.setHL(hl);
          this.setDE(de);
          this.setBC(0);
        }
        break;
      }
      case 0xd3: { this.fetch8(); break; } // OUT (n), A
      case 0xdb: { this.fetch8(); this.regs.A = 0; break; } // IN A, (n)
      default:
        break;
    }
  }
}
