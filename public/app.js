import {
  BOARD, SIZE, TERRAINS, TERRAIN_GOAL, TERRAIN_SYMBOLS, PLAYERS, PIECES,
  newGame, piecesLeft, placements, play, territory,
} from './rules.js';
import { currentLink, guestToken, inviteUrl, requestRoom, roomLink, savedToken, saveToken } from './online.js';

const shapeSymbol = { cross: '+', slant: '×' };
const description = {
  opening: 'Pick any empty tile to start.',
  cross: 'Play anywhere in the same row or column.',
  slant: 'Play anywhere on either diagonal.',
  open: 'Any empty tile is open now.',
};
const resultDescription = {
  line: 'Four pieces in a straight line.',
  terrain: 'Four tiles of the same color.',
  draw: 'Both players have used all their pieces.',
};
const byId = id => document.getElementById(id);
const board = byId('board');
const marker = byId('turn-marker');
const title = byId('turn-title');
const detail = byId('turn-description');
const mode = byId('mode');
const message = byId('message');
const inviteField = byId('invite-field');
const inviteInput = byId('invite-url');
const resultActions = byId('result-actions');
const buttons = Object.fromEntries(['online', 'restart', 'join', 'invite', 'rematch', 'leave'].map(id => [id, byId(id)]));
const newGameButton = byId('new-game');
const pieceButtons = [...document.querySelectorAll('[data-shape]')];
const scoreRows = [byId('score-0'), byId('score-1')];
const supplyRows = [byId('supply-0'), byId('supply-1')];
const emptyGame = newGame(0);
let localGame = newGame();
let localFirst = localGame.turn;
let shape = 'cross';
let session = null;
let localMessage = '';

const tiles = BOARD.map((terrain, cell) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.classList.add('tile', 'terrain', `terrain-${terrain}`);
  button.addEventListener('click', () => place(cell));
  const symbol = document.createElement('span');
  symbol.className = 'terrain-symbol';
  symbol.textContent = TERRAIN_SYMBOLS[terrain];
  symbol.setAttribute('aria-hidden', 'true');
  const stone = document.createElement('span');
  stone.className = 'stone';
  stone.setAttribute('aria-hidden', 'true');
  button.append(symbol, stone);
  board.append(button);
  return { button, stone };
});

function canPlay() {
  if (!session) return !localGame.result;
  const { room, busy, reconnecting, closed } = session;
  return room?.ready && !room.game.result && room.seat === room.game.turn && !busy && !reconnecting && !closed;
}

function place(cell) {
  if (!canPlay()) return;
  const game = session?.room?.game ?? localGame;
  if (!placements(game).cells.includes(cell)) return;
  if (session) {
    void act(session, 'move', { cell, shape, revision: session.room.revision });
  } else {
    localGame = play(localGame, localGame.turn, cell, shape);
    render();
  }
}

function turnText(game) {
  if (session?.closed) return ['Room closed', 'Return to local play to start another room.'];
  if (session?.reconnecting) return ['Reconnecting…', 'Checking for the latest move.'];
  if (session && !session.room && session.busy) return ['Opening room…', 'Connecting to the game server.'];
  if (session && !session.room) {
    return session.invite
      ? ['You’re invited', 'Join as Drift to start the match.']
      : ['Room unavailable', 'Return to local play to start another room.'];
  }
  if (session?.room && !session.room.ready) return ['Waiting for your friend', 'Copy the invite and send it to them.'];
  if (game.result) {
    const { winner, reason } = game.result;
    return [winner === null ? 'Draw' : `${PLAYERS[winner]} wins`, resultDescription[reason]];
  }
  const player = PLAYERS[game.turn];
  const heading = session?.room?.seat === game.turn ? `Your turn · ${player}` : `${player}’s turn`;
  return [heading, description[placements(game).rule]];
}

