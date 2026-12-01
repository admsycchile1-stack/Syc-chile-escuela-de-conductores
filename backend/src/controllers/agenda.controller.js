const { Op, Transaction, UniqueConstraintError, fn, col, literal } = require('sequelize');
const { sequelize, Alumno, Instructor, ClasePractica, ClasePracticaRealizacion, BloqueoAgenda, ColacionAgenda } = require('../models');

const defaultBreak = { inicio: '13:30:00', termino: '14:00:00' };
const chileanDateFormat = new Intl.DateTimeFormat('es-CL', {
  timeZone: 'America/Santiago', year: 'numeric', month: '2-digit', day: '2-digit',
});

const todayInChile = () => {
  const parts = Object.fromEntries(chileanDateFormat.formatToParts(new Date()).map(({ type, value }) => [type, value]));
  return parts.year + '-' + parts.month + '-' + parts.day;
};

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

const validTime = (value) => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

const parseSession = (session) => {
  const { fecha, inicio, bloques } = session || {};
  const date = readDate(fecha);
  if (!date || date.getUTCDay() === 0) {
    throw new AgendaError(400, 'Elige una fecha válida de lunes a sábado.');
  }
  if (!validTime(inicio) || !Number.isInteger(bloques) || bloques < 1 || bloques > 31) {
    throw new AgendaError(400, 'Indica una hora válida y al menos un bloque de 45 minutos.');
  }
  const [hours, minutes] = inicio.split(':').map(Number);
  const start = hours * 60 + minutes;
  const end = start + bloques * 45;
  if (end >= 24 * 60) throw new AgendaError(400, 'La clase debe terminar el mismo día.');
  return { fecha, inicio: toTime(start), termino: toTime(end), bloques };
};

const includeAlumno = { model: Alumno, as: 'alumno', attributes: ['id', 'nombre', 'email', 'telefono'] };
const includeRealization = { model: ClasePracticaRealizacion, as: 'realizacion', required: false };

const replyError = (res, error) => {
  if (error instanceof AgendaError) return res.status(error.status).json({ error: error.message });
  if (error instanceof UniqueConstraintError) {
    return res.status(409).json({ error: 'Ese horario ya está reservado. Actualiza la agenda y elige otro.' });
  }
  console.error('Error al actualizar la agenda:', error);
  return res.status(500).json({ error: 'No se pudo completar la operación de la agenda.' });
};

const weeklyScope = (week, instructorId) => {
  const start = readDate(week);
  const instructor = readId(instructorId);
  if (!start || start.getUTCDay() !== 1 || !instructor) {
    throw new AgendaError(400, 'Indica el lunes de la semana y un instructor válido.');
  }
  const end = new Date(start.getTime() + 5 * 86400000).toISOString().slice(0, 10);
  return { instructor, end };
};

const weeklyWhere = ({ semana, instructor_id }) => {
  const { instructor, end } = weeklyScope(semana, instructor_id);
  return { instructor_id: instructor, fecha: { [Op.between]: [semana, end] } };
};

const mondayForDate = (value) => {
  const date = readDate(value);
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  return date.toISOString().slice(0, 10);
};

const overlappingTime = ({ inicio, termino }) => ({
  inicio: { [Op.lt]: termino },
  termino: { [Op.gt]: inicio },
});

const list = async (req, res) => {
  try {
    const sessions = await ClasePractica.findAll({
      where: weeklyWhere(req.query),
      include: [includeAlumno, { ...includeRealization, attributes: ['clase_id'] }],
      order: [['fecha', 'ASC'], ['inicio', 'ASC']],
    });
    return res.json(sessions.map((session) => {
      const { realizacion, ...details } = session.toJSON();
      return { ...details, realizada: Boolean(realizacion) };
    }));
  } catch (error) {
    return replyError(res, error);
  }
};

const listBlocks = async (req, res) => {
  try {
    const blocked = await BloqueoAgenda.findAll({
      where: weeklyWhere(req.query),
      order: [['fecha', 'ASC'], ['inicio', 'ASC']],
    });
    return res.json(blocked);
  } catch (error) {
    return replyError(res, error);
  }
};

const getBreak = async (req, res) => {
  try {
    const { semana, instructor_id } = req.query;
    const { instructor } = weeklyScope(semana, instructor_id);
    const existing = await ColacionAgenda.findOne({ where: { instructor_id: instructor, semana } });
    const { inicio, termino } = existing || defaultBreak;
    return res.json({ inicio, termino });
  } catch (error) {
    return replyError(res, error);
  }
};

