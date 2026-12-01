const { createHash } = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const PDFDocument = require('pdfkit');
const { Alumno, Instructor, Pago, DriveConnection, DriveResource } = require('../models');
const { getConfig, decrypt, tokenRequest, driveClient, folderMime } = require('./googleDriveClient');

const storage = path.resolve(__dirname, '../../escuela_de_conductores/participantes');
const urlPrefix = '/escuela_de_conductores/participantes/';
const folderKey = (id) => 'alumno:' + id;
const folderUrl = (id) => id ? 'https://drive.google.com/drive/folders/' + encodeURIComponent(id) : null;
const queue = new Map();
let tail = Promise.resolve();

const mimeTypes = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.msg': 'application/vnd.ms-outlook',
  '.eml': 'message/rfc822',
};

const statusError = (message, httpStatus) => Object.assign(new Error(message), { httpStatus });

async function driveForSchool() {
  const config = getConfig();
  if (!config) return null;
  const connection = await DriveConnection.findByPk(1);
  if (!connection?.refresh_token) return null;
  let token;
  try {
    token = decrypt(connection.refresh_token, config.key);
  } catch {
    throw statusError('El administrador debe volver a autorizar Google Drive.', 409);
  }
  try {
    const { access_token: accessToken } = await tokenRequest(config, { grant_type: 'refresh_token', refresh_token: token });
    if (!accessToken) throw new Error('Respuesta de OAuth incompleta.');
    return { drive: driveClient(accessToken), rootId: connection.root_id };
  } catch (error) {
    if (error.googleReason === 'invalid_grant' || error.googleReason === 'invalid_client') {
      throw statusError('El administrador debe volver a autorizar Google Drive.', 409);
    }
    throw error;
  }
}

async function getResource(drive, key) {
  const saved = await DriveResource.findByPk(key);
  if (saved) return saved;
  const id = await drive.newId();
  const [resource] = await DriveResource.findOrCreate({ where: { resource_key: key }, defaults: { drive_id: id } });
  return resource;
}

async function ensureFolder(drive, resource, parent, name) {
  const id = resource.drive_id;
  const existing = await drive.get(id);
  if (existing) {
    if (existing.mimeType !== folderMime || !existing.parents?.includes(parent) || existing.trashed) {
      throw statusError('La carpeta del alumno fue movida o enviada a la papelera de Drive.', 409);
    }
    if (existing.name !== name) await drive.update(id, { name });
  } else {
    await drive.createFolder({ id, name, parents: [parent] });
  }
  await resource.update({ folder_ready: true });
  return id;
}

async function putFile(drive, key, folder, name, content) {
  const { drive_id: id } = await getResource(drive, key);
  const existing = await drive.get(id);
  const hash = createHash('md5').update(content).digest('hex');
  if (existing) {
    if (existing.trashed || !existing.parents?.includes(folder)) {
      throw statusError('Un documento fue movido o enviado a la papelera de Drive.', 409);
    }
    if (existing.md5Checksum === hash && existing.name === name) return;
  }
  const metadata = existing ? { name } : { id, name, parents: [folder] };
  const mimeType = mimeTypes[path.extname(name).toLowerCase()] || 'application/octet-stream';
  await drive.upload(id, Boolean(existing), metadata, mimeType, content);
}

function isInside(root, target) {
  const relative = path.relative(root, target);
  return Boolean(relative) && !path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep);
}

async function storedFile(url) {
  if (typeof url !== 'string' || !url.startsWith(urlPrefix)) throw new Error('Ruta de documento inválida.');
  const segments = url.slice(urlPrefix.length).split('/').map(decodeURIComponent);
  if (segments.length !== 2 || segments.some((part) => !part || part === '.' || part === '..' || /[\\/:\x00]/.test(part))) {
    throw new Error('Ruta de documento inválida.');
  }
  const [root, location] = await Promise.all([fs.realpath(storage), fs.realpath(path.join(storage, ...segments))]);
  if (!isInside(root, location)) throw new Error('Ruta de documento inválida.');
  const stat = await fs.stat(location);
  if (!stat.isFile() || stat.size > 50 * 1024 * 1024) throw new Error('Documento inválido.');
  return { extension: path.extname(segments[1]), content: await fs.readFile(location) };
}

