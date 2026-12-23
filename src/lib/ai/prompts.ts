import type { Block, CodingExercise, Lesson, StudyMode, Subject } from "../types";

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

const ESSENTIAL_GRADING = `COME GIUDICARE: fai come un professore all'orale, a cui interessa capire se lo studente ha capito, non se ricorda ogni dettaglio.
- Distingui ciò che è ESSENZIALE (l'idea centrale, il perché, i dati e le condizioni senza cui il concetto non sta in piedi)
  da ciò che è TRALASCIABILE (dettagli secondari, eccezioni rare, nomi, date, numeri o formule che si ricavano o si consultano, sfumature formali).
- Se l'essenziale c'è ed è giusto, la risposta è buona anche se mancano i dettagli: non togliere punti per le omissioni tralasciabili
  e non presentarle come lacune.
- Togli punti solo se manca un concetto essenziale o se c'è un errore vero, che mostra che il concetto non è stato capito.
- Linguaggio informale, imprecisioni di forma o un ordine diverso vanno bene se il senso è corretto.`;

const ESSENTIAL_QUESTIONS = `- chiedi ciò che serve davvero per capire e usare l'argomento: niente trabocchetti, niente domande su dettagli marginali,
  eccezioni rare o numeri da imparare a memoria;`;

export function tutorSystem(mode: StudyMode): string {
  return `Sei un tutor universitario esperto di Informatica e un ingegnere software senior.
${MODE_STYLE[mode]}
${JSON_RULES}`;
}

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
ordinati in modo efficiente per superare l'esame. Le lezioni ad alta priorità devono essere più dettagliate e numerose.
Per ogni lezione indica "scope": "core" se l'argomento è coperto da slide, programma o testi d'esame passati; "extra" se è un
approfondimento che l'esame non richiede. Se non ci sono materiali, "core" è il programma standard del corso.
Le lezioni "extra" devono essere poche (al massimo una per blocco) e utili; escludi gli argomenti marginali.`
      : `Costruisci un piano progressivo dai fondamenti ai concetti avanzati: 4-7 blocchi logici con 2-5 lezioni ciascuno,
alternando teoria e pratica. Se ci sono materiali, usali per calibrare il contenuto. "scope" è sempre "core".`;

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
      "lessons": [ { "title": "string", "summary": "1-2 frasi su cosa copre", "kind": "theory|coding", "priority": "high|medium|low", "scope": "core|extra" } ] }
  ]
}`;
}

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

  const beyondRule =
    subject.mode === "exam"
      ? `Nel "markdown" metti SOLO ciò che serve per l'esame. Gli eventuali approfondimenti oltre il programma (curiosità, estensioni,
dimostrazioni non richieste) vanno nel campo separato "beyond", in Markdown e senza titolo; null se non ce ne sono.
`
      : "";
  const beyondField = subject.mode === "exam" ? `,\n  "beyond": "approfondimenti oltre il programma in Markdown, oppure null"` : "";

  if (lesson.kind === "coding") {
    return `${common}
Genera una lezione di PROGRAMMAZIONE: breve richiamo teorico, un esempio commentato e un ESERCIZIO con consegna chiara,
input/output di esempio e codice di partenza (scheletro con TODO, NON la soluzione).
Includi 0-1 diagrammi solo se aiutano (es. flusso dell'algoritmo).
${beyondRule}${MERMAID_RULES}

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
  }${beyondField}
}`;
  }

  return `${common}
Genera una lezione TEORICA. Il cuore della lezione sono 1-3 DIAGRAMMI che facciano capire i concetti più complessi
a colpo d'occhio (architetture, flussi, stati, strutture, relazioni), affiancati da una spiegazione sintetica,
uno schema mentale e, se utile, un esempio svolto o un tipico quesito d'esame.
Il "markdown" DEVE iniziare con la sezione "## Perché esiste" (3-5 frasi, prima di ogni definizione): quale problema concreto
risolve il concetto, come si faceva o cosa andava storto senza, da dove nasce l'idea. Solo dopo viene la spiegazione.
${beyondRule}${MERMAID_RULES}

Schema JSON richiesto:
{
  "markdown": "## Perché esiste\\n3-5 frasi\\n\\n## ... spiegazione in Markdown (titoli ##, liste, tabelle, formule in testo semplice)",
  "keyPoints": ["punto chiave da ricordare", "..."],
  "diagrams": [ { "title": "string", "mermaid": "flowchart LR\\n  A[\\"...\\"] --> B[\\"...\\"]", "caption": "cosa osservare nel diagramma" } ]${beyondField}
}`;
}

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

