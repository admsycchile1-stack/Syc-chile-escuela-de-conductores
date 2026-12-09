const { createHash, randomBytes, timingSafeEqual } = require('crypto');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const { Op } = require('sequelize');
const router = require('express').Router();
const authMiddleware = require('../middleware/auth.middleware');
const { sequelize, Alumno, Usuario, DriveAuthorization, DriveConnection, DriveDestination } = require('../models');
const { getConfig, digest, encrypt, scope, folderMime, tokenRequest, driveClient } = require('../services/googleDriveClient');
const { currentDestination, checkDestination, driveForSchool, folderUrl, scheduleSync, studentDriveStatus,
  fileReference, driveFileId, isStudentFileLinked } = require('../services/googleDriveStudents');

const cookieName = 'syc_drive_oauth';
const pendingFor = 10 * 60 * 1000;
const callbackPath = '/api/google-drive/callback';
const settingsPath = '/integraciones/google-drive';
const cookieOptions = (config) => ({ httpOnly: true, sameSite: 'lax', secure: config.secure, path: callbackPath });
const isAdmin = (user) => user?.email?.toLowerCase() === (process.env.ADMIN_EMAIL || 'admin@autoescuela.com').trim().toLowerCase();
const challengeFor = (verifier) => createHash('sha256').update(verifier).digest('base64url');
const validRandom = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
const pickerConfig = () => {
  const apiKey = process.env.GOOGLE_DRIVE_PICKER_API_KEY?.trim();
  const projectNumber = process.env.GOOGLE_DRIVE_PROJECT_NUMBER?.trim();
  return apiKey && /^\d+$/.test(projectNumber || '') ? { apiKey, projectNumber } : null;
};
const adminOnly = (req, res, next) => isAdmin(req.usuario) ? next()
  : res.status(403).json({ error: 'Solo el administrador puede configurar Google Drive.' });

const destinationResponse = (destination) => ({
  destinationReady: Boolean(destination),
  folderUrl: folderUrl(destination?.folder_id),
});

function handleDriveError(error, res, next) {
  if (error.httpStatus) return res.status(error.httpStatus).json({ error: error.message });
  if (error.googleStatus === 403) return res.status(409).json({ error: 'Google rechazó el acceso a la carpeta. Vuelve a seleccionarla con la cuenta de la escuela.' });
  if (error.googleStatus) return res.status(502).json({ error: 'Google Drive no pudo completar la operación. Vuelve a intentarlo.' });
  return next(error);
}

function settingsUrl(config, result) {
  let origin = config.origin;
  if (!config.secure) {
    try {
      const local = new URL(process.env.CORS_ORIGIN);
      if (local.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(local.hostname)) origin = local.origin;
    } catch {
      // The local reverse proxy can also serve the application at the callback origin.
    }
  }
  return origin + settingsPath + '?drive=' + result;
}

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

