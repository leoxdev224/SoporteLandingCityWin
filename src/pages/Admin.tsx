import { useEffect, useRef, useState, type FormEvent } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCheck,
  ChevronLeft,
  Eye,
  EyeOff,
  Headphones,
  Inbox,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  Mail,
  MessageCircle,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Brand } from '../components/Brand';
import { Composer, Messages, time } from '../components/Messages';
import { api, ApiError, errorText, post } from '../lib/api';
import {
  topicLabels,
  type Conversation,
  type ConversationDetail,
  type Message,
} from '../../shared/types';

export function Admin() {
  const [user, setUser] = useState<{ email: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    document.title = 'Panel de soporte — CityWin';
    void api<{ email: string }>('/admin/me')
      .then(setUser)
      .catch((error) => {
        if (!(error instanceof ApiError) || error.status !== 401) setError(errorText(error));
      })
      .finally(() => setLoading(false));
  }, []);
  if (loading)
    return (
      <div className="full-loading">
        <LoaderCircle className="spin gold" />
        <span>Preparando el panel…</span>
      </div>
    );
  return user ? (
    <InboxPanel email={user.email} onLogout={() => setUser(null)} />
  ) : (
    <Login initialError={error} onLogin={setUser} />
  );
}

function Login({
  initialError,
  onLogin,
}: {
  initialError: string;
  onLogin: (user: { email: string }) => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  async function login(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      onLogin(await api('/admin/login', post({ email, password })));
    } catch (error) {
      setError(errorText(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="login-page">
      <header className="shell login-header">
        <Brand />
        <a href="/" className="text-button">
          <ArrowLeft size={16} />
          Volver al sitio
        </a>
      </header>
      <main className="login-layout shell">
        <div className="login-copy">
          <span className="eyebrow">EL EQUIPO DETRÁS DE CADA RESPUESTA</span>
          <h1>
            La confianza
            <br />
            empieza con
            <br />
            <em>una persona.</em>
          </h1>
          <p>
            Este es tu espacio para escuchar,
            <br />
            acompañar y hacer la diferencia.
          </p>
          <div className="login-decoration">
            <Headphones size={58} strokeWidth={1} />
            <span />
            <MessageCircle size={36} strokeWidth={1} />
            <span />
            <ShieldCheck size={40} strokeWidth={1} />
          </div>
        </div>
        <section className="login-card">
          <span className="login-lock">
            <LockKeyhole size={25} />
          </span>
          <span className="eyebrow">ACCESO PRIVADO</span>
          <h2>Hola, equipo.</h2>
          <p>Ingresá para gestionar las conversaciones.</p>
          <form onSubmit={login}>
            <label>
              Correo del equipo
              <div className="input-with-icon">
                <Mail size={17} />
                <input
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="tu@correo.com"
                  maxLength={200}
                />
              </div>
            </label>
            <label>
              Contraseña
              <div className="input-with-icon">
                <LockKeyhole size={17} />
                <input
                  type={visible ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  maxLength={256}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Tu contraseña"
                />
                <button
                  className="icon-button"
                  type="button"
                  aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  onClick={() => setVisible(!visible)}
                >
                  {visible ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </label>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="button button-gold" disabled={busy}>
              {busy ? (
                <LoaderCircle className="spin" size={18} />
              ) : (
                <>
                  Ingresar al panel
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>
          <div className="login-card-footer">
            <ShieldCheck size={14} />
            Acceso exclusivo para personal autorizado.
          </div>
        </section>
      </main>
      <footer className="login-footer">
        CITYWIN <span>·</span> Atención que conecta.
      </footer>
    </div>
  );
}

function InboxPanel({ email, onLogout }: { email: string; onLogout: () => void }) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [detail, setDetail] = useState<ConversationDetail | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState<'open' | 'closed' | 'all'>('open');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [connected, setConnected] = useState(false);
  const [typingId, setTypingId] = useState<string | null>(null);
  const [mobileDetail, setMobileDetail] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const selectedRef = useRef(selected);
  const requestRef = useRef(0);
  selectedRef.current = selected;
  function fail(error: unknown) {
    if (error instanceof ApiError && error.status === 401) {
      onLogout();
      return;
    }
    setError(errorText(error));
  }
  async function loadList() {
    try {
      setConversations(await api('/admin/conversations'));
    } catch (error) {
      fail(error);
    } finally {
      setLoading(false);
    }
  }
  async function loadDetail(id: string, spinner = true) {
    const request = ++requestRef.current;
    if (spinner) setDetailLoading(true);
    try {
      const data = await api<ConversationDetail>(`/admin/conversations/${id}`);
      if (request !== requestRef.current || selectedRef.current !== id) return;
      setDetail(data);
      await api(`/admin/conversations/${id}/read`, post({}));
    } catch (error) {
      fail(error);
    } finally {
      if (request === requestRef.current) setDetailLoading(false);
    }
  }
  useEffect(() => {
    void loadList();
    const socket = io({ auth: { role: 'admin' } });
    socketRef.current = socket;
    socket.on('connect', () => {
      setConnected(true);
      void loadList();
      if (selectedRef.current) void loadDetail(selectedRef.current, false);
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', () => {
      setConnected(false);
      void api('/admin/me').catch(fail);
    });
    socket.on('conversation:updated', (conversation: Conversation) => {
      setConversations((current) =>
        [...current.filter((item) => item.id !== conversation.id), conversation].sort((a, b) =>
          b.updatedAt.localeCompare(a.updatedAt),
        ),
      );
      setDetail((current) =>
        current?.conversation.id === conversation.id ? { ...current, conversation } : current,
      );
    });
    socket.on('message:new', (message: Message) => {
      if (message.conversationId === selectedRef.current) {
        setDetail((current) =>
          current?.conversation.id === message.conversationId
            ? {
                ...current,
                messages: current.messages.some((item) => item.id === message.id)
                  ? current.messages
                  : [...current.messages, message],
              }
            : current,
        );
        if (message.sender === 'visitor') {
          setTypingId(null);
          void api(`/admin/conversations/${message.conversationId}/read`, post({})).catch(fail);
        }
      }
    });
    let timer: ReturnType<typeof setTimeout>;
    socket.on('typing', ({ conversationId }: { conversationId: string }) => {
      setTypingId(conversationId);
      clearTimeout(timer);
      timer = setTimeout(() => setTypingId(null), 2500);
    });
    return () => {
      clearTimeout(timer);
      socket.disconnect();
    };
  }, []);
  useEffect(() => {
    if (selected) void loadDetail(selected);
  }, [selected]);
  const openCount = conversations.filter((item) => item.status === 'open').length;
  const unreadCount = conversations.reduce((sum, item) => sum + item.unread, 0);
  const filtered = conversations.filter(
    (item) =>
      (filter === 'all' || item.status === filter) &&
      `${item.name} ${item.email} ${item.id} ${item.lastMessage}`
        .toLocaleLowerCase('es')
        .includes(search.toLocaleLowerCase('es')),
  );
  async function logout() {
    setBusy(true);
    try {
      await api('/admin/logout', post({}));
      onLogout();
    } catch (error) {
      fail(error);
      setBusy(false);
    }
  }
  async function changeStatus() {
    if (!detail) return;
    setBusy(true);
    setError('');
    try {
      const conversation = await api<Conversation>(
        `/admin/conversations/${detail.conversation.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: detail.conversation.status === 'open' ? 'closed' : 'open',
          }),
        },
      );
      setDetail((current) => (current ? { ...current, conversation } : current));
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={`admin-app ${mobileDetail ? 'show-detail' : ''}`}>
      <aside className="admin-sidebar">
        <Brand compact />
        <div className="workspace-label">ESPACIO DEL EQUIPO</div>
        <div className="sidebar-active">
          <Inbox size={19} />
          <span>Conversaciones</span>
          {unreadCount > 0 && <b>{unreadCount}</b>}
        </div>
        <div className="sidebar-note">
          <HeartNote />
          <strong>
            Una buena atención
            <br />
            empieza escuchando.
          </strong>
          <p>Cada conversación es una oportunidad para ayudar.</p>
        </div>
        <a href="/" target="_blank" rel="noreferrer" className="sidebar-site">
          Ver sitio público
          <ArrowUpRight size={16} />
        </a>
        <div className="admin-profile">
          <span className="agent-avatar">S</span>
          <div>
            <strong>Equipo de soporte</strong>
            <small title={email}>{email}</small>
          </div>
          <button
            className="icon-button"
            aria-label="Cerrar sesión"
            disabled={busy}
            onClick={() => void logout()}
          >
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      <main className="admin-main">
        <header className="admin-topbar">
          <div>
            <span className="eyebrow">CENTRO DE ATENCIÓN</span>
            <h1>
              Conversaciones<span className="count-pill">{openCount}</span>
            </h1>
          </div>
          <span className={`connection-state ${connected ? 'connected' : ''}`}>
            <span className={`status-dot ${connected ? 'online' : ''}`} />
            {connected ? 'Estás disponible' : 'Reconectando…'}
          </span>
          <button
            className="icon-button mobile-admin-logout"
            aria-label="Cerrar sesión"
            disabled={busy}
            onClick={() => void logout()}
          >
            <LogOut size={17} />
          </button>
        </header>
        {error && (
          <div className="admin-error" role="alert">
            <span>{error}</span>
            <button
              className="text-button"
              onClick={() => {
                setError('');
                void loadList();
              }}
            >
              Reintentar
            </button>
            <button className="icon-button" aria-label="Cerrar aviso" onClick={() => setError('')}>
              <X size={16} />
            </button>
          </div>
        )}
        <div className="inbox-layout">
          <section className="conversation-list" aria-label="Lista de conversaciones">
            <div className="list-toolbar">
              <div className="search-field">
                <Search size={17} />
                <input
                  aria-label="Buscar conversaciones"
                  placeholder="Buscar una conversación…"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
                {search && (
                  <button
                    className="icon-button"
                    aria-label="Limpiar búsqueda"
                    onClick={() => setSearch('')}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
              <div className="inbox-filters">
                {(
                  [
                    ['open', 'Abiertas'],
                    ['closed', 'Resueltas'],
                    ['all', 'Todas'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    className={filter === value ? 'active' : ''}
                    onClick={() => setFilter(value)}
                  >
                    {label}
                    {value === 'open' && <span>{openCount}</span>}
                  </button>
                ))}
              </div>
            </div>
            <div className="list-meta">
              {filtered.length} {filtered.length === 1 ? 'conversación' : 'conversaciones'}
              <span>Más recientes primero</span>
            </div>
            <div className="conversation-items">
              {loading ? (
                <div className="list-empty">
                  <LoaderCircle className="spin" />
                  <p>Cargando conversaciones…</p>
                </div>
              ) : !filtered.length ? (
                <div className="list-empty">
                  <Inbox size={32} strokeWidth={1.3} />
                  <h3>{search ? 'Sin coincidencias' : 'Todo tranquilo por acá'}</h3>
                  <p>
                    {search
                      ? 'Probá con otro nombre o palabra.'
                      : 'Las consultas de tus visitantes aparecerán en este espacio.'}
                  </p>
                </div>
              ) : (
                filtered.map((item) => (
                  <button
                    className={`conversation-item ${selected === item.id ? 'selected' : ''}`}
                    key={item.id}
                    onClick={() => {
                      selectedRef.current = item.id;
                      setSelected(item.id);
                      setMobileDetail(true);
                    }}
                  >
                    <span className="visitor-avatar">{item.name[0].toUpperCase()}</span>
                    <span className="conversation-summary">
                      <span className="conversation-title">
                        <strong>{item.name}</strong>
                        <time>{time(item.updatedAt)}</time>
                      </span>
                      <span className="conversation-excerpt">
                        {item.lastMessage || 'Nueva conversación'}
                      </span>
                      <span className="conversation-tags">
                        <span>{topicLabels[item.topic]}</span>
                        {item.status === 'closed' && <CheckCheck size={13} />}
                        {item.unread > 0 && <b>{item.unread}</b>}
                      </span>
                    </span>
                  </button>
                ))
              )}
            </div>
            <div className="list-footer">
              <LockKeyhole size={12} />
              Solo visible para el equipo autorizado.
            </div>
          </section>
          <section className="conversation-detail" aria-label="Conversación seleccionada">
            {detailLoading ? (
              <div className="inbox-empty">
                <LoaderCircle className="spin gold" />
                <p>Abriendo conversación…</p>
              </div>
            ) : !detail ? (
              <div className="inbox-empty">
                <div className="empty-chat-graphic">
                  <MessageCircle size={48} strokeWidth={1} />
                  <span>
                    <Check size={17} />
                  </span>
                </div>
                <span className="eyebrow">ESCUCHAR. ACOMPAÑAR. RESOLVER.</span>
                <h2>
                  Una conversación.
                  <br />
                  <em>Una persona del otro lado.</em>
                </h2>
                <p>
                  Elegí una consulta para leer el historial
                  <br />y empezar a ayudar.
                </p>
                <div className="empty-chat-tip">
                  <span className="status-dot online" />
                  Las nuevas consultas llegan en tiempo real.
                </div>
              </div>
            ) : (
              <>
                <header className="detail-header">
                  <button
                    className="icon-button back-to-list"
                    aria-label="Volver a conversaciones"
                    onClick={() => setMobileDetail(false)}
                  >
                    <ChevronLeft size={22} />
                  </button>
                  <span className="visitor-avatar">
                    {detail.conversation.name[0].toUpperCase()}
                  </span>
                  <div className="detail-name">
                    <h2>{detail.conversation.name}</h2>
                    <span>
                      {topicLabels[detail.conversation.topic]}
                      <i>·</i>#{detail.conversation.id.slice(0, 6)}
                    </span>
                  </div>
                  <button
                    className={`resolve-button ${detail.conversation.status === 'closed' ? 'resolved' : ''}`}
                    disabled={busy}
                    onClick={() => void changeStatus()}
                  >
                    {busy ? <LoaderCircle className="spin" size={15} /> : <CheckCheck size={16} />}
                    {detail.conversation.status === 'closed' ? 'Reabrir' : 'Resolver'}
                  </button>
                </header>
                <div className="detail-info">
                  <Mail size={13} />
                  <span>{detail.conversation.email || 'Sin correo de contacto'}</span>
                  <span className="detail-date">
                    {new Date(detail.conversation.createdAt).toLocaleDateString('es-AR')}
                  </span>
                </div>
                <Messages
                  key={detail.conversation.id}
                  messages={detail.messages}
                  side="agent"
                  name={detail.conversation.name}
                  typing={typingId === detail.conversation.id}
                />
                {detail.conversation.status === 'closed' ? (
                  <div className="resolved-note">
                    <CheckCheck size={18} />
                    <span>Consulta resuelta. Reabrila si necesitás volver a responder.</span>
                  </div>
                ) : (
                  <Composer
                    key={detail.conversation.id}
                    placeholder={`Responder a ${detail.conversation.name.split(' ')[0]}…`}
                    onTyping={() =>
                      socketRef.current?.emit('typing', { conversationId: detail.conversation.id })
                    }
                    onSend={async (body, clientId) => {
                      try {
                        const message = await api<Message>(
                          `/admin/conversations/${detail.conversation.id}/messages`,
                          post({ body, clientId }),
                        );
                        setDetail((current) =>
                          current?.conversation.id === message.conversationId
                            ? {
                                ...current,
                                messages: current.messages.some((item) => item.id === message.id)
                                  ? current.messages
                                  : [...current.messages, message],
                              }
                            : current,
                        );
                      } catch (error) {
                        if (error instanceof ApiError && error.status === 401) onLogout();
                        throw error;
                      }
                    }}
                  />
                )}
              </>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
function HeartNote() {
  return <Headphones size={26} strokeWidth={1.4} />;
}