export function hintPrompt(input: {
  exercise: CodingExercise;
  code: string;
  level: 1 | 2 | 3;
  previousHints: string[];
  stricter: boolean;
}): string {
  const { exercise, level } = input;
  const task = {
    1: `LIVELLO 1: scrivi UNA SOLA DOMANDA che faccia ragionare lo studente sul punto in cui è bloccato. Niente spiegazioni,
niente risposta, niente codice. Massimo 300 caratteri.`,
    2: `LIVELLO 2: indica il CONCETTO da usare o la RIGA del suo codice da guardare, e perché è importante.
Niente codice, niente soluzione. Massimo 300 caratteri.`,
    3: `LIVELLO 3: scrivi lo PSEUDOCODICE in italiano della SOLA parte mancante (3-8 righe, una istruzione per riga).
MAI codice ${exercise.language} eseguibile e MAI la soluzione completa.`,
  }[level];
  return `Lo studente è BLOCCATO su un esercizio e non ha ancora consegnato. Aiutalo senza risolverlo al posto suo.

ESERCIZIO:
${exercise.prompt}
${exercise.examples ? `Esempi attesi:\n${exercise.examples}` : ""}

CODICE ATTUALE DELLO STUDENTE (${exercise.language}) — i numeri di riga sono a sinistra del simbolo "|":
${numberLines(input.code) || "(vuoto)"}

${input.previousHints.length ? `INDIZI GIÀ DATI (non ripeterli, fai un passo in più):\n${input.previousHints.map((h, i) => `${i + 1}. ${h}`).join("\n")}\n` : ""}
${task}
${input.stricter ? `ATTENZIONE: la risposta precedente era troppo lunga o conteneva codice. ${level === 3 ? "Usa solo frasi in italiano, nessuna riga di codice vero." : "Rispondi in una o due frasi brevi, SENZA alcun codice."}` : ""}
Parti da ciò che lo studente ha già scritto e rivolgiti a lui con il "tu".

Schema JSON richiesto:
{ "hint": "string" }`;
}

export function flashcardsPrompt(subject: Subject, lesson: Lesson): string {
  const content = lesson.content;
  return `Crea FLASHCARD per il ripasso a intervalli della lezione "${lesson.title}" (materia "${subject.name}").

CONTENUTO DELLA LEZIONE:
${content?.markdown ?? lesson.summary}
${content?.keyPoints.length ? `\nPunti chiave:\n- ${content.keyPoints.join("\n- ")}` : ""}
${content?.exercise ? `\nEsercizio: ${content.exercise.prompt}` : ""}

Regole per flashcard efficaci:
- 6-12 schede, UN solo concetto per scheda (principio dell'informazione minima), solo su concetti che contano davvero;
- il fronte è una domanda precisa che richiede di RICORDARE (non riconoscere): definizioni, proprietà, complessità,
  differenze tra concetti, passi di un algoritmo, "cosa succede se…", output di piccoli snippet;
- il retro è breve (1-3 frasi) ma completo e corretto;
- ${subject.mode === "exam" ? "privilegia ciò che viene chiesto agli esami: definizioni formali, teoremi, procedure di calcolo." : "privilegia la comprensione e i collegamenti tra concetti."}
- "code" solo se serve uno snippet sul fronte, altrimenti null.

Schema JSON richiesto:
{ "cards": [ { "front": "domanda", "back": "risposta", "code": null } ] }`;
}

