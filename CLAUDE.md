# Scacchi Solo

App di scacchi per un solo giocatore (PWA, da usare dal telefono). Architettura completa nel documento
"Scacchi Solo – Architettura" (da esportare qui come `ARCHITECTURE.md`).

## Stato

Fatto (64 test con Vitest: `npm test`; `npm run typecheck`; `npm run build`):

- Fase 0: Vite + React + TypeScript, PWA (`vite-plugin-pwa`), workflow GitHub Pages (`.github/workflows/deploy.yml`),
  Stockfish 19 lite single-threaded in `public/engine/`. Pagina di prova del motore: indirizzo con `#prova`.
  `engineClient` collaudato con Stockfish vero (righe `info` con multipv e matto lette correttamente).
- Fase 1: partita contro Il Custode (1400, fisso), tocco e trascinamento, promozione, fine partita, annulla,
  gira, abbandona, salvataggio della partita in corso in IndexedDB (`core/storage/db.ts`) e "Riprendi".
- `core/`: `uci`, `engineClient`, `enginePool`, `openings`, `analysis/*`, `bot/*`, `rating/playerElo`, `chess/game.ts`

Da fare, in ordine: fase 2 (schermata Home con la scala dei bot, scelta mossa manuale sotto 1320 nello store),
fase 3 (coach dal vivo), fase 4 (revisione e storico), fase 5, fase 6. Mancano `material.ts`, `explain.ts`,
`reviewRunner.ts`, stile e suoni. Il pacchetto `tsx` non serve più (test con Vitest).

## Regole

- In `core/` niente `Math.random` e niente import da React o dagli strati superiori.
- Tutti i testi visibili in `src/i18n/it.ts`.
- Una modifica all'architettura aggiorna `ARCHITECTURE.md` nella stessa pull request.
- Prima di ogni pull request: `npm run build` e `npm test` senza errori.

## Scelta rispetto al documento

`classifyMove`: "Occasione persa" scatta solo se l'avversario aveva appena fatto un Errore o una Svista
(`opponentJustErred`). Senza questa condizione ogni svista di chi sta vincendo diventava un'occasione persa.
