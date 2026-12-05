# Scacchi Solo

App di scacchi per un solo giocatore (PWA, da usare dal telefono). Architettura completa nel documento
"Scacchi Solo – Architettura" (da esportare qui come `ARCHITECTURE.md`).

## Stato

Fatto, senza dipendenze esterne, con test (53 test, `npm test`; `npm run typecheck`):

- `src/core/engine/uci.ts`: lettura righe UCI, punteggio sempre dal punto di vista del Bianco
- `src/core/engine/engineClient.ts` + `enginePool.ts`: client del worker con coda per priorità, ricreazione
  del worker se tace, due motori (bot e analisi). Provato con un worker finto; non ancora con Stockfish vero.
- `src/core/chess/openings.ts`: elenco aperture, mosse "di libro" e nome (sequenze UCI)
- `src/core/analysis/`: `winChance`, `accuracy`, `classify`, `constants` (soglie in un solo file)
- `src/core/bot/`: `rng` (con seme), `profiles` (14 bot), `strength`, `chooseMove`
- `src/core/rating/playerElo.ts`

Da fare, in ordine (servono pacchetti e rete):

1. Fase 0: Vite + React + TypeScript, `vite-plugin-pwa`, GitHub Pages, `chess.js`, `zustand`, `idb`,
   `react-chessboard`, `stockfish` (file lite single-threaded in `public/engine/`)
2. Fasi 1-6 come da documento. Mancano ancora `game.ts` e `material.ts` (servono chess.js),
   `explain.ts`, `reviewRunner.ts`, `db.ts` (servono idb o IndexedDB reale), store, interfaccia, PWA.
   Quando si passa a Vitest, migrare gli import da `node:test` e lo script `test`.
3. Primo collaudo vero: far girare `engineClient` con il file `stockfish-19-lite-single.js` e verificare
   le righe `info` reali (formato multipv, mate) prima di costruirci sopra la partita.

## Regole

- In `core/` niente `Math.random` e niente import da React o dagli strati superiori.
- Tutti i testi visibili in `src/i18n/it.ts`.
- Una modifica all'architettura aggiorna `ARCHITECTURE.md` nella stessa pull request.
- Prima di ogni pull request: `npm run build` e `npm test` senza errori.

## Scelta rispetto al documento

`classifyMove`: "Occasione persa" scatta solo se l'avversario aveva appena fatto un Errore o una Svista
(`opponentJustErred`). Senza questa condizione ogni svista di chi sta vincendo diventava un'occasione persa.
