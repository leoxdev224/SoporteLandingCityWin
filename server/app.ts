import express, { type Request, type Response, type NextFunction } from 'express';
import { createServer } from 'node:http';
import { createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { resolve } from 'node:path';
import { Server } from 'socket.io';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { z } from 'zod';
import { createStore, type Session } from './store';
import { topics } from '../shared/types';

export interface Config {
  databasePath: string;
  adminEmail: string;
  adminPasswordHash: string;
  origins: string[];
  secure: boolean;
  production?: boolean;
  trustProxy?: boolean;
}
const cookies = (header = '') =>
  Object.fromEntries(header.split(';').map((item) => item.trim().split('=')));
const nameFor = (role: Session['role']) => (role === 'admin' ? 'cw_admin' : 'cw_visitor');
const startSchema = z.object({
  name: z.string().trim().min(2).max(60),
  email: z.union([z.email().max(200), z.literal('')]).default(''),
  topic: z.enum(topics),
});
const messageSchema = z.object({ body: z.string().trim().min(1).max(2000), clientId: z.uuid() });
const loginSchema = z.object({ email: z.email().max(200), password: z.string().min(1).max(256) });

export function createApplication(config: Config) {
  const app = express();
  const http = createServer(app);
  const store = createStore(
    config.databasePath,
    createHash('sha256').update(config.adminPasswordHash).digest('hex'),
  );
  const io = new Server(http, {
    maxHttpBufferSize: 8192,
    allowRequest: (req, callback) => {
      // Browsers omit Origin on same-origin polling GETs. Fetch Metadata cannot
      // be forged by another website and keeps that fallback usable safely.
      const allowed = req.headers.origin
        ? config.origins.includes(req.headers.origin)
        : req.headers['sec-fetch-site'] === 'same-origin';
      callback(null, allowed);
    },
  });
  const agents = new Set<string>();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: config.production ? undefined : false }));
  app.use(express.json({ limit: '12kb' }));
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(
    '/api',
    rateLimit({
      windowMs: 60_000,
      limit: 180,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: { error: 'Demasiadas solicitudes. Esperá un minuto e intentá de nuevo.' },
    }),
  );
  app.use('/api', (req, res, next) => {
    if (
      !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
      !config.origins.includes(req.headers.origin || '')
    ) {
      res.status(403).json({ error: 'Origen no autorizado.' });
      return;
    }
    next();
  });
  const getSession = (req: Request, role: Session['role']) => {
    const session = store.getSession(cookies(req.headers.cookie)[nameFor(role)]);
    return session?.role === role ? session : undefined;
  };
  const authenticate =
    (role: Session['role']) => (req: Request, res: Response, next: NextFunction) => {
      const session = getSession(req, role);
      if (!session) {
        res.status(401).json({ error: 'Tu sesión venció. Volvé a ingresar.' });
        return;
      }
      res.locals.session = session;
      next();
    };
  function setCookie(res: Response, role: Session['role'], conversationId: string | null = null) {
    const { token, maxAge } = store.createSession(role, conversationId);
    res.cookie(nameFor(role), token, {
      httpOnly: true,
      sameSite: 'strict',
      secure: config.secure,
      maxAge: maxAge * 1000,
      path: '/',
    });
  }
  function notifyConversation(id: string) {
    const conversation = store.getConversation(id);
    io.to('admins').emit('conversation:updated', conversation);
    io.to(`visitor:${id}`).emit('conversation:status', conversation?.status);
  }
  const messageLimit = rateLimit({
    windowMs: 60_000,
    limit: 35,
    message: { error: 'Estás enviando muy rápido. Esperá un momento.' },
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });
  app.get('/api/presence', (_req, res) => {
    res.json({ online: agents.size > 0 });
  });
  app.get('/api/chat', (req, res) => {
    const session = getSession(req, 'visitor');
    res.json(session?.conversationId ? (store.detail(session.conversationId) ?? null) : null);
  });
  app.post(
    '/api/chat',
    rateLimit({
      windowMs: 3600_000,
      limit: 12,
      message: { error: 'Alcanzaste el límite de conversaciones. Intentá más tarde.' },
    }),
    (req, res) => {
      const parsed = startSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Revisá tu nombre, correo y tema de consulta.' });
        return;
      }
      const existing = getSession(req, 'visitor');
      if (existing?.conversationId) {
        res.json(store.detail(existing.conversationId));
        return;
      }
      const { name, email, topic } = parsed.data;
      const conversation = store.createConversation(name, email, topic);
      setCookie(res, 'visitor', conversation.id);
      notifyConversation(conversation.id);
      res.status(201).json({ conversation, messages: [] });
    },
  );
  app.post('/api/chat/messages', authenticate('visitor'), messageLimit, (req, res) => {
    const parsed = messageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Escribí un mensaje de hasta 2000 caracteres.' });
      return;
    }
    const id = (res.locals.session as Session).conversationId!;
    if (store.getConversation(id)?.status !== 'open') {
      res.status(409).json({ error: 'La conversación está cerrada. Podés volver a abrirla.' });
      return;
    }
    const { message, fresh } = store.addMessage(
      id,
      'visitor',
      parsed.data.body,
      parsed.data.clientId,
    );
    if (fresh) {
      io.to('admins').to(`visitor:${id}`).emit('message:new', message);
      notifyConversation(id);
    }
    res.status(fresh ? 201 : 200).json(message);
  });
  app.post('/api/chat/reopen', authenticate('visitor'), (req, res) => {
    const id = (res.locals.session as Session).conversationId!;
    store.setStatus(id, 'open');
    notifyConversation(id);
    res.json(store.detail(id));
  });
  app.post(
    '/api/admin/login',
    rateLimit({
      windowMs: 15 * 60_000,
      limit: 10,
      skipSuccessfulRequests: true,
      message: { error: 'Demasiados intentos. Volvé a intentar en 15 minutos.' },
    }),
    async (req, res, next) => {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Ingresá un correo y una contraseña válidos.' });
        return;
      }
      const [salt, hash] = config.adminPasswordHash.split(':');
      if (!salt || !hash || !/^[a-f0-9]{128}$/.test(hash)) {
        res.status(503).json({
          error: 'Falta configurar el acceso al panel. Ejecutá npm run setup en el servidor.',
        });
        return;
      }
      scrypt(parsed.data.password, salt, 64, (error, derived) => {
        if (error) {
          next(error);
          return;
        }
        if (
          parsed.data.email.toLowerCase() !== config.adminEmail.toLowerCase() ||
          !timingSafeEqual(Buffer.from(hash, 'hex'), derived)
        ) {
          res.status(401).json({ error: 'El correo o la contraseña son incorrectos.' });
          return;
        }
        const oldToken = cookies(req.headers.cookie).cw_admin;
        if (oldToken) {
          store.deleteSession(oldToken);
          for (const socket of io.sockets.sockets.values())
            if (socket.data.token === oldToken && socket.data.role === 'admin')
              socket.disconnect(true);
        }
        setCookie(res, 'admin');
        res.json({ email: config.adminEmail });
      });
    },
  );
  app.get('/api/admin/me', authenticate('admin'), (_req, res) => {
    res.json({ email: config.adminEmail });
  });
  app.post('/api/admin/logout', authenticate('admin'), (req, res) => {
    const token = cookies(req.headers.cookie).cw_admin;
    store.deleteSession(token);
    for (const socket of io.sockets.sockets.values())
      if (socket.data.token === token && socket.data.role === 'admin') socket.disconnect(true);
    res.clearCookie('cw_admin', {
      httpOnly: true,
      sameSite: 'strict',
      secure: config.secure,
      path: '/',
    });
    res.json({ ok: true });
  });
  app.get('/api/admin/conversations', authenticate('admin'), (_req, res) => {
    res.json(store.list());
  });
  app.get('/api/admin/conversations/:id', authenticate('admin'), (req, res) => {
    const detail = store.detail(String(req.params.id));
    if (!detail) {
      res.status(404).json({ error: 'No encontramos esta conversación.' });
      return;
    }
    res.json(detail);
  });
  app.post('/api/admin/conversations/:id/read', authenticate('admin'), (req, res) => {
    if (!store.getConversation(String(req.params.id))) {
      res.status(404).json({ error: 'Conversación inexistente.' });
      return;
    }
    store.markRead(String(req.params.id));
    notifyConversation(String(req.params.id));
    res.json({ ok: true });
  });
  app.patch('/api/admin/conversations/:id', authenticate('admin'), (req, res) => {
    const parsed = z.object({ status: z.enum(['open', 'closed']) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Estado inválido.' });
      return;
    }
    const conversation = store.setStatus(String(req.params.id), parsed.data.status);
    if (!conversation) {
      res.status(404).json({ error: 'Conversación inexistente.' });
      return;
    }
    notifyConversation(conversation.id);
    res.json(conversation);
  });
  app.post(
    '/api/admin/conversations/:id/messages',
    authenticate('admin'),
    messageLimit,
    (req, res) => {
      const parsed = messageSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Escribí un mensaje de hasta 2000 caracteres.' });
        return;
      }
      const conversation = store.getConversation(String(req.params.id));
      if (!conversation) {
        res.status(404).json({ error: 'Conversación inexistente.' });
        return;
      }
      if (conversation.status === 'closed') {
        res.status(409).json({ error: 'Reabrí la conversación antes de responder.' });
        return;
      }
      const { message, fresh } = store.addMessage(
        conversation.id,
        'agent',
        parsed.data.body,
        parsed.data.clientId,
      );
      if (fresh) {
        io.to('admins').to(`visitor:${conversation.id}`).emit('message:new', message);
        notifyConversation(conversation.id);
      }
      res.status(fresh ? 201 : 200).json(message);
    },
  );

  io.use((socket, next) => {
    const role = socket.handshake.auth.role === 'admin' ? 'admin' : 'visitor';
    const token = cookies(socket.request.headers.cookie)[nameFor(role)];
    const session = store.getSession(token);
    if (!session || session.role !== role) {
      next(new Error('Sesión inválida.'));
      return;
    }
    socket.data = { ...session, token };
    next();
  });
  io.on('connection', (socket) => {
    const { role, conversationId, token, expiresAt } = socket.data as Session & { token: string };
    // Node timers are limited to a signed 32-bit delay; visitor sessions last 30 days.
    let timer: ReturnType<typeof setTimeout>;
    function scheduleExpiry() {
      const remaining = expiresAt - Date.now();
      if (remaining <= 0) {
        socket.disconnect(true);
        return;
      }
      timer = setTimeout(scheduleExpiry, Math.min(remaining, 24 * 3600_000));
      timer.unref();
    }
    scheduleExpiry();
    socket.join(role === 'admin' ? 'admins' : `visitor:${conversationId}`);
    if (role === 'admin') {
      agents.add(socket.id);
      io.emit('presence', { online: true });
    }
    socket.emit('presence', { online: agents.size > 0 });
    let lastTyping = 0;
    socket.on('typing', (payload: unknown) => {
      if (!store.getSession(token)) {
        socket.disconnect(true);
        return;
      }
      if (Date.now() - lastTyping < 700) return;
      const parsed = z.object({ conversationId: z.uuid() }).safeParse(payload);
      if (!parsed.success) return;
      const id = parsed.data.conversationId;
      if (role === 'visitor' && id !== conversationId) return;
      if (store.getConversation(id)?.status !== 'open') return;
      lastTyping = Date.now();
      socket
        .to(role === 'admin' ? `visitor:${id}` : 'admins')
        .emit('typing', { conversationId: id, sender: role === 'admin' ? 'agent' : 'visitor' });
    });
    socket.on('disconnect', () => {
      clearTimeout(timer);
      if (role === 'admin') {
        agents.delete(socket.id);
        io.emit('presence', { online: agents.size > 0 });
      }
    });
  });
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Ruta inexistente.' });
  });
  if (config.production) {
    app.use(express.static(resolve('dist')));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(resolve('dist/index.html'));
    });
  }
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof SyntaxError) {
      res.status(400).json({ error: 'Solicitud inválida.' });
      return;
    }
    if ((error as { type?: string }).type === 'entity.too.large') {
      res.status(413).json({ error: 'El mensaje es demasiado largo.' });
      return;
    }
    console.error(
      'Error del servidor:',
      error instanceof Error ? error.message : 'Error desconocido',
    );
    res.status(500).json({ error: 'No pudimos completar la solicitud. Intentá nuevamente.' });
  });
  return { app, http, io, store };
}
