import crypto from 'node:crypto';
import express from 'express';
import { queryAll, queryOne } from '../db.js';

const router = express.Router();

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ALLOWED_EMOJIS = new Set(['❤️', '🔥', '🎵', '😭', '✨', '👏', '🎧', '😍']);
const MAX_MESSAGES = 120;
const MAX_QUEUE = 100;
const EMPTY_ROOM_TTL_MS = 1000 * 60 * 5; // 5 menit sebelum room kosong dihapus

// Map<roomCode, RoomState>
const rooms = new Map();

function generateRoomCode() {
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += ROOM_CODE_CHARS[crypto.randomInt(0, ROOM_CODE_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function getTrackFromDb(trackId) {
  if (!trackId) return null;
  const row = queryOne(
    `SELECT t.*, a.name AS artist_name, a.avatar_url AS artist_avatar, a.verified AS artist_verified,
            al.title AS album_title, al.release_year AS album_year, al.accent_color AS album_accent
     FROM tracks t
     JOIN artists a ON a.id = t.artist_id
     LEFT JOIN albums al ON al.id = t.album_id
     WHERE t.id = ?`,
    [Number(trackId)]
  );
  if (!row) return null;
  return {
    id: Number(row.id),
    album_id: row.album_id ? Number(row.album_id) : null,
    artist_id: Number(row.artist_id),
    title: row.title,
    artist_name: row.artist_name,
    artist_avatar: row.artist_avatar,
    album_title: row.album_title,
    album_accent: row.album_accent,
    duration_sec: Number(row.duration_sec || 0),
    audio_url: row.audio_url,
    cover_url: row.cover_url,
    genre: row.genre,
    bpm: Number(row.bpm || 0),
    lyrics: row.lyrics || '',
    play_count: Number(row.play_count || 0),
  };
}

function normalizeTrackInput(input) {
  if (!input) return null;
  const id = Number(input.id);
  if (Number.isFinite(id) && id > 0) {
    const dbTrack = getTrackFromDb(id);
    if (dbTrack) return dbTrack;
  }
  if (!input.title || !input.audio_url) return null;
  return {
    id: Number.isFinite(id) ? id : 0,
    album_id: input.album_id ? Number(input.album_id) : null,
    artist_id: input.artist_id ? Number(input.artist_id) : 0,
    title: String(input.title).slice(0, 120),
    artist_name: String(input.artist_name || 'Unknown Artist').slice(0, 120),
    artist_avatar: input.artist_avatar || null,
    album_title: input.album_title || null,
    album_accent: input.album_accent || '#1DB954',
    duration_sec: Math.max(0, Number(input.duration_sec) || 0),
    audio_url: String(input.audio_url),
    cover_url: input.cover_url || '/media/covers/album-1.svg',
    genre: String(input.genre || 'Pop'),
    bpm: Number(input.bpm || 0),
    lyrics: String(input.lyrics || ''),
    play_count: Number(input.play_count || 0),
  };
}

function sanitizeMemberInput(body, reqUser) {
  const clientId = String(body.clientId || crypto.randomUUID()).trim().slice(0, 64);
  const rawName = body.name || reqUser?.display_name || 'Listener';
  const name = String(rawName).trim().slice(0, 32) || 'Listener';
  const avatar = String(body.avatar || reqUser?.avatar_url || '/media/covers/artist-6.svg').slice(0, 260);
  return {
    id: clientId,
    name,
    avatar,
    joinedAt: Date.now(),
    lastSeen: Date.now(),
  };
}

function computeLivePosition(playback, now = Date.now()) {
  let pos = Number(playback.position || 0);
  if (playback.isPlaying && playback.updatedAt) {
    pos += Math.max(0, (now - playback.updatedAt) / 1000);
  }
  const dur = Number(playback.track?.duration_sec || 0);
  if (dur > 0 && pos > dur) {
    return dur;
  }
  return Math.max(0, pos);
}

function serializeRoom(room, includeMessages = true) {
  const now = Date.now();
  const livePosition = computeLivePosition(room.playback, now);
  return {
    code: room.code,
    name: room.name,
    isPublic: room.isPublic,
    controlMode: room.controlMode, // 'free' | 'host'
    hostId: room.hostId,
    createdAt: room.createdAt,
    sessionStartedAt: room.sessionStartedAt,
    memberCount: room.members.size,
    members: Array.from(room.members.values()).map((m) => ({
      id: m.id,
      name: m.name,
      avatar: m.avatar,
      joinedAt: m.joinedAt,
      isHost: m.id === room.hostId,
      online: (room.streams.get(m.id)?.size || 0) > 0 || now - m.lastSeen < 45000,
    })),
    playback: {
      track: room.playback.track,
      isPlaying: room.playback.isPlaying,
      position: livePosition,
      updatedAt: now,
      updatedBy: room.playback.updatedBy,
      repeatMode: room.playback.repeatMode,
      shuffle: room.playback.shuffle,
      queueIndex: room.playback.queueIndex,
      seq: room.playback.seq,
    },
    queue: room.queue,
    messages: includeMessages ? room.messages : undefined,
    serverTime: now,
  };
}

function serializeRoomSummary(room) {
  const now = Date.now();
  return {
    code: room.code,
    name: room.name,
    controlMode: room.controlMode,
    hostId: room.hostId,
    hostName: room.members.get(room.hostId)?.name || 'Host',
    hostAvatar: room.members.get(room.hostId)?.avatar || '/media/covers/artist-6.svg',
    memberCount: room.members.size,
    membersPreview: Array.from(room.members.values())
      .slice(0, 4)
      .map((m) => ({ id: m.id, name: m.name, avatar: m.avatar })),
    currentTrack: room.playback.track
      ? {
          id: room.playback.track.id,
          title: room.playback.track.title,
          artist_name: room.playback.track.artist_name,
          cover_url: room.playback.track.cover_url,
        }
      : null,
    isPlaying: room.playback.isPlaying,
    createdAt: room.createdAt,
    sessionStartedAt: room.sessionStartedAt,
    serverTime: now,
  };
}

function broadcastEvent(room, eventName, payload) {
  const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const resSet of room.streams.values()) {
    for (const res of resSet) {
      try {
        res.write(data);
      } catch {
        resSet.delete(res);
      }
    }
  }
}

function pushMessage(room, msg) {
  const entry = {
    id: crypto.randomUUID(),
    timestamp: Date.now(),
    ...msg,
  };
  room.messages.push(entry);
  if (room.messages.length > MAX_MESSAGES) {
    room.messages.splice(0, room.messages.length - MAX_MESSAGES);
  }
  broadcastEvent(room, 'chat', entry);
  return entry;
}

function scheduleEmptyCleanup(room) {
  if (room.cleanupTimer) {
    clearTimeout(room.cleanupTimer);
    room.cleanupTimer = null;
  }
  if (room.members.size === 0) {
    room.cleanupTimer = setTimeout(() => {
      if (room.members.size === 0) {
        rooms.delete(room.code);
      }
    }, EMPTY_ROOM_TTL_MS);
  }
}

function clearEmptyCleanup(room) {
  if (room.cleanupTimer) {
    clearTimeout(room.cleanupTimer);
    room.cleanupTimer = null;
  }
}

function canControl(room, memberId) {
  if (room.controlMode === 'free') return true;
  return memberId === room.hostId;
}

function removeMemberFromRoom(room, memberId) {
  const member = room.members.get(memberId);
  if (!member) return;
  room.members.delete(memberId);

  const resSet = room.streams.get(memberId);
  if (resSet) {
    for (const res of resSet) {
      try {
        res.end();
      } catch {
        // ignore
      }
    }
    room.streams.delete(memberId);
  }

  let newHostName = null;
  if (room.hostId === memberId && room.members.size > 0) {
    const nextHost = room.members.values().next().value;
    room.hostId = nextHost.id;
    newHostName = nextHost.name;
  }

  pushMessage(room, {
    type: 'system',
    systemKey: 'left',
    text: `${member.name} left the room`,
    actorName: member.name,
  });

  if (newHostName) {
    pushMessage(room, {
      type: 'system',
      systemKey: 'hostTransferred',
      text: `${newHostName} is now the host`,
      actorName: newHostName,
    });
  }

  broadcastEvent(room, 'room', serializeRoom(room, false));
  scheduleEmptyCleanup(room);
}

// Keep-alive ping for SSE connections
setInterval(() => {
  for (const room of rooms.values()) {
    for (const resSet of room.streams.values()) {
      for (const res of resSet) {
        try {
          res.write(`: ping ${Date.now()}\n\n`);
        } catch {
          resSet.delete(res);
        }
      }
    }
  }
}, 20000).unref();

// GET /api/listen-together/rooms — list public active rooms
router.get('/listen-together/rooms', (_req, res) => {
  const list = [];
  for (const room of rooms.values()) {
    if (room.isPublic && room.members.size > 0) {
      list.push(serializeRoomSummary(room));
    }
  }
  list.sort((a, b) => b.memberCount - a.memberCount || b.createdAt - a.createdAt);
  res.json({ rooms: list, serverTime: Date.now() });
});

// POST /api/listen-together/rooms — create a new room
router.post('/listen-together/rooms', (req, res) => {
  const body = req.body || {};
  const member = sanitizeMemberInput(body, req.user);
  const code = generateRoomCode();
  const roomName = String(body.roomName || body.roomTitle || `${member.name}'s Room`).trim().slice(0, 60);
  const isPublic = body.isPublic !== false;
  const controlMode = body.controlMode === 'host' ? 'host' : 'free';

  let initialTrack = normalizeTrackInput(body.initialTrack);
  let initialQueue = [];
  if (Array.isArray(body.initialQueue) && body.initialQueue.length > 0) {
    initialQueue = body.initialQueue
      .map(normalizeTrackInput)
      .filter(Boolean)
      .slice(0, MAX_QUEUE);
  } else if (initialTrack) {
    initialQueue = [initialTrack];
  } else {
    // Pick a nice default track from the catalog if none provided
    const fallback = queryAll('SELECT id FROM tracks ORDER BY play_count DESC LIMIT 3');
    initialQueue = fallback.map((r) => getTrackFromDb(r.id)).filter(Boolean);
    initialTrack = initialQueue[0] || null;
  }

  let queueIndex = 0;
  if (initialTrack && initialQueue.length) {
    const idx = initialQueue.findIndex((t) => Number(t.id) === Number(initialTrack.id));
    if (idx >= 0) queueIndex = idx;
    else {
      initialQueue.unshift(initialTrack);
      queueIndex = 0;
    }
  }

  const now = Date.now();
  const room = {
    code,
    name: roomName,
    isPublic,
    controlMode,
    hostId: member.id,
    createdAt: now,
    sessionStartedAt: now,
    members: new Map([[member.id, member]]),
    streams: new Map(),
    messages: [],
    queue: initialQueue,
    playback: {
      track: initialTrack,
      isPlaying: Boolean(body.isPlaying && initialTrack),
      position: Math.max(0, Number(body.position) || 0),
      updatedAt: now,
      updatedBy: member.name,
      repeatMode: ['off', 'all', 'one'].includes(body.repeatMode) ? body.repeatMode : 'all',
      shuffle: Boolean(body.shuffle),
      queueIndex,
      seq: 1,
    },
    cleanupTimer: null,
  };

  pushMessage(room, {
    type: 'system',
    systemKey: 'created',
    text: `${member.name} started the listening room`,
    actorName: member.name,
  });

  rooms.set(code, room);
  res.status(201).json({
    room: serializeRoom(room, true),
    memberId: member.id,
  });
});

// GET /api/listen-together/rooms/:code — get room state
router.get('/listen-together/rooms/:code', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const room = rooms.get(code);
  if (!room) {
    return res.status(404).json({ error: 'Room tidak ditemukan atau sudah berakhir.' });
  }
  res.json({ room: serializeRoom(room, true) });
});

// POST /api/listen-together/rooms/:code/join — join a room
router.post('/listen-together/rooms/:code/join', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const room = rooms.get(code);
  if (!room) {
    return res.status(404).json({ error: 'Kode room tidak ditemukan atau sudah berakhir.' });
  }

  clearEmptyCleanup(room);
  const member = sanitizeMemberInput(req.body || {}, req.user);
  const alreadyIn = room.members.has(member.id);
  const previous = room.members.get(member.id);

  room.members.set(member.id, {
    ...member,
    joinedAt: previous?.joinedAt || member.joinedAt,
  });

  if (!alreadyIn) {
    pushMessage(room, {
      type: 'system',
      systemKey: 'joined',
      text: `${member.name} joined Listen Together`,
      actorName: member.name,
    });
  }

  broadcastEvent(room, 'room', serializeRoom(room, false));
  res.json({
    room: serializeRoom(room, true),
    memberId: member.id,
  });
});

