import { listenTogetherLocal } from './listenTogetherLocal';
import { staticApi } from './staticApi';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

let modePromise = null;

async function detectMode() {
  if (API_BASE) return 'remote';
  try {
    const res = await fetch('/api/health', { credentials: 'include' });
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      const data = await res.json();
      if (data?.status === 'ok') return 'remote';
    }
  } catch {
    // fallback to static mode
  }
  return 'static';
}

async function getMode() {
  if (!modePromise) modePromise = detectMode();
  return modePromise;
}

export async function isRemoteMode() {
  return (await getMode()) === 'remote';
}

export function getApiUrl(path) {
  return `${API_BASE}${path}`;
}

export async function apiRequest(url, options = {}) {
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers || {}),
  };

  const fullUrl = `${API_BASE}${url}`;
  const res = await fetch(fullUrl, {
    credentials: 'include',
    ...options,
    headers,
    body:
      options.body && !isFormData && typeof options.body !== 'string'
        ? JSON.stringify(options.body)
        : options.body,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request gagal (${res.status})`);
  }
  return data;
}

async function call(staticFn, remoteFn) {
  const mode = await getMode();
  if (mode === 'static') return staticFn();
  return remoteFn();
}

export const api = {
  // Auth
  me: () => call(() => staticApi.me(), () => apiRequest('/api/auth/me')),
  login: (payload) =>
    call(() => staticApi.login(payload), () => apiRequest('/api/auth/login', { method: 'POST', body: payload })),
  register: (payload) =>
    call(() => staticApi.register(payload), () => apiRequest('/api/auth/register', { method: 'POST', body: payload })),
  logout: () =>
    call(() => staticApi.logout(), () => apiRequest('/api/auth/logout', { method: 'POST' })),

  // Catalog
  home: () => call(() => staticApi.home(), () => apiRequest('/api/home')),
  search: (q, genre = '') =>
    call(
      () => staticApi.search(q, genre),
      () => {
        const params = new URLSearchParams();
        if (q) params.set('q', q);
        if (genre) params.set('genre', genre);
        return apiRequest(`/api/search?${params.toString()}`);
      }
    ),
  tracks: (genre = '') =>
    call(
      () => staticApi.tracks(genre),
      () => apiRequest(genre ? `/api/tracks?genre=${encodeURIComponent(genre)}` : '/api/tracks')
    ),
  track: (id) => call(() => staticApi.track(id), () => apiRequest(`/api/tracks/${id}`)),
  recordPlay: (id) =>
    call(() => staticApi.recordPlay(id), () => apiRequest(`/api/tracks/${id}/play`, { method: 'POST' })),
  uploadTrack: (formData) =>
    call(() => staticApi.uploadTrack(formData), () => apiRequest('/api/tracks', { method: 'POST', body: formData })),
  album: (id) => call(() => staticApi.album(id), () => apiRequest(`/api/albums/${id}`)),
  artist: (id) => call(() => staticApi.artist(id), () => apiRequest(`/api/artists/${id}`)),

  // Library & interactions
  library: () => call(() => staticApi.library(), () => apiRequest('/api/library')),
  likes: () => call(() => staticApi.likes(), () => apiRequest('/api/likes')),
  likeTrack: (id) =>
    call(() => staticApi.likeTrack(id), () => apiRequest(`/api/tracks/${id}/like`, { method: 'POST' })),
  unlikeTrack: (id) =>
    call(() => staticApi.unlikeTrack(id), () => apiRequest(`/api/tracks/${id}/like`, { method: 'DELETE' })),
  followArtist: (id) =>
    call(() => staticApi.followArtist(id), () => apiRequest(`/api/artists/${id}/follow`, { method: 'POST' })),
  unfollowArtist: (id) =>
    call(() => staticApi.unfollowArtist(id), () => apiRequest(`/api/artists/${id}/follow`, { method: 'DELETE' })),
  history: () => call(() => staticApi.history(), () => apiRequest('/api/history')),

  // Playlists
  playlist: (id) => call(() => staticApi.playlist(id), () => apiRequest(`/api/playlists/${id}`)),
  createPlaylist: (payload) =>
    call(() => staticApi.createPlaylist(payload), () => apiRequest('/api/playlists', { method: 'POST', body: payload })),
  updatePlaylist: (id, payload) =>
    call(() => staticApi.updatePlaylist(id, payload), () => apiRequest(`/api/playlists/${id}`, { method: 'PATCH', body: payload })),
  deletePlaylist: (id) =>
    call(() => staticApi.deletePlaylist(id), () => apiRequest(`/api/playlists/${id}`, { method: 'DELETE' })),
  addTrackToPlaylist: (playlistId, trackId) =>
    call(
      () => staticApi.addTrackToPlaylist(playlistId, trackId),
      () =>
        apiRequest(`/api/playlists/${playlistId}/tracks`, {
          method: 'POST',
          body: { track_id: trackId },
        })
    ),
  removeTrackFromPlaylist: (playlistId, trackId) =>
    call(
      () => staticApi.removeTrackFromPlaylist(playlistId, trackId),
      () => apiRequest(`/api/playlists/${playlistId}/tracks/${trackId}`, { method: 'DELETE' })
    ),
  reorderPlaylist: (playlistId, trackIds) =>
    call(
      () => staticApi.reorderPlaylist(playlistId, trackIds),
      () =>
        apiRequest(`/api/playlists/${playlistId}/reorder`, {
          method: 'PUT',
          body: { track_ids: trackIds },
        })
    ),

  // Database Explorer
  dbOverview: () => call(() => staticApi.dbOverview(), () => apiRequest('/api/db/overview')),
  dbTable: (name) =>
    call(() => staticApi.dbTable(name), () => apiRequest(`/api/db/table/${encodeURIComponent(name)}`)),

  // Listen Together (real-time rooms)
  listenRooms: () =>
    call(
      () => listenTogetherLocal.listRooms(),
      () => apiRequest('/api/listen-together/rooms')
    ),
  createListenRoom: (payload) =>
    call(
      () => listenTogetherLocal.createRoom(payload),
      () => apiRequest('/api/listen-together/rooms', { method: 'POST', body: payload })
    ),
  getListenRoom: (code) =>
    call(
      () => listenTogetherLocal.getRoom(code),
      () => apiRequest(`/api/listen-together/rooms/${encodeURIComponent(code)}`)
    ),
  joinListenRoom: (code, payload) =>
    call(
      () => listenTogetherLocal.joinRoom(code, payload),
      () => apiRequest(`/api/listen-together/rooms/${encodeURIComponent(code)}/join`, { method: 'POST', body: payload })
    ),
  leaveListenRoom: (code, clientId) =>
    call(
      () => listenTogetherLocal.leaveRoom(code, clientId),
      () => apiRequest(`/api/listen-together/rooms/${encodeURIComponent(code)}/leave`, { method: 'POST', body: { clientId } })
    ),
  syncListenPlayback: (code, payload) =>
    call(
      () => listenTogetherLocal.updatePlayback(code, payload),
      () => apiRequest(`/api/listen-together/rooms/${encodeURIComponent(code)}/playback`, { method: 'POST', body: payload })
    ),
  updateListenQueue: (code, payload) =>
    call(
      () => listenTogetherLocal.updateQueue(code, payload),
      () => apiRequest(`/api/listen-together/rooms/${encodeURIComponent(code)}/queue`, { method: 'POST', body: payload })
    ),
  updateListenSettings: (code, payload) =>
    call(
      () => listenTogetherLocal.updateSettings(code, payload),
      () => apiRequest(`/api/listen-together/rooms/${encodeURIComponent(code)}/settings`, { method: 'PATCH', body: payload })
    ),
  sendListenChat: (code, payload) =>
    call(
      () => listenTogetherLocal.sendChat(code, payload),
      () => apiRequest(`/api/listen-together/rooms/${encodeURIComponent(code)}/chat`, { method: 'POST', body: payload })
    ),
  sendListenReaction: (code, payload) =>
    call(
      () => listenTogetherLocal.sendReaction(code, payload),
      () => apiRequest(`/api/listen-together/rooms/${encodeURIComponent(code)}/reaction`, { method: 'POST', body: payload })
    ),
};
