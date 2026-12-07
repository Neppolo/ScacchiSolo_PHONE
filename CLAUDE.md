# Scacchi Solo

App di scacchi per un solo giocatore (PWA, da usare dal telefono). Architettura completa nel documento
"Scacchi Solo – Architettura" (da esportare qui come `ARCHITECTURE.md`).

## Stato

Fatto (89 test con Vitest: `npm test`; `npm run typecheck`; `npm run build`):

- Fase 0: Vite + React + TypeScript, PWA (`vite-plugin-pwa`), workflow GitHub Pages (`.github/workflows/deploy.yml`),
  Stockfish 19 lite single-threaded in `public/engine/`. Pagina di prova del motore: indirizzo con `#prova`.
  `engineClient` collaudato con Stockfish vero (righe `info` con multipv e matto lette correttamente).
- Fase 1: partita contro Il Custode (1400, fisso), tocco e trascinamento, promozione, fine partita, annulla,
  gira, abbandona, salvataggio della partita in corso in IndexedDB (`core/storage/db.ts`) e "Riprendi".
- Fase 2: Home con la scala dei 14 bot per fasce (consigliato = più vicino a 800 Elo, finché non c'è l'Elo stimato),
  `core/bot/selectMove.ts` (scelta mossa per ogni profilo, varietà d'apertura, seme), attesa umana.
- Fasi 3-4: coach dal vivo (badge, frecce, Suggerimento, Riprova, modalità), revisione con grafico, Momenti chiave,
  Vedi variante, Riprova da qui, Storico, esportazione PGN, Elo stimato, Impostazioni.
- `core/`: `uci`, `engineClient`, `enginePool`, `openings`, `analysis/*`, `bot/*`, `rating/playerElo`, `chess/game.ts`

- Fase 5: categorie Grande/Brillante/Occasione persa/Libro, temi, suoni, funzionamento offline; modalità a due giocatori
  sullo stesso telefono (`features/pvp`).
- Fase 6: bot manuali (400–1200) tarati con `scripts/tune.ts` (`npx tsx scripts/tune.ts --pairs 400:600 --games 100 --parallel 4`),
  valori e risultati in ARCHITECTURE.md (2026-12-07).

Da fare: provare i bot sul telefono; ricontrollare con partite i bot nativi se serve.

## Regole

- In `core/` niente `Math.random` e niente import da React o dagli strati superiori.
- Tutti i testi visibili in `src/i18n/it.ts`.
- Una modifica all'architettura aggiorna `ARCHITECTURE.md` nella stessa pull request.
- Prima di ogni pull request: `npm run build` e `npm test` senza errori.

## Scelta rispetto al documento

`classifyMove`: "Occasione persa" scatta solo se l'avversario aveva appena fatto un Errore o una Svista
(`opponentJustErred`). Senza questa condizione ogni svista di chi sta vincendo diventava un'occasione persa.
