import { addDays, diffDays, todayStr, weekday } from "./dates";
import { dueCards } from "./srs";
import type { PlanTaskKind, StudyPrefs, Subject } from "./types";

// Calendario verso l'esame: distribuisce il lavoro rimasto (lezioni, esamini,
// simulazione, ripasso) sui giorni che mancano. È ricalcolato ogni volta dal
// lavoro ancora da fare, quindi se resti indietro (o vai avanti) si adatta da solo.

export interface PlanTask {
  id: string;
  kind: PlanTaskKind;
  title: string;
  detail?: string;
  href: string;
  /** Carico di lavoro stimato (1 ≈ una lezione media) */
  weight: number;
}

export interface ScheduleDay {
  date: string;
  tasks: PlanTask[];
  rest: boolean;
}

export type ScheduleStatus = "no-date" | "done" | "ok" | "tight" | "exam-today" | "exam-passed";

export interface Schedule {
  status: ScheduleStatus;
  message: string;
  examDate?: string;
  daysLeft: number;
  studyDays: number;
  remainingWeight: number;
  /** Carico medio per giorno di studio */
  perDay: number;
  days: ScheduleDay[];
}

const PRIORITY_WEIGHT = { high: 1.5, medium: 1, low: 0.6 } as const;
const QUIZ_WEIGHT = 0.8;
const MOCK_WEIGHT = 2.5;
/** Oltre questo carico giornaliero il piano è considerato "stretto" */
const TIGHT_PER_DAY = 4;

function mockDone(subject: Subject): boolean {
  return (subject.mockExams ?? []).some((m) => m.attempt?.passed);
}

/** Tutti i task possibili della materia (anche quelli già fatti), per risolvere gli id. */
export function allTasks(subject: Subject): PlanTask[] {
  const base = `/subject/${subject.id}`;
  const tasks: PlanTask[] = [];
  for (const b of subject.blocks) {
    for (const l of b.lessons) {
      tasks.push({
        id: `lesson:${l.id}`,
        kind: "lesson",
        title: l.title,
        detail: `${b.title} · ${l.kind === "coding" ? "pratica" : "teoria"}${l.priority === "high" ? " · priorità alta" : ""}`,
        href: `${base}/lesson/${l.id}`,
        weight: Math.round(PRIORITY_WEIGHT[l.priority] * (l.kind === "coding" ? 1.3 : 1) * 100) / 100,
      });
    }
    tasks.push({
      id: `quiz:${b.id}`,
      kind: "quiz",
      title: `Esamino: ${b.title}`,
      href: `${base}/quiz/${b.id}`,
      weight: QUIZ_WEIGHT,
    });
  }
  tasks.push({
    id: "mock",
    kind: "mock",
    title: "Simulazione d'esame completa",
    detail: "a tempo, nello stile del docente",
    href: `${base}/exam`,
    weight: MOCK_WEIGHT,
  });
  tasks.push({
    id: "review",
    kind: "review",
    title: "Ripasso generale",
    detail: "punti chiave delle lezioni ad alta priorità + flashcard",
    href: base,
    weight: 1.5,
  });
  tasks.push({
    id: "flashcards",
    kind: "flashcards",
    title: "Ripasso flashcard",
    href: `${base}/flashcards`,
    weight: 0.3,
  });
  return tasks;
}

/** Un task è completato? (per "review" conta il giorno: fatto se hai ripassato le flashcard oggi) */
export function isTaskDone(subject: Subject, taskId: string, today = todayStr()): boolean {
  const [kind, ref] = taskId.split(":");
  if (kind === "lesson") {
    return subject.blocks.some((b) => b.lessons.some((l) => l.id === ref && l.status === "done"));
  }
  if (kind === "quiz") {
    return subject.blocks.some((b) => b.id === ref && b.attempts.some((a) => a.passed));
  }
  if (kind === "mock") return mockDone(subject);
  if (kind === "flashcards") return dueCards(subject.flashcards, today).length === 0;
  if (kind === "review") {
    return (
      dueCards(subject.flashcards, today).length === 0 &&
      (subject.flashcards ?? []).some((c) => c.lastReviewed?.slice(0, 10) === today)
    );
  }
  return false;
}

/** Lavoro ancora da fare, nell'ordine del piano di studio. */
export function remainingWork(subject: Subject): PlanTask[] {
  const map = new Map(allTasks(subject).map((t) => [t.id, t]));
  const out: PlanTask[] = [];
  for (const b of subject.blocks) {
    for (const l of b.lessons) if (l.status !== "done") out.push(map.get(`lesson:${l.id}`)!);
    if (!b.attempts.some((a) => a.passed)) out.push(map.get(`quiz:${b.id}`)!);
  }
  return out;
}

