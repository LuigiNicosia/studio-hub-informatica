# Studio Hub · Informatica

Centro personale di studio per l'Informatica: piani di studio generati dall'AI (modalità **Esame** o **Conoscenza**),
lezioni teoriche con **diagrammi**, esercitazioni in un **mini-IDE** con correzione mirata ed **esamini** di fine blocco.
Funziona con un **LLM locale gratuito** (LM Studio / llama-server / Ollama), con Anthropic in via opzionale, oppure
completamente **offline** sui contenuti già salvati.

## Avvio rapido

Requisiti: **Node.js 20+** (testato con 22).

```bash
npm install
npm run dev          # http://localhost:3000
```

Per la versione ottimizzata: `npm run build && npm start`.

**Su Windows, con un doppio clic:** apri `avvia.bat`. Installa le dipendenze se mancano, avvia il sito e apre il
browser; se il sito è già acceso apre solo il browser. Per fermarlo chiudi la finestra del terminale. Puoi creare un
collegamento sul Desktop a `avvia.bat` (tasto destro → *Invia a* → *Desktop*).

`avvia.bat` usa la versione ottimizzata: le pagine si aprono subito perché i link vengono precaricati. La prima volta,
e ogni volta che il codice cambia, prepara la build (circa un minuto). Per lo sviluppo, con ricarica a caldo, usa
`avvia.bat dev`.

La barra laterale si chiude e si riapre con il pulsante in alto o con **Ctrl+\\**; da chiusa resta una colonna di icone.

Nelle lezioni, spiegazione e illustrazioni (o consegna ed editor, o testo e appunti in *Spiegalo tu*) sono separate da un
divisore: trascinalo per dare più spazio a una delle due parti, doppio clic per tornare alla divisione iniziale. Passandoci
sopra compaiono i pulsanti « » per mettere una parte a tutto schermo; la striscia laterale la riapre. Le proporzioni
vengono ricordate.

### Motore AI (opzionale ma consigliato)

1. **LM Studio**: scarica un modello instruct (es. *Qwen2.5-Coder 7B/14B Instruct*, *Llama 3.1 8B Instruct*),
   apri la scheda *Developer* e avvia il server (porta `1234`). È il default dell'app: non serve configurare nulla.
2. **llama.cpp**: `llama-server -m modello.gguf --port 8080 -c 16384` e nelle Impostazioni metti `http://localhost:8080/v1`.
3. **Ollama**: `ollama run qwen2.5-coder:7b` e usa `http://localhost:11434/v1`.
4. **Claude con il tuo abbonamento Pro/Max** (nessuna API key): con Claude Code installato, esegui una volta `claude` e poi
   `/login` con il tuo account; nelle Impostazioni scegli **Claude (abbonamento)** e il modello (Sonnet consigliato).
   L'app esegue `claude -p` in background, senza strumenti e fuori dalla cartella del progetto; le richieste consumano la
   quota del tuo piano. Se `claude` non è nel PATH indica il percorso completo (o `CLAUDE_CODE_PATH` in `.env.local`).
5. **Anthropic API** (opzionale, a consumo): scegli il provider nelle Impostazioni e inserisci la chiave, oppure copia `.env.example` in
   `.env.local` e imposta `ANTHROPIC_API_KEY`.

In fondo alla sidebar (e nelle Impostazioni) scegli il **tema**: scuro, chiaro o come il sistema operativo.

Il pallino in basso nella sidebar mostra lo stato del motore AI; viene ricontrollato ogni 30 secondi.
Senza AI puoi comunque sfogliare materie e lezioni, vedere i diagrammi salvati, usare l'editor e svolgere gli esamini
già generati (scelta multipla e output di codice si correggono in automatico, le risposte aperte con una stima offline).

## Strumenti di studio

- **Calendario verso l'esame** (`/subject/<id>/calendar`): imposti la data e il lavoro rimasto (lezioni pesate per
  priorità, esamini, simulazione) viene distribuito sui giorni che mancano, partendo da oggi. La vigilia è riservata al
  ripasso generale, la simulazione cade qualche giorno prima, i giorni liberi vanno alle flashcard. Il piano si
  ricalcola ogni giorno: se resti indietro o vai avanti si adatta. Il piano di oggi ("Oggi fai questo") si fissa alla
  prima apertura della giornata, così vedi i task spuntarsi. Giorni di riposo configurabili nelle Impostazioni.
