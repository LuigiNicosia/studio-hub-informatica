import type { Block, Lesson, StudyMode, Subject } from "../types";

// Tutti i prompt dell'app in un unico posto. Sono scritti per funzionare
// anche con modelli locali piccoli: istruzioni esplicite + schema JSON di esempio.

export const JSON_RULES = `REGOLE DI OUTPUT (obbligatorie):
- Rispondi SOLO con un singolo oggetto JSON valido, senza testo prima o dopo e senza blocchi \`\`\`.
- Usa le doppie virgolette per chiavi e stringhe; nelle stringhe usa \\n per andare a capo.
- Scrivi i contenuti in italiano (codice e termini tecnici standard possono restare in inglese).`;

export const MERMAID_RULES = `REGOLE PER I DIAGRAMMI MERMAID:
- Usa solo: "flowchart TD", "flowchart LR", "sequenceDiagram", "classDiagram", "stateDiagram-v2", "erDiagram".
- Etichette dei nodi SEMPRE tra virgolette: A["Testo del nodo"]; le frecce con etichetta: A -->|"testo"| B.
- Niente parentesi, due punti o punto e virgola fuori dalle virgolette; ID dei nodi solo alfanumerici (A, B, nodo1).
- Massimo ~15 nodi: chiarezza prima della completezza. Per raggruppare usa: subgraph G1["Nome gruppo"] ... end.`;

const MODE_STYLE: Record<StudyMode, string> = {
  exam: `MODALITÀ ESAME UNIVERSITARIO: stile conciso ma rigoroso. Vai dritto al punto, privilegia definizioni precise,
teoremi/proprietà, procedure tipiche e il tipo di domande/esercizi che il docente chiede. Taglia il superfluo.`,
  knowledge: `MODALITÀ CONOSCENZA: percorso progressivo dai fondamenti ai concetti avanzati, con intuizione,
esempi concreti e collegamenti tra concetti. Profondità adeguata ma senza dispersioni.`,
};

export function tutorSystem(mode: StudyMode): string {
  return `Sei un tutor universitario esperto di Informatica e un ingegnere software senior.
${MODE_STYLE[mode]}
${JSON_RULES}`;
}

// ---------- Lettura dei materiali slide per slide ----------

export const DIGEST_SYSTEM = `Sei un tutor universitario esperto di Informatica. Leggi materiale didattico (slide, dispense,
testi d'esame) e ne estrai i contenuti in modo fedele e compatto. Rispondi in testo semplice, in italiano.`;

export function digestPrompt(input: {
  materialName: string;
  kindLabel: string;
  part: number;
  parts: number;
  text: string;
  hasSlides: boolean;
}): string {
  const unit = input.hasSlides ? "slide" : "sezione";
  return `Materiale: "${input.materialName}" (${input.kindLabel}) — parte ${input.part} di ${input.parts}.
Alcune slide sono marcate "OCR": il loro testo è stato letto da un'immagine e può contenere errori di riconoscimento;
correggili in base al contesto senza inventare contenuti.

Per OGNI ${unit} scrivi UNA riga nel formato:
${input.hasSlides ? "Slide N: argomento — concetti, definizioni, formule, algoritmi o esempi chiave" : "Sezione: argomento — concetti, definizioni, formule, algoritmi o esempi chiave"}
- massimo ~40 parole per riga, niente frasi introduttive o conclusive;
- salta le ${unit} vuote, di solo titolo, indice, ringraziamenti o bibliografia;
- se è un testo d'esame riporta ogni domanda/esercizio in forma sintetica (è l'informazione più preziosa).

TESTO:
${input.text}`;
}

// ---------- Piano di studio ----------