const updateBreak = async (req, res) => {
  try {
    const { semana, instructor_id, inicio, termino } = req.body || {};
    const { instructor } = weeklyScope(semana, instructor_id);
    if (!validTime(inicio) || !validTime(termino) || termino <= inicio) {
      throw new AgendaError(400, 'La hora de término de la colación debe ser posterior a la de inicio.');
    }
    const lunch = { inicio: inicio + ':00', termino: termino + ':00' };
    await sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED }, async (transaction) => {
      const record = await Instructor.findByPk(instructor, { transaction, lock: transaction.LOCK.UPDATE, attributes: ['id'] });
      if (!record) throw new AgendaError(404, 'El instructor ya no existe.');
      const booked = await ClasePractica.findOne({
        where: { ...weeklyWhere({ semana, instructor_id: instructor }), ...overlappingTime(lunch) },
        order: [['fecha', 'ASC'], ['inicio', 'ASC']],
        transaction,
      });
      if (booked) {
        throw new AgendaError(409, 'La colación se cruza con una clase del ' + booked.fecha + ' de '
          + booked.inicio.slice(0, 5) + ' a ' + booked.termino.slice(0, 5) + '. Reprograma esa clase primero.');
      }
      const where = { instructor_id: instructor, semana };
      if (lunch.inicio === defaultBreak.inicio && lunch.termino === defaultBreak.termino) {
        await ColacionAgenda.destroy({ where, transaction });
      } else {
        await ColacionAgenda.upsert({ ...where, ...lunch }, { transaction });
      }
    });
    return res.json(lunch);
  } catch (error) {
    return replyError(res, error);
  }
};

