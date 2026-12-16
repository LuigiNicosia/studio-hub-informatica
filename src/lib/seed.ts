import { addDays, todayStr } from "./dates";
import type { Subject } from "./types";

// Contenuti precaricati: permettono di usare l'app (lezioni, diagrammi, mini-IDE,
// esamini) anche senza alcun motore AI attivo. ID statici e deterministici.

const T = "2026-01-01T00:00:00.000Z";

export function seedSubjects(): Subject[] {
  return [
    {
      id: "demo_asd",
      name: "Algoritmi e Strutture Dati (demo)",
      description: "Materia dimostrativa in modalità Esame: complessità, ricerca, strutture dati di base.",
      mode: "exam",
      // date relative a oggi: il calendario e il piano unico si provano subito
      examDate: addDays(todayStr(), 7),
      materials: [],
      createdAt: T,
      analysis: {
        summary:
          "Negli esami tipici di ASD ricorrono: analisi della complessità (notazioni O/Θ/Ω, ricorrenze), algoritmi di ricerca e ordinamento, strutture dati lineari e alberi binari di ricerca.",
        priorities: [
          { topic: "Notazione asintotica e ricorrenze", weight: "high", reason: "Presente in quasi ogni prova scritta." },
          { topic: "Ricerca binaria e invarianti", weight: "high", reason: "Esercizio di programmazione ricorrente." },
          { topic: "Alberi binari di ricerca", weight: "medium", reason: "Domande di teoria e simulazione di inserimenti." },
          { topic: "Stack e code", weight: "low", reason: "Prerequisito, raramente domanda a sé." },
        ],
      },
      blocks: [
        {
          id: "demo_asd_b1",
          title: "Complessità e ricerca",
          description: "Come si misura il costo di un algoritmo e il primo algoritmo logaritmico.",
          // Tentativo di esempio: mostra subito "Pensavi di saperlo" e la calibrazione
          attempts: [
            {
              id: "demo_att1",
              date: T,
              answers: { demo_q1: "1", demo_q2: "L'array deve essere ordinato", demo_q3: "4 3", demo_q4: "", demo_q5: "1" },
              confidence: { demo_q1: 3, demo_q2: 3, demo_q3: 3, demo_q4: 3, demo_q5: 3 },
              results: [
                { questionId: "demo_q1", score: 1, correct: true, feedback: "Corretto.", gradedBy: "auto" },
                { questionId: "demo_q2", score: 1, correct: true, feedback: "Esatto: senza ordinamento non si può scartare metà array.", gradedBy: "ai" },
                { questionId: "demo_q3", score: 0, correct: false, feedback: "I passi sono 2, non 3: mid vale prima 2 e poi 4.", gradedBy: "ai" },
                { questionId: "demo_q4", score: 0, correct: false, feedback: "Nessuna risposta.", gradedBy: "auto" },
                { questionId: "demo_q5", score: 0, correct: false, feedback: 'Risposta corretta: "circa 20". ⌈log₂(10⁶)⌉ ≈ 20.', gradedBy: "auto" },
              ],
              score: 29,
              passed: false,
            },
          ],
          lessons: [
            {
              id: "demo_asd_l1",
              title: "Notazione asintotica O, Θ, Ω",
              summary: "Definizioni formali, gerarchia delle funzioni di crescita e come confrontarle.",
              kind: "theory",
              priority: "high",
              status: "todo",
              content: {
                generatedAt: T,
                markdown: `## Perché esiste
Misurare un algoritmo in secondi non permette di confrontarlo con un altro: il tempo cambia con il computer, il linguaggio e i dati. Serviva un modo per dire "questo algoritmo è migliore" che valesse ovunque. L'idea, presa dalla matematica di fine Ottocento e portata nell'informatica da Knuth, è guardare solo come cresce il costo quando l'input diventa grande. Così un algoritmo O(n log n) batte uno O(n²) su input abbastanza grandi, qualunque sia la macchina.

## Cosa misura la notazione asintotica
Misuriamo il **tasso di crescita** del costo T(n) al crescere dell'input, ignorando costanti e termini di ordine inferiore.

## Definizioni
| Notazione | Significato | Definizione |
|---|---|---|
| **O(g)** | limite superiore | ∃ c>0, n₀ : T(n) ≤ c·g(n) ∀ n ≥ n₀ |
| **Ω(g)** | limite inferiore | ∃ c>0, n₀ : T(n) ≥ c·g(n) ∀ n ≥ n₀ |
| **Θ(g)** | limite stretto | T ∈ O(g) **e** T ∈ Ω(g) |

## Esempio svolto
T(n) = 3n² + 10n + 7. Per n ≥ 1: 3n² + 10n + 7 ≤ 3n² + 10n² + 7n² = 20n² ⇒ **T(n) ∈ O(n²)** con c = 20, n₀ = 1.
Inoltre T(n) ≥ 3n² ⇒ Ω(n²), quindi **Θ(n²)**.

## Errori tipici all'esame
- Confondere O (limite superiore) con "caso peggiore": sono concetti indipendenti.
- Dimenticare di esibire **c** e **n₀** nelle dimostrazioni.`,
                keyPoints: [
                  "O = limite superiore, Ω = inferiore, Θ = entrambi",
                  "Costanti e termini di ordine inferiore si ignorano",
                  "Gerarchia: 1 < log n < n < n log n < n² < 2ⁿ < n!",
                  "Per dimostrare O(g) bisogna esibire c e n₀",
                ],
                beyond: `Esistono anche le versioni "strette": **o(g)** dice che T cresce *strettamente meno* di g, **ω(g)** che cresce *strettamente di più*. In termini di limiti, T ∈ o(g) se T(n)/g(n) → 0.

Nella pratica contano anche le costanti nascoste: per n piccoli un algoritmo O(n²) semplice può battere uno O(n log n). Per questo molte librerie ordinano i pezzi piccoli con l'insertion sort.`,
                diagrams: [
                  {
                    id: "demo_dg1",
                    title: "Gerarchia delle funzioni di crescita",
                    variant: "standard",
                    createdAt: T,
                    caption: "Ogni freccia porta a una classe che cresce strettamente più velocemente. Gli algoritmi pratici stanno a sinistra di n².",
                    mermaid: `flowchart LR
  A["O(1) costante"] --> B["O(log n) logaritmica"]
  B --> C["O(n) lineare"]
  C --> D["O(n log n) quasi lineare"]
  D --> E["O(n²) quadratica"]
  E --> F["O(2ⁿ) esponenziale"]
  F --> G["O(n!) fattoriale"]
  subgraph TR["Trattabili"]
    A
    B
    C
    D
    E
  end`,
                  },
                  {
                    id: "demo_dg2",
                    title: "Relazione tra O, Θ e Ω",
                    variant: "standard",
                    createdAt: T,
                    caption: "Θ(g) è esattamente l'intersezione tra O(g) e Ω(g).",
                    mermaid: `flowchart TD
  T["T(n)"] --> Q1{"T(n) ≤ c·g(n) da n₀ in poi?"}
  T --> Q2{"T(n) ≥ c·g(n) da n₀ in poi?"}
  Q1 -->|"sì"| O["T ∈ O(g)"]
  Q2 -->|"sì"| W["T ∈ Ω(g)"]
  O --> TH["T ∈ Θ(g)"]
  W --> TH`,
                  },
                ],
              },
            },
            {
              id: "demo_asd_l2",
              title: "Ricerca binaria (esercitazione)",
              summary: "Implementare la ricerca binaria iterativa su un array ordinato, mantenendo l'invariante.",
              kind: "coding",
              priority: "high",
              status: "todo",
              // Un aiuto già chiesto: mostra l'elenco degli indizi anche con l'AI spenta
              code: {
                language: "python",
                code: "",
                reviews: [],
                hintsUsed: 1,
                hints: ["Se a[mid] è più piccolo di x, in quale metà della lista può ancora trovarsi x, e quale dei due estremi devi spostare?"],
              },
              content: {
                generatedAt: T,
                markdown: `## Idea
Su un array **ordinato** confrontiamo il target con l'elemento centrale e scartiamo metà dello spazio di ricerca a ogni passo ⇒ **O(log n)**.

## Invariante
Se il target è presente, si trova sempre nell'intervallo \`[lo, hi]\`.
Il ciclo termina quando l'intervallo è vuoto (\`lo > hi\`).

## Esempio commentato (ricerca lineare, da migliorare)
\`\`\`python
def linear_search(a, x):
    for i, v in enumerate(a):   # O(n): esamina tutti gli elementi
        if v == x:
            return i
    return -1
\`\`\``,
                keyPoints: [
                  "Precondizione: array ordinato",
                  "Invariante: il target, se c'è, sta in [lo, hi]",
                  "mid = (lo + hi) // 2; aggiorna lo = mid + 1 oppure hi = mid - 1",
                  "Costo O(log n) confronti",
                ],
                diagrams: [
                  {
                    id: "demo_dg3",
                    title: "Flusso della ricerca binaria",
                    variant: "standard",
                    createdAt: T,
                    caption: "A ogni iterazione l'intervallo [lo, hi] si dimezza finché si trova il target o l'intervallo è vuoto.",
                    mermaid: `flowchart TD
  S["lo = 0, hi = n-1"] --> C{"lo ≤ hi ?"}
  C -->|"no"| NF["return -1"]
  C -->|"sì"| M["mid = (lo+hi) // 2"]
  M --> E{"a[mid] == x ?"}
  E -->|"sì"| F["return mid"]
  E -->|"no"| L{"a[mid] < x ?"}
  L -->|"sì"| R["lo = mid + 1"]
  L -->|"no"| H["hi = mid - 1"]
  R --> C
  H --> C`,
                  },
                ],
                exercise: {
                  language: "python",
                  prompt: `Implementa \`binary_search(a, x)\` che restituisce l'**indice** di \`x\` nella lista ordinata \`a\`, oppure \`-1\` se non presente.

Vincoli:
- versione **iterativa**, complessità **O(log n)**;
- non usare \`in\`, \`index()\` né il modulo \`bisect\`.`,
                  examples: `binary_search([1, 3, 5, 7, 9], 7)  -> 3
binary_search([1, 3, 5, 7, 9], 4)  -> -1
binary_search([], 1)               -> -1`,
                  starterCode: `def binary_search(a, x):
    lo, hi = 0, len(a) - 1
    # TODO: ciclo che mantiene l'invariante "x, se presente, è in a[lo..hi]"
    return -1


print(binary_search([1, 3, 5, 7, 9], 7))  # atteso 3
`,
                  referenceSolution: `def binary_search(a, x):
    lo, hi = 0, len(a) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        if a[mid] == x:
            return mid
        if a[mid] < x:
            lo = mid + 1   # x può stare solo a destra
        else:
            hi = mid - 1   # x può stare solo a sinistra
    return -1
`,
                },
              },
            },
          ],
          quiz: {
            passThreshold: 0.6,
            generatedAt: T,
            questions: [
              {
                id: "demo_q1",
                skill: "reasoning",
                lessonId: "demo_asd_l1",
                type: "multiple",
                prompt: "Quale affermazione è corretta per T(n) = 5n log n + 100n?",
                options: ["T(n) ∈ Θ(n)", "T(n) ∈ Θ(n log n)", "T(n) ∈ Θ(n²)", "T(n) ∈ Θ(log n)"],
                correctIndex: 1,
                expected: "T(n) ∈ Θ(n log n)",
                explanation: "Il termine dominante è n log n; 100n è di ordine inferiore.",
                points: 1,
              },
              {
                id: "demo_q2",
                skill: "recall",
                lessonId: "demo_asd_l2",
                type: "short",
                prompt: "Qual è la precondizione indispensabile per applicare la ricerca binaria?",
                expected: "L'array deve essere ordinato",
                explanation: "Senza ordinamento il confronto con l'elemento centrale non permette di scartare metà array.",
                points: 1,
              },
              {
                id: "demo_q3",
                skill: "transfer",
                lessonId: "demo_asd_l2",
                type: "code-output",
                prompt: "Cosa stampa questo codice?",
                code: `a = [2, 4, 6, 8, 10, 12]
lo, hi, steps = 0, len(a) - 1, 0
while lo <= hi:
    steps += 1
    mid = (lo + hi) // 2
    if a[mid] == 10: break
    if a[mid] < 10: lo = mid + 1
    else: hi = mid - 1
print(mid, steps)`,
                expected: "4 2",
                explanation: "Passo 1: mid=2 (6<10, lo=3). Passo 2: mid=4 (a[4]=10) ⇒ stampa '4 2'.",
                points: 2,
              },
              {
                id: "demo_q4",
                skill: "reasoning",
                lessonId: "demo_asd_l1",
                type: "open",
                prompt: "Dimostra che 3n² + 10n + 7 ∈ O(n²) esibendo le costanti c e n₀.",
                expected:
                  "Per n ≥ 1 vale 10n ≤ 10n² e 7 ≤ 7n², quindi 3n² + 10n + 7 ≤ 20n². Basta scegliere c = 20 e n₀ = 1: la disuguaglianza T(n) ≤ c·n² vale per ogni n ≥ n₀.",
                explanation: "Si maggiora ogni termine con un multiplo di n² per n ≥ n₀.",
                points: 2,
              },
              {
                id: "demo_q5",
                skill: "transfer",
                lessonId: "demo_asd_l2",
                type: "multiple",
                prompt: "Quanti confronti esegue al più la ricerca binaria su un array di 1.000.000 di elementi?",
                options: ["circa 20", "circa 1000", "circa 500.000", "circa 1.000.000"],
                correctIndex: 0,
                expected: "circa 20",
                explanation: "⌈log₂(10⁶)⌉ ≈ 20.",
                points: 1,
              },
            ],
          },
        },
        {
          id: "demo_asd_b2",
          title: "Strutture dati fondamentali",
          description: "Strutture lineari e alberi binari di ricerca.",
          attempts: [],
          lessons: [
            {
              id: "demo_asd_l3",
              title: "Stack e code",
              summary: "Politiche LIFO e FIFO, operazioni e costi, implementazioni con array e liste.",
              kind: "theory",
              priority: "low",
              status: "todo",
              content: {
                generatedAt: T,
                markdown: `## Perché esiste
Molti problemi non hanno bisogno di accedere a qualsiasi elemento: conta solo in che ordine gli elementi escono. Una funzione che ne chiama un'altra deve riprendere da dove si era interrotta per ultima; una stampante deve servire per primo chi è arrivato per primo. Stack e code fissano questa regola nella struttura stessa. Rinunciando all'accesso libero si ottengono operazioni in tempo costante e si evitano errori di ordine.

## Stack (pila) — LIFO
L'ultimo elemento inserito è il primo a uscire. Operazioni: \`push\`, \`pop\`, \`top\`, tutte **O(1)**.
Usi: chiamate di funzione (call stack), valutazione di espressioni, backtracking, DFS.

## Coda (queue) — FIFO
Il primo inserito è il primo a uscire. Operazioni: \`enqueue\`, \`dequeue\`, \`front\`, tutte **O(1)** con array circolare o lista con puntatore alla coda.
Usi: scheduling, buffer, BFS.

## Implementazioni
| | Array (circolare) | Lista concatenata |
|---|---|---|
| Memoria | contigua, può servire resize | un nodo per elemento |
| push/enqueue | O(1) ammortizzato | O(1) |`,
                keyPoints: ["Stack = LIFO, Coda = FIFO", "Tutte le operazioni base sono O(1)", "Stack ↔ DFS, Coda ↔ BFS"],
                diagrams: [
                  {
                    id: "demo_dg4",
                    title: "LIFO vs FIFO",
                    variant: "standard",
                    createdAt: T,
                    caption: "Nello stack si inserisce e si estrae dallo stesso lato; nella coda da lati opposti.",
                    mermaid: `flowchart LR
  subgraph ST["Stack LIFO"]
    P["push(x)"] --> TOP["cima: x"]
    TOP --> POP["pop() restituisce x"]
  end
  subgraph QU["Coda FIFO"]
    EN["enqueue(x) in fondo"] --> Q["a, b, c, x"]
    Q --> DE["dequeue() restituisce a"]
  end`,
                  },
                ],
              },
            },
            {
              id: "demo_asd_l4",
              title: "Alberi binari di ricerca (BST)",
              summary: "Proprietà BST, ricerca, inserimento, cancellazione e costo in funzione dell'altezza.",
              kind: "theory",
              priority: "medium",
              status: "todo",
              content: {
                generatedAt: T,
                markdown: `## Perché esiste
In un array ordinato si cerca in fretta, ma inserire un elemento costringe a spostarne molti. In una lista concatenata inserire è facile, ma per cercare bisogna scorrerla tutta. L'albero binario di ricerca nasce per avere entrambe le cose: conserva l'idea della ricerca binaria, cioè scartare una parte dei dati a ogni confronto, dentro una struttura di nodi collegati che si modifica senza spostare nulla.

## Proprietà BST
Per ogni nodo v: tutte le chiavi nel sottoalbero **sinistro** sono < v.key, tutte quelle nel **destro** sono > v.key.

## Operazioni
- **Ricerca / inserimento**: si scende confrontando con la chiave del nodo ⇒ **O(h)**.
- **Cancellazione**: 0 figli → si rimuove; 1 figlio → si "bypassa"; 2 figli → si sostituisce con il **successore** (minimo del sottoalbero destro).
- **Visita in-order** restituisce le chiavi in ordine crescente.

## Costo
h = O(log n) se bilanciato, ma **h = O(n)** nel caso peggiore (inserimenti già ordinati ⇒ albero degenere).`,
                keyPoints: ["sinistra < nodo < destra", "Operazioni O(h)", "In-order = chiavi ordinate", "Caso peggiore degenere: O(n)"],
                diagrams: [
                  {
                    id: "demo_dg5",
                    title: "BST dopo gli inserimenti 50, 30, 70, 20, 40, 60, 80",
                    variant: "standard",
                    createdAt: T,
                    caption: "Ogni chiave a sinistra è minore del padre, ogni chiave a destra è maggiore. Altezza 2 con 7 nodi: albero bilanciato.",
                    mermaid: `flowchart TD
  N50["50"] -->|"sx"| N30["30"]
  N50 -->|"dx"| N70["70"]
  N30 -->|"sx"| N20["20"]
  N30 -->|"dx"| N40["40"]
  N70 -->|"sx"| N60["60"]
  N70 -->|"dx"| N80["80"]`,
                  },
                ],
              },
            },
            {
              id: "demo_asd_l5",
              title: "Alberi AVL: tenere il BST bilanciato",
              summary: "Approfondimento: fattore di bilanciamento e rotazioni per garantire altezza logaritmica.",
              kind: "theory",
              priority: "low",
              scope: "extra",
              status: "todo",
              content: {
                generatedAt: T,
                markdown: `## Perché esiste
Un BST è veloce solo se resta basso, ma basta inserire le chiavi già ordinate per trasformarlo in una lista. Nel 1962 Adelson-Velskij e Landis proposero di controllare l'altezza a ogni modifica e di correggere subito gli sbilanciamenti. Nacque così il primo albero che si bilancia da solo.

## L'idea
In ogni nodo le altezze dei due sottoalberi differiscono **al più di 1**. Se un inserimento rompe la regola, una **rotazione** locale, in tempo O(1), la ripristina.

## Costo
L'altezza resta O(log n), quindi ricerca, inserimento e cancellazione costano **O(log n)** anche nel caso peggiore.`,
                keyPoints: ["Differenza di altezza al più 1 in ogni nodo", "Le rotazioni ripristinano il bilanciamento in O(1)", "Altezza sempre O(log n)"],
                diagrams: [
                  {
                    id: "demo_dg8",
                    title: "Rotazione a sinistra",
                    variant: "standard",
                    createdAt: T,
                    caption: "Dopo aver inserito 10, 20 e 30 l'albero pende a destra: la rotazione porta 20 alla radice.",
                    mermaid: `flowchart LR
  subgraph PRIMA["Prima"]
    A10["10"] -->|"dx"| A20["20"]
    A20 -->|"dx"| A30["30"]
  end
  subgraph DOPO["Dopo"]
    B20["20"] -->|"sx"| B10["10"]
    B20 -->|"dx"| B30["30"]
  end
  PRIMA -->|"rotazione"| DOPO`,
                  },
                ],
              },
            },
          ],
          quiz: {
            passThreshold: 0.6,
            generatedAt: T,
            questions: [
              {
                id: "demo_q6",
                skill: "recall",
                lessonId: "demo_asd_l3",
                type: "multiple",
                prompt: "Quale struttura dati si usa naturalmente per una visita in ampiezza (BFS)?",
                options: ["Stack", "Coda", "Heap", "Tabella hash"],
                correctIndex: 1,
                expected: "Coda",
                explanation: "La BFS visita i nodi in ordine di distanza: serve una politica FIFO.",
                points: 1,
              },
              {
                id: "demo_q7",
                skill: "recall",
                lessonId: "demo_asd_l4",
                type: "short",
                prompt: "Che sequenza produce la visita in-order di un BST?",
                expected: "Le chiavi in ordine crescente",
                explanation: "Sinistra < nodo < destra, visitati in quest'ordine.",
                points: 1,
              },
              {
                id: "demo_q8",
                skill: "reasoning",
                lessonId: "demo_asd_l4",
                type: "open",
                prompt: "Perché il costo di ricerca in un BST può diventare lineare? Fai un esempio.",
                expected:
                  "Il costo è O(h), dove h è l'altezza. Se le chiavi vengono inserite già ordinate (es. 1, 2, 3, 4, 5) ogni nodo ha solo il figlio destro: l'albero degenera in una lista con altezza n-1, quindi la ricerca costa O(n).",
                explanation: "Senza bilanciamento l'altezza dipende dall'ordine di inserimento.",
                points: 2,
              },
              {
                id: "demo_q9",
                skill: "transfer",
                lessonId: "demo_asd_l3",
                type: "code-output",
                prompt: "Cosa stampa?",
                code: `s = []
for x in [1, 2, 3]:
    s.append(x)
s.pop()
s.append(4)
print(s.pop(), s.pop())`,
                expected: "4 2",
                explanation: "Dopo i push [1,2,3], pop toglie 3, push 4 ⇒ [1,2,4]; poi pop 4 e pop 2.",
                points: 1,
              },
            ],
          },
        },
      ],
    },
    {
      id: "demo_net",
      name: "Reti: TCP/IP (demo)",
      description: "Materia dimostrativa in modalità Conoscenza: dal modello a livelli al livello di trasporto.",
      mode: "knowledge",
      examDate: addDays(todayStr(), 14),
      materials: [],
      createdAt: T,
      analysis: {
        summary: "Percorso progressivo: prima il modello a livelli, poi il funzionamento di TCP.",
        priorities: [],
      },
      blocks: [
        {
          id: "demo_net_b1",
          title: "Fondamenti dello stack TCP/IP",
          description: "Architettura a livelli e connessioni TCP.",
          attempts: [],
          lessons: [
            {
              id: "demo_net_l1",
              title: "Il modello a livelli TCP/IP",
              summary: "Livelli, incapsulamento e responsabilità di ciascun livello.",
              kind: "theory",
              priority: "high",
              status: "todo",
              content: {
                generatedAt: T,
                markdown: `## Perché esiste
Le prime reti collegavano macchine di produttori diversi, con cavi e protocolli incompatibili. Scrivere un programma che conoscesse ogni tipo di collegamento era impossibile. La soluzione fu dividere il problema in livelli, ognuno con un solo compito e un'interfaccia fissa verso gli altri. Per questo un browser funziona allo stesso modo sul Wi-Fi e via cavo, senza saperne nulla.

## Perché i livelli
Ogni livello offre un **servizio** al livello superiore usando quello inferiore: si può cambiare l'implementazione di un livello senza toccare gli altri.

## I quattro livelli
1. **Applicazione** — HTTP, DNS, SMTP: i dati dell'utente.
2. **Trasporto** — TCP/UDP: comunicazione *processo-processo* (porte).
3. **Rete** — IP: instradamento *host-host* (indirizzi IP).
4. **Collegamento** — Ethernet, Wi-Fi: trasmissione sul singolo link (MAC).

## Incapsulamento
Scendendo, ogni livello aggiunge la propria **intestazione** (header): messaggio → segmento → datagramma → frame.`,
                keyPoints: ["Ogni livello usa il servizio di quello sotto", "Porte = trasporto, IP = rete, MAC = collegamento", "Incapsulamento: header aggiunti scendendo"],
                diagrams: [
                  {
                    id: "demo_dg6",
                    title: "Incapsulamento lungo lo stack",
                    variant: "standard",
                    createdAt: T,
                    caption: "Ogni livello avvolge i dati del livello superiore con il proprio header.",
                    mermaid: `flowchart TD
  A["Applicazione: messaggio HTTP"] --> B["Trasporto: header TCP + messaggio = segmento"]
  B --> C["Rete: header IP + segmento = datagramma"]
  C --> D["Collegamento: header Ethernet + datagramma + trailer = frame"]
  D --> E["Fisico: bit sul mezzo"]`,
                  },
                ],
              },
            },
            {
              id: "demo_net_l2",
              title: "Apertura di una connessione TCP",
              summary: "Three-way handshake, numeri di sequenza e stati della connessione.",
              kind: "theory",
              priority: "high",
              status: "todo",
              content: {
                generatedAt: T,
                markdown: `## Perché esiste
La rete IP può perdere, duplicare o riordinare i pacchetti, e non avvisa nessuno. Per trasmettere dati in modo affidabile, i due lati devono prima accordarsi su un punto di partenza comune per numerare i byte. Devono anche essere certi che l'altro sia attivo e che la richiesta non sia un vecchio pacchetto arrivato in ritardo. L'handshake serve a stabilire questo accordo prima di inviare i dati.

## Three-way handshake
1. Il client invia **SYN** con un numero di sequenza iniziale *x*.
2. Il server risponde **SYN-ACK**: proprio numero iniziale *y* e ack = *x+1*.
3. Il client conferma con **ACK** = *y+1*. La connessione è **ESTABLISHED**.

## Perché tre messaggi
Entrambi i lati devono comunicare **e** veder confermato il proprio numero di sequenza iniziale: con due messaggi il server non saprebbe se il client ha ricevuto il suo.`,
                keyPoints: ["SYN → SYN-ACK → ACK", "ack = numero di sequenza ricevuto + 1", "Entrambi i lati sincronizzano i numeri di sequenza"],
                diagrams: [
                  {
                    id: "demo_dg7",
                    title: "Three-way handshake",
                    variant: "standard",
                    createdAt: T,
                    caption: "Lo scambio sincronizza i numeri di sequenza iniziali di client e server.",
                    mermaid: `sequenceDiagram
  participant C as Client
  participant S as Server
  C->>S: SYN seq=x
  S->>C: SYN-ACK seq=y ack=x+1
  C->>S: ACK ack=y+1
  Note over C,S: Connessione ESTABLISHED`,
                  },
                ],
              },
            },
          ],
          quiz: {
            passThreshold: 0.6,
            generatedAt: T,
            questions: [
              {
                id: "demo_q10",
                skill: "recall",
                lessonId: "demo_net_l1",
                type: "multiple",
                prompt: "A quale livello appartengono i numeri di porta?",
                options: ["Collegamento", "Rete", "Trasporto", "Applicazione"],
                correctIndex: 2,
                expected: "Trasporto",
                explanation: "Le porte identificano i processi: servizio processo-processo del livello di trasporto.",
                points: 1,
              },
              {
                id: "demo_q11",
                skill: "transfer",
                lessonId: "demo_net_l2",
                type: "short",
                prompt: "Se il client invia SYN con seq=100, quale valore di ack contiene il SYN-ACK del server?",
                expected: "101",
                explanation: "ack = numero di sequenza ricevuto + 1.",
                points: 1,
              },
              {
                id: "demo_q12",
                skill: "reasoning",
                lessonId: "demo_net_l2",
                type: "open",
                prompt: "Spiega perché l'handshake TCP richiede tre messaggi e non due.",
                expected:
                  "Entrambi gli host devono comunicare il proprio numero di sequenza iniziale e ricevere conferma che l'altro l'abbia ricevuto. Con due messaggi il server invierebbe il suo numero iniziale senza sapere se il client l'ha ricevuto; il terzo messaggio (ACK) conferma il numero del server e protegge anche da SYN duplicati vecchi.",
                explanation: "Sincronizzazione bidirezionale dei numeri di sequenza.",
                points: 2,
              },
            ],
          },
        },
      ],
    },
  ];
}