function render() {
  const room = session?.room;
  const game = session ? (room?.game ?? emptyGame) : localGame;
  const playable = canPlay();
  const reserves = PLAYERS.map((_, owner) => piecesLeft(game, owner));
  const available = reserves[room?.seat ?? game.turn];
  if (playable && available[shape] === 0) shape = PIECES.find(piece => available[piece] > 0);
  const legal = playable ? placements(game).cells : [];
  const result = game.result;
  const player = result ? result.winner : game.turn;
  const [heading, instructions] = turnText(game);
  if (title.textContent !== heading) title.textContent = heading;
  if (detail.textContent !== instructions) detail.textContent = instructions;
  marker.className = session && !room?.ready ? 'turn-marker' : `turn-marker player-${player}`;
  mode.textContent = room ? `You’re ${PLAYERS[room.seat]}` : session ? 'Online' : 'Local play';

  tiles.forEach(({ button, stone }, cell) => {
    const piece = game.cells[cell];
    const open = legal.includes(cell);
    const coordinate = `${'ABCDE'[cell % SIZE]}${Math.floor(cell / SIZE) + 1}`;
    const occupant = piece ? `${PLAYERS[piece.player]} ${piece.shape}` : open ? 'open' : 'unavailable';
    button.setAttribute('aria-label', `${coordinate}, ${TERRAINS[BOARD[cell]]}, ${occupant}`);
    button.setAttribute('aria-disabled', String(!open));
    button.classList.toggle('legal', open);
    button.classList.toggle('last', cell === game.last);
    button.classList.toggle('winning', result?.cells.includes(cell) ?? false);
    stone.hidden = !piece;
    stone.className = piece ? `stone player-${piece.player}` : 'stone';
    stone.textContent = piece ? shapeSymbol[piece.shape] : '';
  });

  pieceButtons.forEach(button => {
    button.disabled = !playable || available[button.dataset.shape] === 0;
    button.setAttribute('aria-pressed', String(button.dataset.shape === shape));
  });
  scoreRows.forEach((row, owner) => {
    territory(game, owner).forEach((count, terrain) => {
      row.cells[terrain + 1].textContent = count;
      row.cells[terrain + 1].classList.toggle('held', count >= TERRAIN_GOAL);
    });
  });
  supplyRows.forEach((row, owner) => {
    PIECES.forEach((piece, column) => {
      row.cells[column + 1].textContent = reserves[owner][piece];
    });
  });

  buttons.online.hidden = Boolean(session);
  buttons.restart.hidden = Boolean(session || result);
  buttons.leave.hidden = !session;
  buttons.leave.disabled = Boolean(session?.busy);
  buttons.join.hidden = !session?.invite || Boolean(room || session.closed);
  buttons.join.disabled = Boolean(session?.busy);
  buttons.invite.hidden = !room?.invite || Boolean(session?.closed);
  inviteField.hidden = buttons.invite.hidden || !session?.showInvite;
  resultActions.hidden = !result || Boolean(session?.closed);
  const voted = room?.rematch[room.seat];
  newGameButton.disabled = Boolean(session?.busy || session?.reconnecting);
  buttons.rematch.disabled = Boolean(voted || newGameButton.disabled);
  buttons.rematch.textContent = voted ? 'Waiting for rematch' : 'Rematch';
  const notice = session ? session.notice : localMessage;
  if (message.textContent !== (notice ?? '')) message.textContent = notice ?? '';
  message.hidden = !notice;
}

function acceptRoom(current, snapshot) {
  if (session !== current || (current.room && current.room.revision > snapshot.revision)) return;
  if (!current.room) roomLink(`#room=${snapshot.id}`);
  if (current.room?.round !== snapshot.round) shape = 'cross';
  if (snapshot.ready && !current.room?.ready) current.notice = '';
  current.room = snapshot;
  current.reconnecting = false;
}

