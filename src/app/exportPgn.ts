import type { GameRecord } from '../core/storage/db';

/** Condivide il PGN con il telefono (foglio di condivisione) o, se non c'è, lo scarica come file. */
export async function exportPgn(game: GameRecord): Promise<void> {
  const name = `scacchi-solo-${new Date(game.createdAt).toISOString().slice(0, 10)}.pgn`;
  const file = new File([game.pgn], name, { type: 'application/x-chess-pgn' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Partita di Scacchi Solo' });
      return;
    }
  } catch {
    // condivisione annullata o non riuscita: si prova con il download
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
