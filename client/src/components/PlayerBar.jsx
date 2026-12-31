import {
  Headphones,
  Heart,
  ListMusic,
  Mic2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useListenTogether } from '../context/ListenTogetherContext';
import { usePlayer } from '../context/PlayerContext';
import { formatTime } from '../lib/format';

export default function PlayerBar({ onNavigate }) {
  const { t } = useLanguage();
  const { room: listenRoom } = useListenTogether();
  const {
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
    setShuffle,
    cycleRepeat,
    togglePlay,
    playNext,
    playPrev,
    seek,
    setVolume,
    toggleMute,
    toggleLike,
    isLiked,
  } = usePlayer();

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const volPct = (isMuted ? 0 : volume) * 100;
  const liked = currentTrack ? isLiked(currentTrack.id) : false;

  const VolumeIcon = isMuted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    <footer className="flex h-[84px] shrink-0 items-center justify-between gap-4 border-t border-white/5 bg-black px-4 select-none">
      {/* Left: Current track info */}
      <div className="flex w-[30%] min-w-[180px] items-center gap-3">
        {currentTrack ? (
          <>
            <img
              src={currentTrack.cover_url || '/media/covers/album-1.svg'}
              alt={currentTrack.title}
              onClick={() =>
                currentTrack.album_id && onNavigate({ page: 'album', id: currentTrack.album_id })
              }
              className="h-14 w-14 shrink-0 cursor-pointer rounded-md object-cover shadow-md transition hover:scale-[1.03]"
            />
            <div className="min-w-0">
              <p
                onClick={() =>
                  currentTrack.album_id && onNavigate({ page: 'album', id: currentTrack.album_id })
                }
                className="cursor-pointer truncate text-sm font-semibold text-white hover:underline"
              >
                {currentTrack.title}
              </p>
              <p
                onClick={() => onNavigate({ page: 'artist', id: currentTrack.artist_id })}
                className="cursor-pointer truncate text-xs text-neutral-400 hover:text-white hover:underline"
              >
                {currentTrack.artist_name}
              </p>
            </div>
            <button
              onClick={() => toggleLike(currentTrack)}
              title={liked ? t('removeLike') : t('addLike')}
              className={`ml-1 rounded-full p-1.5 transition hover:scale-110 ${
                liked ? 'text-accent' : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Heart className={`h-4 w-4 ${liked ? 'fill-accent' : ''}`} />
            </button>
          </>
        ) : (
          <div className="flex items-center gap-3 text-neutral-500">
            <div className="h-12 w-12 rounded-md bg-obsidian-800" />
            <div className="text-xs">
              <p className="font-medium text-neutral-300">{t('nothingPlaying')}</p>
              <p>{t('pickTrack')}</p>
            </div>
          </div>
        )}
      </div>

      {/* Center: Playback controls & seek */}
      <div className="flex w-[40%] max-w-[600px] flex-col items-center gap-1.5">
        <div className="flex items-center gap-4">
          <button
            onClick={() => setShuffle((s) => !s)}
            title={t('shuffle')}
            className={`relative transition hover:text-white ${
              shuffle ? 'text-accent' : 'text-neutral-400'
            }`}
          >
            <Shuffle className="h-4 w-4" />
            {shuffle && (
              <span className="absolute -bottom-1.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-accent" />
            )}
          </button>

          <button
            onClick={playPrev}
            disabled={!currentTrack}
            title={t('previous')}
            className="text-neutral-300 transition hover:text-white disabled:opacity-40"
          >
            <SkipBack className="h-5 w-5 fill-current" />
          </button>

          <button
            onClick={togglePlay}
            disabled={!currentTrack}
            title={isPlaying ? `${t('pause')} (Space)` : `${t('play')} (Space)`}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-black transition hover:scale-105 active:scale-95 disabled:opacity-40"
          >
            {isPlaying ? (
              <Pause className="h-4 w-4 fill-current" />
            ) : (
              <Play className="h-4 w-4 translate-x-[1px] fill-current" />
            )}
          </button>

          <button
            onClick={playNext}
            disabled={!currentTrack}
            title={t('next')}
            className="text-neutral-300 transition hover:text-white disabled:opacity-40"
          >
            <SkipForward className="h-5 w-5 fill-current" />
          </button>

          <button
            onClick={cycleRepeat}
            title={`${t('repeat')}: ${
              repeatMode === 'off'
                ? t('repeatOff')
                : repeatMode === 'all'
                ? t('repeatAll')
                : t('repeatOne')
            }`}
            className={`relative transition hover:text-white ${
              repeatMode !== 'off' ? 'text-accent' : 'text-neutral-400'
            }`}
          >
            {repeatMode === 'one' ? (
              <Repeat1 className="h-4 w-4" />
            ) : (
              <Repeat className="h-4 w-4" />
            )}
            {repeatMode !== 'off' && (
              <span className="absolute -bottom-1.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-accent" />
            )}
          </button>
        </div>

        {/* Seek bar */}
        <div className="flex w-full items-center gap-2.5 text-[11px] font-medium tabular-nums text-neutral-400">
          <span className="w-9 text-right">{formatTime(currentTime)}</span>
          <div className="group relative flex h-4 flex-1 items-center">
            <div className="h-1 w-full overflow-hidden rounded-full bg-neutral-700">
              <div
                className="h-full rounded-full bg-white transition-colors group-hover:bg-accent"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={duration || 1}
              step={0.1}
              value={currentTime}
              onChange={(e) => seek(Number(e.target.value))}
              className="sonora-range absolute inset-0 w-full"
              aria-label={t('seekLabel')}
            />
          </div>
          <span className="w-9">{formatTime(duration)}</span>
        </div>
      </div>

      {/* Right: Panel toggles & Volume */}
      <div className="flex w-[30%] min-w-[180px] items-center justify-end gap-3">
        <button
          onClick={() => onNavigate?.({ page: 'listen-together' })}
          title={t('listenInviteFromBar')}
          className={`relative transition hover:text-white ${
            listenRoom ? 'text-accent' : 'text-neutral-400'
          }`}
        >
          <Headphones className="h-4 w-4" />
          {listenRoom && (
            <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-accent animate-pulse" />
          )}
        </button>
        <button
          onClick={() => setRightPanel((p) => (p === 'now' ? null : 'now'))}
          title={t('nowPlayingLyrics')}
          className={`transition hover:text-white ${
            rightPanel === 'now' ? 'text-accent' : 'text-neutral-400'
          }`}
        >
          <Mic2 className="h-4 w-4" />
        </button>
        <button
          onClick={() => setRightPanel((p) => (p === 'queue' ? null : 'queue'))}
          title={t('queue')}
          className={`transition hover:text-white ${
            rightPanel === 'queue' ? 'text-accent' : 'text-neutral-400'
          }`}
        >
          <ListMusic className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2">
          <button
            onClick={toggleMute}
            title={`${t('mute')} (M)`}
            className="text-neutral-400 transition hover:text-white"
          >
            <VolumeIcon className="h-4 w-4" />
          </button>
          <div className="group relative flex h-4 w-24 items-center">
            <div className="h-1 w-full overflow-hidden rounded-full bg-neutral-700">
              <div
                className="h-full rounded-full bg-white transition-colors group-hover:bg-accent"
                style={{ width: `${volPct}%` }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={isMuted ? 0 : volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="sonora-range absolute inset-0 w-full"
              aria-label={t('volumeLabel')}
            />
          </div>
        </div>
      </div>
    </footer>
  );
}
