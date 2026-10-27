import { useEffect, useRef, useState, type FormEvent } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  ArrowRight,
  CheckCheck,
  ChevronDown,
  Headphones,
  LoaderCircle,
  LockKeyhole,
  MessageCircle,
  RefreshCw,
  X,
} from 'lucide-react';
import { api, errorText, post } from '../lib/api';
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
  return (
    <>
      {open && (
        <aside
          className="chat-widget"
          aria-label="Chat con soporte CityWin"
          ref={panelRef}
          tabIndex={-1}
          onKeyDown={(event) => {
            if (event.key === 'Escape') close();
          }}
        >
          <header className="widget-header">
            <div className="support-avatar">
              <Headphones size={23} />
              <i className={online ? 'is-online' : ''} />
            </div>
            <div>
              <h2>Soporte CityWin</h2>
              <p>
                <span className={`status-dot ${online ? 'online' : ''}`} />
                {online ? 'Equipo conectado' : 'Dejanos tu consulta'}
              </p>
            </div>
            <button className="icon-button" aria-label="Minimizar chat" onClick={close}>
              <ChevronDown size={22} />
            </button>
          </header>
          {loading ? (
            <div className="widget-loading">
              <LoaderCircle className="spin" />
              <p>Preparando tu espacio…</p>
            </div>
          ) : detail ? (
            <>
              <div className="chat-context">
                <LockKeyhole size={12} />
                <span>{topicLabels[detail.conversation.topic]}</span>
                <span className="context-id">#{detail.conversation.id.slice(0, 6)}</span>
              </div>
              {!connected && (
                <p className="connection-note">
                  Reconectando al chat… Los mensajes enviados quedan guardados.
                </p>
              )}
              <Messages
                messages={detail.messages}
                name={detail.conversation.name}
                side="visitor"
                typing={typing}
              />
              {detail.conversation.status === 'closed' ? (
                <div className="closed-chat">
                  <CheckCheck size={20} />
                  <p>Esta consulta se marcó como resuelta.</p>
                  <button
                    className="button button-outline"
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
            <div className="chat-start">
              <h3>
                Hablemos.
                <br />
                <em>Estamos para vos.</em>
              </h3>
              <p>Contanos cómo te llamás y conectá directamente con nuestro equipo.</p>
              <form onSubmit={start}>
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
                  className="button button-gold"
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
              <p className="chat-privacy">
                <LockKeyhole size={12} />
                Usamos estos datos para atender tu consulta.
                <br />
                No te vamos a pedir contraseñas.
              </p>
              {error && (
                <button
                  className="text-button"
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
          <div className="widget-footer">
            Atención personal <span>por CITYWIN</span>
          </div>
        </aside>
      )}
      <button
        className={`chat-launcher ${open ? 'launcher-open' : ''}`}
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
            <MessageCircle size={23} />
            <span>¿Te ayudamos?</span>
            {unread > 0 && <b className="unread-badge">{unread}</b>}
          </>
        )}
      </button>
    </>
  );
}
