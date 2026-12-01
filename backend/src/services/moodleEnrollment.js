const { sequelize, Alumno, AlumnoNombre, MatriculaMoodle } = require('../models');

const courseId = 131;
const notConfigured = 'Falta configurar Moodle en el servidor.';
const invalidResponse = 'Moodle devolvió una respuesta inesperada. Vuelve a intentar la matrícula.';

function moodleConfig() {
  const token = process.env.MOODLE_TOKEN?.trim();
  const roleId = Number(process.env.MOODLE_STUDENT_ROLE_ID || 5);
  if (!token || !Number.isSafeInteger(roleId) || roleId < 1) return null;
  try {
    const base = new URL(process.env.MOODLE_URL);
    if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash) return null;
    base.pathname = base.pathname.replace(/\/+$/, '') + '/';
    return {
      token,
      roleId,
      endpoint: new URL('webservice/rest/server.php', base),
      courseUrl: new URL('course/view.php?id=' + courseId, base).href,
    };
  } catch {
    return null;
  }
}

const rutUsername = (rut) => String(rut || '').replace(/[.\s-]/g, '').toLowerCase();
const enrollmentError = (message) => Object.assign(new Error(message), { enrollmentMessage: message });

async function moodleRequest(config, signal, wsfunction, fields) {
  const body = new URLSearchParams({ wstoken: config.token, wsfunction, moodlewsrestformat: 'json', ...fields });
  const response = await fetch(config.endpoint, { method: 'POST', body, redirect: 'error', signal });
  const result = await response.json().catch(() => undefined);
  if (result?.exception || result?.errorcode) {
    const code = result.errorcode;
    const message = String(result.message || '');
    if (code === 'invalidpassword' || (code === 'invalidparameter' && /password|contraseña/i.test(message))) {
      throw enrollmentError('Moodle rechazó la clave inicial por su política de contraseñas.');
    }
    if (code === 'invalidtoken' || code === 'accessexception' || code === 'nopermissions') {
      throw enrollmentError('Moodle rechazó el acceso. Revisa el token y los permisos del servicio.');
    }
    if (/email|correo/i.test(message) && wsfunction === 'core_user_create_users') {
      throw enrollmentError('Moodle rechazó el correo. Revisa que sea válido y que no esté asociado a otra cuenta.');
    }
    if (wsfunction === 'enrol_manual_enrol_users') {
      throw enrollmentError('Moodle rechazó la matrícula. Revisa la matrícula manual del curso y el rol de estudiante.');
    }
    throw enrollmentError('Moodle rechazó los datos del alumno. Revisa la ficha y vuelve a intentar.');
  }
  if (!response.ok || result === undefined) throw enrollmentError(invalidResponse);
  return result;
}

const userId = (value) => Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : null;

async function moodleUser(config, signal, alumno, username) {
  const users = await moodleRequest(config, signal, 'core_user_get_users_by_field', {
    field: 'username', 'values[0]': username,
  });
  if (!Array.isArray(users) || users.length > 1 || (users.length && !userId(users[0]?.id))) {
    throw enrollmentError(invalidResponse);
  }
  if (users.length) return userId(users[0].id);

  const { nombres, apellido_paterno: paternal, apellido_materno: maternal } = alumno.nombre_detalle || {};
  if (!alumno.email || !nombres || !paternal) {
    throw enrollmentError('Completa el correo, los nombres y el apellido paterno para crear la cuenta de Moodle.');
  }
  const created = await moodleRequest(config, signal, 'core_user_create_users', {
    'users[0][username]': username,
    'users[0][auth]': 'manual',
    'users[0][firstname]': nombres,
    'users[0][lastname]': [paternal, maternal].filter(Boolean).join(' '),
    'users[0][email]': alumno.email,
    'users[0][password]': 'syc' + paternal.toLocaleLowerCase('es-CL').replace(/\s+/g, '') + '123',
  });
  const id = Array.isArray(created) && userId(created[0]?.id);
  if (!id) throw enrollmentError(invalidResponse);
  return id;
}

function enrollmentStatus(config, record, rut) {
  const username = rutUsername(rut);
  const rutChanged = record?.username && record.username !== username;
  return {
    configured: Boolean(config),
    courseUrl: config?.courseUrl || null,
    username,
    enrolled: Boolean(record?.matriculado && !rutChanged),
    error: rutChanged ? 'El RUT cambió desde que se vinculó la cuenta. Revisa el usuario en Moodle antes de volver a matricular.'
      : record?.ultimo_error || null,
  };
}

async function getMoodleEnrollment(id) {
  const alumno = await Alumno.findByPk(id, { attributes: ['id', 'rut'] });
  if (!alumno) return null;
  const record = await MatriculaMoodle.findByPk(id);
  return enrollmentStatus(moodleConfig(), record, alumno.rut);
}

async function enrollStudent(id) {
  const config = moodleConfig();
  return sequelize.transaction(async (transaction) => {
    const alumno = await Alumno.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!alumno) return null;
    if (!config) return { ...enrollmentStatus(config, null, alumno.rut), error: notConfigured };
    const [record] = await MatriculaMoodle.findOrCreate({ where: { alumno_id: id }, transaction });
    if (record.matriculado || (record.username && record.username !== rutUsername(alumno.rut))) {
      return enrollmentStatus(config, record, alumno.rut);
    }

    const username = rutUsername(alumno.rut);
    let moodleId = record.moodle_user_id;
    try {
      if (!/^\d{1,8}[\dk]$/.test(username)) throw enrollmentError('Corrige el RUT antes de matricular al alumno.');
      const names = await AlumnoNombre.findByPk(id, { transaction });
      const signal = AbortSignal.timeout(12000);
      if (!moodleId) moodleId = await moodleUser(config, signal, { email: alumno.email, nombre_detalle: names }, username);
      const result = await moodleRequest(config, signal, 'enrol_manual_enrol_users', {
        'enrolments[0][roleid]': config.roleId,
        'enrolments[0][userid]': moodleId,
        'enrolments[0][courseid]': courseId,
      });
      if (result !== null) throw enrollmentError(invalidResponse);
      await record.update({ moodle_user_id: moodleId, username, matriculado: true, ultimo_error: null }, { transaction });
    } catch (error) {
      await record.update({ moodle_user_id: moodleId, username: moodleId ? username : null,
        ultimo_error: error.enrollmentMessage || 'No hubo respuesta de Moodle. Vuelve a intentar desde la ficha.' }, { transaction });
    }
    return enrollmentStatus(config, record, alumno.rut);
  });
}

module.exports = { moodleConfig, getMoodleEnrollment, enrollStudent };