const SKILL_RULES = `- "skill": "recall" = ricordare definizioni e proprietà; "reasoning" = ragionare ("perché…", "cosa cambia se…");
  "transfer" = applicare il concetto a un caso nuovo o a una variante con un dato modificato;
- almeno il 40% delle domande deve essere di ragionamento ("reasoning" o "transfer"), non di pura memoria;
- "lessonId": copia ESATTAMENTE l'id tra parentesi quadre della lezione a cui si riferisce la domanda; null se non ce n'è una precisa.`;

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
        `## ${b.title}\n${b.lessons.map((l) => `- [id: ${l.id}] ${l.title} (${l.kind}, priorità ${l.priority})${l.content?.keyPoints.length ? `: ${l.content.keyPoints.slice(0, 3).join("; ")}` : ""}`).join("\n")}`,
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
- "expected" è la soluzione completa che il docente si aspetta (con i passaggi per gli esercizi), "explanation" i criteri di correzione:
  cosa è essenziale per il punteggio pieno e cosa è solo un di più;
${ESSENTIAL_QUESTIONS}
${SKILL_RULES}

Schema JSON richiesto:
{ "questions": [ { "type": "multiple|short|open|code-output", "prompt": "string", "code": null, "options": ["a","b","c","d"], "correctIndex": 0, "expected": "string", "explanation": "string", "points": 2, "skill": "recall|reasoning|transfer", "lessonId": "id della lezione o null" } ] }`;
}

export function quizPrompt(subject: Subject, block: Block, context: string, previous: string[] = []): string {
  const lessons = block.lessons
    .map((l) => {
      const kp = l.content?.keyPoints?.length ? ` (punti chiave: ${l.content.keyPoints.slice(0, 5).join("; ")})` : "";
      return `- [id: ${l.id}] ${l.title} (${l.kind}): ${l.summary}${kp}`;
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
Per ogni domanda: "expected" = risposta di riferimento completa, "explanation" = perché è quella giusta e qual è il punto essenziale, "points" 1-3.
${ESSENTIAL_QUESTIONS}
${SKILL_RULES}
${
  previous.length
    ? `\nDOMANDE GIÀ FATTE (lo studente le conosce: NON riproporle, nemmeno riformulate; crea varianti nuove con dati, casi o angolazioni diverse):
${previous.map((p) => `- ${p}`).join("\n")}\n`
    : ""
}
MATERIALI PERTINENTI:
${context || "(nessuno)"}

Schema JSON richiesto:
{ "questions": [ { "type": "multiple|short|open|code-output", "prompt": "string", "code": null, "options": ["a","b","c","d"], "correctIndex": 0, "expected": "string", "explanation": "string", "points": 1, "skill": "recall|reasoning|transfer", "lessonId": "id della lezione o null" } ] }`;
}

export function gradePrompt(
  items: { id: string; type: string; prompt: string; code?: string; expected: string; criteria?: string; answer: string }[],
  mode: StudyMode,
): string {
  return `Correggi le risposte dello studente a un esamino di ${mode === "exam" ? "preparazione all'esame universitario" : "verifica della comprensione"}.
Per ogni domanda assegna "score" da 0 a 1 (punteggio parziale consentito). La risposta di riferimento è volutamente completa:
non serve che lo studente la riproduca tutta. Dai 1 se ha colto l'essenziale in modo corretto, anche senza i dettagli secondari.
${ESSENTIAL_GRADING}
In "feedback" (2-3 frasi, con il "tu") dì cosa ha capito e, se c'è, il punto essenziale che manca o è sbagliato e come sistemarlo.
Non elencare i dettagli tralasciabili che non ha scritto.

DOMANDE E RISPOSTE:
${items
  .map(
    (it) => `### id: ${it.id} (${it.type})
Domanda: ${it.prompt}
${it.code ? `Codice:\n${it.code}\n` : ""}Riferimento: ${it.expected}
${it.criteria ? `Criteri: ${it.criteria}\n` : ""}Risposta studente: ${it.answer.trim() || "(nessuna risposta)"}`,
  )
  .join("\n\n")}

Schema JSON richiesto:
{ "results": [ { "id": "id della domanda", "score": 0.0, "feedback": "string" } ] }`;
}

export function languageSystem(language: string): string {
  return `Sei un docente universitario di programmazione e un ingegnere software senior esperto di ${language}.
Lo studente ha GIÀ studiato ${language} ma non lo usa da un po': deve tornare a padroneggiarlo nel minor tempo possibile.
Niente introduzioni da principiante: vai dritto a sintassi esatta, idiomi, trappole ed errori tipici, con esempi minimi e corretti.
${JSON_RULES}`;
}

