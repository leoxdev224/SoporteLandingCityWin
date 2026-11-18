# CityWin · Landing y centro de soporte

Primera versión local con React, TypeScript y Vite en el frontend; Node.js, Express y Socket.IO en el backend. SQLite guarda conversaciones, mensajes y sesiones sin requerir un servicio de base de datos aparte. No hace falta Next.js para este alcance.

## Iniciar

Requiere **Node.js 24 o superior**.

```powershell
npm install
npm run setup
npm run dev
```

`setup` genera `.env` y muestra una contraseña aleatoria **una sola vez**. El correo inicial es `soporte@citywin.local`. Solo se guarda el hash scrypt de la contraseña, nunca la contraseña original. `.env` y la base de datos están excluidos de Git. Si `.env` existe, se conserva.

- Landing: http://127.0.0.1:5173
- Panel del equipo: http://127.0.0.1:5173/admin
- API: http://127.0.0.1:3100/api/health

Para cambiar la contraseña local:

```powershell
npm run setup -- --password "UnaNuevaClaveDeAlMenos12Caracteres"
```

Reiniciá el servidor después de modificar la configuración. El cambio de contraseña invalida las sesiones anteriores al reiniciar. En una terminal compartida preferí generar otra contraseña aleatoria: respaldá tu configuración, quitá el `.env` local y ejecutá nuevamente `npm run setup`.

## Funcionalidades

- Landing responsive con la paleta de referencia: negro `#000000`, carbón `#141414`, gris `#242424`, dorado `#D4AF37`, brillante `#FFD76A`, metálico `#B88923`, crema `#FFE5A0` y blanco cálido `#F5F3EF`.
- Chat flotante con nombre, correo opcional, tema y mensajes de hasta 2000 caracteres.
- Respuestas e indicador de escritura en tiempo real; recuperación del historial al reconectar.
- Cookie HttpOnly por visitante: permite retomar el chat en el mismo navegador durante 30 días.
- Panel protegido, búsqueda, filtros, contadores de mensajes sin leer y resolución/reapertura de consultas.
- Disponibilidad vinculada a operadores conectados al panel. Se admiten mensajes cuando no hay operadores.
- Persistencia en `data/citywin.sqlite`; modo WAL. Respaldar con una herramienta de backup SQLite o con el servidor detenido, incluyendo sus archivos WAL si siguen presentes.
- Sesiones de soporte de 8 horas, contraseña hasheada, validación de entrada, límites de solicitudes, verificación de origen y separación entre conversaciones de visitantes.
- Un único usuario de equipo configurable en `.env`. No incluye gestión individual de agentes, asignaciones ni recuperación de contraseña por correo.

Los mensajes se guardan por HTTP y se notifican por Socket.IO. Los identificadores de envío permiten reintentar sin duplicar mensajes. La interfaz confirma un mensaje cuando el servidor lo guardó; no afirma que fue leído.

## Verificar

```powershell
npm test
npm run build
```

Las pruebas de integración verifican autenticación, cookies, rechazo de orígenes externos, aislamiento de visitantes, mensajes en vivo, reintentos, historial, resolución y revocación de sesiones.

Para comprobar el circuito manualmente, abrí la landing en una ventana privada y `/admin` en la ventana habitual. Iniciá un chat y respondé desde el panel. Recargá ambas ventanas para verificar la persistencia. Si usás el mismo navegador, las cookies de visitante y de equipo son independientes.

## Producción

Para Hostinger con el Nginx existente, usar la [guía de despliegue Docker](deploy/hostinger/README.md). Incluye arranque privado sin dominio, persistencia, reinicio automático, backups y los pasos pendientes para DNS y HTTPS.

Esta entrega se ejecuta localmente. Antes de habilitar tráfico publicitario, configurar un dominio con HTTPS y las variables reales:

```dotenv
PORT=3100
HOST=127.0.0.1
APP_ORIGIN=https://soporte.tudominio.com
COOKIE_SECURE=true
ADMIN_EMAIL=soporte@tudominio.com
ADMIN_PASSWORD_HASH=hash_generado_por_setup
DATABASE_PATH=./data/citywin.sqlite
```

```powershell
npm run build
npm start
```

El servidor sirve `dist/`, `/api` y `/socket.io` desde el mismo origen. En modo producción exige cookies seguras y un origen HTTPS. Usar un proxy inverso con HTTPS, soporte WebSocket y un volumen persistente para `data/`. La configuración actual asume una sola instancia Node; escalar a varias requiere adaptar persistencia y presencia. `TRUST_PROXY=1` habilita un único salto confiable solo cuando Nginx reemplaza los encabezados de IP y el backend está en un puerto privado; por defecto permanece deshabilitado.

`APP_ORIGIN` admite varios orígenes separados por comas. En desarrollo se admiten `localhost` y `127.0.0.1` en el puerto 5173 y el puerto de API configurado (3100 por defecto).

## Contenido para revisar con la marca

La identidad y las categorías se adaptaron a [citywin.online](https://citywin.online/): negro y dorado, corona, imagen de marca, slots, casino en vivo, deportes y juegos rápidos. El recurso original y su procedencia están documentados en `public/brand/README.md`. No se inventaron testimonios, métricas, horarios, bonos ni garantías de respuesta. Confirmar textos comerciales, responsable de privacidad y política de retención antes de publicar. El aviso de privacidad describe el comportamiento actual; no reemplaza una política legal adaptada a la operación.

Las tarjetas de ayuda preseleccionan el tema del chat: cuenta, cargas, retiros y juegos. También se pueden consultar promociones. Los enlaces a CityWin abren la plataforma en otra pestaña. Esta aplicación tiene un chat y un acceso de equipo independientes: no inicia sesión en el casino, no consulta saldos ni ejecuta cargas o retiros.

No incluye publicidad, analítica, emails, adjuntos ni integraciones externas. Los mensajes permanecen guardados hasta su eliminación por el responsable del servidor; no hay purga automática ni recuperación de historial al perder la cookie.

## Estructura

```text
src/pages/Landing.tsx       Landing pública
src/pages/Admin.tsx         Acceso y bandeja del equipo
src/components/ChatWidget.tsx
src/styles.css             Paleta y diseño responsive
server/app.ts              HTTP, autenticación y eventos
server/store.ts            SQLite y sesiones
shared/types.ts            Tipos compartidos
tests/chat.test.ts         Pruebas de integración
```
