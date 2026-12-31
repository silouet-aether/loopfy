// Local BroadcastChannel + localStorage fallback for static deployments (e.g. Netlify)
// Allows real-time Listen Together sync across browser tabs on the same origin.

const STORAGE_KEY = 'sonora_lt_rooms_v1';
const CHANNEL_NAME = 'sonora-listen-together';
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

let bc = null;
const localListeners = new Set();

function ensureChannel() {
  if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return null;
  if (!bc) {
    bc = new BroadcastChannel(CHANNEL_NAME);
    bc.onmessage = (event) => {
      for (const fn of localListeners) fn(event.data);
    };
  }
  return bc;
}

function readRooms() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeRooms(rooms) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rooms));
  } catch {
    // ignore storage quota
  }
}

function emit(code, eventName, payload) {
  const msg = { code, eventName, payload, timestamp: Date.now() };
  ensureChannel()?.postMessage(msg);
  for (const fn of localListeners) fn(msg);
}

function genCode(existing) {
  for (let i = 0; i < 20; i++) {
    let c = '';
    for (let j = 0; j < 6; j++) c += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
    if (!existing[c]) return c;
  }
  return String(Date.now()).slice(-6);
}

function computeLivePosition(playback, now = Date.now()) {
  let pos = Number(playback.position || 0);
  if (playback.isPlaying && playback.updatedAt) {
    pos += Math.max(0, (now - playback.updatedAt) / 1000);
  }
  const dur = Number(playback.track?.duration_sec || 0);
  if (dur > 0 && pos > dur) return dur;
  return Math.max(0, pos);
}

function serializeRoom(room, includeMessages = true) {
  const now = Date.now();
  return {
    ...room,
    memberCount: room.members.length,
    members: room.members.map((m) => ({
      ...m,
      isHost: m.id === room.hostId,
      online: true,
    })),
    playback: {
      ...room.playback,
      position: computeLivePosition(room.playback, now),
      updatedAt: now,
    },
    messages: includeMessages ? room.messages : undefined,
    serverTime: now,
  };
}

function pushMsg(room, msg) {
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: Date.now(),
    ...msg,
  };
  room.messages = [...(room.messages || []), entry].slice(-120);
  return entry;
}

