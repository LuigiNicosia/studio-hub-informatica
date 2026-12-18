"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  LifeBuoy,
  Lightbulb,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Send,
  X,
  XCircle,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { getHint, reviewCode, type HintLevel } from "@/lib/ai/client";
import { LANGUAGES, type Block, type CodeReview, type Lesson, type Subject } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import CodeEditor, { type FocusRequest } from "./CodeEditor";
import BeyondBox from "./BeyondBox";
import DiagramPanel from "./DiagramPanel";
import Markdown from "./Markdown";
import { OfflineNotice } from "./AIStatusIndicator";
import { Badge, Button, ErrorBox, InlineCode } from "./ui";
import { SplitHandle, leftPaneStyle, useSplit } from "./Split";

const VERDICT = {
  correct: { label: "Corretto", tone: "green", Icon: CheckCircle2 },
  partial: { label: "Parzialmente corretto", tone: "amber", Icon: AlertTriangle },
  wrong: { label: "Non corretto", tone: "red", Icon: XCircle },
} as const;

const SEVERITY_ICON = { error: XCircle, warning: AlertTriangle, info: Info };
const SEVERITY_COLOR = { error: "text-red-400", warning: "text-amber-400", info: "text-sky-400" };

const COLLAPSE_KEY = "studio-hub:lesson-collapsed";

