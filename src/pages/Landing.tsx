import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  CircleHelp,
  CircleDot,
  Dices,
  Headphones,
  LockKeyhole,
  Menu,
  MessageCircle,
  ShieldCheck,
  Trophy,
  UserRound,
  Wallet,
  X,
  Zap,
  ArrowDownToLine,
  Crown,
} from 'lucide-react';
import { Brand } from '../components/Brand';
import { ChatWidget } from '../components/ChatWidget';
import { api } from '../lib/api';
import type { Topic } from '../../shared/types';

const platformUrl = 'https://citywin.online/';
const categories = [
  {
    Icon: Dices,
    title: 'Slots',
    subtitle: 'Encontrá tu próximo favorito',
  },
  {
    Icon: CircleDot,
    title: 'Casino en vivo',
    subtitle: 'La emoción, en tiempo real',
  },
  {
    Icon: Trophy,
    title: 'Deportes',
    subtitle: 'Otra forma de vivir el partido',
  },
  {
    Icon: Zap,
    title: 'Juegos rápidos',
    subtitle: 'Descubrí otras experiencias',
  },
];
const helpTopics: { Icon: typeof UserRound; title: string; description: string; topic: Topic }[] = [
  {
    Icon: UserRound,
    title: 'Mi cuenta',
    description:
      'Consultas para registrarte, ingresar o recuperar el acceso a tu cuenta de CityWin.',
    topic: 'account',
  },
  {
    Icon: Wallet,
    title: 'Cargas de saldo',
    description: 'Orientación sobre cómo cargar y consultas sobre el estado de una carga.',
    topic: 'deposits',
  },
  {
    Icon: ArrowDownToLine,
    title: 'Retiros',
    description:
      'Dudas sobre una solicitud de retiro o los pasos para gestionarla en la plataforma.',
    topic: 'withdrawals',
  },
  {
    Icon: CircleHelp,
    title: 'Juegos y consultas',
    description: '¿Un juego, una promoción o algo que no encontrás? Contanos y te orientamos.',
    topic: 'games',
  },
];
const faqs = [
  [
    '¿Cómo empiezo en CityWin?',
    'Podés conocer la plataforma desde “Ir a CityWin”. Si necesitás orientación para registrarte o ingresar, abrí nuestro chat y elegí “Mi cuenta y acceso”.',
  ],
  [
    '¿Puedo consultar por una carga o un retiro?',
    'Sí. Elegí “Cargas de saldo” o “Retiros” en el chat y contanos qué necesitás. Si ya hiciste una operación, indicá su fecha y referencia. No compartas contraseñas, códigos de verificación ni datos completos de tarjetas.',
  ],
  [
    '¿Dónde veo los juegos y las promociones?',
    'Los juegos disponibles y las condiciones vigentes de las promociones se consultan en citywin.online. Si tenés una duda sobre lo que ves en la plataforma, podés escribirnos desde esta landing.',
  ],
  [
    '¿Necesito mi contraseña de CityWin para hablar?',
    'No. Para iniciar este chat solo necesitamos tu nombre y el tema de la consulta. El correo es opcional. Nunca te vamos a pedir tu contraseña ni tus códigos de verificación.',
  ],
  [
    '¿Qué pasa si el equipo no está conectado?',
    'Dejanos tu mensaje: queda guardado para que el equipo lo vea cuando se conecte. Podés volver desde el mismo navegador para continuar la conversación y ver las respuestas.',
  ],
];

