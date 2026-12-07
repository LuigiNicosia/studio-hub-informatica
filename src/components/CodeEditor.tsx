"use client";

import { useEffect, useMemo, useRef } from "react";
import CodeMirror, { type ReactCodeMirrorRef } from "@uiw/react-codemirror";
import { oneDark } from "@codemirror/theme-one-dark";
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import type { Extension, Range } from "@codemirror/state";
import { python } from "@codemirror/lang-python";
import { javascript } from "@codemirror/lang-javascript";
import { java } from "@codemirror/lang-java";
import { cpp } from "@codemirror/lang-cpp";
import { rust } from "@codemirror/lang-rust";
import { sql } from "@codemirror/lang-sql";
import type { CodeIssue } from "@/lib/types";
import { useTheme } from "@/lib/theme";

function languageExtension(lang: string): Extension {
  switch (lang) {
    case "python":
      return python();
    case "javascript":
      return javascript({ jsx: true });
    case "typescript":
      return javascript({ typescript: true });
    case "java":
      return java();
    case "c":
    case "cpp":
      return cpp();
    case "rust":
      return rust();
    case "sql":
      return sql();
    default:
      return [];
  }
}

class IssueCommentWidget extends WidgetType {
  constructor(
    readonly text: string,
    readonly severity: CodeIssue["severity"],
    readonly index: number,
    readonly onClick: (i: number) => void,
  ) {
    super();
  }
  eq(other: IssueCommentWidget) {
    return other.text === this.text && other.severity === this.severity && other.index === this.index;
  }
  toDOM() {
    const span = document.createElement("span");
    span.className = `cm-issue-comment cm-issue-comment-${this.severity}`;
    span.textContent = `◀ ${this.index + 1}. ${this.text}`;
    span.title = "Mostra dettagli";
    span.onmousedown = (e) => {
      e.preventDefault();
      this.onClick(this.index);
    };
    return span;
  }
  ignoreEvent() {
    return false;
  }
}

/** Estensione che evidenzia le righe coinvolte da ogni problema e aggiunge un commento inline. */
function issuesExtension(issues: CodeIssue[], active: number | null, onClick: (i: number) => void): Extension {
  const build = (view: EditorView): DecorationSet => {
    const doc = view.state.doc;
    const ranges: Range<Decoration>[] = [];
    issues.forEach((issue, idx) => {
      const start = Math.min(Math.max(1, issue.startLine), doc.lines);
      const end = Math.min(Math.max(start, issue.endLine), doc.lines);
      for (let n = start; n <= end; n++) {
        const line = doc.line(n);
        ranges.push(
          Decoration.line({
            class: `cm-issue-line-${issue.severity}${idx === active ? " cm-issue-line-active" : ""}`,
          }).range(line.from),
        );
      }
      const first = doc.line(start);
      ranges.push(
        Decoration.widget({
          widget: new IssueCommentWidget(issue.title, issue.severity, idx, onClick),
          side: 1,
        }).range(first.to),
      );
    });
    return Decoration.set(ranges, true);
  };

  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = build(view);
      }
      update(u: ViewUpdate) {
        if (u.docChanged) this.decorations = build(u.view);
      }
    },
    { decorations: (v) => v.decorations },
  );
}

export interface FocusRequest {
  line: number;
  nonce: number;
}

export default function CodeEditor({
  value,
  onChange,
  language,
  issues = [],
  activeIssue = null,
  onIssueClick,
  focus,
}: {
  value: string;
  onChange: (v: string) => void;
  language: string;
  issues?: CodeIssue[];
  activeIssue?: number | null;
  onIssueClick?: (i: number) => void;
  focus?: FocusRequest | null;
}) {
  const ref = useRef<ReactCodeMirrorRef>(null);
  const dark = useTheme((s) => s.resolved) === "dark";
  const clickRef = useRef(onIssueClick);
  clickRef.current = onIssueClick;

  const extensions = useMemo(
    () => [
      languageExtension(language),
      EditorView.lineWrapping,
      issuesExtension(issues, activeIssue, (i) => clickRef.current?.(i)),
      EditorView.theme({
        "&": { height: "100%", fontSize: "13.5px" },
        ".cm-scroller": { fontFamily: "var(--font-mono)" },
      }),
    ],
    [language, issues, activeIssue],
  );

  useEffect(() => {
    const view = ref.current?.view;
    if (!view || !focus) return;
    const doc = view.state.doc;
    const line = doc.line(Math.min(Math.max(1, focus.line), doc.lines));
    view.dispatch({
      selection: { anchor: line.from },
      effects: EditorView.scrollIntoView(line.from, { y: "center" }),
    });
    view.focus();
  }, [focus]);

  return (
    <CodeMirror
      ref={ref}
      value={value}
      onChange={onChange}
      theme={dark ? oneDark : "light"}
      height="100%"
      className="h-full"
      extensions={extensions}
      basicSetup={{ lineNumbers: true, foldGutter: true, highlightActiveLine: true, bracketMatching: true, autocompletion: true, indentOnInput: true, tabSize: 4 }}
    />
  );
}