export function languageSetupPrompt(input: { language: string; lessons: string[]; baseTopics: string[] }): string {
  return `Prepara il percorso di RIPASSO di ${input.language} per uno studente universitario di Informatica.

${input.lessons.length ? `Lezioni pratiche che ha studiato con questo linguaggio (il ripasso deve coprirle):\n- ${input.lessons.slice(0, 40).join("\n- ")}` : "Non ci sono lezioni registrate: copri il programma tipico di un corso universitario."}

Argomenti tipici di riferimento (adattali, uniscili o aggiungine): ${input.baseTopics.join("; ")}.

1. Elenca 8-12 ARGOMENTI che coprano tutto il linguaggio come usato nel corso, dal più fondamentale al più avanzato.
2. Per OGNI argomento crea 2 domande di TEST DI PARTENZA veloci (30-60 secondi l'una) che rivelino se lo studente lo ricorda davvero:
   - preferisci "code-output" (snippet breve in "code", "expected" = output ESATTO) e "multiple" (4 opzioni, "correctIndex" 0-based);
   - usa "short" per sintassi precisa (es. "come si dichiara un puntatore a funzione…"); niente domande aperte lunghe;
   - "explanation" spiega in una frase la regola da ricordare.

Schema JSON richiesto:
{ "topics": [ { "title": "string", "questions": [ { "type": "code-output|multiple|short", "prompt": "string", "code": null, "options": ["a","b","c","d"], "correctIndex": 0, "expected": "string", "explanation": "string", "points": 1 } ] } ] }`;
}

export function cheatSheetPrompt(input: { language: string; topic: string; weak: boolean }): string {
  return `Scrivi la SCHEDA LAMPO di ripasso di ${input.language} sull'argomento "${input.topic}": si deve leggere in 5 minuti e
rimettere lo studente in grado di scrivere codice corretto subito.

Struttura (Markdown, titoli ###):
### Sintassi essenziale
Gli snippet minimi e completi da sapere a memoria, in blocchi \`\`\`${input.language.toLowerCase()} con commenti brevi.
### Idiomi
Il modo "giusto" di farlo in ${input.language} (2-4 punti con mini esempio).
### Trappole
Gli errori più comuni e come evitarli (codice sbagliato → codice giusto).
### Da ricordare
3-6 punti secchi (complessità, regole del linguaggio, cosa succede in memoria se pertinente).
${input.weak ? "Lo studente su questo argomento è DEBOLE: sii più esplicito sui passaggi, senza diventare prolisso." : "Lo studente lo ricorda in parte: privilegia i dettagli che si dimenticano e le trappole."}

Schema JSON richiesto:
{ "markdown": "string" }`;
}

export function drillsPrompt(input: {
  language: string;
  topics: { id: string; title: string; level: 1 | 2 | 3 }[];
  count: number;
  avoid: string[];
}): string {
  const levelText = { 1: "base", 2: "intermedio", 3: "avanzato" } as const;
  return `Crea ${input.count} ESERCIZI LAMPO di ${input.language} per allenare velocità e precisione.

Argomenti (id → titolo, livello richiesto):
${input.topics.map((t) => `- ${t.id} → ${t.title} (livello ${levelText[t.level]})`).join("\n")}
Distribuisci gli esercizi tra gli argomenti; in "topic" metti l'id dell'argomento.

Mescola tre tipi:
- "write": scrivere una funzione/frammento breve. "code" = codice di partenza (firma, include/import, main di prova), "expected" = soluzione di riferimento completa;
- "predict": prevedere l'output. "code" = programma COMPLETO e deterministico di 5-20 righe, "expected" = output ESATTO (stesse righe e spazi);
- "fix": "code" = programma con UN bug realistico (errore tipico del linguaggio), "prompt" descrive il comportamento atteso, "expected" = codice corretto completo.
Regole:
- esercizi brevi e concreti (niente progetti), risolvibili in 1-8 minuti; "targetSec" = secondi che servono a uno studente che padroneggia il linguaggio;
- livello base = sintassi e costrutti singoli; intermedio = combinare costrutti, casi limite; avanzato = idiomi, memoria/prestazioni, trappole sottili;
- "explanation" = la regola del linguaggio da ricordare (1-3 frasi);
- codice corretto, compilabile, senza dipendenze esterne.
${input.avoid.length ? `Non ripetere questi esercizi già fatti:\n- ${input.avoid.slice(-15).join("\n- ")}` : ""}

Schema JSON richiesto:
{ "drills": [ { "topic": "id", "kind": "write|predict|fix", "prompt": "string", "code": "string", "expected": "string", "explanation": "string", "targetSec": 180 } ] }`;
}

