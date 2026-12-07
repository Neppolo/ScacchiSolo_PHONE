# Scacchi Solo – Architettura

Esportato dal documento "Scacchi Solo – Architettura" (5 dicembre 2026). Se questo file e il codice divergono, aggiorna questo file nella stessa pull request.

## Obiettivo e perimetro

Un'app di scacchi per un solo giocatore, da usare sul telefono: si gioca contro bot con forza espressa in Elo e un coach giudica ogni mossa (migliore, buona, imprecisione, errore, svista). Tutto gira nel browser del telefono, senza server né account.

**Dentro:**

- Partita contro bot da circa 400 a oltre 3000 Elo, scelta del colore, annulla mossa, suggerimento.
- Coach dal vivo: badge sulla mossa appena giocata, freccia con la mossa migliore, frase breve di spiegazione.
- Revisione a fine partita: precisione in %, grafico della valutazione, conteggio per categoria, scorrimento mossa per mossa.
- Storico delle partite salvato sul telefono ed Elo personale stimato.
- Interfaccia in italiano, utilizzabile offline dopo il primo caricamento.

**Fuori:** multigiocatore, account, server, puzzle, lezioni, cloni di grafica o nomi di chess.com. Bot, nomi e stile sono originali.

## Piattaforma e stack

L'app è una PWA (sito web installabile sulla schermata Home), ospitata gratis su GitHub Pages e sviluppata in una sessione cloud di Claude Code collegata al repository. Funziona su iPhone e Android senza passare dagli store. Si usa dal browser del telefono; aggiungerla alla Home è facoltativo.

