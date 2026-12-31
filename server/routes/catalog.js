import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { queryAll, queryOne, ROOT_DIR, runSql } from '../db.js';

const router = express.Router();
const AUDIO_DIR = path.join(ROOT_DIR, 'server', 'media', 'audio');
const COVER_DIR = path.join(ROOT_DIR, 'server', 'media', 'covers');
fs.mkdirSync(AUDIO_DIR, { recursive: true });
fs.mkdirSync(COVER_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, file, cb) => {
    if (file.fieldname === 'cover') cb(null, COVER_DIR);
    else cb(null, AUDIO_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '');
    const base = path
      .basename(file.originalname, path.extname(file.originalname))
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 40);
    cb(null, `${Date.now()}-${base || 'media'}${ext || ''}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 30 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.fieldname === 'audio') {
      const okExt = /\.(mp3|wav|ogg|m4a|flac|aac|webm)$/i.test(file.originalname);
      if (okExt || file.mimetype.startsWith('audio/')) return cb(null, true);
      return cb(new Error('Format audio tidak didukung. Gunakan MP3, WAV, OGG, M4A, atau FLAC.'));
    }
    if (file.fieldname === 'cover') {
      const okExt = /\.(png|jpg|jpeg|webp|svg|gif)$/i.test(file.originalname);
      if (okExt || file.mimetype.startsWith('image/')) return cb(null, true);
      return cb(new Error('Format gambar cover tidak didukung.'));
    }
    cb(null, false);
  },
});

function enrichTracks(tracks, userId) {
  if (!tracks.length) return [];
  const likedRows = queryAll('SELECT track_id FROM liked_tracks WHERE user_id = ?', [userId]);
  const likedSet = new Set(likedRows.map((r) => Number(r.track_id)));
  return tracks.map((t) => ({
    ...t,
    id: Number(t.id),
    album_id: t.album_id ? Number(t.album_id) : null,
    artist_id: Number(t.artist_id),
    duration_sec: Number(t.duration_sec),
    play_count: Number(t.play_count),
    bpm: Number(t.bpm || 0),
    is_liked: likedSet.has(Number(t.id)),
  }));
}

const TRACK_SELECT = `
  SELECT t.*, a.name AS artist_name, a.avatar_url AS artist_avatar, a.verified AS artist_verified,
         al.title AS album_title, al.release_year AS album_year, al.accent_color AS album_accent,
         COALESCE(t.uploaded_by_name, u.display_name) AS uploaded_by_name
  FROM tracks t
  JOIN artists a ON a.id = t.artist_id
  LEFT JOIN albums al ON al.id = t.album_id
  LEFT JOIN users u ON u.id = t.uploaded_by
`;

// Home feed
router.get('/home', (req, res) => {
  const userId = req.effectiveUserId;

  const recentRows = queryAll(
    `SELECT t.*, a.name AS artist_name, a.avatar_url AS artist_avatar, a.verified AS artist_verified,
            al.title AS album_title, al.release_year AS album_year, al.accent_color AS album_accent,
            MAX(ph.played_at) AS last_played_at
     FROM play_history ph
     JOIN tracks t ON t.id = ph.track_id
     JOIN artists a ON a.id = t.artist_id
     LEFT JOIN albums al ON al.id = t.album_id
     WHERE ph.user_id = ?
     GROUP BY t.id
     ORDER BY last_played_at DESC
     LIMIT 6`,
    [userId]
  );

  const popularTracks = queryAll(`${TRACK_SELECT} ORDER BY t.play_count DESC LIMIT 10`);
  const allTracks = queryAll(`${TRACK_SELECT} ORDER BY t.created_at DESC LIMIT 12`);

  const featuredPlaylists = queryAll(
    `SELECT p.*, u.display_name AS owner_name,
            (SELECT COUNT(*) FROM playlist_tracks pt WHERE pt.playlist_id = p.id) AS track_count
     FROM playlists p
     JOIN users u ON u.id = p.user_id
     WHERE p.is_featured = 1 OR p.is_public = 1
     ORDER BY p.is_featured DESC, p.updated_at DESC
     LIMIT 8`
  );

  const albums = queryAll(
    `SELECT al.*, a.name AS artist_name,
            (SELECT COUNT(*) FROM tracks t WHERE t.album_id = al.id) AS track_count
     FROM albums al
     JOIN artists a ON a.id = al.artist_id
     ORDER BY al.release_year DESC, al.id ASC`
  );

  const artists = queryAll('SELECT * FROM artists ORDER BY monthly_listeners DESC');
  const genres = queryAll(
    `SELECT genre, COUNT(*) AS track_count FROM tracks GROUP BY genre ORDER BY track_count DESC, genre ASC`
  );

  res.json({
    recently_played: enrichTracks(recentRows, userId),
    popular_tracks: enrichTracks(popularTracks, userId),
    new_tracks: enrichTracks(allTracks, userId),
    featured_playlists: featuredPlaylists,
    albums,
    artists,
    genres,
  });
});

// Live search across tracks, artists, albums, playlists
router.get('/search', (req, res) => {
  const userId = req.effectiveUserId;
  const q = String(req.query.q || '').trim();
  const genre = String(req.query.genre || '').trim();

  if (genre) {
    const tracks = queryAll(
      `${TRACK_SELECT} WHERE LOWER(t.genre) = LOWER(?) ORDER BY t.play_count DESC`,
      [genre]
    );
    const albums = queryAll(
      `SELECT al.*, a.name AS artist_name,
              (SELECT COUNT(*) FROM tracks t WHERE t.album_id = al.id) AS track_count
       FROM albums al
       JOIN artists a ON a.id = al.artist_id
       WHERE LOWER(al.genre) = LOWER(?)`,
      [genre]
    );
    return res.json({
      query: q,
      genre,
      tracks: enrichTracks(tracks, userId),
      artists: [],
      albums,
      playlists: [],
    });
  }

  if (!q) {
    const genres = queryAll(
      `SELECT genre, COUNT(*) AS track_count FROM tracks GROUP BY genre ORDER BY track_count DESC`
    );
    return res.json({ query: '', tracks: [], artists: [], albums: [], playlists: [], genres });
  }

  const pattern = `%${q}%`;
  const tracks = queryAll(
    `${TRACK_SELECT}
     WHERE t.title LIKE ? OR a.name LIKE ? OR al.title LIKE ? OR t.genre LIKE ? OR t.lyrics LIKE ?
     ORDER BY t.play_count DESC
     LIMIT 30`,
    [pattern, pattern, pattern, pattern, pattern]
  );

  const artists = queryAll(
    `SELECT * FROM artists WHERE name LIKE ? OR bio LIKE ? ORDER BY monthly_listeners DESC LIMIT 12`,
    [pattern, pattern]
  );

  const albums = queryAll(
    `SELECT al.*, a.name AS artist_name,
            (SELECT COUNT(*) FROM tracks t WHERE t.album_id = al.id) AS track_count
     FROM albums al
     JOIN artists a ON a.id = al.artist_id
     WHERE al.title LIKE ? OR a.name LIKE ? OR al.genre LIKE ?
     ORDER BY al.release_year DESC
     LIMIT 12`,
    [pattern, pattern, pattern]
  );

  const playlists = queryAll(
    `SELECT p.*, u.display_name AS owner_name,
            (SELECT COUNT(*) FROM playlist_tracks pt WHERE pt.playlist_id = p.id) AS track_count
     FROM playlists p
     JOIN users u ON u.id = p.user_id
     WHERE (p.name LIKE ? OR p.description LIKE ?) AND (p.is_public = 1 OR p.user_id = ?)
     LIMIT 12`,
    [pattern, pattern, userId]
  );

  res.json({
    query: q,
    tracks: enrichTracks(tracks, userId),
    artists,
    albums,
    playlists,
  });
});

// Tracks list & detail
router.get('/tracks', (req, res) => {
  const userId = req.effectiveUserId;
  const genre = String(req.query.genre || '').trim();
  const rows = genre
    ? queryAll(`${TRACK_SELECT} WHERE LOWER(t.genre) = LOWER(?) ORDER BY t.play_count DESC`, [genre])
    : queryAll(`${TRACK_SELECT} ORDER BY t.play_count DESC`);
  res.json({ tracks: enrichTracks(rows, userId) });
});

router.get('/tracks/:id', (req, res) => {
  const id = Number(req.params.id);
  const row = queryOne(`${TRACK_SELECT} WHERE t.id = ?`, [id]);
  if (!row) return res.status(404).json({ error: 'Lagu tidak ditemukan.' });
  res.json({ track: enrichTracks([row], req.effectiveUserId)[0] });
});

// Record a play & increment counter
router.post('/tracks/:id/play', (req, res) => {
  const id = Number(req.params.id);
  const existing = queryOne('SELECT id, play_count FROM tracks WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: 'Lagu tidak ditemukan.' });

  runSql('UPDATE tracks SET play_count = play_count + 1 WHERE id = ?', [id]);
  runSql('INSERT INTO play_history (user_id, track_id, completed) VALUES (?, ?, 1)', [
    req.effectiveUserId,
    id,
  ]);

  res.json({ ok: true, play_count: Number(existing.play_count) + 1 });
});

// Middleware wajib login untuk aksi yang mengubah katalog
function requireLogin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Silakan login terlebih dahulu untuk mengunggah lagu.' });
  }
  next();
}

// Upload a new track into SQLite + disk (wajib login)
router.post(
  '/tracks',
  requireLogin,
  upload.fields([
    { name: 'audio', maxCount: 1 },
    { name: 'cover', maxCount: 1 },
  ]),
  (req, res) => {
    try {
      const audioFile = req.files?.audio?.[0];
      const coverFile = req.files?.cover?.[0];
      const title = String(req.body?.title || '').trim();
      const artistName = String(req.body?.artist_name || '').trim() || 'Artis Independen';
      const albumTitle = String(req.body?.album_title || '').trim();
      const genre = String(req.body?.genre || 'Pop').trim();
      const durationSec = Math.max(1, Number(req.body?.duration_sec) || 180);
      const bpm = Math.max(40, Math.min(240, Number(req.body?.bpm) || 100));
      const lyrics = String(req.body?.lyrics || '').trim();

      if (!title) {
        return res.status(400).json({ error: 'Judul lagu wajib diisi.' });
      }
      if (!audioFile) {
        return res.status(400).json({ error: 'File audio wajib diunggah.' });
      }

      // Cari atau buat artis baru
      let artist = queryOne('SELECT * FROM artists WHERE LOWER(name) = LOWER(?)', [artistName]);
      if (!artist) {
        const avatarIdx = (Math.floor(Math.random() * 6) % 6) + 1;
        const aRes = runSql(
          `INSERT INTO artists (name, bio, avatar_url, banner_color, verified, monthly_listeners)
           VALUES (?, ?, ?, ?, 0, 120)`,
          [artistName, `Artis di Sonora yang membagikan karya ${genre}.`, `/media/covers/artist-${avatarIdx}.svg`, '#1e3a5f']
        );
        artist = queryOne('SELECT * FROM artists WHERE id = ?', [aRes.lastInsertRowid]);
      }

      const coverUrl = coverFile
        ? `/media/covers/${coverFile.filename}`
        : `/media/covers/album-${(Number(artist.id) % 6) + 1}.svg`;

      // Cari atau buat album jika diisi
      let albumId = null;
      if (albumTitle) {
        let album = queryOne(
          'SELECT * FROM albums WHERE LOWER(title) = LOWER(?) AND artist_id = ?',
          [albumTitle, artist.id]
        );
        if (!album) {
          const alRes = runSql(
            `INSERT INTO albums (artist_id, title, cover_url, release_year, genre, accent_color)
             VALUES (?, ?, ?, ?, ?, '#1DB954')`,
            [artist.id, albumTitle, coverUrl, new Date().getFullYear(), genre]
          );
          albumId = alRes.lastInsertRowid;
        } else {
          albumId = Number(album.id);
        }
      }

      const uploaderName = req.user.display_name || req.user.username;
      const audioUrl = `/api/stream/${audioFile.filename}`;
      const tRes = runSql(
        `INSERT INTO tracks (album_id, artist_id, title, duration_sec, audio_url, cover_url, genre, bpm, lyrics, play_count, track_number, uploaded_by, uploaded_by_name)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?)`,
        [
          albumId,
          Number(artist.id),
          title,
          durationSec,
          audioUrl,
          coverUrl,
          genre,
          bpm,
          lyrics,
          req.user.id,
          uploaderName,
        ]
      );

      const created = queryOne(`${TRACK_SELECT} WHERE t.id = ?`, [tRes.lastInsertRowid]);
      return res.status(201).json({ track: enrichTracks([created], req.user.id)[0] });
    } catch (err) {
      console.error('Upload error:', err);
      return res.status(500).json({ error: err.message || 'Gagal mengunggah lagu.' });
    }
  }
);

// Delete uploaded track
router.delete('/tracks/:id', (req, res) => {
  const id = Number(req.params.id);
  const track = queryOne('SELECT * FROM tracks WHERE id = ?', [id]);
  if (!track) return res.status(404).json({ error: 'Lagu tidak ditemukan.' });
  runSql('DELETE FROM tracks WHERE id = ?', [id]);
  res.json({ ok: true });
});

// Albums
router.get('/albums', (_req, res) => {
  const albums = queryAll(
    `SELECT al.*, a.name AS artist_name,
            (SELECT COUNT(*) FROM tracks t WHERE t.album_id = al.id) AS track_count
     FROM albums al
     JOIN artists a ON a.id = al.artist_id
     ORDER BY al.release_year DESC, al.id ASC`
  );
  res.json({ albums });
});

router.get('/albums/:id', (req, res) => {
  const id = Number(req.params.id);
  const album = queryOne(
    `SELECT al.*, a.name AS artist_name, a.avatar_url AS artist_avatar, a.verified AS artist_verified
     FROM albums al
     JOIN artists a ON a.id = al.artist_id
     WHERE al.id = ?`,
    [id]
  );
  if (!album) return res.status(404).json({ error: 'Album tidak ditemukan.' });

  const tracks = queryAll(
    `${TRACK_SELECT} WHERE t.album_id = ? ORDER BY t.track_number ASC, t.id ASC`,
    [id]
  );
  res.json({ album, tracks: enrichTracks(tracks, req.effectiveUserId) });
});

// Artists
router.get('/artists', (_req, res) => {
  const artists = queryAll('SELECT * FROM artists ORDER BY monthly_listeners DESC');
  res.json({ artists });
});

router.get('/artists/:id', (req, res) => {
  const id = Number(req.params.id);
  const artist = queryOne('SELECT * FROM artists WHERE id = ?', [id]);
  if (!artist) return res.status(404).json({ error: 'Artis tidak ditemukan.' });

  const tracks = queryAll(
    `${TRACK_SELECT} WHERE t.artist_id = ? ORDER BY t.play_count DESC`,
    [id]
  );
  const albums = queryAll(
    `SELECT al.*, a.name AS artist_name,
            (SELECT COUNT(*) FROM tracks t WHERE t.album_id = al.id) AS track_count
     FROM albums al
     JOIN artists a ON a.id = al.artist_id
     WHERE al.artist_id = ?
     ORDER BY al.release_year DESC`,
    [id]
  );
  const isFollowed = !!queryOne(
    'SELECT 1 AS ok FROM followed_artists WHERE user_id = ? AND artist_id = ?',
    [req.effectiveUserId, id]
  );

  res.json({
    artist: { ...artist, is_followed: isFollowed },
    tracks: enrichTracks(tracks, req.effectiveUserId),
    albums,
  });
});

// Genres
router.get('/genres', (_req, res) => {
  const genres = queryAll(
    `SELECT genre, COUNT(*) AS track_count FROM tracks GROUP BY genre ORDER BY track_count DESC, genre ASC`
  );
  res.json({ genres });
});

// Audio Streaming with HTTP 206 Partial Content (Range requests for smooth seeking)
const MIME_MAP = {
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.flac': 'audio/flac',
  '.aac': 'audio/aac',
  '.webm': 'audio/webm',
};

router.get('/stream/:filename', (req, res) => {
  const safeName = path.basename(req.params.filename);
  const filePath = path.join(AUDIO_DIR, safeName);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'File audio tidak ditemukan.' });
  }

  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const ext = path.extname(safeName).toLowerCase();
  const contentType = MIME_MAP[ext] || 'application/octet-stream';
  const range = req.headers.range;

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'public, max-age=3600');

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    if (Number.isNaN(start) || start >= fileSize || end >= fileSize || start > end) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`);
      return res.end();
    }
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
    res.setHeader('Content-Length', end - start + 1);
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.setHeader('Content-Length', fileSize);
    fs.createReadStream(filePath).pipe(res);
  }
});

export default router;
