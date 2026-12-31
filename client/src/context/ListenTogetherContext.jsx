import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, getApiUrl, isRemoteMode } from '../lib/api';
import { listenTogetherLocal } from '../lib/listenTogetherLocal';
import { useAuth } from './AuthContext';
import { useLanguage } from './LanguageContext';
import { usePlayer } from './PlayerContext';

const ListenTogetherContext = createContext(null);

const CLIENT_ID_KEY = 'sonora_lt_client_id';
const PROFILE_KEY = 'sonora_lt_profile';

export const PRESET_AVATARS = [
  '/media/covers/artist-1.svg',
  '/media/covers/artist-2.svg',
  '/media/covers/artist-3.svg',
  '/media/covers/artist-4.svg',
  '/media/covers/artist-5.svg',
  '/media/covers/artist-6.svg',
];

export const REACTION_EMOJIS = ['❤️', '🔥', '🎵', '😭', '✨', '👏'];

function getOrCreateClientId() {
  let id = sessionStorage.getItem(CLIENT_ID_KEY);
  if (!id) {
    id = typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `c-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(CLIENT_ID_KEY, id);
  }
  return id;
}

export function ListenTogetherProvider({ children, onToast }) {
  const { user, authenticated } = useAuth();
  const { t } = useLanguage();
  const player = usePlayer();

  const clientId = useMemo(() => getOrCreateClientId(), []);

  const [profile, setProfileState] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null');
      if (saved?.name) return saved;
    } catch {
      // ignore
    }
    return { name: '', avatar: PRESET_AVATARS[5] };
  });

  // Auto-fill from authenticated account if user hasn't picked a custom name
  useEffect(() => {
    if (authenticated && user) {
      setProfileState((prev) => {
        if (prev.name && prev.customized) return prev;
        return {
          name: user.display_name || user.username || prev.name,
          avatar: user.avatar_url || prev.avatar,
          customized: false,
        };
      });
    }
  }, [authenticated, user]);

  const updateProfile = useCallback((next) => {
    setProfileState((prev) => {
      const merged = { ...prev, ...next, customized: true };
      try {
        localStorage.setItem(PROFILE_KEY, JSON.stringify(merged));
      } catch {
        // ignore
      }
      return merged;
    });
  }, []);

  const [room, setRoom] = useState(null);
  const [messages, setMessages] = useState([]);
  const [publicRooms, setPublicRooms] = useState([]);
  const [reactions, setReactions] = useState([]);
  const [syncStatus, setSyncStatus] = useState('idle'); // 'idle' | 'synced' | 'connecting' | 'blocked'
  const [needsAudioUnlock, setNeedsAudioUnlock] = useState(false);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [isRemote, setIsRemote] = useState(true);
  const [pendingInviteCode, setPendingInviteCode] = useState(null);
  const [sessionElapsedSec, setSessionElapsedSec] = useState(0);

  const serverOffsetRef = useRef(0);
  const roomRef = useRef(null);
  const eventSourceRef = useRef(null);
  const localUnsubRef = useRef(null);
  const latestPlaybackRef = useRef(null);
  const lastSeqRef = useRef(0);

  roomRef.current = room;

  const isInRoom = Boolean(room);
  const isHost = Boolean(room && room.hostId === clientId);
  const canControl = Boolean(room && (room.controlMode === 'free' || room.hostId === clientId));

  const effectiveProfile = useMemo(() => {
    const fallbackName = authenticated && user?.display_name
      ? user.display_name
      : `Listener ${clientId.slice(0, 4).toUpperCase()}`;
    return {
      name: (profile.name || fallbackName).trim().slice(0, 32),
      avatar: profile.avatar || user?.avatar_url || PRESET_AVATARS[5],
    };
  }, [authenticated, clientId, profile.avatar, profile.name, user]);

  useEffect(() => {
    isRemoteMode().then(setIsRemote).catch(() => {});
  }, []);

  // Capture ?room=CODE invite query param once on mount
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('room');
      if (code && code.trim().length >= 4) {
        setPendingInviteCode(code.trim().toUpperCase());
      }
    } catch {
      // ignore
    }
  }, []);

  // Live timer for "Listening together for MM:SS"
  useEffect(() => {
    if (!room?.sessionStartedAt) {
      setSessionElapsedSec(0);
      return;
    }
    const tick = () => {
      const serverNow = Date.now() + serverOffsetRef.current;
      setSessionElapsedSec(Math.max(0, Math.floor((serverNow - room.sessionStartedAt) / 1000)));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [room?.sessionStartedAt]);

  const spawnReaction = useCallback((reaction) => {
    const id = reaction.id || `${Date.now()}-${Math.random()}`;
    const leftPct = 15 + Math.random() * 70;
    const item = { ...reaction, id, leftPct };
    setReactions((prev) => [...prev.slice(-24), item]);
    setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== id));
    }, 2800);
  }, []);

  const syncWithPlaybackSnapshot = useCallback(
    async (playback, queue, serverTime) => {
      if (Number.isFinite(Number(serverTime))) {
        serverOffsetRef.current = Number(serverTime) - Date.now();
      }
      if (!playback) return;
      latestPlaybackRef.current = { playback, queue, serverTime };

      const serverNow = Date.now() + serverOffsetRef.current;
      let expectedPos = Number(playback.position || 0);
      if (playback.isPlaying && playback.updatedAt) {
        expectedPos += Math.max(0, (serverNow - Number(playback.updatedAt)) / 1000);
      }
      const dur = Number(playback.track?.duration_sec || 0);
      if (dur > 0 && expectedPos > dur) expectedPos = dur;

      const result = await player.applyRemotePlayback({
        track: playback.track,
        isPlaying: playback.isPlaying,
        position: expectedPos,
        queue,
        queueIndex: playback.queueIndex,
        repeatMode: playback.repeatMode,
        shuffle: playback.shuffle,
      });

      if (result?.blocked) {
        setNeedsAudioUnlock(true);
        setSyncStatus('blocked');
      } else {
        setNeedsAudioUnlock(false);
        setSyncStatus('synced');
      }
    },
    [player]
  );

  const manualResync = useCallback(async () => {
    const active = roomRef.current;
    if (!active) return;
    try {
      const data = await api.getListenRoom(active.code);
      if (data?.room) {
        setRoom(data.room);
        await syncWithPlaybackSnapshot(data.room.playback, data.room.queue, data.room.serverTime);
        onToast?.(t('listenSyncedToast'));
      }
    } catch (err) {
      onToast?.(err.message || t('listenRoomNotFound'), 'error');
    }
  }, [onToast, syncWithPlaybackSnapshot, t]);

  const disconnectStreams = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    if (localUnsubRef.current) {
      localUnsubRef.current();
      localUnsubRef.current = null;
    }
  }, []);

  const connectStreams = useCallback(
    async (code) => {
      disconnectStreams();
      setSyncStatus('connecting');
      const remote = await isRemoteMode();

      const handleRoom = (nextRoom) => {
        if (!nextRoom) return;
        if (Number.isFinite(Number(nextRoom.serverTime))) {
          serverOffsetRef.current = Number(nextRoom.serverTime) - Date.now();
        }
        setRoom(nextRoom);
        if (Array.isArray(nextRoom.messages)) {
          setMessages(nextRoom.messages);
        }
        // Only apply playback on initial snapshot or newer seq
        if (nextRoom.playback && Number(nextRoom.playback.seq || 0) > lastSeqRef.current) {
          lastSeqRef.current = Number(nextRoom.playback.seq || 0);
          syncWithPlaybackSnapshot(nextRoom.playback, nextRoom.queue, nextRoom.serverTime);
        }
      };

      const handlePlayback = (payload) => {
        if (!payload?.playback) return;
        const seq = Number(payload.playback.seq || 0);
        if (seq > 0 && seq < lastSeqRef.current) return;
        lastSeqRef.current = seq;
        setRoom((prev) =>
          prev
            ? {
                ...prev,
                playback: payload.playback,
                queue: payload.queue || prev.queue,
                serverTime: payload.serverTime || prev.serverTime,
              }
            : prev
        );
        syncWithPlaybackSnapshot(payload.playback, payload.queue, payload.serverTime);
      };

      const handleChat = (entry) => {
        if (!entry) return;
        setMessages((prev) => {
          if (prev.some((m) => m.id === entry.id)) return prev;
          return [...prev.slice(-119), entry];
        });
      };

      const handleReaction = (reaction) => {
        if (!reaction) return;
        spawnReaction(reaction);
      };

      if (remote) {
        const url = getApiUrl(
          `/api/listen-together/rooms/${encodeURIComponent(code)}/events?clientId=${encodeURIComponent(clientId)}`
        );
        const es = new EventSource(url, { withCredentials: true });
        es.addEventListener('room', (ev) => {
          try {
            handleRoom(JSON.parse(ev.data));
          } catch {
            // ignore
          }
        });
        es.addEventListener('playback', (ev) => {
          try {
            handlePlayback(JSON.parse(ev.data));
          } catch {
            // ignore
          }
        });
        es.addEventListener('chat', (ev) => {
          try {
            handleChat(JSON.parse(ev.data));
          } catch {
            // ignore
          }
        });
        es.addEventListener('reaction', (ev) => {
          try {
            handleReaction(JSON.parse(ev.data));
          } catch {
            // ignore
          }
        });
        es.onopen = () => setSyncStatus('synced');
        es.onerror = () => setSyncStatus('connecting');
        eventSourceRef.current = es;
      } else {
        localUnsubRef.current = listenTogetherLocal.subscribe(code, {
          onRoom: handleRoom,
          onPlayback: handlePlayback,
          onChat: handleChat,
          onReaction: handleReaction,
        });
        setSyncStatus('synced');
      }
    },
    [clientId, disconnectStreams, spawnReaction, syncWithPlaybackSnapshot]
  );

  // Hook PlayerContext user actions into room broadcasts
  useEffect(() => {
    player.setRoomInterceptor({
      isInRoom: () => Boolean(roomRef.current),
      canControl: () => {
        const r = roomRef.current;
        if (!r) return true;
        return r.controlMode === 'free' || r.hostId === clientId;
      },
      onUserAction: (action, payload) => {
        const r = roomRef.current;
        if (!r) return;
        api
          .syncListenPlayback(r.code, {
            clientId,
            action,
            ...payload,
          })
          .then((res) => {
            if (res?.room?.playback?.seq) {
              lastSeqRef.current = Math.max(lastSeqRef.current, Number(res.room.playback.seq));
            }
          })
          .catch((err) => {
            onToast?.(err.message || t('listenHostOnlyToast'), 'error');
          });
      },
      onQueueAction: (action, payload) => {
        const r = roomRef.current;
        if (!r) return;
        api
          .updateListenQueue(r.code, {
            clientId,
            action,
            ...payload,
          })
          .catch((err) => {
            onToast?.(err.message || t('listenHostOnlyToast'), 'error');
          });
      },
    });
    return () => player.setRoomInterceptor(null);
  }, [clientId, onToast, player, t]);

  // Periodic drift correction while playing in a room
  useEffect(() => {
    if (!room?.code || !room?.playback?.isPlaying) return;
    const id = setInterval(() => {
      const snap = latestPlaybackRef.current;
      const audio = player.audioRef.current;
      if (!snap?.playback?.isPlaying || !audio || !snap.playback.track) return;
      const serverNow = Date.now() + serverOffsetRef.current;
      const expected = Number(snap.playback.position || 0) + Math.max(0, (serverNow - Number(snap.playback.updatedAt || serverNow)) / 1000);
      const dur = Number(audio.duration || snap.playback.track.duration_sec || 0);
      if (dur > 0 && expected >= dur - 0.5) return;
      if (Math.abs(audio.currentTime - expected) > 2.2 && audio.readyState >= 1) {
        try {
          audio.currentTime = Math.min(dur || expected, expected);
        } catch {
          // ignore
        }
      }
    }, 5000);
    return () => clearInterval(id);
  }, [player.audioRef, room?.code, room?.playback?.isPlaying]);

  // Clean up SSE on unmount
  useEffect(() => {
    return () => {
      disconnectStreams();
    };
  }, [disconnectStreams]);

  // Best-effort leave beacon on tab close
  useEffect(() => {
    const onBeforeUnload = () => {
      const r = roomRef.current;
      if (!r) return;
      try {
        const payload = JSON.stringify({ clientId });
        if (navigator.sendBeacon) {
          const blob = new Blob([payload], { type: 'application/json' });
          navigator.sendBeacon(getApiUrl(`/api/listen-together/rooms/${encodeURIComponent(r.code)}/leave`), blob);
        }
      } catch {
        // ignore
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [clientId]);

  const refreshPublicRooms = useCallback(async () => {
    setLoadingRooms(true);
    try {
      const data = await api.listenRooms();
      setPublicRooms(data.rooms || []);
    } catch {
      setPublicRooms([]);
    } finally {
      setLoadingRooms(false);
    }
  }, []);

  const createRoom = useCallback(
    async ({ name, isPublic = true, controlMode = 'free', useCurrentTrack = true } = {}) => {
      setBusy(true);
      try {
        if (roomRef.current) {
          await api.leaveListenRoom(roomRef.current.code, clientId).catch(() => {});
          disconnectStreams();
        }
        const payload = {
          clientId,
          name: effectiveProfile.name,
          avatar: effectiveProfile.avatar,
          roomName: name?.trim() || `${effectiveProfile.name}'s Room`,
          isPublic,
          controlMode,
          initialTrack: useCurrentTrack ? player.currentTrack : null,
          initialQueue: useCurrentTrack && player.queue?.length ? player.queue : undefined,
          position: useCurrentTrack ? player.currentTime || 0 : 0,
          isPlaying: useCurrentTrack ? player.isPlaying : false,
          repeatMode: player.repeatMode,
          shuffle: player.shuffle,
        };
        const res = await api.createListenRoom(payload);
        const created = res.room;
        lastSeqRef.current = Number(created.playback?.seq || 0);
        setRoom(created);
        setMessages(created.messages || []);
        await connectStreams(created.code);
        await syncWithPlaybackSnapshot(created.playback, created.queue, created.serverTime);
        onToast?.(t('listenRoomCreatedToast', { code: created.code }));
        return created;
      } catch (err) {
        onToast?.(err.message || 'Error', 'error');
        throw err;
      } finally {
        setBusy(false);
      }
    },
    [clientId, connectStreams, disconnectStreams, effectiveProfile, onToast, player, syncWithPlaybackSnapshot, t]
  );

  const joinRoom = useCallback(
    async (code) => {
      const clean = String(code || '').trim().toUpperCase();
      if (!clean) return null;
      setBusy(true);
      try {
        if (roomRef.current && roomRef.current.code !== clean) {
          await api.leaveListenRoom(roomRef.current.code, clientId).catch(() => {});
          disconnectStreams();
        }
        const res = await api.joinListenRoom(clean, {
          clientId,
          name: effectiveProfile.name,
          avatar: effectiveProfile.avatar,
        });
        const joined = res.room;
        lastSeqRef.current = Number(joined.playback?.seq || 0);
        setRoom(joined);
        setMessages(joined.messages || []);
        setPendingInviteCode(null);
        // Clean ?room= from URL bar gracefully
        try {
          const url = new URL(window.location.href);
          if (url.searchParams.has('room')) {
            url.searchParams.delete('room');
            window.history.replaceState({}, '', url.toString());
          }
        } catch {
          // ignore
        }
        await connectStreams(joined.code);
        await syncWithPlaybackSnapshot(joined.playback, joined.queue, joined.serverTime);
        onToast?.(t('listenJoinedToast', { code: joined.code }));
        return joined;
      } catch (err) {
        onToast?.(err.message || t('listenRoomNotFound'), 'error');
        throw err;
      } finally {
        setBusy(false);
      }
    },
    [clientId, connectStreams, disconnectStreams, effectiveProfile, onToast, syncWithPlaybackSnapshot, t]
  );

  const leaveRoom = useCallback(async () => {
    const active = roomRef.current;
    disconnectStreams();
    setRoom(null);
    setMessages([]);
    setReactions([]);
    setSyncStatus('idle');
    setNeedsAudioUnlock(false);
    lastSeqRef.current = 0;
    if (active) {
      await api.leaveListenRoom(active.code, clientId).catch(() => {});
      onToast?.(t('listenLeftToast'));
    }
    refreshPublicRooms();
  }, [clientId, disconnectStreams, onToast, refreshPublicRooms, t]);

  const sendMessage = useCallback(
    async (text) => {
      const active = roomRef.current;
      const clean = String(text || '').trim();
      if (!active || !clean) return;
      try {
        await api.sendListenChat(active.code, { clientId, text: clean });
      } catch (err) {
        onToast?.(err.message || 'Error', 'error');
      }
    },
    [clientId, onToast]
  );

  const sendReaction = useCallback(
    async (emoji) => {
      const active = roomRef.current;
      if (!active) return;
      try {
        await api.sendListenReaction(active.code, {
          clientId,
          emoji,
          senderName: effectiveProfile.name,
        });
      } catch {
        // ignore
      }
    },
    [clientId, effectiveProfile.name]
  );

  const toggleControlMode = useCallback(async () => {
    const active = roomRef.current;
    if (!active || active.hostId !== clientId) return;
    const nextMode = active.controlMode === 'free' ? 'host' : 'free';
    try {
      await api.updateListenSettings(active.code, { clientId, controlMode: nextMode });
    } catch (err) {
      onToast?.(err.message || 'Error', 'error');
    }
  }, [clientId, onToast]);

  const toggleRoomVisibility = useCallback(async () => {
    const active = roomRef.current;
    if (!active || active.hostId !== clientId) return;
    try {
      await api.updateListenSettings(active.code, { clientId, isPublic: !active.isPublic });
    } catch (err) {
      onToast?.(err.message || 'Error', 'error');
    }
  }, [clientId, onToast]);

  const addTrackToRoomQueue = useCallback(
    async (track) => {
      const active = roomRef.current;
      if (!active || !track) return;
      try {
        await api.updateListenQueue(active.code, { clientId, action: 'add', track });
        onToast?.(t('addedToQueueToast', { title: track.title }));
      } catch (err) {
        onToast?.(err.message || t('listenHostOnlyToast'), 'error');
      }
    },
    [clientId, onToast, t]
  );

  const removeTrackFromRoomQueue = useCallback(
    async (index) => {
      const active = roomRef.current;
      if (!active) return;
      try {
        await api.updateListenQueue(active.code, { clientId, action: 'remove', index });
      } catch (err) {
        onToast?.(err.message || t('listenHostOnlyToast'), 'error');
      }
    },
    [clientId, onToast, t]
  );

  const getInviteLink = useCallback(() => {
    if (!room?.code) return '';
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('room', room.code);
      return url.toString();
    } catch {
      return `?room=${room.code}`;
    }
  }, [room?.code]);

  return (
    <ListenTogetherContext.Provider
      value={{
        clientId,
        profile: effectiveProfile,
        rawProfile: profile,
        updateProfile,
        room,
        messages,
        publicRooms,
        reactions,
        syncStatus,
        needsAudioUnlock,
        loadingRooms,
        busy,
        isRemote,
        isInRoom,
        isHost,
        canControl,
        pendingInviteCode,
        setPendingInviteCode,
        sessionElapsedSec,
        refreshPublicRooms,
        createRoom,
        joinRoom,
        leaveRoom,
        manualResync,
        sendMessage,
        sendReaction,
        toggleControlMode,
        toggleRoomVisibility,
        addTrackToRoomQueue,
        removeTrackFromRoomQueue,
        getInviteLink,
      }}
    >
      {children}
    </ListenTogetherContext.Provider>
  );
}

export function useListenTogether() {
  return useContext(ListenTogetherContext);
}
