export const SIZE = 6;
export const TERRAINS = ['sand', 'reef', 'deep'];
export const TERRAIN_GOAL = 4;
export const TERRAIN_SYMBOLS = ['·', '∶', '≈'];
export const PIECES = ['cross', 'slant'];
export const PIECES_PER_SHAPE = 6;
export const PLAYERS = ['Ember', 'Drift'];

// Both halves share the same mix under a half-turn.
export const BOARD = [
  0, 1, 2, 0, 2, 1,
  2, 0, 1, 2, 1, 0,
  1, 2, 0, 1, 0, 2,
  2, 0, 1, 0, 2, 1,
  0, 1, 2, 1, 0, 2,
  1, 2, 0, 2, 1, 0,
];

export function newGame(first = Math.random() < 0.5 ? 0 : 1) {
  return { cells: BOARD.map(() => null), turn: first, last: null, result: null };
}

export function piecesLeft(game, player) {
  const left = { cross: PIECES_PER_SHAPE, slant: PIECES_PER_SHAPE };
  for (const piece of game.cells) {
    if (piece?.player === player) left[piece.shape]--;
  }
  return left;
}

export function territory(game, player) {
  const counts = [0, 0, 0];
  game.cells.forEach((piece, cell) => {
    if (piece?.player === player) counts[BOARD[cell]]++;
  });
  return counts;
}

export function placements(game) {
  if (game.result) return { cells: [], rule: 'finished' };
  const empty = game.cells.flatMap((piece, cell) => piece === null ? [cell] : []);
  if (game.last === null) return { cells: empty, rule: 'opening' };

  const shape = game.cells[game.last].shape;
  const inRange = empty.filter(cell => {
    const rows = Math.abs(Math.floor(cell / SIZE) - Math.floor(game.last / SIZE));
    const columns = Math.abs(cell % SIZE - game.last % SIZE);
    return Math.max(rows, columns) <= 2 &&
      (shape === 'cross' ? rows === 0 || columns === 0 : rows === columns);
  });
  return inRange.length ? { cells: inRange, rule: shape } : { cells: empty, rule: 'open' };
}

function winningLine(cells, last, player) {
  const row = Math.floor(last / SIZE);
  const column = last % SIZE;
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const line = [last];
    for (const sign of [-1, 1]) {
      for (let step = 1; step < SIZE; step++) {
        const r = row + dr * step * sign;
        const c = column + dc * step * sign;
        const cell = r * SIZE + c;
        if (r < 0 || r >= SIZE || c < 0 || c >= SIZE || cells[cell]?.player !== player) break;
        line.push(cell);
      }
    }
    if (line.length >= 4) return line;
  }
  return [];
}

export function play(game, player, cell, shape) {
  if (game.result || player !== game.turn || !PIECES.includes(shape) ||
      piecesLeft(game, player)[shape] <= 0 || !placements(game).cells.includes(cell)) return null;

  const cells = game.cells.slice();
  cells[cell] = { player, shape };
  const next = { cells, turn: 1 - player, last: cell, result: null };
  const line = winningLine(cells, cell, player);
  const terrain = BOARD[cell];
  if (line.length) {
    next.result = { winner: player, reason: 'line', cells: line };
  } else if (territory(next, player)[terrain] >= TERRAIN_GOAL) {
    next.result = { winner: player, reason: 'terrain', cells: cells.flatMap((piece, i) =>
      piece?.player === player && BOARD[i] === terrain ? [i] : []) };
  } else if (cells.filter(Boolean).length === 2 * PIECES.length * PIECES_PER_SHAPE) {
    next.result = { winner: null, reason: 'draw', cells: [] };
  }
  return next;
}
