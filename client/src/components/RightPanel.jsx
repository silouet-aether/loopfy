import { Heart, ListMusic, Mic2, Play, Trash2, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { usePlayer } from '../context/PlayerContext';

export default function RightPanel({ onNavigate }) {
  const { t } = useLanguage();
  const {
    rightPanel,
    setRightPanel,
    currentTrack,
    isPlaying,
    analyserRef,
    queue,
    queueIndex,
    playTrack,
    removeFromQueue,
    toggleLike,
    isLiked,
  } = usePlayer();

  const canvasRef = useRef(null);

  useEffect(() => {
    if (rightPanel !== 'now' || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    let rafId = 0;

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const bars = 28;
      const gap = 3;
      const barW = (w - gap * (bars - 1)) / bars;

      const analyser = analyserRef.current;
      let data = null;
      if (analyser && isPlaying) {
        data = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(data);
      }

      const now = Date.now() / 1000;
      for (let i = 0; i < bars; i++) {
        let ratio = 0.08;
        if (isPlaying && data) {
          const idx = Math.floor((i / bars) * (data.length * 0.72));
          ratio = Math.max(0.1, data[idx] / 255);
        } else if (isPlaying) {
          ratio = 0.25 + 0.45 * Math.abs(Math.sin(now * 4 + i * 0.45));
        } else {
          ratio = 0.08 + 0.04 * Math.sin(i * 0.6);
        }
        const bh = Math.max(4, ratio * (h - 6));
        const grad = ctx.createLinearGradient(0, h - bh, 0, h);
        grad.addColorStop(0, '#1ed760');
        grad.addColorStop(1, '#14532d');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(i * (barW + gap), h - bh, barW, bh, 3);
        ctx.fill();
      }
      rafId = requestAnimationFrame(draw);
    };

    draw();
    return () => cancelAnimationFrame(rafId);
  }, [analyserRef, isPlaying, rightPanel]);

  if (!rightPanel) return null;

  return (
    <aside className="hidden xl:flex w-[310px] shrink-0 flex-col bg-black p-2 pl-0">
      <div className="flex min-h-0 flex-1 flex-col rounded-xl bg-obsidian-850 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/5 px-4 py-3">
          <div className="flex items-center gap-1 rounded-full bg-obsidian-750 p-1">
            <button
              onClick={() => setRightPanel('now')}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                rightPanel === 'now' ? 'bg-obsidian-600 text-white' : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Mic2 className="h-3.5 w-3.5" />
              {t('tabNowPlaying')}
            </button>
            <button
              onClick={() => setRightPanel('queue')}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                rightPanel === 'queue' ? 'bg-obsidian-600 text-white' : 'text-neutral-400 hover:text-white'
              }`}
            >
              <ListMusic className="h-3.5 w-3.5" />
              {t('tabQueue')}
            </button>
          </div>
          <button
            onClick={() => setRightPanel(null)}
            className="rounded-full p-1 text-neutral-400 transition hover:bg-obsidian-700 hover:text-white"
            title={t('closePanel')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {rightPanel === 'now' ? (
            currentTrack ? (
              <div className="flex flex-col gap-4">
                <div className="overflow-hidden rounded-xl shadow-2xl shadow-black/60">
                  <img
                    src={currentTrack.cover_url || '/media/covers/album-1.svg'}
                    alt={currentTrack.title}
                    className="aspect-square w-full object-cover"
                  />
                </div>

                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-lg font-extrabold text-white">
                      {currentTrack.title}
                    </h3>
                    <button
                      onClick={() => onNavigate({ page: 'artist', id: currentTrack.artist_id })}
                      className="truncate text-sm text-neutral-400 hover:text-white hover:underline"
                    >
                      {currentTrack.artist_name}
                    </button>
                    {currentTrack.uploaded_by_name && (
                      <p className="mt-1 truncate text-[11px] font-medium text-accent/90">
                        {t('uploadedByLabel')}: {currentTrack.uploaded_by_name}
                      </p>
                    )}
                  </div>
                  <button
                    onClick={() => toggleLike(currentTrack)}
                    className={`mt-1 shrink-0 rounded-full p-1.5 transition hover:scale-110 ${
                      isLiked(currentTrack.id) ? 'text-accent' : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    <Heart className={`h-5 w-5 ${isLiked(currentTrack.id) ? 'fill-accent' : ''}`} />
                  </button>
                </div>

                {/* Live Audio Visualizer */}
                <div className="rounded-xl bg-obsidian-800 p-3">
                  <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                    <span>{t('liveSpectrum')}</span>
                    <span className={isPlaying ? 'text-accent' : ''}>
                      {isPlaying ? `${currentTrack.bpm || 100} BPM` : t('paused')}
                    </span>
                  </div>
                  <canvas ref={canvasRef} width={250} height={54} className="h-[54px] w-full" />
                </div>

                {/* Lyrics */}
                <div className="rounded-xl bg-obsidian-800 p-4">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-neutral-400">
                    {t('lyrics')}
                  </p>
                  <p className="whitespace-pre-line text-sm leading-relaxed font-medium text-neutral-200">
                    {currentTrack.lyrics || t('noLyrics')}
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center text-center text-neutral-400">
                <Mic2 className="mb-3 h-10 w-10 text-neutral-600" />
                <p className="text-sm font-semibold text-neutral-200">{t('noActiveTrack')}</p>
                <p className="mt-1 text-xs">{t('playToSeeLyrics')}</p>
              </div>
            )
          ) : (
            <div className="flex flex-col gap-3">
              {currentTrack && (
                <div>
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-neutral-400">
                    {t('nowPlayingHeading')}
                  </p>
                  <div className="flex items-center gap-3 rounded-lg bg-obsidian-750 p-2">
                    <img
                      src={currentTrack.cover_url}
                      alt={currentTrack.title}
                      className="h-10 w-10 rounded object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-accent">
                        {currentTrack.title}
                      </p>
                      <p className="truncate text-xs text-neutral-400">
                        {currentTrack.artist_name}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-neutral-400">
                  {t('nextInQueue', { count: Math.max(0, queue.length - queueIndex - 1) })}
                </p>
                <div className="flex flex-col gap-1">
                  {queue.map((tItem, idx) => {
                    if (idx <= queueIndex) return null;
                    return (
                      <div
                        key={`${tItem.id}-${idx}`}
                        className="group flex items-center gap-2.5 rounded-lg p-2 transition hover:bg-obsidian-750"
                      >
                        <button
                          onClick={() => playTrack(tItem, queue)}
                          className="relative h-10 w-10 shrink-0 overflow-hidden rounded"
                        >
                          <img src={tItem.cover_url} alt={tItem.title} className="h-full w-full object-cover" />
                          <span className="absolute inset-0 hidden items-center justify-center bg-black/55 group-hover:flex">
                            <Play className="h-4 w-4 fill-white text-white" />
                          </span>
                        </button>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-white">{tItem.title}</p>
                          <p className="truncate text-xs text-neutral-400">{tItem.artist_name}</p>
                        </div>
                        <button
                          onClick={() => removeFromQueue(idx)}
                          title={t('removeFromQueue')}
                          className="rounded p-1 text-neutral-500 opacity-0 transition hover:text-red-400 group-hover:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                  {queue.length <= queueIndex + 1 && (
                    <p className="py-6 text-center text-xs text-neutral-500">{t('emptyQueue')}</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
