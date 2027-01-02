import { ProjectFile } from '../../types/msx';
import { buildMcppArgs, buildSdccArgs, getBuildProfile } from './profiles';
import { pruneMsxProject } from './pruner';
import {
  buildLinkScript,
  getDirname,
  ihxToRom,
  isCSourceFile,
  normalizeProjectPath,
  parseLineDiagnostic,
  parseMapSizes,
} from './romLinker';
import { CRT0_C_SOURCE, CRT0_SOURCE, MSX_H_SOURCE } from './sdk';
import { ensureToolchain, resolveToolchainAssetUrl, setToolchainBaseUrl } from './toolchain';
import { CCompileError, CCompileOptions, CCompileResult } from './types';

export async function compileMsxCProject(
  inputFiles: ProjectFile[],
  options: CCompileOptions = {}
): Promise<CCompileResult> {
  const start = performance.now();
  setToolchainBaseUrl(options.baseUrl);
  const logs: string[] = [];
  const errors: CCompileError[] = [];
  const warnings: string[] = [];

  const profile = getBuildProfile(options.profileId);
  const std = options.std ?? profile.std;
  const optimize = options.optimize ?? profile.optimize;
  const shouldPrune = options.prune ?? profile.prune;
  const extraMcppDefines = [
    ...(profile.extraMcppDefines ?? []),
    ...(options.extraMcppDefines ?? []),
  ];
  const extraSdccFlags = [
    ...(profile.extraSdccFlags ?? []),
    ...(options.extraSdccFlags ?? []),
  ];

  // Normalize paths and preserve unique project files
  const files: ProjectFile[] = [];
  const seenNames = new Set<string>();
  for (const f of inputFiles) {
    const name = normalizeProjectPath(f.name);
    if (!name || seenNames.has(name)) continue;
    seenNames.add(name);
    files.push({
      name,
      content: f.content.endsWith('\n') ? f.content : `${f.content}\n`,
    });
  }

  const cFiles = files.filter((f) => isCSourceFile(f.name));
  if (cFiles.length === 0) {
    return {
      ok: false,
      fileCount: 0,
      codeSize: 0,
      romSize: 0,
      dataSize: 0,
      durationMs: Math.round(performance.now() - start),
      profileId: profile.id,
      profileLabel: profile.label,
      errors: [{ line: 1, message: 'No .c source files in project. Add at least one .c file.' }],
      warnings,
      logs,
    };
  }

  const runtimeCFile: ProjectFile = {
    name: '__msx_crt0.c',
    content: CRT0_C_SOURCE,
  };
  const compileFiles = [...cFiles, runtimeCFile];

  let tc: Awaited<ReturnType<typeof ensureToolchain>>;
  try {
    tc = await ensureToolchain(options.toolchainId, options.onProgress);
  } catch (err) {
    return {
      ok: false,
      fileCount: cFiles.length,
      codeSize: 0,
      romSize: 0,
      dataSize: 0,
      durationMs: Math.round(performance.now() - start),
      profileId: profile.id,
      profileLabel: profile.label,
      errors: [{ line: 1, message: err instanceof Error ? err.message : String(err) }],
      warnings,
      logs,
    };
  }

  const { manifest } = tc;
  const locate = (file: string) => resolveToolchainAssetUrl(manifest, file);
  const projectFileSet = new Set([...files.map((f) => f.name), runtimeCFile.name]);
  const compiledUnits: Array<{ sourceFile: ProjectFile; relPath: string; rawAsm: string }> = [];
  const sdccArgs = buildSdccArgs(manifest, std, optimize, '/out.asm', {
    sdccCall: profile.sdccCall,
    extraFlags: extraSdccFlags,
  });

  for (let i = 0; i < compileFiles.length; i++) {
    const sourceFile = compileFiles[i];
    const relPath = `/unit_${i}.rel`;
    const unitLabel = compileFiles.length > 1 ? ` (${i + 1}/${compileFiles.length})` : '';

    // Stage 1: Preprocess with mcpp
    options.onProgress?.(`Preprocessing ${sourceFile.name}${unitLabel}...`);
    const mcppErrs: string[] = [];
    const mcpp = await tc.createMcpp({
      wasmBinary: tc.wasm.mcpp.slice(0),
      locateFile: locate,
      print: (line: string) => logs.push(line),
      printErr: (line: string) => mcppErrs.push(line),
    });

    const headerDirs = new Set<string>(['/include']);
    for (const name of Object.keys(tc.headers)) {
      const dir = getDirname(name);
      if (dir) headerDirs.add(`/include/${dir}`);
    }
    for (const dir of headerDirs) {
      mcpp.FS.mkdirTree(dir);
    }
    for (const [name, data] of Object.entries(tc.headers)) {
      mcpp.FS.writeFile(`/include/${name}`, data);
    }
    mcpp.FS.writeFile('/include/msx.h', MSX_H_SOURCE);

    mcpp.FS.mkdirTree('/project');
    for (const projFile of files) {
      const dir = getDirname(projFile.name);
      if (dir) mcpp.FS.mkdirTree(`/project/${dir}`);
      mcpp.FS.writeFile(`/project/${projFile.name}`, projFile.content);
    }
    mcpp.FS.writeFile(`/project/${runtimeCFile.name}`, runtimeCFile.content);

    const mcppExit = mcpp.callMain(
      buildMcppArgs(manifest, std, `/project/${sourceFile.name}`, '/out.i', extraMcppDefines)
    );

    for (const raw of mcppErrs) {
      if (!raw.trim()) continue;
      const diag = parseLineDiagnostic(raw, sourceFile.name);
      const diagFile = projectFileSet.has(diag.file) ? diag.file : sourceFile.name;
      if (diag.isWarning && mcppExit === 0) {
        warnings.push(`${diagFile}:${diag.line}: ${diag.message}`);
      } else if (/error|fatal|not found|unterminated|illegal/i.test(raw) || mcppExit !== 0) {
        errors.push({ file: diagFile, line: diag.line, message: diag.message });
      }
    }

    if (mcppExit !== 0) {
      if (errors.length === 0) {
        errors.push({ file: sourceFile.name, line: 1, message: `Preprocessing ${sourceFile.name} failed.` });
      }
      return {
        ok: false,
        fileCount: cFiles.length,
        codeSize: 0,
        romSize: 0,
        dataSize: 0,
        durationMs: Math.round(performance.now() - start),
        toolchainId: manifest.id,
        toolchainLabel: manifest.label,
        profileId: profile.id,
        profileLabel: profile.label,
        errors,
        warnings,
        logs,
      };
    }

    const preprocessed = mcpp.FS.readFile('/out.i', { encoding: 'utf8' }) as string;
    const preBytes = new TextEncoder().encode(preprocessed);
    const isRuntimeCFile = sourceFile.name === runtimeCFile.name;

    // Stage 2: Compile C to Z80 assembly with SDCC
    options.onProgress?.(`Compiling ${sourceFile.name}${unitLabel} (${manifest.label} · ${profile.shortLabel})...`);
    const sdccErrs: string[] = [];
    let stdinPos = 0;
    const sdcc = await tc.createSdcc({
      wasmBinary: tc.wasm.sdcc.slice(0),
      locateFile: locate,
      stdin: () => (stdinPos < preBytes.length ? preBytes[stdinPos++] : null),
      print: (line: string) => logs.push(line),
      printErr: (line: string) => sdccErrs.push(line),
    });

    let sdccExit: number;
    if (isRuntimeCFile) {
      sdccExit = sdcc.callMain([
        ...sdccArgs.filter((arg) => arg !== './this.program'),
      ]);
    } else {
      sdccExit = sdcc.callMain([...sdccArgs]);
    }

    for (const raw of sdccErrs) {
      if (!raw.trim()) continue;
      const diag = parseLineDiagnostic(raw, sourceFile.name);
      const diagFile = projectFileSet.has(diag.file) ? diag.file : sourceFile.name;
      if (diag.isWarning) {
        warnings.push(`${diagFile}:${diag.line}: ${diag.message}`);
      } else if (/error|syntax|fatal|undefined/i.test(raw) || sdccExit !== 0) {
        errors.push({ file: diagFile, line: diag.line, message: diag.message });
      }
    }

    if (sdccExit !== 0) {
      if (errors.length === 0) {
        errors.push({ file: sourceFile.name, line: 1, message: `Compiling ${sourceFile.name} failed.` });
      }
      return {
        ok: false,
        fileCount: cFiles.length,
        codeSize: 0,
        romSize: 0,
        dataSize: 0,
        durationMs: Math.round(performance.now() - start),
        toolchainId: manifest.id,
        toolchainLabel: manifest.label,
        profileId: profile.id,
        profileLabel: profile.label,
        errors,
        warnings,
        logs,
      };
    }

    const asm = sdcc.FS.readFile('/out.asm', { encoding: 'utf8' }) as string;
    compiledUnits.push({ sourceFile, relPath, rawAsm: asm });
  }

  const assembleUnit = async (
    asm: string,
    relPath: string
  ): Promise<{ ok: true; data: Uint8Array } | { ok: false; errs: string[] }> => {
    const asErrs: string[] = [];
    const asMod = await tc.createSdasz80({
      wasmBinary: tc.wasm.sdasz80.slice(0),
      locateFile: locate,
      print: (line: string) => logs.push(line),
      printErr: (line: string) => asErrs.push(line),
    });
    asMod.FS.writeFile('/out.asm', asm);
    const asExit = asMod.callMain(['-g', '-o', relPath, '/out.asm']);
    if (asExit !== 0) {
      return { ok: false, errs: asErrs.filter((l) => l.trim().length > 0) };
    }
    return { ok: true, data: new Uint8Array(asMod.FS.readFile(relPath) as Uint8Array) };
  };

  const linkAll = async (
    crt0Rel: Uint8Array,
    relObjects: Array<{ relPath: string; data: Uint8Array }>
  ): Promise<
    | { ok: true; ihx: string; mapText: string; ldWarnings: string[] }
    | { ok: false; errs: string[] }
  > => {
    const ldErrs: string[] = [];
    const ldMod = await tc.createSdldz80({
      wasmBinary: tc.wasm.sdld.slice(0),
      locateFile: locate,
      print: (line: string) => logs.push(line),
      printErr: (line: string) => ldErrs.push(line),
    });

    const libFileName = manifest.z80Lib.split('/').pop() || 'z80.lib';
    ldMod.FS.mkdirTree('/lib');
    ldMod.FS.writeFile(`/lib/${libFileName}`, tc.z80Lib);
    ldMod.FS.writeFile('/crt0.rel', crt0Rel);
    for (const obj of relObjects) {
      ldMod.FS.writeFile(obj.relPath, obj.data);
    }

    ldMod.FS.writeFile('/link.lk', buildLinkScript(manifest, relObjects.map((o) => o.relPath)));

    const ldExit = ldMod.callMain(['-nf', '/link.lk']);
    const meaningfulLdErrs = ldErrs.filter((l) => l.trim().length > 0);
    if (ldExit !== 0) {
      return { ok: false, errs: meaningfulLdErrs };
    }

    const ihx = ldMod.FS.readFile('/main.ihx', { encoding: 'utf8' }) as string;
    let mapText = '';
    try {
      mapText = ldMod.FS.readFile('/main.map', { encoding: 'utf8' }) as string;
    } catch {
      mapText = '';
    }
    return { ok: true, ihx, mapText, ldWarnings: meaningfulLdErrs };
  };

  const assembleAndLink = async (
    unitAsmList: string[],
    crt0Rel: Uint8Array,
    labelPrefix: string
  ): Promise<
    | { ok: true; ihx: string; mapText: string; ldWarnings: string[]; asmText: string }
    | { ok: false; stage: 'as'; file: string; errs: string[]; asmText: string }
    | { ok: false; stage: 'ld'; errs: string[]; asmText: string }
  > => {
    const relObjects: Array<{ relPath: string; data: Uint8Array }> = [];
    const asmChunks: string[] = [];

    for (let i = 0; i < compiledUnits.length; i++) {
      const { sourceFile, relPath } = compiledUnits[i];
      const unitAsm = unitAsmList[i];
      const unitLabel = compiledUnits.length > 1 ? ` (${i + 1}/${compiledUnits.length})` : '';
      asmChunks.push(`; === ${sourceFile.name} ===\n${unitAsm}`);
      options.onProgress?.(`${labelPrefix}${sourceFile.name}${unitLabel}...`);
      const asRes = await assembleUnit(unitAsm, relPath);
      if (!asRes.ok) {
        return {
          ok: false,
          stage: 'as',
          file: sourceFile.name,
          errs: asRes.errs,
          asmText: asmChunks.join('\n'),
        };
      }
      relObjects.push({ relPath, data: asRes.data });
    }

    options.onProgress?.(
      compileFiles.length > 1
        ? `Linking ${compileFiles.length} object files into MSX ROM...`
        : 'Linking MSX ROM cartridge...'
    );
    const ldRes = await linkAll(crt0Rel, relObjects);
    if (!ldRes.ok) {
      return { ok: false, stage: 'ld', errs: ldRes.errs, asmText: asmChunks.join('\n') };
    }
    return { ...ldRes, asmText: asmChunks.join('\n') };
  };

  // Stage 3: Dead-code/data & unused crt0.s runtime pruning (controlled by build profile)
  const rawAsmList = compiledUnits.map((u) => u.rawAsm);
  let prunedCrt0Count = 0;
  let prunedUserCount = 0;
  let prunedSymbols: string[] = [];
  let buildRes: Awaited<ReturnType<typeof assembleAndLink>>;

  if (shouldPrune) {
    options.onProgress?.('Pruning unused code, data, and crt0 routines...');
    const pruned = pruneMsxProject(rawAsmList, CRT0_SOURCE);
    let activeCrt0Rel = tc.crt0Rel;

    if (pruned.enabled) {
      if (pruned.prunedCrt0Symbols.length > 0) {
        const cacheKey = pruned.keptCrt0Symbols.slice().sort().join(',');
        const cached = tc.crt0Cache.get(cacheKey);
        if (cached) {
          activeCrt0Rel = cached;
        } else {
          const crt0Res = await assembleUnit(pruned.prunedCrt0Asm, '/crt0.rel');
          if (crt0Res.ok) {
            tc.crt0Cache.set(cacheKey, crt0Res.data);
            activeCrt0Rel = crt0Res.data;
          }
        }
      }

      buildRes = await assembleAndLink(pruned.prunedUserAsm, activeCrt0Rel, 'Assembling ');
      if (buildRes.ok) {
        prunedCrt0Count = activeCrt0Rel === tc.crt0Rel ? 0 : pruned.prunedCrt0Symbols.length;
        prunedUserCount = pruned.prunedUserSymbols.length;
        prunedSymbols = [
          ...(prunedCrt0Count > 0 ? pruned.prunedCrt0Symbols : []),
          ...pruned.prunedUserSymbols,
        ];
      } else {
        // Safety net: retry once unpruned so pruning can never break valid C code
        warnings.push('Pruning fallback: retrying unpruned build.');
        buildRes = await assembleAndLink(rawAsmList, tc.crt0Rel, 'Assembling ');
      }
    } else {
      buildRes = await assembleAndLink(rawAsmList, tc.crt0Rel, 'Assembling ');
    }
  } else {
    buildRes = await assembleAndLink(rawAsmList, tc.crt0Rel, 'Assembling ');
  }

  if (!buildRes.ok) {
    if (buildRes.stage === 'as') {
      for (const raw of buildRes.errs) {
        errors.push({ file: buildRes.file, line: 1, message: raw.trim() });
      }
      if (errors.length === 0) {
        errors.push({
          file: buildRes.file,
          line: 1,
          message: `Assembling ${buildRes.file} failed.`,
        });
      }
    } else {
      for (const raw of buildRes.errs) {
        errors.push({ line: 1, message: raw.trim() });
      }
      if (errors.length === 0) {
        errors.push({
          line: 1,
          message: 'Linking failed (check undefined symbols or missing main()).',
        });
      }
    }
    return {
      ok: false,
      asm: buildRes.asmText,
      fileCount: cFiles.length,
      codeSize: 0,
      romSize: 0,
      dataSize: 0,
      durationMs: Math.round(performance.now() - start),
      toolchainId: manifest.id,
      toolchainLabel: manifest.label,
      profileId: profile.id,
      profileLabel: profile.label,
      errors,
      warnings,
      logs,
    };
  }

  for (const raw of buildRes.ldWarnings) {
    warnings.push(raw);
  }

  const { romBytes, maxOffset } = ihxToRom(buildRes.ihx, 0x4000, options.minRomSize ?? 16384);
  const { codeSize, dataSize } = parseMapSizes(buildRes.mapText);

  return {
    ok: true,
    romBytes,
    ihx: buildRes.ihx,
    asm: buildRes.asmText,
    fileCount: cFiles.length,
    codeSize: codeSize || maxOffset,
    romSize: romBytes.length,
    dataSize,
    durationMs: Math.round(performance.now() - start),
    toolchainId: manifest.id,
    toolchainLabel: manifest.label,
    profileId: profile.id,
    profileLabel: profile.label,
    prunedCrt0Count,
    prunedUserCount,
    prunedSymbols,
    errors: [],
    warnings,
    logs,
  };
}

export async function compileMsxC(
  source: string,
  options: CCompileOptions = {}
): Promise<CCompileResult> {
  return compileMsxCProject([{ name: 'main.c', content: source }], options);
}