export const listenTogetherLocal = {
  listRooms() {
    const rooms = readRooms();
    const list = Object.values(rooms)
      .filter((r) => r.isPublic && r.members?.length > 0)
      .map((r) => ({
        code: r.code,
        name: r.name,
        controlMode: r.controlMode,
        hostId: r.hostId,
        hostName: r.members.find((m) => m.id === r.hostId)?.name || 'Host',
        hostAvatar: r.members.find((m) => m.id === r.hostId)?.avatar || '/media/covers/artist-6.svg',
        memberCount: r.members.length,
        membersPreview: r.members.slice(0, 4),
        currentTrack: r.playback?.track
          ? {
              id: r.playback.track.id,
              title: r.playback.track.title,
              artist_name: r.playback.track.artist_name,
              cover_url: r.playback.track.cover_url,
            }
          : null,
        isPlaying: Boolean(r.playback?.isPlaying),
        createdAt: r.createdAt,
        sessionStartedAt: r.sessionStartedAt,
        serverTime: Date.now(),
      }))
      .sort((a, b) => b.memberCount - a.memberCount || b.createdAt - a.createdAt);
    return { rooms: list, serverTime: Date.now() };
  },

  createRoom(body) {
    const rooms = readRooms();
    const code = genCode(rooms);
    const now = Date.now();
    const member = {
      id: body.clientId || `${now}-${Math.random().toString(36).slice(2, 8)}`,
      name: String(body.name || 'Listener').slice(0, 32),
      avatar: body.avatar || '/media/covers/artist-6.svg',
      joinedAt: now,
    };
    const queue = Array.isArray(body.initialQueue) && body.initialQueue.length
      ? body.initialQueue
      : body.initialTrack
      ? [body.initialTrack]
      : [];
    const track = body.initialTrack || queue[0] || null;
    const room = {
      code,
      name: String(body.roomName || body.name || `${member.name}'s Room`).slice(0, 60),
      isPublic: body.isPublic !== false,
      controlMode: body.controlMode === 'host' ? 'host' : 'free',
      hostId: member.id,
      createdAt: now,
      sessionStartedAt: now,
      members: [member],
      queue,
      messages: [],
      playback: {
        track,
        isPlaying: Boolean(body.isPlaying && track),
        position: Math.max(0, Number(body.position) || 0),
        updatedAt: now,
        updatedBy: member.name,
        repeatMode: body.repeatMode || 'all',
        shuffle: Boolean(body.shuffle),
        queueIndex: track ? Math.max(0, queue.findIndex((t) => Number(t.id) === Number(track.id))) : 0,
        seq: 1,
      },
    };
    pushMsg(room, { type: 'system', text: `${member.name} started the listening room`, systemKey: 'created', actorName: member.name });
    rooms[code] = room;
    writeRooms(rooms);
    return { room: serializeRoom(room, true), memberId: member.id };
  },

  getRoom(code) {
    const rooms = readRooms();
    const room = rooms[String(code).toUpperCase()];
    if (!room) throw new Error('Room not found.');
    return { room: serializeRoom(room, true) };
  },

  joinRoom(code, body) {
    const rooms = readRooms();
    const upper = String(code).toUpperCase();
    const room = rooms[upper];
    if (!room) throw new Error('Room code not found.');
    const now = Date.now();
    const clientId = body.clientId || `${now}-${Math.random().toString(36).slice(2, 8)}`;
    const existing = room.members.find((m) => m.id === clientId);
    const member = {
      id: clientId,
      name: String(body.name || 'Listener').slice(0, 32),
      avatar: body.avatar || '/media/covers/artist-6.svg',
      joinedAt: existing?.joinedAt || now,
    };
    if (!existing) {
      room.members.push(member);
      const entry = pushMsg(room, { type: 'system', text: `${member.name} joined Listen Together`, systemKey: 'joined', actorName: member.name });
      emit(upper, 'chat', entry);
    } else {
      Object.assign(existing, member);
    }
    writeRooms(rooms);
    emit(upper, 'room', serializeRoom(room, false));
    return { room: serializeRoom(room, true), memberId: member.id };
  },

  leaveRoom(code, clientId) {
    const rooms = readRooms();
    const upper = String(code).toUpperCase();
    const room = rooms[upper];
    if (!room) return { ok: true };
    const idx = room.members.findIndex((m) => m.id === clientId);
    if (idx >= 0) {
      const [removed] = room.members.splice(idx, 1);
      const entry = pushMsg(room, { type: 'system', text: `${removed.name} left the room`, systemKey: 'left', actorName: removed.name });
      emit(upper, 'chat', entry);
      if (room.hostId === clientId && room.members.length > 0) {
        room.hostId = room.members[0].id;
        const hostEntry = pushMsg(room, { type: 'system', text: `${room.members[0].name} is now the host`, systemKey: 'hostTransferred', actorName: room.members[0].name });
        emit(upper, 'chat', hostEntry);
      }
      if (room.members.length === 0) {
        delete rooms[upper];
      } else {
        emit(upper, 'room', serializeRoom(room, false));
      }
      writeRooms(rooms);
    }
    return { ok: true };
  },

  updatePlayback(code, body) {
    const rooms = readRooms();
    const upper = String(code).toUpperCase();
    const room = rooms[upper];
    if (!room) throw new Error('Room not found.');
    const member = room.members.find((m) => m.id === body.clientId);
    if (!member) throw new Error('Not a member.');
    if (room.controlMode === 'host' && room.hostId !== member.id) {
      throw new Error('Host mode is active.');
    }
    const now = Date.now();
    const prevId = room.playback.track?.id;
    let changed = false;
    if (body.track) {
      changed = Number(body.track.id) !== Number(prevId);
      room.playback.track = body.track;
    }
    if (Array.isArray(body.queue)) room.queue = body.queue;
    if (Number.isFinite(Number(body.queueIndex))) room.playback.queueIndex = Number(body.queueIndex);
    if (typeof body.isPlaying === 'boolean') room.playback.isPlaying = body.isPlaying;
    if (Number.isFinite(Number(body.position))) room.playback.position = Math.max(0, Number(body.position));
    else if (changed) room.playback.position = 0;
    else room.playback.position = computeLivePosition(room.playback, now);
    if (body.repeatMode) room.playback.repeatMode = body.repeatMode;
    if (typeof body.shuffle === 'boolean') room.playback.shuffle = body.shuffle;
    room.playback.updatedAt = now;
    room.playback.updatedBy = member.name;
    room.playback.seq += 1;

    if (changed && room.playback.track) {
      const entry = pushMsg(room, { type: 'system', text: `${member.name} switched to "${room.playback.track.title}"`, systemKey: 'trackChanged', actorName: member.name, trackTitle: room.playback.track.title });
      emit(upper, 'chat', entry);
    }

    writeRooms(rooms);
    const snap = serializeRoom(room, false);
    emit(upper, 'playback', { playback: snap.playback, queue: snap.queue, serverTime: snap.serverTime, action: body.action || 'sync', actorName: member.name });
    return { room: snap };
  },

  updateQueue(code, body) {
    const rooms = readRooms();
    const upper = String(code).toUpperCase();
    const room = rooms[upper];
    if (!room) throw new Error('Room not found.');
    const member = room.members.find((m) => m.id === body.clientId);
    if (!member) throw new Error('Not a member.');
    if (room.controlMode === 'host' && room.hostId !== member.id) {
      throw new Error('Host mode is active.');
    }
    if (body.action === 'remove') {
      const idx = Number(body.index);
      if (idx >= 0 && idx < room.queue.length && idx !== room.playback.queueIndex) {
        room.queue.splice(idx, 1);
        if (idx < room.playback.queueIndex) room.playback.queueIndex = Math.max(0, room.playback.queueIndex - 1);
      }
    } else if (body.track) {
      room.queue.push(body.track);
      const entry = pushMsg(room, { type: 'system', text: `${member.name} added "${body.track.title}" to the queue`, systemKey: 'queued', actorName: member.name, trackTitle: body.track.title });
      emit(upper, 'chat', entry);
    }
    room.playback.seq += 1;
    writeRooms(rooms);
    const snap = serializeRoom(room, false);
    emit(upper, 'room', snap);
    return { room: snap };
  },

  updateSettings(code, body) {
    const rooms = readRooms();
    const upper = String(code).toUpperCase();
    const room = rooms[upper];
    if (!room) throw new Error('Room not found.');
    if (room.hostId !== body.clientId) throw new Error('Only host can update settings.');
    if (body.controlMode === 'free' || body.controlMode === 'host') {
      room.controlMode = body.controlMode;
      const entry = pushMsg(room, { type: 'system', systemKey: body.controlMode === 'free' ? 'modeFree' : 'modeHost', text: body.controlMode === 'free' ? 'Switched to Free Control' : 'Switched to Host Mode' });
      emit(upper, 'chat', entry);
    }
    if (typeof body.isPublic === 'boolean') room.isPublic = body.isPublic;
    writeRooms(rooms);
    const snap = serializeRoom(room, false);
    emit(upper, 'room', snap);
    return { room: snap };
  },

  sendChat(code, body) {
    const rooms = readRooms();
    const upper = String(code).toUpperCase();
    const room = rooms[upper];
    if (!room) throw new Error('Room not found.');
    const member = room.members.find((m) => m.id === body.clientId);
    if (!member) throw new Error('Not a member.');
    const entry = pushMsg(room, {
      type: 'chat',
      senderId: member.id,
      senderName: member.name,
      senderAvatar: member.avatar,
      text: String(body.text || '').trim().slice(0, 300),
    });
    writeRooms(rooms);
    emit(upper, 'chat', entry);
    return { message: entry };
  },

  sendReaction(code, body) {
    const upper = String(code).toUpperCase();
    const reaction = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      emoji: body.emoji || '❤️',
      senderId: body.clientId,
      senderName: body.senderName || 'Listener',
      timestamp: Date.now(),
    };
    emit(upper, 'reaction', reaction);
    return { reaction };
  },

  subscribe(code, handlers) {
    const upper = String(code).toUpperCase();
    ensureChannel();
    const listener = (msg) => {
      if (!msg || msg.code !== upper) return;
      if (msg.eventName === 'room') handlers.onRoom?.(msg.payload);
      else if (msg.eventName === 'playback') handlers.onPlayback?.(msg.payload);
      else if (msg.eventName === 'chat') handlers.onChat?.(msg.payload);
      else if (msg.eventName === 'reaction') handlers.onReaction?.(msg.payload);
    };
    localListeners.add(listener);
    return () => {
      localListeners.delete(listener);
    };
  },
};