// POST /api/listen-together/rooms/:code/leave — leave a room
router.post('/listen-together/rooms/:code/leave', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const room = rooms.get(code);
  if (!room) return res.json({ ok: true });

  const clientId = String(req.body?.clientId || '').trim();
  if (clientId) {
    removeMemberFromRoom(room, clientId);
  }
  res.json({ ok: true });
});

// GET /api/listen-together/rooms/:code/events — SSE stream
router.get('/listen-together/rooms/:code/events', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const room = rooms.get(code);
  if (!room) {
    return res.status(404).json({ error: 'Room tidak ditemukan.' });
  }

  const clientId = String(req.query.clientId || '').trim();
  if (clientId && room.members.has(clientId)) {
    const m = room.members.get(clientId);
    m.lastSeen = Date.now();
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  if (clientId) {
    if (!room.streams.has(clientId)) room.streams.set(clientId, new Set());
    room.streams.get(clientId).add(res);
  }

  // Send immediate snapshot
  res.write(`event: room\ndata: ${JSON.stringify(serializeRoom(room, true))}\n\n`);

  // Broadcast updated online status
  if (clientId && room.members.has(clientId)) {
    broadcastEvent(room, 'room', serializeRoom(room, false));
  }

  req.on('close', () => {
    if (clientId && room.streams.has(clientId)) {
      const set = room.streams.get(clientId);
      set.delete(res);
      if (set.size === 0) {
        room.streams.delete(clientId);
        // Mark lastSeen so brief refreshes don't kick the user
        const member = room.members.get(clientId);
        if (member) {
          member.lastSeen = Date.now();
          broadcastEvent(room, 'room', serializeRoom(room, false));
        }
      }
    }
  });
});

