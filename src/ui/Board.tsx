import { useEffect, useState, type CSSProperties } from 'react';
import { Chessboard } from 'react-chessboard';
import type { Color } from '../core/engine/uci';

interface BoardProps {
  fen: string;
  orientation: Color;
  /** Colore che può muovere ora con il dito; null = scacchiera bloccata. */
  movableColor: Color | null;
  targetsFrom: (square: string) => string[];
  /** Restituisce true se la mossa è stata accettata. */
  onMove: (from: string, to: string) => boolean;
  lastMove: { from: string; to: string } | null;
  checkSquare: string | null;
}

const LIGHT = '#f0d9b5';
const DARK = '#b58863';

/** Scacchiera con tocco (pezzo, poi casella) e trascinamento. */
export function Board({ fen, orientation, movableColor, targetsFrom, onMove, lastMove, checkSquare }: BoardProps) {
  const [selected, setSelected] = useState<string | null>(null);

  // Ogni nuova posizione azzera la selezione.
  useEffect(() => setSelected(null), [fen]);

  const targets = selected ? targetsFrom(selected) : [];

  const squareStyles: Record<string, CSSProperties> = {};
  if (lastMove) {
    squareStyles[lastMove.from] = { background: 'rgba(255, 213, 0, 0.35)' };
    squareStyles[lastMove.to] = { background: 'rgba(255, 213, 0, 0.5)' };
  }
  if (checkSquare) squareStyles[checkSquare] = { background: 'radial-gradient(circle, rgba(220,40,40,.9) 0%, rgba(220,40,40,0) 75%)' };
  if (selected) squareStyles[selected] = { background: 'rgba(40, 160, 110, 0.55)' };
  for (const t of targets) {
    squareStyles[t] = {
      ...squareStyles[t],
      backgroundImage: 'radial-gradient(circle, rgba(0,0,0,.3) 22%, rgba(0,0,0,0) 24%)',
    };
  }

  const ownPiece = (pieceType: string | undefined) => !!movableColor && pieceType?.[0] === movableColor;

  return (
    <div style={{ width: '100%', aspectRatio: '1', touchAction: 'none' }} data-testid="board">
      <Chessboard
        options={{
          position: fen,
          boardOrientation: orientation === 'w' ? 'white' : 'black',
          allowDragging: movableColor !== null,
          allowDrawingArrows: false,
          animationDurationInMs: 150,
          lightSquareStyle: { backgroundColor: LIGHT },
          darkSquareStyle: { backgroundColor: DARK },
          squareStyles,
          canDragPiece: ({ piece }) => ownPiece(piece.pieceType),
          onPieceDrag: ({ square }) => setSelected(square),
          onPieceDrop: ({ sourceSquare, targetSquare }) => {
            setSelected(null);
            if (!targetSquare || targetSquare === sourceSquare) return false;
            return onMove(sourceSquare, targetSquare);
          },
          onSquareClick: ({ piece, square }) => {
            if (!movableColor) return;
            if (selected && targets.includes(square)) {
              const from = selected;
              setSelected(null);
              onMove(from, square);
              return;
            }
            setSelected(ownPiece(piece?.pieceType) && square !== selected ? square : null);
          },
        }}
      />
    </div>
  );
}