export function buildSchedule(subject: Subject, prefs: StudyPrefs, today = todayStr()): Schedule {
  const tasksById = new Map(allTasks(subject).map((t) => [t.id, t]));
  const work = remainingWork(subject);
  const needMock = !mockDone(subject);
  const hasCards = (subject.flashcards ?? []).length > 0;
  const remainingWeight = work.reduce((n, t) => n + t.weight, 0) + (needMock ? MOCK_WEIGHT : 0);

  const empty = (status: ScheduleStatus, message: string, extra: Partial<Schedule> = {}): Schedule => ({
    status,
    message,
    examDate: subject.examDate,
    daysLeft: subject.examDate ? diffDays(today, subject.examDate) : 0,
    studyDays: 0,
    remainingWeight,
    perDay: 0,
    days: [],
    ...extra,
  });

  if (!subject.examDate) return empty("no-date", "Imposta la data dell'esame per ottenere il calendario.");
  const daysLeft = diffDays(today, subject.examDate);
  if (daysLeft < 0) return empty("exam-passed", "La data dell'esame è passata: aggiornala se devi ridarlo.");
  if (daysLeft === 0) {
    // Giorno dell'esame: niente argomenti nuovi, solo un ripasso leggero
    return empty("exam-today", "Oggi c'è l'esame: niente argomenti nuovi, solo un ripasso leggero dei punti chiave. In bocca al lupo!", {
      days: [{ date: today, rest: false, tasks: [tasksById.get("review")!, ...(hasCards ? [tasksById.get("flashcards")!] : [])] }],
    });
  }
  if (!work.length && !needMock) {
    return empty("done", "Hai completato tutto il programma: ripassa con le flashcard fino all'esame.", {
      days: [{ date: today, rest: false, tasks: hasCards ? [tasksById.get("flashcards")!] : [] }],
    });
  }

  // Giorni dall'oggi alla vigilia dell'esame
  const allDays: ScheduleDay[] = [];
  for (let i = 0; i < daysLeft; i++) {
    const date = addDays(today, i);
    allDays.push({ date, tasks: [], rest: prefs.restWeekdays.includes(weekday(date)) });
  }
  // Se i giorni di riposo coprono tutto, si ignorano
  if (allDays.every((d) => d.rest)) allDays.forEach((d) => (d.rest = false));
  const study = allDays.filter((d) => !d.rest);

  // Vigilia riservata al ripasso generale, simulazione ~2 giorni prima (se c'è tempo)
  let reviewDay: ScheduleDay | undefined;
  let mockDay: ScheduleDay | undefined;
  const workDays = [...study];
  if (workDays.length >= 3) {
    reviewDay = workDays.pop();
    reviewDay!.tasks.push(tasksById.get("review")!);
  }
  // Con abbastanza giorni la simulazione ha un giorno tutto suo; altrimenti
  // entra in coda al lavoro e viene distribuita insieme al resto.
  const sequence = [...work];
  if (needMock) {
    if (workDays.length >= 5) mockDay = workDays.pop();
    else if (workDays.length > 0) sequence.push(tasksById.get("mock")!);
    else mockDay = reviewDay ?? study[study.length - 1];
  }

  // Distribuzione proporzionale in ordine: ogni task va nel giorno in cui
  // "inizia" sulla linea del carico cumulativo, così si parte già da oggi.
  const workWeight = sequence.reduce((n, t) => n + t.weight, 0);
  const slots = Math.max(1, workDays.length);
  const perDay = workWeight / slots;
  let cumulative = 0;
  for (const task of sequence) {
    const dayIdx = Math.min(slots - 1, Math.floor(cumulative / perDay + 1e-9));
    (workDays[dayIdx] ?? study[0]).tasks.push(task);
    cumulative += task.weight;
  }
  if (mockDay) mockDay.tasks.push(tasksById.get("mock")!);

  // Flashcard: oggi se ce ne sono in scadenza, e nei giorni rimasti vuoti
  if (hasCards) {
    for (const d of study) {
      const isToday = d.date === today;
      if ((isToday && dueCards(subject.flashcards, today).length > 0) || (!isToday && d.tasks.length === 0)) {
        d.tasks.push(tasksById.get("flashcards")!);
      }
    }
  }

  const status: ScheduleStatus = perDay > TIGHT_PER_DAY ? "tight" : "ok";
  const lessonsLeft = work.filter((t) => t.kind === "lesson").length;
  const message =
    status === "tight"
      ? `Tempo stretto: ${lessonsLeft} lezioni in ${study.length} giorni (circa ${(lessonsLeft / Math.max(1, workDays.length)).toFixed(1)} al giorno). Concentrati sulle priorità alte.`
      : `${lessonsLeft} lezioni rimaste in ${study.length} giorni di studio: ritmo sostenibile.`;

  return {
    status,
    message,
    examDate: subject.examDate,
    daysLeft,
    studyDays: study.length,
    remainingWeight,
    perDay: Math.round(perDay * 10) / 10,
    days: allDays,
  };
}

/**
 * Task di oggi. Il piano del giorno viene "fissato" al primo calcolo della
 * giornata (salvato in subject.dayPlan) così i task completati restano visibili
 * spuntati invece di sparire.
 */
export function todayTasks(subject: Subject, prefs: StudyPrefs, today = todayStr()): { tasks: PlanTask[]; fresh: boolean } {
  const lookup = new Map(allTasks(subject).map((t) => [t.id, t]));
  if (subject.dayPlan?.date === today) {
    return { tasks: subject.dayPlan.tasks.map((id) => lookup.get(id)).filter((t): t is PlanTask => !!t), fresh: false };
  }
  const schedule = buildSchedule(subject, prefs, today);
  const day = schedule.days.find((d) => d.date === today);
  return { tasks: day && !day.rest ? day.tasks : [], fresh: true };
}
