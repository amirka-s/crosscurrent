import { randomBytes, timingSafeEqual } from 'node:crypto';
import { newGame, play } from './public/rules.js';

const secret = () => randomBytes(16).toString('hex');
const hex = /^[a-f0-9]{32}$/;
const idleLimit = 3 * 60 * 60 * 1000;
const roomLimit = 32;

function matches(a, b) {
  return typeof a === 'string' && hex.test(a) && b !== null &&
    timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function readJson(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') {
    throw new RequestError(415, 'Send a JSON request.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 1024) {
      req.resume();
      throw new RequestError(413, 'Request is too large.');
    }
    chunks.push(chunk);
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  }
  throw new RequestError(400, 'Send a JSON object.');
}

function snapshot(room, seat) {
  return {
    id: room.id,
    seat,
    ready: room.seats[1] !== null,
    invite: seat === 0 && room.seats[1] === null ? room.invite : null,
    game: room.game,
    revision: room.revision,
    round: room.round,
    rematch: room.rematch,
  };
}

export function roomHandler() {
  const rooms = new Map();

  function touch(room) {
    room.activity = Date.now();
    room.revision++;
  }

  return async (req, res, path) => {
    try {
      if (req.method === 'POST' && path === '/api/rooms') {
        await readJson(req);
        const now = Date.now();
        for (const [id, room] of rooms) {
          if (now - room.activity >= idleLimit) rooms.delete(id);
        }
        if (rooms.size >= roomLimit) throw new RequestError(503, 'All rooms are in use. Try again later.');
        const token = secret();
        const game = newGame();
        const room = {
          id: secret(), invite: secret(), seats: [token, null], game, first: game.turn,
          revision: 0, round: 1, rematch: [false, false], activity: now,
        };
        rooms.set(room.id, room);
        return json(res, 201, { token, ...snapshot(room, 0) });
      }

      const route = /^\/api\/rooms\/([a-f0-9]{32})(?:\/(join|move|rematch))?$/.exec(path);
      if (!route) throw new RequestError(404, 'Room not found.');
      const [, id, action] = route;
      if (req.method !== (action ? 'POST' : 'GET')) throw new RequestError(405, 'Method not allowed.');
      const body = action ? await readJson(req) : null;
      const room = rooms.get(id);
      if (!room || Date.now() - room.activity >= idleLimit) {
        rooms.delete(id);
        throw new RequestError(404, 'This room has closed. Create a new room to play.');
      }
      const token = /^Bearer ([a-f0-9]{32})$/.exec(req.headers.authorization ?? '')?.[1];
      if (action === 'join') {
        const { invite } = body;
        if (!token || !matches(invite, room.invite) || matches(token, room.seats[0])) {
          throw new RequestError(403, 'This invite is invalid.');
        }
        if (room.seats[1] === null) {
          room.seats[1] = token;
          touch(room);
        } else if (!matches(token, room.seats[1])) {
          throw new RequestError(409, 'Your friend needs a new invite. This one has already been used.');
        }
        return json(res, 200, snapshot(room, 1));
      }

      const seat = room.seats.findIndex(key => matches(token, key));
      if (seat === -1) throw new RequestError(403, 'This browser does not have a seat in this room.');
      if (!action) return json(res, 200, snapshot(room, seat));
      if (room.seats[1] === null) throw new RequestError(409, 'Wait for your friend to join.');
      if (action === 'move') {
        if (body.revision !== room.revision) throw new RequestError(409, 'The board changed. Try again.');
        const next = play(room.game, seat, body.cell, body.shape);
        if (!next) throw new RequestError(409, 'That move is unavailable.');
        room.game = next;
        touch(room);
      } else {
        if (!room.game.result || body.round !== room.round) throw new RequestError(409, 'Finish this round first.');
        if (!room.rematch[seat]) {
          room.rematch[seat] = true;
          if (room.rematch.every(Boolean)) {
            room.round++;
            room.game = newGame((room.first + room.round - 1) % 2);
            room.rematch = [false, false];
          }
          touch(room);
        }
      }
      return json(res, 200, snapshot(room, seat));
    } catch (error) {
      if (error instanceof RequestError) return json(res, error.status, { error: error.message });
      if (req.destroyed) return;
      console.error('Room request failed', error);
      return json(res, 500, { error: 'The room request failed. Try again.' });
    }
  };
}
