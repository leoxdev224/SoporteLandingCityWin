import { existsSync, writeFileSync } from 'node:fs';
import { randomBytes, scryptSync } from 'node:crypto';

if (existsSync('.env')) {
  console.log(
    'Ya existe .env. Se conserva tu configuración. Para cambiar la contraseña: npm run setup -- --password NUEVA_CONTRASEÑA',
  );
  if (!process.argv.includes('--password')) process.exit(0);
}
const passwordIndex = process.argv.indexOf('--password');
const password =
  passwordIndex >= 0 ? process.argv[passwordIndex + 1] : randomBytes(15).toString('base64url');
if (!password || password.length < 12)
  throw new Error('Usá una contraseña de al menos 12 caracteres.');
const salt = randomBytes(16).toString('hex');
const hash = `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
const email = process.env.ADMIN_EMAIL || 'soporte@citywin.local';
writeFileSync(
  '.env',
  [
    `PORT=${process.env.PORT || 3100}`,
    `HOST=${process.env.HOST || '127.0.0.1'}`,
    `APP_ORIGIN=${process.env.APP_ORIGIN || 'http://localhost:5173'}`,
    `ADMIN_EMAIL=${email}`,
    `ADMIN_PASSWORD_HASH=${hash}`,
    `DATABASE_PATH=${process.env.DATABASE_PATH || './data/citywin.sqlite'}`,
    `COOKIE_SECURE=${process.env.COOKIE_SECURE || 'false'}`,
    `TRUST_PROXY=${process.env.TRUST_PROXY || '0'}`,
    '',
  ].join('\n'),
  { mode: 0o600 },
);
console.log(
  `\nCuenta local de soporte creada.\nEmail: ${email}\nContraseña: ${password}\n\nGuardá la contraseña: se muestra únicamente en este momento.\nIniciá el proyecto con npm run dev.\n`,
);
