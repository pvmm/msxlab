import type { CompileWorkerRequest, CompileWorkerResponse } from './compile.worker';
import { compileMsxCProject, type CCompileOptions, type CCompileResult } from './sdcc';
import type { AssembleResult } from './z80';
import { ProjectFile } from '../types/msx';

interface PendingJob {
  kind: 'c' | 'asm';
  onProgress?: (stage: string) => void;
  resolve: (value: CCompileResult | AssembleResult) => void;
  reject: (err: Error) => void;
}

let workerInstance: Worker | null = null;
let workerFailed = false;
let nextJobId = 1;
const pendingJobs = new Map<number, PendingJob>();

function getAppBaseUrl(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  return new URL(import.meta.env.BASE_URL, window.location.href).href;
}

function resetWorkerWithError(reason: string): void {
  if (workerInstance) {
    try {
      workerInstance.terminate();
    } catch {
      // Ignore cleanup errors
    }
    workerInstance = null;
  }
  const jobs = Array.from(pendingJobs.entries());
  pendingJobs.clear();
  for (const [, job] of jobs) {
    job.reject(new Error(reason));
  }
}

function getCompileWorker(): Worker | null {
  if (workerFailed || typeof Worker === 'undefined') {
    return null;
  }
  if (workerInstance) {
    return workerInstance;
  }

  try {
    const worker = new Worker(new URL('./compile.worker.ts', import.meta.url), {
      type: 'module',
    });

    worker.addEventListener('message', (event: MessageEvent<CompileWorkerResponse>) => {
      const msg = event.data;
      if (!msg) return;
      const job = pendingJobs.get(msg.id);
      if (!job) return;

      if (msg.type === 'progress') {
        job.onProgress?.(msg.stage);
        return;
      }

      pendingJobs.delete(msg.id);
      if (msg.type === 'c-result' || msg.type === 'asm-result') {
        job.resolve(msg.result);
      } else if (msg.type === 'error') {
        job.reject(new Error(msg.message));
      }
    });

    worker.addEventListener('error', (event: ErrorEvent) => {
      workerFailed = true;
      resetWorkerWithError(event.message || 'Compiler worker failed');
    });

    workerInstance = worker;
    return worker;
  } catch {
    workerFailed = true;
    return null;
  }
}

export async function compileMsxCInWorker(
  files: ProjectFile[],
  options: CCompileOptions = {}
): Promise<CCompileResult> {
  const baseUrl = options.baseUrl ?? getAppBaseUrl();
  const worker = getCompileWorker();
  if (!worker) {
    return compileMsxCProject(files, { ...options, baseUrl });
  }

  const { onProgress, ...serializableOptions } = options;
  const id = nextJobId++;

  return new Promise<CCompileResult>((resolve, reject) => {
    pendingJobs.set(id, {
      kind: 'c',
      onProgress,
      resolve: (res) => resolve(res as CCompileResult),
      reject,
    });

    const payload: CompileWorkerRequest = {
      id,
      kind: 'c',
      files: files.map((f) => ({ name: f.name, content: f.content })),
      options: { ...serializableOptions, baseUrl },
    };

    try {
      worker.postMessage(payload);
    } catch {
      pendingJobs.delete(id);
      workerFailed = true;
      compileMsxCProject(files, { ...options, baseUrl }).then(resolve, reject);
    }
  });
}

export async function assemblePasmoInWorker(source: string): Promise<AssembleResult> {
  const worker = getCompileWorker();
  if (!worker) {
    return Promise.reject(new Error('Pasmo assembler worker unavailable'));
  }

  const id = nextJobId++;

  return new Promise<AssembleResult>((resolve, reject) => {
    pendingJobs.set(id, {
      kind: 'asm',
      resolve: (res) => resolve(res as AssembleResult),
      reject,
    });

    const payload: CompileWorkerRequest = {
      id,
      kind: 'asm',
      source,
      baseUrl: getAppBaseUrl(),
    };

    try {
      worker.postMessage(payload);
    } catch {
      pendingJobs.delete(id);
      workerFailed = true;
      try {
        reject(new Error('Pasmo assembler worker unavailable'));
      } catch (err) {
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    }
  });
}