function failRoom(current, error, reading = false) {
  if (session !== current) return;
  if (reading && error.status === 403 && current.invite && !current.room) {
    current.reconnecting = false;
    current.notice = '';
    return;
  }
  if (error.status === 404 || (error.status === 403 && (current.room || reading))) current.closed = true;
  const transient = !error.status || error.status === 408 || error.status === 429 || error.status >= 500;
  current.reconnecting = Boolean(!current.closed && (current.room || reading) && transient);
  current.notice = error.status ? error.message : 'Connection interrupted. Try again.';
}

function poll(current) {
  clearTimeout(current.timer);
  if (session !== current || current.closed || !(current.room || current.reconnecting)) return;
  current.timer = setTimeout(async () => {
    if (session !== current) return;
    if (!current.busy) {
      const previous = current.room?.revision;
      try {
        const snapshot = await requestRoom(current.id, current.token);
        if (session === current && (current.reconnecting || previous !== snapshot.revision)) {
          if (current.reconnecting) current.notice = '';
          acceptRoom(current, snapshot);
          render();
        }
      } catch (error) {
        if (!current.busy && previous === current.room?.revision) {
          failRoom(current, error, true);
          if (session === current) render();
        }
      }
    }
    poll(current);
  }, 1100);
}

async function act(current, action, body, previous = null) {
  current.busy = true;
  current.notice = '';
  render();
  try {
    const { token, ...snapshot } = await requestRoom(current.id, current.token, action, body);
    if (session !== current) return;
    current.id = snapshot.id;
    current.token = token ?? current.token;
    saveToken(current.id, current.token);
    acceptRoom(current, snapshot);
    poll(current);
  } catch (error) {
    if (session !== current) return;
    if (!current.id) {
      session = previous;
      const notice = error.status ? error.message : 'Room creation failed. Try again.';
      if (session) {
        session.notice = notice;
        poll(session);
      } else {
        localMessage = notice;
      }
    } else {
      failRoom(current, error, !action);
      if (!action) poll(current);
    }
  } finally {
    current.busy = false;
    if (session === current || session === previous) render();
  }
}

function openRoom() {
  const previous = session;
  clearTimeout(previous?.timer);
  session = {};
  void act(session, undefined, {}, previous);
}

function resetLocal(first) {
  localGame = newGame(first);
  localFirst = localGame.turn;
  localMessage = '';
  shape = 'cross';
  render();
}

function loadLink() {
  clearTimeout(session?.timer);
  const link = currentLink();
  session = link ? { ...link, token: savedToken(link.id) } : null;
  shape = 'cross';
  if (session?.token) {
    void act(session);
  } else {
    render();
  }
}

pieceButtons.forEach(button => button.addEventListener('click', () => {
  shape = button.dataset.shape;
  render();
}));

buttons.restart.addEventListener('click', () => {
  if (localGame.last !== null && !window.confirm('Start over with an empty board?')) return;
  resetLocal();
});

buttons.online.addEventListener('click', openRoom);

buttons.join.addEventListener('click', () => {
  if (!session.token) session.token = guestToken();
  saveToken(session.id, session.token);
  void act(session, 'join', { invite: session.invite });
});

buttons.invite.addEventListener('click', async () => {
  const current = session;
  const url = inviteUrl(current.room);
  try {
    await navigator.clipboard.writeText(url);
    current.notice = 'Invite link copied.';
  } catch {
    current.showInvite = true;
    inviteInput.value = url;
    current.notice = 'Select and copy the invite link.';
    if (session === current) {
      render();
      inviteInput.select();
    }
  }
  if (session === current) render();
});

buttons.rematch.addEventListener('click', () => {
  if (session) void act(session, 'rematch', { round: session.room.round });
  else resetLocal(1 - localFirst);
});
newGameButton.addEventListener('click', () => {
  if (session) openRoom();
  else resetLocal();
});
buttons.leave.addEventListener('click', () => {
  roomLink('');
  localMessage = '';
  loadLink();
});
window.addEventListener('hashchange', loadLink);
loadLink();
