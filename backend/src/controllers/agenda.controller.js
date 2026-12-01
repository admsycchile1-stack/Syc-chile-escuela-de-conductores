const { Op, Transaction, UniqueConstraintError } = require('sequelize');
const { sequelize, Alumno, Instructor, ClasePractica } = require('../models');

class AgendaError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const readDate = (value) => {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
};

const readId = (value) => {
  const id = Number(value);
  return (typeof value === 'number' || typeof value === 'string') && Number.isInteger(id) && id > 0 && id <= 2147483647 ? id : null;
};

const toTime = (minutes) => [
  Math.floor(minutes / 60), minutes % 60, 0,
].map((value) => String(value).padStart(2, '0')).join(':');

const parseSession = (session) => {
  const { fecha, inicio, bloques } = session || {};
  const date = readDate(fecha);
  if (!date || date.getUTCDay() === 0) {
    throw new AgendaError(400, 'Elige una fecha válida de lunes a sábado.');
  }
  if (typeof inicio !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(inicio) || !Number.isInteger(bloques) || bloques < 1 || bloques > 31) {
    throw new AgendaError(400, 'Indica una hora válida y al menos un bloque de 45 minutos.');
  }
  const [hours, minutes] = inicio.split(':').map(Number);
  const start = hours * 60 + minutes;
  const end = start + bloques * 45;
  if (end >= 24 * 60) throw new AgendaError(400, 'La clase debe terminar el mismo día.');
  if (start < 14 * 60 && end > 13 * 60 + 30) {
    throw new AgendaError(400, 'La clase del ' + fecha + ' se cruza con la colación (13:30 a 14:00).');
  }
  return { fecha, inicio: toTime(start), termino: toTime(end), bloques };
};

const includeAlumno = { model: Alumno, as: 'alumno', attributes: ['id', 'nombre'] };

const replyError = (res, error) => {
  if (error instanceof AgendaError) return res.status(error.status).json({ error: error.message });
  if (error instanceof UniqueConstraintError) {
    return res.status(409).json({ error: 'Ese horario ya está reservado. Actualiza la agenda y elige otro.' });
  }
  console.error('Error al actualizar la agenda:', error);
  return res.status(500).json({ error: 'No se pudo completar la operación de la agenda.' });
};

const list = async (req, res) => {
  try {
    const start = readDate(req.query.semana);
    const instructor = readId(req.query.instructor_id);
    if (!start || start.getUTCDay() !== 1 || !instructor) {
      throw new AgendaError(400, 'Indica el lunes de la semana y un instructor válido.');
    }
    const end = new Date(start.getTime() + 5 * 86400000).toISOString().slice(0, 10);
    const sessions = await ClasePractica.findAll({
      where: { instructor_id: instructor, fecha: { [Op.between]: [req.query.semana, end] } },
      include: [includeAlumno],
      order: [['fecha', 'ASC'], ['inicio', 'ASC']],
    });
    return res.json(sessions);
  } catch (error) {
    return replyError(res, error);
  }
};

const options = async (req, res) => {
  try {
    const [instructores, alumnos] = await Promise.all([
      Instructor.findAll({ attributes: ['id', 'nombre'], order: [['nombre', 'ASC']] }),
      Alumno.findAll({ attributes: ['id', 'nombre', 'rut', 'instructor_id'], order: [['nombre', 'ASC']] }),
    ]);
    return res.json({ instructores, alumnos });
  } catch (error) {
    return replyError(res, error);
  }
};

const save = async (body, id) => {
  const alumno_id = readId(body?.alumno_id);
  const instructor_id = readId(body?.instructor_id);
  const { sesiones } = body || {};
  if (!alumno_id || !instructor_id || !Array.isArray(sesiones) || !sesiones.length || sesiones.length > (id ? 1 : 6)) {
    throw new AgendaError(400, 'Selecciona un alumno, un instructor y de uno a seis días para agendar.');
  }
  const entries = sesiones.map(parseSession);
  if (new Set(entries.map(({ fecha }) => fecha)).size !== entries.length) {
    throw new AgendaError(400, 'Para cada día indica una sola hora de inicio y el total de bloques consecutivos.');
  }

  return sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED }, async (transaction) => {
    // Lock the instructor and student first so concurrent bookings cannot pass the same overlap check.
    const lock = { transaction, lock: transaction.LOCK.UPDATE, attributes: ['id'] };
    if (!await Instructor.findByPk(instructor_id, lock) || !await Alumno.findByPk(alumno_id, lock)) {
      throw new AgendaError(404, 'El alumno o el instructor ya no existe.');
    }
    const existing = id ? await ClasePractica.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE }) : null;
    if (id && !existing) throw new AgendaError(404, 'La clase ya no existe.');

    for (const entry of entries) {
      const where = {
        fecha: entry.fecha,
        [Op.or]: [
          { alumno_id },
          { instructor_id, inicio: { [Op.lt]: entry.termino }, termino: { [Op.gt]: entry.inicio } },
        ],
      };
      if (id) where.id = { [Op.ne]: id };
      const conflict = await ClasePractica.findOne({ where, transaction });
      if (conflict) {
        if (conflict.alumno_id === alumno_id) {
          throw new AgendaError(409, 'El alumno ya tiene una clase el ' + entry.fecha + '. Edita esa clase para añadirle bloques.');
        }
        throw new AgendaError(409, 'El instructor ya tiene una clase el ' + entry.fecha
          + ' de ' + conflict.inicio.slice(0, 5) + ' a ' + conflict.termino.slice(0, 5) + '.');
      }
    }

    if (existing) {
      return [await existing.update({ ...entries[0], alumno_id, instructor_id }, { transaction })];
    }
    return ClasePractica.bulkCreate(entries.map((entry) => ({ ...entry, alumno_id, instructor_id })), { transaction });
  });
};

const create = async (req, res) => {
  try {
    return res.status(201).json(await save(req.body));
  } catch (error) {
    return replyError(res, error);
  }
};

const update = async (req, res) => {
  try {
    const id = readId(req.params.id);
    if (!id) throw new AgendaError(400, 'La clase no es válida.');
    const [session] = await save(req.body, id);
    return res.json(session);
  } catch (error) {
    return replyError(res, error);
  }
};

const remove = async (req, res) => {
  try {
    const id = readId(req.params.id);
    if (!id) throw new AgendaError(400, 'La clase no es válida.');
    const deleted = await ClasePractica.destroy({ where: { id } });
    if (!deleted) throw new AgendaError(404, 'La clase ya no existe.');
    return res.status(204).end();
  } catch (error) {
    return replyError(res, error);
  }
};

module.exports = { list, options, create, update, remove };
