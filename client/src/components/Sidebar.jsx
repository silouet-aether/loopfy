import {
  Database,
  Headphones,
  Heart,
  Home,
  Library,
  Plus,
  Search,
  Settings,
  Upload,
} from 'lucide-react';
import { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useListenTogether } from '../context/ListenTogetherContext';

export default function Sidebar({
  activeView,
  onNavigate,
  library,
  onCreatePlaylist,
  onOpenUpload,
  onOpenSettings,
}) {
  const { t } = useLanguage();
  const { room: listenRoom } = useListenTogether();
  const [filter, setFilter] = useState('all'); // 'all' | 'playlist' | 'artist'

  const playlists = library?.playlists || [];
  const followedArtists = library?.followed_artists || [];
  const likedCount = library?.liked_count || 0;

  return (
    <aside className="flex w-[264px] shrink-0 flex-col gap-2 bg-black p-2 pr-0 select-none">
      {/* Brand + Top Nav */}
      <div className="rounded-xl bg-obsidian-850 px-4 py-3">
        <button
          onClick={() => onNavigate({ page: 'home' })}
          className="mb-4 flex items-center gap-2.5 text-left group"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-black shadow-lg shadow-accent/20 transition group-hover:scale-105">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
              <path d="M5 9.5c4.5-1.6 9.8-1.4 14 .6" />
              <path d="M6.5 13.2c3.7-1.2 7.8-1 11.2.6" />
              <path d="M8 16.8c2.7-.8 5.8-.7 8.4.5" />
            </svg>
          </div>
          <span className="text-lg font-extrabold tracking-tight text-white">Sonora</span>
        </button>

        <nav className="flex flex-col gap-1">
          <NavItem
            active={activeView.page === 'home'}
            icon={Home}
            label={t('navHome')}
            onClick={() => onNavigate({ page: 'home' })}
          />
          <NavItem
            active={activeView.page === 'search'}
            icon={Search}
            label={t('navSearch')}
            onClick={() => onNavigate({ page: 'search' })}
          />
          <button
            onClick={() => onNavigate({ page: 'listen-together' })}
            className={`flex items-center justify-between rounded-lg px-2 py-2 text-sm font-semibold transition ${
              activeView.page === 'listen-together'
                ? 'bg-obsidian-750 text-white'
                : 'text-neutral-400 hover:bg-obsidian-800 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3.5">
              <Headphones
                className={`h-5 w-5 ${
                  activeView.page === 'listen-together' || listenRoom ? 'text-accent' : ''
                }`}
              />
              <span>{t('navListenTogether')}</span>
            </span>
            {listenRoom && (
              <span className="inline-flex items-center gap-1 rounded-full bg-accent/20 px-2 py-0.5 text-[10px] font-bold text-accent">
                <span className="h-1.5 w-1.5 rounded-full bg-accent animate-pulse" />
                {listenRoom.memberCount}
              </span>
            )}
          </button>
          <NavItem
            active={activeView.page === 'database'}
            icon={Database}
            label={t('navDatabase')}
            onClick={() => onNavigate({ page: 'database' })}
          />
          <NavItem
            active={false}
            icon={Settings}
            label={t('settings')}
            onClick={onOpenSettings}
          />
        </nav>
      </div>

      {/* Library Panel */}
      <div className="flex min-h-0 flex-1 flex-col rounded-xl bg-obsidian-850">
        <div className="flex items-center justify-between px-4 pt-3 pb-2">
          <button
            onClick={() => onNavigate({ page: 'home' })}
            className="flex items-center gap-2.5 text-sm font-bold text-neutral-300 transition hover:text-white"
          >
            <Library className="h-5 w-5" />
            <span>{t('yourLibrary')}</span>
          </button>
          <div className="flex items-center gap-1">
            <button
              onClick={onOpenUpload}
              title={t('uploadTrackTitle')}
              className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-400 transition hover:bg-obsidian-700 hover:text-white"
            >
              <Upload className="h-4 w-4" />
            </button>
            <button
              onClick={onCreatePlaylist}
              title={t('createPlaylistTitle')}
              className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-400 transition hover:bg-obsidian-700 hover:text-white"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Filter Chips */}
        <div className="flex items-center gap-2 px-4 pb-2">
          {[
            { id: 'all', label: t('chipAll') },
            { id: 'playlist', label: t('chipPlaylist') },
            { id: 'artist', label: t('chipArtist') },
          ].map((chip) => (
            <button
              key={chip.id}
              onClick={() => setFilter(chip.id)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                filter === chip.id
                  ? 'bg-white text-black'
                  : 'bg-obsidian-700 text-neutral-200 hover:bg-obsidian-650'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        {/* Library Items */}
        <div className="flex-1 overflow-y-auto px-2 pb-3">
          {(filter === 'all' || filter === 'playlist') && (
            <button
              onClick={() => onNavigate({ page: 'liked' })}
              className={`flex w-full items-center gap-3 rounded-lg p-2 text-left transition ${
                activeView.page === 'liked'
                  ? 'bg-obsidian-650'
                  : 'hover:bg-obsidian-750'
              }`}
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-indigo-700 via-violet-500 to-teal-200">
                <Heart className="h-5 w-5 fill-white text-white" />
              </div>
              <div className="min-w-0">
                <p
                  className={`truncate text-sm font-semibold ${
                    activeView.page === 'liked' ? 'text-accent' : 'text-white'
                  }`}
                >
                  {t('likedSongs')}
                </p>
                <p className="truncate text-xs text-neutral-400">
                  {t('playlistWord')} • {t('songsCount', { count: likedCount })}
                </p>
              </div>
            </button>
          )}

          {(filter === 'all' || filter === 'playlist') &&
            playlists.map((pl) => {
              const isActive =
                activeView.page === 'playlist' && Number(activeView.id) === Number(pl.id);
              return (
                <button
                  key={`pl-${pl.id}`}
                  onClick={() => onNavigate({ page: 'playlist', id: Number(pl.id) })}
                  className={`flex w-full items-center gap-3 rounded-lg p-2 text-left transition ${
                    isActive ? 'bg-obsidian-650' : 'hover:bg-obsidian-750'
                  }`}
                >
                  <img
                    src={pl.cover_url || '/media/covers/playlist-1.svg'}
                    alt={pl.name}
                    className="h-11 w-11 shrink-0 rounded-md object-cover bg-obsidian-700"
                  />
                  <div className="min-w-0">
                    <p
                      className={`truncate text-sm font-semibold ${
                        isActive ? 'text-accent' : 'text-white'
                      }`}
                    >
                      {pl.name}
                    </p>
                    <p className="truncate text-xs text-neutral-400">
                      {t('playlistWord')} • {t('songsCount', { count: pl.track_count || 0 })}
                    </p>
                  </div>
                </button>
              );
            })}

          {(filter === 'all' || filter === 'artist') &&
            followedArtists.map((ar) => {
              const isActive =
                activeView.page === 'artist' && Number(activeView.id) === Number(ar.id);
              return (
                <button
                  key={`ar-${ar.id}`}
                  onClick={() => onNavigate({ page: 'artist', id: Number(ar.id) })}
                  className={`flex w-full items-center gap-3 rounded-lg p-2 text-left transition ${
                    isActive ? 'bg-obsidian-650' : 'hover:bg-obsidian-750'
                  }`}
                >
                  <img
                    src={ar.avatar_url || '/media/covers/artist-1.svg'}
                    alt={ar.name}
                    className="h-11 w-11 shrink-0 rounded-full object-cover bg-obsidian-700"
                  />
                  <div className="min-w-0">
                    <p
                      className={`truncate text-sm font-semibold ${
                        isActive ? 'text-accent' : 'text-white'
                      }`}
                    >
                      {ar.name}
                    </p>
                    <p className="truncate text-xs text-neutral-400">{t('artistWord')}</p>
                  </div>
                </button>
              );
            })}
        </div>
      </div>
    </aside>
  );
}

function NavItem({ active, icon: Icon, label, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-3.5 rounded-lg px-2 py-2 text-sm font-semibold transition ${
        active ? 'text-white bg-obsidian-750' : 'text-neutral-400 hover:text-white hover:bg-obsidian-800'
      }`}
    >
      <Icon className={`h-5 w-5 ${active ? 'text-accent' : ''}`} />
      <span>{label}</span>
    </button>
  );
}
