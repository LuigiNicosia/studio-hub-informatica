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

Il pallino in basso nella sidebar mostra lo stato del motore AI; viene ricontrollato ogni 30 secondi.
Senza AI puoi comunque sfogliare materie e lezioni, vedere i diagrammi salvati, usare l'editor e svolgere gli esamini
già generati (scelta multipla e output di codice si correggono in automatico, le risposte aperte con una stima offline).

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
    settings/page.tsx                 Provider AI, test connessione, backup/import
    subject/[id]/page.tsx             Panoramica materia, priorità, blocchi
    subject/[id]/lesson/[lessonId]/   Lezione: teoria (diagrammi) o programmazione (split view)
    subject/[id]/quiz/[blockId]/      Esamino di fine blocco + storico
    api/{db,ai,ai/status,extract}/    Route handler server
  components/                         Sidebar, CodingView, TheoryView, DiagramPanel, CodeEditor, …
  lib/
    types.ts  store.ts  progress.ts  retrieval.ts  seed.ts  utils.ts
    ai/{client,prompts,schemas,json}.ts
    server/{llm,db}.ts
data/db.json                          creato al primo avvio (escluso da git)
```

## Scorciatoie

- `Ctrl+Invio` — invia il codice in correzione
- `Ctrl+B` — mostra/nascondi la lezione nella vista programmazione

## Note

- La API key Anthropic inserita dall'interfaccia è salvata in chiaro in `data/db.json` sul tuo PC (non viene inclusa
  negli export). Se preferisci, usa `.env.local`.
- L'OCR legge bene il testo stampato di slide e scansioni; le etichette piccole dentro schemi e diagrammi e la scrittura
  a mano possono non essere riconosciute.
