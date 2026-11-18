import { Fragment, useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, CheckCheck, LoaderCircle, LockKeyhole, Send } from 'lucide-react';
import type { Message } from '../../shared/types';
import { CityWinMark } from './Brand';

export const time = (value: string) =>
  new Date(value).toLocaleTimeString('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

const dayKey = (value: string | Date) => {
  const date = typeof value === 'string' ? new Date(value) : value;
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
};

const dayLabel = (value: string) => {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (dayKey(date) === dayKey(today)) return 'HOY';
  if (dayKey(date) === dayKey(yesterday)) return 'AYER';
  return date.toLocaleDateString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

const firstName = (name: string) => name.trim().split(' ')[0] || name;

export function Messages({
  messages,
  side,
  name,
  typing,
  variant = 'default',
  note,
}: {
  messages: Message[];
  side: 'visitor' | 'agent';
  name: string;
  typing: boolean;
  variant?: 'default' | 'whatsapp';
  note?: string;
}) {
  if (variant === 'whatsapp')
    return (
      <WhatsAppMessages messages={messages} side={side} name={name} typing={typing} note={note} />
    );
  return <DefaultMessages messages={messages} side={side} name={name} typing={typing} />;
}

function DefaultMessages({
  messages,
  side,
  name,
  typing,
}: {
  messages: Message[];
  side: 'visitor' | 'agent';
  name: string;
  typing: boolean;
}) {
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length, typing]);
  return (
    <div
      className="messages"
      role="log"
      aria-live="polite"
      aria-label="Mensajes de la conversación"
    >
      <div className="conversation-day">
        {messages.length
          ? new Date(messages[0].createdAt).toLocaleDateString('es-AR', {
              day: 'numeric',
              month: 'long',
            })
          : 'Tu conversación empieza acá'}
      </div>
      <div className="system-note">
        <LockKeyhole size={12} /> Este chat es privado entre vos y soporte.
      </div>
      {messages.length === 0 && (
        <div className="chat-welcome">
          <span className="mini-brand citywin-mini">
            <CityWinMark />
          </span>
          <p>
            {side === 'visitor' ? `Hola, ${name.split(' ')[0]}.` : `Nueva consulta de ${name}.`}
          </p>
          <span>
            {side === 'visitor'
              ? 'Contanos en qué podemos ayudarte. Tu mensaje quedará guardado para el equipo.'
              : 'Los mensajes de esta conversación aparecerán acá.'}
          </span>
        </div>
      )}
      {messages.map((message) => (
        <div key={message.id} className={`message-row ${message.sender === side ? 'own' : ''}`}>
          <div className="message-bubble">
            <span className="message-author">
              {message.sender === 'agent' ? 'Equipo CityWin' : name}
            </span>
            <p>{message.body}</p>
            <span className="message-time">
              {time(message.createdAt)}{' '}
              {message.sender === side && <Check size={12} aria-label="Guardado" />}
            </span>
          </div>
        </div>
      ))}
      {typing && (
        <div className="typing">
          <i />
          <i />
          <i />
          <span>
            {side === 'visitor'
              ? 'Soporte está escribiendo'
              : `${name.split(' ')[0]} está escribiendo`}
          </span>
        </div>
      )}
      <div ref={bottom} />
    </div>
  );
}

