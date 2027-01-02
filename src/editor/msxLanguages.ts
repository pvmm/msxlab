import { Completion, CompletionContext, CompletionResult, snippetCompletion } from '@codemirror/autocomplete';
import { HighlightStyle, StreamLanguage, StringStream } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import { tags as t } from '@lezer/highlight';
import { MSX_C_HELPERS } from '../emulator/sdcc';

// ---------------------------------------------------------------------------
// MSX BASIC Syntax Grammar (CodeMirror 6 StreamLanguage)
// ---------------------------------------------------------------------------

const BASIC_KEYWORDS = new Set([
  'PRINT', 'LOCATE', 'CLS', 'SCREEN', 'COLOR', 'GOTO', 'GOSUB', 'RETURN',
  'IF', 'THEN', 'ELSE', 'FOR', 'TO', 'STEP', 'NEXT', 'WHILE', 'WEND',
  'DIM', 'DATA', 'READ', 'RESTORE', 'INPUT', 'LINE', 'CIRCLE', 'PSET',
  'PRESET', 'PAINT', 'DRAW', 'PUT', 'SPRITE', 'BEEP', 'SOUND', 'PLAY',
  'POKE', 'VPOKE', 'ON', 'END', 'STOP', 'LET', 'SWAP', 'DEF', 'CLEAR',
  'WIDTH', 'KEY', 'OFF', 'TIME', 'SLEEP', 'PAUSE', 'AND', 'OR', 'XOR',
  'NOT', 'MOD', 'OPEN', 'CLOSE', 'DEFINT', 'DEFSNG', 'DEFDBL', 'DEFSTR',
]);

const BASIC_FUNCTIONS = new Set([
  'SIN', 'COS', 'TAN', 'ATN', 'SQR', 'ABS', 'INT', 'FIX', 'SGN', 'RND',
  'LOG', 'EXP', 'CINT', 'LEN', 'ASC', 'VAL', 'INSTR', 'PEEK', 'VPEEK',
  'POINT', 'STICK', 'STRIG', 'POS', 'CSRLIN', 'FRE', 'TAB', 'SPC',
  'INKEY$', 'CHR$', 'STR$', 'LEFT$', 'RIGHT$', 'MID$', 'STRING$',
  'SPACE$', 'HEX$', 'OCT$', 'BIN$', 'SPRITE$', 'PI',
]);

interface BasicState {
  inRem: boolean;
}

