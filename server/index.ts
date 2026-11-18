import { createApplication } from './app';

const production = process.argv.includes('--production');
const origins = (process.env.APP_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((value) => value.trim());
if (!production)
  for (const host of ['localhost', '127.0.0.1'])
    for (const port of [5173, Number(process.env.PORT || 3100)])
      origins.push(`http://${host}:${port}`);
if (
  production &&
  (!process.env.APP_ORIGIN ||
    process.env.COOKIE_SECURE !== 'true' ||
    !origins.every((origin) => origin.startsWith('https://')))
) {
  throw new Error('En producción configurá APP_ORIGIN con el dominio HTTPS y COOKIE_SECURE=true.');
}
if (!process.env.ADMIN_PASSWORD_HASH)
  console.warn('Falta configurar el panel. Ejecutá npm run setup.');
const server = createApplication({
  databasePath: process.env.DATABASE_PATH || './data/citywin.sqlite',
  adminEmail: process.env.ADMIN_EMAIL || 'soporte@citywin.local',
  adminPasswordHash: process.env.ADMIN_PASSWORD_HASH || '',
  origins: [...new Set(origins)],
  secure: process.env.COOKIE_SECURE === 'true',
  production,
  trustProxy: process.env.TRUST_PROXY === '1',
});
server.http.listen(Number(process.env.PORT || 3100), process.env.HOST || '127.0.0.1', () => {
  console.log(`CityWin API: http://${process.env.HOST || '127.0.0.1'}:${process.env.PORT || 3100}`);
});
const shutdown = () => {
  server.io.close(() => {
    server.store.close();
    process.exit(0);
  });
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
