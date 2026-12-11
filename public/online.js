const code = '[a-f0-9]{32}';
const roomPattern = new RegExp(`^#room=(${code})$`);
const invitePattern = new RegExp(`^#join=(${code})\\.(${code})$`);
const storageKey = id => `crosscurrent:${id}`;

export function currentLink() {
  const invite = invitePattern.exec(location.hash);
  const room = roomPattern.exec(location.hash);
  if (invite) return { id: invite[1], invite: invite[2] };
  if (room) return { id: room[1] };
  return null;
}

export function roomLink(hash) {
  history.replaceState(null, '', `${location.pathname}${hash}`);
}

export function inviteUrl(room) {
  return `${location.origin}${location.pathname}#join=${room.id}.${room.invite}`;
}

export function savedToken(id) {
  try {
    return localStorage.getItem(storageKey(id));
  } catch {
    return null;
  }
}

export function saveToken(id, token) {
  try {
    localStorage.setItem(storageKey(id), token);
  } catch {
    // A browser with storage blocked can still play in this tab.
  }
}

export function guestToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function requestRoom(id = '', token, action, body) {
  const path = `/api/rooms${id ? `/${id}` : ''}${action ? `/${action}` : ''}`;
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(path, {
    headers,
    method: body ? 'POST' : 'GET',
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(8000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.error ?? 'Could not reach the game server.');
    error.status = response.status;
    throw error;
  }
  if (!data) throw new Error('Could not read the game room.');
  return data;
}
