import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { useLanguage } from './LanguageContext';

const PlayerContext = createContext(null);

export function PlayerProvider({ children, onLibraryChange, onToast }) {
  const { t } = useLanguage();
  const audioRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const sourceRef = useRef(null);
  const roomInterceptorRef = useRef(null);
  const pendingSeekRef = useRef(null);
  const lastRemoteTrackIdRef = useRef(null);

  const [queue, setQueue] = useState([]);
  const [queueIndex, setQueueIndex] = useState(-1);
  const [currentTrack, setCurrentTrack] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(() => {
    const raw = localStorage.getItem('sonora_volume');
    if (raw === null || raw === '') return 0.78;
    const saved = Number(raw);
    return Number.isFinite(saved) && saved >= 0 && saved <= 1 ? saved : 0.78;
  });
  const [isMuted, setIsMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState('off'); // 'off' | 'all' | 'one'
  const [likedIds, setLikedIds] = useState(new Set());
  const [rightPanel, setRightPanel] = useState('now'); // null | 'now' | 'queue'

  const ensureAudioGraph = useCallback(() => {
    if (!audioRef.current || audioCtxRef.current) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.82;
      const source = ctx.createMediaElementSource(audioRef.current);
      source.connect(analyser);
      analyser.connect(ctx.destination);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      sourceRef.current = source;
    } catch {
      // Visualizer fallback gracefully if Web Audio fails
    }
  }, []);

  const syncLikedIds = useCallback(async () => {
    try {
      const data = await api.likes();
      setLikedIds(new Set(data.tracks.map((t) => Number(t.id))));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    syncLikedIds();
  }, [syncLikedIds]);

  const checkRoomControl = useCallback(() => {
    const interceptor = roomInterceptorRef.current;
    if (interceptor?.isInRoom?.() && !interceptor.canControl?.()) {
      onToast?.(t('listenHostOnlyToast'), 'error');
      return false;
    }
    return true;
  }, [onToast, t]);

  const notifyRoomAction = useCallback((action, payload) => {
    const interceptor = roomInterceptorRef.current;
    if (interceptor?.isInRoom?.()) {
      interceptor.onUserAction?.(action, payload);
    }
  }, []);

  const setRoomInterceptor = useCallback((interceptor) => {
    roomInterceptorRef.current = interceptor;
  }, []);

  const applyRemotePlayback = useCallback(
    async ({ track, isPlaying: remotePlaying, position, queue: remoteQueue, queueIndex: remoteQueueIdx, repeatMode: remoteRepeat, shuffle: remoteShuffle }) => {
      if (Array.isArray(remoteQueue)) {
        setQueue(remoteQueue);
      }
      if (Number.isFinite(Number(remoteQueueIdx))) {
        setQueueIndex(Number(remoteQueueIdx));
      }
      if (['off', 'all', 'one'].includes(remoteRepeat)) {
        setRepeatMode(remoteRepeat);
      }
      if (typeof remoteShuffle === 'boolean') {
        setShuffle(remoteShuffle);
      }

      const audio = audioRef.current;
      if (!track || !audio) {
        if (!track && audio) {
          audio.pause();
          setIsPlaying(false);
        }
        return { blocked: false, drifted: false };
      }

      const targetPos = Math.max(0, Number(position) || 0);
      const isDifferentTrack =
        Number(lastRemoteTrackIdRef.current) !== Number(track.id) ||
        !audio.currentSrc ||
        !audio.src.includes(track.audio_url);

      let drifted = false;
      if (isDifferentTrack) {
        lastRemoteTrackIdRef.current = Number(track.id);
        setCurrentTrack(track);
        setDuration(track.duration_sec || 0);
        setCurrentTime(targetPos);
        audio.src = track.audio_url;
        audio.volume = isMuted ? 0 : volume;
        if (targetPos > 0.25) {
          pendingSeekRef.current = targetPos;
        } else {
          pendingSeekRef.current = null;
        }
      } else {
        // Keep current track metadata fresh
        setCurrentTrack((prev) => (prev && Number(prev.id) === Number(track.id) ? prev : track));
        const currentAudioPos = Number(audio.currentTime || 0);
        const diff = Math.abs(currentAudioPos - targetPos);
        if (diff > 1.8 && Number.isFinite(targetPos)) {
          drifted = true;
          try {
            if (audio.readyState >= 1) {
              const maxDur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : targetPos;
              audio.currentTime = Math.min(maxDur, targetPos);
              setCurrentTime(audio.currentTime);
            } else {
              pendingSeekRef.current = targetPos;
            }
          } catch {
            pendingSeekRef.current = targetPos;
          }
        }
      }

      ensureAudioGraph();
      if (audioCtxRef.current?.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }

      let blocked = false;
      if (remotePlaying) {
        try {
          await audio.play();
          setIsPlaying(true);
        } catch {
          blocked = true;
          setIsPlaying(false);
        }
      } else {
        audio.pause();
        setIsPlaying(false);
      }

      return { blocked, drifted };
    },
    [ensureAudioGraph, isMuted, volume]
  );

  const playTrackInternal = useCallback(
    async (track, nextQueue = null, index = 0, { broadcast = true } = {}) => {
      if (!track) return;
      if (nextQueue) {
        setQueue(nextQueue);
        setQueueIndex(index);
      }
      lastRemoteTrackIdRef.current = Number(track.id);
      pendingSeekRef.current = null;
      setCurrentTrack(track);
      setCurrentTime(0);
      setDuration(track.duration_sec || 0);

      const audio = audioRef.current;
      if (!audio) return;
      audio.src = track.audio_url;
      audio.volume = isMuted ? 0 : volume;
      ensureAudioGraph();
      if (audioCtxRef.current?.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      let playingNow = false;
      try {
        await audio.play();
        setIsPlaying(true);
        playingNow = true;
      } catch {
        setIsPlaying(false);
      }

      if (broadcast) {
        notifyRoomAction('track', {
          track,
          queue: nextQueue || undefined,
          queueIndex: index,
          position: 0,
          isPlaying: playingNow,
        });
      }

      api.recordPlay(track.id).catch(() => {});
    },
    [ensureAudioGraph, isMuted, notifyRoomAction, volume]
  );

  const playTrack = useCallback(
    (track, list = null) => {
      if (!checkRoomControl()) return;
      if (list && list.length) {
        const idx = list.findIndex((t) => Number(t.id) === Number(track.id));
        playTrackInternal(track, list, idx >= 0 ? idx : 0);
      } else {
        playTrackInternal(track, [track], 0);
      }
    },
    [checkRoomControl, playTrackInternal]
  );

  const togglePlay = useCallback(async () => {
    if (!checkRoomControl()) return;
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    ensureAudioGraph();
    if (audioCtxRef.current?.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    if (audio.paused) {
      try {
        await audio.play();
        setIsPlaying(true);
        notifyRoomAction('play', {
          track: currentTrack,
          isPlaying: true,
          position: audio.currentTime || 0,
        });
      } catch {
        setIsPlaying(false);
      }
    } else {
      audio.pause();
      setIsPlaying(false);
      notifyRoomAction('pause', {
        track: currentTrack,
        isPlaying: false,
        position: audio.currentTime || 0,
      });
    }
  }, [checkRoomControl, currentTrack, ensureAudioGraph, notifyRoomAction]);

  const playNext = useCallback(
    ({ fromEnded = false } = {}) => {
      if (!queue.length) return;
      const interceptor = roomInterceptorRef.current;
      // In Host Mode, only the host drives automatic next-track advancement
      if (fromEnded && interceptor?.isInRoom?.() && !interceptor.canControl?.()) {
        return;
      }
      if (!fromEnded && !checkRoomControl()) return;

      if (repeatMode === 'one' && currentTrack) {
        const audio = audioRef.current;
        if (audio) {
          audio.currentTime = 0;
          setCurrentTime(0);
          audio.play().catch(() => {});
          notifyRoomAction('seek', { track: currentTrack, isPlaying: true, position: 0 });
        }
        return;
      }

      let nextIdx = queueIndex + 1;
      if (shuffle && queue.length > 1) {
        do {
          nextIdx = Math.floor(Math.random() * queue.length);
        } while (nextIdx === queueIndex);
      } else if (nextIdx >= queue.length) {
        if (repeatMode === 'all') nextIdx = 0;
        else {
          setIsPlaying(false);
          notifyRoomAction('pause', { isPlaying: false, position: duration || currentTime });
          return;
        }
      }
      setQueueIndex(nextIdx);
      playTrackInternal(queue[nextIdx], null, nextIdx);
    },
    [checkRoomControl, currentTime, currentTrack, duration, notifyRoomAction, playTrackInternal, queue, queueIndex, repeatMode, shuffle]
  );

  const playPrev = useCallback(() => {
    if (!checkRoomControl()) return;
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      setCurrentTime(0);
      notifyRoomAction('seek', { track: currentTrack, isPlaying, position: 0 });
      return;
    }
    if (!queue.length) return;
    const prevIdx = queueIndex > 0 ? queueIndex - 1 : queue.length - 1;
    setQueueIndex(prevIdx);
    playTrackInternal(queue[prevIdx], null, prevIdx);
  }, [checkRoomControl, currentTrack, isPlaying, notifyRoomAction, playTrackInternal, queue, queueIndex]);

  const seek = useCallback(
    (sec) => {
      if (!checkRoomControl()) return;
      const audio = audioRef.current;
      if (!audio || !Number.isFinite(sec)) return;
      const clamped = Math.max(0, Math.min(audio.duration || sec, sec));
      audio.currentTime = clamped;
      setCurrentTime(clamped);
      notifyRoomAction('seek', { track: currentTrack, isPlaying: !audio.paused, position: clamped });
    },
    [checkRoomControl, currentTrack, notifyRoomAction]
  );

  const setVolume = useCallback((val) => {
    const clamped = Math.max(0, Math.min(1, val));
    setVolumeState(clamped);
    setIsMuted(clamped === 0);
    localStorage.setItem('sonora_volume', String(clamped));
    if (audioRef.current) audioRef.current.volume = clamped;
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (audioRef.current) audioRef.current.volume = next ? 0 : volume;
      return next;
    });
  }, [volume]);

  const cycleRepeat = useCallback(() => {
    if (!checkRoomControl()) return;
    setRepeatMode((prev) => {
      const next = prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off';
      notifyRoomAction('mode', { repeatMode: next });
      return next;
    });
  }, [checkRoomControl, notifyRoomAction]);

  const toggleShuffle = useCallback(() => {
    if (!checkRoomControl()) return;
    setShuffle((prev) => {
      const next = !prev;
      notifyRoomAction('mode', { shuffle: next });
      return next;
    });
  }, [checkRoomControl, notifyRoomAction]);

  const addToQueue = useCallback(
    (track) => {
      if (!checkRoomControl()) return;
      const interceptor = roomInterceptorRef.current;
      if (interceptor?.isInRoom?.()) {
        interceptor.onQueueAction?.('add', { track });
        onToast?.(t('addedToQueueToast', { title: track.title }));
        return;
      }
      setQueue((prev) => {
        if (!prev.length) {
          playTrackInternal(track, [track], 0);
          return [track];
        }
        return [...prev, track];
      });
      onToast?.(t('addedToQueueToast', { title: track.title }));
    },
    [checkRoomControl, onToast, playTrackInternal, t]
  );

  const removeFromQueue = useCallback(
    (idx) => {
      if (!checkRoomControl()) return;
      const interceptor = roomInterceptorRef.current;
      if (interceptor?.isInRoom?.()) {
        interceptor.onQueueAction?.('remove', { index: idx });
        return;
      }
      setQueue((prev) => {
        if (idx === queueIndex) return prev;
        const copy = prev.filter((_, i) => i !== idx);
        if (idx < queueIndex) setQueueIndex((q) => Math.max(0, q - 1));
        return copy;
      });
    },
    [checkRoomControl, queueIndex]
  );

  const toggleLike = useCallback(
    async (track) => {
      if (!track) return false;
      const id = Number(track.id);
      const wasLiked = likedIds.has(id);
      try {
        if (wasLiked) {
          await api.unlikeTrack(id);
          setLikedIds((prev) => {
            const next = new Set(prev);
            next.delete(id);
            return next;
          });
          onToast?.(t('removedLikeToast'));
        } else {
          await api.likeTrack(id);
          setLikedIds((prev) => new Set(prev).add(id));
          onToast?.(t('addedLikeToast'));
        }
        onLibraryChange?.();
        return !wasLiked;
      } catch (err) {
        onToast?.(err.message || t('likeErrorToast'), 'error');
        return wasLiked;
      }
    },
    [likedIds, onLibraryChange, onToast, t]
  );

  const isLiked = useCallback((trackId) => likedIds.has(Number(trackId)), [likedIds]);

  // Keep audio element synced
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = isMuted ? 0 : volume;
  }, [isMuted, volume]);

  // Global keyboard shortcuts
  useEffect(() => {
    const handler = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'm' || e.key === 'M') {
        toggleMute();
      } else if (e.key === 'ArrowRight' && currentTrack) {
        seek(currentTime + 5);
      } else if (e.key === 'ArrowLeft' && currentTrack) {
        seek(currentTime - 5);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [currentTime, currentTrack, seek, toggleMute, togglePlay]);

  return (
    <PlayerContext.Provider
      value={{
        audioRef,
        analyserRef,
        queue,
        queueIndex,
        currentTrack,
        isPlaying,
        currentTime,
        duration,
        volume,
        isMuted,
        shuffle,
        repeatMode,
        rightPanel,
        setRightPanel,
        setShuffle: toggleShuffle,
        cycleRepeat,
        playTrack,
        togglePlay,
        playNext,
        playPrev,
        seek,
        setVolume,
        toggleMute,
        addToQueue,
        removeFromQueue,
        toggleLike,
        isLiked,
        syncLikedIds,
        setRoomInterceptor,
        applyRemotePlayback,
      }}
    >
      {children}
      <audio
        ref={audioRef}
        crossOrigin="anonymous"
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const audio = e.currentTarget;
          setDuration(audio.duration || currentTrack?.duration_sec || 0);
          if (pendingSeekRef.current !== null) {
            const target = Math.max(0, Math.min(audio.duration || pendingSeekRef.current, pendingSeekRef.current));
            pendingSeekRef.current = null;
            try {
              audio.currentTime = target;
              setCurrentTime(target);
            } catch {
              // ignore
            }
          }
        }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => playNext({ fromEnded: true })}
        className="hidden"
      />
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  return useContext(PlayerContext);
}
