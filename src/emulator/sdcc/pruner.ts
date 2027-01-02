export interface PruneOptions {
  /** Prune unreachable user C functions, const tables, strings, and globals. */
  pruneUserCode?: boolean;
  /** Prune unused MSX runtime routines from crt0.s. */
  pruneCrt0?: boolean;
}

export interface PruneResult {
  enabled: boolean;
  prunedUserAsm: string[];
  prunedCrt0Asm: string;
  /** Exported crt0 runtime symbols kept (e.g. "bios_cls", "msx_print"). */
  keptCrt0Symbols: string[];
  /** Exported crt0 runtime symbols removed. */
  prunedCrt0Symbols: string[];
  /** User-defined symbols removed across all .c translation units. */
  prunedUserSymbols: string[];
}

interface AsmBlock {
  id: number;
  unitIdx: number; // -1 for crt0.s, >= 0 for user .c units
  area: string; // normalized area name (e.g. "_CODE", "_DATA")
  areaDecl: string; // original `.area ...` line
  label: string; // symbol label name (empty for anonymous pinned blocks)
  exported: boolean; // true for `::`
  symKey: string | null; // "G:<label>" or "U<unitIdx>:<label>"
  lines: string[];
  refs: Set<string>; // raw identifier tokens referenced by code/data lines
  pinned: boolean;
  canFallThrough: boolean;
  isCodeArea: boolean;
  /** Extra graph edges (block IDs) for fall-through and _INITIALIZED <-> _INITIALIZER pairing. */
  edges: number[];
}

interface ParsedUnit {
  unitIdx: number;
  isCrt0: boolean;
  preamble: string[];
  globlLines: Array<{ line: string; symbols: string[] }>;
  blocks: AsmBlock[];
}

const CODE_AREAS = new Set(['_CODE', '_HOME']);
const DATA_AREAS = new Set(['_DATA', '_BSS', '_HEAP', '_BSEG']);
const INIT_AREAS = new Set(['_INITIALIZED', '_INITIALIZER']);
const ALWAYS_PINNED_AREAS = new Set([
  '_HEADER',
  '_GSINIT',
  '_GSFINAL',
  '_DABS',
  '_CABS',
  '_OVERLAY',
  '_RSEG',
]);

// Data / non-executable directives — blocks ending with these never fall through.
const DATA_DIRECTIVES = new Set([
  '.db',
  '.byte',
  '.dw',
  '.word',
  '.dl',
  '.ds',
  '.rmb',
  '.blkb',
  '.blkw',
  '.rs',
  '.ascii',
  '.asciz',
  '.str',
  '.strz',
  '.strs',
  '.fcc',
  '.fcs',
  '.df',
]);

// Unconditional control-flow terminators.
const UNCONDITIONAL_RETS = new Set(['ret', 'reti', 'retn']);
const UNCONDITIONAL_JUMPS = new Set(['jp', 'jr']);

const LABEL_RE = /^\s*([A-Za-z_][A-Za-z0-9_]*)(::?)(?:\s+(.*))?$/;
const NUMERIC_LOCAL_LABEL_RE = /^\s*\d+\$:\s*(.*)$/;
const AREA_RE = /^\s*\.area\s+([A-Za-z_][A-Za-z0-9_]*)\b/;
const GLOBL_RE = /^\s*\.globl\s+(.+)$/;
const EQU_RE = /^\s*[A-Za-z_][A-Za-z0-9_]*\s*==?/;
const IDENT_RE = /\b[A-Za-z_][A-Za-z0-9_]*\b/g;

/** Strip `;` comments and string/char literals while leaving assembly operands intact. */
function stripCommentAndStrings(line: string): string {
  let out = '';
  let inQuote: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuote) {
      if (ch === '\\' && i + 1 < line.length) {
        i++;
        continue;
      }
      if (ch === inQuote) {
        inQuote = null;
      }
      continue;
    }
    if (ch === ';') {
      break;
    }
    if (ch === '"' || ch === "'") {
      inQuote = ch;
      out += ' ';
      continue;
    }
    out += ch;
  }
  return out;
}

