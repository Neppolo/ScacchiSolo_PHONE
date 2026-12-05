# Scacchi Solo

App di scacchi per un solo giocatore (PWA, da usare dal telefono). Architettura completa nel documento
"Scacchi Solo – Architettura" (da esportare qui come `ARCHITECTURE.md`).

## Stato

Fatto, senza dipendenze esterne, con test (41 test, `npm test`; `npm run typecheck`):

- `src/core/engine/uci.ts`: lettura righe UCI, punteggio sempre dal punto di vista del Bianco
- `src/core/analysis/`: `winChance`, `accuracy`, `classify`, `constants` (soglie in un solo file)
- `src/core/bot/`: `rng` (con seme), `profiles` (14 bot), `strength`, `chooseMove`
- `src/core/rating/playerElo.ts`

Da fare, in ordine (servono pacchetti e rete):

1. Fase 0: Vite + React + TypeScript, `vite-plugin-pwa`, GitHub Pages, `chess.js`, `zustand`, `idb`,
   `react-chessboard`, `stockfish` (file lite single-threaded in `public/engine/`)
2. Fasi 1-6 come da documento. In fase 3 mancano ancora `explain.ts` e `openings.ts`,
   `engineClient.ts` e `enginePool.ts` (fase 1), `db.ts` (fase 1).

## Regole

- In `core/` niente `Math.random` e niente import da React o dagli strati superiori.
- Tutti i testi visibili in `src/i18n/it.ts`.
- Una modifica all'architettura aggiorna `ARCHITECTURE.md` nella stessa pull request.
- Prima di ogni pull request: `npm run build` e `npm test` senza errori.

## Scelta rispetto al documento

`classifyMove`: "Occasione persa" scatta solo se l'avversario aveva appena fatto un Errore o una Svista
(`opponentJustErred`). Senza questa condizione ogni svista di chi sta vincendo diventava un'occasione persa.
