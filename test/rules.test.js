import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOARD, PIECES, SIZE, newGame, piecesLeft, placements, play, territory } from '../public/rules.js';

function fixture(cells, last = null) {
  const game = newGame(0);
  for (const [cell, player, shape = 'cross'] of cells) game.cells[cell] = { player, shape };
  game.last = last;
  return game;
}

test('the opening is free and the terrain is balanced', () => {
  assert.equal(SIZE, 5);
  assert.equal(placements(newGame()).cells.length, 25);
  for (let index = 0; index < SIZE; index++) {
    const row = BOARD.slice(index * SIZE, (index + 1) * SIZE);
    const column = BOARD.filter((_, cell) => cell % SIZE === index);
    assert.deepEqual(row.sort(), [0, 1, 2, 3, 4]);
    assert.deepEqual(column.sort(), [0, 1, 2, 3, 4]);
  }
});

test('the last piece opens its whole row and column or both diagonals', () => {
  const start = newGame(0);
  const crossed = play(start, 0, 0, 'cross');
  assert.deepEqual(placements(crossed), { rule: 'cross', cells: [1, 2, 3, 4, 5, 10, 15, 20] });
  assert.equal(play(crossed, 1, 6, 'slant'), null);
  assert.equal(play(crossed, 0, 20, 'slant'), null);
  assert.equal(play(crossed, 1, 0, 'slant'), null);
  assert.equal(play(crossed, 1, 20, 'invalid'), null);
  assert.equal(play(crossed, 1, 20, 'slant').last, 20);
  assert.equal(start.cells[0], null);
  assert.deepEqual(placements(play(start, 0, 0, 'slant')), {
    rule: 'slant', cells: [6, 12, 18, 24],
  });
  assert.deepEqual(placements(play(start, 0, 4, 'slant')).cells, [8, 12, 16, 20]);
});

test('occupied tiles permit jumping and a blocked direction opens the board', () => {
  const state = fixture([[0, 1, 'slant'], [6, 0], [12, 0], [18, 1]], 0);
  assert.deepEqual(placements(state).cells, [24]);
  state.cells[24] = { player: 0, shape: 'cross' };
  assert.equal(placements(state).rule, 'open');
  assert.equal(placements(state).cells.length, 20);
});

test('a contiguous line wins on each axis without wrapping across rows', () => {
  for (const [a, b, c, end] of [[0, 1, 2, 3], [0, 5, 10, 15], [0, 6, 12, 18], [3, 7, 11, 15]]) {
    const state = fixture([[a, 0], [b, 0], [c, 0]]);
    const won = play(state, 0, end, 'cross');
    assert.equal(won.result.reason, 'line');
    assert.equal(won.result.winner, 0);
    assert.deepEqual(new Set(won.result.cells), new Set([a, b, c, end]));
    assert.equal(play(won, 1, 24, 'cross'), null);
  }
  assert.equal(play(fixture([[3, 0], [4, 0], [5, 0]]), 0, 6, 'cross').result, null);
});

test('holding four tiles of one terrain wins without a line', () => {
  const state = fixture([[0, 0], [8, 0], [14, 0], [4, 0], [21, 1]]);
  const won = play(state, 0, 17, 'slant');
  assert.deepEqual(territory(won, 0), [1, 4, 0, 0, 0]);
  assert.deepEqual(won.result, { winner: 0, reason: 'terrain', cells: [0, 8, 14, 17] });
});

test('holding two tiles of each terrain does not end the game', () => {
  const claimed = [11, 18, 0, 14, 16, 10, 20, 6, 9];
  const state = fixture(claimed.map((cell, index) => [cell, 0, PIECES[index % 2]]));
  const next = play(state, 0, 15, 'slant');
  assert.deepEqual(territory(next, 0), [2, 2, 2, 2, 2]);
  assert.equal(next.result, null);
});

test('each player can spend six of a shape, then must use the other shape', () => {
  assert.deepEqual(piecesLeft(newGame(), 0), { cross: 6, slant: 6 });
  for (const used of PIECES) {
    const other = PIECES.find(piece => piece !== used);
    const state = fixture([0, 1, 2, 5, 6].map(cell => [cell, 0, used]));
    const sixth = play(state, 0, 7, used);
    assert.equal(sixth.result, null);
    assert.deepEqual(piecesLeft(sixth, 0), { [used]: 0, [other]: 6 });
    assert.deepEqual(piecesLeft(sixth, 1), { cross: 6, slant: 6 });

    const reply = play(sixth, 1, placements(sixth).cells[0], other);
    const cell = placements(reply).cells[0];
    assert.equal(play(reply, 0, cell, used), null);
    const next = play(reply, 0, cell, other);
    assert.deepEqual(piecesLeft(next, 0), { [used]: 0, [other]: 5 });
  }
});

test('both players can exhaust their reserves with one tile still empty', () => {
  const moves = [[22, 'slant'], [14, 'slant'], [2, 'cross'], [7, 'slant'], [19, 'slant'], [13, 'slant'],
    [21, 'cross'], [24, 'cross'], [4, 'cross'], [1, 'slant'], [5, 'slant'], [11, 'slant'],
    [3, 'cross'], [18, 'slant'], [12, 'cross'], [17, 'cross'], [16, 'slant'], [10, 'cross'],
    [0, 'cross'], [15, 'cross'], [20, 'slant'], [8, 'cross'], [9, 'slant'], [6, 'cross']];
  const game = moves.reduce((state, [cell, shape]) => play(state, state.turn, cell, shape), newGame(0));
  assert.deepEqual(game.result, { winner: null, reason: 'draw', cells: [] });
  assert.equal(game.cells.filter(cell => cell === null).length, 1);
  assert.deepEqual(placements(game).cells, []);
});
