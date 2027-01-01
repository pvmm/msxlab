import React, { useMemo, useState } from 'react';
import { ArrowRight, Code2, Play, Plus, Search, Trash2 } from 'lucide-react';
import { EXAMPLE_PENS, REFERENCE_ITEMS } from '../data/examples';
import { ExamplePen, PenMode, SavedPen } from '../types/msx';

interface ExamplesViewProps {
  onLoadExample: (example: ExamplePen, autoRun: boolean) => void;
}

const EXAMPLE_CATEGORIES = ['All', 'Games', 'Graphics', 'Audio', 'Starter', 'Assembly', 'C (SDCC)'] as const;

export const ExamplesView: React.FC<ExamplesViewProps> = ({ onLoadExample }) => {
  const [category, setCategory] = useState<(typeof EXAMPLE_CATEGORIES)[number]>('All');

  const filtered = useMemo(() => {
    if (category === 'All') return EXAMPLE_PENS;
    return EXAMPLE_PENS.filter((ex) => ex.category === category);
  }, [category]);

  return (
    <div className="mx-auto flex h-full w-full max-w-6xl flex-col overflow-y-auto px-6 py-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#1F2430] pb-6 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#E6E9F0] sm:text-3xl">
            Example Programs
          </h1>
          <p className="mt-1.5 text-sm text-[#8B95A8]">
            Explore games, graphics, PSG chiptunes, and Z80 assembly demos built for the in-browser MSX emulator.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#242936] bg-[#10131A] p-1">
          {EXAMPLE_CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                category === cat
                  ? 'bg-[#1D222E] text-[#E6E9F0]'
                  : 'text-[#6E7A91] hover:text-[#CBD3E1]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {filtered.map((ex) => (
          <div
            key={ex.id}
            className="flex flex-col justify-between rounded-lg border border-[#1F2430] bg-[#10131A] p-5 transition-colors hover:border-[#323A4D]"
          >
            <div>
              <div className="flex items-center gap-2 text-xs text-[#6E7A91]">
                <span>{ex.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{ex.screenMode}</span>
                <span aria-hidden="true">·</span>
                <span>{ex.mode === 'asm' ? 'Z80 ASM' : ex.mode === 'c' ? 'C (SDCC)' : 'BASIC'}</span>
                {ex.files && ex.files.length > 1 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{ex.files.length} files</span>
                  </>
                )}
              </div>
              <h2 className="mt-2 font-display text-lg font-semibold text-[#E6E9F0]">{ex.title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#8B95A8]">{ex.description}</p>
              {ex.controls && (
                <p className="mt-2.5 text-xs text-[#636D82]">Controls: {ex.controls}</p>
              )}
            </div>

            <div className="mt-5 flex items-center gap-2 border-t border-[#1A1F2B] pt-4">
              <button
                onClick={() => onLoadExample(ex, true)}
                className="flex items-center gap-1.5 rounded-md bg-[#E5A034] px-3.5 py-1.5 text-xs font-semibold text-[#0B0D11] transition-colors hover:bg-[#F0B24C]"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Run Demo
              </button>
              <button
                onClick={() => onLoadExample(ex, false)}
                className="flex items-center gap-1.5 rounded-md border border-[#242936] px-3.5 py-1.5 text-xs font-medium text-[#CBD3E1] transition-colors hover:bg-[#191E2A]"
              >
                <Code2 className="h-3.5 w-3.5" />
                Open Source
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

interface SavedPensViewProps {
  pens: SavedPen[];
  onOpenPen: (pen: SavedPen) => void;
  onDeletePen: (id: string) => void;
  onNewPen: () => void;
}

export const SavedPensView: React.FC<SavedPensViewProps> = ({
  pens,
  onOpenPen,
  onDeletePen,
  onNewPen,
}) => {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return pens;
    return pens.filter((p) => p.title.toLowerCase().includes(q) || p.mode.includes(q));
  }, [pens, query]);

  return (
    <div className="mx-auto flex h-full w-full max-w-5xl flex-col overflow-y-auto px-6 py-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#1F2430] pb-6 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#E6E9F0] sm:text-3xl">
            Saved Pens
          </h1>
          <p className="mt-1.5 text-sm text-[#8B95A8]">
            Programs saved locally in your browser. Use Share in the editor to copy a portable link.
          </p>
        </div>

        <button
          onClick={onNewPen}
          className="flex items-center gap-1.5 rounded-md bg-[#E5A034] px-4 py-2 text-xs font-semibold text-[#0B0D11] whitespace-nowrap transition-colors hover:bg-[#F0B24C]"
        >
          <Plus className="h-3.5 w-3.5" />
          New Pen
        </button>
      </div>

      {pens.length > 0 && (
        <div className="relative mt-5 max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#636D82]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter saved pens..."
            className="w-full rounded-md border border-[#242936] bg-[#10131A] py-2 pr-3 pl-9 text-sm text-[#E6E9F0] placeholder-[#4E5668] outline-none focus:border-[#E5A034]/60"
          />
        </div>
      )}

      {pens.length === 0 ? (
        <div className="mt-12 flex flex-col items-center justify-center rounded-lg border border-dashed border-[#242936] bg-[#0E1117] px-6 py-16 text-center">
          <h2 className="font-display text-lg font-medium text-[#E6E9F0]">No saved pens yet</h2>
          <p className="mt-1.5 max-w-md text-sm text-[#8B95A8]">
            Press Save (Ctrl+S) in the editor to store your MSX BASIC, Z80 assembly, or C programs here for quick access.
          </p>
          <button
            onClick={onNewPen}
            className="mt-5 rounded-md border border-[#2B3242] bg-[#151923] px-4 py-2 text-xs font-medium text-[#E6E9F0] transition-colors hover:bg-[#1C2230]"
          >
            Return to Editor
          </button>
        </div>
      ) : (
        <div className="mt-5 divide-y divide-[#1F2430] rounded-lg border border-[#1F2430] bg-[#10131A]">
          {filtered.map((pen) => (
            <div
              key={pen.id}
              className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-[#141822]"
            >
              <button onClick={() => onOpenPen(pen)} className="min-w-0 flex-1 text-left">
                <div className="truncate font-medium text-[#E6E9F0]">{pen.title}</div>
                <div className="mt-0.5 flex items-center gap-2 text-xs text-[#6E7A91] tabular-nums">
                  <span>{pen.mode === 'asm' ? 'Z80 Assembly' : pen.mode === 'c' ? 'C (SDCC)' : 'MSX BASIC'}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {pen.files && pen.files.length > 1
                      ? `${pen.files.length} files`
                      : `${pen.code.split('\n').length} lines`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{new Date(pen.updatedAt).toLocaleDateString()}</span>
                </div>
              </button>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  onClick={() => onOpenPen(pen)}
                  className="flex items-center gap-1 rounded-md border border-[#242936] px-3 py-1.5 text-xs font-medium text-[#CBD3E1] transition-colors hover:bg-[#1D2330]"
                >
                  Open
                  <ArrowRight className="h-3 w-3" />
                </button>
                <button
                  onClick={() => onDeletePen(pen.id)}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-[#6E7A91] transition-colors hover:bg-red-500/10 hover:text-red-400"
                  title="Delete saved pen"
                  aria-label={`Delete ${pen.title}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

interface ReferenceViewProps {
  onInsertSnippet: (snippet: string, mode: PenMode) => void;
}

export const ReferenceView: React.FC<ReferenceViewProps> = ({ onInsertSnippet }) => {
  const [filterMode, setFilterMode] = useState<'all' | PenMode>('all');
  const [query, setQuery] = useState('');

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return REFERENCE_ITEMS.filter((item) => {
      if (filterMode !== 'all' && item.mode !== filterMode) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [filterMode, query]);

  return (
    <div className="mx-auto flex h-full w-full max-w-5xl flex-col overflow-y-auto px-6 py-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#1F2430] pb-6 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#E6E9F0] sm:text-3xl">
            MSX Reference
          </h1>
          <p className="mt-1.5 text-sm text-[#8B95A8]">
            Quick lookup for supported MSX BASIC statements, AY-3-8910 audio, and Z80 BIOS calls.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-[#242936] bg-[#10131A] p-1">
          {([
            ['all', 'All'],
            ['basic', 'MSX BASIC'],
            ['asm', 'Z80 BIOS'],
            ['c', 'C (SDCC)'],
          ] as const).map(([val, label]) => (
            <button
              key={val}
              onClick={() => setFilterMode(val)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                filterMode === val ? 'bg-[#1D222E] text-[#E6E9F0]' : 'text-[#6E7A91] hover:text-[#CBD3E1]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative mt-5 max-w-sm">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#636D82]" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search commands (e.g. SPRITE, PLAY, CHPUT)"
          className="w-full rounded-md border border-[#242936] bg-[#10131A] py-2 pr-3 pl-9 text-sm text-[#E6E9F0] placeholder-[#4E5668] outline-none focus:border-[#E5A034]/60"
        />
      </div>

      <div className="mt-5 divide-y divide-[#1F2430] rounded-lg border border-[#1F2430] bg-[#10131A]">
        {items.map((item) => (
          <div key={item.name} className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-start">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <h3 className="font-mono text-sm font-semibold text-[#E5A034]">{item.name}</h3>
                <span className="text-xs text-[#636D82]">{item.category}</span>
                <span aria-hidden="true" className="text-[#363D4E]">·</span>
                <span className="font-mono text-xs text-[#8B95A8]">{item.syntax}</span>
              </div>
              <p className="mt-1 text-sm text-[#A5AEC0]">{item.description}</p>
              <pre className="mt-2 overflow-x-auto rounded border border-[#1F2430] bg-[#0B0D11] px-3 py-1.5 font-mono text-xs text-[#7DD3A8]">
                {item.snippet}
              </pre>
            </div>

            <button
              onClick={() => onInsertSnippet(item.snippet, item.mode)}
              className="shrink-0 rounded-md border border-[#242936] px-3 py-1.5 text-xs font-medium text-[#CBD3E1] whitespace-nowrap transition-colors hover:bg-[#1D2330]"
            >
              Insert
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
