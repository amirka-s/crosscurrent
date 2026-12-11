import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOARD, PIECES, newGame, piecesLeft, placements, play, territory } from '../public/rules.js';

function fixture(cells, last = null) {
  const game = newGame(0);
  for (const [cell, player, shape = 'cross'] of cells) game.cells[cell] = { player, shape };
  game.last = last;
  return game;
}

test('the opening is free and the terrain is balanced', () => {
  assert.equal(placements(newGame()).cells.length, 36);
  assert.deepEqual(BOARD, BOARD.slice().reverse());
  assert.deepEqual([0, 1, 2].map(terrain => BOARD.filter(tile => tile === terrain).length), [12, 12, 12]);
});

test('the last piece chooses the opponent’s direction and the range is two tiles', () => {
  const start = newGame(0);
  const crossed = play(start, 0, 14, 'cross');
  assert.deepEqual(placements(crossed), { rule: 'cross', cells: [2, 8, 12, 13, 15, 16, 20, 26] });
  assert.equal(play(crossed, 1, 21, 'slant'), null);
  assert.equal(play(crossed, 0, 15, 'slant'), null);
  assert.equal(play(crossed, 1, 14, 'slant'), null);
  assert.equal(play(crossed, 1, 15, 'invalid'), null);
  assert.equal(start.cells[14], null);
  assert.deepEqual(placements(play(start, 0, 14, 'slant')), {
    rule: 'slant', cells: [0, 4, 7, 9, 19, 21, 24, 28],
  });
});

test('occupied tiles permit jumping and a blocked direction opens the board', () => {
  const state = fixture([[0, 1, 'slant'], [7, 0]], 0);
  assert.deepEqual(placements(state).cells, [14]);
  state.cells[14] = { player: 0, shape: 'cross' };
  assert.equal(placements(state).rule, 'open');
  assert.equal(placements(state).cells.length, 33);
});

test('a contiguous line wins on each axis without wrapping across rows', () => {
  for (const [a, b, c, end] of [[0, 1, 2, 3], [0, 6, 12, 18], [0, 7, 14, 21], [3, 8, 13, 18]]) {
    const state = fixture([[a, 0], [b, 0], [c, 0]]);
    const won = play(state, 0, end, 'cross');
    assert.equal(won.result.reason, 'line');
    assert.equal(won.result.winner, 0);
    assert.deepEqual(new Set(won.result.cells), new Set([a, b, c, end]));
    assert.equal(play(won, 1, 35, 'cross'), null);
  }
  assert.equal(play(fixture([[4, 0], [5, 0], [6, 0]]), 0, 7, 'cross').result, null);
});

test('holding four tiles of one terrain wins without a line', () => {
  const state = fixture([[0, 0], [7, 0], [14, 0], [4, 0], [35, 1]]);
  const won = play(state, 0, 3, 'slant');
  assert.deepEqual(territory(won, 0), [4, 0, 1]);
  assert.deepEqual(won.result, { winner: 0, reason: 'terrain', cells: [0, 3, 7, 14] });
});

test('holding two tiles of each terrain does not end the game', () => {
  const state = fixture([[0, 0], [7, 0], [1, 0], [8, 0], [2, 0], [6, 1]]);
  const next = play(state, 0, 9, 'slant');
  assert.deepEqual(territory(next, 0), [2, 2, 2]);
  assert.equal(next.result, null);
});

test('each player can spend six of a shape, then must use the other shape', () => {
  assert.deepEqual(piecesLeft(newGame(), 0), { cross: 6, slant: 6 });
  for (const used of PIECES) {
    const other = PIECES.find(piece => piece !== used);
    const state = fixture([0, 1, 2, 7, 8].map(cell => [cell, 0, used]));
    const sixth = play(state, 0, 9, used);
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
