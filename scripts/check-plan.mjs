// Verifica del piano unico e dei calcoli locali (npm test). Nessuna dipendenza:
// Node >= 22.18 legge direttamente i file TypeScript, qui si aggiunge solo l'estensione agli import.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, next) {
    const local = specifier.startsWith(".") && !/\.[a-z]+$/.test(specifier);
    return next(local ? `${specifier}.ts` : specifier, context);
  },
});

const { buildGlobalSchedule, buildSchedule, todayGlobalTasks, taskMark, globalTaskKey } = await import("../src/lib/schedule.ts");
const { addDays } = await import("../src/lib/dates.ts");
const { calibration } = await import("../src/lib/confidence.ts");
const { cardsFromErrors } = await import("../src/lib/srs.ts");
const { seedSubjects } = await import("../src/lib/seed.ts");
const { subjectProgress, nextLesson } = await import("../src/lib/progress.ts");
const { coreQuestions, splitBeyond } = await import("../src/lib/scope.ts");
const { DEFAULT_PREFS } = await import("../src/lib/types.ts");

const TODAY = "2026-03-02"; // lunedì
const prefs = { ...DEFAULT_PREFS };

function subject(id, examInDays, lessons = 12) {
  return {
    id,
    name: id.toUpperCase(),
    description: "",
    mode: "exam",
    examDate: examInDays === null ? undefined : addDays(TODAY, examInDays),
    materials: [],
    createdAt: TODAY,
    blocks: [0, 1].map((b) => ({
      id: `${id}_b${b}`,
      title: `Blocco ${b}`,
      description: "",
      attempts: [],
      lessons: Array.from({ length: lessons / 2 }, (_, i) => ({
        id: `${id}_b${b}_l${i}`,
        title: `Lezione ${b}.${i}`,
        summary: "",
        kind: "theory",
        priority: "medium",
        status: "todo",
      })),
    })),
  };
}

const minutesOf = (day, id) => day.tasks.filter((t) => t.subjectId === id).reduce((n, t) => n + t.minutes, 0);
const sum = (days, id) => days.reduce((n, d) => n + minutesOf(d, id), 0);

function dump(g) {
  for (const d of g.days) {
    const load = d.rest ? "riposo" : `A ${String(minutesOf(d, "a")).padStart(3)} min   B ${String(minutesOf(d, "b")).padStart(3)} min`;
    console.log(`  ${d.date}  ${load}${d.exams.length ? `   ESAME ${d.exams.map((e) => e.name)}` : ""}`);
  }
}

/** Ogni lavoro compare una volta sola e prima del suo esame. */
function assertComplete(g, subjects) {
  const keys = g.days.flatMap((d) => d.tasks).filter((t) => t.kind !== "flashcards").map(globalTaskKey);
  assert.equal(new Set(keys).size, keys.length, "nessun task doppio");
  for (const s of subjects) {
    for (const b of s.blocks) {
      for (const id of [...b.lessons.map((l) => `lesson:${l.id}`), `quiz:${b.id}`]) assert.ok(keys.includes(`${s.id}|${id}`), `manca ${id}`);
    }
    assert.ok(keys.includes(`${s.id}|mock`), "manca la simulazione");
    for (const d of g.days) if (d.date >= s.examDate) assert.equal(minutesOf(d, s.id), 0, "niente lavoro dal giorno dell'esame");
  }
}

test("esami a 7 e 14 giorni: spazio a entrambi, sempre più al primo", () => {
  const subjects = [subject("a", 7), subject("b", 14)];
  const g = buildGlobalSchedule(subjects, prefs, TODAY);
  dump(g);
  assertComplete(g, subjects);
  assert.equal(g.overflow.length, 0);
  const share = (days) => sum(days, "a") / (sum(days, "a") + sum(days, "b"));
  const first = g.days.slice(0, 3);
  const second = g.days.slice(3, 6);
  assert.ok(sum(first, "a") > 0 && sum(first, "b") > 0, "nei primi giorni ci sono entrambe");
  assert.ok(share(first) > 0.5, "il primo esame ha più peso");
  assert.ok(share(second) > share(first), "avvicinandosi il peso si sposta sul primo");
  assert.equal(minutesOf(g.days[6], "b"), 0, "vigilia di A riservata ad A");
  assert.ok(g.days[6].tasks.some((t) => t.subjectId === "a" && t.kind === "review"));
  assert.ok(g.days[13].tasks.some((t) => t.subjectId === "b" && t.kind === "review"));
});

test("a parità di data, più tempo a chi ha più lavoro", () => {
  const subjects = [subject("a", 10, 6), subject("b", 10, 18)];
  const g = buildGlobalSchedule(subjects, prefs, TODAY);
  assertComplete(g, subjects);
  assert.ok(sum(g.days.slice(0, 5), "b") > sum(g.days.slice(0, 5), "a"));
});

test("limite giornaliero e giorni di riposo rispettati", () => {
  const subjects = [subject("a", 7), subject("b", 14)];
  const g = buildGlobalSchedule(subjects, { ...prefs, maxDailyMinutes: 120, restWeekdays: [0] }, TODAY);
  for (const d of g.days) {
    assert.ok(d.minutes <= 120, `${d.date}: ${d.minutes} min`);
    if (d.rest) assert.equal(d.tasks.length, 0);
  }
  assert.ok(g.overflow.length > 0, "ciò che non entra viene segnalato");
  const roomy = buildGlobalSchedule(subjects, { ...prefs, maxDailyMinutes: 300, restWeekdays: [0] }, TODAY);
  assert.equal(roomy.overflow.length, 0);
  assert.ok(roomy.days.every((d) => d.minutes <= 300));
});