function studentSheet(alumno) {
  const status = { en_curso: 'En curso', finalizado: 'Finalizado', abandonado: 'Abandonado' };
  const method = { efectivo: 'Efectivo', transferencia: 'Transferencia', tarjeta: 'Tarjeta', via_online: 'Vía Online', otro: 'Otro' };
  const price = alumno.valor_curso == null ? null : new Intl.NumberFormat('es-CL', {
    style: 'currency', currency: 'CLP',
  }).format(alumno.valor_curso);
  const details = [
    ['Nombre', alumno.nombre], ['RUT', alumno.rut], ['Correo', alumno.email], ['Teléfono', alumno.telefono],
    ['Dirección', alumno.direccion], ['Edad', alumno.edad], ['Instructor', alumno.instructor?.nombre],
    ['Inicio', alumno.fecha_inicio], ['Término', alumno.fecha_termino], ['Estado', status[alumno.estado]],
    ['Medio de pago', method[alumno.medio_pago] || alumno.medio_pago], ['Valor del curso', price],
  ];
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 54,
      info: { Title: 'Ficha del alumno', CreationDate: alumno.createdAt, ModDate: alumno.updatedAt } });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.font('Helvetica-Bold').fontSize(13).fillColor('#183D41').text('SYC CHILE  /  ESCUELA DE CONDUCTORES');
    doc.moveDown().fontSize(28).text('Ficha del alumno').moveDown();
    details.forEach(([label, value]) => {
      doc.font('Helvetica-Bold').fillColor('#183D41').fontSize(11).text(label);
      doc.font('Helvetica').fillColor('#282828').text(value == null || value === '' ? '—' : String(value)).moveDown(0.65);
    });
    doc.end();
  });
}

function syncMessage(error) {
  if (error.httpStatus) return error.message;
  if (error.googleStatus === 401 || error.googleStatus === 403) {
    return 'Google Drive rechazó el acceso. Revisa los permisos de la cuenta conectada.';
  }
  return 'No se pudo completar la copia en Google Drive. Puedes volver a intentarlo desde la ficha.';
}

async function syncStudent(id, generatedContract, manual) {
  let resource;
  try {
    resource = await DriveResource.findByPk(folderKey(id));
    if (!manual && !resource?.folder_ready) return null;
    const session = await driveForSchool();
    if (!session) return null;
    const { drive, rootId } = session;
    const alumno = await Alumno.findByPk(id, {
      include: [{ model: Instructor, as: 'instructor', attributes: ['nombre'] },
        { model: Pago, as: 'pagos', attributes: ['id', 'fecha', 'comprobante_url'] }],
    });
    if (!alumno) throw statusError('Alumno no encontrado.', 404);

    resource = resource || await getResource(drive, folderKey(id));
    const folder = await ensureFolder(drive, resource, rootId, alumno.nombre.trim() + ' (#' + id + ')');
    const put = (slot, name, content) => putFile(drive, folderKey(id) + ':' + slot, folder, name, content);
    if (generatedContract) await put('generado', 'Contrato generado.docx', generatedContract);
    await put('ficha', 'Ficha del alumno.pdf', await studentSheet(alumno));

    const files = [
      ['cedula', 'Cédula', alumno.cedula_url],
      ['contrato', 'Contrato adjunto', alumno.contrato_url],
      ...alumno.pagos.map((pago) => ['pago:' + pago.id, 'Comprobante ' + pago.fecha + ' (#' + pago.id + ')', pago.comprobante_url]),
    ];
    const missing = [];
    for (const [slot, name, url] of files) {
      if (!url) continue;
      const file = await storedFile(url).catch(() => null);
      if (!file) {
        missing.push(name);
        continue;
      }
      await put(slot, name + file.extension, file.content);
    }
    if (missing.length) {
      const names = missing.length === 1 ? ' ' + missing[0] + '.' : ' Revisa los adjuntos de esta ficha.';
      throw statusError('No se encontraron ' + missing.length + ' archivo(s) en la VPS.' + names, 409);
    }
    await resource.update({ sync_error: null });
    return { folderUrl: folderUrl(folder) };
  } catch (error) {
    const message = syncMessage(error);
    if (resource) await resource.update({ sync_error: message }).catch(() => {});
    throw statusError(message, error.httpStatus || 502);
  }
}

function scheduleSync(id, generatedContract, manual = true) {
  const key = String(id);
  const pending = tail.then(() => syncStudent(key, generatedContract, manual)).finally(() => {
    if (queue.get(key) === pending) queue.delete(key);
  });
  queue.set(key, pending);
  tail = pending.catch(() => {});
  return pending;
}

function syncAfterSave(id, generatedContract) {
  if (!getConfig()) return;
  scheduleSync(id, generatedContract, false).catch((error) => console.warn('Copia del alumno en Drive:', error.httpStatus));
}

async function studentDriveStatus(id) {
  const resource = await DriveResource.findByPk(folderKey(id));
  return {
    folderUrl: resource?.folder_ready ? folderUrl(resource.drive_id) : null,
    syncError: resource?.sync_error || null,
    busy: queue.has(String(id)),
  };
}

module.exports = { folderUrl, scheduleSync, syncAfterSave, studentDriveStatus };
