import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, LoaderCircle, LockKeyhole } from 'lucide-react';
import type { Message } from '../../shared/types';
import { CityWinMark } from './Brand';

export const time = (value: string) =>
  new Date(value).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
export function Messages({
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

export function Composer({
  onSend,
  onTyping,
  disabled,
  placeholder = 'Escribí tu mensaje…',
}: {
  onSend: (body: string, clientId: string) => Promise<void>;
  onTyping: () => void;
  disabled?: boolean;
  placeholder?: string;
}) {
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
    <div className="composer-wrap">
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <form
        className="composer"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <textarea
          aria-label="Tu mensaje"
          placeholder={placeholder}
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
          className="send-button"
          disabled={!text.trim() || sending || disabled}
          aria-label="Enviar mensaje"
        >
          {sending ? <LoaderCircle className="spin" size={19} /> : <ArrowUp size={21} />}
        </button>
      </form>
      <div className="composer-hint">
        {text.length > 1800
          ? `${text.length} / 2000 caracteres`
          : 'No compartas contraseñas ni datos de tu tarjeta.'}
      </div>
    </div>
  );
}