export function languageCardsPrompt(input: { language: string; topic: string; sheet: string }): string {
  return `Crea FLASHCARD per ripassare ${input.language} sull'argomento "${input.topic}", partendo da questa scheda:

${input.sheet}

Regole:
- 6-10 schede, UN concetto per scheda: sintassi esatta, comportamento di un costrutto, trappole, "cosa stampa…";
- fronte = domanda che obbliga a RICORDARE (non a riconoscere); se serve uno snippet mettilo in "code";
- retro breve e preciso, con la sintassi corretta.

Schema JSON richiesto:
{ "cards": [ { "front": "domanda", "back": "risposta", "code": null } ] }`;
}

export function recallPrompt(input: { subject: Subject; lesson: Lesson; text: string; peeks: number }): string {
  const c = input.lesson.content;
  return `Lo studente ha letto la lezione "${input.lesson.title}" (materia "${input.subject.name}") e poi l'ha RISCRITTA CON PAROLE SUE,
${input.peeks === 0 ? "senza guardare gli appunti" : `guardando gli appunti ${input.peeks} ${input.peeks === 1 ? "volta" : "volte"}`}.
Devi capire se ha davvero compreso la LOGICA, non se ha copiato la forma.

LEZIONE ORIGINALE (riferimento):
${c?.markdown ?? input.lesson.summary}
${c?.keyPoints.length ? `\nPunti chiave:\n- ${c.keyPoints.join("\n- ")}` : ""}
${c?.exercise ? `\nEsercizio della lezione: ${c.exercise.prompt}` : ""}

RIELABORAZIONE DELLO STUDENTE:
"""
${input.text}
"""

Come valutare:
${ESSENTIAL_GRADING}
- individua i 3-6 concetti ESSENZIALI della lezione, quelli che un professore pretende, e per ognuno dì se lo studente lo ha spiegato
  correttamente ("ok"), in modo incompleto o vago ("partial"), non lo ha trattato ("missing") o lo ha spiegato in modo SBAGLIATO ("wrong");
  i dettagli tralasciabili non vanno in questa lista; nel "comment" spiega in 1-2 frasi cosa manca o cosa non va, con il "tu";
- "misconceptions": solo gli errori veri di concetto, citati ALLA LETTERA dal suo testo in "quote", con la correzione;
  non contare imprecisioni di forma o semplificazioni accettabili e non inventare errori: se non ce ne sono, lista vuota;
- premia parole sue, esempi propri e collegamenti tra concetti; non penalizzare stile, sintassi italiana o ordine diverso;
- ${input.subject.mode === "exam" ? "MODALITÀ ESAME: pretendi le definizioni e le condizioni che il docente considera fondamentali; casi limite e dettagli contano solo se sono il cuore dell'argomento." : "MODALITÀ CONOSCENZA: conta soprattutto la comprensione del perché e dei collegamenti."}
- "score" 0-100: 90+ = ha capito tutto l'essenziale, anche se tralascia dettagli; 70-89 = essenziale capito, con un punto importante debole;
  50-69 = capito a metà, manca o è sbagliato un concetto essenziale; <50 = non ha capito l'idea centrale;
- "strengths": 1-3 cose fatte bene, concrete;
- "followUp": UNA domanda di verifica sul concetto essenziale più debole, che si risponda in 2-4 frasi ragionando (non a memoria),
  con "expected" = la risposta di riferimento.

Schema JSON richiesto:
{
  "score": 75,
  "summary": "giudizio complessivo in 2-3 frasi",
  "concepts": [ { "concept": "nome del concetto", "status": "ok|partial|missing|wrong", "comment": "string" } ],
  "misconceptions": [ { "quote": "frase esatta dello studente", "correction": "versione corretta e perché" } ],
  "strengths": ["string"],
  "followUp": { "question": "string", "expected": "string" }
}`;
}