/** Check whether a trimmed non-comment instruction line has no fall-through. */
function analyzeBlockEnd(lines: string[], isCodeArea: boolean): boolean {
  if (!isCodeArea) return false;
  for (let i = lines.length - 1; i >= 0; i--) {
    let cleaned = stripCommentAndStrings(lines[i]).trim();
    if (!cleaned) continue;

    // Strip leading numeric local label (e.g., "00101$: ret")
    const numMatch = cleaned.match(NUMERIC_LOCAL_LABEL_RE);
    if (numMatch) {
      cleaned = numMatch[1].trim();
      if (!cleaned) continue;
    }

    // Strip leading named label on first line of block (e.g., "_foo:: ret")
    const lblMatch = cleaned.match(LABEL_RE);
    if (lblMatch) {
      cleaned = (lblMatch[3] ?? '').trim();
      if (!cleaned) continue;
    }

    const firstSpace = cleaned.search(/\s/);
    const mnemonic = (firstSpace === -1 ? cleaned : cleaned.slice(0, firstSpace)).toLowerCase();
    const operands = firstSpace === -1 ? '' : cleaned.slice(firstSpace + 1).trim();

    if (mnemonic.startsWith('.')) {
      // Data directive or assembler directive — never treat as code fall-through.
      if (DATA_DIRECTIVES.has(mnemonic)) return false;
      continue;
    }

    if (UNCONDITIONAL_RETS.has(mnemonic)) {
      // Conditional `ret z`, `ret nz`, etc. DO fall through.
      return operands.length > 0;
    }

    if (UNCONDITIONAL_JUMPS.has(mnemonic)) {
      // Conditional `jp z, addr` / `jr nz, label` have a comma and DO fall through.
      return operands.includes(',');
    }

    // Any other instruction falls through.
    return true;
  }
  return false;
}

/** Extract identifier tokens from instruction operands or data directives. */
function extractRefsFromLine(line: string): string[] {
  let cleaned = stripCommentAndStrings(line).trim();
  if (!cleaned) return [];

  // Strip leading numeric local label
  const numMatch = cleaned.match(NUMERIC_LOCAL_LABEL_RE);
  if (numMatch) {
    cleaned = numMatch[1].trim();
    if (!cleaned) return [];
  }

  // Strip leading named label definition (label: rest)
  const lblMatch = cleaned.match(LABEL_RE);
  if (lblMatch) {
    cleaned = (lblMatch[3] ?? '').trim();
    if (!cleaned) return [];
  }

  // Skip directives that cannot reference linkable symbols
  const firstSpace = cleaned.search(/\s/);
  if (firstSpace === -1) return [];
  const mnemonic = cleaned.slice(0, firstSpace).toLowerCase();
  if (
    mnemonic === '.globl' ||
    mnemonic === '.module' ||
    mnemonic === '.optsdcc' ||
    mnemonic === '.area' ||
    mnemonic === '.ascii' ||
    mnemonic === '.asciz' ||
    mnemonic === '.str' ||
    mnemonic === '.strz' ||
    mnemonic === '.strs' ||
    mnemonic === '.function' ||
    mnemonic === '.local'
  ) {
    return [];
  }

  const operands = cleaned.slice(firstSpace + 1);
  const matches = operands.match(IDENT_RE);
  return matches ?? [];
}

