import { Loader2, Lock, Music2, Upload, User, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { api } from '../lib/api';

function ModalShell({ title, onClose, children, wide = false }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className={`w-full ${
          wide ? 'max-w-lg' : 'max-w-md'
        } rounded-2xl border border-white/10 bg-obsidian-800 p-6 shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-extrabold text-white">{title}</h2>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-neutral-400 transition hover:bg-obsidian-700 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function AuthModal({ onClose, onSuccess }) {
  const { t } = useLanguage();
  const { login, register } = useAuth();
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('demo@sonora.app');
  const [password, setPassword] = useState('sonora123');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
        onSuccess?.(t('loginSuccess'));
      } else {
        await register({ email, password, display_name: displayName });
        onSuccess?.(t('registerSuccess'));
      }
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell title={mode === 'login' ? t('loginTitle') : t('registerTitle')} onClose={onClose}>
      <div className="mb-4 flex rounded-full bg-obsidian-900 p-1">
        <button
          onClick={() => {
            setMode('login');
            setError('');
          }}
          className={`flex-1 rounded-full py-1.5 text-sm font-semibold transition ${
            mode === 'login' ? 'bg-accent text-black' : 'text-neutral-400 hover:text-white'
          }`}
        >
          {t('tabLogin')}
        </button>
        <button
          onClick={() => {
            setMode('register');
            setEmail('');
            setPassword('');
            setError('');
          }}
          className={`flex-1 rounded-full py-1.5 text-sm font-semibold transition ${
            mode === 'register' ? 'bg-accent text-black' : 'text-neutral-400 hover:text-white'
          }`}
        >
          {t('tabRegister')}
        </button>
      </div>

      {mode === 'login' && (
        <div className="mb-4 rounded-xl border border-accent/25 bg-accent/10 px-3.5 py-2.5 text-xs text-neutral-200">
          {t('demoAccountHint')} <code className="font-bold text-accent">demo@sonora.app</code> /{' '}
          <code className="font-bold text-accent">sonora123</code>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        {mode === 'register' && (
          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-300">
              {t('displayName')}
            </label>
            <input
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={t('displayNamePlaceholder')}
              className="w-full rounded-lg border border-white/10 bg-obsidian-900 px-3.5 py-2.5 text-sm text-white outline-none focus:border-accent"
            />
          </div>
        )}
        <div>
          <label className="mb-1 block text-xs font-semibold text-neutral-300">{t('email')}</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nama@email.com"
            className="w-full rounded-lg border border-white/10 bg-obsidian-900 px-3.5 py-2.5 text-sm text-white outline-none focus:border-accent"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-neutral-300">{t('password')}</label>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t('passwordPlaceholder')}
            className="w-full rounded-lg border border-white/10 bg-obsidian-900 px-3.5 py-2.5 text-sm text-white outline-none focus:border-accent"
          />
        </div>

        {error && <p className="text-xs font-medium text-red-400">{error}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-accent py-3 text-sm font-bold text-black transition hover:bg-accent-bright disabled:opacity-60"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {mode === 'login' ? t('tabLogin') : t('registerNow')}
        </button>
      </form>
    </ModalShell>
  );
}

export function CreatePlaylistModal({ onClose, onCreated }) {
  const { t } = useLanguage();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      const data = await api.createPlaylist({
        name: name.trim(),
        description: description.trim(),
        is_public: true,
      });
      onCreated(data.playlist);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell title={t('createPlaylistTitleModal')} onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        <div>
          <label className="mb-1 block text-xs font-semibold text-neutral-300">
            {t('playlistName')}
          </label>
          <input
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('playlistNamePlaceholder')}
            className="w-full rounded-lg border border-white/10 bg-obsidian-900 px-3.5 py-2.5 text-sm text-white outline-none focus:border-accent"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-neutral-300">
            {t('descriptionOptional')}
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('descriptionPlaceholder')}
            className="w-full resize-none rounded-lg border border-white/10 bg-obsidian-900 px-3.5 py-2.5 text-sm text-white outline-none focus:border-accent"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-accent py-2.5 text-sm font-bold text-black transition hover:bg-accent-bright disabled:opacity-60"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {t('savePlaylist')}
        </button>
      </form>
    </ModalShell>
  );
}

export function UploadTrackModal({ onClose, onUploaded }) {
  const { t } = useLanguage();
  const { user, authenticated, setAuthModalOpen } = useAuth();
  const [title, setTitle] = useState('');
  const [artistName, setArtistName] = useState('');
  const [albumTitle, setAlbumTitle] = useState('');
  const [genre, setGenre] = useState('Pop');
  const [lyrics, setLyrics] = useState('');
  const [audioFile, setAudioFile] = useState(null);
  const [coverFile, setCoverFile] = useState(null);
  const [durationSec, setDurationSec] = useState(0);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleAudioPick = (file) => {
    setAudioFile(file || null);
    if (!file) return;
    if (!title) {
      setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
    }
    const tmpAudio = new Audio();
    const url = URL.createObjectURL(file);
    tmpAudio.src = url;
    tmpAudio.onloadedmetadata = () => {
      setDurationSec(Math.round(tmpAudio.duration) || 0);
      URL.revokeObjectURL(url);
    };
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!authenticated) {
      setError(t('uploadRequireLoginToast'));
      return;
    }
    if (!audioFile) {
      setError(t('uploadNeedAudio'));
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('title', title.trim());
      fd.append('artist_name', artistName.trim() || 'Artis Independen');
      fd.append('album_title', albumTitle.trim());
      fd.append('genre', genre);
      fd.append('lyrics', lyrics.trim());
      fd.append('duration_sec', String(durationSec || 180));
      fd.append('audio', audioFile);
      if (coverFile) fd.append('cover', coverFile);

      const data = await api.uploadTrack(fd);
      onUploaded(data.track);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!authenticated) {
    return (
      <ModalShell title={t('uploadRequireLoginTitle')} onClose={onClose}>
        <div className="flex flex-col items-center gap-4 py-4 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-accent/15 text-accent">
            <Lock className="h-7 w-7" />
          </div>
          <p className="text-sm leading-relaxed text-neutral-300">
            {t('uploadRequireLoginDesc')}
          </p>
          <button
            onClick={() => {
              onClose();
              setAuthModalOpen(true);
            }}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-accent py-2.5 text-sm font-bold text-black transition hover:bg-accent-bright"
          >
            <User className="h-4 w-4" />
            {t('signIn')}
          </button>
        </div>
      </ModalShell>
    );
  }

  return (
    <ModalShell title={t('uploadModalTitle')} onClose={onClose} wide>
      <div className="mb-3 flex items-center gap-2.5 rounded-xl border border-accent/20 bg-accent/10 px-3.5 py-2 text-xs text-neutral-200">
        <img
          src={user?.avatar_url || '/media/covers/artist-6.svg'}
          alt={user?.display_name}
          className="h-6 w-6 rounded-full object-cover"
        />
        <span>
          {t('uploadedByLabel')}:{' '}
          <strong className="text-white">{user?.display_name}</strong>{' '}
          <span className="text-accent">(@{user?.username})</span>
        </span>
      </div>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-white/20 bg-obsidian-900/80 p-5 text-center transition hover:border-accent">
          <Music2 className="mb-2 h-7 w-7 text-accent" />
          <span className="text-sm font-semibold text-white">
            {audioFile ? audioFile.name : t('uploadPickPrompt')}
          </span>
          <span className="mt-0.5 text-xs text-neutral-400">
            {audioFile
              ? `${(audioFile.size / (1024 * 1024)).toFixed(2)} MB • ${t('detectedDuration', {
                  sec: durationSec || '?',
                })}`
              : t('uploadMaxSize')}
          </span>
          <input
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => handleAudioPick(e.target.files?.[0])}
          />
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-300">
              {t('songTitle')}
            </label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('songTitlePlaceholder')}
              className="w-full rounded-lg border border-white/10 bg-obsidian-900 px-3 py-2 text-sm text-white outline-none focus:border-accent"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-300">
              {t('artistWord')}
            </label>
            <input
              required
              value={artistName}
              onChange={(e) => setArtistName(e.target.value)}
              placeholder={t('artistPlaceholder')}
              className="w-full rounded-lg border border-white/10 bg-obsidian-900 px-3 py-2 text-sm text-white outline-none focus:border-accent"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-300">
              {t('albumOptional')}
            </label>
            <input
              value={albumTitle}
              onChange={(e) => setAlbumTitle(e.target.value)}
              placeholder={t('albumPlaceholder')}
              className="w-full rounded-lg border border-white/10 bg-obsidian-900 px-3 py-2 text-sm text-white outline-none focus:border-accent"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-300">{t('genre')}</label>
            <select
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-obsidian-900 px-3 py-2 text-sm text-white outline-none focus:border-accent"
            >
              {['Pop', 'Lo-Fi', 'Synthwave', 'Akustik', 'Elektronik', 'Jazz', 'City Pop', 'Indie'].map(
                (g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                )
              )}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-neutral-300">
            {t('coverOptional')}
          </label>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setCoverFile(e.target.files?.[0] || null)}
            className="w-full rounded-lg border border-white/10 bg-obsidian-900 px-3 py-2 text-xs text-neutral-300 file:mr-3 file:rounded-full file:border-0 file:bg-obsidian-700 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-white"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-neutral-300">
            {t('lyricsOptional')}
          </label>
          <textarea
            rows={2}
            value={lyrics}
            onChange={(e) => setLyrics(e.target.value)}
            placeholder={t('lyricsPlaceholder')}
            className="w-full resize-none rounded-lg border border-white/10 bg-obsidian-900 px-3 py-2 text-sm text-white outline-none focus:border-accent"
          />
        </div>

        {error && <p className="text-xs font-medium text-red-400">{error}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="mt-1 flex w-full items-center justify-center gap-2 rounded-full bg-accent py-2.5 text-sm font-bold text-black transition hover:bg-accent-bright disabled:opacity-60"
        >
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          {t('saveToDb')}
        </button>
      </form>
    </ModalShell>
  );
}
