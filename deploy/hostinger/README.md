# CityWin en Hostinger

Se sigue el despliegue de `mensajeria-remota`: Docker Compose, aplicación en loopback y Nginx del host. No inicia otro proxy ni ocupa 80/443. Recash tiene archivos Docker, pero su guía actual de producción usa Windows y PM2, así que no se copia ese proceso.

CityWin usa el proyecto Compose `citywin-soporte`, la imagen `citywin-soporte:local`, el volumen `citywin-soporte_citywin_data` y el puerto privado `127.0.0.1:3101`. El volumen guarda SQLite, mensajes y sesiones. El contenedor corre como `node`, tiene raíz de solo lectura, reinicio automático y logs limitados a tres archivos de 10 MB.

Docker mantiene la aplicación en segundo plano y la reinicia ante una salida inesperada. Con Docker habilitado al arrancar, vuelve después de reiniciar la VPS. Un `docker compose stop` intencional se mantiene hasta volver a iniciarla. El healthcheck informa el estado; por sí solo no reinicia un proceso que continúe vivo pero no responda.

## 1. Subir la versión preparada

Desde **PowerShell en tu PC**. Repetir aunque ya se haya subido la primera versión, para incluir Docker y esta guía:

```powershell
cd "C:\Users\leone\Desktop\SoporteLandingCityWin"
tar.exe -czf "$env:TEMP\citywin.tar.gz" --exclude=node_modules --exclude=.git --exclude=.idea --exclude=.codex --exclude=.agents --exclude=dist --exclude=data --exclude=backups "--exclude=.env*" "--exclude=*.sqlite*" .
scp "$env:TEMP\citywin.tar.gz" root@179.199.132.191:/root/citywin.tar.gz
ssh root@179.199.132.191
```

## 2. Preparar y arrancar sin dominio

En **Bash en la VPS**, comprobar primero Docker, Compose y que el puerto 3101 esté disponible para esta aplicación:

```bash
docker --version
docker compose version
ss -ltnp '( sport = :3101 )'
```

Si 3101 pertenece a otra aplicación, elegir otro puerto y definir `CITYWIN_HTTP_PORT` en `.env`; la futura plantilla Nginx debe usar ese mismo puerto. No detener esa otra aplicación. Si ya corresponde a CityWin, usar la sección de actualización.

```bash
set -e
mkdir -p /var/www/citywin-soporte
tar -xzf /root/citywin.tar.gz -C /var/www/citywin-soporte
cd /var/www/citywin-soporte

read -rp 'Correo del administrador de CityWin: ' ADMIN_EMAIL
export ADMIN_EMAIL

docker run --rm --network none \
  --user "$(id -u):$(id -g)" \
  -v "$PWD:/work" -w /work \
  -e ADMIN_EMAIL \
  -e HOST=0.0.0.0 -e PORT=3100 \
  -e APP_ORIGIN=https://citywin-pendiente.invalid \
  -e COOKIE_SECURE=true -e TRUST_PROXY=1 \
  -e DATABASE_PATH=/data/citywin.sqlite \
  node:24-bookworm-slim node scripts/setup.mjs

chmod 600 .env
systemctl enable --now docker
docker compose config --quiet
docker compose up -d --build --wait --wait-timeout 120
docker compose ps
curl --fail http://127.0.0.1:3101/api/health
```

El generador muestra la contraseña nueva del servidor una sola vez. Guardarla; las credenciales locales anteriores no se transfieren. Si ya existe `.env`, el generador lo conserva. Confirmar que `APP_ORIGIN` sea HTTPS antes de iniciar: un `.env` copiado de desarrollo no sirve para este perfil.

`citywin-pendiente.invalid` es un marcador reservado, no un dominio utilizable. Permite iniciar en modo producción y comprobar la salud sin publicar el sitio ni desactivar las cookies seguras. En esta etapa no hay acceso público al chat o al panel. No copiar aún la plantilla Nginx ni abrir el puerto 3101 en el firewall.

## 3. Cuando esté el dominio

Después de crear el DNS hacia la VPS, reemplazar el origen pendiente. En este ejemplo el correo y la contraseña ya existen; no volver a generar secretos:

```bash
cd /var/www/citywin-soporte
read -rp 'Dominio de CityWin, sin https:// ni rutas: ' DOMINIO
[[ "$DOMINIO" =~ ^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$ ]] || { printf '%s\n' 'Dominio inválido'; exit 1; }
sed -i "s|^APP_ORIGIN=.*|APP_ORIGIN=https://$DOMINIO|" .env
docker compose up -d --wait --wait-timeout 120
```

Se modifica únicamente el origen; se mantienen las contraseñas y el historial. No hace falta instalar Node ni PM2 en el host: Node está dentro del contenedor.

Para un **sitio nuevo**, preparar un archivo separado de los demás sitios:

```bash
test ! -e /etc/nginx/sites-available/citywin-soporte
sed "s/soporte.example.com/$DOMINIO/g" deploy/hostinger/citywin.nginx.conf.example > /etc/nginx/sites-available/citywin-soporte
ln -s /etc/nginx/sites-available/citywin-soporte /etc/nginx/sites-enabled/citywin-soporte
nginx -t
systemctl reload nginx
certbot --nginx -d "$DOMINIO"
nginx -t
systemctl reload nginx
curl --fail "https://$DOMINIO/api/health"
```

Usar el Certbot existente de la VPS. Si la emisión falla, no ingresar credenciales por HTTP. Si el archivo del sitio ya existe, revisarlo y conservar sus certificados; no sobrescribirlo con la plantilla. La plantilla reemplaza `X-Forwarded-For` con la IP del cliente y CityWin confía en un solo salto, exclusivamente para este puerto privado.

## 4. Respaldo de mensajes y configuración

Esta copia usa la API de backup de SQLite mientras el servicio sigue funcionando. Se guarda fuera del volumen Docker, con permisos privados:

```bash
cd /var/www/citywin-soporte
umask 077
install -d -m 700 /root/citywin-backups
FECHA_CITYWIN=$(date -u +%Y%m%dT%H%M%SZ)
docker compose exec -T app node --input-type=module -e 'import { DatabaseSync, backup } from "node:sqlite"; const db=new DatabaseSync(process.env.DATABASE_PATH,{readOnly:true}); await backup(db,"/data/backup.sqlite"); db.close();'
docker compose cp app:/data/backup.sqlite "/root/citywin-backups/citywin-$FECHA_CITYWIN.sqlite"
chmod 600 "/root/citywin-backups/citywin-$FECHA_CITYWIN.sqlite"
cp -p .env "/root/citywin-backups/env-$FECHA_CITYWIN"
```

Conservar también una copia privada fuera de la VPS para recuperarse ante la pérdida del servidor. Este procedimiento es manual y no configura una tarea programada.

## 5. Actualizaciones y diagnóstico

Antes de actualizar, ejecutar el respaldo anterior. Subir el archivo nuevo y extraerlo sobre el código sin incluir `.env` ni datos locales. Luego:

```bash
cd /var/www/citywin-soporte
docker compose config --quiet
docker compose up -d --build --wait --wait-timeout 120
docker compose ps
curl --fail http://127.0.0.1:3101/api/health
docker compose logs --tail=100 app
```

No se requiere reiniciar Nginx en una actualización de código. No usar `docker compose down -v` ni `docker volume prune`: eliminan datos persistentes. Para reiniciar solo CityWin:

```bash
cd /var/www/citywin-soporte
docker compose restart app
```

Este repositorio prepara la configuración y los comandos; no ejecuta cambios remotos ni demuestra por sí solo el estado actual de la VPS.
