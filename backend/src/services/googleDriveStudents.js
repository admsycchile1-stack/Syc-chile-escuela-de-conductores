const { createHash, randomUUID } = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const PDFDocument = require('pdfkit');
const { Op } = require('sequelize');
const { sequelize, Alumno, Instructor, Pago, DriveConnection, DriveDestination, DriveResource, DriveStudentStorage } = require('../models');
const { getConfig, decrypt, tokenRequest, driveClient, folderMime, destinationName } = require('./googleDriveClient');

const studentDocumentLabels = Object.freeze({
  cedula: 'Cédula',
  contrato: 'Contrato adjunto',
  ficha_clases: 'Ficha de clases',
});
const studentDocumentFields = Object.keys(studentDocumentLabels).map((type) => type + '_url');

const storage = path.resolve(__dirname, '../../escuela_de_conductores/participantes');
const urlPrefix = '/escuela_de_conductores/participantes/';
const folderKey = (id) => 'alumno:' + id;
const folderUrl = (id) => id ? 'https://drive.google.com/drive/folders/' + encodeURIComponent(id) : null;
const driveFileId = (reference) => /^drive:([A-Za-z0-9_-]{1,120})$/.exec(reference)?.[1];
const fileReference = (id) => 'drive:' + id;
const studentFolderName = (alumno) => alumno.nombre.trim().toLocaleUpperCase('es-CL');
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

const currentDestination = (transaction) => DriveDestination.findOne({ order: [['id', 'DESC']], transaction });

async function checkDestination(drive, folderId) {
  const folder = await drive.get(folderId, 'capabilities(canAddChildren)').catch((error) => {
    if (error.googleReason === 'appNotAuthorizedToFile' || error.googleReason === 'insufficientFilePermissions') return null;
    throw error;
  });
  if (!folder || folder.trashed) {
    throw statusError('Google no dio acceso a esta carpeta o ya no está disponible. Selecciona 0. ALUMNOS con el selector de Google Drive.', 409);
  }
  if (folder.mimeType !== folderMime || folder.name !== destinationName) {
    throw statusError('Selecciona la carpeta 0. ALUMNOS de la escuela.', 422);
  }
  if (!folder.capabilities?.canAddChildren) {
    throw statusError('La cuenta conectada necesita permiso para añadir archivos en 0. ALUMNOS.', 409);
  }
  return folder;
}

