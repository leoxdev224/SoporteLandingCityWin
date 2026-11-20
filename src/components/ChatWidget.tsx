import { useEffect, useRef, useState, type FormEvent } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  ArrowRight,
  BadgeCheck,
  CheckCheck,
  ChevronDown,
  LoaderCircle,
  LockKeyhole,
  RefreshCw,
  X,
} from 'lucide-react';
import { api, errorText, post } from '../lib/api';
import { CityWinMark } from './Brand';
import { Composer, Messages } from './Messages';
import { topicLabels, type ConversationDetail, type Message, type Topic } from '../../shared/types';

export function ChatWidget({
  open,
  setOpen,
  online,
  initialTopic = 'general',
}: {
  open: boolean;
  setOpen: (value: boolean) => void;
  online: boolean;
  initialTopic?: Topic;
}) {
  const [detail, setDetail] = useState<ConversationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [connected, setConnected] = useState(false);
  const [typing, setTyping] = useState(false);
  const [unread, setUnread] = useState(0);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState<Topic>('general');
  useEffect(() => {
    setTopic(initialTopic);
  }, [initialTopic]);
  const socketRef = useRef<Socket | null>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openRef = useRef(open);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  openRef.current = open;
  async function load() {
    setError('');
    try {
      setDetail(await api<ConversationDetail | null>('/chat'));
    } catch (error) {
      setError(errorText(error));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    if (open) {
      setUnread(0);
      panelRef.current?.focus();
    }
  }, [open]);
  useEffect(() => {
    if (!detail?.conversation.id) return;
    const socket = io({ auth: { role: 'visitor' } });
    socketRef.current = socket;
    socket.on('connect', () => {
      setConnected(true);
      void load();
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', () => setConnected(false));
    socket.on('message:new', (message: Message) => {
      setDetail((current) =>
        current
          ? {
              ...current,
              messages: current.messages.some((item) => item.id === message.id)
                ? current.messages
                : [...current.messages, message],
            }
          : current,
      );
      if (message.sender === 'agent') {
        setTyping(false);
        if (!openRef.current) setUnread((count) => count + 1);
      }
    });
    socket.on('conversation:status', (status) =>
      setDetail((current) =>
        current ? { ...current, conversation: { ...current.conversation, status } } : current,
      ),
    );
    socket.on('typing', () => {
      setTyping(true);
      if (typingTimer.current) clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => setTyping(false), 2500);
    });
    return () => {
      socket.disconnect();
      socketRef.current = null;
      if (typingTimer.current) clearTimeout(typingTimer.current);
    };
  }, [detail?.conversation.id]);
  async function start(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      setDetail(await api<ConversationDetail>('/chat', post({ name, email, topic })));
    } catch (error) {
      setError(errorText(error));
    } finally {
      setBusy(false);
    }
  }
  function close() {
    setOpen(false);
    launcherRef.current?.focus();
  }
  const status =
    detail && !connected
      ? 'reconectando…'
      : typing
        ? 'escribiendo…'
        : detail?.conversation.status === 'closed'
          ? 'consulta cerrada'
          : online
            ? 'en línea'
            : null;
  return (
    <>
      {open && (
        <aside
          className="chat-widget wa-chat"
          aria-label="Chat con soporte CityWin"
          ref={panelRef}
          tabIndex={-1}
          onKeyDown={(event) => {
            if (event.key === 'Escape') close();
          }}
        >
          <header className="wa-header">
            <div className="wa-avatar">
              <CityWinMark />
              <i className={online ? 'is-online' : ''} aria-hidden="true" />
            </div>
            <div className="wa-contact">
              <div className="wa-contact-name">
                <h2>Soporte CityWin</h2>
                <BadgeCheck
                  className="wa-team-badge"
                  size={18}
                  role="img"
                  aria-label="Equipo de soporte de CityWin"
                >
                  <title>Equipo de soporte de CityWin</title>
                </BadgeCheck>
              </div>
              {status && <p className={typing ? 'is-typing' : ''}>{status}</p>}
            </div>
            <button
              type="button"
              className="wa-icon-button"
              aria-label="Minimizar chat"
              onClick={close}
            >
              <ChevronDown size={22} />
            </button>
          </header>
          {loading ? (
            <div className="widget-loading wa-loading">
              <LoaderCircle className="spin" />
              <p>Preparando tu chat…</p>
            </div>
          ) : detail ? (
            <>
              {!connected && (
                <p className="wa-connection">
                  Reconectando… Los mensajes enviados quedan guardados.
                </p>
              )}
              <Messages
                messages={detail.messages}
                name={detail.conversation.name}
                side="visitor"
                typing={typing}
                variant="whatsapp"
                note={`Consulta privada · ${topicLabels[detail.conversation.topic]} · #${detail.conversation.id.slice(0, 6)}`}
              />
              {detail.conversation.status === 'closed' ? (
                <div className="wa-closed">
                  <span className="wa-closed-icon">
                    <CheckCheck size={19} />
                  </span>
                  <p>Este chat se marcó como resuelto.</p>
                  <button
                    className="wa-closed-button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      setError('');
                      try {
                        setDetail(await api('/chat/reopen', post({})));
                      } catch (error) {
                        setError(errorText(error));
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    <RefreshCw size={15} />
                    Volver a conversar
                  </button>
                  {error && (
                    <p className="form-error" role="alert">
                      {error}
                    </p>
                  )}
                </div>
              ) : (
                <Composer
                  variant="whatsapp"
                  onTyping={() =>
                    socketRef.current?.emit('typing', { conversationId: detail.conversation.id })
                  }
                  onSend={async (body, clientId) => {
                    const message = await api<Message>('/chat/messages', post({ body, clientId }));
                    setDetail((current) =>
                      current
                        ? {
                            ...current,
                            messages: current.messages.some((item) => item.id === message.id)
                              ? current.messages
                              : [...current.messages, message],
                          }
                        : current,
                    );
                  }}
                />
              )}
            </>
          ) : (
            <div className="wa-start">
              <div className="wa-start-head">
                <span className="wa-start-avatar">
                  <CityWinMark />
                  <BadgeCheck
                    className="wa-team-badge"
                    size={24}
                    role="img"
                    aria-label="Equipo de soporte de CityWin"
                  >
                    <title>Equipo de soporte de CityWin</title>
                  </BadgeCheck>
                </span>
                <h3>Soporte CityWin</h3>
                <p>Chat privado con nuestro equipo. Para empezar, contanos quién sos.</p>
              </div>
              <form className="wa-start-form" onSubmit={start}>
                <label>
                  Tu nombre
                  <input
                    autoComplete="given-name"
                    placeholder="¿Cómo te llamás?"
                    value={name}
                    minLength={2}
                    maxLength={60}
                    required
                    onChange={(event) => setName(event.target.value)}
                  />
                </label>
                <label>
                  Correo <span>(opcional)</span>
                  <input
                    type="email"
                    autoComplete="email"
                    placeholder="vos@ejemplo.com"
                    value={email}
                    maxLength={200}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </label>
                <label>
                  ¿Sobre qué querés hablar?
                  <select value={topic} onChange={(event) => setTopic(event.target.value as Topic)}>
                    {Object.entries(topicLabels).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                {error && (
                  <p className="form-error" role="alert">
                    {error}
                  </p>
                )}
                <button
                  className="wa-primary"
                  disabled={busy || (!!error && !name)}
                  type="submit"
                  aria-busy={busy}
                >
                  {busy ? (
                    <>
                      <LoaderCircle className="spin" size={18} aria-hidden="true" />
                      <span>Conectando…</span>
                    </>
                  ) : (
                    <>
                      Iniciar conversación
                      <ArrowRight size={18} />
                    </>
                  )}
                </button>
              </form>
              <p className="wa-start-privacy">
                <LockKeyhole size={12} aria-hidden="true" />
                Usamos estos datos para atender tu consulta. No te vamos a pedir contraseñas.
              </p>
              {error && (
                <button
                  className="wa-retry"
                  onClick={() => {
                    setLoading(true);
                    void load();
                  }}
                >
                  Reintentar conexión
                </button>
              )}
            </div>
          )}
        </aside>
      )}
      <button
        type="button"
        className={`chat-launcher wa-launcher ${open ? 'launcher-open' : ''}`}
        ref={launcherRef}
        onClick={() => setOpen(!open)}
        aria-label={
          open
            ? 'Cerrar chat'
            : `Abrir chat de soporte${unread ? `, ${unread} mensajes nuevos` : ''}`
        }
        aria-expanded={open}
      >
        {open ? (
          <X size={23} />
        ) : (
          <>
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
            </svg>
            {unread > 0 && <b className="unread-badge">{unread}</b>}
          </>
        )}
      </button>
    </>
  );
}
