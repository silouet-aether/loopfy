import seed from './staticSeed.json';

const STORE_KEY = 'sonora_static_db_v1';
const SESSION_KEY = 'sonora_static_session';

const DEMO_USER = {
  id: 1,
  username: 'demo',
  email: 'demo@sonora.app',
  display_name: 'Pendengar Sonora',
  avatar_url: '/media/covers/artist-6.svg',
  role: 'admin',
  created_at: '2026-12-25 07:00:00',
};

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function loadStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore storage parse failure
  }
  const initial = {
    users: [{ ...DEMO_USER, password: '' }],
    artists: clone(seed.artists),
    albums: clone(seed.albums),
    tracks: clone(seed.tracks),
    playlists: clone(seed.playlists),
    playlist_tracks: clone(seed.playlist_tracks),
    liked_tracks: clone(seed.liked_tracks),
    followed_artists: clone(seed.followed_artists),
    play_history: clone(seed.play_history),
    sessions: [],
    nextIds: {
      users: 2,
      artists: Math.max(...seed.artists.map((a) => a.id), 0) + 1,
      albums: Math.max(...seed.albums.map((a) => a.id), 0) + 1,
      tracks: Math.max(...seed.tracks.map((t) => t.id), 0) + 1,
      playlists: Math.max(...seed.playlists.map((p) => p.id), 0) + 1,
      history: Math.max(...seed.play_history.map((h) => h.id), 0) + 1,
    },
  };
  saveStore(initial);
  return initial;
}

function saveStore(store) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota exceeded
  }
}

function getSessionUser(store) {
  const uid = Number(localStorage.getItem(SESSION_KEY) || 0);
  if (!uid) return { authenticated: false, user: DEMO_USER, is_demo: true, userId: 1 };
  const found = store.users.find((u) => Number(u.id) === uid);
  if (!found) return { authenticated: false, user: DEMO_USER, is_demo: true, userId: 1 };
  const { password: _pw, ...pub } = found;
  return { authenticated: true, user: pub, is_demo: false, userId: Number(found.id) };
}

function enrichTrack(store, track, userId) {
  const artist = store.artists.find((a) => Number(a.id) === Number(track.artist_id)) || {};
  const album = store.albums.find((al) => Number(al.id) === Number(track.album_id)) || {};
  const uploader = track.uploaded_by
    ? store.users.find((u) => Number(u.id) === Number(track.uploaded_by))
    : null;
  const liked = store.liked_tracks.some(
    (l) => Number(l.user_id) === Number(userId) && Number(l.track_id) === Number(track.id)
  );
  return {
    ...track,
    id: Number(track.id),
    album_id: track.album_id ? Number(track.album_id) : null,
    artist_id: Number(track.artist_id),
    duration_sec: Number(track.duration_sec),
    play_count: Number(track.play_count),
    artist_name: artist.name || 'Artist',
    artist_avatar: artist.avatar_url || '/media/covers/artist-1.svg',
    artist_verified: artist.verified ?? 1,
    album_title: album.title || track.genre,
    album_year: album.release_year || 2026,
    album_accent: album.accent_color || '#1DB954',
    uploaded_by_name: track.uploaded_by_name || uploader?.display_name || null,
    is_liked: liked,
  };
}

function enrichPlaylist(store, pl) {
  const owner = store.users.find((u) => Number(u.id) === Number(pl.user_id)) || DEMO_USER;
  const count = store.playlist_tracks.filter((pt) => Number(pt.playlist_id) === Number(pl.id)).length;
  return { ...pl, id: Number(pl.id), owner_name: owner.display_name, track_count: count };
}

function enrichAlbum(store, al) {
  const artist = store.artists.find((a) => Number(a.id) === Number(al.artist_id)) || {};
  const count = store.tracks.filter((t) => Number(t.album_id) === Number(al.id)).length;
  return {
    ...al,
    id: Number(al.id),
    artist_name: artist.name || 'Artist',
    artist_avatar: artist.avatar_url || '/media/covers/artist-1.svg',
    artist_verified: artist.verified ?? 1,
    track_count: count,
  };
}

