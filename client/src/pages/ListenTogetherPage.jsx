import {
  Check,
  Copy,
  Crown,
  Disc3,
  Globe,
  Headphones,
  Heart,
  Link2,
  ListMusic,
  Lock,
  LogOut,
  MessageCircle,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  Shield,
  SkipBack,
  SkipForward,
  Trash2,
  Unlock,
  Users,
  Volume2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import {
  PRESET_AVATARS,
  REACTION_EMOJIS,
  useListenTogether,
} from '../context/ListenTogetherContext';
import { usePlayer } from '../context/PlayerContext';
import { api } from '../lib/api';
import { formatTime } from '../lib/format';

function formatElapsed(totalSec) {
  const sec = Math.max(0, Math.floor(totalSec || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatMessageTime(ts) {
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export default function ListenTogetherPage({ onToast, onNavigate }) {
  const lt = useListenTogether();
  if (lt.room) {
    return <ActiveRoomView onToast={onToast} onNavigate={onNavigate} />;
  }
  return <LobbyView onToast={onToast} />;
}

function LobbyView({ onToast }) {
  const { t } = useLanguage();
  const player = usePlayer();
  const {
    profile,
    updateProfile,
    publicRooms,
    loadingRooms,
    busy,
    isRemote,
    pendingInviteCode,
    setPendingInviteCode,
    refreshPublicRooms,
    createRoom,
    joinRoom,
  } = useListenTogether();

  const [roomName, setRoomName] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [controlMode, setControlMode] = useState('free');
  const [useCurrentTrack, setUseCurrentTrack] = useState(true);
  const [joinCode, setJoinCode] = useState('');

  useEffect(() => {
    refreshPublicRooms();
    const id = setInterval(refreshPublicRooms, 10000);
    return () => clearInterval(id);
  }, [refreshPublicRooms]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await createRoom({
        name: roomName,
        isPublic,
        controlMode,
        useCurrentTrack: useCurrentTrack && Boolean(player.currentTrack),
      });
    } catch {
      // toast already shown
    }
  };

  const handleJoin = async (e) => {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (!code) return;
    try {
      await joinRoom(code);
    } catch {
      // toast already shown
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-6 pb-12 pt-5">
      {/* Pending Invite Banner */}
      {pendingInviteCode && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-gradient-to-r from-accent/20 via-emerald-900/30 to-obsidian-800 px-5 py-4 shadow-lg">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-black">
              <Headphones className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-white">
                {t('listenPendingInvite', { code: pendingInviteCode })}
              </p>
              <p className="text-xs text-neutral-300">
                {t('listenCodeLabel')}: <span className="font-mono font-bold text-accent">{pendingInviteCode}</span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPendingInviteCode(null)}
              className="rounded-full bg-white/10 px-4 py-2 text-xs font-bold text-neutral-200 transition hover:bg-white/20"
            >
              {t('listenDismiss')}
            </button>
            <button
              disabled={busy}
              onClick={() => joinRoom(pendingInviteCode).catch(() => {})}
              className="rounded-full bg-accent px-5 py-2 text-xs font-extrabold text-black transition hover:scale-105 hover:bg-accent-bright disabled:opacity-50"
            >
              {t('listenAcceptInvite')}
            </button>
          </div>
        </div>
      )}

      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#1f1225] via-[#121922] to-[#0b2318] p-7 shadow-2xl">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-accent/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-10 h-56 w-56 rounded-full bg-rose-500/15 blur-3xl" />
        <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/35 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-accent backdrop-blur">
              <span className="h-2 w-2 rounded-full bg-accent animate-pulse" />
              {isRemote ? t('listenModeRemote') : t('listenModeLocal')}
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              {t('listenHeroTitle')}
            </h1>
            <p className="text-sm leading-relaxed text-neutral-300 sm:text-base">
              {t('listenHeroSubtitle')}
            </p>
          </div>

          {/* Decorative dual-listener vinyl preview */}
          <div className="flex shrink-0 items-center justify-center">
            <div className="relative flex items-center">
              <img
                src={profile.avatar}
                alt=""
                className="z-10 h-14 w-14 rounded-full border-2 border-accent object-cover shadow-xl"
              />
              <div className="mx-2 flex items-center gap-1">
                <span className="wave-dot h-4 w-1 rounded-full bg-rose-400" style={{ animationDelay: '0ms' }} />
                <span className="wave-dot h-6 w-1 rounded-full bg-accent" style={{ animationDelay: '180ms' }} />
                <Heart className="mx-0.5 h-5 w-5 fill-rose-500 text-rose-500 animate-pulse" />
                <span className="wave-dot h-6 w-1 rounded-full bg-accent" style={{ animationDelay: '360ms' }} />
                <span className="wave-dot h-4 w-1 rounded-full bg-rose-400" style={{ animationDelay: '540ms' }} />
              </div>
              <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-dashed border-white/30 bg-white/5 text-white/60">
                <Headphones className="h-6 w-6" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Listener Profile Bar */}
      <section className="flex flex-col gap-4 rounded-2xl border border-white/5 bg-obsidian-800/80 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <img
            src={profile.avatar}
            alt={profile.name}
            className="h-11 w-11 rounded-full border border-white/15 object-cover"
          />
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              {t('listenYourProfile')}
            </p>
            <input
              value={profile.name}
              onChange={(e) => updateProfile({ name: e.target.value })}
              maxLength={32}
              placeholder={t('listenNicknamePlaceholder')}
              className="mt-0.5 w-48 rounded-lg border border-white/10 bg-obsidian-900 px-3 py-1 text-sm font-semibold text-white outline-none focus:border-accent"
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {PRESET_AVATARS.map((url) => {
            const active = profile.avatar === url;
            return (
              <button
                key={url}
                onClick={() => updateProfile({ avatar: url })}
                className={`relative h-9 w-9 overflow-hidden rounded-full transition hover:scale-110 ${
                  active ? 'ring-2 ring-accent ring-offset-2 ring-offset-obsidian-800' : 'opacity-65 hover:opacity-100'
                }`}
              >
                <img src={url} alt="" className="h-full w-full object-cover" />
              </button>
            );
          })}
        </div>
      </section>

      {/* Create & Join Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Create Room Card */}
        <form
          onSubmit={handleCreate}
          className="space-y-4 rounded-2xl border border-white/5 bg-obsidian-800 p-6 lg:col-span-7"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent/15 text-accent">
              <Disc3 className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-extrabold text-white">{t('listenCreateRoom')}</h2>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-neutral-300">
              {t('listenRoomNameLabel')}
            </label>
            <input
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              maxLength={60}
              placeholder={t('listenRoomNamePlaceholder')}
              className="w-full rounded-xl border border-white/10 bg-obsidian-900 px-4 py-2.5 text-sm text-white outline-none placeholder:text-neutral-500 focus:border-accent"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Visibility */}
            <div>
              <label className="mb-1.5 block text-xs font-bold text-neutral-300">
                {t('listenVisibility')}
              </label>
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-obsidian-900 p-1">
                <button
                  type="button"
                  onClick={() => setIsPublic(true)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                    isPublic ? 'bg-obsidian-650 text-white' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Globe className="h-3.5 w-3.5" />
                  {t('listenPublic')}
                </button>
                <button
                  type="button"
                  onClick={() => setIsPublic(false)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                    !isPublic ? 'bg-obsidian-650 text-white' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" />
                  {t('listenPrivate')}
                </button>
              </div>
            </div>

            {/* Control Mode */}
            <div>
              <label className="mb-1.5 block text-xs font-bold text-neutral-300">
                {t('listenControlMode')}
              </label>
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-obsidian-900 p-1">
                <button
                  type="button"
                  onClick={() => setControlMode('free')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                    controlMode === 'free' ? 'bg-accent/20 text-accent' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Unlock className="h-3.5 w-3.5" />
                  {t('listenFreeMode')}
                </button>
                <button
                  type="button"
                  onClick={() => setControlMode('host')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                    controlMode === 'host' ? 'bg-amber-500/20 text-amber-300' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Crown className="h-3.5 w-3.5" />
                  {t('listenHostMode')}
                </button>
              </div>
            </div>
          </div>

          <p className="text-xs text-neutral-400">
            {controlMode === 'free' ? t('listenFreeModeDesc') : t('listenHostModeDesc')}
          </p>

          {player.currentTrack && (
            <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/5 bg-obsidian-900/70 p-3">
              <input
                type="checkbox"
                checked={useCurrentTrack}
                onChange={(e) => setUseCurrentTrack(e.target.checked)}
                className="h-4 w-4 rounded accent-emerald-500"
              />
              <img
                src={player.currentTrack.cover_url || '/media/covers/album-1.svg'}
                alt=""
                className="h-9 w-9 rounded object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-white">{t('listenStartWithCurrent')}</p>
                <p className="truncate text-[11px] text-neutral-400">
                  {player.currentTrack.title} • {player.currentTrack.artist_name}
                </p>
              </div>
            </label>
          )}

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-accent py-3 text-sm font-extrabold text-black shadow-lg shadow-accent/20 transition hover:scale-[1.01] hover:bg-accent-bright active:scale-[0.99] disabled:opacity-50"
          >
            <Headphones className="h-4 w-4" />
            {t('listenCreateBtn')}
          </button>
        </form>

        {/* Join with Invite Code Card */}
        <form
          onSubmit={handleJoin}
          className="flex flex-col justify-between gap-4 rounded-2xl border border-white/5 bg-obsidian-800 p-6 lg:col-span-5"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
                <Link2 className="h-5 w-5" />
              </div>
              <h2 className="text-lg font-extrabold text-white">{t('listenJoinByCode')}</h2>
            </div>

            <input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
              placeholder={t('listenJoinCodePlaceholder')}
              className="w-full rounded-xl border border-white/10 bg-obsidian-900 px-4 py-4 text-center font-mono text-2xl font-extrabold tracking-[0.3em] text-white outline-none placeholder:text-xs placeholder:font-sans placeholder:tracking-normal placeholder:text-neutral-500 focus:border-accent"
            />
          </div>

          <button
            type="submit"
            disabled={busy || joinCode.trim().length < 4}
            className="w-full rounded-full bg-white py-3 text-sm font-extrabold text-black transition hover:scale-[1.01] hover:bg-neutral-200 disabled:opacity-40"
          >
            {t('listenJoinBtn')}
          </button>
        </form>
      </div>

      {/* Live Public Rooms */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-accent animate-pulse" />
            <h2 className="text-xl font-extrabold text-white">{t('listenPublicRooms')}</h2>
          </div>
          <button
            onClick={refreshPublicRooms}
            disabled={loadingRooms}
            className="flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-bold text-neutral-200 transition hover:bg-white/20 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
            {t('listenRefresh')}
          </button>
        </div>

        {publicRooms.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-obsidian-800/40 px-6 py-12 text-center">
            <Headphones className="mb-3 h-10 w-10 text-neutral-600" />
            <p className="text-sm font-semibold text-neutral-300">{t('listenNoPublicRooms')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {publicRooms.map((r) => (
              <div
                key={r.code}
                className="group flex flex-col justify-between gap-4 rounded-2xl border border-white/5 bg-obsidian-800 p-4 transition hover:border-accent/40 hover:bg-obsidian-750"
              >
                <div className="flex items-start gap-3">
                  <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-obsidian-900 shadow-md">
                    <img
                      src={r.currentTrack?.cover_url || '/media/covers/album-1.svg'}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                    {r.isPlaying && (
                      <div className="absolute inset-0 flex items-end justify-center gap-0.5 bg-black/35 pb-2">
                        <span className="eq-bar" />
                        <span className="eq-bar" />
                        <span className="eq-bar" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-extrabold text-white">{r.name}</p>
                      <span className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-neutral-300">
                        {r.code}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-neutral-400">
                      {r.currentTrack
                        ? `${r.currentTrack.title} • ${r.currentTrack.artist_name}`
                        : t('nothingPlaying')}
                    </p>
                    <div className="mt-2 flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-bold text-accent">
                        <Users className="h-3 w-3" />
                        {t('listenListenersCount', { count: r.memberCount })}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-neutral-300">
                        {r.controlMode === 'host' ? (
                          <>
                            <Crown className="h-2.5 w-2.5 text-amber-400" />
                            {t('listenHostMode')}
                          </>
                        ) : (
                          <>
                            <Unlock className="h-2.5 w-2.5" />
                            {t('listenFreeMode')}
                          </>
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-white/5 pt-3">
                  <div className="flex -space-x-2">
                    {(r.membersPreview || []).map((m) => (
                      <img
                        key={m.id}
                        src={m.avatar}
                        alt={m.name}
                        title={m.name}
                        className="h-7 w-7 rounded-full border-2 border-obsidian-800 object-cover"
                      />
                    ))}
                  </div>
                  <button
                    onClick={() => joinRoom(r.code).catch(() => {})}
                    className="rounded-full bg-accent px-4 py-1.5 text-xs font-extrabold text-black transition hover:scale-105 hover:bg-accent-bright"
                  >
                    {t('listenJoinBtn')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function ActiveRoomView({ onToast, onNavigate }) {
  const { t } = useLanguage();
  const player = usePlayer();
  const {
    clientId,
    room,
    messages,
    reactions,
    syncStatus,
    needsAudioUnlock,
    isHost,
    canControl,
    sessionElapsedSec,
    leaveRoom,
    manualResync,
    sendMessage,
    sendReaction,
    toggleControlMode,
    toggleRoomVisibility,
    addTrackToRoomQueue,
    removeTrackFromRoomQueue,
    getInviteLink,
  } = useListenTogether();

  const [panelTab, setPanelTab] = useState('chat'); // 'chat' | 'queue' | 'members'
  const [chatInput, setChatInput] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showAddDrawer, setShowAddDrawer] = useState(false);
  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogResults, setCatalogResults] = useState([]);
  const [searchingCatalog, setSearchingCatalog] = useState(false);

  const chatEndRef = useRef(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, panelTab]);

  useEffect(() => {
    if (!showAddDrawer) return;
    let active = true;
    setSearchingCatalog(true);
    const fn = catalogQuery.trim()
      ? api.search(catalogQuery.trim()).then((r) => r.tracks || [])
      : api.tracks().then((r) => r.tracks || []);
    fn.then((tracks) => active && setCatalogResults(tracks.slice(0, 20)))
      .catch(() => active && setCatalogResults([]))
      .finally(() => active && setSearchingCatalog(false));
    return () => {
      active = false;
    };
  }, [catalogQuery, showAddDrawer]);

  const activeTrack = room.playback?.track || player.currentTrack;
  const isPlaying = Boolean(room.playback?.isPlaying && player.isPlaying) || Boolean(player.isPlaying);
  const members = room.members || [];
  const hostMember = members.find((m) => m.isHost) || members[0];
  const partnerMembers = members.filter((m) => m.id !== hostMember?.id);
  const roomQueue = room.queue || [];
  const queueIndex = Number(room.playback?.queueIndex || 0);

  const ambientColor = useMemo(
    () => activeTrack?.album_accent || '#1DB954',
    [activeTrack?.album_accent]
  );

  const progressPct =
    player.duration > 0 ? Math.min(100, (player.currentTime / player.duration) * 100) : 0;

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopiedCode(true);
      onToast?.(t('listenCopiedCode', { code: room.code }));
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      onToast?.(room.code);
    }
  };

  const copyInviteLink = async () => {
    const link = getInviteLink();
    try {
      await navigator.clipboard.writeText(link);
      setCopiedLink(true);
      onToast?.(t('listenCopiedLink'));
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      onToast?.(link);
    }
  };

  const handleSendChat = async (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const text = chatInput;
    setChatInput('');
    await sendMessage(text);
  };

  return (
    <div className="relative flex min-h-full flex-col overflow-hidden">
      {/* Ambient NetEase-style blurred backdrop */}
      <div
        className="pointer-events-none absolute inset-0 opacity-30 transition-all duration-700"
        style={{
          background: `radial-gradient(circle at 28% 35%, ${ambientColor}88 0%, transparent 52%), radial-gradient(circle at 75% 70%, #be123c55 0%, transparent 50%), linear-gradient(180deg, #161018 0%, #0d0d10 100%)`,
        }}
      />

      {/* Top Room Header */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] bg-black/25 px-5 py-3 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/20 text-accent">
            <Headphones className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-base font-extrabold text-white">{room.name}</h1>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent/20 px-2 py-0.5 text-[10px] font-bold text-accent">
                <span className="h-1.5 w-1.5 rounded-full bg-accent animate-pulse" />
                {t('listenBadgeLive')}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-neutral-300">
              <span className="flex items-center gap-1">
                {syncStatus === 'synced' ? (
                  <Wifi className="h-3 w-3 text-accent" />
                ) : (
                  <WifiOff className="h-3 w-3 text-amber-400" />
                )}
                {syncStatus === 'synced' ? t('listenSynced') : t('listenConnecting')}
              </span>
              <span>•</span>
              <span>{t('listenListenersCount', { count: members.length })}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Room Code Copy Pill */}
          <button
            onClick={copyCode}
            title={t('listenCodeLabel')}
            className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/40 px-3 py-1.5 font-mono text-xs font-extrabold tracking-widest text-white transition hover:border-accent hover:bg-black/60"
          >
            <span className="text-[10px] font-sans font-semibold tracking-normal text-neutral-400">
              {t('listenCodeLabel')}:
            </span>
            {room.code}
            {copiedCode ? (
              <Check className="h-3.5 w-3.5 text-accent" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-neutral-400" />
            )}
          </button>

          {/* Copy Invite Link */}
          <button
            onClick={copyInviteLink}
            className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/20"
          >
            {copiedLink ? <Check className="h-3.5 w-3.5 text-accent" /> : <Link2 className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{t('listenCopyLink')}</span>
          </button>

          {/* Re-sync */}
          <button
            onClick={manualResync}
            title={t('listenResync')}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-neutral-200 transition hover:bg-white/20 hover:text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>

          {/* Host Controls */}
          {isHost && (
            <>
              <button
                onClick={toggleControlMode}
                title={room.controlMode === 'free' ? t('listenControlFreeTip') : t('listenControlHostTip')}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  room.controlMode === 'host'
                    ? 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                    : 'bg-accent/15 text-accent hover:bg-accent/25'
                }`}
              >
                {room.controlMode === 'host' ? <Crown className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                <span className="hidden md:inline">
                  {room.controlMode === 'host' ? t('listenHostMode') : t('listenFreeMode')}
                </span>
              </button>
              <button
                onClick={toggleRoomVisibility}
                title={room.isPublic ? t('listenVisibilityPublicTip') : t('listenVisibilityPrivateTip')}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-neutral-200 transition hover:bg-white/20"
              >
                {room.isPublic ? <Globe className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
              </button>
            </>
          )}

          {/* Leave Room */}
          <button
            onClick={leaveRoom}
            className="flex items-center gap-1.5 rounded-full bg-rose-500/20 px-3 py-1.5 text-xs font-bold text-rose-300 transition hover:bg-rose-500/35 hover:text-rose-100"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{t('listenLeaveRoom')}</span>
          </button>
        </div>
      </div>

      {/* Autoplay Blocked Prompt */}
      {needsAudioUnlock && (
        <div className="relative z-20 mx-5 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-3 text-amber-100">
          <div className="flex items-center gap-2.5 text-xs font-semibold">
            <Volume2 className="h-4 w-4 shrink-0 text-amber-300" />
            <span>{t('listenAudioBlocked')}</span>
          </div>
          <button
            onClick={manualResync}
            className="rounded-full bg-amber-400 px-4 py-1.5 text-xs font-extrabold text-black transition hover:bg-amber-300"
          >
            {t('listenSyncNow')}
          </button>
        </div>
      )}

      {/* Main Split Stage + Social Drawer */}
      <div className="relative z-10 grid flex-1 grid-cols-1 gap-5 p-5 lg:grid-cols-12">
        {/* Left: NetEase-Inspired Spinning Vinyl Stage */}
        <section className="relative flex flex-col items-center justify-between gap-5 overflow-hidden rounded-3xl border border-white/[0.06] bg-black/25 p-6 backdrop-blur-sm lg:col-span-7">
          {/* Floating Emoji Reactions Layer */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {reactions.map((r) => (
              <div
                key={r.id}
                className="animate-float-emoji absolute bottom-20 flex flex-col items-center"
                style={{ left: `${r.leftPct}%` }}
              >
                <span className="text-3xl drop-shadow-lg">{r.emoji}</span>
                <span className="mt-0.5 rounded-full bg-black/55 px-1.5 py-0.5 text-[9px] font-bold text-white/90">
                  {r.senderName}
                </span>
              </div>
            ))}
          </div>

          {/* Connected Listeners Header (NetEase signature dual avatar wave) */}
          <div className="flex flex-col items-center gap-2">
            <div className="flex items-center gap-3">
              {/* Host Avatar */}
              {hostMember && (
                <div className="relative flex flex-col items-center">
                  <img
                    src={hostMember.avatar}
                    alt={hostMember.name}
                    className="h-12 w-12 rounded-full border-2 border-amber-400 object-cover shadow-lg shadow-amber-500/20"
                  />
                  <span className="absolute -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-amber-400 text-black shadow">
                    <Crown className="h-3 w-3" />
                  </span>
                  <span className="mt-1 max-w-[74px] truncate text-[11px] font-semibold text-white">
                    {hostMember.name}
                  </span>
                </div>
              )}

              {/* Pulsing Heartbeat / Soundwave Connector */}
              <div className="flex flex-col items-center gap-1 pb-4">
                <div className="flex items-center gap-1">
                  {[0, 1, 2].map((i) => (
                    <span
                      key={`l-${i}`}
                      className={`h-3 w-0.5 rounded-full bg-gradient-to-t from-rose-500 to-accent ${
                        isPlaying ? 'wave-dot' : 'opacity-40'
                      }`}
                      style={{ animationDelay: `${i * 160}ms` }}
                    />
                  ))}
                  <Heart
                    className={`mx-1 h-4 w-4 text-rose-500 transition ${
                      isPlaying ? 'fill-rose-500 scale-110 animate-pulse' : 'opacity-60'
                    }`}
                  />
                  {[0, 1, 2].map((i) => (
                    <span
                      key={`r-${i}`}
                      className={`h-3 w-0.5 rounded-full bg-gradient-to-t from-accent to-rose-500 ${
                        isPlaying ? 'wave-dot' : 'opacity-40'
                      }`}
                      style={{ animationDelay: `${i * 160 + 80}ms` }}
                    />
                  ))}
                </div>
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold tabular-nums text-neutral-200">
                  {t('listenTogetherFor', { time: formatElapsed(sessionElapsedSec) })}
                </span>
              </div>

              {/* Friend Avatar(s) or Invite Slot */}
              {partnerMembers.length > 0 ? (
                <div className="flex flex-col items-center">
                  <div className="flex -space-x-3">
                    {partnerMembers.slice(0, 3).map((m) => (
                      <img
                        key={m.id}
                        src={m.avatar}
                        alt={m.name}
                        title={m.name}
                        className="h-12 w-12 rounded-full border-2 border-accent object-cover shadow-lg"
                      />
                    ))}
                    {partnerMembers.length > 3 && (
                      <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-accent bg-obsidian-700 text-xs font-extrabold text-white">
                        +{partnerMembers.length - 3}
                      </div>
                    )}
                  </div>
                  <span className="mt-1 max-w-[96px] truncate text-[11px] font-semibold text-white">
                    {partnerMembers.length === 1
                      ? partnerMembers[0].name
                      : `${partnerMembers[0].name} +${partnerMembers.length - 1}`}
                  </span>
                </div>
              ) : (
                <button
                  onClick={copyInviteLink}
                  className="group flex flex-col items-center"
                  title={t('listenCopyLink')}
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-dashed border-white/30 bg-white/5 text-neutral-300 transition group-hover:border-accent group-hover:text-accent">
                    <Plus className="h-5 w-5" />
                  </div>
                  <span className="mt-1 text-[11px] font-medium text-neutral-400 group-hover:text-accent">
                    {t('listenCopyLink')}
                  </span>
                </button>
              )}
            </div>
            {partnerMembers.length === 0 && (
              <p className="text-[11px] text-neutral-400">{t('listenWaitingFriend')}</p>
            )}
          </div>

          {/* Spinning Vinyl Record & Tonearm */}
          <div className="relative my-2 flex h-[250px] w-[250px] items-center justify-center sm:h-[290px] sm:w-[290px]">
            {/* Ambient Pulsing Halo */}
            <div
              className={`absolute inset-4 rounded-full blur-2xl transition-opacity duration-500 ${
                isPlaying ? 'animate-vinyl-glow' : 'opacity-20'
              }`}
              style={{ backgroundColor: ambientColor }}
            />

            {/* Tonearm / Stylus */}
            <div
              className="pointer-events-none absolute -top-3 right-6 z-20 origin-[16px_16px] transition-transform duration-500 ease-out"
              style={{ transform: isPlaying ? 'rotate(24deg)' : 'rotate(-4deg)' }}
            >
              <div className="h-8 w-8 rounded-full border-2 border-neutral-500 bg-neutral-200 shadow-lg" />
              <div className="ml-[13px] -mt-2 h-24 w-1.5 rounded-full bg-gradient-to-b from-neutral-200 via-neutral-400 to-neutral-500 shadow" />
              <div className="ml-[10px] -mt-1 h-5 w-3 rounded-sm bg-neutral-300 shadow" />
            </div>

            {/* Grooved Vinyl Disc */}
            <div
              className={`vinyl-grooves relative flex h-[228px] w-[228px] items-center justify-center rounded-full border-4 border-white/10 shadow-[0_20px_60px_rgba(0,0,0,0.75)] sm:h-[264px] sm:w-[264px] vinyl-spin ${
                isPlaying ? '' : 'vinyl-paused'
              }`}
            >
              {/* Gloss reflection */}
              <div
                className="pointer-events-none absolute inset-0 rounded-full opacity-25"
                style={{
                  background:
                    'conic-gradient(from 40deg, transparent 0deg, rgba(255,255,255,0.22) 35deg, transparent 70deg, transparent 180deg, rgba(255,255,255,0.18) 215deg, transparent 250deg)',
                }}
              />
              {/* Center Album Label */}
              <div className="relative h-[132px] w-[132px] overflow-hidden rounded-full border-[5px] border-neutral-900 shadow-inner sm:h-[152px] sm:w-[152px]">
                <img
                  src={activeTrack?.cover_url || '/media/covers/album-1.svg'}
                  alt={activeTrack?.title || 'Vinyl'}
                  className="h-full w-full object-cover"
                />
                {/* Center Spindle Hole */}
                <div className="absolute left-1/2 top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-neutral-700 bg-black" />
              </div>
            </div>
          </div>

          {/* Track Meta + Inline Controls + Emoji Reaction Bar */}
          <div className="w-full max-w-md space-y-4">
            <div className="text-center">
              <h2
                onClick={() =>
                  activeTrack?.album_id && onNavigate?.({ page: 'album', id: activeTrack.album_id })
                }
                className="cursor-pointer truncate text-xl font-extrabold text-white hover:underline"
              >
                {activeTrack?.title || t('nothingPlaying')}
              </h2>
              <p
                onClick={() =>
                  activeTrack?.artist_id && onNavigate?.({ page: 'artist', id: activeTrack.artist_id })
                }
                className="mt-0.5 cursor-pointer truncate text-sm text-neutral-300 hover:text-white hover:underline"
              >
                {activeTrack?.artist_name || t('listenNoTrackInRoom')}
              </p>
              {!canControl && (
                <p className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                  <Shield className="h-3 w-3" />
                  {t('listenHostLockedHint')}
                </p>
              )}
            </div>

            {/* Seek bar */}
            <div className="flex items-center gap-2.5 text-[11px] font-medium tabular-nums text-neutral-300">
              <span className="w-9 text-right">{formatTime(player.currentTime)}</span>
              <div className="group relative flex h-4 flex-1 items-center">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-accent transition-all"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={player.duration || 1}
                  step={0.1}
                  value={player.currentTime}
                  disabled={!canControl || !activeTrack}
                  onChange={(e) => player.seek(Number(e.target.value))}
                  className="sonora-range absolute inset-0 w-full disabled:cursor-not-allowed"
                />
              </div>
              <span className="w-9">{formatTime(player.duration)}</span>
            </div>

            {/* Controls */}
            <div className="flex items-center justify-center gap-5">
              <button
                onClick={player.playPrev}
                disabled={!canControl || !activeTrack}
                className="text-neutral-200 transition hover:scale-110 hover:text-white disabled:opacity-35"
              >
                <SkipBack className="h-5 w-5 fill-current" />
              </button>
              <button
                onClick={player.togglePlay}
                disabled={!canControl || !activeTrack}
                className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-black shadow-xl transition hover:scale-105 active:scale-95 disabled:opacity-40"
              >
                {player.isPlaying ? (
                  <Pause className="h-5 w-5 fill-current" />
                ) : (
                  <Play className="h-5 w-5 translate-x-[1px] fill-current" />
                )}
              </button>
              <button
                onClick={() => player.playNext()}
                disabled={!canControl || !activeTrack}
                className="text-neutral-200 transition hover:scale-110 hover:text-white disabled:opacity-35"
              >
                <SkipForward className="h-5 w-5 fill-current" />
              </button>
            </div>

            {/* Floating Emoji Reaction Bar */}
            <div className="flex items-center justify-center gap-2 pt-1">
              {REACTION_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  onClick={() => sendReaction(emoji)}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-lg transition hover:-translate-y-1 hover:scale-110 hover:bg-white/15 active:scale-95"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Right: Tabbed Chat / Queue / Members Panel */}
        <section className="flex h-[540px] flex-col overflow-hidden rounded-3xl border border-white/[0.06] bg-black/35 backdrop-blur-md lg:col-span-5 lg:h-auto lg:min-h-[540px]">
          {/* Tabs */}
          <div className="grid grid-cols-3 border-b border-white/5 p-2">
            {[
              { id: 'chat', label: t('listenTabChat'), icon: MessageCircle, count: null },
              { id: 'queue', label: t('listenTabQueue'), icon: ListMusic, count: roomQueue.length },
              { id: 'members', label: t('listenTabMembers'), icon: Users, count: members.length },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = panelTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setPanelTab(tab.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                    active ? 'bg-white/[0.12] text-white' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${active ? 'text-accent' : ''}`} />
                  <span>{tab.label}</span>
                  {tab.count !== null && (
                    <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] leading-none tabular-nums">
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Chat Tab */}
          {panelTab === 'chat' && (
            <>
              <div className="flex-1 space-y-3 overflow-y-auto p-4">
                {messages.length === 0 ? (
                  <p className="py-12 text-center text-xs text-neutral-500">{t('listenNoMessages')}</p>
                ) : (
                  messages.map((msg) => {
                    if (msg.type === 'system') {
                      return (
                        <div key={msg.id} className="flex justify-center">
                          <span className="rounded-full bg-white/[0.06] px-3 py-1 text-[11px] font-medium text-neutral-300">
                            {msg.text}
                          </span>
                        </div>
                      );
                    }
                    const isSelf = msg.senderId === clientId;
                    return (
                      <div
                        key={msg.id}
                        className={`flex items-end gap-2 ${isSelf ? 'flex-row-reverse' : ''}`}
                      >
                        <img
                          src={msg.senderAvatar || '/media/covers/artist-6.svg'}
                          alt={msg.senderName}
                          className="h-7 w-7 shrink-0 rounded-full object-cover"
                        />
                        <div className={`max-w-[78%] ${isSelf ? 'items-end' : 'items-start'} flex flex-col`}>
                          <span className="mb-0.5 text-[10px] font-semibold text-neutral-400">
                            {msg.senderName} • {formatMessageTime(msg.timestamp)}
                          </span>
                          <div
                            className={`rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                              isSelf
                                ? 'rounded-br-sm bg-accent text-black font-semibold'
                                : 'rounded-bl-sm bg-white/10 text-white'
                            }`}
                          >
                            {msg.text}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              <form
                onSubmit={handleSendChat}
                className="flex items-center gap-2 border-t border-white/5 p-3"
              >
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  maxLength={300}
                  placeholder={t('listenChatPlaceholder')}
                  className="flex-1 rounded-full border border-white/10 bg-obsidian-900 px-4 py-2 text-xs text-white outline-none placeholder:text-neutral-500 focus:border-accent"
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim()}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-black transition hover:bg-accent-bright disabled:opacity-40"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </>
          )}

          {/* Queue Tab */}
          {panelTab === 'queue' && (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex items-center justify-between border-b border-white/5 px-4 py-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                  {t('songsHeading', { count: roomQueue.length })}
                </span>
                {canControl && (
                  <button
                    onClick={() => setShowAddDrawer((v) => !v)}
                    className="flex items-center gap-1 rounded-full bg-accent/20 px-3 py-1 text-xs font-bold text-accent transition hover:bg-accent/30"
                  >
                    {showAddDrawer ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                    {t('listenAddSongBtn')}
                  </button>
                )}
              </div>

              {showAddDrawer && (
                <div className="space-y-2 border-b border-white/10 bg-obsidian-900/90 p-3">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                    <input
                      value={catalogQuery}
                      onChange={(e) => setCatalogQuery(e.target.value)}
                      placeholder={t('listenSearchCatalog')}
                      className="w-full rounded-full bg-obsidian-800 py-1.5 pl-8 pr-3 text-xs text-white outline-none focus:ring-1 focus:ring-accent"
                    />
                  </div>
                  <div className="max-h-44 space-y-1 overflow-y-auto">
                    {searchingCatalog ? (
                      <p className="py-4 text-center text-xs text-neutral-500">...</p>
                    ) : (
                      catalogResults.map((tr) => (
                        <div
                          key={tr.id}
                          className="flex items-center gap-2.5 rounded-lg p-1.5 hover:bg-white/5"
                        >
                          <img
                            src={tr.cover_url || '/media/covers/album-1.svg'}
                            alt=""
                            className="h-8 w-8 rounded object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-white">{tr.title}</p>
                            <p className="truncate text-[10px] text-neutral-400">{tr.artist_name}</p>
                          </div>
                          <button
                            onClick={() => addTrackToRoomQueue(tr)}
                            className="rounded-full bg-accent px-2.5 py-1 text-[10px] font-extrabold text-black hover:bg-accent-bright"
                          >
                            {t('addBtn')}
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              <div className="flex-1 space-y-1 overflow-y-auto p-3">
                {roomQueue.length === 0 ? (
                  <p className="py-12 text-center text-xs text-neutral-500">{t('emptyQueue')}</p>
                ) : (
                  roomQueue.map((tr, idx) => {
                    const isCurrent = idx === queueIndex && Number(activeTrack?.id) === Number(tr.id);
                    return (
                      <div
                        key={`${tr.id}-${idx}`}
                        className={`group flex items-center gap-3 rounded-xl p-2 transition ${
                          isCurrent ? 'bg-accent/15' : 'hover:bg-white/5'
                        }`}
                      >
                        <button
                          disabled={!canControl}
                          onClick={() => player.playTrack(tr, roomQueue)}
                          className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg disabled:cursor-default"
                        >
                          <img
                            src={tr.cover_url || '/media/covers/album-1.svg'}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                          {canControl && (
                            <span className="absolute inset-0 hidden items-center justify-center bg-black/55 group-hover:flex">
                              <Play className="h-4 w-4 fill-white text-white" />
                            </span>
                          )}
                        </button>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`truncate text-xs font-bold ${
                              isCurrent ? 'text-accent' : 'text-white'
                            }`}
                          >
                            {tr.title}
                          </p>
                          <p className="truncate text-[11px] text-neutral-400">{tr.artist_name}</p>
                        </div>
                        <span className="text-[11px] tabular-nums text-neutral-500">
                          {formatTime(tr.duration_sec)}
                        </span>
                        {canControl && !isCurrent && (
                          <button
                            onClick={() => removeTrackFromRoomQueue(idx)}
                            className="rounded p-1 text-neutral-500 opacity-0 transition hover:text-red-400 group-hover:opacity-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Members Tab */}
          {panelTab === 'members' && (
            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {members.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.04] p-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="relative">
                      <img
                        src={m.avatar}
                        alt={m.name}
                        className="h-10 w-10 rounded-full object-cover"
                      />
                      <span
                        className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-obsidian-850 ${
                          m.online ? 'bg-accent' : 'bg-neutral-500'
                        }`}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-bold text-white">{m.name}</p>
                        {m.isHost && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                            <Crown className="h-2.5 w-2.5" />
                            {t('listenHostBadge')}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-neutral-400">
                        {m.online ? t('listenOnline') : t('listenReconnecting')}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