export function planPrompt(input: {
  name: string;
  description: string;
  mode: StudyMode;
  examDate?: string;
  context: string;
}): string {
  const modeTask =
    input.mode === "exam"
      ? `Analizza i materiali (soprattutto testi d'esame passati e programma). Individua gli argomenti ad ALTA priorità
(quelli che ricorrono negli esami o hanno più peso) e quelli secondari. Costruisci 3-6 blocchi con 2-5 lezioni ciascuno,
ordinati in modo efficiente per superare l'esame. Escludi gli argomenti marginali. Le lezioni ad alta priorità
devono essere più dettagliate e numerose.`
      : `Costruisci un piano progressivo dai fondamenti ai concetti avanzati: 4-7 blocchi logici con 2-5 lezioni ciascuno,
alternando teoria e pratica. Se ci sono materiali, usali per calibrare il contenuto.`;

  return `Materia: "${input.name}"
Obiettivo / descrizione: ${input.description || "(non specificato)"}
${input.examDate ? `Data esame: ${input.examDate}` : ""}

${modeTask}

Per ogni lezione indica "kind": "coding" se lo studente deve scrivere codice (esercitazione di programmazione),
altrimenti "theory". Indica "priority": "high" | "medium" | "low".
${input.mode === "exam" ? `Compila "analysis" con un riassunto di cosa chiede l'esame e la lista delle priorità motivate.` : `"analysis" può riassumere il percorso e i prerequisiti.`}

MATERIALI FORNITI:
${input.context || "(nessun materiale: basati sulla conoscenza standard della disciplina)"}

Schema JSON richiesto:
{
  "analysis": { "summary": "string", "priorities": [ { "topic": "string", "weight": "high|medium|low", "reason": "string" } ] },
  "blocks": [
    { "title": "string", "description": "string",
      "lessons": [ { "title": "string", "summary": "1-2 frasi su cosa copre", "kind": "theory|coding", "priority": "high|medium|low" } ] }
  ]
}`;
}

// ---------- Lezione ----------

export function lessonPrompt(subject: Subject, block: Block, lesson: Lesson, context: string): string {
  const siblings = block.lessons.map((l, i) => `${i + 1}. ${l.title}${l.id === lesson.id ? "  <-- QUESTA" : ""}`).join("\n");
  const common = `Materia: "${subject.name}" — Blocco: "${block.title}"
Lezioni del blocco:
${siblings}

Lezione da generare: "${lesson.title}"
Descrizione: ${lesson.summary}
Priorità: ${lesson.priority}

MATERIALI PERTINENTI (usali come fonte principale se presenti):
${context || "(nessuno)"}
`;

  if (lesson.kind === "coding") {
    return `${common}
Genera una lezione di PROGRAMMAZIONE: breve richiamo teorico, un esempio commentato e un ESERCIZIO con consegna chiara,
input/output di esempio e codice di partenza (scheletro con TODO, NON la soluzione).
Includi 0-1 diagrammi solo se aiutano (es. flusso dell'algoritmo).
${MERMAID_RULES}

Schema JSON richiesto:
{
  "markdown": "spiegazione in Markdown (titoli ##, liste, blocchi di codice)",
  "keyPoints": ["punto chiave", "..."],
  "diagrams": [ { "title": "string", "mermaid": "flowchart TD\\n  A[\\"...\\"] --> B[\\"...\\"]", "caption": "cosa mostra" } ],
  "exercise": {
    "prompt": "consegna dell'esercizio in Markdown",
    "language": "python|javascript|typescript|java|c|cpp|rust|sql",
    "starterCode": "codice di partenza con TODO",
    "examples": "esempi di input/output attesi",
    "referenceSolution": "soluzione completa (non verrà mostrata salvo richiesta)"
  }
}`;
  }

  return `${common}
Genera una lezione TEORICA. Il cuore della lezione sono 1-3 DIAGRAMMI che facciano capire i concetti più complessi
a colpo d'occhio (architetture, flussi, stati, strutture, relazioni), affiancati da una spiegazione sintetica,
uno schema mentale e, se utile, un esempio svolto o un tipico quesito d'esame.
${MERMAID_RULES}

Schema JSON richiesto:
{
  "markdown": "spiegazione in Markdown (titoli ##, liste, tabelle, formule in testo semplice)",
  "keyPoints": ["punto chiave da ricordare", "..."],
  "diagrams": [ { "title": "string", "mermaid": "flowchart LR\\n  A[\\"...\\"] --> B[\\"...\\"]", "caption": "cosa osservare nel diagramma" } ]
}`;
}

// ---------- Varianti dei diagrammi ----------

export function diagramVariantPrompt(
  lesson: Lesson,
  baseMermaid: string | null,
  variant: "simplified" | "alternative" | "custom",
  request: string,
): string {
  const goal = {
    simplified:
      "Crea una versione SEMPLIFICATA: al massimo 6-8 nodi, linguaggio elementare, solo l'idea centrale, come la spiegheresti a chi la vede per la prima volta.",
    alternative:
      "Crea una rappresentazione ALTERNATIVA dello stesso concetto da un'altra prospettiva (es. passo-passo invece che strutturale, sequenza temporale invece che architettura, analogia concreta).",
    custom: "Crea un diagramma che risponda in modo mirato al dubbio dello studente.",
  }[variant];
  return `Lezione: "${lesson.title}" — ${lesson.summary}
${baseMermaid ? `Diagramma di partenza:\n${baseMermaid}\n` : ""}
${request ? `Dubbio dello studente: "${request}"\n` : ""}
${goal}
${MERMAID_RULES}

Schema JSON richiesto:
{ "title": "string", "mermaid": "codice mermaid", "caption": "spiegazione breve (2-4 frasi) di come leggere il diagramma" }`;
}

export function diagramRepairPrompt(mermaid: string, error: string): string {
  return `Il seguente codice Mermaid non compila. Errore del parser: ${error}

${mermaid}

Correggilo mantenendo lo stesso significato.
${MERMAID_RULES}

Schema JSON richiesto: { "title": "", "mermaid": "codice mermaid corretto", "caption": "" }`;
}

// ---------- Correzione del codice ----------

export function numberLines(code: string): string {
  return code
    .split("\n")
    .map((line, i) => `${String(i + 1).padStart(3, " ")} | ${line}`)
    .join("\n");
}

export function reviewPrompt(input: {
  lesson: Lesson;
  exercisePrompt: string;
  examples: string;
  language: string;
  code: string;
  wantSolution: boolean;
}): string {
  return `Sei un revisore di codice e tutor. Valuta la soluzione dello studente all'esercizio.

ESERCIZIO (${input.lesson.title}):
${input.exercisePrompt}
${input.examples ? `Esempi attesi:\n${input.examples}` : ""}

CODICE DELLO STUDENTE (${input.language}) — i numeri di riga sono a sinistra del simbolo "|":
${numberLines(input.code)}

Istruzioni:
- Verifica correttezza logica, casi limite, errori di sintassi/compilazione, complessità e aderenza alla consegna.
- Per OGNI problema indica startLine/endLine ESATTE (numeri a sinistra di "|") della riga o della funzione coinvolta.
- "message" spiega in modo chiaro e puntuale cosa non va e perché.
- "hint" deve guidare il ragionamento (domanda o indizio) SENZA dare il codice corretto.
- verdict: "correct" se risolve la consegna, "partial" se funziona solo in parte, "wrong" se non funziona.
- ${input.wantSolution ? `Lo studente HA CHIESTO la soluzione: compila "solution" con il codice corretto completo e commentato.` : `NON fornire la soluzione: "solution" deve essere null.`}

Schema JSON richiesto:
{
  "verdict": "correct|partial|wrong",
  "summary": "valutazione complessiva in 2-4 frasi",
  "issues": [ { "startLine": 1, "endLine": 3, "severity": "error|warning|info", "title": "titolo breve", "message": "spiegazione", "hint": "indizio per ragionare" } ],
  "solution": null
}`;
}

// ---------- Esamino ----------

// ---------- Flashcard ----------

export function flashcardsPrompt(subject: Subject, lesson: Lesson): string {
  const content = lesson.content;
  return `Crea FLASHCARD per il ripasso a intervalli della lezione "${lesson.title}" (materia "${subject.name}").

CONTENUTO DELLA LEZIONE:
${content?.markdown ?? lesson.summary}
${content?.keyPoints.length ? `\nPunti chiave:\n- ${content.keyPoints.join("\n- ")}` : ""}
${content?.exercise ? `\nEsercizio: ${content.exercise.prompt}` : ""}

Regole per flashcard efficaci:
- 6-12 schede, UN solo concetto per scheda (principio dell'informazione minima);
- il fronte è una domanda precisa che richiede di RICORDARE (non riconoscere): definizioni, proprietà, complessità,
  differenze tra concetti, passi di un algoritmo, "cosa succede se…", output di piccoli snippet;
- il retro è breve (1-3 frasi) ma completo e corretto;
- ${subject.mode === "exam" ? "privilegia ciò che viene chiesto agli esami: definizioni formali, teoremi, procedure di calcolo." : "privilegia la comprensione e i collegamenti tra concetti."}
- "code" solo se serve uno snippet sul fronte, altrimenti null.

Schema JSON richiesto:
{ "cards": [ { "front": "domanda", "back": "risposta", "code": null } ] }`;
}

// ---------- Simulazione d'esame ----------

export function mockExamPrompt(input: {
  subject: Subject;
  questionCount: number;
  durationMin: number;
  pastExams: string;
  context: string;
}): string {
  const { subject } = input;
  const program = subject.blocks
    .map(
      (b) =>
        `## ${b.title}\n${b.lessons.map((l) => `- ${l.title} [${l.kind}, priorità ${l.priority}]${l.content?.keyPoints.length ? `: ${l.content.keyPoints.slice(0, 3).join("; ")}` : ""}`).join("\n")}`,
    )
    .join("\n");
  const priorities = subject.analysis?.priorities.length
    ? subject.analysis.priorities.map((p) => `- ${p.topic} (${p.weight}): ${p.reason}`).join("\n")
    : "(non disponibili)";
  return `Crea una SIMULAZIONE D'ESAME COMPLETA per "${subject.name}": ${input.questionCount} domande da svolgere in ${input.durationMin} minuti.

${input.pastExams ? `TESTI D'ESAME PASSATI DEL DOCENTE (riproduci FEDELMENTE stile, formato, tipo di esercizi, difficoltà e lessico;
non copiare le domande identiche ma creane di nuove dello stesso tipo):
${input.pastExams}` : "Non ci sono testi d'esame passati: crea un esame universitario realistico e rigoroso per questa materia."}

PROGRAMMA (copri tutti i blocchi, con più domande sugli argomenti ad alta priorità):
${program}

PRIORITÀ D'ESAME:
${priorities}

MATERIALI PERTINENTI:
${input.context || "(nessuno)"}

Regole:
- mescola esercizi/problemi da svolgere ("open"), domande teoriche ("open" o "short"), ${subject.blocks.some((b) => b.lessons.some((l) => l.kind === "coding")) ? `analisi di codice ("code-output" con lo snippet in "code"), ` : ""}e qualche "multiple" (4 opzioni) se il docente le usa;
- "points" da 1 a 5 in proporzione a difficoltà e tempo richiesto; il tempo totale deve essere adeguato a ${input.durationMin} minuti;
- "expected" è la soluzione completa che il docente si aspetta (con i passaggi per gli esercizi), "explanation" i criteri di correzione.

Schema JSON richiesto:
{ "questions": [ { "type": "multiple|short|open|code-output", "prompt": "string", "code": null, "options": ["a","b","c","d"], "correctIndex": 0, "expected": "string", "explanation": "string", "points": 2 } ] }`;
}

