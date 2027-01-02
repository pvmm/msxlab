import { compileMsxCProject, type CCompileOptions, type CCompileResult } from './sdcc';
import { assemblePasmo } from './pasmo';
import type { AssembleResult } from './z80';
import { ProjectFile } from '../types/msx';

export type CompileWorkerRequest =
  | {
      id: number;
      kind: 'c';
      files: ProjectFile[];
      options: Omit<CCompileOptions, 'onProgress'>;
    }
  | {
      id: number;
      kind: 'asm';
      source: string;
      baseUrl?: string;
    };

export type CompileWorkerResponse =
  | { id: number; type: 'progress'; stage: string }
  | { id: number; type: 'c-result'; result: CCompileResult }
  | { id: number; type: 'asm-result'; result: AssembleResult }
  | { id: number; type: 'error'; message: string };

interface WorkerScopeLike {
  postMessage: (message: CompileWorkerResponse) => void;
  addEventListener: (
    type: 'message',
    listener: (event: MessageEvent<CompileWorkerRequest>) => void
  ) => void;
}

const workerScope = globalThis as unknown as WorkerScopeLike;

function post(msg: CompileWorkerResponse): void {
  workerScope.postMessage(msg);
}

workerScope.addEventListener('message', async (event: MessageEvent<CompileWorkerRequest>) => {
  const req = event.data;
  if (!req) return;

  try {
    if (req.kind === 'asm') {
      const result = await assemblePasmo(req.source, req.baseUrl ?? '/');
      post({ id: req.id, type: 'asm-result', result });
      return;
    }

    if (req.kind === 'c') {
      const result = await compileMsxCProject(req.files, {
        ...req.options,
        onProgress: (stage) => post({ id: req.id, type: 'progress', stage }),
      });
      post({ id: req.id, type: 'c-result', result });
    }
  } catch (err) {
    post({
      id: req.id,
      type: 'error',
      message: err instanceof Error ? err.message : String(err),
    });
  }
});