export default function CodingView({ subject, block, lesson }: { subject: Subject; block: Block; lesson: Lesson }) {
  void block;
  const settings = useStore((s) => s.settings);
  const aiOnline = useStore((s) => s.ai.online);
  const updateLesson = useStore((s) => s.updateLesson);
  const setLessonStatus = useStore((s) => s.setLessonStatus);

  const exercise = lesson.content?.exercise;
  const initialLanguage = lesson.code?.language || exercise?.language || "python";
  const initialCode = lesson.code?.code || exercise?.starterCode || "";

  const [code, setCode] = useState(initialCode);
  const [language, setLanguage] = useState(initialLanguage);
  const [collapsed, setCollapsed] = useState(false);
  const split = useSplit("coding", 0.44);
  const [busy, setBusy] = useState<"review" | "solution" | "hint" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeIssue, setActiveIssue] = useState<number | null>(null);
  const [focus, setFocus] = useState<FocusRequest | null>(null);
  const [hintsOpen, setHintsOpen] = useState<Record<number, boolean>>({});
  const [notice, setNotice] = useState<string | null>(null);

  const reviews = lesson.code?.reviews ?? [];
  const review: CodeReview | undefined = reviews[reviews.length - 1];
  const hints = lesson.code?.hints ?? [];
  const hintsUsed = lesson.code?.hintsUsed ?? hints.length;
  const stale = !!review && review.reviewedCode !== code;

  useEffect(() => {
    setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1");
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((c) => {
      localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1");
      return !c;
    });
  }, []);

  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSave = useRef<(() => void) | null>(null);
  const flushSave = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    pendingSave.current?.();
    pendingSave.current = null;
  }, []);
  const persistCode = useCallback(
    (nextCode: string, nextLang: string) => {
      pendingSave.current = () =>
        updateLesson(subject.id, lesson.id, (l) => ({
          ...l,
          code: { ...l.code, language: nextLang, code: nextCode, reviews: l.code?.reviews ?? [] },
        }));
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(flushSave, 600);
    },
    [subject.id, lesson.id, updateLesson, flushSave],
  );
  useEffect(() => flushSave, [flushSave]);

  const request = useRef<AbortController | null>(null);
  const startRequest = useCallback((kind: "review" | "solution" | "hint") => {
    const ctrl = new AbortController();
    request.current = ctrl;
    setBusy(kind);
    setError(null);
    setNotice(null);
    return ctrl;
  }, []);
  const endRequest = useCallback((ctrl: AbortController) => {
    if (request.current !== ctrl) return;
    request.current = null;
    setBusy(null);
  }, []);
  const cancelRequest = (message: string) => {
    if (!request.current) return;
    request.current.abort();
    request.current = null;
    setBusy(null);
    setNotice(message);
  };

  const onCodeChange = (v: string) => {
    setCode(v);
    persistCode(v, language);
  };
  const onLanguageChange = (v: string) => {
    setLanguage(v);
    persistCode(code, v);
    cancelRequest("Hai cambiato linguaggio: la richiesta in corso è stata annullata. Puoi rifarla quando vuoi.");
  };

  const submit = useCallback(
    async (wantSolution: boolean) => {
      if (!code.trim()) {
        setError("Scrivi del codice prima di inviarlo.");
        return;
      }
      const ctrl = startRequest(wantSolution ? "solution" : "review");
      try {
        const r = await reviewCode(settings, subject.mode, lesson, language, code, wantSolution, ctrl.signal);
        updateLesson(subject.id, lesson.id, (l) => ({
          ...l,
          status: l.status === "todo" ? "in-progress" : l.status,
          code: { language, code, ...l.code, reviews: [...(l.code?.reviews ?? []), r].slice(-20) },
        }));
        setActiveIssue(r.issues.length ? 0 : null);
        setHintsOpen({});
        if (r.issues.length) setFocus({ line: r.issues[0].startLine, nonce: Date.now() });
        if (r.verdict === "correct" && lesson.status !== "done") {
          setLessonStatus(subject.id, lesson.id, "done");
          setNotice("Ottimo lavoro! La lezione è stata segnata come completata.");
        }
      } catch (err) {
        if (!ctrl.signal.aborted) setError((err as Error).message);
      } finally {
        endRequest(ctrl);
      }
    },
    [code, language, settings, subject.id, subject.mode, lesson, updateLesson, setLessonStatus, startRequest, endRequest],
  );

  async function askHint() {
    if (!exercise || hints.length >= 3) return;
    const ctrl = startRequest("hint");
    try {
      const hint = await getHint(settings, { ...exercise, language }, code, (hints.length + 1) as HintLevel, hints, ctrl.signal);
      updateLesson(subject.id, lesson.id, (l) => {
        const next = [...(l.code?.hints ?? []), hint];
        return { ...l, code: { language, code, reviews: [], ...l.code, hints: next, hintsUsed: next.length } };
      });
    } catch (err) {
      if (!ctrl.signal.aborted) setError((err as Error).message);
    } finally {
      endRequest(ctrl);
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && aiOnline && !busy) {
        e.preventDefault();
        void submit(false);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggleCollapsed();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [aiOnline, busy, submit, toggleCollapsed]);

  const selectIssue = (i: number) => {
    setActiveIssue(i);
    if (review) setFocus({ line: review.issues[i].startLine, nonce: Date.now() });
  };

  return (
    <div ref={split.containerRef} className="flex min-h-0 flex-1">
      {collapsed ? (
        <button
          onClick={toggleCollapsed}
          className="flex w-10 shrink-0 flex-col items-center gap-2 border-r border-zinc-800 bg-zinc-950 pt-4 text-zinc-500 hover:bg-zinc-900 hover:text-zinc-200"
          title="Mostra lezione (Ctrl+B)"
        >
          <PanelLeftOpen className="h-4 w-4" />
          <span className="text-xs [writing-mode:vertical-rl]">Mostra lezione</span>
        </button>
      ) : (
        <section className="flex min-w-[300px] shrink-0 flex-col" style={leftPaneStyle(split)}>
          <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Lezione & consegna</span>
            <Button size="sm" variant="ghost" onClick={toggleCollapsed} title="Nascondi lezione (Ctrl+B)">
              <PanelLeftClose className="h-4 w-4" /> Nascondi
            </Button>
          </div>
          <div className="flex-1 space-y-6 overflow-y-auto p-5">
            {exercise && (
              <div className="rounded-xl border border-indigo-900/60 bg-indigo-950/20 p-4">
                <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">Esercizio</div>
                <Markdown>{exercise.prompt}</Markdown>
                {exercise.examples && (
                  <>
                    <div className="mb-1 mt-3 text-xs font-semibold text-zinc-400">Esempi</div>
                    <pre className="overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-300">{exercise.examples}</pre>
                  </>
                )}
              </div>
            )}
            {lesson.content && <Markdown>{lesson.content.markdown}</Markdown>}
            {!!lesson.content?.keyPoints.length && (
              <div>
                <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">Punti chiave</div>
                <ul className="space-y-1 text-sm text-zinc-300">
                  {lesson.content.keyPoints.map((k, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="text-indigo-400">▸</span>
                      {k}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {!!lesson.content?.diagrams.length && <DiagramPanel subjectId={subject.id} mode={subject.mode} lesson={lesson} compact />}
            <BeyondBox markdown={lesson.content?.beyond} />
          </div>
        </section>
      )}

      {!collapsed && <SplitHandle split={split} leftLabel="lezione" rightLabel="editor" onCollapseLeft={toggleCollapsed} allowCollapseRight={false} />}

      <section className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-2 border-b border-zinc-800 px-3 py-2">
          {collapsed && (
            <Button size="sm" variant="ghost" onClick={toggleCollapsed}>
              <ChevronLeft className="h-4 w-4" /> Lezione
            </Button>
          )}
          <select
            value={language}
            onChange={(e) => onLanguageChange(e.target.value)}
            className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-xs"
          >
            {LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
          {exercise?.starterCode && (
            <Button
              size="sm"
              variant="ghost"
              title="Ripristina il codice di partenza"
              onClick={() => {
                if (confirm("Ripristinare il codice di partenza? Il codice attuale andrà perso.")) onCodeChange(exercise.starterCode);
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </Button>
          )}
          <div className="flex-1" />
          {busy && (
            <Button size="sm" variant="ghost" onClick={() => cancelRequest("Richiesta annullata.")} title="Ferma la richiesta all'AI">
              <X className="h-3.5 w-3.5" /> Annulla
            </Button>
          )}
          {exercise && (
            <span
              title={
                !aiOnline
                  ? "Gli indizi sono scritti dall'AI sul tuo codice: attiva un motore AI in Impostazioni per usarli"
                  : hints.length >= 3
                    ? "Hai già usato tutti e tre gli aiuti"
                    : `Aiuto ${hints.length + 1} di 3: ${["una domanda per ragionare", "il concetto o la riga da guardare", "lo pseudocodice della parte mancante"][hints.length]}`
              }
            >
              <Button size="sm" variant="secondary" disabled={!aiOnline || !!busy || hints.length >= 3} loading={busy === "hint"} onClick={() => void askHint()}>
                <LifeBuoy className="h-3.5 w-3.5" /> Sono bloccato{hints.length > 0 && ` (${hints.length}/3)`}
              </Button>
            </span>
          )}
          <Button
            size="sm"
            variant="secondary"
            disabled={!aiOnline || !!busy}
            loading={busy === "solution"}
            onClick={() => {
              if (confirm("Vuoi davvero vedere la soluzione? Prova prima a ragionare sugli indizi!")) void submit(true);
            }}
          >
            <KeyRound className="h-3.5 w-3.5" /> Chiedi soluzione
          </Button>
          <Button size="sm" disabled={!aiOnline || !!busy} loading={busy === "review"} onClick={() => void submit(false)} title="Ctrl+Invio">
            <Send className="h-3.5 w-3.5" /> Invia / Correggi
          </Button>
        </div>

        <div className="min-h-0 flex-1 overflow-hidden">
          <CodeEditor
            value={code}
            onChange={onCodeChange}
            language={language}
            issues={review?.issues ?? []}
            activeIssue={activeIssue}
            onIssueClick={selectIssue}
            focus={focus}
          />
        </div>

        <div className="max-h-[42%] shrink-0 overflow-y-auto border-t border-zinc-800 bg-zinc-950 p-4">
          {!aiOnline && <OfflineNotice action="la correzione del codice" />}
          {error && <ErrorBox>{error}</ErrorBox>}
          {notice && <div className="mb-2 rounded-lg bg-emerald-950/50 px-3 py-2 text-sm text-emerald-300">{notice}</div>}

          {hints.length > 0 && (
            <div className="mb-3 space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Aiuti chiesti ({hints.length}/3)</div>
              <ol className="space-y-2">
                {hints.map((h, i) => (
                  <li key={i} className="flex gap-2 rounded-md bg-indigo-950/40 px-3 py-2 text-sm text-indigo-200">
                    <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs text-indigo-300/80">{["Domanda", "Indizio", "Pseudocodice"][i]}</div>
                      <p className="whitespace-pre-wrap">
                        <InlineCode text={h.replace(/^\s*```\w*\s*$/gm, "").trim()} />
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {!review && aiOnline && !error && (
            <p className="text-sm text-zinc-500">
              Scrivi la tua soluzione e premi <strong>Invia / Correggi</strong> (Ctrl+Invio). L&apos;AI evidenzierà nell&apos;editor le righe
              problematiche e ti darà indizi senza svelare la soluzione.
            </p>
          )}

          {review && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {(() => {
                  const v = VERDICT[review.verdict];
                  return (
                    <Badge tone={v.tone}>
                      <v.Icon className="h-3.5 w-3.5" /> {v.label}
                    </Badge>
                  );
                })()}
                <span className="text-xs text-zinc-500">
                  Correzione n. {reviews.length} · {formatDate(review.createdAt)}
                  {hintsUsed > 0 && ` · ${hintsUsed} ${hintsUsed === 1 ? "aiuto usato" : "aiuti usati"}`}
                </span>
                {stale && <Badge tone="amber">Codice modificato dopo la correzione: righe evidenziate indicative</Badge>}
              </div>
              <p className="text-sm text-zinc-300">
                <InlineCode text={review.summary} />
              </p>

              {review.issues.length > 0 && (
                <ol className="space-y-2">
                  {review.issues.map((issue, i) => {
                    const Icon = SEVERITY_ICON[issue.severity];
                    return (
                      <li
                        key={i}
                        className={clsx(
                          "cursor-pointer rounded-lg border p-3 text-sm transition-colors",
                          activeIssue === i ? "border-zinc-600 bg-zinc-900" : "border-zinc-800 hover:border-zinc-700",
                        )}
                        onClick={() => selectIssue(i)}
                      >
                        <div className="flex items-center gap-2">
                          <Icon className={clsx("h-4 w-4 shrink-0", SEVERITY_COLOR[issue.severity])} />
                          <span className="font-medium text-zinc-100">
                            {i + 1}. {issue.title}
                          </span>
                          <span className="text-xs text-zinc-500">
                            {issue.startLine === issue.endLine ? `riga ${issue.startLine}` : `righe ${issue.startLine}–${issue.endLine}`}
                          </span>
                        </div>
                        <p className="mt-1 text-zinc-300">
                          <InlineCode text={issue.message} />
                        </p>
                        {issue.hint && (
                          <div className="mt-2">
                            {hintsOpen[i] ? (
                              <p className="flex gap-2 rounded-md bg-indigo-950/40 px-2 py-1.5 text-indigo-200">
                                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" />
                                <span>
                                  <InlineCode text={issue.hint} />
                                </span>
                              </p>
                            ) : (
                              <button
                                className="flex items-center gap-1 text-xs text-indigo-300 hover:underline"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setHintsOpen((h) => ({ ...h, [i]: true }));
                                }}
                              >
                                <Eye className="h-3.5 w-3.5" /> Mostra indizio
                              </button>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}

              {review.solution && <SolutionBox solution={review.solution} language={language} />}
            </div>
          )}

          {lesson.status !== "done" && review && review.verdict !== "correct" && (
            <div className="mt-3 text-right">
              <Button size="sm" variant="ghost" onClick={() => setLessonStatus(subject.id, lesson.id, "done")}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Segna comunque come completata
              </Button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function SolutionBox({ solution, language }: { solution: string; language: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-lg border border-emerald-900/60 bg-emerald-950/20 p-3">
      <button className="flex items-center gap-2 text-sm font-medium text-emerald-300" onClick={() => setOpen((o) => !o)}>
        {open ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        {open ? "Nascondi soluzione" : "Mostra soluzione"}
      </button>
      {open && <Markdown className="mt-2">{"```" + language + "\n" + solution.replace(/^```\w*\n?|```$/g, "") + "\n```"}</Markdown>}
    </div>
  );
}