// POST /api/listen-together/rooms/:code/playback — sync playback state
router.post('/listen-together/rooms/:code/playback', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const room = rooms.get(code);
  if (!room) {
    return res.status(404).json({ error: 'Room tidak ditemukan.' });
  }

  const body = req.body || {};
  const clientId = String(body.clientId || '').trim();
  const member = room.members.get(clientId);
  if (!member) {
    return res.status(403).json({ error: 'Kamu belum bergabung ke room ini.' });
  }
  member.lastSeen = Date.now();

  if (!canControl(room, clientId)) {
    return res.status(403).json({ error: 'Mode Host aktif. Hanya host yang bisa mengontrol pemutaran.' });
  }

  const now = Date.now();
  const prevTrackId = room.playback.track?.id;
  let trackChanged = false;

  if (body.track !== undefined) {
    const nextTrack = normalizeTrackInput(body.track);
    if (nextTrack) {
      trackChanged = Number(nextTrack.id) !== Number(prevTrackId);
      room.playback.track = nextTrack;
      // Keep queue consistent if track is not in queue
      const qIdx = room.queue.findIndex((t) => Number(t.id) === Number(nextTrack.id));
      if (qIdx >= 0) {
        room.playback.queueIndex = qIdx;
      } else if (!Array.isArray(body.queue)) {
        room.queue.unshift(nextTrack);
        if (room.queue.length > MAX_QUEUE) room.queue.pop();
        room.playback.queueIndex = 0;
      }
    }
  }

  if (Array.isArray(body.queue)) {
    room.queue = body.queue.map(normalizeTrackInput).filter(Boolean).slice(0, MAX_QUEUE);
  }

  if (Number.isFinite(Number(body.queueIndex))) {
    room.playback.queueIndex = Math.max(0, Math.min(Math.max(0, room.queue.length - 1), Number(body.queueIndex)));
  }

  if (typeof body.isPlaying === 'boolean') {
    room.playback.isPlaying = body.isPlaying;
  }

  if (Number.isFinite(Number(body.position))) {
    room.playback.position = Math.max(0, Number(body.position));
  } else if (trackChanged) {
    room.playback.position = 0;
  } else {
    room.playback.position = computeLivePosition(room.playback, now);
  }

  if (['off', 'all', 'one'].includes(body.repeatMode)) {
    room.playback.repeatMode = body.repeatMode;
  }
  if (typeof body.shuffle === 'boolean') {
    room.playback.shuffle = body.shuffle;
  }

  room.playback.updatedAt = now;
  room.playback.updatedBy = member.name;
  room.playback.seq += 1;

  if (trackChanged && room.playback.track) {
    pushMessage(room, {
      type: 'system',
      systemKey: 'trackChanged',
      text: `${member.name} switched to "${room.playback.track.title}"`,
      actorName: member.name,
      trackTitle: room.playback.track.title,
    });
  }

  const snapshot = serializeRoom(room, false);
  broadcastEvent(room, 'playback', {
    playback: snapshot.playback,
    queue: snapshot.queue,
    serverTime: snapshot.serverTime,
    action: body.action || 'sync',
    actorName: member.name,
  });

  res.json({ room: serializeRoom(room, false) });
});