- **Simulazione d'esame** (`/subject/<id>/exam`): prova completa a tempo nello stile del professore (dagli esami
  passati caricati), oppure composta offline dagli esamini già generati. Il conto alla rovescia sopravvive al refresh,
  le risposte si salvano mentre scrivi e allo scadere la prova viene consegnata da sola. Voto in trentesimi (≥ 18 superato).
- **Flashcard con ripasso a intervalli** (SM-2, come Anki): schede dalle lezioni (con l'AI o "a completamento" dai punti
  chiave, offline), manuali, e create **automaticamente dagli errori** negli esamini e nelle simulazioni. Con la data
  d'esame impostata nessuna scheda viene rimandata oltre la vigilia. *Ripasso di oggi* raccoglie le schede di tutte le materie.
- **Timer di studio**:
  - *lezioni teoriche* → **pomodoro** a durata fissa (default 25/5, pausa lunga di 15 ogni 4), dal pulsante in basso a destra;
  - *lezioni pratiche* → il timer parte da solo quando apri l'esercitazione e, quando segni la lezione come completata,
    **impone una pausa calcolata**: 1 minuto ogni 5 di lavoro concentrato (metodo Flowtime, minimo 5), più minuti per
    lezioni ad alta priorità, molti tentativi di correzione e molte ore di studio già fatte nella giornata (massimo 30).
  - Durante la pausa lo schermo è bloccato da un overlay con il conto alla rovescia (saltabile solo se lo abiliti nelle
    Impostazioni). I minuti studiati si registrano per materia e giorno.
- **Sicurezza prima di rispondere**: in esamini e simulazioni indichi per ogni domanda quanto sei sicuro (tiro a indovinare,
  credo, sicuro); senza non si consegna. Nei risultati vedi la *calibrazione* (quante risposte "sicure" erano giuste) e gli
  errori **Pensavi di saperlo**, le cui flashcard tornano più spesso. Se il tempo della simulazione scade, le domande non
  raggiunte valgono 0 e non entrano nella calibrazione.
- **Domande sul ragionamento**: ogni domanda nuova allena un'abilità (definizione, perché, confronto, applicazione, trova
  l'errore) ed è collegata alla sua lezione, con il link negli errori. Il punteggio è diviso per abilità e *Rigenera*
  crea varianti nuove invece di ripetere le stesse domande.
- **"Perché esiste questo concetto"**: le lezioni teoriche nuove partono dal problema che il concetto risolve.
- **Sono bloccato**: nelle esercitazioni tre livelli di indizio, dalla domanda guida allo pseudocodice, mai la soluzione.
  Serve l'AI per gli indizi nuovi; quelli ricevuti restano salvati. Il loro numero compare nella correzione.
- **Piano unico** (`/plan`): un solo calendario per tutte le materie con una data d'esame. La vigilia di ogni esame è
  riservata al suo ripasso. Un limite di minuti al giorno è facoltativo (Impostazioni, vuoto = nessun limite); se il lavoro
  non ci sta, il piano lo segnala. Spunta **verde** = studiato, **blu** = esamino o simulazione superati.
- **Programma ed extra** (solo modalità Esame): ogni lezione è del programma o **Extra**. Le extra restano consultabili, ma
  non contano in calendari, esamini, simulazione e avanzamento. Si cambia dalla pagina della lezione. Gli approfondimenti
  dentro una lezione stanno nel riquadro **Oltre il programma**, chiuso finché non lo apri.

`npm test` verifica i calcoli di calendario, piano unico, calibrazione e lezioni extra.

## Spiegalo tu (richiamo attivo)

In ogni lezione il pulsante **Spiegalo tu** nasconde la lezione e apre un foglio bianco: scrivi con parole tue ciò che
hai capito. Se ti blocchi puoi **sbirciare gli appunti** (le volte e il tempo vengono contati, così vedi se diventi
autonomo). L'AI confronta il testo con la lezione e valuta la **logica**, non la forma: concetti capiti / in parte /
mancanti / sbagliati, le frasi sbagliate citate con la correzione, cosa hai fatto bene e una **domanda di verifica** sul
punto più debole. Gli errori diventano flashcard e lo storico dei tentativi mostra i progressi. Senza AI c'è una stima
della copertura dei punti chiave.