export function Landing() {
  const [chatOpen, setChatOpen] = useState(false);
  const [chatTopic, setChatTopic] = useState<Topic>('general');
  const [online, setOnline] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const privacy = useRef<HTMLDialogElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    document.title = 'CityWin — Tu experiencia, bien acompañada';
    const check = () => {
      void api<{ online: boolean }>('/presence')
        .then((data) => setOnline(data.online))
        .catch(() => setOnline(false));
    };
    check();
    const interval = setInterval(check, 15000);
    return () => clearInterval(interval);
  }, []);
  const openChat = () => setChatOpen(true);
  function openTopic(topic: Topic) {
    setChatTopic(topic);
    setChatOpen(true);
  }
  return (
    <div className="landing citywin-landing">
      <a className="skip-link" href="#contenido">
        Ir al contenido
      </a>
      <div className="announcement">
        <span className="announcement-brand">CITYWIN</span>
        <span className="announcement-divider" />
        <span>La experiencia empieza con confianza.</span>
        <span className="announcement-age">+18 · Jugá con responsabilidad</span>
      </div>
      <header
        className="site-header shell"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && menuOpen) {
            setMenuOpen(false);
            menuButton.current?.focus();
          }
        }}
      >
        <Brand />
        <nav
          id="site-navigation"
          className={menuOpen ? 'nav-open' : ''}
          aria-label="Navegación principal"
        >
          <a href="#experiencia" onClick={() => setMenuOpen(false)}>
            La experiencia
          </a>
          <a href="#ayuda" onClick={() => setMenuOpen(false)}>
            Te ayudamos
          </a>
          <a href="#preguntas" onClick={() => setMenuOpen(false)}>
            Preguntas frecuentes
          </a>
        </nav>
        <a className="header-contact" href={platformUrl} target="_blank" rel="noopener noreferrer">
          Ir a CityWin
          <ArrowUpRight size={16} />
        </a>
        <button
          className="mobile-menu icon-button"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
          aria-expanded={menuOpen}
          aria-controls="site-navigation"
          ref={menuButton}
        >
          {menuOpen ? <X /> : <Menu />}
        </button>
      </header>
      <main id="contenido">
        <section className="hero cw-hero shell" aria-labelledby="hero-title">
          <div className="hero-copy">
            <h1 id="hero-title">
              TU EXPERIENCIA
              <br />
              <em>CITYWIN,</em>
              <br />
              BIEN ACOMPAÑADA<span className="hero-period">.</span>
            </h1>
            <p className="hero-description">
              Tu cuenta. Tus cargas. Tus retiros.
              <br />
              Un equipo para ayudarte con tus consultas y acompañarte en cada paso dentro de
              CityWin.
            </p>
            <div className="hero-actions">
              <button className="button button-gold" onClick={openChat}>
                <MessageCircle size={19} />
                Hablar con soporte
                <ArrowUpRight size={19} />
              </button>
              <a className="how-link" href={platformUrl} target="_blank" rel="noopener noreferrer">
                Ir a la plataforma
                <ArrowUpRight size={16} />
              </a>
            </div>
            <div className="hero-assurance">
              <span>
                <ShieldCheck size={15} />
                Chat privado
              </span>
              <i />
              <span>
                <Headphones size={15} />
                Atención personal
              </span>
              <i />
              <span>
                <Check size={15} />
                Sin compartir tu clave
              </span>
            </div>
          </div>
          <div className="cw-hero-art">
            <div className="cw-portrait-frame">
              <img
                src="/brand/citywin-support.jpg"
                alt="Imagen de marca de City Win, con su identidad en negro y dorado"
                width="1080"
                height="1080"
                fetchPriority="high"
              />
              <div className="cw-photo-caption">
                <strong>Nosotros te acompañamos.</strong>
              </div>
            </div>
            <button className="cw-contact-card" onClick={openChat}>
              <span className="cw-contact-icon">
                <Headphones size={23} />
              </span>
              <span>
                <strong>¿Una duda? Hablemos.</strong>
                <small>
                  <span className={`status-dot ${online ? 'online' : ''}`} />
                  {online ? 'Equipo de soporte conectado' : 'Dejanos tu consulta en el chat'}
                </small>
              </span>
              <ArrowUpRight size={20} />
            </button>
          </div>
        </section>
        <div className="cw-trust-strip">
          <div className="shell">
            <span>
              <Crown size={18} />
              LA EXPERIENCIA ES TUYA.
            </span>
            <span>
              <MessageCircle size={17} />
              EL ACOMPAÑAMIENTO ES NUESTRO.
            </span>
            <a href="#ayuda">
              Encontrá tu respuesta
              <ArrowRight size={16} />
            </a>
          </div>
        </div>
        <section className="cw-experience shell section-space" id="experiencia">
          <div className="section-heading">
            <div>
              <h2>
                TODO EL UNIVERSO <em>CITYWIN.</em>
              </h2>
            </div>
            <a className="text-button" href={platformUrl} target="_blank" rel="noopener noreferrer">
              Conocer la plataforma
              <ArrowUpRight size={17} />
            </a>
          </div>
          <div className="cw-category-grid">
            {categories.map(({ Icon, title, subtitle }) => (
              <a
                key={title}
                className="cw-category"
                href={platformUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span className="cw-category-symbol" aria-hidden="true">
                  <Icon size={88} strokeWidth={1} />
                </span>
                <span className="cw-category-bottom">
                  <strong>{title}</strong>
                  <small>{subtitle}</small>
                  <span>
                    Explorar en CityWin
                    <ArrowUpRight size={15} />
                  </span>
                </span>
              </a>
            ))}
          </div>
          <p className="cw-category-note">
            <ArrowUpRight size={12} />
            Los juegos y su disponibilidad se consultan en citywin.online.
          </p>
        </section>
        <section className="cw-help-wrap" id="ayuda">
          <div className="help-section shell section-space">
            <div className="section-heading">
              <div>
                <h2>
                  VOS PREGUNTÁS.
                  <br />
                  <em>NOSOTROS TE ACOMPAÑAMOS.</em>
                </h2>
              </div>
              <p>
                Elegí el tema de tu consulta.
                <br />
                La conversación empieza acá.
              </p>
            </div>
            <div className="help-grid">
              {helpTopics.map(({ Icon, title, description, topic }) => (
                <button
                  className="help-card"
                  key={topic}
                  aria-label={`Consultar sobre ${title.toLocaleLowerCase('es')}`}
                  aria-describedby={`help-${topic}`}
                  onClick={() => openTopic(topic)}
                >
                  <span className="help-icon">
                    <Icon size={24} strokeWidth={1.5} />
                  </span>
                  <div className="help-card-copy">
                    <h3>{title}</h3>
                    <p id={`help-${topic}`}>{description}</p>
                  </div>
                  <span className="card-link">
                    <span>Consultar con soporte</span>
                    <ArrowUpRight size={17} />
                  </span>
                </button>
              ))}
            </div>
            <div className="cw-support-note">
              <ShieldCheck size={19} />
              <p>
                Tu seguridad también es parte de la experiencia.
                <span>Nunca compartas tu contraseña ni tus códigos de verificación por chat.</span>
              </p>
              <LockKeyhole size={20} />
            </div>
          </div>
        </section>
        <section className="how-section section-space" id="como-funciona">
          <div className="shell how-inner">
            <div className="how-intro">
              <h2>
                MENOS VUELTAS.
                <br />
                <em>MÁS CERCA.</em>
              </h2>
              <p>
                Un canal de atención dentro de esta página.
                <br />
                Para que sepas por dónde seguir.
              </p>
              <button className="text-button gold" onClick={openChat}>
                Abrir mi conversación
                <ArrowRight size={18} />
              </button>
            </div>
            <div className="steps">
              {[
                [
                  'Elegí qué necesitás',
                  'Tu cuenta, una carga, un retiro o una consulta sobre la plataforma. Elegí el tema desde el chat.',
                ],
                [
                  'Contanos tu consulta',
                  'Ingresá tu nombre y escribinos. No necesitás compartir tu contraseña para recibir orientación.',
                ],
                [
                  'Continuá con el equipo',
                  'Leemos tu consulta y respondemos en este mismo chat. Volvé desde el mismo navegador para recuperar tu historial.',
                ],
              ].map(([title, description], index) => (
                <div className="step" key={title}>
                  <span className="step-number">0{index + 1}</span>
                  <div>
                    <h3>{title}</h3>
                    <p>{description}</p>
                  </div>
                  {index < 2 && <span className="step-connector" />}
                </div>
              ))}
            </div>
          </div>
        </section>
        <section className="faq-section shell section-space" id="preguntas">
          <div className="faq-intro">
            <h2>
              TUS DUDAS,
              <br />
              <em>MÁS CLARAS.</em>
            </h2>
            <p>
              Lo que necesitás saber sobre
              <br />
              el acceso, la plataforma y el soporte.
            </p>
            <button className="text-button" onClick={openChat}>
              Tengo otra consulta
              <ArrowUpRight size={17} />
            </button>
          </div>
          <div className="faq-list">
            {faqs.map(([question, answer]) => (
              <details key={question}>
                <summary>
                  <span>{question}</span>
                  <ChevronDown size={18} />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="final-cta shell">
          <span className="cta-icon">
            <Headphones size={32} strokeWidth={1.3} />
          </span>
          <div>
            <h2>
              LA CONFIANZA EMPIEZA
              <br />
              <em>CON UNA CONVERSACIÓN.</em>
            </h2>
          </div>
          <button className="button button-gold" onClick={openChat}>
            Hablemos
            <ArrowUpRight size={19} />
          </button>
        </section>
      </main>
      <footer className="site-footer shell">
        <div className="footer-top">
          <Brand />
          <p>
            Tu experiencia en CityWin.
            <br />
            Nuestro compromiso de escucharte.
          </p>
          <a href={platformUrl} target="_blank" rel="noopener noreferrer" className="back-top">
            citywin.online
            <ArrowUpRight size={15} />
          </a>
        </div>
        <div className="cw-responsible">
          <span>18+</span>
          <p>
            Exclusivo para mayores de 18 años. Jugá con responsabilidad.
            <small>El juego es entretenimiento. Establecé tus límites de tiempo y dinero.</small>
          </p>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} CityWin. Todos los derechos reservados.</span>
          <div>
            <button onClick={() => privacy.current?.showModal()}>Privacidad del chat</button>
            <a href="/admin">
              Acceso del equipo
              <ArrowUpRight size={12} />
            </a>
          </div>
        </div>
      </footer>
      <ChatWidget open={chatOpen} setOpen={setChatOpen} online={online} initialTopic={chatTopic} />
      <dialog
        ref={privacy}
        className="privacy-dialog"
        onClick={(event) => {
          if (event.target === event.currentTarget) privacy.current?.close();
        }}
      >
        <button
          className="icon-button dialog-close"
          aria-label="Cerrar privacidad"
          onClick={() => privacy.current?.close()}
        >
          <X />
        </button>
        <LockKeyhole className="gold" size={30} />
        <h2>
          Tu conversación,
          <br />
          <em>en confianza.</em>
        </h2>
        <p>
          Guardamos el nombre que nos indicás, el tema, los mensajes y, si elegís dejarlo, tu
          correo. El equipo autorizado puede acceder a esa información para atenderte.
        </p>
        <p>
          Una cookie de sesión privada permite recuperar tu conversación desde este navegador
          durante 30 días. Si borrás las cookies o cambiás de navegador, no vas a poder recuperar el
          chat desde aquí. El historial permanece en el servidor hasta que su responsable lo
          elimine.
        </p>
        <p>
          Este chat tiene su propia sesión. No solicita ni valida tu contraseña de CityWin. Los
          enlaces a citywin.online abren la plataforma en otra pestaña, con sus propias condiciones
          y política de privacidad.
        </p>
        <p>
          No compartas contraseñas, códigos de verificación ni datos completos de tarjetas. Esta
          landing no incluye herramientas de publicidad o analítica.
        </p>
        <button className="button button-gold" onClick={() => privacy.current?.close()}>
          Entendido
          <Check size={17} />
        </button>
      </dialog>
    </div>
  );
}