// POST /api/listen-together/rooms/:code/queue — add/remove track in shared queue
router.post('/listen-together/rooms/:code/queue', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const room = rooms.get(code);
  if (!room) return res.status(404).json({ error: 'Room tidak ditemukan.' });

  const body = req.body || {};
  const clientId = String(body.clientId || '').trim();
  const member = room.members.get(clientId);
  if (!member) return res.status(403).json({ error: 'Kamu belum bergabung ke room ini.' });
  member.lastSeen = Date.now();

  if (body.action === 'remove') {
    if (!canControl(room, clientId)) {
      return res.status(403).json({ error: 'Hanya host yang dapat mengubah antrean.' });
    }
    const idx = Number(body.index);
    if (Number.isInteger(idx) && idx >= 0 && idx < room.queue.length && idx !== room.playback.queueIndex) {
      room.queue.splice(idx, 1);
      if (idx < room.playback.queueIndex) {
        room.playback.queueIndex = Math.max(0, room.playback.queueIndex - 1);
      }
    }
  } else {
    // Allow anyone in the room to suggest/add a song in free mode, or host in host mode
    if (!canControl(room, clientId)) {
      return res.status(403).json({ error: 'Mode Host aktif. Minta host menambahkan lagu.' });
    }
    const track = normalizeTrackInput(body.track);
    if (!track) return res.status(400).json({ error: 'Lagu tidak valid.' });
    if (room.queue.length >= MAX_QUEUE) {
      return res.status(400).json({ error: 'Antrean penuh.' });
    }
    room.queue.push(track);

    if (!room.playback.track) {
      room.playback.track = track;
      room.playback.queueIndex = 0;
      room.playback.position = 0;
      room.playback.updatedAt = Date.now();
      room.playback.seq += 1;
    }

    pushMessage(room, {
      type: 'system',
      systemKey: 'queued',
      text: `${member.name} added "${track.title}" to the queue`,
      actorName: member.name,
      trackTitle: track.title,
    });
  }

  room.playback.seq += 1;
  broadcastEvent(room, 'room', serializeRoom(room, false));
  res.json({ room: serializeRoom(room, false) });
});