function parseGloblSymbols(rawList: string): string[] {
  const noComment = stripCommentAndStrings(rawList);
  return noComment
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function makeSymKey(unitIdx: number, label: string, exported: boolean): string {
  return exported ? `G:${label}` : `U${unitIdx}:${label}`;
}

function parseUnit(
  source: string,
  unitIdx: number,
  isCrt0: boolean,
  nextId: () => number
): ParsedUnit {
  const lines = source.split(/\r?\n/);
  const preamble: string[] = [];
  const globlLines: Array<{ line: string; symbols: string[] }> = [];
  const blocks: AsmBlock[] = [];

  let splitIndex = 0;
  if (isCrt0) {
    // In crt0.s, keep everything before `_bios_cls::` verbatim as the pinned startup preamble.
    const markerIdx = lines.findIndex((l) => /^\s*_bios_cls::\s*(?:;.*)?$/.test(l));
    if (markerIdx === -1) {
      return {
        unitIdx,
        isCrt0,
        preamble: lines,
        globlLines: [],
        blocks: [],
      };
    }
    preamble.push(...lines.slice(0, markerIdx));
    splitIndex = markerIdx;
  }

  let currentArea = isCrt0 ? '_CODE' : '';
  let currentAreaDecl = isCrt0 ? '    .area _CODE' : '';
  let currentBlock: AsmBlock | null = null;

  const flushBlock = () => {
    if (!currentBlock) return;
    currentBlock.canFallThrough = analyzeBlockEnd(currentBlock.lines, currentBlock.isCodeArea);
    for (const l of currentBlock.lines) {
      for (const ref of extractRefsFromLine(l)) {
        currentBlock.refs.add(ref);
      }
    }
    blocks.push(currentBlock);
    currentBlock = null;
  };

  const ensureAnonBlock = (line: string) => {
    if (!currentBlock) {
      const pinned = ALWAYS_PINNED_AREAS.has(currentArea) || !currentArea;
      currentBlock = {
        id: nextId(),
        unitIdx,
        area: currentArea,
        areaDecl: currentAreaDecl,
        label: '',
        exported: false,
        symKey: null,
        lines: [],
        refs: new Set(),
        pinned,
        canFallThrough: false,
        isCodeArea: CODE_AREAS.has(currentArea) || currentArea === '_GSINIT',
        edges: [],
      };
    }
    currentBlock.lines.push(line);
  };

  for (let i = splitIndex; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!isCrt0) {
      const globlMatch = line.match(GLOBL_RE);
      if (globlMatch) {
        globlLines.push({ line, symbols: parseGloblSymbols(globlMatch[1]) });
        continue;
      }
    }

    const areaMatch = line.match(AREA_RE);
    if (areaMatch) {
      flushBlock();
      currentArea = areaMatch[1];
      currentAreaDecl = line;
      continue;
    }

    // Keep module/optsdcc/symbol-equate lines before the first area/block in preamble.
    if (!currentArea && !currentBlock) {
      preamble.push(line);
      continue;
    }

    // Standalone comment/blank lines outside any block in user units stay attached cleanly.
    if (!currentBlock && (!trimmed || trimmed.startsWith(';'))) {
      if (ALWAYS_PINNED_AREAS.has(currentArea)) {
        ensureAnonBlock(line);
      }
      continue;
    }

    // Preserve file-scope equates (e.g. `_REG = 0x12`) in preamble.
    if (!isCrt0 && EQU_RE.test(line) && !currentBlock) {
      preamble.push(line);
      continue;
    }

    // Check for a top-level named label (excluding SDCC numeric local labels ending in `$`).
    const lblMatch = line.match(LABEL_RE);
    if (lblMatch && !trimmed.startsWith('.')) {
      const label = lblMatch[1];
      const exported = lblMatch[2] === '::';
      const inPinnedArea = ALWAYS_PINNED_AREAS.has(currentArea);

      // Inside pinned areas (like _GSINIT/_DABS/_CABS), keep labels in pinned blocks.
      flushBlock();
      currentBlock = {
        id: nextId(),
        unitIdx,
        area: currentArea,
        areaDecl: currentAreaDecl,
        label,
        exported,
        symKey: makeSymKey(unitIdx, label, exported),
        lines: [line],
        refs: new Set(),
        pinned: inPinnedArea,
        canFallThrough: false,
        isCodeArea: CODE_AREAS.has(currentArea) || currentArea === '_GSINIT',
        edges: [],
      };
      continue;
    }

    ensureAnonBlock(line);
  }

  flushBlock();
  return { unitIdx, isCrt0, preamble, globlLines, blocks };
}

