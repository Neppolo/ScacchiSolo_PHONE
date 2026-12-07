import { useEffect, useState, type CSSProperties } from 'react';
import { Chessboard } from 'react-chessboard';
import type { Color } from '../core/engine/uci';
import { itCoach } from '../i18n/it';
import type { Category } from '../core/analysis/classify';
import { themeById } from './themes';
import { useSettings } from '../store/settingsStore';

export interface BoardArrow {
  from: string;
  to: string;
  color: string;
}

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
  arrows?: BoardArrow[];
  /** Icona della categoria sull'angolo di una casella. */
  badge?: { square: string; category: Category } | null;
}

export const ARROW_GREEN = 'rgba(40, 170, 90, 0.85)';
export const ARROW_RED = 'rgba(220, 50, 50, 0.8)';

/** Scacchiera con tocco (pezzo, poi casella) e trascinamento. */
export function Board({ fen, orientation, movableColor, targetsFrom, onMove, lastMove, checkSquare, arrows = [], badge = null }: BoardProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const theme = themeById(useSettings((s) => s.theme));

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
  const cat = badge ? itCoach.categories[badge.category] : null;

  return (
    <div style={{ width: '100%', aspectRatio: '1', touchAction: 'none' }} data-testid="board">
      <Chessboard
        options={{
          position: fen,
          boardOrientation: orientation === 'w' ? 'white' : 'black',
          allowDragging: movableColor !== null,
          allowDrawingArrows: false,
          animationDurationInMs: 150,
          lightSquareStyle: { backgroundColor: theme.light },
          darkSquareStyle: { backgroundColor: theme.dark },
          squareStyles,
          arrows: arrows.map((a) => ({ startSquare: a.from, endSquare: a.to, color: a.color })),
          squareRenderer: ({ square, children }) => (
            <div style={{ position: 'relative', width: '100%', height: '100%' }}>
              {children}
              {badge && cat && square === badge.square && (
                <span
                  data-testid="badge"
                  aria-label={cat.label}
                  style={{
                    position: 'absolute',
                    top: -2,
                    right: -2,
                    minWidth: '36%',
                    height: '36%',
                    borderRadius: 999,
                    background: cat.color,
                    color: '#fff',
                    fontSize: 'min(3.4vw, 15px)',
                    fontWeight: 800,
                    display: 'grid',
                    placeItems: 'center',
                    zIndex: 20,
                    boxShadow: '0 1px 3px rgba(0,0,0,.5)',
                    pointerEvents: 'none',
                  }}
                >
                  {cat.symbol}
                </span>
              )}
            </div>
          ),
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