// PATCH /api/listen-together/rooms/:code/settings — host updates room settings
router.patch('/listen-together/rooms/:code/settings', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const room = rooms.get(code);
  if (!room) return res.status(404).json({ error: 'Room tidak ditemukan.' });

  const body = req.body || {};
  const clientId = String(body.clientId || '').trim();
  if (clientId !== room.hostId) {
    return res.status(403).json({ error: 'Hanya host yang bisa mengubah pengaturan room.' });
  }

  if (body.controlMode === 'free' || body.controlMode === 'host') {
    room.controlMode = body.controlMode;
    pushMessage(room, {
      type: 'system',
      systemKey: room.controlMode === 'free' ? 'modeFree' : 'modeHost',
      text:
        room.controlMode === 'free'
          ? 'Switched to Free Control — everyone can DJ'
          : 'Switched to Host Mode — only the host controls playback',
    });
  }

  if (typeof body.isPublic === 'boolean') {
    room.isPublic = body.isPublic;
  }

  if (typeof body.name === 'string' && body.name.trim()) {
    room.name = body.name.trim().slice(0, 60);
  }

  broadcastEvent(room, 'room', serializeRoom(room, false));
  res.json({ room: serializeRoom(room, false) });
});

// POST /api/listen-together/rooms/:code/chat — send chat message
router.post('/listen-together/rooms/:code/chat', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const room = rooms.get(code);
  if (!room) return res.status(404).json({ error: 'Room tidak ditemukan.' });

  const body = req.body || {};
  const clientId = String(body.clientId || '').trim();
  const member = room.members.get(clientId);
  if (!member) return res.status(403).json({ error: 'Kamu belum bergabung ke room ini.' });
  member.lastSeen = Date.now();

  const text = String(body.text || '').trim().slice(0, 300);
  if (!text) return res.status(400).json({ error: 'Pesan tidak boleh kosong.' });

  const entry = pushMessage(room, {
    type: 'chat',
    senderId: member.id,
    senderName: member.name,
    senderAvatar: member.avatar,
    text,
  });

  res.status(201).json({ message: entry });
});

// POST /api/listen-together/rooms/:code/reaction — send floating emoji reaction
router.post('/listen-together/rooms/:code/reaction', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const room = rooms.get(code);
  if (!room) return res.status(404).json({ error: 'Room tidak ditemukan.' });

  const body = req.body || {};
  const clientId = String(body.clientId || '').trim();
  const member = room.members.get(clientId);
  if (!member) return res.status(403).json({ error: 'Kamu belum bergabung ke room ini.' });
  member.lastSeen = Date.now();

  const emoji = String(body.emoji || '❤️');
  if (!ALLOWED_EMOJIS.has(emoji)) {
    return res.status(400).json({ error: 'Reaksi tidak didukung.' });
  }

  const reaction = {
    id: crypto.randomUUID(),
    emoji,
    senderId: member.id,
    senderName: member.name,
    timestamp: Date.now(),
  };
  broadcastEvent(room, 'reaction', reaction);
  res.json({ reaction });
});

export default router;
