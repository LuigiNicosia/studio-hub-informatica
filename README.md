# Studio Hub · Informatica

App web che gira sul tuo PC e trasforma slide, dispense ed esami passati in lezioni, esercizi corretti, flashcard e un calendario di studio: per chi prepara esami universitari di informatica.

> **English** – Local-first study app for computer science students. It turns slides and past exams into lessons with diagrams, coding exercises with AI review, quizzes, spaced-repetition flashcards and a day-by-day plan. Works with a local LLM, a Claude subscription or the Anthropic API; saved content stays usable without AI. The interface is in Italian.

![Node.js 20+](https://img.shields.io/badge/Node.js-20%2B-339933?logo=nodedotjs&logoColor=white)
![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
[![Licenza MIT](https://img.shields.io/badge/licenza-MIT-green)](LICENSE)

![Dashboard avanzamento con materie, esami vicini e flashcard del giorno](docs/img/dashboard.png)

| Lezione con diagramma | Mini-IDE con correzione |
| --- | --- |
| ![Lezione teorica con illustrazione a fianco](docs/img/lezione-diagramma.png) | ![Codice corretto con righe evidenziate](docs/img/mini-ide-correzione.png) |
| **Spiegalo tu** | **Calendario verso l'esame** |
| ![Valutazione di una spiegazione scritta a parole proprie](docs/img/spiegalo-tu.png) | ![Piano giorno per giorno fino all'esame](docs/img/calendario.png) |

![Correzione di un esercizio e svolgimento di un esamino, con le attese dell'AI tagliate](docs/img/demo.gif)

## Perché

Le slide sono tante e disordinate, rileggerle dà l'impressione di sapere, e gli esami si accavallano. Studio Hub si basa su quattro idee:

- **Richiamo attivo**: prima scrivi o rispondi a memoria, poi confronti con la lezione.
- **Ripasso a intervalli**: le flashcard tornano secondo una variante dell'algoritmo SM-2.
- **Calibrazione**: dichiari quanto sei sicuro prima della correzione, così scopri gli errori che non sospettavi.
- **Pratica distribuita**: il lavoro rimasto viene diviso sui giorni che mancano e ricalcolato ogni giorno.

## Funzionalità

**Impari**

- [Nuova materia](docs/GUIDA.md#creare-una-materia): l'AI legge PDF, immagini e testi e propone un piano in blocchi e lezioni, che puoi modificare.
- [Lezioni teoriche](docs/GUIDA.md#lezioni-teoriche): spiegazione, schema mentale e diagrammi da semplificare, variare o richiedere.
- [Esercitazioni](docs/GUIDA.md#esercitazioni-di-programmazione): l'AI corregge il codice nell'editor e indica le righe, senza dare la soluzione se non la chiedi.

**Ti alleni**

- [Esamini](docs/GUIDA.md#esamini): domande di memoria, ragionamento e applicazione a fine blocco, con soglia al 60%.
- [Simulazione d'esame](docs/GUIDA.md#simulazione-desame): prova a tempo con voto in trentesimi e consegna automatica.
- [Sono bloccato](docs/GUIDA.md#sono-bloccato): tre livelli di indizio, dalla domanda guida allo pseudocodice.
- [Ripasso linguaggi](docs/GUIDA.md#ripasso-linguaggi): test di partenza ed esercizi a tempo su ciò che hai dimenticato.

**Ricordi**

- [Spiegalo tu](docs/GUIDA.md#spiegalo-tu): riscrivi la lezione a parole tue e vedi cosa hai capito, cosa manca e cosa è sbagliato.
- [Riassunto a parole mie](docs/GUIDA.md#riassunto-a-parole-mie): raccoglie le tue spiegazioni approvate, da copiare, scaricare o stampare.
- [Flashcard](docs/GUIDA.md#flashcard): dalle lezioni, scritte da te o create dai tuoi errori.

**Ti organizzi**

- [Calendario verso l'esame](docs/GUIDA.md#calendario-verso-lesame): cosa fare ogni giorno per una materia.
- [Piano unico](docs/GUIDA.md#piano-unico): un solo calendario per più esami, con limite giornaliero facoltativo.
- [Timer di studio](docs/GUIDA.md#timer-di-studio): pomodoro per la teoria, pausa calcolata sul lavoro fatto per la pratica.

## Avvio rapido

Ti servono [Node.js](https://nodejs.org) 20.9 o successivo e Git.

```bash
git clone https://github.com/LuigiNicosia/studio-hub-informatica.git
cd studio-hub-informatica
npm install
npm run dev
```

Apri `http://localhost:3000`. Su Windows puoi invece fare doppio clic su `avvia.bat`: installa le dipendenze, prepara la versione ottimizzata e apre il browser.

## Configurare l'AI

Scegli il provider in **Impostazioni**. Il server locale di LM Studio è quello predefinito.

| Provider | Costo | Cosa serve | Configurazione |
| --- | --- | --- | --- |
| LM Studio | Gratis | Un modello *instruct* scaricato | Avvia il server dalla scheda *Developer*; URL già impostato (`http://localhost:1234/v1`) |
| Ollama | Gratis | Un modello scaricato | `ollama run qwen2.5-coder:7b`, URL `http://localhost:11434/v1` |
| llama.cpp | Gratis | Un file `.gguf` | `llama-server -m modello.gguf --port 8080 -c 16384`, URL `http://localhost:8080/v1` |
| Claude (abbonamento) | Quota del piano Pro o Max | Claude Code installato | Esegui `claude`, poi `/login`; nessuna API key |
| Anthropic API | A consumo | Una API key | Inseriscila in Impostazioni o in `.env.local` |
| Disattivato | Gratis | Nulla | Usi solo i contenuti già salvati |

**Modelli locali**: l'app consiglia almeno 7B di parametri e 8.000 token di contesto. Stima generica con quantizzazione a 4 bit, non misurata su questo progetto: 7-8B con circa 8 GB di VRAM o 16 GB di RAM; 14B con circa 12 GB di VRAM o 32 GB di RAM. Senza scheda grafica le risposte sono più lente.

**Senza AI** usi le materie demo, i contenuti già generati, il piano manuale, l'editor, le flashcard, i calendari e i timer. Non puoi generare lezioni o far correggere il codice; le risposte aperte ricevono una stima per parole chiave. Dettagli nella [guida](docs/GUIDA.md#usare-lapp-senza-ai).

## Primo utilizzo

1. Esplora le due **materie demo**, già pronte anche senza AI: *Algoritmi e Strutture Dati* (Esame) e *Reti: TCP/IP* (Conoscenza).
2. Premi **Nuova materia**, scegli la modalità, carica i materiali e genera il piano.
   - **Esame universitario**: conciso, dà priorità a programma ed esami passati e separa gli approfondimenti.
   - **Conoscenza / nuovo ambito**: percorso graduale dai fondamenti, anche senza materiali.
3. Apri una lezione, premi **Genera lezione**, poi prova **Spiegalo tu** e l'esamino del blocco.

## Privacy e sicurezza

- **Dati**: stanno in `data/` sul tuo PC, esclusa da Git. Non c'è un account.
- **Cosa esce dal PC**: con *Claude (abbonamento)* e *Anthropic API* i prompt, che includono parti dei materiali, il tuo codice e le tue risposte, vanno ad Anthropic. Con un modello locale restano sul PC, o vanno al computer che autorizzi. Al primo uso l'OCR scarica i dati delle lingue da un CDN, ma i file li legge in locale. Next.js raccoglie [telemetria anonima](https://nextjs.org/telemetry): la spegni con `npx next telemetry disable`.
- **Solo locale**: il server ascolta su `127.0.0.1` e le API rifiutano le richieste di altri siti. Chi usa il tuo PC può aprire l'app.
- **API key**: è in chiaro in `data/db.json` o in `.env.local`; l'app non la rimanda al browser.
- **Export**: contiene materie, materiali, risposte e preferenze, mai la API key. Trattalo come un file personale.

## Scorciatoie

| Tasto | Dove | Azione |
| --- | --- | --- |
| `Ctrl+Invio` | Esercitazioni (con AI attiva) | Invia / Correggi |
| `Ctrl+Invio` | Esercizi lampo | Verifica, poi avanti |
| `Ctrl+B` | Esercitazioni | Mostra o nasconde la lezione |
| `Ctrl+\` | Ovunque, tranne mentre scrivi | Apre o chiude la barra laterale |
| `Spazio` o `Invio` | Flashcard | Mostra la risposta |
| `1` `2` `3` `4` | Flashcard girata | Di nuovo, Difficile, Bene, Facile |
| `←` `→` `Home` `Fine` | Divisore selezionato | Ridimensiona i due pannelli |

Su Mac il codice accetta anche `Cmd` al posto di `Ctrl`.

## Limiti noti

- L'app **non esegue il codice**: lo valuta l'AI, che può sbagliare. Vale anche per lezioni e domande generate.
- L'OCR può non riconoscere la scrittura a mano e le etichette piccole dentro i diagrammi.
- I modelli piccoli possono dare risposte imprecise o in un formato non valido: l'app tenta una riparazione, poi mostra un errore.
- Interfaccia e contenuti sono solo in italiano.
- Provata su Windows 11 con Node.js 22. `avvia.bat` è solo per Windows; macOS e Linux non sono stati provati.

## Per sviluppatori

Next.js 16, React 19, TypeScript, Tailwind CSS 4, Zustand, zod, CodeMirror 6, Mermaid, unpdf e tesseract.js.

```bash
npm run dev                  # sviluppo, con ricarica a caldo
npm run build && npm start   # versione ottimizzata
npm run typecheck            # controllo dei tipi
npm test                     # 20 test; richiede Node.js 22.18 o successivo
```

Flusso dei dati, adapter AI, test e scelte di progetto sono in [docs/ARCHITETTURA.md](docs/ARCHITETTURA.md).

## Licenza

[MIT](LICENSE) © 2026 Luigi Nicosia