async function driveForSchool(connection) {
  const config = getConfig();
  if (!config) return null;
  connection = connection || await DriveConnection.findByPk(1);
  if (!connection?.refresh_token) return null;
  let token;
  try {
    token = decrypt(connection.refresh_token, config.key);
  } catch {
    console.warn('Google Drive: no se pudo descifrar la autorización guardada.');
    throw statusError('El servidor no pudo leer la autorización guardada de Google Drive. Si cambió JWT_SECRET, vuelve a autorizar la cuenta.', 409);
  }
  try {
    const { access_token: accessToken } = await tokenRequest(config, { grant_type: 'refresh_token', refresh_token: token });
    if (!accessToken) throw new Error('Respuesta de OAuth incompleta.');
    return { drive: driveClient(accessToken), accessToken, legacyRootId: connection.root_id };
  } catch (error) {
    if (error.googleReason === 'invalid_grant') {
      console.warn('Google Drive: OAuth rechazó la renovación (invalid_grant).');
      throw statusError('Google rechazó la renovación del acceso. El administrador debe volver a autorizar Google Drive.', 409);
    }
    if (error.googleReason === 'invalid_client') {
      console.warn('Google Drive: OAuth rechazó el cliente configurado (invalid_client).');
      throw statusError('Google rechazó las credenciales OAuth del servidor. El administrador debe revisar la configuración de Google Drive en Dokploy.', 409);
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

async function ensureFolder(drive, resource, parent, name, legacyRootId, transaction) {
  const id = resource.drive_id;
  const existing = await drive.get(id);
  if (existing) {
    if (existing.mimeType !== folderMime || existing.trashed) {
      throw statusError('La carpeta del alumno fue movida o enviada a la papelera de Drive.', 409);
    }
    const previous = existing.parents?.[0];
    if (!existing.parents?.includes(parent)) {
      const managed = previous && (previous === legacyRootId ||
        await DriveDestination.findOne({ where: { folder_id: previous }, attributes: ['id'], transaction }));
      if (!managed) throw statusError('La carpeta del alumno está fuera de las ubicaciones gestionadas por el sistema.', 409);
      await drive.update(id, { name }, { addParents: parent, removeParents: previous });
    } else if (existing.name !== name) {
      await drive.update(id, { name });
    }
  } else {
    await drive.createFolder({ id, name, parents: [parent] });
  }
  if (!resource.folder_ready) await resource.update({ folder_ready: true });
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
    if (existing.md5Checksum === hash && existing.name === name) return id;
  }
  const metadata = existing ? { name } : { id, name, parents: [folder] };
  const mimeType = mimeTypes[path.extname(name).toLowerCase()] || 'application/octet-stream';
  await verifiedUpload(drive, id, Boolean(existing), metadata, mimeType, content, hash);
  return id;
}

async function verifiedUpload(drive, id, exists, metadata, mimeType, content, hash = createHash('md5').update(content).digest('hex')) {
  const uploaded = await drive.upload(id, exists, metadata, mimeType, content);
  const checksum = uploaded.md5Checksum || (await drive.get(id))?.md5Checksum;
  if (checksum !== hash) throw new Error('Drive no confirmó la integridad del archivo.');
}

function isInside(root, target) {
  const relative = path.relative(root, target);
  return Boolean(relative) && !path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep);
}

async function storedPath(url) {
  if (typeof url !== 'string' || !url.startsWith(urlPrefix)) throw new Error('Ruta de documento inválida.');
  const segments = url.slice(urlPrefix.length).split('/').map(decodeURIComponent);
  if (segments.length !== 2 || segments.some((part) => !part || part === '.' || part === '..' || /[\\/:\x00]/.test(part))) {
    throw new Error('Ruta de documento inválida.');
  }
  const [root, location] = await Promise.all([fs.realpath(storage), fs.realpath(path.join(storage, ...segments))]);
  if (!isInside(root, location)) throw new Error('Ruta de documento inválida.');
  const stat = await fs.stat(location);
  if (!stat.isFile() || stat.size > 50 * 1024 * 1024) throw new Error('Documento inválido.');
  return location;
}

async function storedFile(url) {
  const location = await storedPath(url);
  return { extension: path.extname(location), content: await fs.readFile(location) };
}

async function discardStudentFile(reference) {
  if (!reference) return;
  try {
    if (await isStudentFileLinked(reference)) return;
    const id = driveFileId(reference);
    if (id) {
      const session = await driveForSchool();
      if (session) await session.drive.update(id, { trashed: true });
    } else {
      await fs.unlink(await storedPath(reference));
    }
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn('No se pudo retirar un adjunto de alumno:', error.googleStatus || error.code || error.name);
  }
}

async function isStudentFileLinked(reference) {
  const [alumnos, pagos] = await Promise.all([
    Alumno.findAll({
      where: { [Op.or]: studentDocumentFields.map((field) => ({ [field]: reference })) },
      attributes: studentDocumentFields,
    }),
    Pago.findAll({ where: { comprobante_url: reference }, attributes: ['comprobante_url'] }),
  ]);
  return alumnos.some((alumno) => studentDocumentFields.some((field) => alumno[field] === reference)) ||
    pagos.some(({ comprobante_url }) => comprobante_url === reference);
}

async function saveStudentFile(alumno, file, label, transaction) {
  const extension = /^\.[a-z0-9]{1,12}$/i.exec(path.extname(file.originalname))?.[0].toLowerCase() || '';
  const direct = await DriveStudentStorage.findByPk(alumno.id, { transaction });
  if (!direct) {
    const folder = (alumno.nombre + ' - ' + alumno.rut).replace(/[\\/:*?"<>|]/g, '');
    const directory = path.join(storage, folder);
    const filename = 'archivo-' + randomUUID() + extension;
    await fs.mkdir(directory, { recursive: true });
    await fs.writeFile(path.join(directory, filename), file.buffer, { flag: 'wx' });
    return urlPrefix + encodeURIComponent(folder) + '/' + encodeURIComponent(filename);
  }

  const [destination, resource, connection] = await Promise.all([
    currentDestination(transaction), DriveResource.findByPk(folderKey(alumno.id), { transaction }),
    DriveConnection.findByPk(1, { transaction }),
  ]);
  let session;
  let id;
  try {
    session = connection && await driveForSchool(connection);
    if (!destination || !resource?.folder_ready || !session) {
      throw statusError('El almacenamiento en Google Drive no está disponible. Revisa la conexión y vuelve a intentar.', 409);
    }
    const { drive, legacyRootId } = session;
    const folder = await ensureFolder(drive, resource, destination.folder_id, studentFolderName(alumno), legacyRootId, transaction);
    id = await drive.newId();
    await verifiedUpload(drive, id, false, { id, name: label + extension, parents: [folder] },
      mimeTypes[extension] || file.mimetype, file.buffer);
    return fileReference(id);
  } catch (error) {
    if (id) await session.drive.update(id, { trashed: true }).catch(() => {});
    throw statusError(syncMessage(error), error.httpStatus || 502);
  }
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
    if (!manual && !await DriveStudentStorage.findByPk(id)) return null;
    const destination = await currentDestination();
    if (!destination) {
      if (!manual) return null;
      throw statusError('Selecciona la carpeta 0. ALUMNOS en Administración → Google Drive.', 409);
    }
    const session = await driveForSchool();
    if (!session) return null;
    const { drive, legacyRootId } = session;
    await checkDestination(drive, destination.folder_id);
    return await sequelize.transaction(async (transaction) => {
      const alumno = await Alumno.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!alumno) throw statusError('Alumno no encontrado.', 404);
      const [instructor, pagos] = await Promise.all([
        alumno.instructor_id && Instructor.findByPk(alumno.instructor_id, { attributes: ['nombre'], transaction }),
        Pago.findAll({ where: { alumno_id: id }, attributes: ['id', 'fecha', 'comprobante_url'], transaction }),
      ]);

      resource = resource || await getResource(drive, folderKey(id));
      const folder = await ensureFolder(drive, resource, destination.folder_id, studentFolderName(alumno), legacyRootId, transaction);
      const put = (slot, name, content) => putFile(drive, folderKey(id) + ':' + slot, folder, name, content);
      const files = [
        ...Object.entries(studentDocumentLabels).map(([type, name]) => [type, name, alumno, type + '_url']),
        ...pagos.map((pago) => ['pago:' + pago.id, 'Comprobante ' + pago.fecha + ' (#' + pago.id + ')', pago, 'comprobante_url']),
      ];
      const missing = [];
      for (const [slot, name, record, field] of files) {
        const url = record[field];
        if (!url || driveFileId(url)) continue;
        const file = await storedFile(url).catch(() => null);
        if (!file) {
          missing.push(name);
          continue;
        }
        const fileId = await put(slot, name + file.extension, file.content);
        await record.update({ [field]: fileReference(fileId) }, { transaction, silent: true });
      }
      if (missing.length) {
        throw statusError('Faltan archivos de la VPS para completar la sincronización: ' + missing.slice(0, 3).join(', ') + '.', 409);
      }
      if (generatedContract) await put('generado', 'Contrato generado.docx', generatedContract);
      await put('ficha', 'Ficha del alumno.pdf', await studentSheet({ ...alumno.toJSON(), instructor }));
      await DriveStudentStorage.findOrCreate({ where: { alumno_id: id }, transaction });
      await resource.update({ sync_error: null }, { transaction });
      return { folderUrl: folderUrl(folder), direct: true };
    });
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
  const [resource, direct] = await Promise.all([DriveResource.findByPk(folderKey(id)), DriveStudentStorage.findByPk(id)]);
  return {
    folderUrl: resource?.folder_ready ? folderUrl(resource.drive_id) : null,
    syncError: resource?.sync_error || null,
    busy: queue.has(String(id)),
    direct: Boolean(direct),
  };
}

module.exports = {
  currentDestination, checkDestination, driveForSchool, folderUrl, scheduleSync, syncAfterSave, studentDriveStatus,
  saveStudentFile, discardStudentFile, driveFileId, fileReference, isStudentFileLinked,
  studentDocumentLabels,
};