| Area | Scelta | Motivo |
| --- | --- | --- |
| Linguaggio | TypeScript (strict) | I tipi impediscono errori silenziosi tra moduli |
| Build | Vite | Produce file statici, adatti a GitHub Pages |
| Interfaccia | React | Diffuso, ben noto a Sonnet |
| Stato | Zustand | Uno store semplice per partita e impostazioni |
| Regole | chess.js | Mosse legali, FEN, PGN, scacco matto, patta |
| Scacchiera | react-chessboard (pezzi inclusi) | Trascinamento e tocco, frecce, caselle evidenziate |
| Motore | Stockfish.js 19, versione lite single-threaded | Circa 1,7 MB, nessun header speciale sul server ([README](https://unpkg.com/stockfish@19.0.1/README.md)) |
| Salvataggio | IndexedDB tramite la libreria idb | Storico partite e cache delle analisi |
| Offline | vite-plugin-pwa | Manifest e service worker che mette in cache motore e app |
| Grafici | SVG scritto a mano | Il grafico della valutazione è uno solo, una libreria è superflua |
| Test | Vitest | Logica di coach e bot verificata senza browser |

Le versioni multi-thread di Stockfish richiedono gli header COOP/COEP, che GitHub Pages non consente di impostare; la lite single-threaded non ne ha bisogno e il README la indica come scelta consigliata. Stockfish.js è sotto licenza GPLv3: per uso personale nessun vincolo, se un giorno l'app venisse distribuita anche il suo codice andrebbe rilasciato con la stessa licenza.

Test: Vitest (`npm test`), importato da `vitest`; `vitest.config` è dentro `vite.config.ts`.

## Struttura del progetto

Il codice è diviso in tre strati: `core/` contiene la logica pura (nessun import da React), `features/` contiene le schermate, `ui/` i componenti riusabili. Così coach e bot si testano senza aprire il browser.

```
src/
  main.tsx                 avvio app, registrazione service worker
  app/
    router.tsx             rotte: home, gioca, revisione, storico, impostazioni
    layout.tsx             barra in basso, adattamento al telefono
  core/
    chess/
      game.ts              wrapper di chess.js: mossa, annulla, FEN, PGN, esito   [FATTO]
      material.ts          conteggio materiale e catture lungo una variante        [FATTO]
      openings.ts          riconoscimento apertura e mosse "di libro"             [FATTO]
    engine/
      uci.ts               parsing righe UCI (info, bestmove, score cp/mate)        [FATTO]
      engineClient.ts      un worker Stockfish + coda di richieste                 [FATTO, provato con worker finto]
      enginePool.ts        crea i due motori (bot e analisi)                       [FATTO]
    bot/
      profiles.ts          scala dei bot: Elo, nome, impostazioni                   [FATTO]
      strength.ts          da Elo a parametri del motore                            [FATTO]
      chooseMove.ts        scelta della mossa (anche quelle "umane")                [FATTO]
      selectMove.ts        sceglie la mossa per qualunque profilo (manuale/nativo)  [FATTO]
      rng.ts               generatore con seme                                      [FATTO]
    analysis/
      winChance.ts         da centipedoni/matto a probabilità di vittoria           [FATTO]
      classify.ts          categoria della mossa                                    [FATTO]
      constants.ts         soglie e costanti del coach                              [FATTO]
      explain.ts           frase di spiegazione in italiano (regole 1-5)           [FATTO]
      review.ts            giudizio di una mossa (usa classify + explain)          [FATTO]
      analyzer.ts          analisi per posizione con cache, una sola volta         [FATTO]
      san.ts               notazione italiana (R D T A C)                          [FATTO]
      accuracy.ts          precisione per mossa e per partita                       [FATTO]
      reviewRunner.ts      analisi completa di una partita con avanzamento        [FATTO]
    rating/
      playerElo.ts         Elo stimato del giocatore                                [FATTO]
    storage/
      db.ts                IndexedDB: partite, cache analisi, impostazioni         [FATTO: schema v1, partita in corso]
  features/
    home/                  scelta bot, colore, opzioni
    play/                  partita in corso + pannello coach
    review/                revisione a fine partita
    history/               elenco partite salvate
    settings/              tema, suoni, coach, profondità
  ui/
    Board.tsx              scacchiera con frecce e badge
    EvalBar.tsx            barra della valutazione
    MoveList.tsx           elenco mosse con icone
    MoveBadge.tsx          icona della categoria sulla casella
    CoachBubble.tsx        frase del coach
    EvalGraph.tsx          grafico SVG della partita
  store/
    gameStore.ts           stato partita (Zustand)
    settingsStore.ts       impostazioni persistenti
  i18n/it.ts               tutti i testi in italiano
  assets/sounds/           suoni mossa, cattura, scacco, fine
public/engine/             stockfish-19-lite-single.js e .wasm, COPYING.txt (GPLv3)
.github/workflows/deploy.yml   build, test e pubblicazione su Pages a ogni push su main
```

Nota di fase 1: finché non c'è il router, `App.tsx` sceglie la schermata dallo store (`screen`); l'indirizzo con `#prova` apre la pagina di prova del motore. La base di Vite è `/ScacchiSolo_PHONE/` (cambia con `VITE_BASE`). Il bot si sceglie nella Home (`botId` nello store, salvato con la partita); i bot nativi chiedono 3 linee nelle prime 6 mosse per la varietà d'apertura.

Caricamento del motore (rete debole): `app/engineLoader.ts` scarica il wasm con tentativi ripetuti e avanzamento e lo salva nella Cache API (`scacchi-engine-v1`); il worker parte da `public/engine/engine-worker.js`, che dà il wasm a Stockfish da quella cache. Il wasm non è nel precache del service worker, per non scaricarlo due volte.

Coach e revisione (fasi 3-4): `gameStore` chiede a `PositionAnalyzer` l'analisi di ogni posizione (400 ms, 2 linee, priorità coach) e giudica ogni mossa con `reviewMove`; l'analisi della posizione dopo la mossa N è il "prima" della mossa N+1. A partita finita il record (mosse con giudizi, PGN, precisione, Elo prima/dopo) va in IndexedDB (`games`); la schermata Revisione completa con `runReview` le mosse non ancora giudicate (profondità 12/14/18 secondo le impostazioni) e si ferma quando l'app non è visibile. Cache `engineCache`: chiave = fen (si tiene l'analisi più profonda), massimo 5.000 voci. Schema IndexedDB alla versione 2 (la chiave della cache è la fen). "Riprova" e Annulla segnano la partita come "con aiuti": non conta per l'Elo. Il bot consigliato segue l'Elo stimato salvato in `meta`. Schermate: `navStore` (home, storico, impostazioni, revisione) più `screen` di `gameStore` (partita).

Regole di dipendenza: `features` usa `core`, `ui` e `store`; `core` non importa mai da `features`, `ui` o `store`. Ogni file sotto `core/analysis` e `core/bot` ha un file di test accanto.

## Motore

Girano due istanze di Stockfish, ciascuna in un proprio Web Worker: il **motore bot** gioca indebolito, il **motore analisi** gioca sempre a piena forza per il coach. Separarli evita di cambiare le opzioni UCI a ogni richiesta e impedisce che il bot "erediti" la forza piena.

**Schema.** Le schermate (features + ui) leggono e scrivono solo lo store (Zustand). Lo store usa i moduli di `core/`: regole (chess.js), bot, coach, salvataggio (IndexedDB). Bot e coach chiedono al motore tramite `engineClient` (una ricerca alla volta, coda per priorità), che smista le richieste ai due worker: motore bot (Stockfish lite indebolito, `UCI_Elo` o scelta manuale) e motore analisi (Stockfish lite a piena forza, 2 linee, cache per FEN).

**engineClient (uno per worker)**

- `init()`: invia `uci`, imposta le opzioni (Hash 16 MB, Threads 1), aspetta `readyok`.
- `analyse(fen, { depth | movetime, multipv })`: restituisce le linee migliori, ciascuna con mossa UCI, punteggio (centipedoni o matto in N) e variante principale.
- `bestMove(fen, opzioni)`: restituisce la mossa scelta e le linee viste.
- `stop()`: interrompe la ricerca in corso.
- Una sola ricerca alla volta per worker. Ogni richiesta ha un id e una priorità; una richiesta più urgente manda `stop` a quella in corso. Un risultato che arriva per una posizione non più attuale viene scartato.
- Se il worker si blocca o va in errore, viene ricreato e la richiesta riprovata una volta.

**Priorità sul motore analisi:** coach dal vivo > suggerimento > revisione in background.

**Punteggi.** UCI dà il punteggio dal punto di vista di chi muove; `uci.ts` lo converte sempre dal punto di vista del Bianco. Il matto resta un tipo a parte (`{ mate: N }`), mai un numero finto.

**Tempi sul telefono (valori iniziali da tarare):**

| Uso | Limite di ricerca | Linee |
| --- | --- | --- |
| Coach dal vivo | profondità 12 o 400 ms | 2 |
| Suggerimento | profondità 14 | 1 |
| Revisione partita | profondità 14 per posizione | 2 |
| Mossa del bot | dal profilo del bot | da 1 a 8 |

L'analisi della posizione dopo la mossa N è anche il "prima" della mossa N+1: ogni posizione si analizza una volta sola. I risultati vanno in cache per FEN (in memoria e in IndexedDB), così la revisione riusa il lavoro fatto dal coach durante la partita.

## Bot con livelli Elo

La scala va da 400 a piena forza con due metodi: da 1320 in su si usa l'indebolimento nativo di Stockfish, sotto 1320 lo si costruisce a mano. Il limite non è una scelta nostra: in Stockfish l'opzione `UCI_Elo` accetta valori solo tra 1320 e 3190 ([wiki Stockfish](https://github.com/official-stockfish/Stockfish/wiki/UCI-&-Commands)).

| Elo | Metodo | Ricerca | Mossa casuale | Temperatura (punti Win%) |
| --- | --- | --- | --- | --- |
| 400 | Manuale | profondità 2, 8 linee | 9,5% | 11 |
| 600 | Manuale | profondità 3, 8 linee | 7% | 10 |
| 800 | Manuale | profondità 4, 6 linee | 9,5% | 11,7 |
| 1000 | Manuale | profondità 5, 6 linee | 6% | 9 |
| 1200 | Manuale | profondità 5, 5 linee | 5,5% | 8,5 |
| 1400 … 2800 (passi di 200) | Nativo: `UCI_LimitStrength` + `UCI_Elo` | 500 ms | — | — |
| Massimo | Piena forza | 1,5 s | — | — |

I numeri sotto 1320 sono stati tarati il 2026-12-07 con `scripts/tune.ts` (fase 6, vedi sotto): non sono più valori di partenza. I nomi dei bot sono originali e scritti in `profiles.ts`, con una riga di presentazione ciascuno.

**Scelta manuale della mossa (sotto 1320):**

1. Il motore bot analizza la posizione con la profondità e il numero di linee del profilo.
2. Con la probabilità "mossa casuale" il bot gioca una mossa legale a caso, preferendo catture e scacchi (così sbaglia come un principiante, non come un generatore casuale).
3. Altrimenti calcola per ogni linea la perdita in Win% rispetto alla migliore e sceglie con pesi proporzionali a exp(−perdita / temperatura).
4. Un matto in 1 disponibile viene giocato sempre da 800 in su.

**Comportamento umano per tutti i bot:**

- Attesa di 0,4–1,5 s prima di muovere, anche se il calcolo è più rapido.
- Nelle prime 6 mosse scelta tra le 3 linee migliori se perdono meno di 3 punti Win%, così le partite non si ripetono.
- Il casuale passa da un generatore con seme salvato nella partita, così un bug si può riprodurre.

**Taratura.** Uno script Node (fuori dall'app) fa giocare bot contro bot: due bot vicini nella scala devono finire intorno al 64% per il più forte, cioè circa 100 Elo di distacco. Il bot da 1400 fa da ancora per quelli manuali. Gli Elo di Stockfish sono tarati su partite tra motori, quindi l'app li presenta come "Elo indicativo", non come equivalenti a un punteggio online.

## Coach

Ogni mossa viene giudicata da quanta probabilità di vittoria fa perdere rispetto alla mossa migliore, non dai centipedoni grezzi: perdere un pedone in parità pesa molto, perderlo con un pezzo in più quasi nulla.

**Probabilità di vittoria (Win%)**, formula pubblica di Lichess ([pagina Accuracy](https://www.lichess.org/page/accuracy)), con cp = centipedoni dal punto di vista di chi muove:

```latex
\text{Win\%} = 50 + 50 \cdot \left( \frac{2}{1 + e^{-0.00368208 \cdot cp}} - 1 \right)
```

Matto a favore = 100, matto contro = 0.

**Perdita di una mossa** = Win% della linea migliore prima della mossa − Win% dopo la mossa giocata, entrambi dal punto di vista di chi ha mosso; sotto zero si conta 0 (rumore del motore).

**Categorie** (soglie iniziali, in punti Win%, costanti in un solo file per poterle tarare):

| Categoria | Condizione | Simbolo |
| --- | --- | --- |
| Libro | Mossa presente nell'elenco aperture, entro la 12ª semimossa | libro |
| Brillante | Migliore o eccellente, sacrifica almeno 2 punti di materiale, posizione non già vinta (Win% prima < 95) | !! |
| Grande | Migliore, e la seconda linea perde almeno 15 punti: era l'unica buona | ! |
| Migliore | Coincide con la prima linea del motore | stella |
| Eccellente | Perdita ≤ 2 | pollice |
| Buona | Perdita ≤ 5 | spunta |
| Imprecisione | Perdita ≤ 10 | ?! |
| Occasione persa | Win% prima ≥ 70 e perdita > 10, e l'avversario aveva appena fatto un Errore o una Svista | X |
| Errore | Perdita ≤ 20 | ? |
| Svista | Perdita > 20 | ?? |

Le regole si valutano dall'alto in basso, vince la prima vera. Brillante e Grande richiedono 2 linee sulla posizione precedente. (Scelta rispetto alla prima bozza: "Occasione persa" richiede l'errore dell'avversario, altrimenti ogni svista di chi sta vincendo sarebbe un'occasione persa. Implementato in `classify.ts` come `opponentJustErred`.)

**Spiegazioni** (`explain.ts`, regole fisse, nessuna IA esterna), prima regola vera:

1. Hai concesso un matto: "Ora il Nero ha matto in 3."
2. Avevi un matto: "C'era matto in 2 con Dh7+."
3. Perdi materiale: si gioca la variante dell'avversario per 4 semimosse e si confronta il materiale. "Perdi un cavallo dopo Axe5."
4. Non catturi: la migliore vinceva materiale. "Potevi prendere la torre con Cxf7."
5. Frase generica per categoria: "Buona. La migliore era Cf3."

**Sulla scacchiera:** icona della categoria sull'angolo della casella d'arrivo, freccia verde per la mossa migliore, freccia rossa per la minaccia dell'avversario quando la mossa è Errore o Svista.

**Modalità coach** (impostazioni): spento; solo errori (icona da Imprecisione in giù); sempre. Opzione "Mostra subito la migliore" oppure "Tocca per vederla". Dopo un Errore o una Svista compare **Riprova**: annulla la mossa e lascia ritentare.

**Precisione.** Per ogni mossa, con d = perdita in punti Win%, limitata tra 0 e 100:

```latex
\text{Precisione} = 103.1668 \cdot e^{-0.04354 \cdot d} - 3.1669
```

Per la partita, prima versione: media tra media aritmetica e media armonica delle precisioni delle mosse. Lichess aggiunge una media pesata per la volatilità su finestre mobili: è un miglioramento rimandato alla fase 6.

## Schermate e flussi

Sei schermate, pensate per una mano sola in verticale: la scacchiera occupa tutta la larghezza e i comandi stanno sotto, a portata di pollice.

1. **Home.** Pulsante grande "Gioca", elenco dei bot raggruppato per fascia (Principiante, Intermedio, Avanzato, Esperto) con nome, Elo e una riga di presentazione. Il bot consigliato è quello più vicino al tuo Elo stimato. Scelta colore (Bianco, Nero, Casuale) e modalità coach. Se c'è una partita interrotta, compare "Riprendi".
2. **Gioca.** In alto il bot, in basso tu, al centro la scacchiera con barra di valutazione opzionale. Sotto: fumetto del coach, elenco mosse scorrevole, pulsanti Annulla, Suggerimento, Riprova (solo dopo un errore), Gira scacchiera, Abbandona. Finestra di scelta per la promozione. Suoni per mossa, cattura, scacco e fine; vibrazione breve dove il telefono la supporta.
3. **Fine partita.** Riquadro con esito e motivo (matto, abbandono, stallo, ripetizione, 50 mosse, materiale insufficiente), precisione se già pronta, pulsanti Revisione, Rivincita, Cambia bot.
4. **Revisione.** Barra di avanzamento dell'analisi ("Analisi 23/58"), precisione tua e del bot, conteggio per categoria, grafico della valutazione toccabile. Scacchiera con frecce avanti/indietro e scorrimento laterale; per ogni mossa icona, spiegazione, freccia della migliore e "Vedi variante". Pulsante "Momenti chiave" che salta tra errori e sviste. "Riprova da qui" ripropone la posizione finché non trovi una mossa Eccellente o Migliore.
5. **Storico.** Elenco partite con data, bot, esito e precisione; tocco per aprire la revisione, scorrimento per eliminare, esportazione PGN con la condivisione del telefono.
6. **Impostazioni.** Tema scacchiera (3–4 combinazioni di colori), suoni, modalità coach, profondità analisi (Veloce, Normale, Profonda), barra di valutazione sì/no, cancellazione dati.

La partita in corso si salva dopo ogni mossa: chiudere l'app o perdere la connessione non fa perdere nulla.

## Dati e salvataggio

Tutto resta sul telefono, in un database IndexedDB con tre archivi: `games`, `engineCache`, `meta`. Lo schema parte dalla versione 1; ogni modifica alza la versione e aggiunge una migrazione.

**Partita (`games`)**

| Campo | Contenuto |
| --- | --- |
| id, createdAt | Identificativo univoco e data |
| botId, botElo | Bot affrontato e il suo Elo al momento |
| playerColor | Bianco o Nero |
| result, termination | 1-0 / 0-1 / ½-½ / in corso, e il motivo |
| pgn | Partita completa in formato standard |
| seed | Seme del casuale del bot |
| moves | Elenco mosse (tabella sotto) |
| accuracy | Precisione tua e del bot |
| analysisStatus | nessuna / parziale / completa |
| playerEloBefore, playerEloAfter | Il tuo Elo stimato prima e dopo |

**Mossa (dentro `moves`)**

| Campo | Contenuto |
| --- | --- |
| ply, by | Numero di semimossa, giocatore o bot |
| san, uci, fenAfter | Mossa in notazione italiana/standard e posizione risultante |
| timeMs | Tempo impiegato |
| winBefore, winAfter, loss | Win% e perdita, se analizzata |
| bestUci, bestSan, pv | Mossa migliore e variante |
| category, explanation | Categoria e frase del coach |

**Cache motore (`engineCache`)**: chiave = FEN + profondità, valore = linee trovate. Massimo 5.000 voci, si eliminano le più vecchie.

**Meta (`meta`)**: impostazioni, partita in corso, Elo stimato del giocatore.

**Elo stimato.** Parte da 800. Dopo ogni partita: atteso = 1 / (1 + 10^((Elo bot − Elo tuo) / 400)); nuovo Elo = Elo + K × (risultato − atteso), con risultato 1, 0,5 o 0. K = 40 per le prime 20 partite, poi 20. Le partite con mosse annullate o "Riprova" non contano.

## Fasi di lavoro per Sonnet

Sette fasi, una per sessione, ciascuna chiusa da una pull request: la fase successiva parte solo quando i criteri della precedente sono veri sul telefono.

Stato: la logica pura di fase 2 (bot, profili, scelta mossa) e di fase 3 (Win%, categorie, precisione), più il parsing UCI e l'Elo del giocatore, è già scritta e collaudata (41 test). Restano le parti che richiedono pacchetti: interfaccia, motore nel worker, regole di gioco (chess.js), salvataggio.

### Fase 0 – Fondamenta  (fatta)

Repository, Vite + React + TypeScript, manifest PWA, pubblicazione automatica su GitHub Pages con GitHub Actions, worker Stockfish caricato da `public/engine/`.

- [ ] L'indirizzo GitHub Pages si apre sul telefono e si installa sulla Home
- [ ] Una pagina di prova mostra la `bestmove` della posizione iniziale calcolata sul telefono

### Fase 1 – Partita base  (fatta)

Scacchiera, mosse con tocco e trascinamento, promozione, fine partita, avversario Stockfish fisso a 1400, annulla, gira scacchiera, salvataggio della partita in corso.

- [ ] Una partita intera fino al matto si gioca dal telefono senza errori
- [ ] Chiudendo e riaprendo l'app a metà partita si riprende dalla stessa posizione

### Fase 2 – Scala dei bot  (fatta)

`profiles.ts`, `strength.ts`, `chooseMove.ts` con casuale a seme, schermata Home con l'elenco dei bot, attesa "umana".

- [ ] Test: con lo stesso seme `chooseMove` restituisce sempre la stessa mossa
- [ ] Il bot da 400 lascia pezzi in presa in modo evidente, quello da 2800 non regala nulla

### Fase 3 – Coach dal vivo  (fatta)

`winChance.ts`, `classify.ts`, `explain.ts` (regole 1, 2 e 5), icone e frecce sulla scacchiera, modalità coach, Suggerimento, Riprova.

- [ ] Test con posizioni FEN fisse per ogni categoria da Migliore a Svista
- [ ] Sul telefono il giudizio compare entro 1 secondo dalla mossa

### Fase 4 – Revisione e storico  (fatta)

`reviewRunner.ts` con avanzamento, precisione, grafico, Momenti chiave, Riprova da qui, schermata Storico, esportazione PGN, Elo stimato.

- [ ] Una partita di 40 mosse viene analizzata in meno di 60 secondi sul telefono
- [ ] Riaprire una partita già analizzata non rilancia l'analisi

### Fase 5 – Rifiniture

Spiegazioni 3 e 4, categorie Grande, Brillante, Occasione persa e Libro, temi, suoni, funzionamento completo offline.

- [ ] In modalità aereo l'app si apre e si gioca una partita con coach
- [ ] Test per Brillante, Grande e Occasione persa con posizioni note

### Fase 6 – Taratura  (fatta per i bot manuali, 2026-12-07)

Script Node per le partite bot contro bot, ritocco di temperatura e mosse casuali sotto 1320, precisione con media pesata per volatilità, revisione delle soglie del coach.

- [x] Ogni bot manuale batte quello sotto di lui tra il 55% e il 75% delle volte su 100 partite (risultati qui sotto)
- [x] I valori scelti per i bot sono annotati qui con la data. Le soglie del coach non sono state toccate dalla taratura.

**Risultati della taratura dei bot (2026-12-07).** `npx tsx scripts/tune.ts --pairs 400:600,... --games 100 --parallel 4` (Stockfish vero, partite bot contro bot; il bot da 1400 è l'ancora). Percentuale di punti del bot più forte su 100 partite con i valori della tabella sopra:

| Coppia | Più forte | Patte |
| --- | --- | --- |
| 400 – 600 | 62,0% | 22 |
| 600 – 800 | 59,0% | 16 |
| 800 – 1000 | 69,0% | 8 |
| 1000 – 1200 | 65,0% | 10 |
| 1200 – 1400 | 69,0% | 8 |

Tutte nell'intervallo 55–75%. Note: ogni coppia ha 100 partite, quindi l'errore è di circa ±5 punti; i bot nativi (da 1400 in su) non sono stati ricontrollati con partite, si fidano degli Elo di Stockfish; i bot non sono stati ancora provati a mano sul telefono.

## Rischi, limiti e regole per chi implementa

Il rischio principale è il telefono stesso: memoria, batteria e sistema che chiude i processi in background. Ogni punto sotto ha la sua contromisura già decisa.

| Rischio | Effetto | Contromisura |
| --- | --- | --- |
| Il sistema sospende i worker con l'app in background | Al ritorno il motore non risponde | Controllo `isready` con timeout di 2 s, worker ricreato se serve |
| Revisione lunga | Telefono caldo, batteria | Revisione in pausa quando l'app non è visibile, ripresa al ritorno |
| Primo avvio | Scaricamento di motore e app | Service worker che mette tutto in cache: dal secondo avvio funziona offline |
| GitHub Pages pubblica sotto `/nome-repo/` | Motore o file non trovati | Percorso base configurato in Vite, percorso del worker relativo |
| Elo dei bot non uguali a quelli online | Aspettative sbagliate | Etichetta "Elo indicativo" e taratura in fase 6 |
| Soglie del coach troppo severe o morbide | Giudizi poco credibili | Tutte le soglie in un unico file di costanti |
| Spiegazione sbagliata in posizioni complicate | Il coach dice una cosa falsa | Se nessuna regola è certa, frase generica con la mossa migliore |

**Regole per Sonnet:**

- Ogni modifica all'architettura aggiorna `ARCHITECTURE.md` nella stessa pull request.
- Nessuna dipendenza oltre a quelle della tabella stack senza motivarla nella pull request.
- Tutti i testi visibili stanno in `i18n/it.ts`.
- In `core/` niente `Math.random`: il generatore a seme viene passato come parametro.
- Interfaccia pensata per 375 px di larghezza, aree toccabili di almeno 44 px.
- Nessun nome, icona, suono o bot copiato da chess.com o da altri siti.
- Prima di ogni pull request: `npm run build` e `npm test` senza errori.

## Fonti

- [Stockfish.js 19 – README](https://unpkg.com/stockfish@19.0.1/README.md): versioni del motore, dimensioni, header richiesti
- [Stockfish – UCI & Commands](https://github.com/official-stockfish/Stockfish/wiki/UCI-&-Commands): intervallo di `UCI_Elo`
- [Lichess – Accuracy](https://www.lichess.org/page/accuracy): formule di Win% e precisione
