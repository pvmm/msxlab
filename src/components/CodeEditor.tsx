import React, { useEffect, useImperativeHandle, useRef } from 'react';
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
} from '@codemirror/autocomplete';
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from '@codemirror/commands';
import { bracketMatching, indentOnInput, syntaxHighlighting } from '@codemirror/language';
import { highlightSelectionMatches, searchKeymap } from '@codemirror/search';
import { Compartment, EditorState, StateEffect, StateField } from '@codemirror/state';
import {
  Decoration,
  DecorationSet,
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import {
  cMsxCompletionSource,
  cMsxLanguage,
  msxBasicCompletionSource,
  msxBasicLanguage,
  msxLabHighlightStyle,
  msxLabSolarizedLightHighlightStyle,
  msxLabSolarizedLightTheme,
  msxLabTheme,
  z80AsmCompletionSource,
  z80AsmLanguage,
} from '../editor/msxLanguages';
import { PenMode, ThemeMode } from '../types/msx';

export interface CodeEditorHandle {
  jumpToLine: (lineNumber: number) => void;
  insertAtCursor: (text: string) => void;
  focus: () => void;
}

interface CodeEditorProps {
  code: string;
  mode: PenMode;
  theme?: ThemeMode;
  errorLine: number | null;
  onChange: (next: string) => void;
  onRunShortcut: () => void;
  onSaveShortcut: () => void;
  onCursorChange?: (pos: { line: number; col: number }) => void;
}

// Custom StateEffect / StateField to highlight the active runtime/assembler error line
const setErrorRowEffect = StateEffect.define<number | null>();

const errorLineDecoration = Decoration.line({ class: 'cm-errorLine' });

const errorRowField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    let next = value.map(tr.changes);
    for (const effect of tr.effects) {
      if (effect.is(setErrorRowEffect)) {
        if (effect.value === null || effect.value < 1 || effect.value > tr.state.doc.lines) {
          next = Decoration.none;
        } else {
          const line = tr.state.doc.line(effect.value);
          next = Decoration.set([errorLineDecoration.range(line.from)]);
        }
      }
    }
    return next;
  },
  provide: (f) => EditorView.decorations.from(f),
});

function resolveEditorRow(code: string, mode: PenMode, errorLine: number | null): number | null {
  if (errorLine === null) return null;
  const lines = code.split('\n');
  if (mode === 'asm' || mode === 'c') {
    return errorLine >= 1 && errorLine <= lines.length ? errorLine : null;
  }
  const idx = lines.findIndex((l) => {
    const m = l.match(/^\s*(\d+)/);
    return m && parseInt(m[1], 10) === errorLine;
  });
  return idx >= 0 ? idx + 1 : null;
}