export function quizPrompt(subject: Subject, block: Block, context: string): string {
  const lessons = block.lessons
    .map((l) => {
      const kp = l.content?.keyPoints?.length ? ` (punti chiave: ${l.content.keyPoints.slice(0, 5).join("; ")})` : "";
      return `- ${l.title} [${l.kind}]: ${l.summary}${kp}`;
    })
    .join("\n");
  const hasCoding = block.lessons.some((l) => l.kind === "coding");
  const style =
    subject.mode === "exam"
      ? "Le domande devono assomigliare a quelle d'esame (usa i testi d'esame passati se presenti) e verificare la preparazione reale."
      : "Le domande devono verificare la comprensione profonda e la capacità di applicare i concetti.";
  return `Crea l'ESAMINO FINALE del blocco "${block.title}" della materia "${subject.name}".
Lezioni del blocco:
${lessons}

${style}
Crea 6-8 domande miste:
- "multiple": scelta multipla con 4 opzioni in "options" e "correctIndex" (0-based);
- "short": risposta breve (una definizione, un valore, un termine);
- "open": risposta aperta/ragionata o caso teorico;
${hasCoding ? `- "code-output": metti uno snippet in "code" e chiedi l'output esatto o il comportamento; "expected" è l'output esatto.` : `- "code-output" solo se pertinente.`}
Per ogni domanda: "expected" = risposta di riferimento completa, "explanation" = perché è quella giusta, "points" 1-3.

MATERIALI PERTINENTI:
${context || "(nessuno)"}

Schema JSON richiesto:
{ "questions": [ { "type": "multiple|short|open|code-output", "prompt": "string", "code": null, "options": ["a","b","c","d"], "correctIndex": 0, "expected": "string", "explanation": "string", "points": 1 } ] }`;
}

export function gradePrompt(
  items: { id: string; type: string; prompt: string; code?: string; expected: string; answer: string }[],
  mode: StudyMode,
): string {
  return `Correggi le risposte dello studente a un esamino di ${mode === "exam" ? "preparazione all'esame universitario (sii rigoroso come un docente)" : "verifica della comprensione"}.
Per ogni domanda assegna "score" da 0 a 1 (punteggio parziale consentito) confrontando con la risposta di riferimento:
valuta il contenuto concettuale, non la forma. In "feedback" spiega cosa è giusto, cosa manca o è sbagliato e come migliorare.

DOMANDE E RISPOSTE:
${items
  .map(
    (it) => `### id: ${it.id} (${it.type})
Domanda: ${it.prompt}
${it.code ? `Codice:\n${it.code}\n` : ""}Riferimento: ${it.expected}
Risposta studente: ${it.answer.trim() || "(nessuna risposta)"}`,
  )
  .join("\n\n")}

Schema JSON richiesto:
{ "results": [ { "id": "id della domanda", "score": 0.0, "feedback": "string" } ] }`;
}
