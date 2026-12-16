import { addDays, diffDays, todayStr, weekday } from "./dates";
import { dueCards } from "./srs";
import { isExtra, isOptionalBlock } from "./scope";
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

/** Lavoro ancora da fare, nell'ordine del piano di studio. In modalità Esame le lezioni extra non contano. */
export function remainingWork(subject: Subject): PlanTask[] {
  const map = new Map(allTasks(subject).map((t) => [t.id, t]));
  const out: PlanTask[] = [];
  for (const b of subject.blocks) {
    for (const l of b.lessons) if (l.status !== "done" && !isExtra(subject.mode, l)) out.push(map.get(`lesson:${l.id}`)!);
    if (!isOptionalBlock(subject.mode, b) && !b.attempts.some((a) => a.passed)) out.push(map.get(`quiz:${b.id}`)!);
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

// ---------- Piano unico per più esami ----------

/** Minuti stimati per un task di peso 1 (una lezione media). */
export const MINUTES_PER_WEIGHT = 45;
/** Le materie senza data d'esame riempiono la giornata solo fino a questa soglia. */
const FREE_TIME_MINUTES = 120;
/** Giorni mostrati se nessuna materia ha una data d'esame. */
const NO_EXAM_HORIZON = 14;
/** Sotto questa distanza dall'esame più vicino le altre materie rallentano. */
const FOCUS_DAYS = 7;

export interface GlobalTask extends PlanTask {
  subjectId: string;
  subjectName: string;
  minutes: number;
}

export interface GlobalDay {
  date: string;
  rest: boolean;
  tasks: GlobalTask[];
  minutes: number;
  /** Materie con l'esame in questo giorno */
  exams: { id: string; name: string }[];
}

export interface GlobalSchedule {
  days: GlobalDay[];
  /** Lavoro che non entra nel limite giornaliero prima dell'esame */
  overflow: GlobalTask[];
}

export function globalTaskKey(t: Pick<GlobalTask, "subjectId" | "id">): string {
  return `${t.subjectId}|${t.id}`;
}

function toGlobal(s: Subject, t: PlanTask): GlobalTask {
  return { ...t, subjectId: s.id, subjectName: s.name, minutes: Math.round(t.weight * MINUTES_PER_WEIGHT) };
}

/** Materie con un esame ancora da dare, dal più vicino. */
export function subjectsWithExam(subjects: Subject[], today = todayStr()): Subject[] {
  return subjects
    .filter((s) => s.examDate && diffDays(today, s.examDate) >= 0)
    .sort((a, b) => a.examDate!.localeCompare(b.examDate!));
}

/**
 * Un solo piano per tutte le materie. Ogni materia con esame avanza al ritmo
 * "lavoro rimasto / giorni rimasti"; quando un altro esame è vicino rallenta,
 * ma solo in proporzione ai giorni che avrà a disposizione dopo quell'esame.
 * La vigilia è riservata alla materia dell'esame. Le materie senza data
 * riempiono il tempo libero.
 *
 * exclude: task (globalTaskKey) già assegnati altrove, da non ripianificare.
 */
export function buildGlobalSchedule(
  subjects: Subject[],
  prefs: StudyPrefs,
  today = todayStr(),
  exclude: ReadonlySet<string> = new Set(),
): GlobalSchedule {
  const paced = distributeGlobal(subjects, prefs, today, exclude, false);
  if (!paced.overflow.length) return paced;
  // Con il limite giornaliero il ritmo regolare non basta: si prova a riempire ogni giorno
  const filled = distributeGlobal(subjects, prefs, today, exclude, true);
  const left = (g: GlobalSchedule) => g.overflow.reduce((n, t) => n + t.minutes, 0);
  return left(filled) < left(paced) ? filled : paced;
}

interface ExamTrack {
  subject: Subject;
  queue: GlobalTask[];
  /** Giorni utili (YYYY-MM-DD) per il lavoro, in ordine */
  workDays: string[];
  /** Lavoro "maturato" e non ancora assegnato (negativo = in anticipo) */
  credit: number;
}

function distributeGlobal(
  subjects: Subject[],
  prefs: StudyPrefs,
  today: string,
  exclude: ReadonlySet<string>,
  fill: boolean,
): GlobalSchedule {
  const limit = prefs.maxDailyMinutes && prefs.maxDailyMinutes > 0 ? prefs.maxDailyMinutes : Infinity;
  const withExam = subjectsWithExam(subjects, today);
  const withoutExam = subjects.filter((s) => !s.examDate);

  const horizon = withExam.length ? diffDays(today, withExam[withExam.length - 1].examDate!) + 1 : NO_EXAM_HORIZON;
  const days: GlobalDay[] = Array.from({ length: horizon }, (_, i) => {
    const date = addDays(today, i);
    return {
      date,
      rest: prefs.restWeekdays.includes(weekday(date)),
      tasks: [],
      minutes: 0,
      exams: withExam.filter((s) => s.examDate === date).map((s) => ({ id: s.id, name: s.name })),
    };
  });
  if (days.every((d) => d.rest)) days.forEach((d) => (d.rest = false));
  const dayOf = new Map(days.map((d) => [d.date, d]));

  const place = (day: GlobalDay, task: GlobalTask) => {
    day.tasks.push(task);
    day.minutes += task.minutes;
  };
  // Un task più lungo del limite si accetta da solo, altrimenti non entrerebbe mai
  const fits = (day: GlobalDay, task: GlobalTask) => day.minutes + task.minutes <= limit || day.tasks.length === 0;
  const special = (s: Subject, id: string) => toGlobal(s, allTasks(s).find((t) => t.id === id)!);
  const pending = (s: Subject) =>
    remainingWork(s)
      .map((t) => toGlobal(s, t))
      .filter((t) => !exclude.has(globalTaskKey(t)));

  // 1. Vigilia: l'ultimo giorno di studio prima dell'esame è solo di quella materia
  const reserved = new Map<string, Set<string>>();
  const studyBefore = new Map<string, string[]>();
  for (const s of withExam) {
    const before = days.filter((d) => d.date < s.examDate!);
    const study = before.filter((d) => !d.rest);
    const usable = (study.length ? study : before).map((d) => d.date);
    studyBefore.set(s.id, usable);
    const eve = usable[usable.length - 1];
    if (eve) reserved.set(eve, (reserved.get(eve) ?? new Set<string>()).add(s.id));
    // Nessun giorno prima dell'esame: oggi si fa solo il ripasso leggero
    const review = special(s, "review");
    if (!exclude.has(globalTaskKey(review))) place(dayOf.get(eve ?? s.examDate!)!, review);
  }

  // 2. Giorni utili e simulazione di ogni materia
  const mockDays = new Set<string>();
  const tracks: ExamTrack[] = withExam.map((s) => {
    const before = studyBefore.get(s.id)!;
    const ownEve = before[before.length - 1];
    const open = before.filter((d) => (!reserved.has(d) || reserved.get(d)!.has(s.id)) && !dayOf.get(d)!.exams.length);
    let workDays = open.length >= 3 ? open.filter((d) => d !== ownEve) : open;
    if (!workDays.length && ownEve) workDays = [ownEve];
    const queue = pending(s);
    const mock = special(s, "mock");
    if (!mockDone(s) && !exclude.has(globalTaskKey(mock))) {
      if (workDays.length >= 5) {
        let at = workDays.length - 1;
        while (at > 3 && mockDays.has(workDays[at])) at--;
        mockDays.add(workDays[at]);
        place(dayOf.get(workDays[at])!, mock);
        workDays = workDays.slice(0, at);
      } else {
        queue.push(mock);
      }
    }
    return { subject: s, queue, workDays, credit: 0 };
  });

  // 3. Giorno per giorno, dall'esame più vicino
  for (const day of days) {
    for (const track of tracks) {
      const at = track.workDays.indexOf(day.date);
      if (at === -1 || !track.queue.length) continue;
      const left = track.workDays.length - at;
      const remaining = track.queue.reduce((n, t) => n + t.weight, 0);
      track.credit += ((remaining - track.credit) / left) * focusFactor(track, tracks, day.date, left);
      while (track.queue.length && (fill || left === 1 || track.credit > 1e-9) && fits(day, track.queue[0])) {
        const task = track.queue.shift()!;
        place(day, task);
        track.credit -= task.weight;
      }
    }
  }
  const overflow = tracks.flatMap((t) => t.queue);

  // 4. Flashcard in scadenza oggi, e nei giorni di studio rimasti vuoti
  for (const s of [...withExam, ...withoutExam]) {
    const cards = special(s, "flashcards");
    if (!days[0].rest && dueCards(s.flashcards, today).length && !exclude.has(globalTaskKey(cards)) && fits(days[0], cards)) {
      place(days[0], cards);
    }
  }
  for (const day of days.slice(1)) {
    if (day.rest || day.tasks.length || day.exams.length) continue;
    const s = withExam.find((x) => x.examDate! > day.date && x.flashcards?.length);
    if (s) place(day, special(s, "flashcards"));
  }

  // 5. Materie senza data: a rotazione, solo nel tempo libero
  const freeQueues = withoutExam.map(pending);
  let turn = 0;
  for (const day of days) {
    if (day.rest || day.exams.length || reserved.has(day.date)) continue;
    for (let misses = 0; misses < freeQueues.length; turn++) {
      const queue = freeQueues[turn % freeQueues.length];
      const next = queue[0];
      if (next && (day.tasks.length === 0 || day.minutes + next.minutes <= Math.min(limit, FREE_TIME_MINUTES))) {
        place(day, queue.shift()!);
        misses = 0;
      } else {
        misses++;
      }
    }
  }

  return { days, overflow };
}

/** 1 = ritmo pieno; scende quando c'è un esame più vicino e resta tempo per recuperare dopo. */
function focusFactor(track: ExamTrack, tracks: ExamTrack[], date: string, left: number): number {
  const nearest = tracks.find((t) => t.subject.examDate! > date);
  if (!nearest || nearest === track || nearest.subject.examDate === track.subject.examDate) return 1;
  const nearness = Math.min(1, diffDays(date, nearest.subject.examDate!) / FOCUS_DAYS);
  const after = track.workDays.filter((d) => d > nearest.subject.examDate!).length;
  return 1 - (1 - nearness) * (after / left);
}

/**
 * Task di oggi del piano unico. Come per la singola materia, vengono fissati
 * alla prima visualizzazione della giornata: quelli finiti restano spuntati.
 */
export function todayGlobalTasks(
  subjects: Subject[],
  prefs: StudyPrefs,
  today = todayStr(),
): { tasks: GlobalTask[]; fresh: boolean } {
  const byId = new Map(subjects.map((s) => [s.id, s]));
  const saved = subjects.flatMap((s) => {
    if (s.globalDayPlan?.date !== today) return [];
    const lookup = new Map(allTasks(s).map((t) => [t.id, t]));
    return s.globalDayPlan.tasks.flatMap((id) => {
      const t = lookup.get(id);
      return t ? [toGlobal(s, t)] : [];
    });
  });
  if (subjects.every((s) => s.globalDayPlan?.date === today)) return { tasks: saved, fresh: false };
  // Materia aggiunta o data cambiata in giornata: si ricalcola, tenendo ciò che è già stato fatto
  const done = saved.filter((t) => isTaskDone(byId.get(t.subjectId)!, t.id, today));
  const planned = buildGlobalSchedule(subjects, prefs, today, new Set(done.map(globalTaskKey))).days[0];
  return { tasks: [...done, ...planned.tasks], fresh: true };
}

/**
 * Colore della spunta: "studied" (verde) = lezione o ripasso fatti,
 * "passed" (blu) = esamino o simulazione superati, anche per le lezioni del blocco.
 */
export function taskMark(subject: Subject, taskId: string, today = todayStr()): "todo" | "studied" | "passed" {
  if (!isTaskDone(subject, taskId, today)) return "todo";
  const [kind, ref] = taskId.split(":");
  if (kind === "quiz" || kind === "mock") return "passed";
  const block = kind === "lesson" ? subject.blocks.find((b) => b.lessons.some((l) => l.id === ref)) : undefined;
  return block?.attempts.some((a) => a.passed) ? "passed" : "studied";
}
