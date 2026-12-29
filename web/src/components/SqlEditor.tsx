import { useEffect, useRef } from "react";
import { EditorState, Compartment } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { sql, StandardSQL } from "@codemirror/lang-sql";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags } from "@lezer/highlight";
import type { ThemeMode } from "../lib/theme";

interface SqlEditorProps {
  value: string;
  onChange: (value: string) => void;
  onExecute?: () => void;
  theme: ThemeMode;
  height?: number | string;
}

const lightHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: "#d9480f", fontWeight: "600" },
  { tag: tags.operatorKeyword, color: "#d9480f", fontWeight: "600" },
  { tag: tags.string, color: "#0f766e" },
  { tag: tags.number, color: "#1d4ed8" },
  { tag: tags.comment, color: "#787c86", fontStyle: "italic" },
  { tag: tags.function(tags.variableName), color: "#111214", fontWeight: "600" },
  { tag: tags.punctuation, color: "#70747f" },
]);

const darkHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: "#f06529", fontWeight: "600" },
  { tag: tags.operatorKeyword, color: "#f06529", fontWeight: "600" },
  { tag: tags.string, color: "#2dd4bf" },
  { tag: tags.number, color: "#60a5fa" },
  { tag: tags.comment, color: "#7c818d", fontStyle: "italic" },
  { tag: tags.function(tags.variableName), color: "#f3f2ee", fontWeight: "600" },
  { tag: tags.punctuation, color: "#8e93a0" },
]);

const themeCompartment = new Compartment();

export function SqlEditor({
  value,
  onChange,
  onExecute,
  theme,
  height = 220,
}: SqlEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const onExecuteRef = useRef(onExecute);
  onChangeRef.current = onChange;
  onExecuteRef.current = onExecute;

  useEffect(() => {
    if (!hostRef.current) return;

    const runShortcut = keymap.of([
      {
        key: "Mod-Enter",
        run: () => {
          onExecuteRef.current?.();
          return true;
        },
      },
    ]);

    const state = EditorState.create({
      doc: value,
      extensions: [
        runShortcut,
        lineNumbers(),
        highlightActiveLine(),
        highlightActiveLineGutter(),
        history(),
        keymap.of([...defaultKeymap, ...historyKeymap]),
        sql({ dialect: StandardSQL }),
        EditorView.lineWrapping,
        themeCompartment.of(
          syntaxHighlighting(theme === "dark" ? darkHighlight : lightHighlight)
        ),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
      ],
    });

    const view = new EditorView({ state, parent: hostRef.current });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Intentionally initialize once per mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: themeCompartment.reconfigure(
        syntaxHighlighting(theme === "dark" ? darkHighlight : lightHighlight)
      ),
    });
  }, [theme]);

  return (
    <div
      ref={hostRef}
      style={{
        height: typeof height === "number" ? `${height}px` : height,
        overflow: "auto",
      }}
    />
  );
}
