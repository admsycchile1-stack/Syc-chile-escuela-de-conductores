const { createHash, randomBytes, createCipheriv, createDecipheriv, hkdfSync } = require('crypto');

const scope = 'https://www.googleapis.com/auth/drive.file';
const folderMime = 'application/vnd.google-apps.folder';
const destinationName = '0. ALUMNOS';
const fields = 'id,name,mimeType,parents,trashed,md5Checksum';

const getConfig = () => {
  const { GOOGLE_DRIVE_CLIENT_ID: clientId, GOOGLE_DRIVE_CLIENT_SECRET: clientSecret,
    GOOGLE_DRIVE_REDIRECT_URI: redirectUri, JWT_SECRET: jwtSecret } = process.env;
  if (!clientId || !clientSecret || !redirectUri || !jwtSecret) return null;
  try {
    const url = new URL(redirectUri);
    const secure = url.protocol === 'https:';
    if (!secure && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) return null;
    if (url.pathname !== '/api/google-drive/callback' || url.search || url.hash || url.username || url.password) return null;
    const key = Buffer.from(hkdfSync('sha256', jwtSecret, '', 'syc-google-drive-refresh-token-v1', 32));
    return { clientId, clientSecret, redirectUri, secure, origin: url.origin, key };
  } catch {
    return null;
  }
};

const digest = (value) => createHash('sha256').update(value).digest('hex');

const encrypt = (token, key) => {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString('base64url')).join('.');
};

const decrypt = (token, key) => {
  const [iv, tag, ciphertext] = token.split('.').map((part) => Buffer.from(part, 'base64url'));
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
};

async function googleRequest(url, options = {}, { raw = false, timeout = 20000 } = {}) {
  const response = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(timeout) });
  if (!response.ok) {
    const failure = await response.json().catch(() => ({}));
    const reason = typeof failure?.error === 'string' ? failure.error : failure?.error?.errors?.[0]?.reason;
    throw Object.assign(new Error('Google rechazó la solicitud.'), { googleStatus: response.status, googleReason: reason });
  }
  return raw ? response : response.json();
}

function tokenRequest(config, parameters) {
  return googleRequest('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret, ...parameters }),
  });
}

function driveClient(accessToken) {
  const request = (resource, options = {}, responseOptions) => googleRequest('https://www.googleapis.com' + resource, {
    ...options, headers: { Authorization: 'Bearer ' + accessToken, ...options.headers },
  }, responseOptions);
  const filePath = (id) => '/drive/v3/files/' + encodeURIComponent(id) + '?fields=' + fields;
  const get = async (id, extraFields) => {
    try {
      return await request(filePath(id) + (extraFields ? ',' + extraFields : ''));
    } catch (error) {
      if (error.googleStatus === 404) return null;
      throw error;
    }
  };

  const jsonOptions = (method, body) => ({
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });

  return {
    newId: async () => (await request('/drive/v3/files/generateIds?count=1&space=drive')).ids[0],
    get,
    createFolder: (metadata) => request('/drive/v3/files?fields=' + fields,
      jsonOptions('POST', { ...metadata, mimeType: folderMime })),
    update: (id, metadata, params = {}) => {
      const query = new URLSearchParams(params).toString();
      return request(filePath(id) + (query ? '&' + query : ''), jsonOptions('PATCH', metadata));
    },
    download: (id) => request('/drive/v3/files/' + encodeURIComponent(id) + '?alt=media', {}, { raw: true, timeout: 120000 }),
    upload: async (id, exists, metadata, mimeType, content) => {
      const resource = '/upload/drive/v3/files' + (exists ? '/' + encodeURIComponent(id) : '');
      const method = exists ? 'PATCH' : 'POST';
      if (content.length > 5 * 1024 * 1024) {
        const session = await request(resource + '?uploadType=resumable&fields=' + fields, {
          method,
          headers: { 'Content-Type': 'application/json', 'X-Upload-Content-Type': mimeType,
            'X-Upload-Content-Length': String(content.length) },
          body: JSON.stringify(metadata),
        }, { raw: true });
        const location = new URL(session.headers.get('location'));
        if (location.origin !== 'https://www.googleapis.com' || !location.pathname.startsWith('/upload/drive/v3/files')) {
          throw new Error('Google devolvió una sesión de carga inválida.');
        }
        return request(location.pathname + location.search, {
          method: 'PUT', headers: { 'Content-Type': mimeType, 'Content-Length': String(content.length) }, body: content,
        }, { timeout: 90000 });
      }
      const boundary = randomBytes(24).toString('hex');
      const prefix = Buffer.from('--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' +
        JSON.stringify(metadata) + '\r\n--' + boundary + '\r\nContent-Type: ' + mimeType + '\r\n\r\n');
      const suffix = Buffer.from('\r\n--' + boundary + '--\r\n');
      return request(resource + '?uploadType=multipart&fields=' + fields, {
        method,
        headers: { 'Content-Type': 'multipart/related; boundary=' + boundary },
        body: Buffer.concat([prefix, content, suffix]),
      });
    },
  };
}

module.exports = { getConfig, digest, encrypt, decrypt, scope, folderMime, destinationName, tokenRequest, driveClient };
