# Guida d'uso

Come usare ogni parte di Studio Hub. Per installarla parti dal [README](../README.md); per capire com'è fatta leggi l'[architettura](ARCHITETTURA.md).

## Indice

- [Avviare e fermare l'app](#avviare-e-fermare-lapp)
- [Configurare il motore AI](#configurare-il-motore-ai)
- [Usare l'app senza AI](#usare-lapp-senza-ai)
- [Muoversi nell'app](#muoversi-nellapp)
- [Creare una materia](#creare-una-materia)
- [Modificare o eliminare una materia](#modificare-o-eliminare-una-materia)
- [Lezioni teoriche](#lezioni-teoriche)
- [Esercitazioni di programmazione](#esercitazioni-di-programmazione)
- [Sono bloccato](#sono-bloccato)
- [Spiegalo tu](#spiegalo-tu)
- [Riassunto a parole mie](#riassunto-a-parole-mie)
- [Esamini](#esamini)
- [Simulazione d'esame](#simulazione-desame)
- [Sicurezza prima di rispondere](#sicurezza-prima-di-rispondere)
- [Domande sul ragionamento](#domande-sul-ragionamento)
- [Flashcard](#flashcard)
- [Calendario verso l'esame](#calendario-verso-lesame)
- [Piano unico](#piano-unico)
- [Programma ed extra](#programma-ed-extra)
- [Timer di studio](#timer-di-studio)
- [Ripasso linguaggi](#ripasso-linguaggi)
- [Avanzamento](#avanzamento)
- [Dati e backup](#dati-e-backup)
- [Scorciatoie](#scorciatoie)
- [Problemi comuni](#problemi-comuni)

## Avviare e fermare l'app

Dal terminale hai due modi:

```bash
npm run dev                  # parte subito; ogni pagina si prepara alla prima apertura
npm run build && npm start   # build iniziale, poi pagine più veloci
```

L'app risponde su `http://localhost:3000`. Per fermarla premi `Ctrl+C` nel terminale.

### Windows con un doppio clic

`avvia.bat` installa le dipendenze se mancano, avvia il sito e apre il browser. Se il sito è già acceso, apre solo il browser. Per fermarlo chiudi la finestra del terminale.

Usa la versione ottimizzata. La prima volta, e quando il codice cambia, prepara la build: serve circa un minuto. Se la build non riesce, parte in modalità sviluppo. Per scegliere tu la modalità sviluppo usa `avvia.bat dev`.

Per averlo a portata di mano: tasto destro su `avvia.bat`, poi *Invia a*, poi *Desktop*.

### Solo da questo PC

Il server ascolta su `127.0.0.1`: telefoni e altri computer della rete non possono aprire l'app. Per questo non c'è un login. Chi usa il tuo PC, però, può aprirla.

## Configurare il motore AI

Apri **Impostazioni**, scegli il provider e premi **Salva e testa connessione**. Le modifiche al motore AI valgono solo dopo il salvataggio.

### Server locale

Funziona con qualsiasi server compatibile con l'API di OpenAI.

| Programma | Come avviarlo | URL base |
| --- | --- | --- |
| LM Studio | Scarica un modello *instruct* e avvia il server dalla scheda *Developer* | `http://localhost:1234/v1` (predefinito) |
| llama.cpp | `llama-server -m modello.gguf --port 8080 -c 16384` | `http://localhost:8080/v1` |
| Ollama | `ollama run qwen2.5-coder:7b` | `http://localhost:11434/v1` |

Modelli di esempio suggeriti dall'app: Qwen2.5-Coder 7B o 14B Instruct, Llama 3.1 8B Instruct. Scegli un modello da almeno 7B con 8.000 token di contesto o più. Se lasci vuoto il campo **Modello**, l'app usa il primo disponibile sul server.

Per sicurezza l'app contatta solo server su questo PC. Se il modello gira su un altro computer di casa:

1. Copia `.env.example` in `.env.local`.
2. Scrivi l'indirizzo con la porta in `LOCAL_LLM_ALLOWED_HOSTS`, per esempio `192.168.1.50:1234`. Separa più indirizzi con una virgola.
3. Riavvia l'app e metti l'URL nelle Impostazioni.

### Claude con abbonamento

Usa il tuo piano Pro o Max, senza API key.

1. Installa Claude Code.
2. Esegui `claude` nel terminale, poi `/login`.
3. Nelle Impostazioni scegli **Claude (abbonamento)** e il modello. Quello predefinito è Sonnet.

L'app esegue `claude -p` in background, senza strumenti e fuori dalla cartella del progetto. Le richieste consumano la quota del tuo piano. Se `claude` non è nel PATH, scrivi il percorso completo in **Comando CLI** o in `CLAUDE_CODE_PATH`.

### Anthropic API

È a consumo. Inserisci la chiave nelle Impostazioni, oppure scrivila in `.env.local` come `ANTHROPIC_API_KEY`.

### Regolazioni

| Voce | Predefinito | A cosa serve |
| --- | --- | --- |
| Temperatura | 0,40 | Più bassa = risposte più prevedibili |
| Max token risposta | 4.096 | Alzalo se le lezioni risultano troncate |
| Max caratteri di materiale | 12.000 | Quanto materiale entra in una richiesta; riducilo con modelli a contesto corto |

I valori di `.env.local` valgono solo dove le Impostazioni hanno ancora quello predefinito.

## Usare l'app senza AI

Il pallino in fondo alla barra laterale mostra lo stato del motore AI, ricontrollato ogni 30 secondi. Quando è rosso, i pulsanti che richiedono l'AI sono disattivati.

| Funzione | Senza AI |
| --- | --- |
| Materie demo, lezioni e illustrazioni salvate | Sì |
| Nuova materia | Con il piano manuale |
| Contenuto di lezioni nuove, altre illustrazioni | No |
| Editor delle esercitazioni | Sì, ma senza correzione e senza indizi nuovi |
| Esamini già generati | Sì, con stima per le risposte aperte |
| Simulazione d'esame | Sì, composta dagli esamini già generati |
| Spiegalo tu | Stima dei punti chiave; il testo non entra nel riassunto |
| Flashcard | Ripasso, schede manuali e a completamento |
| Calendario, piano unico, timer | Sì |
| Ripasso linguaggi | Autovalutazione ed esercizi già generati |

## Muoversi nell'app

La **barra laterale** contiene Dashboard avanzamento, Piano unico, Nuova materia, Ripasso di oggi, Ripasso linguaggi, Riassunto a parole mie e le tue materie. Si chiude con il pulsante in alto o con `Ctrl+\`; da chiusa resta una colonna di icone.

Il **tema** si sceglie in fondo alla barra o nelle Impostazioni: scuro, chiaro o come il sistema operativo.

### Divisori tra i pannelli

Nelle lezioni un divisore separa spiegazione e illustrazioni, consegna ed editor, testo e appunti.

- Trascinalo per dare più spazio a una parte, tra il 20% e l'80%.
- Fai doppio clic per tornare alla divisione iniziale.
- Passaci sopra per vedere i pulsanti « » che mettono una parte a tutto schermo. La striscia laterale la riapre.
- Da tastiera, selezionalo con `Tab` e usa le frecce, `Home` e `Fine`.

Le proporzioni vengono ricordate nel browser, separate per tipo di vista. Nelle lezioni teoriche i due pannelli sono affiancati solo in finestre larghe almeno 1280 px.

## Creare una materia

Premi **Nuova materia**, scrivi il nome e, se vuoi, un obiettivo. Poi scegli la modalità.

| Modalità | Quando usarla | Come cambia il piano |
| --- | --- | --- |
| **Esame universitario** | Hai una prova da superare | Conciso; dà priorità a programma ed esami passati; separa gli [extra](#programma-ed-extra) |
| **Conoscenza / nuovo ambito** | Vuoi imparare un argomento | Graduale, dai fondamenti ai concetti avanzati, anche senza materiali |

### Materiali

Carichi PDF, immagini (PNG, JPG, WEBP), Markdown e TXT, oppure incolli del testo. Per ogni materiale scegli il tipo: *Materiale / dispense*, *Testi d'esame passati*, *Programma del corso* o *Appunti*. L'app prova a indovinarlo dal nome del file. Gli esami passati e il programma pesano di più quando si scelgono i passaggi da dare all'AI.

Limiti per caricamento: 20 file, 50 MB per file, 200 MB in tutto. Di ogni file si tengono al massimo 400.000 caratteri.

### OCR

Il testo del PDF viene sempre letto. L'OCR legge in più ciò che è dentro le immagini, sul tuo PC, in italiano e inglese.

| Opzione | Cosa fa |
| --- | --- |
| **Automatico** (consigliato) | Solo slide con poco testo o coperte da immagini |
| **Tutte le slide** | Legge anche il testo dentro schemi e figure; più lento |
| **Disattivato** | Solo il testo del PDF |

La prima volta scarica i dati delle lingue, quindi serve internet. Usa **anteprima** per controllare il testo estratto.

### Piano di studio

Con l'AI premi **Analizza materiali e genera piano d'esame**, o **Genera piano progressivo** in modalità Conoscenza. Se i materiali superano il limite di una richiesta, l'AI li legge a gruppi di slide, ne fa una sintesi e costruisce il piano su quella. Se anche le sintesi superano il limite, vengono accorciate.

Senza AI premi **Crea piano manualmente**:

```text
# Fondamenti
- Introduzione e concetti base
- [code] Primo esercizio pratico
# Argomenti avanzati
- [high] Argomento importante per l'esame
```

`[code]` indica un'esercitazione, `[high]` e `[low]` la priorità.

Prima di premere **Crea materia** puoi rinominare, aggiungere o eliminare lezioni, cambiarne la priorità e il tipo (teoria o pratica). Dopo, dalla pagina della materia, puoi ancora aggiungere lezioni a un blocco.

## Modificare o eliminare una materia

Nella pagina della materia premi **Modifica**. Puoi cambiare:

- nome, descrizione, data dell'esame (o toglierla) e modalità;
- i materiali: aggiungerne di nuovi, cambiarne il tipo o rimuoverli. Servono all'AI per le prossime lezioni, il piano già creato non cambia;
- il piano: rinominare, spostare o eliminare blocchi e lezioni, aggiungerne di nuovi, cambiare la priorità. Il tipo (teoria o pratica) si cambia solo finché la lezione non è stata generata.

Niente viene salvato finché non premi **Salva modifiche**; **Annulla** torna indietro senza toccare nulla. Se elimini una lezione che ha già contenuto, l'app chiede conferma. Se cambi data, piano o modalità, il calendario della giornata viene ricalcolato.

Per cancellare la materia usa **Elimina** nella sua pagina, oppure **Elimina materia** in fondo alla pagina Modifica. Le materie demo eliminate si recuperano dalle Impostazioni.

## Lezioni teoriche

Apri una lezione vuota e premi **Genera lezione**. **Rigenera** sostituisce testo e illustrazioni, dopo una conferma.

- Le lezioni nuove iniziano con **Perché esiste**: il problema che il concetto risolve.
- **Schema mentale** riassume i punti chiave.
- **Oltre il programma** raccoglie gli approfondimenti e resta chiuso finché non lo apri.
- Con **Segna completata** la lezione entra nell'avanzamento; con **Riapri** torna indietro.

### Illustrazioni

Sono diagrammi Mermaid. Su ognuno puoi:

- chiedere una versione più semplice (**Semplifica**) o diversa (**Variante**);
- vedere e modificare il sorgente, oppure eliminarlo;
- premere **Ripara con AI** se non si disegna.

Se un passaggio non ti è chiaro, scrivilo in fondo: l'AI crea un'illustrazione mirata.

## Esercitazioni di programmazione

A sinistra hai lezione e consegna, a destra l'editor. I linguaggi con evidenziazione sono Python, JavaScript, TypeScript, Java, C, C++, Rust e SQL. L'app non esegue il codice: lo valuta l'AI.

| Pulsante | Cosa fa |
| --- | --- |
| **Invia / Correggi** | Evidenzia le righe con problemi e li elenca per gravità |
| **Mostra indizio** | Apre l'indizio di un singolo problema |
| **Sono bloccato** | Dà un aiuto a livelli, anche prima di correggere |
| **Chiedi soluzione** | Mostra la soluzione, dopo una conferma |
| **Reset** | Ripristina il codice di partenza |

Se il codice è giudicato corretto, la lezione si completa da sola. Se non sei d'accordo con il giudizio, usa **Segna comunque come completata**. L'app conserva le ultime 20 correzioni.

Mentre l'AI lavora puoi fermarla con **Annulla**. Se cambi linguaggio, la richiesta in corso si annulla da sola. Un aiuto annullato non conta tra i tre.

## Sono bloccato

Ogni clic dà un aiuto più esplicito, scritto sul tuo codice:

1. **Domanda**: ti fa notare il punto su cui ragionare.
2. **Indizio**: indica la direzione.
3. **Pseudocodice**: descrive i passaggi, non il codice.

I prompt vietano la soluzione e l'app controlla la risposta: se svela troppo riprova, poi usa un indizio generico. Gli indizi nuovi richiedono l'AI; quelli ricevuti restano salvati. Il numero di aiuti usati compare nella correzione.

## Spiegalo tu

È l'esercizio di richiamo attivo, presente in ogni lezione con contenuto. La lezione si nasconde e tu scrivi ciò che hai capito.

1. Scrivi almeno 15 parole. A fianco trovi una guida: che cos'è, perché funziona, come si usa, un esempio tuo, errori tipici.
2. Se ti blocchi premi **Sbircia gli appunti**. L'app conta quante volte e per quanto tempo lo fai, così vedi se diventi autonomo.
3. Premi **Valuta la mia spiegazione**. Senza AI trovi **Stima offline**, che controlla solo i punti chiave.

L'AI valuta la logica, non la forma, come un professore all'orale: guarda se hai capito i concetti essenziali e non ti toglie punti per i dettagli tralasciabili. Ricevi:

- i concetti divisi in **Capito**, **In parte**, **Manca** e **Sbagliato**;
- le frasi sbagliate citate, con la correzione;
- cosa hai **fatto bene**;
- una **domanda di verifica** sul punto più debole.

Gli errori diventano flashcard da soli. **I tuoi tentativi** mostra come cambia il punteggio. La bozza si salva da sola mezzo secondo dopo che smetti di scrivere.

## Riassunto a parole mie

Quando l'AI valuta una spiegazione almeno **70%**, il testo entra in questa pagina, ordinato per materia, blocco e lezione. Se riscrivi la lezione e la superi di nuovo, vale l'ultima versione. La stima offline non conta.

Da qui puoi:

- premere **Copia**, **Scarica .md** o **Stampa / PDF**;
- filtrare per materia;
- attivare **mostra le lezioni che mancano** e aprirle subito in Spiegalo tu.

Il file `data/riassunto-a-parole-mie.md` si aggiorna da solo a ogni salvataggio.

## Esamini

Ogni blocco finisce con un esamino. All'AI vengono chieste da 6 a 8 domande: scelta multipla, risposta breve, risposta aperta e analisi di codice. Per superarlo serve il **60%**.

| Tipo di domanda | Correzione |
| --- | --- |
| Scelta multipla | Automatica |
| Output di codice | Automatica se coincide; altrimenti AI o stima offline |
| Risposta breve o aperta | AI; senza AI, stima per parole chiave segnalata come tale |

Le risposte aperte si correggono allo stesso modo: basta l'essenziale giusto, non serve riscrivere tutta la risposta di riferimento. Nei risultati ogni errore ha il link alla lezione da ripassare e diventa una flashcard. **Nuove domande** genera un esamino diverso, evitando le domande precedenti. Lo storico dei tentativi resta nella pagina.

## Simulazione d'esame

È una prova completa a tempo. Scegli numero di domande (da 3 a 30, di base 8) e durata (da 10 a 240 minuti, di base 90).

- **Genera con AI** usa lo stile degli esami passati che hai caricato.
- **Componi dagli esamini (offline)** riusa domande già generate.

Il tempo scorre anche se chiudi la pagina. Le risposte si salvano mentre scrivi. Negli ultimi 5 minuti compare un avviso e allo scadere la prova si consegna da sola: le domande senza risposta valgono 0.

Il voto è in trentesimi: si supera con 18, e dal 97% è 30 e lode. Gli errori diventano flashcard.

## Sicurezza prima di rispondere

In esamini e simulazioni indichi per ogni domanda quanto sei sicuro: **Tiro a indovinare**, **Credo** o **Sicuro**. Senza, non puoi consegnare; fa eccezione la simulazione quando scade il tempo.

Serve a due cose:

- **Pensavi di saperlo** segnala gli errori dati per sicuri. Le loro flashcard partono con intervalli che crescono più lentamente.
- La **calibrazione**, nella pagina della materia, dice quante volte avevi ragione quando eri sicuro. Compare dopo almeno 5 risposte *Sicuro*.

## Domande sul ragionamento

Ogni domanda nuova allena un'abilità e i risultati mostrano un punteggio per ciascuna:

| Abilità | Cosa verifica |
| --- | --- |
| **Memoria** | Ricordi definizioni e proprietà |
| **Ragionamento** | Sai spiegare perché e cosa cambia se cambi una condizione |
| **Applicazione a casi nuovi** | Sai usare il concetto in una situazione mai vista |

All'AI viene chiesto che almeno il 40% delle domande riguardi ragionamento e applicazione.

## Flashcard

Nascono in quattro modi:

- **Con AI**: da 6 a 12 schede per lezione.
- **Completamento**: dai punti chiave, senza AI.
- **Scheda manuale**: scrivi tu domanda e risposta.
- **Dagli errori** in esamini, simulazioni, Spiegalo tu ed esercizi lampo.

Giri la scheda e dai un voto. Gli intervalli seguono una variante di SM-2:

| Voto | Primo ripasso | Secondo ripasso | Poi |
| --- | --- | --- | --- |
| **Di nuovo** | Torna nella stessa sessione | Torna nella stessa sessione | Si riparte dall'inizio |
| **Difficile** | 1 giorno | 3 giorni | Intervallo × 1,2 |
| **Bene** | 1 giorno | 6 giorni | Intervallo × facilità della scheda (2,5 all'inizio) |
| **Facile** | 3 giorni | 8 giorni | Intervallo × facilità × 1,3 |

Con una data d'esame, finché la vigilia non è arrivata nessuna scheda viene rimandata oltre. **Ripasso di oggi** raccoglie in un'unica sessione le schede in scadenza di tutte le materie e dei linguaggi.

## Calendario verso l'esame

Imposti la data dell'esame e il lavoro rimasto viene distribuito sui giorni che mancano, da oggi. Le lezioni pesano secondo la priorità, quelle pratiche più di quelle teoriche; contano anche esamini e simulazione.

- La **vigilia** è riservata al ripasso generale, se restano almeno 3 giorni di studio.
- La **simulazione** ha un giorno tutto suo, l'ultimo prima della vigilia, se c'è abbastanza tempo. Altrimenti viene distribuita con il resto.
- Le **flashcard** compaiono oggi, se ce ne sono in scadenza, e nei giorni rimasti vuoti.
- I **giorni di riposo** si scelgono nelle Impostazioni.
- Se il carico è alto, un avviso ti dice che i tempi sono stretti.
- Il **giorno dell'esame** c'è solo un ripasso leggero.

Il piano si ricalcola ogni giorno. **Oggi fai questo**, invece, si fissa alla prima apertura della giornata, così vedi le attività spuntarsi.

## Piano unico

Se prepari più esami, il calendario di ogni materia ignora le altre. Il **Piano unico** le mette insieme.

- Ogni materia avanza in base al lavoro e ai giorni che restano. Se un altro esame è entro una settimana, può rallentare per lasciargli spazio.
- La vigilia di ogni esame è riservata al suo ripasso.
- Le materie senza data usano il tempo libero.
- Nella stima del tempo una lezione teorica di priorità media vale 45 minuti, una pratica circa un'ora.

Nelle Impostazioni puoi mettere un **limite giornaliero**, da 30 a 900 minuti. Vuoto significa nessun limite. Se il lavoro non ci sta, il piano elenca le attività rimaste fuori.

La spunta **verde** indica un'attività studiata, quella **blu** un esamino o una simulazione superati. Quando superi l'esamino, diventano blu anche le lezioni del blocco. **Ricalcola** rifà il piano di oggi sulle impostazioni attuali.

## Programma ed extra

Solo in modalità Esame, ogni lezione fa parte del programma o è **Extra**. Le extra restano consultabili, ma non contano in calendari, esamini, simulazione e avanzamento.

Cambi una lezione dalla sua pagina con **Segna come extra** o **Riporta nel programma**. L'esamino di un blocco con sole extra è facoltativo.

## Timer di studio

### Lezioni teoriche: pomodoro

Lo avvii dal pulsante in basso a destra. Di base sono 25 minuti di lavoro e 5 di pausa, con una pausa di 15 ogni 4 pomodori. Cambi i valori nelle Impostazioni.

Puoi mettere in pausa il pomodoro sia dal pannello aperto sia dal pulsante piccolo in basso a destra: il tempo resta fermo finché non premi di nuovo play.

### Lezioni pratiche: pausa calcolata

Il cronometro parte da solo quando apri un'esercitazione non completata. Quando la completi scatta una pausa:

- 1 minuto ogni 5 di lavoro, minimo 5;
- 2 in più se la lezione ha priorità alta;
- 2 o 3 in più se hai faticato con le correzioni;
- 4 in più da 2 ore di studio nella giornata, 8 in più da 3 ore;
- massimo 30 minuti.

Durante la pausa lo schermo dell'app è bloccato. Puoi saltarla solo se attivi **Permetti di saltare le pause**. Il timer continua anche se ricarichi la pagina. I minuti studiati si registrano per materia e per giorno.

## Ripasso linguaggi

Serve a riprendere un linguaggio già studiato. I linguaggi compaiono da soli quando li usi nelle esercitazioni; puoi aggiungerne altri a mano.

1. **Test di partenza**: due domande veloci per argomento, basate sulle tue lezioni. Il risultato dà la padronanza iniziale, fino a un massimo del 75%: oltre ci arrivi solo con gli esercizi. Senza AI usi l'**autovalutazione veloce**.
2. **Scheda lampo**: sintassi essenziale, idiomi e trappole, da leggere in 5 minuti. Gli argomenti sono ordinati dal più debole.
3. **Esercizi a tempo**: *Scrivi*, *Cosa stampa?* e *Trova il bug*, in sessioni da 3, 5 o 8. La **Sessione rapida** usa i 3 argomenti più deboli.
4. **Flashcard**: gli errori diventano schede. Puoi crearne anche da una scheda lampo.

La padronanza sale quando rispondi giusto, di più se sei nei tempi e se l'esercizio è avanzato; scende quando sbagli. Il livello degli esercizi la segue: base sotto il 40%, intermedio sotto il 75%, poi avanzato.

Senza AI puoi ripetere gli esercizi già fatti. *Cosa stampa?* si corregge da solo; per gli altri confronti tu con la soluzione.

Anche questa è pratica: parte il cronometro e, dopo almeno 10 minuti, a fine sessione scatta la pausa calcolata. È più lunga se hai sbagliato almeno metà degli esercizi.

## Avanzamento

Ogni lezione completata vale 1, ogni esamino superato vale 2. La percentuale compare nella barra laterale, nella dashboard e nella pagina della materia.

La **Dashboard avanzamento** mostra anche il piano di oggi, gli esami vicini, i blocchi da ripassare e lo storico degli esamini.

## Dati e backup

| Cosa | Dove |
| --- | --- |
| Materie, materiali, lezioni, codice, risposte, impostazioni | `data/db.json` |
| Copia del salvataggio precedente | `data/db.backup.json` |
| Spiegazioni approvate | `data/riassunto-a-parole-mie.md` |
| Dati delle lingue per l'OCR | `data/.ocr-cache` |
| Tema, timer, proporzioni dei pannelli | Nel browser |

Nelle Impostazioni trovi:

- **Esporta backup**: scarica un file JSON con materie, materiali, linguaggi, preferenze e impostazioni, senza API key.
- **Importa backup**: sostituisce materie e linguaggi attuali. Non cambia mai API key, comando CLI e URL del server locale.
- **Ripristina materie demo**: aggiunge di nuovo le demo che hai eliminato.

Non condividere la cartella `data/`: contiene i tuoi materiali e, se l'hai inserita nelle Impostazioni, la API key in chiaro.

## Scorciatoie

| Tasto | Dove | Azione |
| --- | --- | --- |
| `Ctrl+Invio` | Esercitazioni (con AI attiva) | Invia / Correggi |
| `Ctrl+Invio` | Esercizi lampo | Verifica, poi avanti |
| `Ctrl+B` | Esercitazioni | Mostra o nasconde la lezione |
| `Ctrl+\` | Ovunque, tranne mentre scrivi | Apre o chiude la barra laterale |
| `Spazio` o `Invio` | Flashcard | Mostra la risposta |
| `1` `2` `3` `4` | Flashcard girata | Di nuovo, Difficile, Bene, Facile |
| `←` `→` | Divisore selezionato | Sposta del 5% |
| `Home` `Fine` | Divisore selezionato | Porta al 20% o all'80% |

Su Mac il codice accetta anche `Cmd` al posto di `Ctrl`.

## Problemi comuni

**Il pallino dell'AI è rosso.** Leggi il messaggio sotto il pallino. Con un modello locale controlla che il server sia acceso e che l'URL finisca con `/v1`.

**"Il modello non ha prodotto una risposta strutturata valida".** Riprova. Se si ripete, aumenta **Max token risposta**, riduci **Max caratteri di materiale** o usa un modello più grande.

**Troppe richieste insieme.** L'app esegue al massimo 2 richieste per provider alla volta e ne tiene 20 in coda. Aspetta la fine di quelle in corso.

**Un PDF risulta vuoto o incompleto.** Apri **anteprima** e ricaricalo con l'OCR su **Tutte le slide**.

**L'URL del server locale viene rifiutato.** È su un altro PC: autorizzalo in `.env.local`, come spiegato in [Server locale](#server-locale).
