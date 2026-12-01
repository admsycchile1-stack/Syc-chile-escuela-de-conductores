# Despliegue en Dokploy

## Estructura de Docker

- `docker-compose.yml`: base de produccion
- `docker-compose.override.yml`: desarrollo local con hot reload
- `backend/Dockerfile`: backend para produccion
- `backend/Dockerfile.dev`: backend para desarrollo
- `frontend/Dockerfile`: frontend para produccion con Nginx
- `frontend/Dockerfile.dev`: frontend para desarrollo

## Variables de entorno

1. Copia `.env.example` a `.env`
2. Cambia todos los secretos:
   - `MYSQL_ROOT_PASSWORD`
   - `MYSQL_PASSWORD`
   - `JWT_SECRET`
   - `ADMIN_PASSWORD`
3. En produccion usa:
   - `NODE_ENV=production`
   - `DB_SYNC=true`
   - `DB_SYNC_ALTER=false`
   - `CORS_ORIGIN=https://tu-frontend.com`
   - `REACT_APP_API_URL=/api` si vas a publicar frontend y backend bajo el mismo dominio con proxy por ruta
   - `REACT_APP_API_URL=https://api.tu-dominio.com/api` si vas a usar backend en subdominio aparte

## Dokploy

Usa el archivo `docker-compose.yml` como base de despliegue.

### Esquema recomendado

- Expón solo `frontend`
- Deja `backend` y `database` internos en la red de Docker
- El contenedor `frontend` ya hace proxy a:
  - `/api` -> `backend:5000`
  - `/uploads` -> `backend:5000`
  - `/escuela_de_conductores` -> `backend:5000`

Con esto puedes usar un solo dominio, por ejemplo:
- `https://app.tudominio.com`

Y el frontend hablará con el backend mediante `/api` sin CORS extra.

### Persistencias recomendadas

- `mysql_data`
- `uploads_data`
- `escuela_data`

### Puertos internos

- frontend: `80`
- backend: `5000`
- mysql: `3306`

### Variables recomendadas en Dokploy

- `NODE_ENV=production`
- `DB_SYNC=true`
- `DB_SYNC_ALTER=false`
- `REACT_APP_API_URL=/api`
- `CORS_ORIGIN=https://app.tudominio.com`

### Servicio a publicar

Publica el servicio `frontend` con tu dominio.
No necesitas publicar el puerto del backend si usarás el proxy incluido en Nginx.

## Recomendaciones

- No actives `DB_SYNC_ALTER=true` en produccion.
- Si ya tienes archivos subidos en local, mueve el contenido de `uploads` y `escuela_de_conductores` a los volúmenes persistentes de la VPS.
- Si expones backend y frontend en dominios distintos, configura `CORS_ORIGIN` con el dominio público del frontend.

## Prueba de Google Drive

1. En Google Cloud, habilita Google Drive API y crea un cliente OAuth de tipo **Aplicación web**. En **URI de redireccionamiento autorizados**, registra exactamente `https://autoescuela.sycchile.com/api/google-drive/callback`.
2. En el entorno de Compose en Dokploy, agrega `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET` y `GOOGLE_DRIVE_REDIRECT_URI`. El último debe coincidir con la URI registrada en Google Cloud. Mantén las credenciales fuera de Git.
3. Vuelve a desplegar y entra con la cuenta de la aplicación que corresponde a `ADMIN_EMAIL`. Abre **Administración → Google Drive → Conectar Google Drive** y concede acceso con la cuenta de Google de la escuela. Si el proyecto de OAuth está en modo de prueba, agrega esa cuenta como usuario de prueba en Google Cloud.
4. Abre la ficha de un alumno de prueba en **Alumnos → Documentos del Alumno**. Pulsa **Sincronizar con Drive** y abre la carpeta para comprobar el contenido.

La aplicación crea la carpeta privada **SYC Chile - Alumnos** en la unidad de la cuenta autorizada. Al sincronizar un alumno por primera vez, copia la ficha PDF, la cédula, el contrato adjunto y sus comprobantes. Para ese alumno, las actualizaciones de ficha, cargas y contratos recién generados se copian también en Drive. Durante la prueba se conservan los archivos de la VPS. Cada alumno se habilita desde su ficha.

El token de Google se guarda cifrado con una clave derivada de `JWT_SECRET`. Si cambias ese secreto o caduca el acceso de Google, vuelve a autorizar la cuenta desde el panel.