function pairInitializedBlocks(unit: ParsedUnit): void {
  const initialized = unit.blocks.filter((b) => b.area === '_INITIALIZED');
  const initializer = unit.blocks.filter((b) => b.area === '_INITIALIZER');
  if (initialized.length === 0 && initializer.length === 0) return;

  const initerByLabel = new Map<string, AsmBlock>();
  for (const b of initializer) {
    if (!b.label) {
      // Unexpected anonymous initializer block — pin all pairs conservatively.
      for (const x of initialized) x.pinned = true;
      for (const x of initializer) x.pinned = true;
      return;
    }
    initerByLabel.set(b.label, b);
  }

  const matchedIniters = new Set<number>();
  const pairs: Array<[AsmBlock, AsmBlock]> = [];

  for (const b of initialized) {
    const pair = b.label ? initerByLabel.get(`__xinit_${b.label}`) : undefined;
    if (!pair) {
      // Unpaired _INITIALIZED symbol — pin all to keep ldir layout intact.
      for (const x of initialized) x.pinned = true;
      for (const x of initializer) x.pinned = true;
      return;
    }
    matchedIniters.add(pair.id);
    pairs.push([b, pair]);
  }

  // Ensure every _INITIALIZER block also had a matching _INITIALIZED block.
  if (matchedIniters.size !== initializer.length) {
    for (const x of initialized) x.pinned = true;
    for (const x of initializer) x.pinned = true;
    return;
  }

  for (const [initd, initer] of pairs) {
    initd.edges.push(initer.id);
    initer.edges.push(initd.id);
  }
}

function emitUserUnit(unit: ParsedUnit, keptIds: Set<number>): string {
  const keptBlocks = unit.blocks.filter((b) => keptIds.has(b.id));

  // Track which symbols are defined or referenced by kept blocks in this unit.
  const aliveSymbols = new Set<string>();
  for (const b of keptBlocks) {
    if (b.label) aliveSymbols.add(b.label);
    for (const r of b.refs) aliveSymbols.add(r);
  }

  const out: string[] = [...unit.preamble];

  for (const g of unit.globlLines) {
    const keepSyms = g.symbols.filter(
      (sym) => aliveSymbols.has(sym) || sym.startsWith('l__') || sym.startsWith('s__')
    );
    if (keepSyms.length === g.symbols.length) {
      out.push(g.line);
    } else if (keepSyms.length > 0) {
      out.push(`\t.globl ${keepSyms.join(', ')}`);
    }
  }

  let lastAreaDecl = '';
  for (const b of keptBlocks) {
    if (b.areaDecl && b.areaDecl !== lastAreaDecl) {
      out.push(b.areaDecl);
      lastAreaDecl = b.areaDecl;
    }
    out.push(...b.lines);
  }

  return `${out.join('\n')}\n`;
}

function emitCrt0Unit(unit: ParsedUnit, keptIds: Set<number>): string {
  const out: string[] = [...unit.preamble];
  let lastArea = '_CODE';
  for (const b of unit.blocks) {
    if (keptIds.has(b.id)) {
      if (b.area && b.area !== lastArea && b.areaDecl) {
        out.push(b.areaDecl);
        lastArea = b.area;
      }
      out.push(...b.lines);
    }
  }
  return `${out.join('\n')}\n`;
}

function cleanUserSymbolName(label: string): string {
  return label.startsWith('_') ? label.slice(1) : label;
}

function isLinkableUserSymbol(b: AsmBlock): boolean {
  if (!b.label || b.pinned) return false;
  if (b.area === '_INITIALIZER' && b.label.startsWith('__xinit_')) return false;
  if (b.label.startsWith('___str_')) return false;
  return (
    CODE_AREAS.has(b.area) ||
    DATA_AREAS.has(b.area) ||
    INIT_AREAS.has(b.area)
  );
}

/**
 * Dead-code and dead-data pruner for SDCC 4.x Z80 assembly units plus MSX crt0.s.
 *
 * Performs whole-program reachability analysis starting from `_main`, startup
 * code, `_GSINIT`/`_GSFINAL`, and absolute (`_DABS`/`_CABS`) blocks.
 */