function nowSql() {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

export const staticApi = {
  async me() {
    const store = loadStore();
    const s = getSessionUser(store);
    return { authenticated: s.authenticated, user: s.user, is_demo: s.is_demo };
  },

  async login({ email }) {
    const store = loadStore();
    const q = String(email || '').trim().toLowerCase();
    const user =
      store.users.find((u) => u.email.toLowerCase() === q || u.username.toLowerCase() === q) ||
      (q === 'demo@sonora.app' ? store.users[0] : null);
    if (!user) throw new Error('Email atau password salah. (Demo: demo@sonora.app / sonora123)');
    localStorage.setItem(SESSION_KEY, String(user.id));
    const { password: _pw, ...pub } = user;
    return { authenticated: true, user: pub };
  },

  async register({ email, display_name }) {
    const store = loadStore();
    const e = String(email || '').trim().toLowerCase();
    if (store.users.some((u) => u.email.toLowerCase() === e)) {
      throw new Error('Email sudah terdaftar.');
    }
    const id = store.nextIds.users++;
    const user = {
      id,
      username: e.split('@')[0] || `user${id}`,
      email: e,
      display_name: String(display_name || '').trim() || `User ${id}`,
      avatar_url: `/media/covers/artist-${((id - 1) % 6) + 1}.svg`,
      role: 'user',
      created_at: nowSql(),
    };
    store.users.push(user);
    store.playlists.push({
      id: store.nextIds.playlists++,
      user_id: id,
      name: 'Playlist Pertamaku',
      description: 'Kumpulan lagu favorit pilihanmu di Sonora.',
      cover_url: '/media/covers/playlist-4.svg',
      accent_color: '#1d4ed8',
      is_public: 1,
      is_featured: 0,
      created_at: nowSql(),
      updated_at: nowSql(),
    });
    saveStore(store);
    localStorage.setItem(SESSION_KEY, String(id));
    return { authenticated: true, user };
  },

  async logout() {
    localStorage.removeItem(SESSION_KEY);
    return { ok: true };
  },

  async home() {
    const store = loadStore();
    const { userId } = getSessionUser(store);
    const popular = [...store.tracks]
      .sort((a, b) => Number(b.play_count) - Number(a.play_count))
      .slice(0, 10)
      .map((t) => enrichTrack(store, t, userId));
    const recentIds = [];
    for (const h of [...store.play_history].reverse()) {
      if (Number(h.user_id) === Number(userId) && !recentIds.includes(Number(h.track_id))) {
        recentIds.push(Number(h.track_id));
      }
      if (recentIds.length >= 6) break;
    }
    const recently_played = recentIds
      .map((id) => store.tracks.find((t) => Number(t.id) === id))
      .filter(Boolean)
      .map((t) => enrichTrack(store, t, userId));

    const genreMap = {};
    for (const t of store.tracks) genreMap[t.genre] = (genreMap[t.genre] || 0) + 1;
    const genres = Object.entries(genreMap)
      .map(([genre, track_count]) => ({ genre, track_count }))
      .sort((a, b) => b.track_count - a.track_count);

    return {
      recently_played,
      popular_tracks: popular,
      new_tracks: [...store.tracks].slice(0, 12).map((t) => enrichTrack(store, t, userId)),
      featured_playlists: store.playlists
        .filter((p) => p.is_featured || p.is_public)
        .map((p) => enrichPlaylist(store, p)),
      albums: store.albums.map((a) => enrichAlbum(store, a)),
      artists: [...store.artists].sort((a, b) => b.monthly_listeners - a.monthly_listeners),
      genres,
    };
  },

  async search(q = '', genre = '') {
    const store = loadStore();
    const { userId } = getSessionUser(store);
    const genreMap = {};
    for (const t of store.tracks) genreMap[t.genre] = (genreMap[t.genre] || 0) + 1;
    const genres = Object.entries(genreMap)
      .map(([g, track_count]) => ({ genre: g, track_count }))
      .sort((a, b) => b.track_count - a.track_count);

    if (genre) {
      const gLow = genre.toLowerCase();
      return {
        query: q,
        genre,
        tracks: store.tracks
          .filter((t) => t.genre.toLowerCase() === gLow)
          .map((t) => enrichTrack(store, t, userId)),
        artists: [],
        albums: store.albums
          .filter((a) => a.genre.toLowerCase() === gLow)
          .map((a) => enrichAlbum(store, a)),
        playlists: [],
      };
    }

    const qLow = String(q || '').trim().toLowerCase();
    if (!qLow) {
      return { query: '', tracks: [], artists: [], albums: [], playlists: [], genres };
    }

    const tracks = store.tracks
      .map((t) => enrichTrack(store, t, userId))
      .filter(
        (t) =>
          t.title.toLowerCase().includes(qLow) ||
          t.artist_name.toLowerCase().includes(qLow) ||
          (t.album_title || '').toLowerCase().includes(qLow) ||
          t.genre.toLowerCase().includes(qLow) ||
          (t.lyrics || '').toLowerCase().includes(qLow)
      );
    const artists = store.artists.filter(
      (a) => a.name.toLowerCase().includes(qLow) || (a.bio || '').toLowerCase().includes(qLow)
    );
    const albums = store.albums
      .map((a) => enrichAlbum(store, a))
      .filter(
        (a) =>
          a.title.toLowerCase().includes(qLow) ||
          a.artist_name.toLowerCase().includes(qLow) ||
          a.genre.toLowerCase().includes(qLow)
      );
    const playlists = store.playlists
      .map((p) => enrichPlaylist(store, p))
      .filter(
        (p) =>
          p.name.toLowerCase().includes(qLow) || (p.description || '').toLowerCase().includes(qLow)
      );

    return { query: q, tracks, artists, albums, playlists };
  },

  async tracks(genre = '') {
    const store = loadStore();
    const { userId } = getSessionUser(store);
    const list = genre
      ? store.tracks.filter((t) => t.genre.toLowerCase() === genre.toLowerCase())
      : store.tracks;
    return {
      tracks: [...list]
        .sort((a, b) => Number(b.play_count) - Number(a.play_count))
        .map((t) => enrichTrack(store, t, userId)),
    };
  },

  async track(id) {
    const store = loadStore();
    const { userId } = getSessionUser(store);
    const found = store.tracks.find((t) => Number(t.id) === Number(id));
    if (!found) throw new Error('Track not found.');
    return { track: enrichTrack(store, found, userId) };
  },

  async recordPlay(id) {
    const store = loadStore();
    const { userId } = getSessionUser(store);
    const found = store.tracks.find((t) => Number(t.id) === Number(id));
    if (!found) return { ok: false };
    found.play_count = Number(found.play_count) + 1;
    store.play_history.push({
      id: store.nextIds.history++,
      user_id: userId,
      track_id: Number(id),
      played_at: nowSql(),
      completed: 1,
    });
    saveStore(store);
    return { ok: true, play_count: found.play_count };
  },

  async uploadTrack(formData) {
    const store = loadStore();
    const { authenticated, user, userId } = getSessionUser(store);
    if (!authenticated || !user) {
      throw new Error('Silakan login terlebih dahulu untuk mengunggah lagu.');
    }
    const audioFile = formData.get('audio');
    const coverFile = formData.get('cover');
    const title = String(formData.get('title') || '').trim();
    const artistName = String(formData.get('artist_name') || '').trim() || 'Independent Artist';
    const albumTitle = String(formData.get('album_title') || '').trim();
    const genre = String(formData.get('genre') || 'Pop').trim();
    const durationSec = Math.max(1, Number(formData.get('duration_sec')) || 180);
    const lyrics = String(formData.get('lyrics') || '').trim();

    if (!title || !audioFile) throw new Error('Title and audio file are required.');

    let artist = store.artists.find((a) => a.name.toLowerCase() === artistName.toLowerCase());
    if (!artist) {
      artist = {
        id: store.nextIds.artists++,
        name: artistName,
        bio: `Artist on Sonora sharing ${genre} tracks.`,
        avatar_url: `/media/covers/artist-${(store.nextIds.artists % 6) + 1}.svg`,
        banner_color: '#1e3a5f',
        verified: 0,
        monthly_listeners: 120,
        created_at: nowSql(),
      };
      store.artists.push(artist);
    }

    const coverUrl =
      coverFile && typeof coverFile === 'object'
        ? URL.createObjectURL(coverFile)
        : `/media/covers/album-${(Number(artist.id) % 6) + 1}.svg`;

    let albumId = null;
    if (albumTitle) {
      let album = store.albums.find(
        (al) => al.title.toLowerCase() === albumTitle.toLowerCase() && Number(al.artist_id) === Number(artist.id)
      );
      if (!album) {
        album = {
          id: store.nextIds.albums++,
          artist_id: artist.id,
          title: albumTitle,
          cover_url: coverUrl,
          release_year: new Date().getFullYear(),
          genre,
          accent_color: '#1DB954',
          created_at: nowSql(),
        };
        store.albums.push(album);
      }
      albumId = album.id;
    }

    const track = {
      id: store.nextIds.tracks++,
      album_id: albumId,
      artist_id: artist.id,
      title,
      duration_sec: durationSec,
      audio_url: URL.createObjectURL(audioFile),
      cover_url: coverUrl,
      genre,
      bpm: 100,
      lyrics,
      play_count: 0,
      track_number: 1,
      is_explicit: 0,
      uploaded_by: userId,
      uploaded_by_name: user.display_name || user.username,
      created_at: nowSql(),
    };
    store.tracks.push(track);
    saveStore(store);
    return { track: enrichTrack(store, track, userId) };
  },

  async album(id) {
    const store = loadStore();
    const { userId } = getSessionUser(store);
    const al = store.albums.find((a) => Number(a.id) === Number(id));
    if (!al) throw new Error('Album not found.');
    const tracks = store.tracks
      .filter((t) => Number(t.album_id) === Number(id))
      .sort((a, b) => Number(a.track_number) - Number(b.track_number))
      .map((t) => enrichTrack(store, t, userId));
    return { album: enrichAlbum(store, al), tracks };
  },

  async artist(id) {
    const store = loadStore();
    const { userId } = getSessionUser(store);
    const ar = store.artists.find((a) => Number(a.id) === Number(id));
    if (!ar) throw new Error('Artist not found.');
    const is_followed = store.followed_artists.some(
      (f) => Number(f.user_id) === Number(userId) && Number(f.artist_id) === Number(id)
    );
    const tracks = store.tracks
      .filter((t) => Number(t.artist_id) === Number(id))
      .sort((a, b) => Number(b.play_count) - Number(a.play_count))
      .map((t) => enrichTrack(store, t, userId));
    const albums = store.albums
      .filter((al) => Number(al.artist_id) === Number(id))
      .map((al) => enrichAlbum(store, al));
    return { artist: { ...ar, is_followed }, tracks, albums };
  },

  async library() {
    const store = loadStore();
    const { userId } = getSessionUser(store);
    const playlists = store.playlists
      .filter((p) => Number(p.user_id) === Number(userId) || p.is_featured)
      .map((p) => enrichPlaylist(store, p));
    const liked_count = store.liked_tracks.filter((l) => Number(l.user_id) === Number(userId)).length;
    const followed_artists = store.followed_artists
      .filter((f) => Number(f.user_id) === Number(userId))
      .map((f) => store.artists.find((a) => Number(a.id) === Number(f.artist_id)))
      .filter(Boolean);
    return {
      liked_count,
      playlists,
      followed_artists,
      albums: store.albums.map((a) => enrichAlbum(store, a)),
    };
  },

  async likes() {
    const store = loadStore();
    const { userId } = getSessionUser(store);
    const tracks = store.liked_tracks
      .filter((l) => Number(l.user_id) === Number(userId))
      .map((l) => store.tracks.find((t) => Number(t.id) === Number(l.track_id)))
      .filter(Boolean)
      .map((t) => enrichTrack(store, t, userId));
    return { tracks };
  },

  async likeTrack(id) {
    const store = loadStore();
    const { userId } = getSessionUser(store);
    if (!store.liked_tracks.some((l) => Number(l.user_id) === userId && Number(l.track_id) === Number(id))) {
      store.liked_tracks.push({ user_id: userId, track_id: Number(id), liked_at: nowSql() });
      saveStore(store);
    }
    return { liked: true };
  },

  async unlikeTrack(id) {
    const store = loadStore();
    const { userId } = getSessionUser(store);
    store.liked_tracks = store.liked_tracks.filter(
      (l) => !(Number(l.user_id) === userId && Number(l.track_id) === Number(id))
    );
    saveStore(store);
    return { liked: false };
  },

  async followArtist(id) {
    const store = loadStore();
    const { userId } = getSessionUser(store);
    if (
      !store.followed_artists.some(
        (f) => Number(f.user_id) === userId && Number(f.artist_id) === Number(id)
      )
    ) {
      store.followed_artists.push({ user_id: userId, artist_id: Number(id), followed_at: nowSql() });
      saveStore(store);
    }
    return { followed: true };
  },

  async unfollowArtist(id) {
    const store = loadStore();
    const { userId } = getSessionUser(store);
    store.followed_artists = store.followed_artists.filter(
      (f) => !(Number(f.user_id) === userId && Number(f.artist_id) === Number(id))
    );
    saveStore(store);
    return { followed: false };
  },

  async history() {
    const store = loadStore();
    const { userId } = getSessionUser(store);
    const tracks = [...store.play_history]
      .reverse()
      .filter((h) => Number(h.user_id) === userId)
      .slice(0, 30)
      .map((h) => store.tracks.find((t) => Number(t.id) === Number(h.track_id)))
      .filter(Boolean)
      .map((t) => enrichTrack(store, t, userId));
    return { tracks };
  },

  async playlist(id) {
    const store = loadStore();
    const { userId } = getSessionUser(store);
    const pl = store.playlists.find((p) => Number(p.id) === Number(id));
    if (!pl) throw new Error('Playlist not found.');
    const pts = store.playlist_tracks
      .filter((pt) => Number(pt.playlist_id) === Number(id))
      .sort((a, b) => Number(a.position) - Number(b.position));
    const tracks = pts
      .map((pt) => store.tracks.find((t) => Number(t.id) === Number(pt.track_id)))
      .filter(Boolean)
      .map((t) => enrichTrack(store, t, userId));
    return {
      playlist: { ...enrichPlaylist(store, pl), is_owner: Number(pl.user_id) === Number(userId) },
      tracks,
    };
  },

  async createPlaylist({ name, description = '', is_public = true }) {
    const store = loadStore();
    const { userId } = getSessionUser(store);
    const palettes = [
      { cover: '/media/covers/playlist-1.svg', color: '#1b4332' },
      { cover: '/media/covers/playlist-2.svg', color: '#581c87' },
      { cover: '/media/covers/playlist-3.svg', color: '#9a3412' },
      { cover: '/media/covers/playlist-4.svg', color: '#1d4ed8' },
    ];
    const pick = palettes[Math.floor(Math.random() * palettes.length)];
    const pl = {
      id: store.nextIds.playlists++,
      user_id: userId,
      name: String(name || '').trim() || 'Playlist Baru',
      description: String(description || '').trim(),
      cover_url: pick.cover,
      accent_color: pick.color,
      is_public: is_public ? 1 : 0,
      is_featured: 0,
      created_at: nowSql(),
      updated_at: nowSql(),
    };
    store.playlists.push(pl);
    saveStore(store);
    return { playlist: enrichPlaylist(store, pl) };
  },

  async updatePlaylist(id, payload) {
    const store = loadStore();
    const pl = store.playlists.find((p) => Number(p.id) === Number(id));
    if (!pl) throw new Error('Playlist not found.');
    if (payload.name !== undefined) pl.name = String(payload.name).trim() || pl.name;
    if (payload.description !== undefined) pl.description = String(payload.description).trim();
    pl.updated_at = nowSql();
    saveStore(store);
    return { playlist: enrichPlaylist(store, pl) };
  },

  async deletePlaylist(id) {
    const store = loadStore();
    store.playlists = store.playlists.filter((p) => Number(p.id) !== Number(id));
    store.playlist_tracks = store.playlist_tracks.filter((pt) => Number(pt.playlist_id) !== Number(id));
    saveStore(store);
    return { ok: true };
  },

  async addTrackToPlaylist(playlistId, trackId) {
    const store = loadStore();
    const exists = store.playlist_tracks.some(
      (pt) => Number(pt.playlist_id) === Number(playlistId) && Number(pt.track_id) === Number(trackId)
    );
    if (exists) return { ok: true, already_exists: true };
    const maxPos = store.playlist_tracks
      .filter((pt) => Number(pt.playlist_id) === Number(playlistId))
      .reduce((m, pt) => Math.max(m, Number(pt.position) || 0), 0);
    store.playlist_tracks.push({
      playlist_id: Number(playlistId),
      track_id: Number(trackId),
      position: maxPos + 1,
      added_at: nowSql(),
    });
    saveStore(store);
    return { ok: true, already_exists: false };
  },

  async removeTrackFromPlaylist(playlistId, trackId) {
    const store = loadStore();
    store.playlist_tracks = store.playlist_tracks.filter(
      (pt) =>
        !(Number(pt.playlist_id) === Number(playlistId) && Number(pt.track_id) === Number(trackId))
    );
    saveStore(store);
    return { ok: true };
  },

  async reorderPlaylist(playlistId, trackIds) {
    const store = loadStore();
    trackIds.forEach((tid, idx) => {
      const pt = store.playlist_tracks.find(
        (x) => Number(x.playlist_id) === Number(playlistId) && Number(x.track_id) === Number(tid)
      );
      if (pt) pt.position = idx + 1;
    });
    saveStore(store);
    return { ok: true };
  },

  async dbOverview() {
    const store = loadStore();
    const tableNames = [
      'albums',
      'artists',
      'followed_artists',
      'liked_tracks',
      'play_history',
      'playlist_tracks',
      'playlists',
      'sessions',
      'tracks',
      'users',
    ];
    const tables = tableNames.map((name) => {
      const rows = store[name] || [];
      const cols = rows.length
        ? Object.keys(rows[0]).map((c, idx) => ({
            name: c,
            type: typeof rows[0][c] === 'number' ? 'INTEGER' : 'TEXT',
            notnull: false,
            pk: c === 'id' || (idx === 0 && !('id' in rows[0])),
          }))
        : [];
      return { name, row_count: rows.length, columns: cols };
    });
    const serialized = JSON.stringify(store);
    return {
      engine: 'Browser SQLite Store (Netlify Static Mode)',
      db_path: 'localStorage://sonora_static_db_v1 (seeded from database/sonora.db)',
      file_size_bytes: new Blob([serialized]).size,
      table_count: tables.length,
      tables,
      schema_sql: seed.schema_sql,
    };
  },

  async dbTable(name) {
    const store = loadStore();
    const rawRows = store[name] || [];
    const rows = rawRows.slice(0, 100).map((r) => {
      const copy = { ...r };
      if (name === 'users') copy.password = '[browser-session]';
      return copy;
    });
    const columns = rows.length ? Object.keys(rows[0]) : [];
    return { name, columns, rows };
  },
};
