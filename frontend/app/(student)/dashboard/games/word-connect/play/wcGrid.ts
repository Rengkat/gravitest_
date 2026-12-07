import type { WordConnectSafeWord } from "@/lib/api/games";

// Pure helpers behind the board — direct ports of the original game's
// buildGrid() and sizeBoard(), kept free of React so they're easy to reason about.

export interface CellRef {
  wordIndex: number;
  /** Position of this cell within that word (0-based). */
  pos: number;
}

export interface GridCell {
  refs: CellRef[];
}

export interface BuiltGrid {
  rows: number;
  cols: number;
  cells: Array<Array<GridCell | null>>;
}

type Placed = Pick<WordConnectSafeWord, "index" | "dir" | "row" | "col" | "length">;

export function buildGrid(words: Placed[]): BuiltGrid {
  let rows = 0;
  let cols = 0;
  words.forEach((w) => {
    if (w.dir === "h") {
      rows = Math.max(rows, w.row + 1);
      cols = Math.max(cols, w.col + w.length);
    } else {
      rows = Math.max(rows, w.row + w.length);
      cols = Math.max(cols, w.col + 1);
    }
  });
  const cells: Array<Array<GridCell | null>> = Array.from({ length: rows }, () =>
    Array<GridCell | null>(cols).fill(null),
  );
  words.forEach((w) => {
    for (let i = 0; i < w.length; i++) {
      const r = w.dir === "h" ? w.row : w.row + i;
      const c = w.dir === "h" ? w.col + i : w.col;
      const cell = cells[r][c] ?? { refs: [] };
      cell.refs.push({ wordIndex: w.index, pos: i });
      cells[r][c] = cell;
    }
  });
  return { rows, cols, cells };
}

export interface TileSize {
  size: number;
  gap: number;
  fontRem: number;
}

/** Scales tiles down so any grid (up to ~10×10) fits the wooden board. */
export function computeTileSize(
  rows: number,
  cols: number,
  boardInnerWidth: number,
  viewportHeight: number,
): TileSize {
  const availW = boardInnerWidth > 0 ? boardInnerWidth : 380;
  const availH = Math.max(220, viewportHeight * 0.34);
  const gap = cols > 7 ? 3 : 4;
  const byWidth = (availW - gap * (cols - 1)) / cols;
  const byHeight = (availH - gap * (rows - 1)) / rows;
  const size = Math.max(26, Math.min(46, Math.floor(Math.min(byWidth, byHeight))));
  const fontRem = Math.max(0.75, Math.min(1.4, (size / 46) * 1.4));
  return { size, gap, fontRem };
}