export function pruneMsxProject(
  userAsmUnits: string[],
  crt0Source: string,
  options: PruneOptions = {}
): PruneResult {
  const pruneUserCode = options.pruneUserCode ?? true;
  const pruneCrt0 = options.pruneCrt0 ?? true;

  if (!pruneUserCode && !pruneCrt0) {
    return {
      enabled: false,
      prunedUserAsm: userAsmUnits,
      prunedCrt0Asm: crt0Source,
      keptCrt0Symbols: [],
      prunedCrt0Symbols: [],
      prunedUserSymbols: [],
    };
  }

  let blockSeq = 0;
  const nextId = () => blockSeq++;

  const userUnits = userAsmUnits.map((asm, idx) => parseUnit(asm, idx, false, nextId));
  const crt0Unit = parseUnit(crt0Source, -1, true, nextId);
  const allUnits = [...userUnits, crt0Unit];
  const allBlocks: AsmBlock[] = [];

  for (const unit of allUnits) {
    if (!unit.isCrt0) {
      pairInitializedBlocks(unit);
    }
    // Add fall-through edges between consecutive code blocks in the same area.
    for (let i = 0; i < unit.blocks.length - 1; i++) {
      const curr = unit.blocks[i];
      const next = unit.blocks[i + 1];
      if (curr.canFallThrough && curr.area === next.area && curr.isCodeArea) {
        curr.edges.push(next.id);
      }
    }
    allBlocks.push(...unit.blocks);
  }

  // Build symbol definition lookup: global `G:<sym>` and unit-local `U<idx>:<sym>`.
  const symToBlocks = new Map<string, number[]>();
  const registerSym = (key: string, blockId: number) => {
    const existing = symToBlocks.get(key);
    if (existing) {
      existing.push(blockId);
    } else {
      symToBlocks.set(key, [blockId]);
    }
  };

  for (const b of allBlocks) {
    if (b.symKey) {
      registerSym(b.symKey, b.id);
    }
  }

  // Require `_main` to exist before pruning anything so linker errors stay untouched.
  const mainRoots = symToBlocks.get('G:_main');
  if (!mainRoots || mainRoots.length === 0) {
    return {
      enabled: false,
      prunedUserAsm: userAsmUnits,
      prunedCrt0Asm: crt0Source,
      keptCrt0Symbols: [],
      prunedCrt0Symbols: [],
      prunedUserSymbols: [],
    };
  }

  // Determine roots: `_main`, all pinned blocks, and (if a side is disabled) all blocks on that side.
  const reachable = new Set<number>();
  const queue: number[] = [];

  const enqueue = (id: number) => {
    if (!reachable.has(id)) {
      reachable.add(id);
      queue.push(id);
    }
  };

  for (const id of mainRoots) enqueue(id);
  for (const b of allBlocks) {
    if (b.pinned) enqueue(b.id);
    if (b.unitIdx === -1 && !pruneCrt0) enqueue(b.id);
    if (b.unitIdx >= 0 && !pruneUserCode) enqueue(b.id);
  }

  // BFS reachability traversal.
  while (queue.length > 0) {
    const currId = queue.shift()!;
    const block = allBlocks[currId];

    for (const edgeId of block.edges) {
      enqueue(edgeId);
    }

    for (const ref of block.refs) {
      const localKey = `U${block.unitIdx}:${ref}`;
      const localTargets = symToBlocks.get(localKey);
      if (localTargets) {
        for (const t of localTargets) enqueue(t);
        continue;
      }
      const globalKey = `G:${ref}`;
      const globalTargets = symToBlocks.get(globalKey);
      if (globalTargets) {
        for (const t of globalTargets) enqueue(t);
      }
    }
  }

  // Collect stats for crt0 exported runtime symbols.
  const keptCrt0Symbols: string[] = [];
  const prunedCrt0Symbols: string[] = [];
  for (const b of crt0Unit.blocks) {
    if (!b.exported || !b.label) continue;
    const clean = cleanUserSymbolName(b.label);
    if (reachable.has(b.id)) {
      keptCrt0Symbols.push(clean);
    } else {
      prunedCrt0Symbols.push(clean);
    }
  }

  // Collect stats for pruned user symbols (excluding internal strings & __xinit_ mirrors).
  const prunedUserSymbols: string[] = [];
  for (const unit of userUnits) {
    for (const b of unit.blocks) {
      if (!reachable.has(b.id) && isLinkableUserSymbol(b)) {
        prunedUserSymbols.push(cleanUserSymbolName(b.label));
      }
    }
  }

  const prunedUserAsm = pruneUserCode
    ? userUnits.map((u) => emitUserUnit(u, reachable))
    : userAsmUnits;

  const prunedCrt0Asm = pruneCrt0
    ? emitCrt0Unit(crt0Unit, reachable)
    : crt0Source;

  return {
    enabled: true,
    prunedUserAsm,
    prunedCrt0Asm,
    keptCrt0Symbols,
    prunedCrt0Symbols,
    prunedUserSymbols,
  };
}
