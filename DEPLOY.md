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
4. En el mismo proyecto de Google Cloud, habilita **Google Picker API**. Crea una clave de API para el navegador y agrégala a Dokploy como `GOOGLE_DRIVE_PICKER_API_KEY`. Configura `GOOGLE_DRIVE_PROJECT_NUMBER` con el número del proyecto. Si restringes la clave a sitios web, permite `https://autoescuela.sycchile.com/*` y `https://docs.google.com/*`. Restringe la clave a Google Picker API.
5. Tras desplegar, entra como administrador en **Administración → Google Drive → Seleccionar carpeta de alumnos**. Selecciona **Mi unidad → ESCUELA DE CONDUCTORES SYC CHILE → 0. ALUMNOS**. Las subcarpetas heredan el acceso de esa carpeta.
6. Abre la ficha de un alumno en **Alumnos → Documentos del Alumno** y pulsa **Sincronizar con Drive**. El sistema copia los adjuntos existentes y crea la carpeta con el nombre del alumno en mayúsculas. Si la aplicación ya gestionaba su carpeta en la ubicación anterior, la mueve con su contenido.

Después de una sincronización exitosa, los nuevos adjuntos de ese alumno se guardan exclusivamente en Drive y la aplicación los descarga desde allí. Si una subida a Drive falla, la ficha informa el error para reintentar. Los archivos históricos que se copiaron se conservan en la VPS y cada alumno se habilita desde su ficha.

El token de Google se guarda cifrado con una clave derivada de `JWT_SECRET`. Si cambias ese secreto o caduca el acceso de Google, vuelve a autorizar la cuenta desde el panel.

## Matrícula en Moodle

Configura `MOODLE_URL=https://aulasycchile.cl` y `MOODLE_TOKEN` en el entorno de Compose en Dokploy. El servicio web REST del token debe incluir `core_user_get_users_by_field`, `core_user_create_users` y `enrol_manual_enrol_users`. Habilita la matrícula manual en el curso 131. El sistema usa el rol 5 por defecto. Si el rol Estudiante tiene otro ID, define `MOODLE_STUDENT_ROLE_ID`.

Los alumnos nuevos se matriculan al guardarlos. La ficha permite matricular a alumnos existentes y reintentar. Para dar de alta una cuenta, completa el correo, los nombres y el apellido paterno. Moodle conserva la clave de las cuentas existentes y aplica su política de contraseñas a las claves nuevas.
