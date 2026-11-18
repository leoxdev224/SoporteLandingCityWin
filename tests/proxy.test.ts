import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApplication } from '../server/app';

test('Nginx conserva límites separados por visitante e ignora IPs anteriores al salto confiable', async () => {
  const server = createApplication({
    databasePath: ':memory:',
    adminEmail: 'team@example.com',
    adminPasswordHash: '',
    origins: ['https://support.example'],
    secure: true,
    trustProxy: true,
  });
  await new Promise<void>((resolve) => server.http.listen(0, '127.0.0.1', resolve));
  const address = server.http.address();
  assert(address && typeof address !== 'string');
  async function remaining(forwardedFor: string) {
    const response = await fetch(
      `http://127.0.0.1:${(address as { port: number }).port}/api/health`,
      {
        headers: { 'X-Forwarded-For': forwardedFor },
      },
    );
    assert.equal(response.status, 200);
    const match = response.headers.get('ratelimit')?.match(/r=(\d+)/);
    assert(match, 'La respuesta debe incluir el límite disponible.');
    return Number(match[1]);
  }
  try {
    assert.equal(await remaining('198.51.100.20'), 179);
    assert.equal(await remaining('203.0.113.50, 198.51.100.20'), 178);
    assert.equal(await remaining('198.51.100.21'), 179);
  } finally {
    await new Promise<void>((resolve) => server.io.close(() => resolve()));
    server.store.close();
  }
});