#### Riassunto a parole mie

Mentre scrivi in *Spiegalo tu* il testo si salva da solo nei dati dell'app (mezzo secondo dopo che smetti di digitare),
quindi lo ritrovi anche chiudendo la pagina. Quando la revisione dell'AI dà almeno **70%**, quel testo diventa la voce
della lezione nella pagina **Riassunto a parole mie**: un unico documento diviso per materia → blocco → lezione, dove il
titolo è l'argomento e il testo è il tuo. Se riscrivi la lezione e la superi di nuovo vale l'ultima versione. Da lì puoi
copiarlo, scaricarlo in Markdown o stamparlo in PDF; in più il file `data/riassunto-a-parole-mie.md` si aggiorna da solo a
ogni salvataggio (la stima offline non conta: serve la revisione dell'AI).
## Ripasso linguaggi

Per tornare padrone di un linguaggio già studiato (`/languages`). I linguaggi compaiono da soli man mano che li usi
nelle lezioni pratiche (se ne può aggiungere anche uno studiato altrove).

1. **Test di partenza**: due domande veloci per argomento (output di snippet, scelta multipla, sintassi), generate
   sulle lezioni che hai fatto. Il punteggio di ogni argomento diventa la sua *padronanza*; senza AI c'è
   un'autovalutazione da un minuto.
2. **Prima il più debole**: gli argomenti sono ordinati per padronanza. Per ognuno una **scheda lampo** da 5 minuti
   (sintassi essenziale, idiomi, trappole, cosa ricordare).
3. **Esercizi lampo a tempo**: *scrivi* il codice, *cosa stampa?*, *trova il bug*, con un tempo obiettivo. Il livello
   (base → intermedio → avanzato) sale con la padronanza; la padronanza sale se rispondi giusto **e** nei tempi.
   Il codice è corretto dallo stesso revisore delle lezioni pratiche (righe evidenziate nell'editor); senza AI si
   ripetono gli esercizi già generati, con autocorrezione sulla soluzione.
4. **Flashcard**: gli errori diventano schede automaticamente, e se ne possono creare dalle schede lampo; finiscono
   nel *Ripasso di oggi* insieme a quelle delle materie.
5. La sessione è pratica: parte il cronometro e, dopo almeno 10 minuti, a fine sessione scatta la pausa calcolata
   (più lunga se molti esercizi non sono riusciti).

Al primo avvio trovi due **materie demo** complete (ASD in modalità Esame, Reti in modalità Conoscenza) per provare tutto subito.

## Architettura

```
Browser (React client components)                     Server Next.js (Route Handlers)
┌──────────────────────────────────────┐              ┌──────────────────────────────────┐
│ Sidebar · Dashboard · Nuova materia  │  /api/db     │ lib/server/db.ts                 │
│ Lezione teoria (Markdown + Mermaid)  │◄────────────►│  data/db.json (scrittura atomica │
│ Lezione codice (CodeMirror + review) │              │  + backup)                       │
│ Esamino · Impostazioni               │  /api/ai     │ lib/server/llm.ts  (adapter)     │
│                                      │─────────────►│  ├─ local: /v1/chat/completions  │
│                                      │              │  ├─ claude-code: `claude -p`     │
│ lib/store.ts   (Zustand, autosave)   │  /api/ai/    │  ├─ anthropic: /v1/messages      │
│ lib/ai/client.ts (task AI di alto    │   status     │  └─ off: errore "disabled"       │
│   livello + validazione zod)         │  /api/extract│ PDF/immagini → slide (+ OCR)     │
└──────────────────────────────────────┘              └──────────────────────────────────┘
```

- **Persistenza**: lo stato (materie, materiali, lezioni, codice, correzioni, tentativi, impostazioni) vive in uno
  store Zustand e viene salvato con debounce in `data/db.json` tramite `/api/db`.
- **Adapter AI** (`src/lib/server/llm.ts`): un'unica funzione `chat()` con quattro provider: server locale, Claude via abbonamento
  (`claudeCode.ts`, che pilota la CLI di Claude Code), Anthropic API e disattivato. Le chiamate passano dal server
  per evitare problemi CORS con i server locali e per leggere le chiavi da `.env.local`.
- **Output strutturato robusto** (`src/lib/ai/json.ts`, `schemas.ts`): i modelli locali spesso producono JSON "sporco".
  Il parser estrae il JSON (blocchi ```json, testo extra, `<think>`, virgole finali, a capo nelle stringhe), gli schemi
  zod normalizzano i valori anomali e, se serve, viene fatta una richiesta automatica di "riparazione".
- **Lettura delle slide con OCR** (`src/lib/server/pdf.ts`): ogni PDF viene letto slide per slide. Il testo del PDF
  si usa sempre; le slide con poco testo o coperte da immagini (scansioni, schemi incollati come figura) vengono rese
  come immagine e lette con **tesseract.js** (italiano + inglese, tutto in locale), aggiungendo solo le righe nuove.
  Si possono caricare anche foto/screenshot di appunti. L'OCR si sceglie al caricamento: automatico, su tutte le slide
  o disattivato. Al primo uso vengono scaricati una volta i dati delle lingue (serve internet), poi restano in
  `data/.ocr-cache`.
- **Ogni slide arriva all'AI**: il testo è diviso in blocchi `[Slide N]`. Se i materiali superano il budget di un
  prompt, l'AI li legge a gruppi di slide e ne fa una sintesi "Slide N: …" (salvata sul materiale); il piano viene
  costruito su queste sintesi, così nessuna slide viene scartata.
- **Contesto dai materiali** (`src/lib/retrieval.ts`): pezzi composti da slide intere + punteggio per parole chiave,
  con un peso maggiore per esami passati e programma; il budget di caratteri si regola nelle Impostazioni.
- **Prompt** (`src/lib/ai/prompts.ts`): stile diverso per modalità Esame (conciso, rigoroso, focalizzato sulle priorità)
  e Conoscenza (progressivo); regole Mermaid pensate per modelli piccoli.
- **Mini-IDE** (`src/components/CodeEditor.tsx`): CodeMirror 6 con evidenziazione per severità delle righe/funzioni
  indicate dalla correzione e commento inline cliccabile; gli indizi si aprono su richiesta, la soluzione solo se la chiedi.
- **Avanzamento** (`src/lib/progress.ts`): ogni lezione completata vale 1, ogni esamino superato vale 2
  (soglia 60%).

## Struttura

```
src/
  app/
    page.tsx                          Dashboard avanzamento
    new/page.tsx                      Creazione materia (upload, modalità, piano AI o manuale)
    settings/page.tsx                 Provider AI, timer e calendario, backup/import
    review/page.tsx                   Ripasso flashcard di tutte le materie e dei linguaggi
    languages/                        Ripasso linguaggi: percorsi, test di partenza, esercizi a tempo
    subject/[id]/page.tsx             Panoramica materia, priorità, blocchi
    subject/[id]/lesson/[lessonId]/   Lezione: teoria (diagrammi) o programmazione (split view)
    subject/[id]/quiz/[blockId]/      Esamino di fine blocco + storico
    subject/[id]/calendar/            Calendario verso l'esame
    subject/[id]/exam/                Simulazione d'esame a tempo
    subject/[id]/flashcards/          Flashcard: ripasso, creazione, elenco
    api/{db,ai,ai/status,extract}/    Route handler server
  components/                         Sidebar, CodingView, TheoryView, StudyTimer, TodayPlan, FlashcardSession, …
  lib/
    types.ts  store.ts  progress.ts  retrieval.ts  seed.ts  utils.ts
    schedule.ts (calendario)  srs.ts (flashcard)  pomodoro.ts (timer)  languages.ts (ripasso linguaggi)  dates.ts
    ai/{client,prompts,schemas,json}.ts
    server/{llm,db}.ts
data/db.json                          creato al primo avvio (escluso da git)
```

## Scorciatoie

- `Ctrl+Invio` — invia il codice in correzione
- `Ctrl+B` — mostra/nascondi la lezione nella vista programmazione
- Esercizi lampo: `Ctrl+Invio` verifica / passa al successivo
- Flashcard: `Spazio` gira la scheda, `1`-`4` = Di nuovo / Difficile / Bene / Facile

## Note

- La API key Anthropic inserita dall'interfaccia è salvata in chiaro in `data/db.json` sul tuo PC (non viene inclusa
  negli export). Se preferisci, usa `.env.local`.
- L'OCR legge bene il testo stampato di slide e scansioni; le etichette piccole dentro schemi e diagrammi e la scrittura
  a mano possono non essere riconosciute.