test("casi limite: esami ravvicinati, domani, oggi, passati", () => {
  for (const [x, y] of [[7, 8], [1, 2], [1, 1], [2, 2], [7, 7], [3, 30]]) {
    const subjects = [subject("a", x), subject("b", y)];
    assertComplete(buildGlobalSchedule(subjects, prefs, TODAY), subjects);
  }
  const today = buildGlobalSchedule([subject("a", 0)], prefs, TODAY);
  assert.deepEqual(today.days[0].tasks.map((t) => t.kind), ["review"]);
  const past = buildGlobalSchedule([subject("a", -3), subject("b", 5)], prefs, TODAY);
  assert.ok(past.days.every((d) => minutesOf(d, "a") === 0));
  assert.equal(buildGlobalSchedule([], prefs, TODAY).overflow.length, 0);
});

test("le materie senza data usano solo il tempo libero", () => {
  const a = subject("a", 7);
  const only = buildGlobalSchedule([a], prefs, TODAY);
  const both = buildGlobalSchedule([a, subject("b", null)], prefs, TODAY);
  assert.deepEqual(both.days.map((d) => minutesOf(d, "a")), only.days.map((d) => minutesOf(d, "a")));
  assert.equal(minutesOf(both.days[6], "b"), 0, "non nella vigilia");
  assert.ok(sum(buildGlobalSchedule([subject("b", null)], prefs, TODAY).days, "b") > 0);
});

test("il piano di oggi resta fisso e le spunte sono verdi o blu", () => {
  let subjects = [subject("a", 7), subject("b", 14)];
  const { tasks, fresh } = todayGlobalTasks(subjects, prefs, TODAY);
  assert.ok(fresh);
  subjects = subjects.map((s) => ({ ...s, globalDayPlan: { date: TODAY, tasks: tasks.filter((t) => t.subjectId === s.id).map((t) => t.id) } }));
  const a = subjects[0];
  a.blocks[0].lessons[0].status = "done";
  const again = todayGlobalTasks(subjects, prefs, TODAY);
  assert.ok(!again.fresh);
  assert.equal(again.tasks.length, tasks.length);
  const id = `lesson:${a.blocks[0].lessons[0].id}`;
  assert.equal(taskMark(a, id, TODAY), "studied");
  a.blocks[0].attempts.push({ id: "x", date: TODAY, answers: {}, results: [], score: 80, passed: true });
  assert.equal(taskMark(a, id, TODAY), "passed");
  assert.equal(taskMark(a, `quiz:${a.blocks[0].id}`, TODAY), "passed");
});

test("il calendario della singola materia continua a pianificare tutto", () => {
  const s = subject("a", 7);
  const ids = buildSchedule(s, prefs, TODAY).days.flatMap((d) => d.tasks.map((t) => t.id));
  for (const l of s.blocks.flatMap((b) => b.lessons)) assert.ok(ids.includes(`lesson:${l.id}`));
});

test("lezioni extra: fuori da piano, avanzamento e domande, solo in modalità Esame", () => {
  const s = subject("a", 7);
  s.blocks[0].lessons[0].scope = "extra";
  s.blocks[1].lessons.forEach((l) => (l.scope = "extra"));
  const planned = (x) => [
    ...buildGlobalSchedule([x], prefs, TODAY).days.flatMap((d) => d.tasks.map((t) => t.id)),
    ...buildSchedule(x, prefs, TODAY).days.flatMap((d) => d.tasks.map((t) => t.id)),
  ];
  const extraId = s.blocks[0].lessons[0].id;
  assert.ok(!planned(s).includes(`lesson:${extraId}`));
  assert.ok(!planned(s).includes(`quiz:${s.blocks[1].id}`), "niente esamino per un blocco di soli extra");
  assert.equal(subjectProgress(s).lessonsTotal, 5);
  assert.equal(subjectProgress(s).quizzesTotal, 1);
  assert.equal(nextLesson(s).lesson.id, s.blocks[0].lessons[1].id);
  assert.equal(coreQuestions(s, [{ id: "1", lessonId: extraId }, { id: "2" }]).length, 1);
  const knowledge = { ...s, mode: "knowledge" };
  assert.ok(planned(knowledge).includes(`lesson:${extraId}`));
  assert.equal(subjectProgress(knowledge).lessonsTotal, 12);
});

test("\"Oltre il programma\" viene separato anche se finisce nel testo", () => {
  assert.deepEqual(splitBeyond("## A\ntesto\n\n## Oltre il programma\nextra"), { markdown: "## A\ntesto", beyond: "extra" });
  assert.deepEqual(splitBeyond("## A\ntesto"), { markdown: "## A\ntesto" });
});

test("sicurezza: calibrazione e flashcard più difficili", () => {
  const demo = seedSubjects()[0];
  assert.deepEqual(calibration(demo), { sure: 5, correct: 2, percent: 40 });
  assert.equal(calibration(subject("a", 7)), null);
  const { questions } = demo.blocks[0].quiz;
  const { results, confidence } = demo.blocks[0].attempts[0];
  const cards = cardsFromErrors(demo, questions, results, confidence);
  assert.equal(cards.length, 3);
  assert.ok(cards.every((c) => c.ease === 2 && c.lessonTitle && c.sourceRef.startsWith("demo_asd_l")));
  assert.ok(cardsFromErrors(demo, questions, results).every((c) => c.ease === 2.5));
});