function WhatsAppMessages({
  messages,
  side,
  name,
  typing,
  note,
}: {
  messages: Message[];
  side: 'visitor' | 'agent';
  name: string;
  typing: boolean;
  note?: string;
}) {
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length, typing]);
  const contact = firstName(name);
  return (
    <div
      className="messages wa-messages"
      role="log"
      aria-live="polite"
      aria-label="Mensajes de la conversación"
    >
      <div className="wa-system">
        <LockKeyhole size={13} aria-hidden="true" />
        <span>{note ?? 'Chat privado con el equipo de CityWin'}</span>
      </div>
      {messages.length === 0 ? (
        <div className="wa-empty">
          <span className="wa-empty-avatar">
            <CityWinMark />
          </span>
          <p>Hola, {contact}</p>
          <span>
            {side === 'visitor'
              ? 'Escribinos y te respondemos por acá. Tu consulta queda guardada para el equipo.'
              : 'Los mensajes de esta conversación aparecerán acá.'}
          </span>
        </div>
      ) : (
        messages.map((message, index) => {
          const previous = messages[index - 1];
          const next = messages[index + 1];
          const own = message.sender === side;
          const groupFirst = !previous || previous.sender !== message.sender;
          const groupLast = !next || next.sender !== message.sender;
          const showDay = !previous || dayKey(previous.createdAt) !== dayKey(message.createdAt);
          return (
            <Fragment key={message.id}>
              {showDay && <div className="wa-day">{dayLabel(message.createdAt)}</div>}
              <div
                className={`wa-row ${own ? 'out' : 'in'} ${groupFirst ? 'wa-first' : ''} ${groupLast ? 'wa-last' : ''}`}
              >
                <div className="wa-bubble">
                  {!own && groupFirst && (
                    <span className="wa-author">
                      {message.sender === 'agent' ? 'Equipo CityWin' : contact}
                    </span>
                  )}
                  <p>{message.body}</p>
                  <span className="wa-meta">
                    <span>{time(message.createdAt)}</span>
                    {own && <CheckCheck size={15} className="wa-ticks" aria-label="Enviado" />}
                  </span>
                </div>
              </div>
            </Fragment>
          );
        })
      )}
      {typing && (
        <div className="wa-row in wa-last">
          <div
            className="wa-bubble wa-typing-bubble"
            aria-label={
              side === 'visitor' ? 'Soporte está escribiendo' : `${contact} está escribiendo`
            }
          >
            <i />
            <i />
            <i />
          </div>
        </div>
      )}
      <div ref={bottom} />
    </div>
  );
}

export function Composer({
  onSend,
  onTyping,
  disabled,
  placeholder,
  variant = 'default',
}: {
  onSend: (body: string, clientId: string) => Promise<void>;
  onTyping: () => void;
  disabled?: boolean;
  placeholder?: string;
  variant?: 'default' | 'whatsapp';
}) {
  const whatsapp = variant === 'whatsapp';
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef({ body: '', id: '' });
  async function send() {
    const body = text.trim();
    if (!body || sending || disabled) return;
    if (pending.current.body !== body) pending.current = { body, id: crypto.randomUUID() };
    setSending(true);
    setError('');
    try {
      await onSend(body, pending.current.id);
      setText('');
      pending.current = { body: '', id: '' };
    } catch (error) {
      setError(error instanceof Error ? error.message : 'No se pudo enviar. Intentá nuevamente.');
    } finally {
      setSending(false);
    }
  }
  return (
    <div className={`composer-wrap ${whatsapp ? 'wa-composer-wrap' : ''}`}>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <form
        className={`composer ${whatsapp ? 'wa-composer' : ''}`}
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <textarea
          aria-label="Tu mensaje"
          placeholder={placeholder ?? (whatsapp ? 'Escribí un mensaje' : 'Escribí tu mensaje…')}
          rows={1}
          maxLength={2000}
          value={text}
          disabled={disabled || sending}
          onChange={(event) => {
            setText(event.target.value);
            onTyping();
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              void send();
            }
          }}
        />
        <button
          type="submit"
          className={`send-button ${whatsapp ? 'wa-send' : ''}`}
          disabled={!text.trim() || sending || disabled}
          aria-label="Enviar mensaje"
        >
          {sending ? (
            <LoaderCircle className="spin" size={19} />
          ) : whatsapp ? (
            <Send size={19} />
          ) : (
            <ArrowUp size={21} />
          )}
        </button>
      </form>
      <div className={`composer-hint ${whatsapp ? 'wa-composer-hint' : ''}`}>
        {text.length > 1800
          ? `${text.length} / 2000 caracteres`
          : 'No compartas contraseñas ni datos de tu tarjeta.'}
      </div>
    </div>
  );
}