export const CodeEditor = React.forwardRef<CodeEditorHandle, CodeEditorProps>(
  ({ code, mode, theme = 'dark', errorLine, onChange, onRunShortcut, onSaveShortcut, onCursorChange }, ref) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const viewRef = useRef<EditorView | null>(null);
    const languageCompartment = useRef(new Compartment());
    const completionCompartment = useRef(new Compartment());
    const themeCompartment = useRef(new Compartment());
    const highlightCompartment = useRef(new Compartment());
    const isSolarizedLight = theme === 'solarized';

    // Keep latest callbacks without recreating the CodeMirror EditorView
    const callbacksRef = useRef({ onChange, onRunShortcut, onSaveShortcut, onCursorChange });
    callbacksRef.current = { onChange, onRunShortcut, onSaveShortcut, onCursorChange };

    const codeRef = useRef(code);
    codeRef.current = code;

    const modeRef = useRef(mode);
    modeRef.current = mode;

    const isSolarizedLightRef = useRef(isSolarizedLight);
    isSolarizedLightRef.current = isSolarizedLight;

    const syncingExternalRef = useRef(false);

    useImperativeHandle(ref, () => ({
      jumpToLine(lineNumber: number) {
        const view = viewRef.current;
        if (!view) return;
        const row = resolveEditorRow(view.state.doc.toString(), modeRef.current, lineNumber) ?? 1;
        const safeRow = Math.max(1, Math.min(view.state.doc.lines, row));
        const line = view.state.doc.line(safeRow);
        view.dispatch({
          selection: { anchor: line.from, head: line.to },
          effects: EditorView.scrollIntoView(line.from, { y: 'center' }),
        });
        view.focus();
      },
      insertAtCursor(text: string) {
        const view = viewRef.current;
        if (!view) return;
        const { from, to } = view.state.selection.main;
        view.dispatch({
          changes: { from, to, insert: text },
          selection: { anchor: from + text.length },
        });
        view.focus();
      },
      focus() {
        viewRef.current?.focus();
      },
    }));

    // Mount CodeMirror 6 instance once
    useEffect(() => {
      if (!containerRef.current) return;

      const shortcutKeymap = keymap.of([
        {
          key: 'Mod-Enter',
          run: () => {
            callbacksRef.current.onRunShortcut();
            return true;
          },
        },
        {
          key: 'F5',
          run: () => {
            callbacksRef.current.onRunShortcut();
            return true;
          },
        },
        {
          key: 'Mod-s',
          run: () => {
            callbacksRef.current.onSaveShortcut();
            return true;
          },
        },
      ]);

      const state = EditorState.create({
        doc: codeRef.current,
        extensions: [
          lineNumbers(),
          highlightActiveLineGutter(),
          highlightActiveLine(),
          history(),
          drawSelection(),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          highlightSelectionMatches(),
          errorRowField,
          highlightCompartment.current.of(
            syntaxHighlighting(
              isSolarizedLightRef.current
                ? msxLabSolarizedLightHighlightStyle
                : msxLabHighlightStyle
            )
          ),
          themeCompartment.current.of(
            isSolarizedLightRef.current ? msxLabSolarizedLightTheme : msxLabTheme
          ),
          languageCompartment.current.of(
            modeRef.current === 'asm'
              ? z80AsmLanguage
              : modeRef.current === 'c'
              ? cMsxLanguage
              : msxBasicLanguage
          ),
          completionCompartment.current.of(
            autocompletion({
              override: [
                modeRef.current === 'asm'
                  ? z80AsmCompletionSource
                  : modeRef.current === 'c'
                  ? cMsxCompletionSource
                  : msxBasicCompletionSource,
              ],
              activateOnTyping: true,
              icons: false,
            })
          ),
          shortcutKeymap,
          keymap.of([
            ...closeBracketsKeymap,
            ...completionKeymap,
            ...searchKeymap,
            ...historyKeymap,
            ...defaultKeymap,
            indentWithTab,
          ]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged && !syncingExternalRef.current) {
              callbacksRef.current.onChange(update.state.doc.toString());
            }
            if (update.selectionSet || update.docChanged) {
              const head = update.state.selection.main.head;
              const line = update.state.doc.lineAt(head);
              callbacksRef.current.onCursorChange?.({
                line: line.number,
                col: head - line.from + 1,
              });
            }
          }),
          EditorView.contentAttributes.of({
            'aria-label': 'MSX source code editor',
            spellcheck: 'false',
          }),
        ],
      });

      const view = new EditorView({
        state,
        parent: containerRef.current,
      });
      viewRef.current = view;

      return () => {
        view.destroy();
        viewRef.current = null;
      };
    }, []);

    // Dynamically reconfigure language & autocomplete when switching between MSX BASIC, Z80 ASM, and C (SDCC)
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      view.dispatch({
        effects: [
          languageCompartment.current.reconfigure(
            mode === 'asm' ? z80AsmLanguage : mode === 'c' ? cMsxLanguage : msxBasicLanguage
          ),
          completionCompartment.current.reconfigure(
            autocompletion({
              override: [
                mode === 'asm'
                  ? z80AsmCompletionSource
                  : mode === 'c'
                  ? cMsxCompletionSource
                  : msxBasicCompletionSource,
              ],
              activateOnTyping: true,
              icons: false,
            })
          ),
        ],
      });
    }, [mode]);

    // Sync external document updates (loading examples, saved pens, renumbering, file import)
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      const current = view.state.doc.toString();
      if (current !== code) {
        syncingExternalRef.current = true;
        try {
          view.dispatch({
            changes: { from: 0, to: current.length, insert: code },
          });
        } finally {
          syncingExternalRef.current = false;
        }
      }
    }, [code]);

    // Dynamically switch between native Solarized Light and default Obsidian CodeMirror themes
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      view.dispatch({
        effects: [
          highlightCompartment.current.reconfigure(
            syntaxHighlighting(
              isSolarizedLight ? msxLabSolarizedLightHighlightStyle : msxLabHighlightStyle
            )
          ),
          themeCompartment.current.reconfigure(
            isSolarizedLight ? msxLabSolarizedLightTheme : msxLabTheme
          ),
        ],
      });
    }, [isSolarizedLight]);

    // Sync error line highlight
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      const row = resolveEditorRow(view.state.doc.toString(), mode, errorLine);
      view.dispatch({
        effects: setErrorRowEffect.of(row),
      });
    }, [errorLine, mode, code]);

    return (
      <div
        ref={containerRef}
        className={`h-full w-full overflow-hidden ${isSolarizedLight ? 'bg-[#FDF6E3]' : 'bg-[#0E1117]'}`}
      />
    );
  }
);

CodeEditor.displayName = 'CodeEditor';
