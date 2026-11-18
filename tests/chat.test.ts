import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scryptSync } from 'node:crypto';
import { io as clientIo, type Socket } from 'socket.io-client';
import { createApplication } from '../server/app';
import type { ConversationDetail, Message } from '../shared/types';

const origin = 'http://localhost:5173';
const password = 'test-only-password-42';
const salt = 'integration-test-salt';
const hash = `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
const waitEvent = <T>(socket: Socket, name: string) =>
  new Promise<T>((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.off(name, handler);
      reject(new Error(`Timeout: ${name}`));
    }, 4000);
    const handler = (data: T) => {
      clearTimeout(timeout);
      resolve(data);
    };
    socket.once(name, handler);
  });

test('Flujo de soporte: autenticación, privacidad, mensajes y reconexión', async (t) => {
  const server = createApplication({
    databasePath: ':memory:',
    adminEmail: 'team@example.com',
    adminPasswordHash: hash,
    origins: [origin],
    secure: false,
  });
  await new Promise<void>((resolve) => server.http.listen(0, '127.0.0.1', resolve));
  const address = server.http.address();
  assert(address && typeof address !== 'string');
  const base = `http://127.0.0.1:${address.port}`;
  const sockets: Socket[] = [];
  const request = (
    path: string,
    method = 'GET',
    body?: unknown,
    cookie?: string,
    requestOrigin = origin,
  ) =>
    fetch(`${base}/api${path}`, {
      method,
      headers: {
        Origin: requestOrigin,
        'Content-Type': 'application/json',
        ...(cookie ? { Cookie: cookie } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  const socketFor = (cookie: string, role: 'admin' | 'visitor') => {
    const socket = clientIo(base, {
      auth: { role },
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      extraHeaders: { Origin: origin, Cookie: cookie },
    });
    sockets.push(socket);
    return socket;
  };
  let adminCookie = '';
  let visitorCookie = '';
  let detail: ConversationDetail;
  let adminSocket: Socket;
  let visitorSocket: Socket;
  try {
    await t.test('El panel exige credenciales y rechaza peticiones de otros sitios', async () => {
      assert.equal((await request('/admin/conversations')).status, 401);
      assert.equal(
        (
          await request('/admin/login', 'POST', {
            email: 'team@example.com',
            password: 'incorrect',
          })
        ).status,
        401,
      );
      assert.equal(
        (
          await request(
            '/admin/login',
            'POST',
            { email: 'team@example.com', password },
            undefined,
            'https://attacker.example',
          )
        ).status,
        403,
      );
      const response = await request('/admin/login', 'POST', {
        email: 'team@example.com',
        password,
      });
      assert.equal(response.status, 200);
      const cookie = response.headers.get('set-cookie')!;
      assert.match(cookie, /HttpOnly/);
      assert.match(cookie, /SameSite=Strict/);
      adminCookie = cookie.split(';')[0];
      adminSocket = socketFor(adminCookie, 'admin');
      await waitEvent(adminSocket, 'connect');
      assert.equal((await (await request('/presence')).json()).online, true);
    });
    await t.test('Las consultas de CityWin conservan su tema en el historial', async () => {
      for (const topic of ['deposits', 'withdrawals', 'games', 'promotions', 'payments']) {
        const response = await request('/chat', 'POST', {
          name: 'Prueba CityWin',
          email: '',
          topic,
        });
        assert.equal(response.status, 201);
        const cookie = response.headers.get('set-cookie')!.split(';')[0];
        const saved = (await (
          await request('/chat', 'GET', undefined, cookie)
        ).json()) as ConversationDetail;
        assert.equal(saved.conversation.topic, topic);
      }
      assert.equal(
        (await request('/chat', 'POST', { name: 'Prueba', topic: 'invalid' })).status,
        400,
      );
    });
    await t.test('El visitante crea un chat y recibe solo su sesión', async () => {
      const response = await request('/chat', 'POST', {
        name: 'María',
        email: '',
        topic: 'account',
      });
      assert.equal(response.status, 201);
      visitorCookie = response.headers.get('set-cookie')!.split(';')[0];
      detail = (await response.json()) as ConversationDetail;
      assert.equal(detail.conversation.name, 'María');
      assert.equal(
        (await request('/admin/conversations', 'GET', undefined, visitorCookie)).status,
        401,
      );
      assert.equal(await (await request('/chat')).json(), null);
      visitorSocket = socketFor(visitorCookie, 'visitor');
      await waitEvent(visitorSocket, 'connect');
      const attackerSocket = socketFor(visitorCookie, 'admin');
      const error = await waitEvent<Error>(attackerSocket, 'connect_error');
      assert.match(error.message, /Sesión inválida/);
    });
    await t.test(
      'El fallback polling funciona sin Origin solo con contexto del mismo sitio',
      async () => {
        const polling = clientIo(base, {
          auth: { role: 'visitor' },
          transports: ['polling'],
          forceNew: true,
          reconnection: false,
          extraHeaders: { Cookie: visitorCookie, 'Sec-Fetch-Site': 'same-origin' },
        });
        sockets.push(polling);
        await waitEvent(polling, 'connect');
        polling.disconnect();
        const crossOrigin = clientIo(base, {
          auth: { role: 'visitor' },
          transports: ['websocket'],
          forceNew: true,
          reconnection: false,
          extraHeaders: { Cookie: visitorCookie, Origin: 'https://attacker.example' },
        });
        sockets.push(crossOrigin);
        assert(await waitEvent(crossOrigin, 'connect_error'));
      },
    );
    await t.test('Los mensajes llegan en vivo y los reintentos no se duplican', async () => {
      const payload = { body: 'Necesito ayuda para ingresar', clientId: crypto.randomUUID() };
      const adminReceived = waitEvent<Message>(adminSocket!, 'message:new');
      const sent = await request('/chat/messages', 'POST', payload, visitorCookie);
      assert.equal(sent.status, 201);
      assert.equal((await adminReceived).body, payload.body);
      assert.equal((await request('/chat/messages', 'POST', payload, visitorCookie)).status, 200);
      const history = (await (
        await request('/chat', 'GET', undefined, visitorCookie)
      ).json()) as ConversationDetail;
      assert.equal(history.messages.length, 1);
      assert.equal(
        (
          await request(
            '/chat/messages',
            'POST',
            { body: 'x'.repeat(2001), clientId: crypto.randomUUID() },
            visitorCookie,
          )
        ).status,
        400,
      );
      const visitorReceived = waitEvent<Message>(visitorSocket!, 'message:new');
      assert.equal(
        (
          await request(
            `/admin/conversations/${detail!.conversation.id}/messages`,
            'POST',
            { body: 'Hola María, te ayudamos.', clientId: crypto.randomUUID() },
            adminCookie,
          )
        ).status,
        201,
      );
      assert.equal((await visitorReceived).sender, 'agent');
      const list = await (
        await request('/admin/conversations', 'GET', undefined, adminCookie)
      ).json();
      assert.equal(list[0].unread, 1);
      await request(
        `/admin/conversations/${detail!.conversation.id}/read`,
        'POST',
        {},
        adminCookie,
      );
      const readList = await (
        await request('/admin/conversations', 'GET', undefined, adminCookie)
      ).json();
      assert.equal(readList[0].unread, 0);
    });
    await t.test('Otro visitante queda aislado y un chat cerrado se puede reabrir', async () => {
      const second = await request('/chat', 'POST', {
        name: 'Pedro',
        email: 'pedro@example.com',
        topic: 'other',
      });
      const secondCookie = second.headers.get('set-cookie')!.split(';')[0];
      const secondDetail = (await second.json()) as ConversationDetail;
      assert.notEqual(secondDetail.conversation.id, detail!.conversation.id);
      const otherHistory = (await (
        await request('/chat', 'GET', undefined, secondCookie)
      ).json()) as ConversationDetail;
      assert.equal(otherHistory.messages.length, 0);
      assert.equal(
        (
          await request(
            `/admin/conversations/${detail!.conversation.id}`,
            'GET',
            undefined,
            secondCookie,
          )
        ).status,
        401,
      );
      assert.equal(
        (
          await request(
            `/admin/conversations/${detail!.conversation.id}`,
            'PATCH',
            { status: 'closed' },
            adminCookie,
          )
        ).status,
        200,
      );
      assert.equal(
        (
          await request(
            '/chat/messages',
            'POST',
            { body: 'Otro mensaje', clientId: crypto.randomUUID() },
            visitorCookie,
          )
        ).status,
        409,
      );
      assert.equal((await request('/chat/reopen', 'POST', {}, visitorCookie)).status, 200);
      const history = (await (
        await request('/chat', 'GET', undefined, visitorCookie)
      ).json()) as ConversationDetail;
      assert.equal(history.messages.length, 2);
      assert.equal(history.conversation.status, 'open');
    });
    await t.test('Salir revoca el acceso y desconecta al operador en tiempo real', async () => {
      const disconnected = waitEvent(adminSocket!, 'disconnect');
      assert.equal((await request('/admin/logout', 'POST', {}, adminCookie)).status, 200);
      await disconnected;
      assert.equal(
        (await request('/admin/conversations', 'GET', undefined, adminCookie)).status,
        401,
      );
      assert.equal((await (await request('/presence')).json()).online, false);
      const history = (await (
        await request('/chat', 'GET', undefined, visitorCookie)
      ).json()) as ConversationDetail;
      assert.equal(history.messages.length, 2);
    });
  } finally {
    sockets.forEach((socket) => socket.disconnect());
    await new Promise<void>((resolve) => server.io.close(() => resolve()));
    server.store.close();
  }
});