export const msxBasicLanguage = StreamLanguage.define<BasicState>({
  name: 'msx-basic',
  startState: () => ({ inRem: false }),
  token(stream: StringStream, state: BasicState): string | null {
    if (stream.sol()) {
      state.inRem = false;
      stream.eatSpace();
      // Leading MSX BASIC line number
      if (stream.match(/^\d+/)) {
        return 'labelName';
      }
    }

    if (state.inRem) {
      stream.skipToEnd();
      return 'comment';
    }

    if (stream.eatSpace()) return null;

    const ch = stream.peek();
    if (!ch) return null;

    // Apostrophe comment
    if (ch === "'") {
      stream.skipToEnd();
      return 'comment';
    }

    // String literal
    if (ch === '"') {
      stream.next();
      while (!stream.eol()) {
        if (stream.next() === '"') break;
      }
      return 'string';
    }

    // Hex / Binary / Octal MSX literals (&HFF, &B1010, &O77)
    if (stream.match(/^&[Hh][0-9A-Fa-f]+/) || stream.match(/^&[Bb][01]+/) || stream.match(/^&[Oo][0-7]+/)) {
      return 'number';
    }

    // Decimal / float literal
    if (stream.match(/^\d+(\.\d+)?([Ee][+-]?\d+)?/) || stream.match(/^\.\d+/)) {
      return 'number';
    }

    // Identifiers, keywords, functions, REM
    if (stream.match(/^[A-Za-z][A-Za-z0-9_$%#!]*/)) {
      const word = stream.current();
      const up = word.toUpperCase();
      if (up === 'REM') {
        // Distinguish REM variable assignment? Only comment if not immediately followed by '='
        if (!stream.match(/^\s*=/, false)) {
          state.inRem = true;
          stream.skipToEnd();
          return 'comment';
        }
        return 'variableName';
      }
      if (BASIC_KEYWORDS.has(up)) return 'keyword';
      if (BASIC_FUNCTIONS.has(up)) return 'variableName.standard';
      if (word.endsWith('$')) return 'variableName.special';
      return 'variableName';
    }

    // Operators and punctuation
    if (stream.match(/^(<>|><|<=|>=|[:;(),=<>+\-*/^\\?])/)) {
      return 'operator';
    }

    stream.next();
    return null;
  },
  languageData: {
    commentTokens: { line: "'" },
  },
});

// ---------------------------------------------------------------------------
// Z80 Assembly Syntax Grammar (CodeMirror 6 StreamLanguage)
// ---------------------------------------------------------------------------

const Z80_MNEMONICS = new Set([
  'LD', 'ADD', 'SUB', 'ADC', 'SBC', 'AND', 'OR', 'XOR', 'CP', 'INC', 'DEC',
  'JP', 'JR', 'CALL', 'RET', 'RETI', 'RETN', 'PUSH', 'POP', 'EX', 'EXX',
  'LDI', 'LDIR', 'LDD', 'LDDR', 'CPI', 'CPIR', 'CPD', 'CPDR', 'DJNZ',
  'NOP', 'HALT', 'DI', 'EI', 'OUT', 'IN', 'RLCA', 'RRCA', 'RLA', 'RRA',
  'RLC', 'RRC', 'RL', 'RR', 'SLA', 'SRA', 'SRL', 'BIT', 'SET', 'RES',
  'CPL', 'SCF', 'CCF', 'DAA', 'NEG', 'RST', 'IM',
]);

const Z80_DIRECTIVES = new Set([
  'ORG', 'EQU', 'DB', 'DEFB', 'DW', 'DEFW', 'DS', 'DEFS', 'END', 'INCLUDE',
  'INCBIN', 'ALIGN', 'MACRO', 'ENDM',
]);

const Z80_REGS = new Set([
  'A', 'B', 'C', 'D', 'E', 'H', 'L', 'I', 'R',
  'AF', 'BC', 'DE', 'HL', 'IX', 'IY', 'SP', 'PC',
  'NZ', 'Z', 'NC', 'PO', 'PE', 'P', 'M',
]);

const MSX_BIOS_NAMES = new Set([
  'CHKRAM', 'RDVRM', 'WRTVRM', 'SETRD', 'SETWRT', 'FILVRM', 'LDIRMV',
  'LDIRVM', 'CHGMOD', 'CHGCLR', 'GICINI', 'WRTPSG', 'RDPSG', 'CHGET',
  'CHPUT', 'BEEP', 'CLS', 'POSIT', 'ERAFNK', 'DSPFNK', 'GTSTCK', 'GTTRIG',
  'KILBUF',
]);

export const z80AsmLanguage = StreamLanguage.define({
  name: 'z80-asm',
  startState: () => ({}),
  token(stream: StringStream): string | null {
    if (stream.sol()) {
      stream.eatSpace();
      if (stream.match(/^[A-Za-z_][A-Za-z0-9_]*:/)) {
        return 'labelName';
      }
    }

    if (stream.eatSpace()) return null;

    const ch = stream.peek();
    if (!ch) return null;

    // Semicolon comment
    if (ch === ';') {
      stream.skipToEnd();
      return 'comment';
    }

    // String / char literal
    if (ch === '"' || ch === "'") {
      const q = ch;
      stream.next();
      while (!stream.eol()) {
        const next = stream.next();
        if (next === q) break;
      }
      return 'string';
    }

    // Hex / binary literals
    if (
      stream.match(/^0[xX][0-9A-Fa-f]+/) ||
      stream.match(/^\$[0-9A-Fa-f]+/) ||
      stream.match(/^&[Hh][0-9A-Fa-f]+/) ||
      stream.match(/^%[01]+/) ||
      stream.match(/^[0-9][0-9A-Fa-f]*[Hh]\b/) ||
      stream.match(/^[01]+[Bb]\b/) ||
      stream.match(/^\d+/)
    ) {
      return 'number';
    }

    // Labels after SOL or identifiers
    if (stream.match(/^[A-Za-z_][A-Za-z0-9_]*/)) {
      const word = stream.current();
      const up = word.toUpperCase();
      if (stream.peek() === ':') {
        stream.next();
        return 'labelName';
      }
      if (Z80_MNEMONICS.has(up)) return 'keyword';
      if (Z80_DIRECTIVES.has(up)) return 'meta';
      if (Z80_REGS.has(up)) return 'typeName';
      if (MSX_BIOS_NAMES.has(up)) return 'variableName.standard';
      return 'variableName';
    }

    if (stream.match(/^[(),+\-*/[\]:]/)) {
      return 'operator';
    }

    stream.next();
    return null;
  },
  languageData: {
    commentTokens: { line: ';' },
  },
});

// ---------------------------------------------------------------------------
// Auto-Completion Libraries (MSX BASIC & Z80 Assembly)
// ---------------------------------------------------------------------------

const BASIC_COMPLETIONS: Completion[] = [
  // Core statements
  { label: 'PRINT', type: 'keyword', detail: 'stmt', info: 'Output text or values to screen' },
  { label: 'LOCATE', type: 'keyword', detail: 'x, y', info: 'Move cursor to column x, row y' },
  { label: 'CLS', type: 'keyword', detail: 'stmt', info: 'Clear active screen and sprites' },
  { label: 'SCREEN', type: 'keyword', detail: 'mode, [sprite]', info: '0=40x24 text, 1=32x24 tiles, 2=256x192 bitmap, 3=64x48' },
  { label: 'COLOR', type: 'keyword', detail: 'fg, bg, bd', info: 'Set foreground, background, and border colors (0-15)' },
  { label: 'INPUT', type: 'keyword', detail: '"prompt"; var', info: 'Prompt user for keyboard input' },
  { label: 'LINE INPUT', type: 'keyword', detail: '"prompt"; v$', info: 'Read entire line into string variable' },
  { label: 'GOTO', type: 'keyword', detail: 'line', info: 'Jump to line number' },
  { label: 'GOSUB', type: 'keyword', detail: 'line', info: 'Call subroutine at line number' },
  { label: 'RETURN', type: 'keyword', detail: 'stmt', info: 'Return from GOSUB subroutine' },
  { label: 'IF', type: 'keyword', detail: 'cond THEN ...', info: 'Conditional execution' },
  { label: 'THEN', type: 'keyword', detail: 'stmt', info: 'True branch of IF statement' },
  { label: 'ELSE', type: 'keyword', detail: 'stmt', info: 'False branch of IF statement' },
  { label: 'FOR', type: 'keyword', detail: 'I=a TO b', info: 'Begin counting loop' },
  { label: 'TO', type: 'keyword', detail: 'expr', info: 'Upper bound of FOR loop' },
  { label: 'STEP', type: 'keyword', detail: 'expr', info: 'Increment of FOR loop' },
  { label: 'NEXT', type: 'keyword', detail: 'var', info: 'Close FOR loop' },
  { label: 'WHILE', type: 'keyword', detail: 'cond', info: 'Begin conditional loop' },
  { label: 'WEND', type: 'keyword', detail: 'stmt', info: 'Close WHILE loop' },
  { label: 'DIM', type: 'keyword', detail: 'arr(n)', info: 'Declare array dimensions' },
  { label: 'DATA', type: 'keyword', detail: 'v1, v2, ...', info: 'Store inline constant values' },
  { label: 'READ', type: 'keyword', detail: 'var', info: 'Read next value from DATA' },
  { label: 'RESTORE', type: 'keyword', detail: '[line]', info: 'Reset DATA pointer' },
  { label: 'REM', type: 'keyword', detail: 'comment', info: 'Line comment' },
  { label: 'SWAP', type: 'keyword', detail: 'a, b', info: 'Exchange two variables' },
  { label: 'END', type: 'keyword', detail: 'stmt', info: 'Stop program execution' },
  { label: 'STOP', type: 'keyword', detail: 'stmt', info: 'Break program execution' },
  { label: 'SLEEP', type: 'keyword', detail: 'ms', info: 'Pause execution for milliseconds' },
  // Graphics & Sprites
  { label: 'PSET', type: 'keyword', detail: '(x, y), c', info: 'Plot pixel at (x, y) in color c' },
  { label: 'PRESET', type: 'keyword', detail: '(x, y), c', info: 'Erase pixel at (x, y)' },
  { label: 'LINE', type: 'keyword', detail: '(x1,y1)-(x2,y2),c,[B|BF]', info: 'Draw line, box (B), or filled rect (BF)' },
  { label: 'CIRCLE', type: 'keyword', detail: '(x,y), r, c', info: 'Draw circle or arc' },
  { label: 'PAINT', type: 'keyword', detail: '(x,y), fill, border', info: 'Flood fill enclosed region' },
  { label: 'DRAW', type: 'keyword', detail: '"macro"', info: 'Turtle graphics macro string (U/D/L/R/E/F/G/H)' },
  { label: 'PUT SPRITE', type: 'keyword', detail: 'p,(x,y),c,pat', info: 'Place sprite on plane 0-31' },
  { label: 'ON SPRITE GOSUB', type: 'keyword', detail: 'line', info: 'Set sprite collision handler' },
  // Audio & Hardware
  { label: 'BEEP', type: 'keyword', detail: 'stmt', info: 'Emit short AY-3-8910 beep' },
  { label: 'SOUND', type: 'keyword', detail: 'reg, val', info: 'Write to PSG register 0-13' },
  { label: 'PLAY', type: 'keyword', detail: '"chA", "chB", "chC"', info: 'Play 3-channel MML chiptune music' },
  { label: 'POKE', type: 'keyword', detail: 'addr, val', info: 'Write byte to RAM' },
  { label: 'VPOKE', type: 'keyword', detail: 'addr, val', info: 'Write byte to TMS9918A VRAM' },
  // Functions
  { label: 'SIN(', type: 'function', detail: 'rad', info: 'Sine of angle in radians' },
  { label: 'COS(', type: 'function', detail: 'rad', info: 'Cosine of angle in radians' },
  { label: 'TAN(', type: 'function', detail: 'rad', info: 'Tangent of angle in radians' },
  { label: 'ATN(', type: 'function', detail: 'x', info: 'Arctangent in radians' },
  { label: 'SQR(', type: 'function', detail: 'x', info: 'Square root' },
  { label: 'ABS(', type: 'function', detail: 'x', info: 'Absolute value' },
  { label: 'INT(', type: 'function', detail: 'x', info: 'Floor integer' },
  { label: 'FIX(', type: 'function', detail: 'x', info: 'Truncated integer' },
  { label: 'SGN(', type: 'function', detail: 'x', info: 'Sign (-1, 0, 1)' },
  { label: 'RND(', type: 'function', detail: '1', info: 'Random number 0..1' },
  { label: 'LOG(', type: 'function', detail: 'x', info: 'Natural logarithm' },
  { label: 'EXP(', type: 'function', detail: 'x', info: 'Exponential e^x' },
  { label: 'CINT(', type: 'function', detail: 'x', info: 'Round to integer' },
  { label: 'LEN(', type: 'function', detail: 's$', info: 'String length' },
  { label: 'ASC(', type: 'function', detail: 's$', info: 'ASCII code of first character' },
  { label: 'VAL(', type: 'function', detail: 's$', info: 'Convert string to number' },
  { label: 'INSTR(', type: 'function', detail: 'hay$, needle$', info: 'Find substring position (1-based)' },
  { label: 'CHR$(', type: 'function', detail: 'code', info: 'Character from ASCII code' },
  { label: 'STR$(', type: 'function', detail: 'n', info: 'Convert number to string' },
  { label: 'LEFT$(', type: 'function', detail: 's$, n', info: 'Leftmost n characters' },
  { label: 'RIGHT$(', type: 'function', detail: 's$, n', info: 'Rightmost n characters' },
  { label: 'MID$(', type: 'function', detail: 's$, start, len', info: 'Extract substring' },
  { label: 'STRING$(', type: 'function', detail: 'n, ch', info: 'Repeat character n times' },
  { label: 'SPACE$(', type: 'function', detail: 'n', info: 'String of n spaces' },
  { label: 'HEX$(', type: 'function', detail: 'n', info: 'Hexadecimal string' },
  { label: 'BIN$(', type: 'function', detail: 'n', info: 'Binary string' },
  { label: 'OCT$(', type: 'function', detail: 'n', info: 'Octal string' },
  { label: 'SPRITE$(', type: 'function', detail: 'n', info: 'Sprite pattern slot 0-63' },
  { label: 'INKEY$', type: 'function', detail: 'str', info: 'Non-blocking buffered keypress' },
  { label: 'STICK(', type: 'function', detail: '0|1', info: 'Joystick/arrow direction (0-8)' },
  { label: 'STRIG(', type: 'function', detail: '0|1', info: 'Trigger button (-1 pressed, 0 idle)' },
  { label: 'PEEK(', type: 'function', detail: 'addr', info: 'Read byte from RAM' },
  { label: 'VPEEK(', type: 'function', detail: 'addr', info: 'Read byte from VRAM' },
  { label: 'POINT(', type: 'function', detail: 'x, y', info: 'Color index of pixel at (x, y)' },
  { label: 'TAB(', type: 'function', detail: 'col', info: 'Advance PRINT to column' },
  { label: 'SPC(', type: 'function', detail: 'n', info: 'Print n spaces' },
  { label: 'TIME', type: 'variable', detail: 'ticks', info: 'Elapsed 60Hz ticks since start' },
  // Snippets for fast coding
  snippetCompletion('FOR ${I}=1 TO ${10}\n  ${}\nNEXT ${I}', {
    label: 'for-loop',
    type: 'snippet',
    detail: 'FOR...NEXT',
    info: 'Insert FOR...NEXT loop template',
  }),
  snippetCompletion('LINE (${0},${0})-(${100},${100}),${15},BF', {
    label: 'line-box',
    type: 'snippet',
    detail: 'filled box',
    info: 'Insert filled rectangle LINE statement',
  }),
  snippetCompletion('PLAY "T${130} V${11} O${4} L${8} ${C D E F G}"', {
    label: 'play-mml',
    type: 'snippet',
    detail: 'MML tune',
    info: 'Insert AY-3-8910 PLAY MML sequence',
  }),
  snippetCompletion('SCREEN 2,2 : COLOR 15,1,1 : CLS', {
    label: 'screen2-init',
    type: 'snippet',
    detail: '256x192 init',
    info: 'Initialize high-res graphics & 16x16 sprites',
  }),
];

const Z80_COMPLETIONS: Completion[] = [
  // Instructions
  { label: 'LD', type: 'keyword', detail: 'dst, src', info: 'Load register or memory operand' },
  { label: 'ADD', type: 'keyword', detail: 'A, src', info: 'Add operand to accumulator or HL' },
  { label: 'SUB', type: 'keyword', detail: 'src', info: 'Subtract operand from accumulator' },
  { label: 'ADC', type: 'keyword', detail: 'A, src', info: 'Add with carry' },
  { label: 'SBC', type: 'keyword', detail: 'A, src', info: 'Subtract with carry' },
  { label: 'AND', type: 'keyword', detail: 'src', info: 'Bitwise AND with A' },
  { label: 'OR', type: 'keyword', detail: 'src', info: 'Bitwise OR with A' },
  { label: 'XOR', type: 'keyword', detail: 'src', info: 'Bitwise XOR with A (XOR A clears A)' },
  { label: 'CP', type: 'keyword', detail: 'src', info: 'Compare operand with A' },
  { label: 'INC', type: 'keyword', detail: 'reg', info: 'Increment 8-bit or 16-bit register' },
  { label: 'DEC', type: 'keyword', detail: 'reg', info: 'Decrement 8-bit or 16-bit register' },
  { label: 'JP', type: 'keyword', detail: '[cc,] addr', info: 'Absolute jump' },
  { label: 'JR', type: 'keyword', detail: '[cc,] label', info: 'Relative jump (-128..+127)' },
  { label: 'DJNZ', type: 'keyword', detail: 'label', info: 'Decrement B and jump if non-zero' },
  { label: 'CALL', type: 'keyword', detail: '[cc,] addr', info: 'Call subroutine or BIOS entry' },
  { label: 'RET', type: 'keyword', detail: '[cc]', info: 'Return from subroutine' },
  { label: 'PUSH', type: 'keyword', detail: 'reg16', info: 'Push 16-bit register onto stack' },
  { label: 'POP', type: 'keyword', detail: 'reg16', info: 'Pop 16-bit register from stack' },
  { label: 'EX', type: 'keyword', detail: 'DE, HL', info: 'Exchange register pairs' },
  { label: 'LDIR', type: 'keyword', detail: 'block copy', info: 'Copy BC bytes from (HL) to (DE)' },
  { label: 'LDDR', type: 'keyword', detail: 'block copy', info: 'Decrementing block copy' },
  { label: 'OUT', type: 'keyword', detail: '(port), A', info: 'Output byte to I/O port' },
  { label: 'IN', type: 'keyword', detail: 'A, (port)', info: 'Input byte from I/O port' },
  { label: 'NOP', type: 'keyword', detail: '4T', info: 'No operation' },
  { label: 'HALT', type: 'keyword', detail: 'CPU stop', info: 'Halt CPU until interrupt' },
  { label: 'DI', type: 'keyword', detail: 'irq off', info: 'Disable maskable interrupts' },
  { label: 'EI', type: 'keyword', detail: 'irq on', info: 'Enable maskable interrupts' },
  { label: 'CPL', type: 'keyword', detail: 'invert A', info: 'One’s complement of A' },
  { label: 'RLCA', type: 'keyword', detail: 'rotate', info: 'Rotate A left circular' },
  { label: 'RRCA', type: 'keyword', detail: 'rotate', info: 'Rotate A right circular' },
  // Directives
  { label: 'ORG', type: 'type', detail: 'addr', info: 'Set assembly origin address (e.g. 0x4000)' },
  { label: 'EQU', type: 'type', detail: 'value', info: 'Define constant symbol' },
  { label: 'DB', type: 'type', detail: 'byte, ...', info: 'Emit raw bytes or ASCII string' },
  { label: 'DW', type: 'type', detail: 'word, ...', info: 'Emit 16-bit little-endian words' },
  { label: 'DS', type: 'type', detail: 'count, [fill]', info: 'Reserve space bytes' },
  // MSX1 BIOS Entry Points
  { label: 'CHPUT', type: 'function', detail: '0x00A2', info: 'MSX BIOS: Print character in register A' },
  { label: 'CLS', type: 'function', detail: '0x00C3', info: 'MSX BIOS: Clear screen' },
  { label: 'POSIT', type: 'function', detail: '0x00C6', info: 'MSX BIOS: Set cursor (H=col, L=row, 1-based)' },
  { label: 'CHGMOD', type: 'function', detail: '0x005F', info: 'MSX BIOS: Change screen mode (A=0..3)' },
  { label: 'CHGCLR', type: 'function', detail: '0x0062', info: 'MSX BIOS: Change screen colors' },
  { label: 'WRTVRM', type: 'function', detail: '0x004D', info: 'MSX BIOS: Write A to VRAM address HL' },
  { label: 'RDVRM', type: 'function', detail: '0x004A', info: 'MSX BIOS: Read VRAM address HL into A' },
  { label: 'FILVRM', type: 'function', detail: '0x0056', info: 'MSX BIOS: Fill BC VRAM bytes from HL with A' },
  { label: 'LDIRVM', type: 'function', detail: '0x005C', info: 'MSX BIOS: Copy BC bytes RAM(HL) -> VRAM(DE)' },
  { label: 'LDIRMV', type: 'function', detail: '0x0059', info: 'MSX BIOS: Copy BC bytes VRAM(HL) -> RAM(DE)' },
  { label: 'BEEP', type: 'function', detail: '0x00C0', info: 'MSX BIOS: Emit short beep' },
  { label: 'GICINI', type: 'function', detail: '0x0090', info: 'MSX BIOS: Initialize AY-3-8910 PSG' },
  { label: 'WRTPSG', type: 'function', detail: '0x0093', info: 'MSX BIOS: Write E to PSG register A' },
  { label: 'CHGET', type: 'function', detail: '0x009F', info: 'MSX BIOS: Wait & read keypress into A' },
  { label: 'GTSTCK', type: 'function', detail: '0x00D5', info: 'MSX BIOS: Read stick A (0=cursor) into A' },
  { label: 'GTTRIG', type: 'function', detail: '0x00D8', info: 'MSX BIOS: Read trigger A into A (0xFF=down)' },
  // Snippets
  snippetCompletion('ORG 0x4000\n\nSTART:\n  ${}\n  HALT', {
    label: 'rom-header',
    type: 'snippet',
    detail: 'MSX ROM stub',
    info: 'Minimal MSX cartridge entry point',
  }),
  snippetCompletion('LD H, ${1}\nLD L, ${1}\nCALL POSIT', {
    label: 'bios-posit',
    type: 'snippet',
    detail: 'set cursor',
    info: 'Position cursor using MSX BIOS POSIT',
  }),
];

export function msxBasicCompletionSource(context: CompletionContext): CompletionResult | null {
  const docText = context.state.doc.toString();
  const lineText = context.state.doc.lineAt(context.pos).text;
  const beforeCursor = lineText.slice(0, context.pos - context.state.doc.lineAt(context.pos).from);

  // Suggest existing line numbers after GOTO / GOSUB / THEN / ELSE / RESTORE
  if (/\b(?:GOTO|GOSUB|THEN|ELSE|RESTORE)\s+\d*$/i.test(beforeCursor)) {
    const word = context.matchBefore(/\d*$/);
    if (!word) return null;
    const nums = Array.from(docText.matchAll(/^\s*(\d+)/gm)).map((m) => m[1]);
    const uniqueNums = Array.from(new Set(nums));
    if (uniqueNums.length > 0) {
      return {
        from: word.from,
        options: uniqueNums.map((n) => ({
          label: n,
          type: 'constant',
          detail: 'line',
        })),
      };
    }
  }

  const word = context.matchBefore(/[A-Za-z][A-Za-z0-9_$-]*/);
  if (!word || (word.from === word.to && !context.explicit)) return null;

  // Don't trigger autocomplete inside a comment
  if (beforeCursor.includes("'") || /\bREM\b/i.test(beforeCursor)) return null;

  // Collect dynamic user variables from the current source
  const dynamicVars = new Set<string>();
  for (const m of docText.matchAll(/\b([A-Za-z][A-Za-z0-9_]*\$?)\s*=/g)) {
    const name = m[1].toUpperCase();
    if (!BASIC_KEYWORDS.has(name) && !BASIC_FUNCTIONS.has(name)) {
      dynamicVars.add(m[1]);
    }
  }

  const dynamicOptions: Completion[] = Array.from(dynamicVars).map((v) => ({
    label: v,
    type: 'variable',
    detail: 'var',
  }));

  return {
    from: word.from,
    options: [...BASIC_COMPLETIONS, ...dynamicOptions],
    validFor: /^[A-Za-z][A-Za-z0-9_$-]*$/,
  };
}

export function z80AsmCompletionSource(context: CompletionContext): CompletionResult | null {
  const lineText = context.state.doc.lineAt(context.pos).text;
  const beforeCursor = lineText.slice(0, context.pos - context.state.doc.lineAt(context.pos).from);
  if (beforeCursor.includes(';')) return null;

  const word = context.matchBefore(/[A-Za-z_][A-Za-z0-9_-]*/);
  if (!word || (word.from === word.to && !context.explicit)) return null;

  const docText = context.state.doc.toString();
  const labels = new Set<string>();
  for (const m of docText.matchAll(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*(?::|EQU\b)/gim)) {
    labels.add(m[1]);
  }

  const dynamicOptions: Completion[] = Array.from(labels).map((lbl) => ({
    label: lbl,
    type: 'variable',
    detail: 'label',
  }));

  return {
    from: word.from,
    options: [...Z80_COMPLETIONS, ...dynamicOptions],
    validFor: /^[A-Za-z_][A-Za-z0-9_-]*$/,
  };
}

// ---------------------------------------------------------------------------
// C (SDCC) Syntax Grammar & MSX.H Auto-Completion
// ---------------------------------------------------------------------------

const C_KEYWORDS = new Set([
  'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default', 'break',
  'continue', 'return', 'goto', 'sizeof', 'typedef', 'struct', 'union',
  'enum', 'static', 'extern', 'const', 'volatile', 'register', 'inline',
  'restrict', 'auto', '_Alignas', '_Alignof', '_Static_assert',
  '__naked', '__at', '__sfr', '__critical', '__reentrant', '__sdcccall',
  '__asm', '__endasm', '__code', '__data', '__idata', '__xdata', '__pdata',
]);

const C_TYPES = new Set([
  'void', 'char', 'short', 'int', 'long', 'float', 'double', 'signed',
  'unsigned', 'bool', '_Bool', 'size_t', 'ptrdiff_t',
  'int8_t', 'int16_t', 'int32_t', 'int64_t',
  'uint8_t', 'uint16_t', 'uint32_t', 'uint64_t',
  'int_fast8_t', 'int_fast16_t', 'uint_fast8_t', 'uint_fast16_t',
  'MsxRect', 'MsxVblankFn',
]);

const C_MSX_CONSTANTS = new Set([
  'NULL', 'true', 'false',
  'MSX_TRANSPARENT', 'MSX_BLACK', 'MSX_MED_GREEN', 'MSX_LIGHT_GREEN',
  'MSX_DARK_BLUE', 'MSX_LIGHT_BLUE', 'MSX_DARK_RED', 'MSX_CYAN',
  'MSX_MED_RED', 'MSX_LIGHT_RED', 'MSX_DARK_YELLOW', 'MSX_LIGHT_YELLOW',
  'MSX_DARK_GREEN', 'MSX_MAGENTA', 'MSX_GRAY', 'MSX_WHITE',
  'STICK_CENTER', 'STICK_UP', 'STICK_UP_RIGHT', 'STICK_RIGHT',
  'STICK_DN_RIGHT', 'STICK_DOWN', 'STICK_DN_LEFT', 'STICK_LEFT', 'STICK_UP_LEFT',
  'SPRITE_8X8', 'SPRITE_8X8_MAG', 'SPRITE_16X16', 'SPRITE_16X16_MAG',
  'SPRITE_END_Y', 'SPRITE_HIDE_Y', 'SPRITE_EC', 'SPRITE_NONE',
  'VRAM_T32_PATTERN', 'VRAM_T32_NAMETABLE', 'VRAM_T32_SPR_ATTR', 'VRAM_T32_COLOR', 'VRAM_T32_SPR_PAT',
  'VRAM_GRP_PATTERN', 'VRAM_GRP_NAMETABLE', 'VRAM_GRP_SPR_ATTR', 'VRAM_GRP_COLOR', 'VRAM_GRP_SPR_PAT',
]);

const C_MSX_FN_NAMES = new Set(MSX_C_HELPERS.map((h) => h.label));

interface CState {
  inBlockComment: boolean;
}

export const cMsxLanguage = StreamLanguage.define<CState>({
  name: 'c-msx',
  startState: () => ({ inBlockComment: false }),
  token(stream: StringStream, state: CState): string | null {
    if (state.inBlockComment) {
      if (stream.match(/^.*?\*\//)) {
        state.inBlockComment = false;
      } else {
        stream.skipToEnd();
      }
      return 'comment';
    }

    if (stream.eatSpace()) return null;

    if (stream.sol() && stream.match(/^#\s*[A-Za-z_]+/)) {
      return 'meta';
    }

    const ch = stream.peek();
    if (!ch) return null;

    if (stream.match(/^\/\//)) {
      stream.skipToEnd();
      return 'comment';
    }

    if (stream.match(/^\/\*/)) {
      if (!stream.match(/^.*?\*\//)) {
        state.inBlockComment = true;
        stream.skipToEnd();
      }
      return 'comment';
    }

    if (ch === '"' || ch === "'") {
      const q = ch;
      stream.next();
      let escaped = false;
      while (!stream.eol()) {
        const next = stream.next();
        if (escaped) {
          escaped = false;
        } else if (next === '\\') {
          escaped = true;
        } else if (next === q) {
          break;
        }
      }
      return 'string';
    }

    if (
      stream.match(/^0[xX][0-9A-Fa-f]+[uUlL]*/) ||
      stream.match(/^0[bB][01]+[uUlL]*/) ||
      stream.match(/^\d+(\.\d+)?([eE][+-]?\d+)?[uUlLfF]*/)
    ) {
      return 'number';
    }

    if (stream.match(/^[A-Za-z_][A-Za-z0-9_]*/)) {
      const word = stream.current();
      if (C_KEYWORDS.has(word)) return 'keyword';
      if (C_TYPES.has(word)) return 'typeName';
      if (C_MSX_FN_NAMES.has(word)) return 'variableName.standard';
      if (C_MSX_CONSTANTS.has(word)) return 'variableName.special';
      if (stream.match(/^\s*\(/, false)) return 'variableName.standard';
      return 'variableName';
    }

    if (stream.match(/^(<<=|>>=|&&|\|\||==|!=|<=|>=|<<|>>|\+\+|--|->|[+\-*/%&|^~!?:=<>.,;()[\]{}])/)) {
      return 'operator';
    }

    stream.next();
    return null;
  },
  languageData: {
    commentTokens: { line: '//', block: { open: '/*', close: '*/' } },
  },
});

const C_COMPLETIONS: Completion[] = [
  ...MSX_C_HELPERS.map((h) => ({
    label: h.label,
    type: 'function',
    detail: h.detail,
    info: h.info,
  })),
  ...Array.from(C_TYPES).map((typeName) => ({
    label: typeName,
    type: 'type',
    detail: 'type',
  })),
  ...Array.from(C_KEYWORDS).map((kw) => ({
    label: kw,
    type: 'keyword',
    detail: 'keyword',
  })),
  ...Array.from(C_MSX_CONSTANTS).map((cn) => ({
    label: cn,
    type: 'constant',
    detail: 'msx.h',
  })),
  { label: '#include "msx.h"', type: 'keyword', detail: 'header', info: 'Include MSX BIOS, VDP, PSG & input helpers' },
  { label: '#include <stdint.h>', type: 'keyword', detail: 'header', info: 'Fixed-width integer types (uint8_t, uint16_t...)' },
  { label: '#include <stdbool.h>', type: 'keyword', detail: 'header', info: 'Boolean type (bool, true, false)' },
  { label: '#include <string.h>', type: 'keyword', detail: 'header', info: 'Memory & string utilities (memcpy, memset, strlen...)' },
  snippetCompletion(
    '#include <stdint.h>\n#include "msx.h"\n\nvoid main(void) {\n    bios_chgmod(1);\n    bios_color(MSX_WHITE, MSX_DARK_BLUE, MSX_DARK_BLUE);\n    bios_cls();\n    bios_posit(6, 10);\n    msx_print("${HELLO MSX!}");\n    while (1) {\n        msx_wait_vblank();\n    }\n}',
    {
      label: 'msx-main',
      type: 'snippet',
      detail: 'MSX C template',
      info: 'Complete starter template for an MSX ROM in C',
    }
  ),
  snippetCompletion('for (uint8_t ${i} = 0; ${i} < ${10}; ${i}++) {\n    ${}\n}', {
    label: 'for-u8',
    type: 'snippet',
    detail: 'uint8_t loop',
    info: 'Compact Z80-friendly 8-bit for loop',
  }),
];

export function cMsxCompletionSource(context: CompletionContext): CompletionResult | null {
  const line = context.state.doc.lineAt(context.pos);
  const beforeCursor = line.text.slice(0, context.pos - line.from);
  if (beforeCursor.includes('//')) return null;

  const word = context.matchBefore(/#?[A-Za-z_][A-Za-z0-9_]*/);
  if (!word || (word.from === word.to && !context.explicit)) return null;

  return {
    from: word.from,
    options: C_COMPLETIONS,
    validFor: /^#?[A-Za-z_][A-Za-z0-9_]*$/,
  };
}

// ---------------------------------------------------------------------------
// MSXLab Obsidian Dark Theme & Syntax Colors for CodeMirror 6
// ---------------------------------------------------------------------------

export const msxLabTheme = EditorView.theme(
  {
    '&': {
      height: '100%',
      backgroundColor: '#0E1117',
      color: '#E6E9F0',
      fontFamily: '"JetBrains Mono", monospace',
      fontSize: '13px',
    },
    '.cm-scroller': {
      overflow: 'auto',
      fontFamily: '"JetBrains Mono", monospace',
      lineHeight: '22px',
      fontVariantLigatures: 'none',
    },
    '.cm-content': {
      padding: '14px 0',
      caretColor: '#E5A034',
    },
    '.cm-line': {
      padding: '0 16px',
    },
    '.cm-gutters': {
      backgroundColor: '#0B0D11',
      color: '#4E5668',
      borderRight: '1px solid #1F2430',
      minWidth: '48px',
      userSelect: 'none',
    },
    '.cm-lineNumbers .cm-gutterElement': {
      padding: '0 10px 0 8px',
      fontSize: '12px',
      fontVariantNumeric: 'tabular-nums',
    },
    '.cm-activeLineGutter': {
      backgroundColor: '#131720',
      color: '#B4BDCE',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(22, 27, 38, 0.72)',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#E5A034',
      borderLeftWidth: '2px',
    },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: 'rgba(229, 160, 52, 0.22)',
    },
    '.cm-matchingBracket': {
      backgroundColor: 'rgba(229, 160, 52, 0.22)',
      outline: '1px solid rgba(229, 160, 52, 0.5)',
      color: '#FDE68A',
    },
    '.cm-errorLine': {
      backgroundColor: 'rgba(239, 68, 68, 0.14)',
    },
    '.cm-errorLineGutter': {
      backgroundColor: 'rgba(239, 68, 68, 0.18)',
      color: '#F87171',
      fontWeight: '600',
    },
    // Autocomplete popup styling
    '.cm-tooltip': {
      backgroundColor: '#141822',
      border: '1px solid #2A3142',
      borderRadius: '6px',
      boxShadow: '0 12px 32px rgba(0, 0, 0, 0.45)',
      overflow: 'hidden',
    },
    '.cm-tooltip.cm-tooltip-autocomplete > ul': {
      fontFamily: '"JetBrains Mono", monospace',
      fontSize: '12px',
      maxHeight: '240px',
    },
    '.cm-tooltip.cm-tooltip-autocomplete > ul > li': {
      padding: '5px 10px',
      display: 'flex',
      alignItems: 'center',
      gap: '10px',
      color: '#CBD3E1',
    },
    '.cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]': {
      backgroundColor: '#1E2534',
      color: '#E6E9F0',
    },
    '.cm-completionLabel': {
      fontWeight: '500',
    },
    '.cm-completionDetail': {
      marginLeft: 'auto',
      color: '#6E7A91',
      fontStyle: 'normal',
      fontSize: '11px',
    },
    '.cm-completionInfo': {
      backgroundColor: '#10141D',
      borderLeft: '1px solid #242936',
      color: '#A5AEC0',
      fontFamily: '"DM Sans", sans-serif',
      fontSize: '12px',
      padding: '8px 12px',
      maxWidth: '260px',
    },
    // Search panel styling
    '.cm-panels': {
      backgroundColor: '#10131A',
      color: '#E6E9F0',
      borderTop: '1px solid #1F2430',
    },
    '.cm-search': {
      fontFamily: '"DM Sans", sans-serif',
      fontSize: '12px',
      padding: '6px 10px',
    },
    '.cm-search input, .cm-search button': {
      backgroundColor: '#181C26',
      border: '1px solid #2A3142',
      borderRadius: '4px',
      color: '#E6E9F0',
      padding: '3px 8px',
      fontSize: '12px',
    },
    '.cm-search button:hover': {
      backgroundColor: '#222836',
    },
    '.cm-searchMatch': {
      backgroundColor: 'rgba(229, 160, 52, 0.25)',
    },
    '.cm-searchMatch.cm-searchMatch-selected': {
      backgroundColor: 'rgba(229, 160, 52, 0.5)',
    },
  },
  { dark: true }
);

export const msxLabHighlightStyle = HighlightStyle.define([
  { tag: t.keyword, color: '#E5A034', fontWeight: '500' },
  { tag: t.meta, color: '#E5A034', fontWeight: '500' },
  { tag: t.function(t.variableName), color: '#7BB4F8' },
  { tag: t.standard(t.variableName), color: '#7BB4F8' },
  { tag: t.typeName, color: '#7BB4F8' },
  { tag: t.labelName, color: '#8A96AD' },
  { tag: t.special(t.variableName), color: '#C8B0F8' },
  { tag: t.variableName, color: '#E6E9F0' },
  { tag: t.string, color: '#7DD3A8' },
  { tag: t.number, color: '#E8B87D' },
  { tag: t.comment, color: '#637085', fontStyle: 'italic' },
  { tag: t.operator, color: '#8B95A8' },
]);

// ---------------------------------------------------------------------------
// Native Solarized Light Theme & High-Contrast Syntax Colors
// ---------------------------------------------------------------------------

export const msxLabSolarizedLightTheme = EditorView.theme(
  {
    '&': {
      height: '100%',
      backgroundColor: '#FDF6E3',
      color: '#073642',
      fontFamily: '"JetBrains Mono", monospace',
      fontSize: '13px',
    },
    '.cm-scroller': {
      overflow: 'auto',
      fontFamily: '"JetBrains Mono", monospace',
      lineHeight: '22px',
      fontVariantLigatures: 'none',
    },
    '.cm-content': {
      padding: '14px 0',
      caretColor: '#B58900',
    },
    '.cm-line': {
      padding: '0 16px',
    },
    '.cm-gutters': {
      backgroundColor: '#EEE8D5',
      color: '#475D64',
      borderRight: '1px solid #D6CDB8',
      minWidth: '48px',
      userSelect: 'none',
    },
    '.cm-lineNumbers .cm-gutterElement': {
      padding: '0 10px 0 8px',
      fontSize: '12px',
      fontVariantNumeric: 'tabular-nums',
    },
    '.cm-activeLineGutter': {
      backgroundColor: '#E4DEC9',
      color: '#073642',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(238, 232, 213, 0.65)',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#B58900',
      borderLeftWidth: '2px',
    },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: 'rgba(181, 137, 0, 0.18)',
    },
    '.cm-matchingBracket': {
      backgroundColor: 'rgba(181, 137, 0, 0.22)',
      outline: '1px solid rgba(181, 137, 0, 0.55)',
      color: '#073642',
    },
    '.cm-errorLine': {
      backgroundColor: 'rgba(220, 50, 47, 0.12)',
    },
    '.cm-errorLineGutter': {
      backgroundColor: 'rgba(220, 50, 47, 0.18)',
      color: '#C42B28',
      fontWeight: '600',
    },
    '.cm-tooltip': {
      backgroundColor: '#FDF6E3',
      border: '1px solid #D6CDB8',
      borderRadius: '6px',
      boxShadow: '0 12px 28px rgba(7, 54, 66, 0.16)',
      overflow: 'hidden',
    },
    '.cm-tooltip.cm-tooltip-autocomplete > ul': {
      fontFamily: '"JetBrains Mono", monospace',
      fontSize: '12px',
      maxHeight: '240px',
    },
    '.cm-tooltip.cm-tooltip-autocomplete > ul > li': {
      padding: '5px 10px',
      display: 'flex',
      alignItems: 'center',
      gap: '10px',
      color: '#073642',
    },
    '.cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]': {
      backgroundColor: '#EEE8D5',
      color: '#002B36',
    },
    '.cm-completionLabel': {
      fontWeight: '500',
    },
    '.cm-completionDetail': {
      marginLeft: 'auto',
      color: '#586E75',
      fontStyle: 'normal',
      fontSize: '11px',
    },
    '.cm-completionInfo': {
      backgroundColor: '#EEE8D5',
      borderLeft: '1px solid #D6CDB8',
      color: '#073642',
      fontFamily: '"DM Sans", sans-serif',
      fontSize: '12px',
      padding: '8px 12px',
      maxWidth: '260px',
    },
    '.cm-panels': {
      backgroundColor: '#EEE8D5',
      color: '#073642',
      borderTop: '1px solid #D6CDB8',
    },
    '.cm-search': {
      fontFamily: '"DM Sans", sans-serif',
      fontSize: '12px',
      padding: '6px 10px',
    },
    '.cm-search input, .cm-search button': {
      backgroundColor: '#FDF6E3',
      border: '1px solid #C9C0AA',
      borderRadius: '4px',
      color: '#073642',
      padding: '3px 8px',
      fontSize: '12px',
    },
    '.cm-search button:hover': {
      backgroundColor: '#E4DEC9',
    },
    '.cm-searchMatch': {
      backgroundColor: 'rgba(181, 137, 0, 0.22)',
    },
    '.cm-searchMatch.cm-searchMatch-selected': {
      backgroundColor: 'rgba(181, 137, 0, 0.45)',
    },
  },
  { dark: false }
);

export const msxLabSolarizedLightHighlightStyle = HighlightStyle.define([
  { tag: t.keyword, color: '#9C5700', fontWeight: '600' },
  { tag: t.meta, color: '#A83D12', fontWeight: '600' },
  { tag: t.function(t.variableName), color: '#1D6FA5' },
  { tag: t.standard(t.variableName), color: '#1D6FA5' },
  { tag: t.typeName, color: '#1D6FA5' },
  { tag: t.labelName, color: '#4F656C' },
  { tag: t.special(t.variableName), color: '#5B5EA6' },
  { tag: t.variableName, color: '#073642' },
  { tag: t.string, color: '#146660' },
  { tag: t.number, color: '#A8245E' },
  { tag: t.comment, color: '#4F656C', fontStyle: 'italic' },
  { tag: t.operator, color: '#475D64' },
]);