router.get('/callback', async (req, res) => {
  const config = getConfig();
  if (!config) return res.status(503).send('Google Drive aún no está configurado.');
  const redirect = (result) => res.redirect(303, settingsUrl(config, result));
  res.set('Referrer-Policy', 'no-referrer');
  try {
    const { state, code } = req.query;
    const verifier = (req.headers.cookie || '').split(';').map((part) => part.trim())
      .find((part) => part.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
    if (!validRandom(state) || !validRandom(verifier)) return redirect('sesion');

    const where = { state_hash: digest(state), expires_at: { [Op.gt]: new Date() } };
    const pending = await DriveAuthorization.findOne({ where });
    const verifierHash = digest(verifier);
    if (!pending || !timingSafeEqual(Buffer.from(pending.verifier_hash), Buffer.from(verifierHash))) return redirect('sesion');
    const consumed = await DriveAuthorization.destroy({ where: { ...where, verifier_hash: verifierHash } });
    if (!consumed) return redirect('sesion');
    res.clearCookie(cookieName, cookieOptions(config));
    if (!isAdmin(await Usuario.findByPk(pending.usuario_id, { attributes: ['email'] }))) return redirect('sesion');
    if (req.query.error) return redirect('cancelado');
    if (typeof code !== 'string' || !code) return redirect('sesion');

    const tokens = await tokenRequest(config, {
      grant_type: 'authorization_code', code, redirect_uri: config.redirectUri, code_verifier: verifier,
    });
    if (!tokens.refresh_token || !tokens.access_token || (tokens.scope && !tokens.scope.split(' ').includes(scope))) {
      return redirect('permisos');
    }

    const drive = driveClient(tokens.access_token);
    await DriveConnection.findOrCreate({ where: { id: 1 } });
    const connected = await sequelize.transaction(async (transaction) => {
      const connection = await DriveConnection.findByPk(1, { transaction, lock: transaction.LOCK.UPDATE });
      const destination = await currentDestination(transaction);
      const knownId = destination?.folder_id || connection.root_id;
      if (knownId) {
        const folder = await drive.get(knownId);
        if (!folder || folder.mimeType !== folderMime) return false;
      }
      await connection.update({ refresh_token: encrypt(tokens.refresh_token, config.key) }, { transaction });
      return true;
    });
    return redirect(connected ? 'conectado' : 'carpeta');
  } catch (error) {
    console.warn('No se pudo autorizar Drive:', error.googleStatus || error.name);
    return redirect('error');
  }
});

router.use(authMiddleware);

router.get('/status', async (req, res, next) => {
  try {
    const configured = Boolean(getConfig());
    const connection = configured && await DriveConnection.findOne({
      where: { id: 1, refresh_token: { [Op.ne]: null } }, attributes: ['id'],
    });
    const destination = connection && await currentDestination();
    return res.json({ configured, connected: Boolean(connection), canConnect: isAdmin(req.usuario),
      pickerConfigured: Boolean(pickerConfig()), ...destinationResponse(destination) });
  } catch (error) {
    return next(error);
  }
});

router.get('/status/check', adminOnly, async (req, res, next) => {
  try {
    const session = await driveForSchool();
    if (!session) return res.status(409).json({ error: 'Primero conecta la cuenta de Google Drive de la escuela.' });
    const destination = await currentDestination();
    if (!destination) {
      return res.status(409).json({ error: 'La autorización está vigente. Falta vincular la carpeta 0. ALUMNOS.' });
    }
    await checkDestination(session.drive, destination.folder_id);
    return res.json(destinationResponse(destination));
  } catch (error) {
    return handleDriveError(error, res, next);
  }
});

router.post('/authorize', adminOnly, async (req, res, next) => {
  try {
    const config = getConfig();
    if (!config) return res.status(503).json({ error: 'Falta configurar Google Drive en el servidor.' });

    const state = randomBytes(32).toString('base64url');
    const verifier = randomBytes(32).toString('base64url');
    await DriveAuthorization.destroy({ where: { expires_at: { [Op.lte]: new Date() } } });
    await DriveAuthorization.create({ state_hash: digest(state), verifier_hash: digest(verifier),
      usuario_id: req.usuario.id, expires_at: new Date(Date.now() + pendingFor) });
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.search = new URLSearchParams({
      client_id: config.clientId, redirect_uri: config.redirectUri, response_type: 'code',
      access_type: 'offline', prompt: 'consent', scope, state, code_challenge: challengeFor(verifier), code_challenge_method: 'S256',
    }).toString();
    res.cookie(cookieName, verifier, { ...cookieOptions(config), maxAge: pendingFor });
    return res.json({ url: url.toString() });
  } catch (error) {
    return next(error);
  }
});

router.post('/picker', adminOnly, async (req, res, next) => {
  try {
    const picker = pickerConfig();
    if (!picker) return res.status(503).json({ error: 'Falta configurar Google Picker en Dokploy.' });
    const session = await driveForSchool();
    if (!session) return res.status(409).json({ error: 'Primero conecta la cuenta de Google Drive de la escuela.' });
    return res.json({ ...picker, accessToken: session.accessToken });
  } catch (error) {
    return handleDriveError(error, res, next);
  }
});

router.put('/destination', adminOnly, async (req, res, next) => {
  try {
    const { folderId } = req.body || {};
    if (typeof folderId !== 'string' || !/^[A-Za-z0-9_-]{1,120}$/.test(folderId)) {
      return res.status(400).json({ error: 'Selecciona una carpeta de Google Drive válida.' });
    }
    const destination = await sequelize.transaction(async (transaction) => {
      const connection = await DriveConnection.findByPk(1, { transaction, lock: transaction.LOCK.UPDATE });
      if (!connection?.refresh_token) return null;
      const session = await driveForSchool(connection);
      if (!session) return null;
      await checkDestination(session.drive, folderId);
      const current = await currentDestination(transaction);
      return current?.folder_id === folderId ? current : DriveDestination.create({ folder_id: folderId }, { transaction });
    });
    if (!destination) return res.status(409).json({ error: 'Primero conecta la cuenta de Google Drive de la escuela.' });
    return res.json(destinationResponse(destination));
  } catch (error) {
    return handleDriveError(error, res, next);
  }
});

router.get('/files/:id', async (req, res, next) => {
  try {
    const reference = fileReference(req.params.id);
    const id = driveFileId(reference);
    if (!id) return res.status(404).json({ error: 'Archivo no encontrado.' });
    if (!await isStudentFileLinked(reference)) return res.status(404).json({ error: 'Archivo no encontrado.' });
    const session = await driveForSchool();
    if (!session) return res.status(409).json({ error: 'El almacenamiento en Drive no está disponible.' });
    const metadata = await session.drive.get(id);
    if (!metadata || metadata.trashed) return res.status(404).json({ error: 'El archivo ya no está disponible en Drive.' });
    const download = await session.drive.download(id);
    res.attachment(metadata.name);
    res.type('application/octet-stream');
    res.set('X-Content-Type-Options', 'nosniff');
    await pipeline(Readable.fromWeb(download.body), res);
  } catch (error) {
    if (res.headersSent || res.destroyed) return res.destroy();
    return handleDriveError(error, res, next);
  }
});

router.get('/students/:id', async (req, res, next) => {
  try {
    const alumno = await Alumno.findByPk(req.params.id, { attributes: ['id'] });
    if (!alumno) return res.status(404).json({ error: 'Alumno no encontrado.' });
    return res.json(await studentDriveStatus(alumno.id));
  } catch (error) {
    return next(error);
  }
});

router.post('/students/:id/sync', async (req, res, next) => {
  try {
    const alumno = await Alumno.findByPk(req.params.id, { attributes: ['id'] });
    if (!alumno) return res.status(404).json({ error: 'Alumno no encontrado.' });
    const result = await scheduleSync(alumno.id);
    if (!result) return res.status(409).json({ error: 'Primero conecta la cuenta de Google Drive de la escuela.' });
    return res.json(result);
  } catch (error) {
    if (error.httpStatus) return res.status(error.httpStatus).json({ error: error.message });
    return next(error);
  }
});

module.exports = router;