const exportSchedule = async (req, res) => {
  try {
    const { desde, hasta, instructor_id } = req.query;
    const start = readDate(desde);
    const end = readDate(hasta);
    const instructorId = readId(instructor_id);
    if (!start || !end || !instructorId || end < start || end - start >= 12 * 7 * 86400000) {
      throw new AgendaError(400, 'Selecciona un instructor y un período de hasta 12 semanas.');
    }
    const instructor = await Instructor.findByPk(instructorId, { attributes: ['id', 'nombre'] });
    if (!instructor) throw new AgendaError(404, 'El instructor ya no existe.');

    const [sessions, lunches] = await Promise.all([
      ClasePractica.findAll({
        attributes: ['fecha', 'inicio', 'termino', 'bloques'],
        where: { instructor_id: instructorId, fecha: { [Op.between]: [desde, hasta] } },
        include: [{ model: Alumno, as: 'alumno', attributes: ['nombre'], required: true }],
        order: [['fecha', 'ASC'], ['inicio', 'ASC']],
      }),
      ColacionAgenda.findAll({
        attributes: ['semana', 'inicio', 'termino'],
        where: { instructor_id: instructorId, semana: { [Op.between]: [mondayForDate(desde), mondayForDate(hasta)] } },
        raw: true,
      }),
    ]);
    return res.json({
      instructor: instructor.nombre,
      clases: sessions.map(({ fecha, inicio, termino, bloques, alumno }) =>
        ({ fecha, inicio, termino, bloques, alumno: alumno.nombre })),
      colacion_habitual: defaultBreak,
      colaciones: Object.fromEntries(lunches.map(({ semana, inicio, termino }) => [semana, { inicio, termino }])),
    });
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

const monthlyReport = async (req, res) => {
  try {
    const { mes } = req.query;
    if (typeof mes !== 'string' || !/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(mes)) {
      throw new AgendaError(400, 'Selecciona un mes válido.');
    }
    const [year, month] = mes.split('-').map(Number);
    const end = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
    const [instructors, rows] = await Promise.all([
      Instructor.findAll({ attributes: ['id', 'nombre'], order: [['nombre', 'ASC']] }),
      ClasePractica.findAll({
        attributes: [
          'instructor_id',
          [fn('SUM', col('ClasePractica.bloques')), 'bloques_agendados'],
          [literal('SUM(CASE WHEN `realizacion`.`clase_id` IS NOT NULL THEN `ClasePractica`.`bloques` ELSE 0 END)'), 'bloques_realizados'],
        ],
        where: { fecha: { [Op.between]: [mes + '-01', end] } },
        include: [{ ...includeRealization, attributes: [] }],
        group: [col('ClasePractica.instructor_id')],
        raw: true,
      }),
    ]);
    const counts = new Map(rows.map((row) => [row.instructor_id, row]));
    return res.json(instructors.map(({ id, nombre }) => ({
      id,
      nombre,
      bloques_agendados: Number(counts.get(id)?.bloques_agendados ?? 0),
      bloques_realizados: Number(counts.get(id)?.bloques_realizados ?? 0),
    })));
  } catch (error) {
    return replyError(res, error);
  }
};

const markRealization = async (req, res) => {
  try {
    const id = readId(req.params.id);
    const { realizada } = req.body || {};
    if (!id || typeof realizada !== 'boolean') throw new AgendaError(400, 'Indica un estado válido para la clase.');

    await sequelize.transaction(async (transaction) => {
      const session = await ClasePractica.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!session) throw new AgendaError(404, 'La clase ya no existe.');
      if (realizada && session.fecha > todayInChile()) {
        throw new AgendaError(409, 'Puedes confirmar la realización a partir del día de la clase.');
      }
      if (realizada) await ClasePracticaRealizacion.findOrCreate({ where: { clase_id: id }, transaction });
      else await ClasePracticaRealizacion.destroy({ where: { clase_id: id }, transaction });
    });
    return res.json({ realizada });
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
    if (existing && entries[0].fecha > todayInChile()
      && await ClasePracticaRealizacion.findByPk(id, { transaction })) {
      throw new AgendaError(409, 'Quita la confirmación antes de reprogramar una clase realizada a una fecha futura.');
    }

    const weeks = entries.map(({ fecha }) => mondayForDate(fecha));
    const breaks = await ColacionAgenda.findAll({ where: { instructor_id, semana: { [Op.in]: weeks } }, transaction });
    const breaksByWeek = new Map(breaks.map((lunch) => [lunch.semana, lunch]));
    for (const [index, entry] of entries.entries()) {
      const lunch = breaksByWeek.get(weeks[index]) || defaultBreak;
      if (entry.inicio < lunch.termino && entry.termino > lunch.inicio) {
        throw new AgendaError(400, 'La clase del ' + entry.fecha + ' se cruza con la colación ('
          + lunch.inicio.slice(0, 5) + ' a ' + lunch.termino.slice(0, 5) + ').');
      }
    }

    for (const entry of entries) {
      const where = {
        fecha: entry.fecha,
        [Op.or]: [
          { alumno_id },
          { instructor_id, ...overlappingTime(entry) },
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
      const blocked = await BloqueoAgenda.findOne({
        where: { instructor_id, fecha: entry.fecha, ...overlappingTime(entry) },
        transaction,
      });
      if (blocked) {
        throw new AgendaError(409, 'El instructor tiene un horario bloqueado el ' + entry.fecha
          + ' de ' + blocked.inicio.slice(0, 5) + ' a ' + blocked.termino.slice(0, 5) + '.');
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

const createBlocks = async (req, res) => {
  try {
    const { semana, instructor_id, fechas, inicio, termino, motivo } = req.body || {};
    const { instructor, end } = weeklyScope(semana, instructor_id);
    if (!Array.isArray(fechas) || !fechas.length || fechas.length > 6 || new Set(fechas).size !== fechas.length
      || fechas.some((date) => !readDate(date) || date < semana || date > end)) {
      throw new AgendaError(400, 'Selecciona al menos un día de lunes a sábado de la semana indicada.');
    }
    if (!validTime(inicio) || !(validTime(termino) || termino === '24:00') || termino <= inicio) {
      throw new AgendaError(400, 'La hora de término debe ser posterior a la hora de inicio.');
    }
    if (motivo != null && (typeof motivo !== 'string' || motivo.trim().length > 120)) {
      throw new AgendaError(400, 'El motivo puede tener hasta 120 caracteres.');
    }
    const slot = { inicio: inicio + ':00', termino: termino + ':00', motivo: motivo?.trim() || null };

    const blocked = await sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED }, async (transaction) => {
      // Share the instructor lock with bookings so neither operation can create an overlap.
      const record = await Instructor.findByPk(instructor, { transaction, lock: transaction.LOCK.UPDATE, attributes: ['id'] });
      if (!record) throw new AgendaError(404, 'El instructor ya no existe.');

      const where = { instructor_id: instructor, fecha: { [Op.in]: fechas }, ...overlappingTime(slot) };
      const booked = await ClasePractica.findOne({ where, transaction });
      if (booked) {
        throw new AgendaError(409, 'Ya hay una clase el ' + booked.fecha + ' de ' + booked.inicio.slice(0, 5)
          + ' a ' + booked.termino.slice(0, 5) + '. Reprograma esa clase antes de bloquear el horario.');
      }
      const existing = await BloqueoAgenda.findOne({ where, transaction });
      if (existing) throw new AgendaError(409, 'Ya existe un bloqueo que se cruza con el horario del ' + existing.fecha + '.');
      return BloqueoAgenda.bulkCreate(fechas.map((fecha) => ({ ...slot, instructor_id: instructor, fecha })), { transaction });
    });
    return res.status(201).json(blocked);
  } catch (error) {
    return replyError(res, error);
  }
};

const removeBlock = async (req, res) => {
  try {
    const id = readId(req.params.id);
    if (!id) throw new AgendaError(400, 'El bloqueo no es válido.');
    if (!await BloqueoAgenda.destroy({ where: { id } })) throw new AgendaError(404, 'El bloqueo ya no existe.');
    return res.status(204).end();
  } catch (error) {
    return replyError(res, error);
  }
};

module.exports = {
  list, options, create, update, remove, listBlocks, createBlocks, removeBlock, exportSchedule, getBreak, updateBreak,
  monthlyReport, markRealization,
};
