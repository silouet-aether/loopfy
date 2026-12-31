import {
  Check,
  ChevronLeft,
  ChevronRight,
  Globe,
  Headphones,
  LogOut,
  Search,
  Settings,
  Upload,
  User,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AuthModal, CreatePlaylistModal, UploadTrackModal } from './components/Modals';
import PlayerBar from './components/PlayerBar';
import RightPanel from './components/RightPanel';
import SettingsModal from './components/SettingsModal';
import Sidebar from './components/Sidebar';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { ListenTogetherProvider, useListenTogether } from './context/ListenTogetherContext';
import { PlayerProvider, usePlayer } from './context/PlayerContext';
import { api } from './lib/api';
import DatabasePage from './pages/DatabasePage';
import { AlbumPage, ArtistPage, LikedPage, PlaylistPage } from './pages/DetailViews';
import HomePage from './pages/HomePage';
import ListenTogetherPage from './pages/ListenTogetherPage';
import SearchPage from './pages/SearchPage';

function SonoraShell({ onToast, library, refreshLibrary, refreshKey }) {
  const { t, lang, setLang, languages, currentLangMeta } = useLanguage();
  const { user, authenticated, isDemo, authModalOpen, setAuthModalOpen, logout } = useAuth();
  const { syncLikedIds } = usePlayer();
  const { room: listenRoom, pendingInviteCode } = useListenTogether();

  const [history, setHistory] = useState([{ page: 'home' }]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreatePlaylist, setShowCreatePlaylist] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);

  const activeView = history[historyIdx] || { page: 'home' };

  // Navigate automatically to Listen Together when opening an invite URL (?room=CODE)
  useEffect(() => {
    if (pendingInviteCode) {
      setHistory((prev) => {
        if (prev[prev.length - 1]?.page === 'listen-together') return prev;
        return [...prev, { page: 'listen-together' }];
      });
      setHistoryIdx((idx) => idx + 1);
    }
  }, [pendingInviteCode]);

  const navigate = useCallback(
    (nextView) => {
      setHistory((prev) => {
        const current = prev[historyIdx];
        if (current?.page === nextView.page && current?.id === nextView.id) return prev;
        const sliced = prev.slice(0, historyIdx + 1);
        return [...sliced, nextView];
      });
      setHistoryIdx((idx) => idx + 1);
    },
    [historyIdx]
  );

  const goBack = () => setHistoryIdx((i) => Math.max(0, i - 1));
  const goForward = () => setHistoryIdx((i) => Math.min(history.length - 1, i + 1));

  useEffect(() => {
    refreshLibrary();
    syncLikedIds();
  }, [authenticated, user?.id, refreshLibrary, syncLikedIds]);

  const handleOpenUpload = useCallback(() => {
    if (!authenticated) {
      onToast(t('uploadRequireLoginToast'), 'error');
      setAuthModalOpen(true);
      return;
    }
    setShowUpload(true);
  }, [authenticated, onToast, setAuthModalOpen, t]);

  const handleAddToPlaylist = async (playlistId, track) => {
    try {
      const res = await api.addTrackToPlaylist(playlistId, track.id);
      refreshLibrary();
      onToast(
        res.already_exists
          ? t('alreadyInPlaylist', { title: track.title })
          : t('addedToPlaylistGeneric', { title: track.title })
      );
    } catch (err) {
      onToast(err.message || 'Error', 'error');
    }
  };

  const handleQuickLang = (code) => {
    setLang(code);
    setLangMenuOpen(false);
    const msgs = {
      en: 'Language changed to English',
      zh: '语言已切换为简体中文',
      id: 'Bahasa diubah ke Bahasa Indonesia',
    };
    onToast(msgs[code]);
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-black text-white">
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar
          activeView={activeView}
          onNavigate={navigate}
          library={library}
          onCreatePlaylist={() => setShowCreatePlaylist(true)}
          onOpenUpload={handleOpenUpload}
          onOpenSettings={() => setShowSettings(true)}
        />

        <main className="relative m-2 flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl bg-gradient-to-b from-obsidian-750/70 via-obsidian-850 to-obsidian-850">
          {/* Sticky Top Bar */}
          <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-white/[0.04] bg-obsidian-850/85 px-6 backdrop-blur-md">
            <div className="flex min-w-0 items-center gap-2">
              <button
                onClick={goBack}
                disabled={historyIdx === 0}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/55 text-white transition hover:bg-black disabled:opacity-35"
                title={t('back')}
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                onClick={goForward}
                disabled={historyIdx >= history.length - 1}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/55 text-white transition hover:bg-black disabled:opacity-35"
                title={t('forward')}
              >
                <ChevronRight className="h-5 w-5" />
              </button>

              {activeView.page !== 'search' && (
                <div className="relative ml-2 hidden w-56 lg:block">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                  <input
                    value={searchQuery}
                    onFocus={() => navigate({ page: 'search' })}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      navigate({ page: 'search' });
                    }}
                    placeholder={t('headerSearchPlaceholder')}
                    className="w-full rounded-full bg-obsidian-750 py-1.5 pl-9 pr-4 text-xs text-white outline-none placeholder:text-neutral-400 focus:ring-1 focus:ring-white/30"
                  />
                </div>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {/* Live Listen Together Pill when browsing other pages */}
              {listenRoom && activeView.page !== 'listen-together' && (
                <button
                  onClick={() => navigate({ page: 'listen-together' })}
                  className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-accent/40 bg-accent/15 px-3 py-1.5 text-xs font-bold text-accent transition hover:bg-accent/25 md:flex"
                  title={t('listenReturnToRoom')}
                >
                  <span className="h-2 w-2 rounded-full bg-accent animate-pulse" />
                  <Headphones className="h-3.5 w-3.5" />
                  <span className="font-mono">{listenRoom.code}</span>
                  <span className="text-white/80">• {listenRoom.memberCount}</span>
                </button>
              )}

              {/* Quick Language Switcher Dropdown */}
              <div className="relative">
                <button
                  onClick={() => setLangMenuOpen((v) => !v)}
                  title={t('languageLabel')}
                  aria-label={t('languageLabel')}
                  className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/20"
                >
                  <Globe className="h-3.5 w-3.5 shrink-0 text-accent" />
                  <span>{currentLangMeta.badge}</span>
                </button>

                {langMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setLangMenuOpen(false)}
                    />
                    <div className="absolute right-0 top-10 z-40 w-48 rounded-xl border border-white/10 bg-obsidian-750 p-1.5 shadow-2xl">
                      <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                        {t('displayLanguage')}
                      </p>
                      {languages.map((item) => {
                        const active = lang === item.code;
                        return (
                          <button
                            key={item.code}
                            onClick={() => handleQuickLang(item.code)}
                            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition ${
                              active
                                ? 'bg-accent/20 text-accent'
                                : 'text-neutral-100 hover:bg-white/10'
                            }`}
                          >
                            <span>{item.native}</span>
                            {active && <Check className="h-3.5 w-3.5" />}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              {/* Settings Modal Trigger */}
              <button
                onClick={() => setShowSettings(true)}
                title={t('settings')}
                aria-label={t('settings')}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-neutral-200 transition hover:bg-white/20 hover:text-white"
              >
                <Settings className="h-4 w-4" />
              </button>

              <button
                onClick={handleOpenUpload}
                className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-white/20 sm:flex"
              >
                <Upload className="h-3.5 w-3.5 shrink-0" />
                {t('uploadSong')}
              </button>

              {authenticated ? (
                <div className="flex shrink-0 items-center gap-2">
                  <div className="flex shrink-0 items-center gap-2 rounded-full bg-black/60 py-1 pl-1 pr-3">
                    <img
                      src={user?.avatar_url || '/media/covers/artist-6.svg'}
                      alt={user?.display_name}
                      className="h-7 w-7 shrink-0 rounded-full object-cover"
                    />
                    <span className="max-w-[120px] truncate whitespace-nowrap text-xs font-bold">
                      {user?.display_name}
                    </span>
                  </div>
                  <button
                    onClick={async () => {
                      await logout();
                      onToast(t('signedOutToast'));
                    }}
                    title={t('signOut')}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/60 text-neutral-300 transition hover:text-white"
                  >
                    <LogOut className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setAuthModalOpen(true)}
                  className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-4 py-1.5 text-xs font-bold text-black transition hover:scale-105"
                >
                  <User className="h-3.5 w-3.5 shrink-0" />
                  {isDemo ? t('signInRegister') : t('signIn')}
                </button>
              )}
            </div>
          </header>

          {/* Scrollable View Body */}
          <div className="flex-1 overflow-y-auto">
            {activeView.page === 'home' && (
              <HomePage
                onNavigate={navigate}
                playlists={library?.playlists || []}
                onAddToPlaylist={handleAddToPlaylist}
                refreshKey={refreshKey}
              />
            )}
            {activeView.page === 'search' && (
              <SearchPage
                query={searchQuery}
                setQuery={setSearchQuery}
                onNavigate={navigate}
                playlists={library?.playlists || []}
                onAddToPlaylist={handleAddToPlaylist}
              />
            )}
            {activeView.page === 'playlist' && (
              <PlaylistPage
                id={activeView.id}
                onNavigate={navigate}
                playlists={library?.playlists || []}
                onAddToPlaylist={handleAddToPlaylist}
                onLibraryChange={refreshLibrary}
                onToast={onToast}
              />
            )}
            {activeView.page === 'liked' && (
              <LikedPage
                onNavigate={navigate}
                playlists={library?.playlists || []}
                onAddToPlaylist={handleAddToPlaylist}
                refreshKey={refreshKey}
              />
            )}
            {activeView.page === 'album' && (
              <AlbumPage
                id={activeView.id}
                onNavigate={navigate}
                playlists={library?.playlists || []}
                onAddToPlaylist={handleAddToPlaylist}
              />
            )}
            {activeView.page === 'artist' && (
              <ArtistPage
                id={activeView.id}
                onNavigate={navigate}
                playlists={library?.playlists || []}
                onAddToPlaylist={handleAddToPlaylist}
                onLibraryChange={refreshLibrary}
                onToast={onToast}
              />
            )}
            {activeView.page === 'database' && <DatabasePage />}
            {activeView.page === 'listen-together' && (
              <ListenTogetherPage onToast={onToast} onNavigate={navigate} />
            )}
          </div>
        </main>

        <RightPanel onNavigate={navigate} />
      </div>

      <PlayerBar onNavigate={navigate} />

      {authModalOpen && (
        <AuthModal onClose={() => setAuthModalOpen(false)} onSuccess={(msg) => onToast(msg)} />
      )}
      {showCreatePlaylist && (
        <CreatePlaylistModal
          onClose={() => setShowCreatePlaylist(false)}
          onCreated={(pl) => {
            refreshLibrary();
            onToast(t('playlistCreated', { name: pl.name }));
            navigate({ page: 'playlist', id: Number(pl.id) });
          }}
        />
      )}
      {showUpload && (
        <UploadTrackModal
          onClose={() => setShowUpload(false)}
          onUploaded={(track) => {
            refreshLibrary();
            onToast(t('uploadedToast', { title: track.title }));
          }}
        />
      )}
      {showSettings && (
        <SettingsModal
          onClose={() => setShowSettings(false)}
          onLanguageChange={(msg) => onToast(msg)}
        />
      )}
    </div>
  );
}

export default function App() {
  const [library, setLibrary] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'info') => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 2800);
  }, []);

  const refreshLibrary = useCallback(async () => {
    try {
      const data = await api.library();
      setLibrary(data);
      setRefreshKey((k) => k + 1);
    } catch {
      // ignore
    }
  }, []);

  return (
    <LanguageProvider>
      <AuthProvider>
        <PlayerProvider onLibraryChange={refreshLibrary} onToast={showToast}>
          <ListenTogetherProvider onToast={showToast}>
            <SonoraShell
              onToast={showToast}
              library={library}
              refreshLibrary={refreshLibrary}
              refreshKey={refreshKey}
            />
            {toast && (
              <div className="animate-toast fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full border border-white/10 bg-obsidian-700 px-5 py-2.5 text-sm font-semibold text-white shadow-2xl">
                <span className={toast.type === 'error' ? 'text-red-400' : 'text-accent'}>●</span>{' '}
                {toast.message}
              </div>
            )}
          </ListenTogetherProvider>
        </PlayerProvider>
      </AuthProvider>
    </LanguageProvider>
  );
}
