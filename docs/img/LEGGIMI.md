# Schermate da fare

Il [README](../../README.md) usa questi file. Finché non li aggiungi, su GitHub le immagini risultano mancanti.

## Preparazione

Usa una copia pulita dell'app: così nelle immagini ci sono solo le materie demo e non tocchi i tuoi dati.

```bash
git clone https://github.com/LuigiNicosia/studio-hub-informatica.git studio-hub-demo
cd studio-hub-demo
npm install
npm run dev -- -p 3001
```

Apri `http://localhost:3001`. Le date d'esame demo sono a 7 e 14 giorni dal primo avvio: fai le schermate lo stesso giorno.

- Finestra larga almeno 1440 px, zoom del browser al 100%. Sotto i 1280 px teoria e illustrazioni non sono affiancate.
- Formato PNG, larghezza circa 1600 px, sotto 500 KB l'uno.
- Niente nomi, email, API key o percorsi personali. Ritaglia la barra del browser.

## Elenco

| File | Pagina | Materia demo | Tema | AI | Cosa deve vedersi |
| --- | --- | --- | --- | --- | --- |
| `dashboard.png` | Dashboard avanzamento | Entrambe | Scuro | No | Barra laterale aperta, riquadri "Oggi fai questo", le due materie |
| `lezione-diagramma.png` | Lezione "Il modello a livelli TCP/IP" | Reti | Chiaro | No | Spiegazione a sinistra, illustrazione dell'incapsulamento a destra |
| `mini-ide-correzione.png` | Lezione "Ricerca binaria (esercitazione)" | ASD | Scuro | Sì | Righe evidenziate, commento nell'editor, elenco dei problemi |
| `spiegalo-tu.png` | Lezione "Stack e code", pulsante **Spiegalo tu** | ASD | Chiaro | Sì | Punteggio e concetti con stati diversi (Capito, In parte, Manca) |
| `calendario.png` | Calendario della materia | ASD | Scuro | No | "Oggi fai questo", prossimi giorni e riga dell'esame |
| `demo.gif` | Vedi sotto | ASD | Scuro | Sì | Percorso breve dalla lezione all'esamino |

Per `mini-ide-correzione.png` invia un codice con un errore vero, per esempio un ciclo che non controlla l'ultimo elemento (`while lo < hi`).

Per `spiegalo-tu.png` scrivi una spiegazione incompleta: con una perfetta tutti i concetti risultano uguali.

## La GIF

Durata 15-20 secondi, larghezza circa 1000 px, sotto 5 MB.

1. Apri "Ricerca binaria (esercitazione)" e invia il codice con l'errore.
2. Mostra le righe evidenziate e apri un indizio.
3. Passa all'esamino del blocco, scegli una risposta e la sicurezza.
4. Consegna e fermati sui risultati.

Taglia le attese dell'AI, ma non accelerare il resto: il video deve far capire i tempi reali di utilizzo.
