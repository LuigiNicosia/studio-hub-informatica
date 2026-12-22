# Architettura

Come è fatto Studio Hub, per chi vuole leggere o modificare il codice. Per l'uso dell'app c'è la [guida](GUIDA.md); per l'installazione il [README](../README.md).

## Indice

- [Schema generale](#schema-generale)
- [Flusso dei dati](#flusso-dei-dati)
- [Adapter AI](#adapter-ai)
- [Dai PDF al piano](#dai-pdf-al-piano)
- [Output strutturato](#output-strutturato)
- [Scelta del contesto](#scelta-del-contesto)
- [Sicurezza](#sicurezza)
- [Scelte di progetto](#scelte-di-progetto)
- [Struttura delle cartelle](#struttura-delle-cartelle)
- [Test](#test)

## Schema generale

È un'app Next.js 16 (App Router) con un solo processo: il browser mostra l'interfaccia, il server sullo stesso PC legge i file, salva i dati e chiama l'AI.

```text
Browser (componenti client)               Server Next.js su 127.0.0.1
┌────────────────────────────┐            ┌──────────────────────────────────────┐
│ app/**, components/**      │            │ proxy.ts + requestGuard.ts           │
│                            │            │   controlla ogni richiesta /api/*    │
│ lib/store.ts               │            ├──────────────────────────────────────┤
│   stato Zustand, autosave ─┼─ /api/db ─►│ server/db.ts ──► data/db.json        │
│                            │            │                  + db.backup.json    │
│ lib/ai/client.ts           │            │                                      │
│   prompt, zod, riparazione─┼─ /api/ai ─►│ server/llm.ts                        │
│                            │            │   ├─ local: /v1/chat/completions     │
│                            │            │   ├─ claude-code: CLI `claude -p`    │
│                            │            │   ├─ anthropic: /v1/messages         │
│                            │            │   └─ off: errore "disabled"          │
│ lib/extractClient.ts ──────┼─ /extract ►│ server/pdf.ts: testo e OCR per slide │
└────────────────────────────┘            └──────────────────────────────────────┘
```

| Rotta | Metodi | Compito |
| --- | --- | --- |
| `/api/db` | GET, PUT, POST | Legge e salva lo stato (il POST serve al salvataggio alla chiusura della pagina) |
| `/api/db/import` | POST | Importa un backup, ignorando chiave, comando e URL |
| `/api/ai` | POST | Inoltra i messaggi al provider scelto |
| `/api/ai/status` | POST | Dice se il motore AI risponde |
| `/api/extract` | POST | Estrae il testo dai file, con avanzamento in streaming (NDJSON) |

## Flusso dei dati

1. All'avvio il browser legge tutto lo stato da `/api/db`. Se `data/db.json` non esiste, il server lo crea con le materie demo (`src/lib/seed.ts`).
2. I componenti leggono e modificano lo store Zustand in `src/lib/store.ts`.
3. Ogni modifica fa partire un salvataggio dopo 700 ms di pausa. Le scritture partono una alla volta, così un salvataggio lento non sovrascrive uno più recente. Alla chiusura della pagina i dati in sospeso partono con un *beacon*.
4. Il server controlla la struttura con zod (`dbSchema.ts`), scrive un file temporaneo, copia il vecchio in `db.backup.json` e poi rinomina. Un'interruzione non lascia un `db.json` a metà.
5. A ogni salvataggio riallinea anche `data/riassunto-a-parole-mie.md`.

Le impostazioni AI seguono un percorso separato: cambiano solo con **Salva impostazioni**, non con l'autosave. Timer, tema e proporzioni dei pannelli restano nel `localStorage` del browser.

I limiti noti di questo percorso: i browser limitano un beacon a circa 64 KB, quindi con uno stato più grande l'ultima modifica può perdersi se chiudi entro i 700 ms; due schede aperte insieme non si sincronizzano.

## Adapter AI

`src/lib/server/llm.ts` espone una sola funzione, `chat()`. Il resto dell'app non sa quale provider è attivo.

| Provider | Valore nel codice | Come viene chiamato | Tempo massimo |
| --- | --- | --- | --- |
| Server locale | `local` | API compatibile OpenAI, `/v1/chat/completions` | 10 minuti |
| Claude (abbonamento) | `claude-code` | CLI `claude -p`, in `claudeCode.ts` | 10 minuti |
| Anthropic API | `anthropic` | `/v1/messages` | 5 minuti |
| Disattivato | `off` | Nessuna chiamata | – |

Il browser manda solo i messaggi. Provider, modello, URL e chiave li legge il server da `db.json` e `.env.local`. `queue.ts` limita a 2 le chiamate attive per provider, con 20 in coda; oltre, la rotta risponde 429.

I prompt sono tutti in `src/lib/ai/prompts.ts`. Le funzioni di alto livello (generare una lezione, correggere il codice, valutare una spiegazione) sono in `src/lib/ai/client.ts`.

## Dai PDF al piano

1. **Estrazione** (`server/pdf.ts`): il testo del PDF viene sempre letto, una pagina alla volta.
2. **OCR**: in modalità automatica scatta se la pagina ha meno di 40 caratteri, oppure se le immagini ne coprono almeno il 35% e il testo è sotto i 400 caratteri. La pagina viene resa al doppio della risoluzione e letta con tesseract.js in italiano e inglese; si aggiungono solo le righe nuove.
3. **Slide**: il testo è diviso da intestazioni `[Slide N]` o `[Slide N · OCR]`.
4. **Sintesi** (`digestMaterial`): se i materiali superano **Max caratteri di materiale**, quelli oltre 3.000 caratteri vengono letti a lotti di slide. L'AI produce una riga "Slide N: …" per ognuna; la sintesi resta salvata sul materiale.
5. **Piano** (`generatePlan`): l'AI propone blocchi, lezioni, priorità e, in modalità Esame, la distinzione tra programma ed extra. Lo modifichi prima di confermarlo.

La lettura a lotti serve a far arrivare ogni slide all'AI, ma non è una garanzia assoluta. Il testo si accorcia in tre casi: file oltre 400.000 caratteri, una slide più lunga del lotto, sintesi che insieme superano ancora il limite.

## Output strutturato

I modelli locali spesso aggiungono testo o producono JSON non valido. L'app procede a strati:

1. `ai/json.ts` toglie i blocchi `<think>` e i delimitatori Markdown, estrae il primo oggetto bilanciato e corregge a capo nelle stringhe, virgole finali e virgolette tipografiche.
2. `ai/schemas.ts` valida con zod. Molti campi hanno un valore di ripiego, così un'anomalia secondaria non butta via la risposta.
3. Se non basta, `callJson` chiede al modello di riparare la risposta, una volta sola.
4. Se fallisce ancora, vedi un errore e i tuoi dati restano com'erano.

I controlli non riguardano solo il formato: `isHintAcceptable` scarta gli indizi che contengono codice, e le domande su lezioni extra vengono escluse dagli esamini.

## Scelta del contesto

`src/lib/retrieval.ts` sceglie quali passaggi dei materiali entrano in una richiesta, senza embeddings.

- I pezzi sono di circa 1.400 caratteri e uniscono slide intere. Una slide viene divisa solo se supera il doppio. Il testo senza slide è tagliato con 200 caratteri di sovrapposizione.
- Il punteggio conta le parole in comune con titolo e argomento della lezione, con un peso per tipo: esami passati 1,5, programma 1,3, appunti 1,1, dispense 1.
- Ogni attività usa una parte del limite: per esempio il 70% per una lezione e il 60% per un esamino.

È un confronto tra parole, non tra significati: un sinonimo non viene riconosciuto.

## Sicurezza

L'app non ha login, quindi la protezione sta nel limitare chi può parlare con il server.

- **Rete**: `npm run dev`, `npm start` e `avvia.bat` ascoltano solo su `127.0.0.1`.
- **Richieste** (`src/proxy.ts`, `requestGuard.ts`): le rotte `/api/*` accettano solo un `Host` locale. Per le richieste che modificano dati servono anche un'origine locale e il tipo di contenuto atteso. Questo blocca altri siti aperti nello stesso browser (CSRF, DNS rebinding).
- **Impostazioni** (`settingsRules.ts`): comando CLI, URL e limiti sono validati a ogni lettura e scrittura. Il comando può essere solo `claude` o un percorso locale esistente a quell'eseguibile, avviato senza shell e senza strumenti. L'URL deve puntare a questo PC o a un host in `LOCAL_LLM_ALLOWED_HOSTS`.
- **API key**: è in chiaro in `data/db.json` o in `.env.local`. Il browser riceve solo un sì o no (`hasAnthropicKey`).
- **Limiti**: 50 MB per il database; per i caricamenti 20 file, 50 MB per file e 200 MB in tutto; un OCR alla volta.

Cosa non copre: chi ha accesso al tuo account sul PC può leggere `data/` e aprire l'app. I dati non sono cifrati.

## Scelte di progetto

### Chiamate AI dal server

Il browser non contatta mai direttamente un modello. Così la API key resta fuori dalla pagina, si evitano i problemi di CORS con i server locali e chi chiama l'API non può scegliere il comando da eseguire o l'indirizzo da contattare. Il prezzo è un passaggio in più.

### Progettare per modelli locali piccoli

I prompt danno istruzioni esplicite, un esempio dello schema e regole rigide per i diagrammi. Parser e schemi tollerano risposte imperfette. Così l'app prova a funzionare anche senza un servizio a pagamento; i modelli più grandi usano gli stessi prompt.

### Claude tramite la CLI

Il provider **Claude (abbonamento)** esegue Claude Code invece di chiamare l'API. Le richieste rientrano nel piano Pro o Max e non servono API key. In cambio serve un programma esterno installato, che il server avvia come processo: per questo il comando è validato con regole strette.

### Ricerca per parole chiave

Il recupero dei passaggi è volutamente leggero: nessun modello di embedding e nessun indice da tenere aggiornato. Trova meno collegamenti di una ricerca semantica.

### Calendario ricalcolato, non salvato

I piani derivano ogni volta dal lavoro ancora da fare (`schedule.ts`), quindi si adattano se resti indietro o vai avanti. Si salva solo l'elenco di oggi, per poter spuntare le attività.

### Un file JSON invece di un database

Tutto lo stato è in un file leggibile, scritto in modo atomico e con una copia di riserva. Ha un costo: ogni salvataggio riscrive l'intero file, con un limite di 50 MB, e l'app è pensata per una persona sola. Il codice non riporta il motivo della scelta.

## Struttura delle cartelle

```text
src/
  proxy.ts                            controllo delle richieste /api/*
  app/
    page.tsx                          Dashboard avanzamento
    new/                              Nuova materia
    plan/                             Piano unico
    review/                           Ripasso di oggi
    languages/                        Ripasso linguaggi
      [id]/                           un percorso, con test e schede lampo
      [id]/practice/[topicId]/        esercizi a tempo
    summary/                          Riassunto a parole mie
    settings/                         Impostazioni
    subject/[id]/                     pagina della materia
      edit/                           modifica ed eliminazione della materia
      lesson/[lessonId]/              lezione teorica o esercitazione
      quiz/[blockId]/                 esamino
      exam/                           simulazione d'esame
      calendar/                       calendario verso l'esame
      flashcards/                     flashcard
    api/                              db, db/import, ai, ai/status, extract
  components/                         Sidebar, TheoryView, CodingView, RecallView, StudyTimer, Split, …
  lib/
    store.ts  types.ts  seed.ts       stato, tipi, materie demo
    schedule.ts  scope.ts             calendari, programma ed extra
    srs.ts  confidence.ts             flashcard, calibrazione
    pomodoro.ts  progress.ts          timer, avanzamento
    languages.ts  summary.ts          ripasso linguaggi, riassunto
    retrieval.ts  extractClient.ts    scelta del contesto, caricamento dei file
    ai/                               client, prompts, schemas, json
    server/                           solo lato server: db, dbSchema, llm, claudeCode, pdf,
                                      queue, body, errors, requestGuard, settingsRules
scripts/                              test
data/                                 dati personali, esclusi da Git
docs/                                 questa documentazione
```

## Test

```bash
npm test            # richiede Node.js 22.18 o successivo
npm run typecheck
```

I test usano il runner di Node e importano direttamente i file TypeScript. Non servono un server acceso né un'AI.

| File | Test | Cosa copre |
| --- | --- | --- |
| `scripts/check-plan.mjs` | 10 | Piano unico (equità, vigilie, limite, riposo, casi limite, materie senza data), piano di oggi e spunte, calendario singolo, lezioni extra, "Oltre il programma", calibrazione e flashcard dagli errori |
| `scripts/check-security.mjs` | 10 | Comando CLI, URL del modello, altri campi, import, API key, struttura del database, Host e Origin, tipo e dimensione delle richieste, coda |

**Non coperti da test automatici**: interfaccia, OCR, parser JSON, qualità delle risposte dell'AI e chiamate ai provider reali.
