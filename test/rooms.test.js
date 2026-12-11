import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../server.js';

async function start(t) {
  const server = await createApp();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  return async (path, { method = 'GET', token, body } = {}) => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: {
        ...(token && { authorization: `Bearer ${token}` }),
        ...(body && { 'content-type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
    });
    return { status: response.status, data: await response.json() };
  };
}

const newToken = () => randomBytes(16).toString('hex');
const post = (body, token) => ({ method: 'POST', body, token });

test('room credentials protect both seats and only one guest can claim the invite', async t => {
  const request = await start(t);
  const created = await request('/api/rooms', post({}));
  assert.equal(created.status, 201);
  const { id, token, invite, revision } = created.data;
  const path = `/api/rooms/${id}`;
  assert.equal((await request(path)).status, 403);
  assert.equal((await request(`${path}/move`, post({ cell: 0, shape: 'cross', revision }, token))).status, 409);
  assert.equal((await request(`${path}/join`, post({ invite: newToken() }, newToken()))).status, 403);

  const candidates = [newToken(), newToken()];
  const claims = await Promise.all(candidates.map(candidate => request(`${path}/join`, post({ invite }, candidate))));
  assert.deepEqual(claims.map(claim => claim.status).sort(), [200, 409]);
  const guestIndex = claims.findIndex(claim => claim.status === 200);
  const guest = candidates[guestIndex];
  assert.equal((await request(path, { token: candidates[1 - guestIndex] })).status, 403);
  assert.equal(claims[guestIndex].data.invite, null);
  assert.equal(claims[guestIndex].data.seat, 1);
  const retry = await request(`${path}/join`, post({ invite }, guest));
  assert.equal(retry.status, 200);
  assert.equal(retry.data.revision, claims[guestIndex].data.revision);
  assert.equal((await request(path, { token })).data.invite, null);
});

test('both players share a completed match and can vote concurrently for a rematch', async t => {
  const request = await start(t);
  const { data: host } = await request('/api/rooms', post({}));
  const path = `/api/rooms/${host.id}`;
  const tokens = [host.token, newToken()];
  const joined = await request(`${path}/join`, post({ invite: host.invite }, tokens[1]));
  assert.equal(joined.status, 200);
  let room = joined.data;
  const first = room.game.turn;
  const second = 1 - first;
  const move = (cell, shape, seat, revision = room.revision) => request(`${path}/move`, post({ cell, shape, revision }, tokens[seat]));
  assert.equal((await move(17, 'cross', second)).status, 409);
  assert.equal((await move(17, 'cross', first, host.revision)).status, 409);
  const moves = [[17, 'cross'], [12, 'cross'], [11, 'cross'], [16, 'cross'], [21, 'cross'], [20, 'slant'], [4, 'slant'], [8, 'slant']];
  for (const [i, [cell, shape]] of moves.entries()) {
    const played = await move(cell, shape, (first + i) % 2);
    assert.equal(played.status, 200);
    room = played.data;
  }
  assert.equal(room.game.result.winner, second);
  assert.equal(room.game.result.reason, 'line');
  assert.deepEqual((await request(path, { token: tokens[0] })).data.game, room.game);
  assert.equal((await move(0, 'cross', first)).status, 409);

  const votes = await Promise.all(tokens.map(token => request(`${path}/rematch`, post({ round: room.round }, token))));
  assert.deepEqual(votes.map(vote => vote.status), [200, 200]);
  const { data: next } = await request(path, { token: tokens[0] });
  assert.equal(next.round, 2);
  assert.equal(next.game.turn, second);
  assert.equal(next.game.cells.filter(Boolean).length, 0);
  assert.deepEqual(next.rematch, [false, false]);
  assert.equal((await move(0, 'cross', second)).status, 409);
});

test('the room rejects a seventh piece of one shape and accepts the other shape', async t => {
  const request = await start(t);
  const { data: host } = await request('/api/rooms', post({}));
  const path = `/api/rooms/${host.id}`;
  const tokens = [host.token, newToken()];
  const joined = await request(`${path}/join`, post({ invite: host.invite }, tokens[1]));
  assert.equal(joined.status, 200);
  let room = joined.data;
  const move = (cell, shape) => request(`${path}/move`, post({ cell, shape, revision: room.revision }, tokens[room.game.turn]));
  const moves = [[22, 'cross'], [24, 'cross'], [9, 'cross'], [5, 'slant'], [23, 'cross'], [18, 'slant'],
    [0, 'cross'], [20, 'slant'], [12, 'cross'], [7, 'cross'], [8, 'cross'], [3, 'slant']];
  for (const [cell, shape] of moves) {
    const played = await move(cell, shape);
    assert.equal(played.status, 200);
    room = played.data;
  }
  assert.equal((await move(11, 'cross')).status, 409);
  const switched = await move(11, 'slant');
  assert.equal(switched.status, 200);
  assert.deepEqual(switched.data.game.cells[11], { player: room.game.turn, shape: 'slant' });
});
